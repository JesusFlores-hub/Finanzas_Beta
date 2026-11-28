-- ============================================================================
-- GESTOR FINANCIERO PERSONAL - ESQUEMA POSTGRESQL PARA NEON (PLAN GRATUITO)
-- Instrucciones: Copia y pega todo este archivo en el "SQL Editor" de Neon
-- y haz clic en "Run" para crear todas tus tablas y vistas de cálculo.
-- ============================================================================

-- 1. TARJETAS DE CRÉDITO Y LÍNEAS DE CRÉDITO
CREATE TABLE IF NOT EXISTS tarjetas (
    id TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    banco TEXT NOT NULL DEFAULT '',
    terminacion TEXT NOT NULL DEFAULT '0000',
    limite NUMERIC(12,2) NOT NULL DEFAULT 0,
    dia_corte INTEGER NOT NULL CHECK (dia_corte BETWEEN 1 AND 31),
    dia_pago INTEGER NOT NULL CHECK (dia_pago BETWEEN 1 AND 31),
    pago_no_intereses NUMERIC(12,2) NOT NULL DEFAULT 0,
    saldo_total NUMERIC(12,2) NOT NULL DEFAULT 0,
    nota TEXT DEFAULT '',
    actualizado_en TIMESTAMPTZ DEFAULT NOW()
);

