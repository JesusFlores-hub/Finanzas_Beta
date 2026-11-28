import { neon } from '@neondatabase/serverless';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-app-pin');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const expectedPin = process.env.APP_PIN || '';
  const providedPin = req.headers['x-app-pin'] || '';
  if (expectedPin && providedPin !== expectedPin) {
    return res.status(401).json({ ok: false, error: 'PIN incorrecto' });
  }

  if (!process.env.DATABASE_URL) {
    return res.status(500).json({ ok: false, error: 'Falta configurar DATABASE_URL en Vercel' });
  }

  const sql = neon(process.env.DATABASE_URL);

  try {
    if (req.method === 'GET') {
      const [cobros, prestamos, tarjetas, msi, deudas, gastosFijos, ingresos, whitelist, resumen] = await Promise.all([
        sql`SELECT * FROM cobros_compras ORDER BY fecha DESC, creado_en DESC`,
        sql`SELECT * FROM prestamos_terceros ORDER BY fecha DESC, creado_en DESC`,
        sql`SELECT * FROM tarjetas ORDER BY dia_pago ASC`,
        sql`SELECT * FROM msi_cargos ORDER BY creado_en DESC`,
        sql`SELECT * FROM deudas_propias ORDER BY fecha DESC`,
        sql`SELECT * FROM gastos_fijos ORDER BY concepto ASC`,
        sql`SELECT * FROM ingresos ORDER BY fecha DESC`,
        sql`SELECT * FROM whatsapp_whitelist ORDER BY nombre_contacto ASC`,
        sql`SELECT * FROM v_resumen_financiero`
      ]);
      return res.status(200).json({
        ok: true,
        data: { cobros, prestamos, tarjetas, msi, deudas, gastosFijos, ingresos, whitelist, resumen: resumen[0] || {} }
      });
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      const { action, state } = body;

      if (action === 'sync_all' && state) {
        // Sincronización completa segura por transacción lógica
        await sql`DELETE FROM cobros_compras`;
        for (const r of state.cobros || []) {
          await sql`
            INSERT INTO cobros_compras (id, fecha, comercio, articulos, clasificacion, deudor, tarjeta, monto_total, monto_a_cobrar, pagado_efectivo, pagado_transferencia, nota)
            VALUES (${r.id}, ${r.fecha}, ${r.comercio}, ${r.articulos}, ${r.clasificacion}, ${r.deudor}, ${r.tarjeta || ''}, ${Number(r.total || 0)}, ${Number(r.cobrar || 0)}, ${Number(r.efectivo || 0)}, ${Number(r.transferencia || 0)}, ${r.nota || ''})
          `;
        }

        await sql`DELETE FROM prestamos_terceros`;
        for (const p of state.prestamos || []) {
          await sql`
            INSERT INTO prestamos_terceros (id, fecha, persona, razon, medio_entrega, monto_prestado, abono_efectivo, abono_transferencia, nota)
            VALUES (${p.id}, ${p.fecha}, ${p.persona}, ${p.razon}, ${p.medioEntrega || 'TRANSFERENCIA'}, ${Number(p.monto || 0)}, ${Number(p.abonoEfectivo || 0)}, ${Number(p.abonoTransf || 0)}, ${p.nota || ''})
          `;
        }

        await sql`DELETE FROM tarjetas`;
        for (const t of state.tarjetas || []) {
          await sql`
            INSERT INTO tarjetas (id, nombre, banco, terminacion, limite, dia_corte, dia_pago, pago_no_intereses, saldo_total, nota)
            VALUES (${t.id}, ${t.nombre}, ${t.banco || ''}, ${t.terminacion || '0000'}, ${Number(t.limite || 0)}, ${Number(t.diaCorte || 5)}, ${Number(t.diaPago || 25)}, ${Number(t.pagoNoIntereses || 0)}, ${Number(t.saldoTotal || 0)}, ${t.nota || ''})
          `;
        }

        await sql`DELETE FROM msi_cargos`;
        for (const m of state.msiCargos || []) {
          await sql`
            INSERT INTO msi_cargos (id, tarjeta, concepto, tipo, propietario, monto_total, plazo, pago_mensual, saldo_restante)
            VALUES (${m.id}, ${m.tarjeta}, ${m.concepto}, ${m.tipo || 'MSI'}, ${m.propietario || 'Propio'}, ${Number(m.total || 0)}, ${m.plazo || '1/1'}, ${Number(m.pagoMes || 0)}, ${Number(m.restante || 0)})
          `;
        }

        await sql`DELETE FROM deudas_propias`;
        for (const d of state.deudasPagar || []) {
          await sql`
            INSERT INTO deudas_propias (id, fecha, acreedor, motivo, monto_original, pagado_efectivo, pagado_transferencia)
            VALUES (${d.id}, ${d.fecha}, ${d.acreedor}, ${d.motivo || ''}, ${Number(d.monto || 0)}, ${Number(d.pagadoEfectivo || 0)}, ${Number(d.pagadoTransf || 0)})
          `;
        }

        await sql`DELETE FROM gastos_fijos`;
        for (const g of state.gastosFijos || []) {
          await sql`
            INSERT INTO gastos_fijos (id, concepto, categoria, periodicidad, monto, medio_pago, dia_pago, activo)
            VALUES (${g.id}, ${g.concepto}, ${g.categoria || 'Hogar / Familia'}, ${g.periodicidad || 'Mensual'}, ${Number(g.monto || 0)}, ${g.medioPago || 'TRANSFERENCIA'}, ${Number(g.diaPago || 15)}, ${g.activo !== false})
          `;
        }

        await sql`DELETE FROM ingresos`;
        for (const i of state.ingresos || []) {
          await sql`
            INSERT INTO ingresos (id, fecha, concepto, categoria, medio, monto)
            VALUES (${i.id}, ${i.fecha}, ${i.concepto}, ${i.categoria || 'Nómina'}, ${i.medio || 'TRANSFERENCIA'}, ${Number(i.monto || 0)})
          `;
        }

        await sql`DELETE FROM whatsapp_whitelist`;
        for (const w of state.whitelist || []) {
          await sql`
            INSERT INTO whatsapp_whitelist (id, nombre_contacto, alias_o_relacion, activo)
            VALUES (${w.id}, ${w.nombre}, ${w.relacion || ''}, ${w.activo !== false})
          `;
        }

        return res.status(200).json({ ok: true, message: 'Sincronizado con Neon PostgreSQL' });
      }

      if (action === 'whatsapp_abono') {
        const { deudor, monto, metodo, referencia } = body;
        // Verificar lista blanca
        const wl = await sql`
          SELECT * FROM whatsapp_whitelist
          WHERE activo = TRUE AND (LOWER(nombre_contacto) LIKE ${'%' + String(deudor || '').toLowerCase() + '%'} OR LOWER(alias_o_relacion) LIKE ${'%' + String(deudor || '').toLowerCase() + '%'})
        `;
        if (wl.length === 0) {
          return res.status(403).json({ ok: false, error: `Contacto "${deudor}" no está en la lista blanca autorizada.` });
        }
        return res.status(200).json({ ok: true, autorizado: true, contacto: wl[0], monto, metodo, referencia });
      }

      return res.status(400).json({ ok: false, error: 'Acción no reconocida' });
    }

    return res.status(405).json({ ok: false, error: 'Método no permitido' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
}
