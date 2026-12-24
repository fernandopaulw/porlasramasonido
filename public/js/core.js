/* Reglas de Música Inmersiva. Este archivo lo usan la página pública, el panel
   y el servidor (netlify/functions/api.mjs), así todos calculan igual. */

export const TZ = 'America/Argentina/Buenos_Aires';
const OFF = '-03:00'; // Argentina no tiene horario de verano

export const R = {
  MIN_DAYS: 2,          // anticipación mínima de la sesión personalizada
  FIRST: 14 * 60,       // primera hora de inicio: 14:00
  LAST: 22 * 60 + 30,   // última hora de inicio: 22:30
  STEP: 30,             // los horarios van cada 30 minutos
  VISIBLE: 8,           // funciones programadas visibles
  LIMIT_H: 24,          // el saldo se paga hasta 24 h antes
  DEPOSIT: 0.5,         // seña del 50%
  SEATS: 9,
  HOLD_MIN: 30          // minutos para mandar el comprobante (valor inicial; se cambia en el panel)
};

/* Sección Dónde: valores con los que arranca. Se editan desde /admin → Dónde. */
export const DEFAULT_PLACE = {
  placeTitle: 'La Cabaña de los Muñecos',
  placeShort: 'SUM de La Cabaña de los Muñecos',
  placeText: 'En el SUM (Salón de Usos Múltiples) de La Cabaña de los Muñecos, un espacio cultural interdisciplinario que tiene como misión ofrecer a la comunidad de Puerto Iguazú y sus visitantes un lugar de encuentro, y que busca promover el desarrollo de las artes escénicas y otras disciplinas.',
  mapsUrl: 'https://maps.app.goo.gl/KDVniMYcVMsGBTkE8'
};
export const DEFAULT_PLACE_PHOTOS = [
  { id: 'l1', cap: 'La Cabaña de los Muñecos, frente', src: '/inmersiva/img/la-cabana.jpg' },
  { id: 'l2', cap: 'Mapa de ingreso. Desde el estacionamiento, seguí la línea punteada hasta el S.U.M.', src: '/inmersiva/img/mapa-ingreso.jpg' }
];
export const placeLine = s => [s.placeShort, s.address].filter(Boolean).join(' · ');

/* Textos originales de los mensajes. Se editan desde /admin → Mensajes. */
export const DEFAULT_MSGS = {
  confirmMsg: 'Hola {nombre}! Recibimos tu pago y tu reserva de Música Inmersiva está confirmada.\nCódigo: {codigo}\nDisco: {disco} · {artista}\nFecha: {fecha} · {hora} hs\n{butacas}\nLugar: {direccion}\n{saldo}\nTe mando tu ticket: presentalo al ingresar. ¡Te esperamos!',
  infoMsg: 'Hola {nombre}! Se acerca tu sesión de Música Inmersiva y te pasamos la info para que llegues sin apuro.\n\nFecha: {fecha} · {hora} hs\nDisco: {disco} · {artista} ({duracion} min)\n{butacas}\nLugar: {lugar}, {direccion}\nCómo llegar: {mapa}\n\nRecepción: te pedimos llegar 15 minutos antes. Mostrá tu ticket al ingresar (código {codigo}).\nEl disco se escucha entero, sin interrupciones y en oscuridad total. Te vamos a pedir que dejes el celular en silencio y con la pantalla apagada.\n{saldo}\n\nCualquier duda escribinos por acá. ¡Te esperamos!',
  guestMsg: 'Hola {nombre}! Tu invitación a Música Inmersiva está confirmada.\nCódigo: {codigo}\nDisco: {disco} · {artista}\nFecha: {fecha} · {hora} hs\n{butacas}\nLugar: {lugar}, {direccion}\nCómo llegar: {mapa}\nTe mando tu ticket: presentalo al ingresar. ¡Te esperamos!',
  lateMsg: 'Hola {nombre}! Te escribimos de Música Inmersiva. Tu sesión de {disco} es hoy a las {hora} hs y todavía no te vimos llegar. ¿Estás en camino? Avisanos por acá, por favor.\nLugar: {lugar}, {direccion}\nCómo llegar: {mapa}'
};
export const SEAT_IDS = ['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'C1', 'C2', 'C3'];

export const pad = n => String(n).padStart(2, '0');
export const isIso = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
export const isTime = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || ''));
export const at = (date, time = '00:00') => new Date(`${date}T${time}:00${OFF}`);
export const addMin = (d, n) => new Date(+d + n * 60000);
export const todayIso = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
export function addDaysIso(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}
export const weekdayOf = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
export const digits = s => String(s || '').replace(/\D/g, '');
export const minutesOf = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const timeOf = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

