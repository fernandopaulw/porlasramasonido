import {
  R, SEAT_IDS, at, addMin, addDaysIso, todayIso, weekdayOf, digits, hm, longDate, whenTxt, money, cap, monthTitle,
  F_MON, F_WK, withCode, depositOf, limitOf, albumOf, evStart, slotsFor, customDayState, minIso, placeLine, noticeOf, sendNotice, holdTxt
} from '/js/core.js';
import { ticketBlob, ticketName } from '/admin/ticket.js';

/* ================= utilidades ================= */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 3200); }
async function api(path, opts = {}) {
  const res = await fetch('/api/' + path, { headers: { 'content-type': 'application/json' }, ...opts });
  let data = {}; try { data = await res.json(); } catch {}
  if (!res.ok) throw new Error(data.error || 'No pudimos conectar. Probá de nuevo.');
  return data;
}

/* ================= datos ================= */
let P = null;          // datos públicos que manda el servidor
let ctx = null;        // contexto de disponibilidad (mismo formato que usa el servidor)
const isLink = v => /^https?:\/\//i.test(String(v || '').trim());
async function load() {
  P = await api('public');
  ctx = { albums: P.albums, events: P.events, settings: P.settings, blocked: P.blocked, customs: P.customs, taken: P.taken };
}
const album = id => albumOf(ctx, id);
const visibleEvents = () => P.visibleIds.map(id => P.events.find(e => e.id === id)).filter(Boolean);
const takenOf = id => Object.fromEntries((P.taken[id] || []).map(s => [s, 1]));

/* ================= plano de la sala ================= */
const COLS = [317, 487, 658], ROWS = [563, 710, 857], RL = ['A', 'B', 'C'];
function speaker(cx, cy, lab) { const w = 90, h = 125, x = cx - w / 2, y = cy - h / 2; return `<g class="spk"><rect class="b" x="${x}" y="${y}" width="${w}" height="${h}" rx="9"/><circle cx="${cx}" cy="${y + 30}" r="13"/><circle cx="${cx}" cy="${y + h - 42}" r="29"/><circle class="f" cx="${cx}" cy="${y + h - 42}" r="11"/><text x="${cx}" y="${y + h + 34}">${lab}</text></g>`; }
const SUB = '<g class="spk"><rect class="b" x="478" y="28" width="123" height="108" rx="6"/><circle cx="540" cy="82" r="44"/><circle cx="540" cy="82" r="29"/><circle class="f" cx="540" cy="82" r="9"/><path d="M490 142h28l-4 10h-20zM562 142h28l-4 10h-20z" fill="#34486f"/></g>';
function chair(x, y, id, cls, it, st) {
  const a = it ? ` role="checkbox" tabindex="${st === 'taken' ? -1 : 0}" aria-checked="${st === 'sel'}" aria-disabled="${st === 'taken'}" aria-label="Butaca ${id}, ${st === 'taken' ? 'ocupada' : st === 'sel' ? 'elegida' : 'libre'}" data-seat="${id}"` : ' aria-hidden="true"';
  return `<g class="seat ${cls}" transform="translate(${x},${y})"${a}><path class="cush" d="M0 0H107V60Q107 90 53.5 90Q0 90 0 60Z"/><path class="arm" d="M-6 72Q-6 109 30 109H77Q113 109 113 72"/>${st === 'taken' ? '<path d="M36 28L71 62M71 28L36 62" stroke="#33405a" stroke-width="4" stroke-linecap="round" fill="none"/>' : `<text class="lbl" x="53.5" y="52">${id}</text>`}<rect x="-22" y="-12" width="151" height="140" fill="transparent"/></g>`;
}
function roomSVG({ taken = {}, sel = {}, interactive = false } = {}) {
  let s = `<svg viewBox="0 0 1080 1290" role="img" aria-label="Plano de la sala: tres parlantes al frente, dos atrás, un subwoofer y nueve butacas" xmlns="http://www.w3.org/2000/svg">${SUB}${speaker(262, 232, 'L')}${speaker(540, 232, 'C')}${speaker(818, 232, 'R')}${speaker(80, 1180, 'SL')}${speaker(1000, 1180, 'SR')}<text class="sl" x="540" y="400">FRENTE</text><text class="sl" x="540" y="1110">FONDO</text>`;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { const id = RL[r] + (c + 1), st = taken[id] ? 'taken' : (sel[id] ? 'sel' : 'free'); s += chair(COLS[c], ROWS[r], id, (interactive ? 'i ' : 'static ') + st, interactive, st); }
  return s + '</svg>';
}

