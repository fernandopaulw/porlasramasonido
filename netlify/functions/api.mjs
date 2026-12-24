/* API de Música Inmersiva (Netlify Functions + Netlify Blobs).
   Rutas públicas:   GET /api/public · POST /api/codigo · POST /api/reservar · GET /api/foto/:id
   Rutas del panel:  /api/admin/...  (piden la contraseña ADMIN_PASSWORD, cargada en Netlify) */
import { getStore } from '@netlify/blobs';
import { createHash, timingSafeEqual, randomInt } from 'node:crypto';
import {
  R, SEAT_IDS, DEFAULT_MSGS, DEFAULT_PLACE, DEFAULT_PLACE_PHOTOS, isIso, isTime, digits, validCode, withCode, todayIso, addDaysIso,
  buildCtx, visible, upcoming, albumOf, customDayState, slotsFor, minIso, active, expired, firstPay, takenSet, codeUsed, holdTxt, resStart
} from '../../public/js/core.js';

export const config = { path: '/api/*' };

const DB_KEY = 'db';
const store = () => getStore({ name: 'musica-inmersiva', consistency: 'strong' });

/* Valores con los que arranca la base la primera vez. Después todo se cambia desde /admin. */
const DEFAULTS = {
  settings: {
    priceRoom: 90000,          // sesión personalizada, sala completa
    priceSeat: 12000,          // precio sugerido por butaca al crear una función
    gapMin: 30,
    holdMin: R.HOLD_MIN,       // minutos para mandar el comprobante
    payLink: 'porlasramas.bna',
    address: 'Calle Ceibo 3016, Puerto Iguazú',
    phone: '5493764245659',
    phoneShow: '+54 3764 245659',
    instagram: 'https://www.instagram.com/porlasramasonido',
    ...DEFAULT_PLACE,
    ...DEFAULT_MSGS
  },
  albums: [
    { id: 'a01', artist: 'Porcupine Tree', title: 'In Absentia', year: 2002, dur: 68, custom: true },
    { id: 'a02', artist: 'Queen', title: 'A Night at the Opera', year: 1975, dur: 43, custom: true },
    { id: 'a03', artist: 'Queen', title: 'The Game', year: 1980, dur: 35, custom: true },
    { id: 'a04', artist: 'Pink Floyd', title: 'The Dark Side of the Moon', year: 1973, dur: 42, custom: true },
    { id: 'a05', artist: 'Pink Floyd', title: 'Animals', year: 1977, dur: 41, custom: true },
    { id: 'a06', artist: 'Pink Floyd', title: 'Wish You Were Here', year: 1975, dur: 44, custom: true },
    { id: 'a07', artist: 'Led Zeppelin', title: 'Led Zeppelin IV', year: 1971, dur: 42, custom: true },
    { id: 'a08', artist: 'The Jimi Hendrix Experience', title: 'Electric Ladyland', year: 1968, dur: 75, custom: true },
    { id: 'a09', artist: 'King Crimson', title: 'Red', year: 1974, dur: 40, custom: true },
    { id: 'a10', artist: 'Daft Punk', title: 'Random Access Memories', year: 2013, dur: 74, custom: true }
  ],
  events: [],
  blocked: [],
  codes: [],
  photos: [
    { id: 'p1', cap: 'Foto de la sala · frente', ph: 'front', src: '' },
    { id: 'p2', cap: 'Foto de la sala · butacas', ph: 'seats', src: '' },
    { id: 'p3', cap: 'Foto de la sala · fondo', ph: 'back', src: '' }
  ],
  placePhotos: DEFAULT_PLACE_PHOTOS,
  res: []
};

/* ---------- respuestas ---------- */
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
const fail = (msg, status = 400) => json({ error: msg }, status);
class HttpError extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }
const bad = (msg, status = 400) => { throw new HttpError(msg, status); };

