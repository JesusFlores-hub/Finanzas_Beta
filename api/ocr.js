export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-app-pin');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const expectedPin = process.env.APP_PIN || '';
  const providedPin = req.headers['x-app-pin'] || '';
  if (expectedPin && providedPin !== expectedPin) {
    return res.status(401).json({ ok: false, error: 'PIN incorrecto. Ingresa tu APP_PIN en Conectar Nube (Neon).' });
  }

  if (req.method === 'GET') {
    return res.status(200).json({ ok: true, geminiConfigured: Boolean(process.env.GEMINI_API_KEY) });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Método no permitido' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ ok: false, error: 'Falta configurar GEMINI_API_KEY en Vercel (Environment Variables).' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const { mode = 'compra', images = [] } = body || {};

    if (!Array.isArray(images) || images.length === 0) {
      return res.status(400).json({ ok: false, error: 'Debes enviar al menos una imagen.' });
    }

    const prompt = mode === 'whatsapp'
      ? `Analiza esta captura de comprobante bancario o mensaje de WhatsApp en México. Devuelve únicamente JSON válido con:
{
  "remitente": "nombre de quien envía o deposita si aparece, si no cadena vacía",
  "medio": "TRANSFERENCIA o EFECTIVO",
  "monto": 0.00,
  "fecha": "YYYY-MM-DD",
  "referencia": "clave de rastreo o folio si aparece",
  "nota": "resumen corto"
}`
      : `Analiza estas capturas de un pedido o ticket de compra (pueden ser varias capturas del mismo pedido; NO dupliques artículos que se repitan entre capturas). Devuelve únicamente JSON válido con esta estructura exacta:
{
  "comercio": "nombre de la tienda, ej. Price Shoes, Amazon, Mercado Libre, Sam's Club",
  "fecha": "YYYY-MM-DD (si no aparece, usa la fecha de hoy)",
  "pedido": "número de pedido si aparece",
  "envio": 0.00,
  "descuento": 0.00,
  "total": 0.00,
  "articulos": [
    { "nombre": "nombre corto del producto", "detalle": "talla, ID o cantidad", "precio": 0.00 }
  ]
}
Nota: en "descuento" pon el monto positivo total descontado (ej. si dice -$108 pon 108). Si un artículo aparece en dos capturas por el scroll, inclúyelo una sola vez.`;

    const parts = [{ text: prompt }];
    for (const img of images.slice(0, 6)) {
      if (img && img.base64) {
        parts.push({
          inlineData: {
            mimeType: img.mimeType || 'image/jpeg',
            data: img.base64
          }
        });
      }
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const gRes = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json'
        }
      })
    });

    const gData = await gRes.json();
    if (!gRes.ok) {
      return res.status(gRes.status).json({ ok: false, error: gData?.error?.message || 'Error al consultar Gemini API' });
    }

    const rawText = gData?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(rawText);
    return res.status(200).json({ ok: true, data: parsed });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Error interno en /api/ocr' });
  }
}