/* ================= fotos de la sala ================= */
const PH = { front: '<g fill="none" stroke="#34486f" stroke-width="2"><rect x="70" y="18" width="14" height="20" rx="2"/><rect x="116" y="18" width="14" height="20" rx="2"/><rect x="93" y="14" width="14" height="24" rx="2"/></g><g fill="#0d1a33" stroke="#2f9c8c" stroke-width="1.5"><rect x="70" y="86" width="22" height="18" rx="9"/><rect x="89" y="86" width="22" height="18" rx="9"/><rect x="108" y="86" width="22" height="18" rx="9"/></g>', seats: '<g fill="#0d1a33" stroke="#2f9c8c" stroke-width="1.5"><rect x="40" y="60" width="26" height="22" rx="10"/><rect x="87" y="60" width="26" height="22" rx="10"/><rect x="134" y="60" width="26" height="22" rx="10"/><rect x="40" y="96" width="26" height="22" rx="10"/><rect x="87" y="96" width="26" height="22" rx="10"/><rect x="134" y="96" width="26" height="22" rx="10"/></g>', back: '<g fill="none" stroke="#34486f" stroke-width="2"><rect x="20" y="70" width="16" height="24" rx="2"/><rect x="164" y="70" width="16" height="24" rx="2"/></g>' };
const shotHTML = p => p.src ? `<div class="shot"><img src="${esc(p.src)}" alt="${esc(p.cap)}" loading="lazy"><span>${esc(p.cap)}</span></div>` : `<div class="shot" role="img" aria-label="Lugar para una foto de la sala"><svg viewBox="0 0 200 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${PH[p.ph] || PH.seats}</svg><span>${esc(p.cap)}</span></div>`;
function renderShots() { const el = $('#shots'); el.innerHTML = P.photos.map(shotHTML).join(''); el.hidden = !P.photos.length; }

/* ================= calendario ================= */
const CAL = {};
const ST_LBL = { off: ', no disponible', blocked: ', no disponible', full: ', sin horarios libres', ok: '' };
function calMount(id, opt) { const c = CAL[id] = Object.assign(CAL[id] || {}, opt); if (c.y == null) { const [y, m] = (c.start || todayIso()).split('-').map(Number); c.y = y; c.m = m - 1; } calRender(id); }
function calRender(id) {
  const c = CAL[id], el = document.getElementById(id); if (!el) return;
  const first = `${c.y}-${String(c.m + 1).padStart(2, '0')}-01`, lead = (weekdayOf(first) + 6) % 7, days = new Date(Date.UTC(c.y, c.m + 1, 0)).getUTCDate();
  const [ty, tm] = todayIso().split('-').map(Number), atMin = c.y < ty || (c.y === ty && c.m <= tm - 1);
  let h = `<div class="cal-h"><button type="button" class="cal-nav" data-calnav="${id}" data-dir="-1" aria-label="Mes anterior"${atMin ? ' disabled' : ''}>‹</button><b>${esc(monthTitle(c.y, c.m))}</b><button type="button" class="cal-nav" data-calnav="${id}" data-dir="1" aria-label="Mes siguiente">›</button></div><div class="cal-g">`;
  ['L', 'M', 'M', 'J', 'V', 'S', 'D'].forEach(w => { h += `<span class="wd" aria-hidden="true">${w}</span>`; });
  for (let i = 0; i < lead; i++) h += '<span></span>';
  const sel = c.sel ? c.sel() : null;
  for (let d = 1; d <= days; d++) {
    const di = addDaysIso(first, d - 1), st = c.state(di);
    h += `<button type="button" class="cd ${st}${di === sel ? ' sel' : ''}" data-cal="${id}" data-d="${di}"${st !== 'ok' ? ' disabled' : ''} aria-pressed="${di === sel}" aria-label="${esc(longDate(di) + (ST_LBL[st] || ''))}">${d}</button>`;
  }
  el.innerHTML = h + '</div>';
}