/* ---------- base de datos con escritura segura ---------- */
async function readDb() {
  const s = store();
  const got = await s.getWithMetadata(DB_KEY, { type: 'json' });
  if (got && got.data) return { db: normalize(got.data), etag: got.etag };
  const fresh = structuredClone(DEFAULTS);
  await s.setJSON(DB_KEY, fresh, { onlyIfNew: true });
  const again = await s.getWithMetadata(DB_KEY, { type: 'json' });
  return { db: normalize(again.data), etag: again.etag };
}
function normalize(db) {
  db.settings = Object.assign({}, DEFAULTS.settings, db.settings || {});
  for (const k of ['albums', 'events', 'blocked', 'codes', 'photos', 'res']) if (!Array.isArray(db[k])) db[k] = [];
  if (!Array.isArray(db.placePhotos)) db.placePhotos = structuredClone(DEFAULT_PLACE_PHOTOS);
  // mensajes guardados antes de que el lugar fuera editable
  for (const k of Object.keys(DEFAULT_MSGS)) db.settings[k] = String(db.settings[k]).replaceAll('SUM de La Cabaña de los Muñecos, {direccion}', '{lugar}, {direccion}');
  return db;
}
/* Lee, cambia y guarda. Si otra persona guardó en el medio, vuelve a intentar con los datos nuevos. */
async function update(fn) {
  for (let i = 0; i < 6; i++) {
    const { db, etag } = await readDb();
    const out = await fn(db);
    const { modified } = await store().setJSON(DB_KEY, db, { onlyIfMatch: etag });
    if (modified) return { db, out };
    await new Promise(r => setTimeout(r, 80 + Math.random() * 200));
  }
  bad('Hay mucho movimiento en este momento. Probá de nuevo en unos segundos.', 409);
}

/* ---------- utilidades ---------- */
const clean = (v, max = 120) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const num = (v, min = 0, max = 1e9) => Math.min(max, Math.max(min, Math.round(Number(v) || 0)));
const newId = p => p + randomInt(36 ** 6).toString(36).padStart(6, '0');
function newCode(db) {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c;
  do { c = 'MI-'; for (let i = 0; i < 4; i++) c += A[randomInt(A.length)]; } while (db.res.some(r => r.code === c));
  return c;
}
async function body(req) { try { return await req.json(); } catch { bad('Pedido inválido.'); } }

/* ---------- público ---------- */
function publicData(db) {
  const now = Date.now(), ctx = buildCtx(db, now), today = todayIso();
  const future = upcoming(ctx, now - 6 * 3600000);
  const vis = visible(ctx, now);
  return {
    now,
    settings: (({ priceRoom, gapMin, holdMin, payLink, address, phone, phoneShow, instagram, placeTitle, placeShort, placeText, mapsUrl }) => ({ priceRoom, gapMin, holdMin, payLink, address, phone, phoneShow, instagram, placeTitle, placeShort, placeText, mapsUrl }))(db.settings),
    albums: db.albums,
    events: future,
    visibleIds: vis.map(e => e.id),
    blocked: db.blocked.filter(d => d >= today),
    photos: db.photos.map(({ id, cap, ph, src }) => ({ id, cap, ph, src })),
    placePhotos: db.placePhotos.map(({ id, cap, src }) => ({ id, cap, src })),
    taken: Object.fromEntries(vis.map(e => [e.id, ctx.taken[e.id] || []])),
    customs: ctx.customs.filter(c => c.date >= addDaysIso(today, -1)).map(({ date, time, albumId }) => ({ date, time, albumId }))
  };
}
function findCode(db, v) {
  v = clean(v, 24).toUpperCase();
  return v ? db.codes.find(c => c.on && c.code === v) || null : null;
}
/* Revisa que el código sirva para ese tipo de reserva y que no haya llegado a su tope de personas */
function checkCode(db, c, kind, people = 1) {
  if (c.fun && kind === 'custom') bad('Ese código vale solo para las funciones programadas.');
  if (!c.max) return null;
  const left = Math.max(0, c.max - codeUsed(db, c.code));
  if (!left) bad('Ese código ya llegó a su límite de uso.');
  if (people > left) bad(left === 1 ? 'Con ese código queda lugar para 1 persona.' : `Con ese código queda lugar para ${left} personas.`);
  return left;
}
function publicRes(r, db) {
  return { code: r.code, kind: r.kind, seats: r.seats, people: r.people, name: r.name, phone: r.phone, albumId: r.albumId,
    date: r.date, time: r.time, subtotal: r.subtotal, disc: r.disc, total: r.total, paid: r.paid, status: r.status,
    created: r.created, hold: r.hold, firstPay: firstPay(r), settings: publicData(db).settings };
}

