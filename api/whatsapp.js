import { neon } from '@neondatabase/serverless';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-app-pin');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Usa POST' });

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const expectedPin = process.env.APP_PIN || '';
  const providedPin = req.headers['x-app-pin'] || body.pin || '';
  if (expectedPin && providedPin !== expectedPin) {
    return res.status(401).json({ ok: false, error: 'PIN incorrecto' });
  }

  if (!process.env.DATABASE_URL) {
    return res.status(500).json({ ok: false, error: 'Falta DATABASE_URL en Vercel' });
  }

  const sender = (body.sender || '').trim();
  const message = (body.message || '').trim();
  const destino = (body.destino || 'AUTO').toUpperCase();

  if (!sender || !message) {
    return res.status(400).json({ ok: false, error: 'Falta sender o message' });
  }

  const sql = neon(process.env.DATABASE_URL);

  try {
    const wl = await sql`SELECT * FROM whatsapp_whitelist WHERE activo = TRUE`;
    const matchWl = wl.find(w => {
      const s = sender.toLowerCase();
      const n = (w.nombre_contacto || '').toLowerCase();
      const a = (w.alias_o_relacion || '').toLowerCase();
      return (n && (s.includes(n) || n.includes(s))) || (a && a.includes(s));
    });

    if (!matchWl) {
      return res.status(403).json({ ok: false, error: `Contacto "${sender}" no está en tu Lista Blanca activa.` });
    }

    const amountMatch = message.match(/\$?\s?(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/);
    if (!amountMatch) {
      return res.status(400).json({ ok: false, error: 'No se detectó ningún monto en el mensaje.' });
    }
    const monto = parseFloat(amountMatch[1].replace(/,/g, ''));
    if (!monto || monto <= 0) {
      return res.status(400).json({ ok: false, error: 'Monto inválido.' });
    }

    const isTransf = /transfer|spei|bbva|banamex|santander|invex|mercado\s*pago|clave|rastreo|dep[oó]sito/i.test(message);
    const medio = isTransf ? 'TRANSFERENCIA' : 'EFECTIVO';
    const searchName = (matchWl.nombre_contacto || sender).toLowerCase();
    const aliasText = (matchWl.alias_o_relacion || '').toLowerCase();

    let aplicado = null;

    if (destino !== 'PRESTAMO') {
      const cobros = await sql`
        SELECT * FROM cobros_compras
        WHERE clasificacion != 'Propia (Membresía de Tercero)' AND saldo_pendiente > 0.01
        ORDER BY fecha ASC
      `;
      const target = cobros.find(c => {
        const d = (c.deudor || '').toLowerCase();
        return d.includes(searchName) || searchName.includes(d) || (aliasText && aliasText.includes(d));
      });
      if (target) {
        if (medio === 'EFECTIVO') {
          await sql`UPDATE cobros_compras SET pagado_efectivo = pagado_efectivo + ${monto} WHERE id = ${target.id}`;
        } else {
          await sql`UPDATE cobros_compras SET pagado_transferencia = pagado_transferencia + ${monto} WHERE id = ${target.id}`;
        }
        aplicado = { tabla: 'cobros_compras', id: target.id, concepto: `${target.comercio} (${target.deudor})`, monto, medio };
      }
    }

    if (!aplicado && destino !== 'COBRO') {
      const prestamos = await sql`
        SELECT * FROM prestamos_terceros
        WHERE saldo_pendiente > 0.01
        ORDER BY fecha ASC
      `;
      const targetP = prestamos.find(p => {
        const d = (p.persona || '').toLowerCase();
        return d.includes(searchName) || searchName.includes(d) || (aliasText && aliasText.includes(d));
      });
      if (targetP) {
        if (medio === 'EFECTIVO') {
          await sql`UPDATE prestamos_terceros SET abono_efectivo = abono_efectivo + ${monto} WHERE id = ${targetP.id}`;
        } else {
          await sql`UPDATE prestamos_terceros SET abono_transferencia = abono_transferencia + ${monto} WHERE id = ${targetP.id}`;
        }
        aplicado = { tabla: 'prestamos_terceros', id: targetP.id, concepto: `${targetP.razon} (${targetP.persona})`, monto, medio };
      }
    }

    if (!aplicado) {
      return res.status(404).json({ ok: false, error: `No hay adeudos pendientes para "${sender}" en Neon.` });
    }

    return res.status(200).json({ ok: true, aplicado });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Error en /api/whatsapp' });
  }
}