/* ================= funciones programadas ================= */
function renderEvents() {
  const list = visibleEvents(), el = $('#evList');
  if (!list.length) { el.innerHTML = '<p class="empty">Estamos preparando las próximas fechas. Escribinos por WhatsApp y te avisamos.</p>'; return; }
  el.innerHTML = list.map(e => {
    const a = album(e.albumId), n = (P.taken[e.id] || []).length, free = R.SEATS - n, d = evStart(e);
    let dots = ''; for (let i = 0; i < R.SEATS; i++) dots += `<i class="${i < n ? 't' : ''}"></i>`;
    const cls = free === 0 ? 'out' : (free <= 3 ? 'low' : '');
    return `<article class="ev"><div class="d">${esc(e.date.slice(8).replace(/^0/, ''))}<small>${esc(F_MON.format(d).replace('.', ''))}</small></div>
      <div><h3>${esc(a.title)}</h3><p class="art">${esc(a.artist)}${a.year ? ' · ' + a.year : ''}</p><p class="when">${esc(F_WK.format(d))} · ${esc(e.time)} hs · <b>${a.dur} min</b></p></div>
      <div class="meta"><div class="price">${money(e.price)}<small>por butaca</small></div><div class="dots" aria-hidden="true">${dots}</div><div class="left ${cls}">${free === 0 ? 'Agotado' : free + (free === 1 ? ' butaca libre' : ' butacas libres')}</div></div>
      <div class="act"><button class="btn" data-book="${esc(e.id)}"${free === 0 ? ' disabled' : ''}>${free === 0 ? 'Agotado' : 'Elegir butaca'}</button></div></article>`;
  }).join('');
}
let bk = null;
function openBook(evId) {
  const e = P.events.find(x => x.id === evId); if (!e) return;
  bk = { ev: e, sel: {}, code: null, busy: false };
  const a = album(e.albumId);
  $('#bkBox').innerHTML = `<button class="x" data-close="ovBook" aria-label="Cerrar">×</button><div class="bk">
   <div><div class="map" id="bkMap"></div><div class="legend"><span><i></i>Libre</span><span><i class="s"></i>Elegida</span><span><i class="t"></i>Ocupada</span></div></div>
   <div><div class="eyebrow">Elegí tus butacas</div><h3 id="bkTitle">${esc(a.title)}</h3><p class="when">${esc(a.artist)} · ${a.dur} min<br>${esc(whenTxt(evStart(e)))}</p>
   <div class="lbl">Butacas</div><div class="chips" id="bkChips"></div>
   <div class="fld"><label for="bName">Nombre y apellido</label><input type="text" id="bName" autocomplete="name" maxlength="80"></div>
   <div class="fld"><label for="bPhone">Tu WhatsApp</label><input type="tel" id="bPhone" autocomplete="tel" placeholder="+54 …" maxlength="30"></div>
   <div class="fld"><label for="bCode">Código de descuento (opcional)</label><div class="codebox"><input type="text" id="bCode" maxlength="20" autocomplete="off" placeholder="Tu código"><button class="btn ghost sm" type="button" data-code="b">Aplicar</button></div><p class="codemsg" id="bCodeMsg" aria-live="polite"></p></div>
   <div class="tot"><span id="bLbl">Total</span><b id="bTot">$0</b></div>
   <p class="err" id="bErr" role="alert"></p>
   <button class="btn" id="bGo" type="button">Reservar</button>
   <p class="note" id="bNote"></p></div></div>`;
  drawBook(); show('ovBook');
}
const isFree = c => !!c && c.pct >= 100;
function drawBook() {
  if (!bk.busy) $('#bGo').textContent = isFree(bk.code) ? 'Confirmar mi lugar' : 'Reservar';
  $('#bNote').textContent = isFree(bk.code) ? 'Tu entrada es sin cargo. Al confirmar te mostramos el ticket.' : 'Se paga el total por transferencia. En el paso siguiente te mostramos el alias.';
  $('#bkMap').innerHTML = roomSVG({ interactive: true, taken: takenOf(bk.ev.id), sel: bk.sel });
  const ids = Object.keys(bk.sel).sort();
  $('#bkChips').innerHTML = ids.length ? ids.map(s => `<span class="chip">${s}</span>`).join('') : '<span class="hint">Tocá una butaca del plano.</span>';
  const sub = ids.length * bk.ev.price;
  $('#bTot').textContent = money(withCode(sub, bk.code));
  $('#bLbl').textContent = `Total · ${ids.length} ${ids.length === 1 ? 'butaca' : 'butacas'}` + (bk.code && sub ? ` · −${bk.code.pct}% (${money(sub)})` : '');
}
function toggleSeat(id) {
  if (!SEAT_IDS.includes(id) || takenOf(bk.ev.id)[id]) return;
  if (bk.sel[id]) delete bk.sel[id]; else bk.sel[id] = 1;
  const f = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-seat');
  drawBook(); if (f) { const n = $(`[data-seat="${f}"]`, $('#bkMap')); if (n) n.focus(); }
}
async function confirmBook() {
  if (bk.busy) return;
  const ids = Object.keys(bk.sel).sort(), er = $('#bErr'), name = $('#bName').value.trim(), ph = $('#bPhone').value.trim();
  if (!ids.length) { er.textContent = 'Elegí al menos una butaca en el plano.'; return; }
  if (name.length < 2) { er.textContent = 'Escribí tu nombre y apellido.'; $('#bName').focus(); return; }
  if (digits(ph).length < 8) { er.textContent = 'Escribí un WhatsApp válido, con código de área.'; $('#bPhone').focus(); return; }
  er.textContent = ''; if (!await codeReady('b')) { er.textContent = 'Revisá el código, o borralo para seguir sin descuento.'; return; }
  if (bk.busy) return; bk.busy = true; const btn = $('#bGo'); btn.disabled = true; btn.textContent = 'Reservando…';
  try {
    const { reserva } = await api('reservar', { method: 'POST', body: JSON.stringify({ kind: 'fixed', eventId: bk.ev.id, seats: ids, name, phone: ph, code: bk.code ? bk.code.code : '' }) });
    hide('ovBook'); done(reserva); refresh();
  } catch (e) {
    er.textContent = e.message; bk.busy = false; btn.disabled = false; drawBook();
    try { await load(); bk.sel = Object.fromEntries(Object.keys(bk.sel).filter(s => !takenOf(bk.ev.id)[s]).map(s => [s, 1])); drawBook(); renderEvents(); } catch {}
  }
}