async function reservar(req) {
  const b = await body(req);
  const name = clean(b.name, 80), phone = clean(b.phone, 30);
  if (name.length < 2) bad('Escribí tu nombre y apellido.');
  if (digits(phone).length < 8) bad('Escribí un WhatsApp válido, con código de área.');
  const { db, out } = await update(db => {
    const now = Date.now(), ctx = buildCtx(db, now);
    let code = null;
    if (b.code) { code = findCode(db, b.code); if (!code) bad('Ese código de descuento no existe o ya no está activo.'); }
    const disc = code ? { code: code.code, pct: code.pct } : null;
    const base = { id: newId('r'), code: newCode(db), name, phone, paid: 0, status: 'pendiente', created: now, hold: db.settings.holdMin, disc };
    let r;
    if (b.kind === 'fixed') {
      const ev = visible(ctx, now).find(e => e.id === b.eventId);
      if (!ev) bad('Esa función ya no está disponible.');
      const seats = [...new Set(Array.isArray(b.seats) ? b.seats : [])].filter(s => SEAT_IDS.includes(s)).sort();
      if (!seats.length) bad('Elegí al menos una butaca en el plano.');
      const t = takenSet(ctx, ev.id);
      if (seats.some(s => t[s])) bad('Alguna butaca se acaba de reservar. Elegí otra.', 409);
      const subtotal = seats.length * ev.price;
      r = { ...base, kind: 'fixed', eventId: ev.id, seats, people: seats.length, albumId: ev.albumId, date: ev.date, time: ev.time, subtotal, total: withCode(subtotal, code) };
    } else if (b.kind === 'custom') {
      const a = db.albums.find(x => x.id === b.albumId && x.custom);
      if (!a) bad('Elegí un disco de la lista.');
      if (!isIso(b.date) || !isTime(b.time)) bad('Elegí el día y la hora.');
      if (customDayState(ctx, b.date, a.dur, minIso()) !== 'ok') bad('Ese día no está disponible. Elegí otro.', 409);
      if (!slotsFor(ctx, b.date, a.dur).find(x => x.t === b.time && x.free)) bad('Ese horario se acaba de ocupar. Elegí otro.', 409);
      const subtotal = db.settings.priceRoom;
      r = { ...base, kind: 'custom', seats: [], people: num(b.people, 1, R.SEATS), albumId: a.id, date: b.date, time: b.time, subtotal, total: withCode(subtotal, code) };
    } else bad('Tipo de reserva inválido.');
    if (code) checkCode(db, code, r.kind, r.people);
    if (r.total <= 0) { r.status = 'confirmada'; r.confirmedAt = now; } // invitado: no hay pago que esperar
    db.res.push(r);
    return r;
  });
  return json({ ok: true, reserva: publicRes(out, db) });
}

/* ---------- panel ---------- */
const sha = s => createHash('sha256').update(String(s)).digest();
async function requireAdmin(req) {
  const pass = process.env.ADMIN_PASSWORD;
  if (!pass) bad('Falta cargar la contraseña ADMIN_PASSWORD en Netlify.', 503);
  const got = req.headers.get('x-admin-key') || '';
  if (!timingSafeEqual(sha(got), sha(pass))) { await new Promise(r => setTimeout(r, 700)); bad('Contraseña incorrecta.', 401); }
}
const msgRule = k => v => String(v ?? '').trim() === '' ? DEFAULT_MSGS[k]
  : String(v).replace(/\r/g, '').replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').slice(0, 1500);