/* ---------- formatos (hora de Argentina, se vea desde donde se vea) ---------- */
const fmt = o => new Intl.DateTimeFormat('es-AR', Object.assign({ timeZone: TZ }, o));
const F_LONG = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const F_HM = fmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const F_DMY = fmt({ day: '2-digit', month: '2-digit', year: 'numeric' });
export const F_MON = fmt({ month: 'short' });
export const F_WK = fmt({ weekday: 'long' });
export const F_DAY = fmt({ day: 'numeric' });
export const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
export const hm = d => F_HM.format(d);
export const dmy = d => F_DMY.format(d);
export const longDate = iso => cap(F_LONG.format(at(iso, '12:00')));
export const whenTxt = d => `${cap(F_LONG.format(d))} · ${hm(d)} hs`;
const MONEY = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
export const money = n => MONEY.format(Math.round(Number(n) || 0));
export const monthTitle = (y, m) => cap(new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m, 15))));

/* ---------- precios ---------- */
export const CODE_MAX = 20;
export const validCode = v => /^[A-Z0-9]{6,20}$/.test(v);
export const withCode = (sub, c) => (c ? Math.round(sub * (100 - c.pct) / 100) : sub);
export const depositOf = total => Math.round(total * R.DEPOSIT);

/* ---------- reservas ---------- */
export const resStart = r => at(r.date, r.time);
export const balance = r => Math.max(0, r.total - r.paid);
export const firstPay = r => (r.kind === 'fixed' ? r.total : depositOf(r.total));
export const limitOf = r => addMin(resStart(r), -R.LIMIT_H * 60);
export const expired = (r, now = Date.now()) => r.status === 'pendiente' && now - r.created >= (r.hold || R.HOLD_MIN) * 60000; // cada reserva guarda el plazo que se le prometió
/* 30 → "30 minutos" · 90 → "1 hora y 30 minutos" */
export function holdTxt(min) {
  const h = Math.floor(min / 60), m = min % 60, L = [];
  if (h) L.push(h === 1 ? '1 hora' : h + ' horas');
  if (m || !h) L.push(m === 1 ? '1 minuto' : m + ' minutos');
  return L.join(' y ');
}
export const active = (r, now = Date.now()) => r.status === 'confirmada' || (r.status === 'pendiente' && !expired(r, now));
export function payState(r, now = Date.now()) {
  if (r.status === 'cancelada') return ['Cancelada', 'bad'];
  if (r.status === 'pendiente') return expired(r, now) ? ['Vencida sin comprobante', 'dim'] : ['Esperando comprobante', 'warn'];
  if (r.total <= 0) return ['Invitado', 'ok'];
  if (balance(r) <= 0) return ['Pagada', 'ok'];
  return now > +limitOf(r) ? ['Saldo vencido', 'bad'] : ['Seña pagada', 'warn'];
}

/* Personas que ya usaron un código (reservas vigentes). El tope del código se cuenta en personas. */
export const codeUsed = (db, code, now = Date.now()) => db.res.reduce((n, r) => n + (r.disc && r.disc.code === code && active(r, now) ? r.people : 0), 0);

/* ---------- contexto de disponibilidad ----------
   ctx = { albums, events, settings, blocked, customs:[{id,date,time,albumId}], taken:{eventId:[butacas]} } */
export const albumOf = (ctx, id) => ctx.albums.find(a => a.id === id) || { id: '', title: 'Disco a confirmar', artist: '', dur: 60, custom: false };
export const evStart = e => at(e.date, e.time);
export const upcoming = (ctx, now = Date.now()) => ctx.events.filter(e => +evStart(e) > now).sort((a, b) => evStart(a) - evStart(b));
export const visible = (ctx, now) => upcoming(ctx, now).slice(0, R.VISIBLE);
export const minIso = (now = new Date()) => addDaysIso(todayIso(now), R.MIN_DAYS);