/* ================= sesión personalizada ================= */
const C = { album: null, date: null, time: null, people: 4, code: null, busy: false };
function renderAlbums() {
  const list = P.albums.filter(a => a.custom);
  if (!list.some(a => a.id === C.album)) C.album = list.length ? list[0].id : null;
  $('#albList').innerHTML = list.length ? list.map(a => `<label class="alb"><input type="radio" name="alb" value="${esc(a.id)}"${a.id === C.album ? ' checked' : ''}><span class="r"></span><span class="t"><b>${esc(a.title)}</b><span class="s">${esc(a.artist)}${a.year ? ' · ' + a.year : ''}</span> <span class="dur">· ${a.dur} min</span></span></label>`).join('') : '<p class="hint">Todavía no hay discos cargados.</p>';
}
function mountCustomCal() {
  const dur = album(C.album).dur, min = minIso();
  if (C.date && customDayState(ctx, C.date, dur, min) !== 'ok') { C.date = null; C.time = null; }
  calMount('cCal', { start: C.date || min, state: di => customDayState(ctx, di, dur, min), sel: () => C.date, pick: di => { C.date = di; C.time = null; calRender('cCal'); renderSlots(); } });
}
function dayNote(di) {
  const ev = P.events.filter(e => e.date === di), cs = P.customs.filter(r => r.date === di), parts = [];
  if (ev.length) parts.push('función programada a las ' + ev.map(e => e.time).join(', '));
  if (cs.length) parts.push(cs.length === 1 ? 'otra sesión reservada' : cs.length + ' sesiones reservadas');
  return parts.length ? `Ese día hay ${parts.join(' y ')}. Los horarios tachados se superponen.` : '';
}
function renderSlots() {
  const a = album(C.album);
  if (!C.date) { $('#cSlots').innerHTML = '<p class="hint" style="margin:.4rem 0 0">Elegí un día en el calendario.</p>'; $('#cDayInfo').textContent = ''; renderCustomSum(); return; }
  const L = slotsFor(ctx, C.date, a.dur);
  if (C.time && !L.find(x => x.t === C.time && x.free)) C.time = null;
  $('#cSlots').innerHTML = `<div class="slots" role="group" aria-label="Horarios">${L.map(x => `<button type="button" class="slot${x.t === C.time ? ' sel' : ''}" data-slot="${x.t}"${x.free ? '' : ' disabled'} aria-pressed="${x.t === C.time}" aria-label="${x.t}${x.free ? '' : ', ocupado'}">${x.t}</button>`).join('')}</div>`;
  $('#cDayInfo').textContent = (C.time ? `Termina aprox. ${hm(addMin(at(C.date, C.time), a.dur))} hs. ` : '') + dayNote(C.date);
  renderCustomSum();
}
function renderCustomSum() {
  if (!C.busy) $('#cForm button[type=submit]').textContent = isFree(C.code) ? 'Confirmar sin cargo' : 'Reservar la sala';
  const a = album(C.album), sub = P.settings.priceRoom, p = withCode(sub, C.code), dep = depositOf(p);
  $('#pOut').textContent = C.people;
  const lim = C.date && C.time ? addMin(at(C.date, C.time), -R.LIMIT_H * 60) : null;
  $('#cSum').innerHTML = `<dt>Disco</dt><dd>${C.album ? esc(a.title) : '—'}</dd><dt>Duración</dt><dd>${C.album ? a.dur + ' min' : '—'}</dd><dt>Día</dt><dd>${C.date ? esc(longDate(C.date)) : '—'}</dd><dt>Hora</dt><dd>${C.time ? C.time + ' a ' + hm(addMin(at(C.date, C.time), a.dur)) + ' hs' : '—'}</dd><dt>Personas</dt><dd>${C.people}</dd><dt>Sala completa</dt><dd>${money(sub)}</dd>${C.code ? `<dt>Descuento ${esc(C.code.code)}</dt><dd>−${C.code.pct}% · ${money(sub - p)}</dd><dt>Total</dt><dd>${money(p)}</dd>` : ''}`;
  $('#cDep').textContent = money(dep); $('#cBal').textContent = money(p - dep);
  $('#cBalLbl').textContent = lim ? `Saldo · hasta ${whenTxt(lim)}` : 'Saldo · hasta 24 h antes';
}
async function submitCustom(ev) {
  ev.preventDefault(); if (C.busy) return;
  const er = $('#cErr'), name = $('#cName').value.trim(), ph = $('#cPhone').value.trim();
  const bad = (t, f) => { er.textContent = t; if (f) $(f).focus(); };
  if (!C.album) return bad('Elegí un disco.');
  if (!C.date) return bad('Elegí un día en el calendario.');
  if (!C.time) return bad('Elegí la hora de inicio.');
  if (name.length < 2) return bad('Escribí tu nombre y apellido.', '#cName');
  if (digits(ph).length < 8) return bad('Escribí un WhatsApp válido, con código de área.', '#cPhone');
  er.textContent = ''; if (!await codeReady('c')) return bad('Revisá el código, o borralo para seguir sin descuento.');
  if (C.busy) return; C.busy = true; const btn = $('#cForm button[type=submit]'); btn.disabled = true; btn.textContent = 'Reservando…';
  try {
    const { reserva } = await api('reservar', { method: 'POST', body: JSON.stringify({ kind: 'custom', albumId: C.album, date: C.date, time: C.time, people: C.people, name, phone: ph, code: C.code ? C.code.code : '' }) });
    C.date = null; C.time = null; C.code = null; $('#cCode').value = ''; $('#cCodeMsg').textContent = '';
    done(reserva); await refresh();
  } catch (e) { er.textContent = e.message; try { await load(); mountCustomCal(); renderSlots(); } catch {} }
  finally { C.busy = false; btn.disabled = false; renderCustomSum(); }
}

