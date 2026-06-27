/**
 * notify.js — Avisa al agente cuando entra un nuevo lead.
 *
 * Se activa con variables de entorno (no requiere código ni dependencias):
 *   - Correo (Resend):   COTIXO_RESEND_KEY  +  COTIXO_AGENT_EMAIL
 *   - Webhook genérico:  COTIXO_WEBHOOK_URL  (sirve para Zapier/Make/Telegram/WhatsApp)
 * Si no hay nada configurado, solo lo imprime en la consola del servidor.
 * Usa fetch nativo (Node 18+).
 */
const RESEND_KEY = process.env.COTIXO_RESEND_KEY;
const AGENT_EMAIL = process.env.COTIXO_AGENT_EMAIL;
const WEBHOOK = process.env.COTIXO_WEBHOOK_URL;
const FROM = process.env.COTIXO_FROM_EMAIL || 'cotixo <onboarding@resend.dev>';

function resumen(lead) {
  const a = lead.applicant || {};
  const nombre = ((a.nombre || '') + ' ' + (a.apellido || '')).trim() || 'Sin nombre';
  return [
    'Nuevo cliente en cotixo',
    'Folio: ' + lead.folio,
    'Seguro: ' + lead.ramo,
    'Aseguradora elegida: ' + lead.provider + ' (' + lead.plan + ')',
    'Prima: $' + lead.monthly + '/mes  ·  $' + lead.annual + '/año',
    'Cliente: ' + nombre,
    'Correo: ' + (a.email || '—') + '   Tel: ' + (a.telefono || a.tel || '—'),
    'Estado: ' + (a.estado || '—'),
  ].join('\n');
}

async function notifyNewLead(lead) {
  const text = resumen(lead);

  // 1) Correo vía Resend
  if (RESEND_KEY && AGENT_EMAIL) {
    try {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + RESEND_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: FROM, to: AGENT_EMAIL, subject: '🔔 Nuevo cliente cotixo: ' + lead.ramo + ' · ' + lead.folio, text }),
      });
    } catch (e) { console.error('notify(email):', e.message); }
  }

  // 2) Webhook genérico (Zapier / Make / Telegram / WhatsApp)
  if (WEBHOOK) {
    try {
      await fetch(WEBHOOK, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, lead }) });
    } catch (e) { console.error('notify(webhook):', e.message); }
  }

  if (!RESEND_KEY && !WEBHOOK) {
    console.log('\n🔔 NUEVO LEAD (configura COTIXO_AGENT_EMAIL + COTIXO_RESEND_KEY para recibirlo por correo):\n' + text + '\n');
  }
}

module.exports = { notifyNewLead };
