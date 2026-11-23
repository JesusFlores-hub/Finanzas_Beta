# FinTrack Pro — Gestor de Cobros, Deudas, Tarjetas e Ingresos (Jesús Flores)

Repositorio base listo para **GitHub Pages** y conectado con **Google Sheets + Gmail/Outlook + WhatsApp**.

## 🚀 Estructura del Proyecto
- `index.html`: Aplicación web interactiva (Dashboard, Cuentas por Cobrar a Terceros, Semáforo de Tarjetas de Crédito y MSI, Deudas por Pagar, Flujo Efectivo vs. Transferencia y Lector de Mensajes de WhatsApp).
- `automation/Codigo.gs`: Script de Google Apps Script para leer recibos de compra de Gmail/Outlook en automático y recibir abonos de WhatsApp por Webhook.
- `automation/parser_estados_cuenta.py`: Script en Python para extraer cargos, fechas de corte y límite de pago desde estados de cuenta bancarios en PDF.

## 📦 Cómo publicarlo en tu GitHub
1. Crea un repositorio nuevo en GitHub (ej. `gestor-finanzas-personal`).
2. Sube los archivos de esta carpeta (`git init`, `git add .`, `git commit -m "Initial commit"`, `git push`).
3. En GitHub ve a **Settings → Pages → Branch: main** y tendrás tu app accesible desde tu celular o tablet.