/* ================= códigos de descuento ================= */
async function applyCode(w) {
  const inp = $(w === 'b' ? '#bCode' : '#cCode'), msg = $(w === 'b' ? '#bCodeMsg' : '#cCodeMsg'), v = inp.value.trim().toUpperCase();
  inp.value = v; let c = null;
  if (v) {
    try { const r = await api('codigo', { method: 'POST', body: JSON.stringify({ code: v, kind: w === 'b' ? 'fixed' : 'custom' }) }); c = { code: r.code, pct: r.pct }; msg.className = 'codemsg ok'; msg.textContent = (isFree(c) ? `Código ${c.code} aplicado: tu entrada es sin cargo.` : `Código ${c.code} aplicado: ${c.pct}% de descuento.`) + (r.left ? ` Alcanza para ${r.left} ${r.left === 1 ? 'persona' : 'personas'}.` : ''); }
    catch (e) { msg.className = 'codemsg bad'; msg.textContent = e.message; }
  } else { msg.className = 'codemsg'; msg.textContent = ''; }
  if (w === 'b') { bk.code = c; drawBook(); } else { C.code = c; renderCustomSum(); }
}

/* Si escribió un código y no tocó Aplicar, se aplica al reservar */
async function codeReady(w) {
  const st = w === 'b' ? bk : C, v = $(w === 'b' ? '#bCode' : '#cCode').value.trim().toUpperCase();
  if (v !== (st.code ? st.code.code : '')) await applyCode(w);
  return !v || !!(st.code && st.code.code === v);
}

