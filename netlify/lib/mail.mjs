/* Aviso por mail de cada reserva, con Resend (https://resend.com).
   Variables en Netlify: RESEND_API_KEY (obligatoria) y MAIL_FROM (opcional, cuando el dominio está verificado en Resend).
   La casilla que recibe los avisos se configura en /admin → Precios y ajustes. */
import { albumOf, money, whenTxt, resStart, limitOf, firstPay, waNum } from '../../public/js/core.js';

const FROM = 'Música Inmersiva <onboarding@resend.dev>';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function sendMail({ to, subject, text, html }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: 'Falta cargar la clave RESEND_API_KEY en Netlify (y publicar de nuevo).' };
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST', signal: AbortSignal.timeout(7000),
      headers: { authorization: 'Bearer ' + key.trim(), 'content-type': 'application/json' },
      body: JSON.stringify({ from: process.env.MAIL_FROM || FROM, to: to.split(',').map(s => s.trim()), subject, text, html })
    });
    if (res.ok) return { ok: true };
    const d = await res.json().catch(() => ({})), m = String(d.message || '');
    console.error('Resend', res.status, m);
    if (/only send testing emails/i.test(m)) return { ok: false, error: 'Resend todavía solo permite enviar al mail con el que creaste tu cuenta. Usá ese mail, o verificá tu dominio en Resend.' };
    if (res.status === 401 || /api key/i.test(m)) return { ok: false, error: 'Resend no reconoce la clave. Revisá RESEND_API_KEY en Netlify.' };
    if (res.status === 429) return { ok: false, error: 'Se alcanzó el límite de mails de Resend. Probá más tarde.' };
    return { ok: false, error: 'Resend rechazó el mail: ' + (m || 'error ' + res.status) };
  } catch (e) { console.error('Mail', e); return { ok: false, error: 'No pudimos conectar con Resend. Probá de nuevo.' }; }
}

export function bookingMail(r, db, origin) {
  const a = albumOf(db, r.albumId), free = r.total <= 0, when = whenTxt(resStart(r));
  const rows = [
    ['Código', r.code], ['Nombre', r.name], ['WhatsApp', r.phone],
    ['Tipo', r.kind === 'fixed' ? 'Función programada' : 'Sesión personalizada (sala completa)'],
    ['Fecha', when], ['Disco', `${a.title} · ${a.artist}`],
    r.kind === 'fixed' ? ['Butacas', r.seats.join(', ')] : ['Personas', String(r.people)],
    ...(r.disc ? [['Código usado', `${r.disc.code} (−${r.disc.pct}%)`]] : []),
    ['Total', free ? 'Sin cargo' : money(r.total)],
    ...(!free && r.kind === 'custom' ? [['Seña a recibir', money(firstPay(r))], ['Saldo', `${money(r.total - firstPay(r))} hasta el ${whenTxt(limitOf(r)).toLowerCase()}`]] : [])
  ];
  const title = free ? 'Invitado confirmado' : 'Nueva reserva';
  const next = free ? 'La reserva ya quedó confirmada. El invitado vio su ticket al terminar; si no lo guardó, se lo podés mandar desde el panel.'
    : 'Está esperando el comprobante. El lugar se libera en 30 minutos si no confirmás el pago en el panel.';
  const wa = 'https://wa.me/' + waNum(r.phone), adm = origin + '/admin/';
  const btn = (href, txt, bg) => `<a href="${esc(href)}" style="display:inline-block;margin:0 8px 8px 0;padding:12px 18px;background:${bg};color:#ffffff;text-decoration:none;border-radius:4px;font-weight:bold">${txt}</a>`;
  return {
    subject: `${title} · ${r.name} · ${when}`.replace(/\s+/g, ' ').slice(0, 180),
    text: `${title}\n\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${next}\n\nPanel: ${adm}\nWhatsApp: ${wa}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;color:#16202e"><h2 style="margin:0 0 12px">${title}</h2><table style="border-collapse:collapse;width:100%;font-size:15px">${rows.map(([k, v]) => `<tr><td style="padding:7px 14px 7px 0;color:#66758c;border-bottom:1px solid #e3e8ef;white-space:nowrap;vertical-align:top">${k}</td><td style="padding:7px 0;border-bottom:1px solid #e3e8ef;font-weight:bold">${esc(v)}</td></tr>`).join('')}</table><p style="margin:16px 0;font-size:15px;line-height:1.5">${next}</p>${btn(adm, 'Abrir el panel', '#3f3bd9')}${btn(wa, 'Escribir por WhatsApp', '#1f9d57')}</div>`
  };
}
