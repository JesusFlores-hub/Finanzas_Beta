# Finanzas Personales Pro — GitHub + Vercel + Neon (100% Gratis)

Esta es la versión limpia, modular y gratuita para gestionar tus finanzas personales en la nube sin depender de archivos de Excel ni Apps Script, con actualización automática cada vez que subes cambios a la rama `main` de GitHub.

## Qué incluye este paquete
- `index.html`: Interfaz web completa con cálculos automáticos en tiempo real:
  - **Dashboard & Alertas**: Totales por cobrar (compras + préstamos), deuda en tarjetas, alertas de corte y fecha límite de pago, flujo libre descontando gastos fijos y liquidez separada (**Efectivo vs. Banco**).
  - **Cobros de Compras**: Diferencia entre `Encargo de Tercero (Por Cobrar)`, `Propia (Membresía de Tercero)` (para compras tuyas con membresía de tu hermana que suman $0 por cobrar) y `Compartida`, compatible con Sam's Club, Mercado Libre, AliExpress, etc.
  - **Préstamos Otorgados**: Módulo dedicado para préstamos de dinero en efectivo/transferencia a largo plazo (por ejemplo, múltiples entregas por distintas razones a un familiar) y sus abonos.
  - **Gastos Fijos Definibles**: Configura `Gasolina`, `Mesada Papá`, `Mesada Mamá`, `Megacable`, `CFE` con periodicidad semanal, quincenal, mensual o bimestral.
  - **WhatsApp con Lista Blanca**: Restringe la lectura automática únicamente a las personas autorizadas que tú definas.
- `sql/01_schema_neon.sql`: Esquema SQL listo para crear todas las tablas y vistas en **Neon (PostgreSQL)**.
- `api/sync.js`: Puente serverless privado para **Vercel** protegido con tu `APP_PIN`.

## Puesta en marcha en 3 pasos (0 pesos)

### Paso 1: Crear tu base de datos en Neon
1. Crea una cuenta gratuita en [neon.com](https://neon.com) y crea un proyecto (ej. `finanzas-personales`).
2. Entra a **SQL Editor**, pega todo el contenido de `sql/01_schema_neon.sql` y haz clic en **Run**.
3. En **Dashboard -> Connection Details**, copia tu **`DATABASE_URL`** (empieza con `postgresql://...`).

### Paso 2: Subir a GitHub y publicar en Vercel
1. Sube estos archivos a la raíz de tu repositorio en GitHub (rama `main`).
2. Crea una cuenta gratuita en [vercel.com](https://vercel.com) iniciando sesión con tu cuenta de **GitHub**.
3. Haz clic en **Add New -> Project** y selecciona tu repositorio.
4. En **Environment Variables**, agrega dos variables:
   - `DATABASE_URL` = *(pega la URL de Neon del Paso 1)*
   - `APP_PIN` = *(inventa un PIN numérico o clave privada para proteger tu acceso)*
5. Haz clic en **Deploy**. En menos de 1 minuto tendrás tu URL privada (ej. `https://finanzas-beta.vercel.app`).

### Paso 3: Conectar tu página
Abre tu nueva URL de Vercel, haz clic en **Configurar Nube (Neon)** en la barra superior, escribe tu `APP_PIN` y presiona **Conectar y Sincronizar**. A partir de ese momento todo se guarda en PostgreSQL y cada cambio que subas a `main` en GitHub se actualiza automáticamente.