/* ================= pago por transferencia y WhatsApp ================= */
function payBlock(amount) {
  const v = String(P.settings.payLink || '').trim();
  const how = isLink(v) ? `<div class="alias"><a class="btn" href="${esc(v)}" target="_blank" rel="noopener">Ir al link de pago</a></div><p class="note" style="margin:0">${esc(v)}</p>` : `<div class="alias"><b id="aliasTxt">${esc(v)}</b><button class="btn ghost sm" data-copy="alias" type="button">Copiar alias</button></div>`;
  return `<div class="paybox"><span class="lbl">${isLink(v) ? 'Pagá con este link' : 'Transferí al alias'}</span>${how}<div class="tot" style="margin:0;padding-top:.6rem"><span>Monto</span><b>${money(amount)}</b></div></div>`;
}
function waMsg(r) {
  const a = album(r.albumId), amt = r.firstPay, start = at(r.date, r.time);
  const L = [r.kind === 'fixed' ? 'Hola! Reservé en Música Inmersiva. Te envío el comprobante de la transferencia.' : 'Hola! Reservé una sesión de Música Inmersiva. Te envío el comprobante de la seña.', '',
    'Código: ' + r.code, 'Modalidad: ' + (r.kind === 'fixed' ? 'Función programada' : 'Sesión personalizada (sala completa)'), `Disco: ${a.title} · ${a.artist} (${a.dur} min)`, 'Fecha: ' + whenTxt(start),
    r.kind === 'fixed' ? 'Butacas: ' + r.seats.join(', ') : 'Personas: ' + r.people, 'A nombre de: ' + r.name, 'Mi WhatsApp: ' + r.phone,
    ...(r.disc ? [`Descuento: código ${r.disc.code} (−${r.disc.pct}%, antes ${money(r.subtotal)})`] : []), 'Total: ' + money(r.total), (r.kind === 'fixed' ? 'Transferí: ' : 'Seña transferida: ') + money(amt)];
  if (r.kind === 'custom') L.push(`Saldo: ${money(r.total - amt)} (hasta el ${whenTxt(limitOf(r)).toLowerCase()})`);
  L.push('Lugar: ' + P.settings.address);
  return L.join('\n');
}
const waLink = txt => `https://wa.me/${P.settings.phone}?text=${encodeURIComponent(txt)}`;
/* Invitado (total $0): queda confirmado en el momento y ve su ticket */
let tkFile = null, tkUrl = '';
async function doneFree(r) {
  const a = album(r.albumId), code = r.code;
  tkFile = null; if (tkUrl) { URL.revokeObjectURL(tkUrl); tkUrl = ''; }
  const msg = `Hola! Confirmé mi lugar en Música Inmersiva con una invitación.\n\nCódigo: ${code}\nDisco: ${a.title} · ${a.artist}\nFecha: ${whenTxt(at(r.date, r.time))}\n${r.kind === 'fixed' ? 'Butacas: ' + r.seats.join(', ') : 'Personas: ' + r.people}\nA nombre de: ${r.name}`;
  $('#dnBox').innerHTML = `<button class="x" data-close="ovDone" aria-label="Cerrar">×</button><div class="eyebrow">Reserva confirmada · sin cargo</div><h3 id="dnTitle">¡Te esperamos!</h3><div class="code">${esc(code)}</div>
   <p class="note"><b>Guardá tu ticket ahora:</b> es tu entrada y la vas a mostrar al ingresar.</p>
   <div class="acts" id="tkActs" hidden></div>
   <div id="tkBox" class="tkbox"><p class="loading">Preparando tu ticket…</p></div>
   <div class="acts"><a class="btn ghost sm" href="${esc(waLink(msg))}" target="_blank" rel="noopener">Escribirnos por WhatsApp</a></div>`;
  show('ovDone');
  try {
    const blob = await ticketBlob(r, P);
    if ($('#dnBox .code')?.textContent !== code) return;
    tkFile = new File([blob], ticketName(r), { type: 'image/png' }); tkUrl = URL.createObjectURL(blob);
    let share = false; try { share = !!(navigator.canShare && navigator.canShare({ files: [tkFile] })); } catch {}
    $('#tkActs').innerHTML = `<a class="btn" href="${tkUrl}" download="${esc(tkFile.name)}">Descargar ticket</a>${share ? '<button class="btn ghost" id="tkShare" type="button">Compartir</button>' : ''}`;
    $('#tkActs').hidden = false;
    $('#tkBox').innerHTML = `<img src="${tkUrl}" alt="Tu ticket: ${esc(a.title)}, ${esc(whenTxt(at(r.date, r.time)))}, código ${esc(code)}" width="1080" height="1920"><p class="note">Si el botón no lo descarga, mantené apretada la imagen y elegí Guardar.</p>`;
  } catch { const b = $('#tkBox'); if (b) b.innerHTML = '<p class="note">No pudimos generar la imagen. Tu lugar está confirmado: anotá el código o escribinos por WhatsApp y te mandamos el ticket.</p>'; }
}
function done(r) {
  sendNotice(noticeOf(r, album(r.albumId))).catch(() => {}); // si el aviso falla, la reserva queda hecha igual
  if (r.total <= 0) { doneFree(r); return; }
  const amt = r.firstPay, msg = waMsg(r);
  $('#dnBox').innerHTML = `<button class="x" data-close="ovDone" aria-label="Cerrar">×</button><div class="eyebrow">Reserva registrada · falta tu pago</div><h3 id="dnTitle">${r.kind === 'fixed' ? 'Te guardamos las butacas' : 'Te guardamos la sala'}</h3><div class="code">${esc(r.code)}</div>
   <p class="note">${r.kind === 'fixed' ? `Butacas ${esc(r.seats.join(', '))} · ${esc(whenTxt(at(r.date, r.time)).toLowerCase())}.` : `Seña del 50%. El saldo de ${money(r.total - amt)} se paga hasta el ${esc(whenTxt(limitOf(r)).toLowerCase())}.`}</p>
   ${payBlock(amt)}
   <p class="note" style="margin-top:1.1rem"><b>Después de transferir</b>, mandanos el comprobante por WhatsApp. El mensaje ya tiene tus datos: solo adjuntá la captura. Te confirmamos la reserva cuando lo revisemos.</p>
   <p class="note" style="color:var(--warn)">Tenés ${holdTxt(r.hold || R.HOLD_MIN)} para enviar el comprobante. Si no llega, el lugar se libera.</p>
   <pre class="msg" id="dnMsg">${esc(msg)}</pre>
   <div class="acts"><a class="btn wa" href="${esc(waLink(msg))}" target="_blank" rel="noopener">Enviar comprobante por WhatsApp</a><button class="btn ghost" data-copy="msg" type="button">Copiar mensaje</button></div>
   <p class="note">Si el botón no abre WhatsApp, copiá el mensaje y envialo al ${esc(P.settings.phoneShow)}.</p>`;
  show('ovDone');
}
function copyText(txt, node, ok) {
  const fb = () => { const rg = document.createRange(); rg.selectNodeContents(node); const s = getSelection(); s.removeAllRanges(); s.addRange(rg); toast('Texto seleccionado: copialo'); };
  try { navigator.clipboard.writeText(txt).then(() => toast(ok), fb); } catch { fb(); }
}