export function busy(ctx, exceptId) {
  const g = Number(ctx.settings.gapMin) || 0, L = [];
  ctx.events.forEach(e => { const a = evStart(e); L.push([a, addMin(a, albumOf(ctx, e.albumId).dur + g)]); });
  ctx.customs.forEach(r => { if (r.id === exceptId) return; const a = at(r.date, r.time); L.push([a, addMin(a, albumOf(ctx, r.albumId).dur + g)]); });
  return L;
}
export function slotsFor(ctx, iso, dur, exceptId) {
  const B = busy(ctx, exceptId), g = Number(ctx.settings.gapMin) || 0, out = [];
  for (let m = R.FIRST; m <= R.LAST; m += R.STEP) {
    const t = timeOf(m), s = at(iso, t), e = addMin(s, dur + g);
    out.push({ t, free: !B.some(([a, b]) => s < b && e > a) });
  }
  return out;
}
export function customDayState(ctx, iso, dur, min) {
  if (iso < min) return 'off';
  if ((ctx.blocked || []).includes(iso)) return 'blocked';
  if (!slotsFor(ctx, iso, dur).some(x => x.free)) return 'full';
  return 'ok';
}

/* El servidor arma el contexto con la base completa; la página lo recibe ya armado, sin datos personales. */
export function buildCtx(db, now = Date.now()) {
  const taken = {};
  const customs = [];
  db.res.forEach(r => {
    if (!active(r, now)) return;
    if (r.kind === 'fixed') (taken[r.eventId] = taken[r.eventId] || []).push(...r.seats);
    else customs.push({ id: r.id, date: r.date, time: r.time, albumId: r.albumId });
  });
  return { albums: db.albums, events: db.events, settings: db.settings, blocked: db.blocked, customs, taken };
}
export const takenSet = (ctx, evId) => Object.fromEntries((ctx.taken[evId] || []).map(s => [s, 1]));

/* Deja el número del cliente como lo pide WhatsApp (Argentina: 54 9 + área + número). Los de otros países con + quedan igual. */
export function waNum(phone) {
  const raw = String(phone || '').trim(); let d = digits(raw).replace(/^00/, '');
  if (d.startsWith('54')) { d = d.slice(2).replace(/^9/, '').replace(/^0/, ''); return '549' + (d.length === 12 ? d.replace(/^(\d{2,4}?)15(\d{6,8})$/, (m, a, n) => (a + n).length === 10 ? a + n : m) : d); }
  if (raw.startsWith('+') || raw.startsWith('00')) return d;
  d = d.replace(/^0/, '');
  if (/^[123]/.test(d)) { if (d.length === 10) return '549' + d; if (d.length === 12) for (const n of [2, 3, 4]) if (d.slice(n, n + 2) === '15') return '549' + d.slice(0, n) + d.slice(n + 2); }
  return d;
}

/* ---------- aviso por mail de cada reserva (Netlify Forms) ----------
   Se manda al formulario oculto "reservas" de /inmersiva/index.html y Netlify lo reenvía al mail
   cargado en Netlify → Forms → Submission notifications. Si se agrega un dato acá, agregarlo también en ese formulario. */
export function noticeOf(r, a) {
  const free = r.total <= 0, when = whenTxt(resStart(r)), title = free ? 'Invitado confirmado' : 'Nueva reserva';
  return {
    subject: `${title}: ${r.name}, ${when}`.replace(/\s+/g, ' ').slice(0, 150),
    aviso: title, codigo: r.code, nombre: r.name, whatsapp: r.phone,
    tipo: r.kind === 'fixed' ? 'Función programada' : 'Sesión personalizada (sala completa)',
    fecha: when, disco: `${a.title}, ${a.artist}`,
    lugares: r.kind === 'fixed' ? `${r.seats.length === 1 ? 'Butaca' : 'Butacas'} ${r.seats.join(', ')}` : `Sala completa, ${r.people} ${r.people === 1 ? 'persona' : 'personas'}`,
    descuento: r.disc ? `${r.disc.code} (${r.disc.pct}%)` : 'Sin código',
    total: free ? 'Sin cargo' : money(r.total) + (r.kind === 'custom' ? `, seña de ${money(firstPay(r))}` : ''),
    estado: free ? 'Confirmada, no hay pago que esperar' : 'Esperando el comprobante. Confirmala en el panel'
  };
}
export async function sendNotice(fields) {
  const res = await fetch('/', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ 'form-name': 'reservas', ...fields }).toString() });
  if (!res.ok) throw new Error('aviso ' + res.status);
}