// acepta el link solo o el texto completo que copia Google Maps al compartir
const mapsRule = v => {
  v = String(v ?? '').trim(); if (!v) return '';
  const m = v.match(/https:\/\/[^\s"'<>]+/i);
  return m ? m[0].slice(0, 500) : bad('El link de Google Maps tiene que empezar con https://');
};
const SETTINGS_RULES = {
  placeTitle: v => clean(v, 80) || DEFAULT_PLACE.placeTitle, placeShort: v => clean(v, 80),
  placeText: v => String(v ?? '').replace(/\r/g, '').replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').trim().slice(0, 2000), mapsUrl: mapsRule,
  priceRoom: v => num(v), priceSeat: v => num(v), gapMin: v => num(v, 0, 240), holdMin: v => num(v, 5, 4320),
  payLink: v => clean(v, 300), address: v => clean(v, 160), phone: v => digits(v).slice(0, 20),
  phoneShow: v => clean(v, 40), instagram: v => clean(v, 200),
  ...Object.fromEntries(Object.keys(DEFAULT_MSGS).map(k => [k, msgRule(k)]))
};
function sanitize(section, value, db) {
  const arr = Array.isArray(value) ? value : bad('Datos inválidos.');
  switch (section) {
    case 'albums': return arr.slice(0, 500).map(a => ({ id: clean(a.id, 20) || newId('a'), title: clean(a.title, 120), artist: clean(a.artist, 120), year: num(a.year, 0, 2100) || null, dur: num(a.dur, 1, 300), custom: !!a.custom })).filter(a => a.title);
    case 'events': {
      const ev = arr.slice(0, 500).map(e => ({ id: clean(e.id, 20) || newId('e'), date: isIso(e.date) ? e.date : bad('Fecha inválida.'), time: isTime(e.time) ? e.time : bad('Hora inválida.'), albumId: clean(e.albumId, 20), price: num(e.price) }));
      const keep = new Set(ev.map(e => e.id)), now = Date.now();
      if (db.res.some(r => r.kind === 'fixed' && active(r, now) && !keep.has(r.eventId))) bad('Una función que querés quitar tiene reservas. Cancelalas antes.');
      return ev;
    }
    case 'blocked': return [...new Set(arr.filter(isIso))].sort();
    case 'codes': return arr.slice(0, 200).map(c => ({ code: clean(c.code, 20).toUpperCase(), pct: num(c.pct, 1, 100), on: !!c.on, max: num(c.max, 0, 999) || null, fun: !!c.fun })).filter(c => validCode(c.code))
      .filter((c, i, L) => L.findIndex(x => x.code === c.code) === i);
    case 'photos': case 'placePhotos': {
      const known = new Map(db[section].map(p => [p.id, p]));
      return arr.filter(p => known.has(p.id)).map(p => ({ ...known.get(p.id), cap: clean(p.cap, section === 'photos' ? 80 : 160) }));
    }
    default: bad('Sección desconocida.');
  }
}
function clashes(db, r) {
  const ctx = buildCtx(db);
  if (r.kind === 'fixed') { const t = takenSet(ctx, r.eventId); return r.seats.some(s => t[s]); }
  const a = albumOf(ctx, r.albumId);
  return !slotsFor(ctx, r.date, a.dur, r.id).find(x => x.t === r.time && x.free);
}
/* Invitación cargada desde el panel: sin cargo y confirmada. No tiene límite de anticipación ni de días bloqueados,
   pero no puede pisar butacas ni horarios ocupados. */
async function invitar(req) {
  const b = await body(req), name = clean(b.name, 80), phone = clean(b.phone, 30);
  if (name.length < 2) bad('Escribí el nombre del invitado.');
  if (phone && digits(phone).length < 8) bad('Revisá el WhatsApp: va con código de área. También podés dejarlo vacío.');
  const { db, out } = await update(db => {
    const now = Date.now(), ctx = buildCtx(db, now);
    const base = { id: newId('r'), code: newCode(db), name, phone, paid: 0, total: 0, status: 'confirmada', created: now, confirmedAt: now, disc: null, invite: true };
    let r;
    if (b.kind === 'fixed') {
      const ev = upcoming(ctx, now).find(e => e.id === b.eventId);
      if (!ev) bad('Elegí una función próxima.');
      const seats = [...new Set(Array.isArray(b.seats) ? b.seats : [])].filter(s => SEAT_IDS.includes(s)).sort();
      if (!seats.length) bad('Elegí al menos una butaca.');
      const t = takenSet(ctx, ev.id);
      if (seats.some(s => t[s])) bad('Alguna de esas butacas se acaba de ocupar. Elegí otra.', 409);
      r = { ...base, kind: 'fixed', eventId: ev.id, seats, people: seats.length, albumId: ev.albumId, date: ev.date, time: ev.time, subtotal: seats.length * ev.price };
    } else if (b.kind === 'custom') {
      const a = db.albums.find(x => x.id === b.albumId);
      if (!a) bad('Elegí un disco.');
      if (!isIso(b.date) || !isTime(b.time)) bad('Elegí el día y la hora.');
      r = { ...base, kind: 'custom', seats: [], people: num(b.people, 1, R.SEATS), albumId: a.id, date: b.date, time: b.time, subtotal: db.settings.priceRoom };
      if (+resStart(r) <= now) bad('Ese horario ya pasó.');
      if (!slotsFor(ctx, b.date, a.dur).find(x => x.t === b.time && x.free)) bad('Ese horario está ocupado. Elegí otro.', 409);
    } else bad('Tipo de invitación inválido.');
    db.res.push(r);
    return r.id;
  });
  return json({ db, now: Date.now(), id: out });
}
async function admin(req, parts) {
  await requireAdmin(req);
  const [what, id] = parts;
  if (what === 'login') return json({ ok: true });
  if (what === 'db' && req.method === 'GET') { const { db } = await readDb(); return json({ db, now: Date.now() }); }
  if (what === 'config' && req.method === 'PUT') {
    const b = await body(req);
    const { db, out: removed } = await update(db => {
      if (b.section === 'settings') {
        for (const [k, f] of Object.entries(SETTINGS_RULES)) if (k in (b.value || {})) db.settings[k] = f(b.value[k]);
        return [];
      }
      const gone = ['photos', 'placePhotos'].includes(b.section) ? db[b.section].filter(p => !(b.value || []).some(x => x.id === p.id)) : [];
      db[b.section] = sanitize(b.section, b.value, db);
      // si cambia la fecha, la hora o el disco de una función, sus reservas quedan con los datos nuevos
      if (b.section === 'events') for (const r of db.res) {
        const e = r.kind === 'fixed' && r.status !== 'cancelada' && db.events.find(x => x.id === r.eventId);
        if (e) { if (r.date !== e.date || r.time !== e.time) r.infoAt = null; r.date = e.date; r.time = e.time; r.albumId = e.albumId; }
      }
      return gone;
    });
    for (const p of removed) if (p.blob) await store().delete('foto/' + p.blob);
    return json({ db, now: Date.now() });
  }
  if (what === 'reserva' && req.method === 'POST') {
    const b = await body(req);
    const { db, out } = await update(db => {
      if (b.action === 'purge') { // borra todas las canceladas
        const n = db.res.length; db.res = db.res.filter(x => x.status !== 'cancelada');
        return n === db.res.length ? 'No hay reservas canceladas' : 'Reservas canceladas borradas';
      }
      const r = db.res.find(x => x.id === b.id);
      if (!r) bad('No encontramos esa reserva.', 404);
      const now = Date.now();
      if (b.action === 'ok') {
        if (r.status !== 'pendiente') bad('Esa reserva no está pendiente.');
        if (expired(r, now) && clashes(db, r)) bad('Ese lugar ya lo tomó otra reserva. No se puede confirmar.', 409);
        r.paid = firstPay(r); r.status = 'confirmada'; r.confirmedAt = now; return 'Reserva confirmada';
      }
      if (b.action === 'bal') { if (r.status !== 'confirmada') bad('La reserva no está confirmada.'); r.paid = r.total; return 'Saldo registrado'; }
      // lista del evento: llegada y avisos enviados (on: true marca, false desmarca)
      const MARKS = { arrive: 'arrivedAt', info: 'infoAt', late: 'lateAt' };
      if (Object.hasOwn(MARKS, b.action)) {
        if (r.status !== 'confirmada') bad('La reserva no está confirmada.');
        r[MARKS[b.action]] = b.on ? now : null;
        return b.action === 'arrive' ? (b.on ? 'Llegada registrada' : 'Llegada desmarcada') : 'Listo';
      }
      if (b.action === 'cancel') { r.status = 'cancelada'; return 'Reserva cancelada: el lugar quedó libre'; }
      if (b.action === 'restore') {
        if (r.status !== 'cancelada' && !expired(r, now)) bad('Esa reserva no está cancelada.');
        if (clashes(db, r)) bad('Ese lugar ya está ocupado por otra reserva.', 409);
        if (r.total <= 0) { r.status = 'confirmada'; r.confirmedAt = now; r.arrivedAt = r.infoAt = r.lateAt = null; return 'Invitación restaurada y confirmada'; }
        r.status = 'pendiente'; r.paid = 0; r.created = now; r.hold = db.settings.holdMin; r.arrivedAt = r.infoAt = r.lateAt = null; return 'Reserva restaurada como pendiente: tiene ' + holdTxt(r.hold);
      }
      if (b.action === 'delete') {
        if (r.status !== 'cancelada') bad('Solo se pueden borrar las reservas canceladas.');
        db.res = db.res.filter(x => x !== r); return 'Reserva borrada';
      }
      bad('Acción desconocida.');
    });
    return json({ db, now: Date.now(), msg: out });
  }
  if (what === 'invitar' && req.method === 'POST') return await invitar(req);
  if (what === 'foto' && req.method === 'POST') {
    const u = new URL(req.url), pid = clean(u.searchParams.get('id'), 20), set = u.searchParams.get('set') === 'placePhotos' ? 'placePhotos' : 'photos', type = req.headers.get('content-type') || '';
    if (!/^image\/(jpeg|png|webp)$/.test(type)) bad('Subí una imagen JPG, PNG o WebP.');
    const buf = await req.arrayBuffer();
    if (!buf.byteLength || buf.byteLength > 4.5 * 1024 * 1024) bad('La imagen tiene que pesar menos de 4,5 MB.');
    const blob = newId('f');
    await store().set('foto/' + blob, buf, { metadata: { type } });
    let old = null;
    const { db } = await update(db => {
      const p = db[set].find(x => x.id === pid);
      if (p) { old = p.blob; p.blob = blob; p.src = '/api/foto/' + blob; }
      else db[set].push({ id: newId('p'), cap: clean(u.searchParams.get('cap'), 80) || (set === 'photos' ? 'Foto de la sala' : db.settings.placeTitle), blob, src: '/api/foto/' + blob });
    });
    if (old) await store().delete('foto/' + old);
    return json({ db, now: Date.now() });
  }
  return fail('Ruta desconocida.', 404);
}

/* ---------- entrada ---------- */
export default async (req) => {
  const parts = new URL(req.url).pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
  try {
    if (parts[0] === 'public' && req.method === 'GET') { const { db } = await readDb(); return json(publicData(db)); }
    if (parts[0] === 'codigo' && req.method === 'POST') {
      const b = await body(req); const { db } = await readDb(); const c = findCode(db, b.code);
      if (!c) return fail('Ese código no existe o ya no está activo.', 404);
      return json({ ok: true, code: c.code, pct: c.pct, left: checkCode(db, c, b.kind) });
    }
    if (parts[0] === 'reservar' && req.method === 'POST') return await reservar(req);
    if (parts[0] === 'foto' && parts[1] && req.method === 'GET') {
      const got = await store().getWithMetadata('foto/' + clean(parts[1], 20), { type: 'arrayBuffer' });
      if (!got) return new Response('No encontrada', { status: 404 });
      return new Response(got.data, { headers: { 'content-type': got.metadata?.type || 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable' } });
    }
    if (parts[0] === 'admin') return await admin(req, parts.slice(1));
    return fail('Ruta desconocida.', 404);
  } catch (e) {
    if (e instanceof HttpError) return fail(e.message, e.status);
    console.error(e);
    return fail('Error del servidor. Probá de nuevo en un rato.', 500);
  }
};