/* ================= paneles ================= */
let lastFocus = null;
const OVS = ['ovBook', 'ovDone'];
function show(id) { lastFocus = document.activeElement; const o = $('#' + id); o.hidden = false; document.body.style.overflow = 'hidden'; const f = o.querySelector('button,input,a'); if (f) setTimeout(() => { try { f.focus({ preventScroll: true }); } catch {} }, 30); }
function hide(id) { $('#' + id).hidden = true; if (OVS.every(x => $('#' + x).hidden)) document.body.style.overflow = ''; if (lastFocus && lastFocus.focus) try { lastFocus.focus({ preventScroll: true }); } catch {} }

/* ================= eventos ================= */
function go(id) { const el = document.getElementById(id); if (el) el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }
document.addEventListener('click', e => {
  const t = e.target, c = s => t.closest(s); let n;
  if ((n = c('[data-go]'))) { e.preventDefault(); go(n.getAttribute('data-go')); history.replaceState(null, '', '#' + n.getAttribute('data-go')); return; }
  if (!P) return;
  if ((n = c('[data-book]'))) { openBook(n.getAttribute('data-book')); return; }
  if ((n = c('[data-close]'))) { hide(n.getAttribute('data-close')); return; }
  if ((n = c('.seat.i'))) { toggleSeat(n.getAttribute('data-seat')); return; }
  if ((n = c('[data-calnav]'))) { const id = n.getAttribute('data-calnav'), k = CAL[id]; k.m += +n.getAttribute('data-dir'); if (k.m < 0) { k.m = 11; k.y--; } if (k.m > 11) { k.m = 0; k.y++; } calRender(id); return; }
  if ((n = c('[data-cal]'))) { const k = CAL[n.getAttribute('data-cal')]; if (k && k.pick) k.pick(n.getAttribute('data-d')); return; }
  if ((n = c('[data-slot]'))) { C.time = n.getAttribute('data-slot'); renderSlots(); return; }
  if ((n = c('[data-code]'))) { applyCode(n.getAttribute('data-code')); return; }
  if ((n = c('[data-copy]'))) { const w = n.getAttribute('data-copy'), node = w === 'alias' ? $('#aliasTxt') : $('#dnMsg'); copyText(node.textContent, node, w === 'alias' ? 'Alias copiado' : 'Mensaje copiado'); return; }
  if (t.id === 'bGo') { confirmBook(); return; }
  if (t.id === 'tkShare' && tkFile) { navigator.share({ files: [tkFile] }).catch(() => {}); return; }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { for (const id of ['ovDone', 'ovBook']) { if (!$('#' + id).hidden) { hide(id); break; } } }
  const g = e.target.closest && e.target.closest('.seat.i');
  if (g && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); toggleSeat(g.getAttribute('data-seat')); }
  if (e.key === 'Enter' && (e.target.id === 'cCode' || e.target.id === 'bCode')) { e.preventDefault(); applyCode(e.target.id === 'cCode' ? 'c' : 'b'); }
});
document.addEventListener('change', e => { if (e.target.name === 'alb') { C.album = e.target.value; mountCustomCal(); renderSlots(); } });
$('#pMinus').addEventListener('click', () => { C.people = Math.max(1, C.people - 1); if (P) renderCustomSum(); });
$('#pPlus').addEventListener('click', () => { C.people = Math.min(R.SEATS, C.people + 1); if (P) renderCustomSum(); });
$('#cForm').addEventListener('submit', submitCustom);