-- 2. COMPRAS PARA TERCEROS Y COMPRAS CON MEMBRESÍA AJENA (SAM'S, MERCADO LIBRE, ETC.)
CREATE TABLE IF NOT EXISTS cobros_compras (
    id TEXT PRIMARY KEY,
    fecha DATE NOT NULL,
    comercio TEXT NOT NULL,
    articulos TEXT NOT NULL,
    clasificacion TEXT NOT NULL CHECK (
        clasificacion IN (
            'Encargo de Tercero (Por Cobrar)',
            'Propia (Membresía de Tercero)',
            'Compartida'
        )
    ),
    deudor TEXT NOT NULL,
    tarjeta TEXT NOT NULL DEFAULT '',
    monto_total NUMERIC(12,2) NOT NULL DEFAULT 0,
    monto_a_cobrar NUMERIC(12,2) NOT NULL DEFAULT 0,
    pagado_efectivo NUMERIC(12,2) NOT NULL DEFAULT 0,
    pagado_transferencia NUMERIC(12,2) NOT NULL DEFAULT 0,
    saldo_pendiente NUMERIC(12,2) GENERATED ALWAYS AS (
        CASE
            WHEN clasificacion = 'Propia (Membresía de Tercero)' THEN 0
            ELSE GREATEST(monto_a_cobrar - pagado_efectivo - pagado_transferencia, 0)
        END
    ) STORED,
    estado TEXT GENERATED ALWAYS AS (
        CASE
            WHEN clasificacion = 'Propia (Membresía de Tercero)' THEN 'Gasto Propio'
            WHEN GREATEST(monto_a_cobrar - pagado_efectivo - pagado_transferencia, 0) <= 0.01 THEN 'Liquidado'
            WHEN (pagado_efectivo + pagado_transferencia) > 0 THEN 'Abono Parcial'
            ELSE 'Pendiente'
        END
    ) STORED,
    nota TEXT DEFAULT '',
    creado_en TIMESTAMPTZ DEFAULT NOW()
);

-- 3. PRÉSTAMOS OTORGADOS A TERCEROS (LARGO PLAZO / EFECTIVO / TRANSFERENCIA)
-- Ideal para llevar múltiples entregas por distintas razones a una misma persona (ej. Tío)
CREATE TABLE IF NOT EXISTS prestamos_terceros (
    id TEXT PRIMARY KEY,
    fecha DATE NOT NULL,
    persona TEXT NOT NULL,
    razon TEXT NOT NULL,
    medio_entrega TEXT NOT NULL CHECK (medio_entrega IN ('EFECTIVO', 'TRANSFERENCIA', 'OTRO')),
    monto_prestado NUMERIC(12,2) NOT NULL DEFAULT 0,
    abono_efectivo NUMERIC(12,2) NOT NULL DEFAULT 0,
    abono_transferencia NUMERIC(12,2) NOT NULL DEFAULT 0,
    saldo_pendiente NUMERIC(12,2) GENERATED ALWAYS AS (
        GREATEST(monto_prestado - abono_efectivo - abono_transferencia, 0)
    ) STORED,
    estado TEXT GENERATED ALWAYS AS (
        CASE
            WHEN GREATEST(monto_prestado - abono_efectivo - abono_transferencia, 0) <= 0.01 THEN 'Liquidado'
            WHEN (abono_efectivo + abono_transferencia) > 0 THEN 'Abono Parcial'
            ELSE 'Pendiente'
        END
    ) STORED,
    nota TEXT DEFAULT '',
    creado_en TIMESTAMPTZ DEFAULT NOW()
);

-- 4. DESGLOSE DE CARGOS Y MESES SIN INTERESES (MSI) POR TARJETA
CREATE TABLE IF NOT EXISTS msi_cargos (
    id TEXT PRIMARY KEY,
    tarjeta TEXT NOT NULL,
    concepto TEXT NOT NULL,
    tipo TEXT NOT NULL,
    propietario TEXT NOT NULL DEFAULT 'Propio',
    monto_total NUMERIC(12,2) NOT NULL DEFAULT 0,
    plazo TEXT NOT NULL DEFAULT '1/1',
    pago_mensual NUMERIC(12,2) NOT NULL DEFAULT 0,
    saldo_restante NUMERIC(12,2) NOT NULL DEFAULT 0,
    creado_en TIMESTAMPTZ DEFAULT NOW()
);

-- 5. DEUDAS Y PRÉSTAMOS QUE TÚ DEBES A TERCEROS
CREATE TABLE IF NOT EXISTS deudas_propias (
    id TEXT PRIMARY KEY,
    fecha DATE NOT NULL,
    acreedor TEXT NOT NULL,
    motivo TEXT NOT NULL,
    monto_original NUMERIC(12,2) NOT NULL DEFAULT 0,
    pagado_efectivo NUMERIC(12,2) NOT NULL DEFAULT 0,
    pagado_transferencia NUMERIC(12,2) NOT NULL DEFAULT 0,
    saldo_pendiente NUMERIC(12,2) GENERATED ALWAYS AS (
        GREATEST(monto_original - pagado_efectivo - pagado_transferencia, 0)
    ) STORED,
    creado_en TIMESTAMPTZ DEFAULT NOW()
);

-- 6. GASTOS FIJOS DEFINIBLES (GASOLINA, MESADA PAPÁ, MESADA MAMÁ, SERVICIOS)
CREATE TABLE IF NOT EXISTS gastos_fijos (
    id TEXT PRIMARY KEY,
    concepto TEXT NOT NULL,
    categoria TEXT NOT NULL DEFAULT 'Hogar / Familia',
    periodicidad TEXT NOT NULL CHECK (periodicidad IN ('Semanal', 'Quincenal', 'Mensual', 'Bimestral')),
    monto NUMERIC(12,2) NOT NULL DEFAULT 0,
    medio_pago TEXT NOT NULL CHECK (medio_pago IN ('EFECTIVO', 'TRANSFERENCIA', 'TARJETA')),
    dia_pago INTEGER DEFAULT 15,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    equivalente_mensual NUMERIC(12,2) GENERATED ALWAYS AS (
        CASE periodicidad
            WHEN 'Semanal' THEN ROUND(monto * 4.33, 2)
            WHEN 'Quincenal' THEN ROUND(monto * 2.0, 2)
            WHEN 'Mensual' THEN monto
            WHEN 'Bimestral' THEN ROUND(monto / 2.0, 2)
        END
    ) STORED,
    creado_en TIMESTAMPTZ DEFAULT NOW()
);

-- 7. INGRESOS Y FLUJO DE LIQUIDEZ (EFECTIVO VS BANCO)
CREATE TABLE IF NOT EXISTS ingresos (
    id TEXT PRIMARY KEY,
    fecha DATE NOT NULL,
    concepto TEXT NOT NULL,
    categoria TEXT NOT NULL DEFAULT 'Sueldo / Nómina',
    medio TEXT NOT NULL CHECK (medio IN ('EFECTIVO', 'TRANSFERENCIA')),
    monto NUMERIC(12,2) NOT NULL DEFAULT 0,
    creado_en TIMESTAMPTZ DEFAULT NOW()
);

-- 8. CONFIGURACIÓN DE LISTA BLANCA WHATSAPP (SOLO PERSONAS AUTORIZADAS)
CREATE TABLE IF NOT EXISTS whatsapp_whitelist (
    id TEXT PRIMARY KEY,
    nombre_contacto TEXT NOT NULL,
    alias_o_relacion TEXT DEFAULT '',
    activo BOOLEAN NOT NULL DEFAULT TRUE
);

-- 9. VISTA AUTOMÁTICA DE RESUMEN FINANCIERO GENERAL
CREATE OR REPLACE VIEW v_resumen_financiero AS
SELECT
    COALESCE((SELECT SUM(saldo_pendiente) FROM cobros_compras), 0) AS total_por_cobrar_compras,
    COALESCE((SELECT SUM(saldo_pendiente) FROM prestamos_terceros), 0) AS total_por_cobrar_prestamos,
    COALESCE((SELECT SUM(saldo_total) FROM tarjetas), 0) AS deuda_total_tarjetas,
    COALESCE((SELECT SUM(pago_no_intereses) FROM tarjetas), 0) AS pago_mes_tarjetas,
    COALESCE((SELECT SUM(saldo_pendiente) FROM deudas_propias), 0) AS total_deudas_propias,
    COALESCE((SELECT SUM(equivalente_mensual) FROM gastos_fijos WHERE activo = TRUE), 0) AS gastos_fijos_mensuales,
    COALESCE((SELECT SUM(monto) FROM ingresos WHERE medio = 'EFECTIVO'), 0)
      + COALESCE((SELECT SUM(pagado_efectivo) FROM cobros_compras), 0)
      + COALESCE((SELECT SUM(abono_efectivo) FROM prestamos_terceros), 0)
      - COALESCE((SELECT SUM(pagado_efectivo) FROM deudas_propias), 0) AS flujo_efectivo_neto,
    COALESCE((SELECT SUM(monto) FROM ingresos WHERE medio = 'TRANSFERENCIA'), 0)
      + COALESCE((SELECT SUM(pagado_transferencia) FROM cobros_compras), 0)
      + COALESCE((SELECT SUM(abono_transferencia) FROM prestamos_terceros), 0)
      - COALESCE((SELECT SUM(pagado_transferencia) FROM deudas_propias), 0) AS flujo_banco_neto;