/* ================= render general ================= */
function renderAll() {
  const s = P.settings;
  renderEvents(); renderAlbums(); mountCustomCal(); renderSlots(); renderShots();
  $('#salaMap').innerHTML = roomSVG();
  $('#holdT').textContent = holdTxt(P.settings.holdMin);
  $('#fAddr').textContent = s.address; $('#dAddr').textContent = placeLine(s);
  $('#dTitle').textContent = s.placeTitle;
  $('#dText').innerHTML = s.placeText.split(/\n+/).filter(l => l.trim()).map(l => `<p>${esc(l)}</p>`).join('');
  [['#mapsBtn', '#mapsBtn'], ['#fMaps', '#fMapsP']].forEach(([a, box]) => { $(box).hidden = !s.mapsUrl; if (s.mapsUrl) $(a).href = s.mapsUrl; });
  const pp = P.placePhotos.filter(p => p.src), pics = $('#dPics'), key = JSON.stringify(pp);
  if (pics.dataset.k !== key) { // se redibuja solo si cambió algo
    pics.dataset.k = key; pics.hidden = !pp.length; pics.className = 'pics' + (pp.length === 1 ? ' one' : pp.length > 2 ? ' many' : '');
    pics.innerHTML = pp.map(p => `<figure><img src="${esc(p.src)}" alt="${esc(p.cap)}" loading="lazy">${p.cap ? `<figcaption>${esc(p.cap)}</figcaption>` : ''}</figure>`).join('');
  }
  const fw = $('#fWa'); fw.textContent = s.phoneShow; fw.href = 'https://wa.me/' + s.phone;
  $('#waFloat').href = waLink('Hola! Tengo una consulta sobre Música Inmersiva.');
  if (s.instagram) { $('#igTop').href = s.instagram; $('#igFoot').href = s.instagram; }
}
async function refresh() { await load(); renderAll(); }
$('#salaMap').innerHTML = roomSVG();
$('#evList').innerHTML = '<p class="loading">Cargando fechas…</p>';
refresh().catch(() => { $('#evList').innerHTML = '<p class="empty">No pudimos cargar las fechas. Recargá la página o escribinos por WhatsApp.</p>'; });
setInterval(() => { if (OVS.every(x => $('#' + x).hidden)) refresh().catch(() => {}); }, 60000);
