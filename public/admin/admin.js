import {
  R, pad, at, addMin, addDaysIso, todayIso, weekdayOf, digits, hm, dmy, longDate, whenTxt, money, monthTitle,
  DEFAULT_MSGS, sendNotice, holdTxt, slotsFor, upcoming, SEAT_IDS, waNum, codeUsed,
  validCode, depositOf, resStart, balance, firstPay, limitOf, expired, active, payState, albumOf, evStart, buildCtx, takenSet
} from '/js/core.js';
import { drawList, ticketAssets, ticketBlob, ticketName } from '/admin/ticket.js';

/* ================= utilidades ================= */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = p => p + Math.random().toString(36).slice(2, 9);
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 3200); }
const KEYNAME = 'mi_admin_key';
let KEY = '';
try { KEY = sessionStorage.getItem(KEYNAME) || ''; } catch {}

async function api(path, opts = {}) {
  const res = await fetch('/api/admin/' + path, { ...opts, headers: { 'content-type': 'application/json', 'x-admin-key': KEY, ...(opts.headers || {}) } });
  let data = {}; try { data = await res.json(); } catch {}
  if (res.status === 401) { logout(); throw new Error(data.error || 'Contraseña incorrecta.'); }
  if (!res.ok) throw new Error(data.error || 'No pudimos conectar. Probá de nuevo.');
  return data;
}

/* ================= estado ================= */
let D = null, tab = 'res', busy = false;
const ctx = () => buildCtx(D);
const album = id => albumOf(D, id);
const byStart = (a, b) => evStart(a) - evStart(b);
function take(data) { if (data && data.db) D = data.db; }
async function reload() { take(await api('db')); }
async function save(section, value, ok = 'Guardado') {
  if (busy) return false; let done = false; busy = true; mark('Guardando…');
  try { take(await api('config', { method: 'PUT', body: JSON.stringify({ section, value }) })); done = true; if (section === 'settings' && 'placeTitle' in value) placeDraft = null; toast(ok); }
  catch (e) { toast(e.message); try { await reload(); } catch {} }
  finally { busy = false; mark(''); renderTab(); }
  return done;
}
function mark(t) { const el = $('#saving'); if (el) el.textContent = t; }

/* ================= acceso ================= */
function gate(msg = '') {
  $('#admBox').innerHTML = `<div class="gate"><div class="eyebrow">Acceso restringido</div><h2 style="margin:.6rem 0 1.4rem">Administración</h2>
   <form id="gateForm"><div class="fld"><label for="pw">Contraseña</label><input type="password" id="pw" autocomplete="current-password"></div>
   <p class="err" id="pwErr" role="alert">${esc(msg)}</p><button class="btn" type="submit">Entrar</button></form></div>`;
  $('#pw').focus();
  $('#gateForm').addEventListener('submit', async e => {
    e.preventDefault(); KEY = $('#pw').value; $('#pwErr').textContent = '';
    try { await api('login'); try { sessionStorage.setItem(KEYNAME, KEY); } catch {} await reload(); renderAdmin(); }
    catch (er) { gate(er.message); }
  });
}
function logout() { KEY = ''; try { sessionStorage.removeItem(KEYNAME); } catch {} }

/* ================= estructura ================= */
const TABS = [['res', 'Reservas'], ['lis', 'Lista del evento'], ['msg', 'Mensajes'], ['fun', 'Funciones'], ['alb', 'Discos'], ['cal', 'Calendario'], ['fot', 'Fotos'], ['don', 'Dónde'], ['set', 'Precios y ajustes']];
function renderAdmin() {
  const pend = D.res.filter(r => r.status === 'pendiente' && !expired(r)).length, inf = toInform();
  $('#admBox').innerHTML = `<div class="adm-top"><div><div class="eyebrow">Música Inmersiva · Panel</div><h2>Administración</h2></div>
    <div class="row"><span class="saving" id="saving"></span><button class="btn ghost sm" data-act="reload" type="button">Actualizar</button><a class="btn ghost sm" href="/inmersiva/" target="_blank" rel="noopener">Ver la web</a><a class="btn ghost sm" href="/admin/web/">Panel de la web</a><button class="btn ghost sm" data-act="logout" type="button">Salir</button></div></div>
    <div class="tabs" role="tablist">${TABS.map(t => `<button class="tab" role="tab" aria-selected="${tab === t[0]}" data-tab="${t[0]}">${t[1]}${t[0] === 'res' && pend ? ` (${pend})` : t[0] === 'lis' && inf ? ` (${inf})` : ''}</button>`).join('')}</div><div id="admBody"></div>`;
  renderTab();
}
const albumOpts = sel => D.albums.map(a => `<option value="${esc(a.id)}"${a.id === sel ? ' selected' : ''}>${esc(a.artist ? a.artist + ' · ' : '')}${esc(a.title)} · ${a.dur} min</option>`).join('');
const waLink = (txt, num) => `https://wa.me/${num ?? D.settings.phone}?text=${encodeURIComponent(txt)}`;

/* ================= reservas ================= */
const VARS = [['nombre', 'Nombre del cliente'], ['codigo', 'Código de reserva'], ['disco', 'Nombre del disco'], ['artista', 'Artista'], ['fecha', 'Ej: Sábado 10 de enero'], ['hora', 'Ej: 21:30'], ['butacas', 'Butacas o “Sala completa · N personas”'], ['personas', 'Cantidad de personas'], ['total', 'Total de la reserva'], ['saldo', 'Saldo y hasta cuándo (vacío si ya pagó todo)'], ['lugar', 'Nombre corto del lugar'], ['direccion', 'Dirección del lugar'], ['mapa', 'Link de Google Maps'], ['duracion', 'Duración del disco en minutos']];
function fillMsg(tpl, r) {
  const a = album(r.albumId), b = balance(r);
  const v = {
    nombre: r.name, codigo: r.code, disco: a.title, artista: a.artist, fecha: longDate(r.date), hora: r.time,
    butacas: r.kind === 'fixed' ? (r.seats.length === 1 ? 'Butaca: ' : 'Butacas: ') + r.seats.join(', ') : `Sala completa · ${r.people} ${r.people === 1 ? 'persona' : 'personas'}`,
    personas: String(r.people), total: money(r.total),
    saldo: b <= 0 ? '' : Date.now() < +limitOf(r) ? `Saldo: ${money(b)}, se paga hasta el ${whenTxt(limitOf(r)).toLowerCase()} a ${D.settings.payLink}` : `Saldo pendiente: ${money(b)}, a transferir a ${D.settings.payLink}`,
    direccion: D.settings.address, mapa: D.settings.mapsUrl, lugar: D.settings.placeShort, duracion: String(a.dur || '')
  };
  // cada línea con una palabra entre llaves que queda vacía (o solo con su etiqueta, ej. "Saldo: ") se borra
  return String(tpl || '').split('\n').map(line => {
    if (!/\{\w+\}/.test(line)) return line;
    let empty = false;
    const out = line.replace(/\{(\w+)\}/g, (m, k) => { if (!(k in v)) return m; if (!v[k]) empty = true; return v[k]; });
    return empty && out.replace(/[^:]*:\s*$/, '').trim() === '' ? null : out;
  }).filter(l => l !== null).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
const confirmMsg = r => fillMsg(r.total <= 0 ? D.settings.guestMsg : D.settings.confirmMsg, r);

/* ---- ticket PNG ---- */
async function ticketAction(kind, id) {
  const r = D.res.find(x => x.id === id); if (!r) return;
  mark('Generando ticket…');
  try {
    const blob = await ticketBlob(r, D);
    if (kind === 'share') {
      const file = new File([blob], ticketName(r), { type: 'image/png' });
      try { await navigator.share({ files: [file], text: confirmMsg(r) }); }
      catch (e) { if (e && e.name !== 'AbortError') toast('No se pudo compartir. Usá Descargar ticket.'); }
    } else {
      const url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = ticketName(r); document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000); toast('Ticket descargado');
    }
  } catch { toast('No pudimos generar el ticket. Probá de nuevo.'); }
  finally { mark(''); }
}
const canShareFiles = (() => { try { return !!(navigator.canShare && navigator.canShare({ files: [new File([new Blob(['x'])], 't.png', { type: 'image/png' })] })); } catch { return false; } })();
const remindMsg = r => `Hola ${r.name}! Te escribimos de Música Inmersiva. Tu sesión del ${whenTxt(resStart(r)).toLowerCase()} tiene un saldo de ${money(balance(r))}. Podés transferirlo hasta el ${whenTxt(limitOf(r)).toLowerCase()} a ${D.settings.payLink} y mandarnos el comprobante por acá. Tu código es ${r.code}.`;
function resRow(r) {
  const a = album(r.albumId), [st, cls] = payState(r), bl = balance(r), cli = waNum(r.phone); let acts = '';
  if (r.status === 'pendiente') acts = `<button class="btn sm" data-adm="ok" data-id="${r.id}" type="button">${expired(r) ? 'Confirmar igual' : 'Confirmar pago'} · ${money(firstPay(r))}</button><button class="btn ghost sm" data-adm="cancel" data-id="${r.id}" type="button">Cancelar</button>`;
  else if (r.status === 'confirmada') {
    acts = (canShareFiles ? `<button class="btn sm" data-tk="share" data-id="${r.id}" type="button">Compartir ticket</button>` : '') +
      `<button class="btn ${canShareFiles ? 'ghost ' : ''}sm" data-tk="dl" data-id="${r.id}" type="button">Descargar ticket</button><a class="btn ghost sm" href="${esc(waLink(confirmMsg(r), cli))}" target="_blank" rel="noopener">Enviar confirmación</a>`;
    if (bl > 0) acts += `<button class="btn sm" data-adm="bal" data-id="${r.id}" type="button">Saldo recibido · ${money(bl)}</button><a class="btn ghost sm" href="${esc(waLink(remindMsg(r), cli))}" target="_blank" rel="noopener">Recordar saldo</a>`;
    acts += `<button class="btn ghost sm" data-adm="cancel" data-id="${r.id}" type="button">Cancelar</button>`;
  } else acts = `<button class="btn ghost sm" data-adm="restore" data-id="${r.id}" type="button">${r.total <= 0 ? 'Restaurar invitación' : 'Restaurar como pendiente'}</button>${r.status === 'cancelada' ? `<button class="btn ghost sm del" data-adm="delete" data-id="${r.id}" type="button">Borrar</button>` : ''}`;
  return `<div class="rrow"><div><b>${esc(r.code)}</b><small>${r.kind === 'fixed' ? 'Función' : 'Sesión'}</small><span class="pill ${cls}" style="margin-top:.4rem">${st}</span></div><div>${esc(r.name)}<small>${esc(r.phone)}</small></div><div>${esc(a.title)}<small>${esc(whenTxt(resStart(r)))} · ${r.kind === 'fixed' ? esc(r.seats.join(', ')) : r.people + ' pers.'}</small></div><div>${r.total <= 0 ? 'Sin cargo' : `${money(r.paid)} de ${money(r.total)}`}${r.disc ? `<small>Código ${esc(r.disc.code)} · −${r.disc.pct}%</small>` : ''}${bl > 0 && r.status === 'confirmada' ? `<small>Saldo ${money(bl)} hasta ${esc(hm(limitOf(r)))} del ${esc(dmy(limitOf(r)))}</small>` : ''}</div><div class="ra">${acts}</div></div>`;
}
async function resAction(action, id) {
  if (busy) return; busy = true; mark('Guardando…');
  try { const d = await api('reserva', { method: 'POST', body: JSON.stringify({ id, action }) }); take(d); toast(d.msg || 'Listo'); }
  catch (e) { toast(e.message); try { await reload(); } catch {} }
  finally { busy = false; renderAdmin(); }
}

/* ================= lista del evento ================= */
let lisKey = null;
function sessions() {
  const from = Date.now() - 60 * 24 * 3600000, L = [], conf = D.res.filter(r => r.status === 'confirmada');
  D.events.forEach(e => { const rs = conf.filter(r => r.kind === 'fixed' && r.eventId === e.id); L.push({ key: 'e:' + e.id, kind: 'fixed', start: evStart(e), album: album(e.albumId), rs }); });
  conf.filter(r => r.kind === 'custom').forEach(r => L.push({ key: 'r:' + r.id, kind: 'custom', start: resStart(r), album: album(r.albumId), rs: [r] }));
  L.forEach(x => { x.end = +x.start + 6 * 3600000; x.people = x.rs.reduce((n, r) => n + r.people, 0); x.rs.sort((a, b) => (a.seats[0] || '').localeCompare(b.seats[0] || '')); });
  return L.filter(x => +x.start >= from).sort((a, b) => a.start - b.start);
}
const isoOf = d => todayIso(d);
const isTomorrow = x => isoOf(x.start) === addDaysIso(todayIso(), 1);
const dayTag = x => isoOf(x.start) === todayIso() ? 'HOY · ' : isTomorrow(x) ? 'MAÑANA · ' : '';
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const toInform = () => sessions().filter(isTomorrow).flatMap(x => x.rs).filter(r => !r.infoAt).length;
const infoMsg = r => fillMsg(D.settings.infoMsg, r), lateMsg = r => fillMsg(D.settings.lateMsg, r);
const stamp = t => { const d = new Date(t); return isoOf(d) === todayIso() ? hm(d) : `${dmy(d).slice(0, 5)} ${hm(d)}`; };
function current() {
  const L = sessions(), next = L.filter(x => x.end > Date.now());
  const x = L.find(s => s.key === lisKey) || next.find(s => s.rs.length) || next[0] || L[L.length - 1];
  lisKey = x ? x.key : null; return x;
}
function renderList(b) {
  const L = sessions(), x = current();
  if (!x) { b.innerHTML = '<p class="empty">Todavía no hay funciones ni sesiones confirmadas.</p>'; return; }
  const opt = s => `<option value="${s.key}"${s.key === x.key ? ' selected' : ''}>${esc(dayTag(s) + whenTxt(s.start))} · ${esc(s.album.title)}${s.kind === 'custom' ? ' (privada)' : ''} · ${plural(s.rs.length, 'reserva', 'reservas')}</option>`;
  const next = L.filter(s => s.end > Date.now()), past = L.filter(s => s.end <= Date.now()).reverse();
  const arr = x.rs.filter(r => r.arrivedAt), left = x.rs.filter(r => !r.infoAt).length, started = Date.now() >= +x.start;
  b.innerHTML = `<div class="fld"><label for="lisSel">Función o sesión</label><select id="lisSel">${next.length ? `<optgroup label="Próximas">${next.map(opt).join('')}</optgroup>` : ''}${past.length ? `<optgroup label="Anteriores">${past.map(opt).join('')}</optgroup>` : ''}</select></div>
   <div class="ls-head"><div><h3>${esc(x.album.title)}</h3><p class="note" style="margin:.35rem 0 0">${esc(whenTxt(x.start))} · ${x.kind === 'fixed' ? 'Función' : 'Sesión privada'}</p></div>
    <div class="ls-count"><b>${arr.length}<span>/${x.rs.length}</span></b><small>llegaron · ${arr.reduce((n, r) => n + r.people, 0)} de ${plural(x.people, 'persona', 'personas')}</small></div></div>
   ${x.rs.length ? `<div class="ls-tools"><button class="btn sm wa" data-act="infoAll" type="button">Avisar a todos${left ? ` · ${left === x.rs.length ? '' : 'faltan '}${left}` : ' ✓'}</button>
    ${canShareFiles ? '<button class="btn sm" data-lpng="share" type="button">Compartir lista</button>' : ''}<button class="btn ${canShareFiles ? 'ghost ' : ''}sm" data-lpng="dl" type="button">Descargar PNG</button></div>
   ${isTomorrow(x) && left ? `<div class="warnbox" style="margin:.9rem 0 0">Es mañana: ${left === 1 ? 'falta avisarle a 1 reserva' : `falta avisarles a ${left} reservas`}.</div>` : ''}
   <div class="ls">${x.rs.map(r => `<div class="ls-row${r.arrivedAt ? ' in' : ''}"><label class="ls-chk"><input type="checkbox" data-arr="${r.id}"${r.arrivedAt ? ' checked' : ''} aria-label="Llegó ${esc(r.name)}"></label>
     <div class="ls-who"><b>${esc(r.name)}</b>${r.phone ? `<a href="tel:+${waNum(r.phone)}">${esc(r.phone)}</a>` : '<span class="hint">Sin teléfono</span>'}<small>${esc(r.code)}${balance(r) > 0 ? ` · <em>Debe ${money(balance(r))}</em>` : ''}${r.infoAt ? ` · Avisado ${stamp(r.infoAt)}` : ''}</small></div>
     <div class="ls-seats">${r.kind === 'fixed' ? r.seats.map(z => `<i>${z}</i>`).join('') : `<span>Sala completa<br>${plural(r.people, 'persona', 'personas')}</span>`}</div>
     <div class="ls-act">${r.arrivedAt ? `<span class="pill ok">Llegó ${stamp(r.arrivedAt)}</span>` : `<a class="btn sm ${started ? 'wa' : 'ghost'}" data-mk="late" data-id="${r.id}" href="${esc(waLink(lateMsg(r), waNum(r.phone)))}" target="_blank" rel="noopener">No llegó · Escribir</a>${r.lateAt ? `<small>Escrito ${stamp(r.lateAt)}</small>` : ''}`}</div></div>`).join('')}</div>` : '<p class="empty">Todavía no hay reservas confirmadas para esta función.</p>'}`;
}
/* Las marcas se ven al instante y se guardan en orden, así se pueden tildar varias seguidas */
let markQ = Promise.resolve(), markN = 0;
const MARKF = { arrive: 'arrivedAt', info: 'infoAt', late: 'lateAt' };
function setMark(action, id, on) {
  const r = D.res.find(x => x.id === id); if (!r) return;
  r[MARKF[action]] = on ? Date.now() : null; markN++; mark('Guardando…');
  if (tab === 'lis') renderTab();
  if (!$('#ovList').hidden && $('#infoBox')) renderInfo();
  markQ = markQ.then(() => api('reserva', { method: 'POST', body: JSON.stringify({ id, action, on }) }))
    .then(d => { if (markN === 1) take(d); }, async e => { toast('No se guardó: ' + e.message); try { await reload(); } catch {} })
    .finally(() => { markN--; if (!markN && D) { mark(''); if (tab === 'lis') renderTab(); } });
}
/* ---- aviso a todos: WhatsApp abre un chat por vez, el panel lleva la cuenta ---- */
function renderInfo() {
  const x = current(), next = x.rs.find(r => !r.infoAt), done = x.rs.filter(r => r.infoAt).length;
  $('#lsBox').innerHTML = `<div id="infoBox"><button class="x" data-close="ovList" aria-label="Cerrar">×</button><div class="eyebrow">Aviso previo · ${done} de ${x.rs.length}</div><h3 id="lsTitle">${next ? 'Avisar a todos' : 'Ya les avisaste a todos'}</h3>
   <p class="note">${esc(x.album.title)} · ${esc(whenTxt(x.start))}. Tocá el botón, enviá el mensaje en WhatsApp y volvé: el siguiente ya queda listo.</p>
   ${next ? `<div class="acts"><a class="btn wa" data-mk="info" data-id="${next.id}" href="${esc(waLink(infoMsg(next), waNum(next.phone)))}" target="_blank" rel="noopener">Enviar a ${esc(next.name)}</a></div><pre class="msg">${esc(infoMsg(next))}</pre>` : ''}
   <div class="lists" style="margin-top:1.1rem">${x.rs.map(r => `<div class="lrow inf"><div>${esc(r.name)}<small>${esc(r.phone)}</small></div><div class="ra">${r.infoAt ? `<span class="pill ok">Avisado ${stamp(r.infoAt)}</span><button class="btn ghost sm" data-unmk="info" data-id="${r.id}" type="button">Desmarcar</button>` : '<span class="pill dim">Sin avisar</span>'}</div></div>`).join('')}</div></div>`;
}
/* ---- lista en PNG ---- */
async function listPng(kind) {
  const x = current(); if (!x) return; mark('Generando lista…');
  try {
    const img = await ticketAssets(), c = document.createElement('canvas'), now = new Date();
    drawList(c, { kind: x.kind, title: x.album.title, artist: x.album.artist || '', date: longDate(isoOf(x.start)).replace(',', ''), time: hm(x.start), reservas: x.rs.length, people: x.people, arrived: x.rs.filter(r => r.arrivedAt).length, printed: `${dmy(now)} a las ${hm(now)}`,
      rows: x.rs.map(r => ({ name: r.name, phone: r.phone, seats: r.seats, people: r.people, code: r.code, due: balance(r) > 0 ? money(balance(r)) : '', arrived: !!r.arrivedAt })) }, img);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/png')), name = `Lista ${isoOf(x.start)} ${hm(x.start).replace(':', '')} - Musica Inmersiva.png`;
    if (kind === 'share') { try { await navigator.share({ files: [new File([blob], name, { type: 'image/png' })] }); } catch (e) { if (e && e.name !== 'AbortError') toast('No se pudo compartir. Usá Descargar PNG.'); } }
    else { const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); toast('Lista descargada'); }
  } catch { toast('No pudimos generar la lista. Probá de nuevo.'); }
  finally { mark(''); }
}

/* ================= mensajes ================= */
let msgKey = 'confirmMsg';
const MSGS = [['confirmMsg', 'Confirmación', 'Se abre con <b>Enviar confirmación</b>, en Reservas.'], ['guestMsg', 'Invitado', 'Reemplaza al de confirmación cuando la reserva es sin cargo.'], ['infoMsg', 'Un día antes', 'Se abre con <b>Avisar a todos</b>, en Lista del evento. Poné acá la información de la recepción.'], ['lateMsg', 'No llegó', 'Se abre con <b>No llegó · Escribir</b>, en Lista del evento.']];
function renderMsgs(b) {
  b.innerHTML = `<div class="vars" style="margin:0 0 1rem">${MSGS.map(([k, t]) => `<button class="btn sm ${k === msgKey ? '' : 'ghost'}" data-mkey="${k}" aria-pressed="${k === msgKey}" type="button">${t}</button>`).join('')}</div>
   <p class="note" style="margin:0">${MSGS.find(m => m[0] === msgKey)[2]} Tocá una palabra para insertarla: se reemplaza por los datos de cada reserva. Las líneas que quedan vacías se borran solas.</p>
   <div class="msgedit"><div><textarea class="csv tmpl" id="sMsg" spellcheck="true" maxlength="1500" aria-label="Texto del mensaje">${esc(D.settings[msgKey] || '')}</textarea>
     <div class="vars">${VARS.map(([k, d]) => `<button class="var" type="button" data-vin="${k}" title="${esc(d)}">{${k}}</button>`).join('')}</div>
     <div class="acts" style="margin-top:.8rem"><button class="btn sm" data-act="msgSave" type="button">Guardar mensaje</button><button class="btn ghost sm" data-act="msgReset" type="button">Restaurar texto original</button></div></div>
     <div><span class="lbl">Vista previa con una reserva de ejemplo</span><pre class="msg" id="msgPrev"></pre></div></div>`;
  msgPreview();
}

/* ================= calendario ================= */
let calY, calM;
function renderCal() {
  const el = $('#aCal'); if (!el) return;
  if (calY == null) { const [y, m] = todayIso().split('-').map(Number); calY = y; calM = m - 1; }
  const first = `${calY}-${pad(calM + 1)}-01`, lead = (weekdayOf(first) + 6) % 7, days = new Date(Date.UTC(calY, calM + 1, 0)).getUTCDate(), today = todayIso();
  const cs = new Set(D.res.filter(r => r.kind === 'custom' && active(r)).map(r => r.date)), evd = new Set(D.events.map(e => e.date));
  let h = `<div class="cal-h"><button type="button" class="cal-nav" data-calnav="-1" aria-label="Mes anterior">‹</button><b>${esc(monthTitle(calY, calM))}</b><button type="button" class="cal-nav" data-calnav="1" aria-label="Mes siguiente">›</button></div><div class="cal-g">`;
  ['L', 'M', 'M', 'J', 'V', 'S', 'D'].forEach(w => { h += `<span class="wd" aria-hidden="true">${w}</span>`; });
  for (let i = 0; i < lead; i++) h += '<span></span>';
  for (let d = 1; d <= days; d++) {
    const di = addDaysIso(first, d - 1), st = D.blocked.includes(di) ? 'blocked' : (di < today ? 'off' : 'ok');
    h += `<button type="button" class="cd ${st}${evd.has(di) ? ' mk' : ''}${cs.has(di) ? ' mk2' : ''}" data-block="${di}"${di < today ? ' disabled' : ''} aria-pressed="${st === 'blocked'}" aria-label="${esc(longDate(di))}${st === 'blocked' ? ', bloqueado' : ''}">${d}</button>`;
  }
  el.innerHTML = h + '</div>';
  const f = D.blocked.filter(x => x >= today);
  $('#blkList').textContent = f.length ? 'Bloqueados: ' + f.map(longDate).join(' · ') : 'No hay días bloqueados.';
}

/* ================= fotos ================= */
const PH = { front: '<g fill="none" stroke="#34486f" stroke-width="2"><rect x="70" y="18" width="14" height="20" rx="2"/><rect x="116" y="18" width="14" height="20" rx="2"/><rect x="93" y="14" width="14" height="24" rx="2"/></g>', seats: '<g fill="#0d1a33" stroke="#2f9c8c" stroke-width="1.5"><rect x="40" y="60" width="26" height="22" rx="10"/><rect x="87" y="60" width="26" height="22" rx="10"/><rect x="134" y="60" width="26" height="22" rx="10"/></g>', back: '<g fill="none" stroke="#34486f" stroke-width="2"><rect x="20" y="70" width="16" height="24" rx="2"/><rect x="164" y="70" width="16" height="24" rx="2"/></g>' };
const shotHTML = p => p.src ? `<div class="shot"><img src="${esc(p.src)}" alt="${esc(p.cap)}" loading="lazy"><span>${esc(p.cap)}</span></div>` : `<div class="shot" role="img" aria-label="Sin foto todavía"><svg viewBox="0 0 200 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${PH[p.ph] || PH.seats}</svg><span>${esc(p.cap)} · sin foto</span></div>`;
function resizeImage(file) {
  return new Promise((ok, ko) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onerror = () => { URL.revokeObjectURL(url); ko(); };
    im.onload = () => { const k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); c.toBlob(b => b ? ok(b) : ko(), 'image/jpeg', 0.84); };
    im.src = url;
  });
}
const listOf = el => el.closest('[data-list]').getAttribute('data-list'); // 'photos' (la sala) o 'placePhotos' (dónde)
const photoCards = list => `<div class="pgrid" data-list="${list}" style="margin-top:1rem">${D[list].map((p, i, L) => `<div class="pcard">${shotHTML(p)}<input type="text" data-pcap="${p.id}" value="${esc(p.cap)}" aria-label="Texto de la foto" maxlength="${list === 'photos' ? 80 : 160}"><div class="row"><label class="btn sm filebtn">${p.src ? 'Reemplazar' : 'Subir foto'}<input type="file" accept="image/*" data-photo="${p.id}"></label><button class="btn ghost sm" data-pmove="${p.id}" data-dir="-1" type="button"${i ? '' : ' disabled'} aria-label="Mover antes">←</button><button class="btn ghost sm" data-pmove="${p.id}" data-dir="1" type="button"${i < L.length - 1 ? '' : ' disabled'} aria-label="Mover después">→</button><button class="btn ghost sm" data-pdel="${p.id}" type="button">Quitar</button></div></div>`).join('')}
     <label class="pcard filebtn" style="place-items:center;min-height:200px;cursor:pointer;text-align:center"><span class="lbl">+ Agregar foto</span><input type="file" accept="image/*" data-photo="new"></label></div>`;

/* ================= dónde ================= */
let placeDraft = null; // lo escrito y todavía no guardado
const PLACE_F = { pTitle: 'placeTitle', pText: 'placeText', pShort: 'placeShort', pAddr: 'address', pMaps: 'mapsUrl' };
function renderPlace(b) {
  const v = { ...D.settings, ...placeDraft };
  b.innerHTML = `<p class="note" style="margin:0 0 1.2rem">Es la sección Dónde de la web. La dirección y el mapa también cambian en el pie de la página, los tickets y los mensajes.</p>
   <div class="sg"><div><div class="fld"><label for="pTitle">Título</label><input type="text" id="pTitle" maxlength="80" value="${esc(v.placeTitle)}"></div>
     <div class="fld"><label for="pText">Descripción</label><textarea class="csv tmpl" id="pText" maxlength="2000" spellcheck="true">${esc(v.placeText)}</textarea></div></div>
    <div><div class="fld"><label for="pShort">Nombre corto del lugar</label><input type="text" id="pShort" maxlength="80" value="${esc(v.placeShort)}"><span class="note" style="margin:0">Va delante de la dirección en la web y el ticket.</span></div>
     <div class="fld"><label for="pAddr">Dirección</label><input type="text" id="pAddr" maxlength="160" value="${esc(v.address)}"></div>
     <div class="fld"><label for="pMaps">Link de Google Maps</label><input type="text" id="pMaps" inputmode="url" value="${esc(v.mapsUrl)}"><span class="note" style="margin:0">En Google Maps: buscá el lugar, tocá Compartir y copiá el link. ${D.settings.mapsUrl ? `<a href="${esc(D.settings.mapsUrl)}" target="_blank" rel="noopener">Probar el guardado</a>` : 'Si queda vacío, el botón no se muestra.'}</span></div></div></div>
   <div class="acts" style="margin-top:.2rem"><button class="btn" data-act="placeSave" type="button">Guardar cambios</button><span class="hint" id="pDirty" style="align-self:center"${placeDraft ? '' : ' hidden'}>Hay cambios sin guardar.</span></div>
   <div class="lbl" style="margin:2rem 0 .3rem">Fotos del lugar</div><p class="note" style="margin:0">Se muestran al lado de la descripción. El mapa de ingreso es una de ellas. Los cambios en las fotos se guardan solos.</p>${photoCards('placePhotos')}`;
}
async function photoUpload(input) {
  const f = input.files && input.files[0], id = input.getAttribute('data-photo'), set = listOf(input); if (!f) return;
  if (!/^image\//.test(f.type)) { toast('Elegí un archivo de imagen (JPG, PNG o WebP).'); return; }
  let blob; try { blob = await resizeImage(f); } catch { toast('No pudimos leer esa imagen.'); return; }
  if (busy) return; busy = true; mark('Subiendo foto…');
  try { take(await api('foto?set=' + set + '&id=' + encodeURIComponent(id === 'new' ? '' : id), { method: 'POST', body: blob, headers: { 'content-type': 'image/jpeg' } })); toast(id === 'new' ? 'Foto agregada' : 'Foto reemplazada'); }
  catch (e) { toast(e.message); }
  finally { busy = false; mark(''); renderTab(); }
}

/* ================= aviso por mail ================= */
let mailRes = '';
async function testMail() {
  const say = t => { mailRes = t; const el = $('#mailRes'); if (el) el.textContent = t; };
  say('Enviando prueba…');
  const now = whenTxt(new Date());
  try {
    await sendNotice({ subject: 'Prueba de avisos: ' + now, aviso: 'Prueba enviada desde el panel', codigo: 'PRUEBA', nombre: 'Reserva de prueba', whatsapp: D.settings.phoneShow, tipo: 'Prueba', fecha: now, disco: 'Prueba', lugares: 'Ninguno', descuento: 'Sin código', total: 'Sin cargo', estado: 'No es una reserva real' });
    say('Netlify recibió la prueba. Si cargaste tu mail ahí, te llega en unos minutos. Revisá también Spam.');
  } catch { say('Netlify todavía no recibe avisos. Tocá Enable form detection en Forms y volvé a publicar el sitio.'); }
}

/* ================= invitaciones ================= */
let cancOpen = false, inv = null;
const freeSeats = (c, e) => { const t = takenSet(c, e.id); return SEAT_IDS.filter(x => !t[x]); };
function openInv() {
  const evs = upcoming(ctx()), a = D.albums[0] || {};
  inv = { kind: evs.length ? 'fixed' : 'custom', eventId: (evs.find(e => freeSeats(ctx(), e).length) || evs[0] || {}).id, seats: [], albumId: a.id, date: addDaysIso(todayIso(), 1), time: '', people: 2, name: '', phone: '', err: '', done: null };
  renderInv(); $('#ovList').hidden = false;
}
function renderInv() {
  const c = ctx(), box = $('#lsBox'), head = (e, t) => `<button class="x" data-close="ovList" aria-label="Cerrar">×</button><div class="eyebrow">${e}</div><h3 id="lsTitle">${t}</h3>`;
  if (inv.done) {
    const r = D.res.find(x => x.id === inv.done); if (!r) return;
    box.innerHTML = `<div id="invBox">${head('Invitación confirmada · sin cargo', esc(r.name))}<div class="code">${esc(r.code)}</div>
     <p class="note">${esc(album(r.albumId).title)} · ${esc(whenTxt(resStart(r)))} · ${r.kind === 'fixed' ? esc(r.seats.join(', ')) : 'Sala completa, ' + plural(r.people, 'persona', 'personas')}</p>
     <div class="acts">${canShareFiles ? `<button class="btn" data-tk="share" data-id="${r.id}" type="button">Compartir ticket</button>` : ''}<button class="btn${canShareFiles ? ' ghost' : ''}" data-tk="dl" data-id="${r.id}" type="button">Descargar ticket</button><a class="btn ghost" href="${esc(waLink(confirmMsg(r), waNum(r.phone)))}" target="_blank" rel="noopener">Enviar mensaje</a></div>
     <p class="note">También queda en Reservas y en la Lista del evento.</p><div class="acts"><button class="btn ghost sm" data-act="inv" type="button">Crear otra</button></div></div>`;
    return;
  }
  const evs = upcoming(c), ev = evs.find(e => e.id === inv.eventId), t = ev ? takenSet(c, ev.id) : {};
  let part;
  if (inv.kind === 'fixed') {
    inv.seats = inv.seats.filter(x => !t[x]);
    part = evs.length ? `<div class="fld"><label for="iEv">Función</label><select id="iEv" data-inv="eventId">${evs.map(e => { const n = freeSeats(c, e).length; return `<option value="${esc(e.id)}"${e.id === inv.eventId ? ' selected' : ''}>${esc(whenTxt(evStart(e)))} · ${esc(album(e.albumId).title)} · ${n ? plural(n, 'libre', 'libres') : 'completa'}</option>`; }).join('')}</select></div>
     <div class="lbl">Butacas · frente arriba</div><div class="iseats" role="group" aria-label="Butacas">${SEAT_IDS.map(x => `<button type="button" data-iseat="${x}" aria-pressed="${inv.seats.includes(x)}"${t[x] ? ' disabled' : ''} aria-label="Butaca ${x}${t[x] ? ', ocupada' : ''}">${x}</button>`).join('')}</div>`
      : '<p class="empty">No hay funciones próximas. Cargá una en Funciones.</p>';
  } else {
    const L = inv.date ? slotsFor(c, inv.date, album(inv.albumId).dur).filter(x => x.free && +at(inv.date, x.t) > Date.now()) : [];
    if (!L.some(x => x.t === inv.time)) inv.time = L.length ? L[Math.max(0, L.findIndex(x => x.t === '20:00'))].t : '';
    part = `<div class="fld"><label for="iAl">Disco</label><select id="iAl" data-inv="albumId">${albumOpts(inv.albumId)}</select></div>
     <div class="itwo"><div class="fld"><label for="iDate">Día</label><input type="date" id="iDate" data-inv="date" min="${todayIso()}" value="${esc(inv.date)}"></div>
     <div class="fld"><label for="iTime">Hora</label><select id="iTime" data-inv="time">${L.length ? L.map(x => `<option${x.t === inv.time ? ' selected' : ''}>${x.t}</option>`).join('') : '<option value="">Sin horarios</option>'}</select></div>
     <div class="fld"><label for="iPeo">Personas</label><select id="iPeo" data-inv="people">${Array.from({ length: R.SEATS }, (_, i) => `<option${i + 1 === +inv.people ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></div></div>
     ${D.blocked.includes(inv.date) ? '<div class="warnbox">Ese día está bloqueado en tu calendario. Podés crear la invitación igual.</div>' : ''}`;
  }
  box.innerHTML = `<div id="invBox">${head('Sin cargo · se confirma sola', 'Nueva invitación')}
   <div class="vars" style="margin:1rem 0">${[['fixed', 'Función programada'], ['custom', 'Sala completa']].map(([k, n]) => `<button class="btn sm ${k === inv.kind ? '' : 'ghost'}" data-ikind="${k}" aria-pressed="${k === inv.kind}" type="button">${n}</button>`).join('')}</div>
   ${part}
   <div class="fld"><label for="iName">Nombre y apellido</label><input type="text" id="iName" data-inv="name" maxlength="80" autocomplete="off" value="${esc(inv.name)}"></div>
   <div class="fld"><label for="iPhone">WhatsApp (opcional)</label><input type="tel" id="iPhone" data-inv="phone" maxlength="30" autocomplete="off" value="${esc(inv.phone)}"></div>
   <p class="err" id="iErr" role="alert">${esc(inv.err)}</p><button class="btn" data-act="invGo" type="button">Crear invitación</button></div>`;
}
async function createInv() {
  if (busy) return; const say = t => { inv.err = t; $('#iErr').textContent = t; };
  if (inv.kind === 'fixed' && !inv.seats.length) return say('Elegí al menos una butaca.');
  if (inv.name.trim().length < 2) { say('Escribí el nombre del invitado.'); $('#iName').focus(); return; }
  busy = true; say(''); const b = $('[data-act=invGo]'); b.disabled = true; b.textContent = 'Creando…';
  try { const { kind, eventId, seats, albumId, date, time, people, name, phone } = inv, d = await api('invitar', { method: 'POST', body: JSON.stringify({ kind, eventId, seats, albumId, date, time, people, name, phone }) }); take(d); inv.done = d.id; }
  catch (e) { inv.err = e.message; try { await reload(); } catch {} }
  finally { busy = false; if (D) { renderAdmin(); renderInv(); } }
}

/* ================= pestañas ================= */
function renderTab() {
  const b = $('#admBody'); if (!b) return;
  const s = D.settings, now = Date.now(), c = ctx();
  if (tab === 'res') {
    const up = D.res.filter(r => +resStart(r) >= now - 3 * 3600000);
    const grp = [['Esperando comprobante', up.filter(r => r.status === 'pendiente' && !expired(r))], ['Confirmadas', up.filter(r => r.status === 'confirmada')], ['Vencidas sin comprobante (lugar liberado)', up.filter(r => expired(r))]], canc = D.res.filter(r => r.status === 'cancelada').sort((x, y) => resStart(y) - resStart(x));
    b.innerHTML = `<p class="note" style="margin-top:0">Cuando llegue el comprobante por WhatsApp, tocá <b>Confirmar pago</b>. Una reserva pendiente ocupa su lugar ${holdTxt(s.holdMin)}; después se libera sola.</p><div class="acts" style="margin:.9rem 0 0"><button class="btn sm" data-act="inv" type="button">Nueva invitación</button></div>` +
      (grp.map(([t, L]) => L.length ? `<div class="lbl" style="margin:1.4rem 0 .2rem">${t} · ${L.length}</div><div class="scroll-x"><div class="in">${L.sort((x, y) => resStart(x) - resStart(y)).map(resRow).join('')}</div></div>` : '').join('') || '<p class="empty">Todavía no hay reservas próximas.</p>') +
      (canc.length ? `<details class="canc" id="canc"${cancOpen ? ' open' : ''}><summary>Canceladas · ${canc.length}</summary><div class="scroll-x"><div class="in">${canc.map(resRow).join('')}</div></div><div class="acts"><button class="btn ghost sm del" data-adm="purge" type="button">Borrar todas las canceladas</button></div></details>` : '');
  } else if (tab === 'lis') renderList(b);
  else if (tab === 'msg') renderMsgs(b);
  else if (tab === 'don') renderPlace(b);
  else if (tab === 'fun') {
    const evs = D.events.slice().sort(byStart);
    b.innerHTML = `<p class="note" style="margin-top:0">La web muestra las próximas ${R.VISIBLE} funciones y oculta sola las que ya pasaron. Podés cargar más hacia adelante.</p>
     <div class="addbar grid-ev"><div class="fld"><label for="nDate">Fecha</label><input type="date" id="nDate" min="${todayIso()}"></div><div class="fld"><label for="nTime">Hora</label><input type="time" id="nTime" value="20:00"></div><div class="fld full"><label for="nAlb">Disco</label><select id="nAlb">${albumOpts()}</select></div><div class="fld"><label for="nPrice">Precio butaca</label><input type="number" id="nPrice" min="0" step="500" value="${s.priceSeat}"></div><span></span><button class="btn sm" data-act="addEv" type="button">Agregar</button></div>
     ${evs.length ? `<div class="scroll-x"><div class="in"><div class="arow head grid-ev"><span>Fecha</span><span>Hora</span><span>Disco</span><span>Precio</span><span>Ocupadas</span><span></span></div>
     ${evs.map(e => { const past = +evStart(e) <= now, n = Object.keys(takenSet(c, e.id)).length; return `<div class="arow grid-ev${past ? ' past' : ''}"><label class="mf "><span>Fecha</span><input type="date" data-ev="${e.id}" data-k="date" value="${esc(e.date)}" aria-label="Fecha"></label><label class="mf "><span>Hora</span><input type="time" data-ev="${e.id}" data-k="time" value="${esc(e.time)}" aria-label="Hora"></label><label class="mf full"><span>Disco</span><select data-ev="${e.id}" data-k="albumId" aria-label="Disco">${albumOpts(e.albumId)}</select></label><label class="mf "><span>Precio butaca</span><input type="number" data-ev="${e.id}" data-k="price" min="0" step="500" value="${esc(e.price)}" aria-label="Precio"></label><span class="sold"><span class="mo">Ocupadas </span>${n}/${R.SEATS}</span><button class="btn ghost sm" data-delev="${e.id}" type="button">Quitar</button></div>`; }).join('')}</div></div>` : '<p class="empty">Todavía no cargaste funciones.</p>'}`;
  } else if (tab === 'alb') {
    b.innerHTML = `<p class="note" style="margin-top:0">La duración se muestra en la web y se usa para calcular qué horarios quedan libres. Marcá qué discos se pueden elegir en la sesión personalizada.</p>
     <div class="addbar grid-al"><div class="fld full"><label for="aTitle">Disco</label><input type="text" id="aTitle"></div><div class="fld full"><label for="aArt">Artista</label><input type="text" id="aArt"></div><div class="fld"><label for="aYear">Año</label><input type="number" id="aYear" min="1900" max="2100"></div><div class="fld"><label for="aDur">Duración (min)</label><input type="number" id="aDur" min="1" max="300" value="45"></div><label class="chk"><input type="checkbox" id="aCus" checked> Sesión personalizada</label><button class="btn sm" data-act="addAlb" type="button">Agregar</button></div>
     <div class="scroll-x"><div class="in"><div class="arow head grid-al"><span>Disco</span><span>Artista</span><span>Año</span><span>Duración</span><span>Personalizada</span><span></span></div>
     ${D.albums.map(a => `<div class="arow grid-al"><label class="mf full"><span>Disco</span><input type="text" data-alb="${a.id}" data-k="title" value="${esc(a.title)}" aria-label="Disco"></label><label class="mf full"><span>Artista</span><input type="text" data-alb="${a.id}" data-k="artist" value="${esc(a.artist)}" aria-label="Artista"></label><label class="mf "><span>Año</span><input type="number" data-alb="${a.id}" data-k="year" min="1900" max="2100" value="${esc(a.year || '')}" aria-label="Año"></label><label class="mf "><span>Duración (min)</span><input type="number" data-alb="${a.id}" data-k="dur" min="1" max="300" value="${a.dur}" aria-label="Duración en minutos"></label><label class="chk"><input type="checkbox" data-alb="${a.id}" data-k="custom"${a.custom ? ' checked' : ''}> Disponible</label><button class="btn ghost sm" data-delalb="${a.id}" type="button">Quitar</button></div>`).join('')}</div></div>`;
  } else if (tab === 'cal') {
    b.innerHTML = `<p class="note" style="margin-top:0">Tocá un día para bloquearlo o desbloquearlo. Los días bloqueados no se pueden elegir en la sesión personalizada. Las funciones programadas no cambian.</p>
     <div class="admcal" style="margin-top:1rem"><div class="cal" id="aCal"></div><div class="cal-leg"><span><i style="background:#1a0e18"></i>Bloqueado</span><span><i style="background:var(--teal-hi);border-radius:50%"></i>Función programada</span><span><i style="background:var(--warn);border-radius:50%"></i>Sesión reservada</span></div></div>
     <p class="note" id="blkList"></p>`;
    renderCal();
  } else if (tab === 'fot') {
    b.innerHTML = `<p class="note" style="margin-top:0">Estas fotos se muestran en la sección La sala. Podés agregar, reemplazar, quitar y cambiar el orden. Se achican solas a 1600 px antes de subir.</p>
     ${photoCards('photos')}`;
  } else {
    b.innerHTML = `<div class="sg"><div>
     <div class="fld"><label for="sPay">Link o alias de pago</label><input type="text" id="sPay" data-set="payLink" value="${esc(s.payLink)}"><span class="note" style="margin:0">Si empieza con https:// se muestra como botón. Si no, como alias para copiar.</span></div>
     <div class="fld"><label for="sRoom">Precio de la sesión personalizada (sala completa)</label><input type="number" id="sRoom" data-set="priceRoom" min="0" step="1000" value="${s.priceRoom}"><span class="note" style="margin:0">Seña del 50%: ${money(depositOf(s.priceRoom))}</span></div>
     <div class="fld"><label for="sSeat">Precio por butaca sugerido para funciones nuevas</label><input type="number" id="sSeat" data-set="priceSeat" min="0" step="500" value="${s.priceSeat}"><span class="note" style="margin:0">Cada función tiene su propio precio en la pestaña Funciones.</span></div>
     <div class="fld"><label for="sGap">Tiempo entre sesiones (min)</label><input type="number" id="sGap" data-set="gapMin" min="0" step="5" value="${s.gapMin}"><span class="note" style="margin:0">Se suma a la duración del disco para que no se pisen dos sesiones.</span></div>
     <div class="fld"><label for="sHold">Tiempo para mandar el comprobante (min)</label><input type="number" id="sHold" data-set="holdMin" min="5" max="4320" step="5" value="${s.holdMin}"><span class="note" style="margin:0">Ahora: ${holdTxt(s.holdMin)}. Sin confirmar en ese tiempo, el lugar se libera. Va de 5 minutos a 72 horas (4320) y vale para las reservas nuevas.</span></div>
     </div><div>
     <div class="fld"><label for="sWa">WhatsApp que recibe los mensajes (solo números, con 54 y 9)</label><input type="text" id="sWa" data-set="phone" value="${esc(s.phone)}" inputmode="numeric"></div>
     <div class="fld"><label for="sWaShow">WhatsApp como se muestra</label><input type="text" id="sWaShow" data-set="phoneShow" value="${esc(s.phoneShow)}"></div>
     <div class="fld"><span class="lbl">Aviso por mail de cada reserva</span><span class="note" style="margin:0">El mail que los recibe se carga o se cambia en Netlify: <b>Forms → Submission notifications</b>.</span><div class="row" style="margin-top:.3rem"><button class="btn ghost sm" data-act="mailTest" type="button">Enviar aviso de prueba</button></div><span class="note" id="mailRes" role="status" style="margin:0">${esc(mailRes)}</span></div>
     <div class="fld"><label for="sIg">Instagram</label><input type="text" id="sIg" data-set="instagram" value="${esc(s.instagram)}"></div>
     </div></div>
     <div class="lbl" style="margin:1.6rem 0 .3rem">Códigos de descuento</div>
     <p class="note" style="margin:0">El código lleva de 6 a 20 letras o números, y puede ser solo de letras. Con <b>100%</b> es una invitación: la reserva se confirma sola y la persona ve su ticket al terminar.</p>
     <div class="ncbox"><div class="fld full"><label for="ncCode">Código</label><div class="codebox"><input type="text" id="ncCode" maxlength="20" autocomplete="off"><button class="btn ghost sm" data-act="genCode" type="button">Generar</button></div></div>
      <div class="fld"><label for="ncPct">Descuento %</label><input type="number" id="ncPct" min="1" max="100" value="10"></div>
      <div class="fld"><label for="ncMax">Tope de personas</label><input type="number" id="ncMax" min="1" max="999" placeholder="Sin tope"></div>
      <div class="fld full"><label for="ncFun">Vale para</label><select id="ncFun"><option value="">Funciones y sesiones</option><option value="1">Solo funciones</option></select></div>
      <button class="btn sm" data-act="addCode" type="button">Crear código</button><button class="btn ghost sm" data-act="guestCode" type="button">Preparar invitación</button></div>
     <div class="codes">${D.codes.length ? D.codes.map(c => { const n = codeUsed(D, c.code), k = esc(c.code); return `<div class="cocard${c.on ? '' : ' off'}"><div class="cotop"><b>${k}</b>${c.pct >= 100 ? '<span class="pill ok">Invitación</span>' : ''}<span class="hint">${n}${c.max ? ' de ' + c.max : ''} ${n === 1 && !c.max ? 'persona' : 'personas'}</span></div>
       <div class="cof"><label><span>Descuento %</span><input type="number" data-cof="pct" data-c="${k}" min="1" max="100" value="${c.pct}"></label><label><span>Tope de personas</span><input type="number" data-cof="max" data-c="${k}" min="1" max="999" value="${c.max || ''}" placeholder="Sin tope"></label><label><span>Vale para</span><select data-cof="fun" data-c="${k}"><option value="">Funciones y sesiones</option><option value="1"${c.fun ? ' selected' : ''}>Solo funciones</option></select></label>
       <label class="chk"><input type="checkbox" data-con="${k}"${c.on ? ' checked' : ''}> Activo</label><button class="btn ghost sm" data-cdel="${k}" type="button">Quitar</button></div></div>`; }).join('') : '<p class="hint">Todavía no hay códigos.</p>'}</div>
     <div class="lbl" style="margin:1.6rem 0 .6rem">Reglas fijas</div>
     <ul class="fixed-rules"><li><b>Funciones:</b> pago del 100% por transferencia · 9 butacas · se ven las próximas ${R.VISIBLE}.</li><li><b>Sesión personalizada:</b> precio por sala completa · 2 días de anticipación · inicio de 14:00 a 22:30 · seña del 50% y saldo hasta 24 h antes · las reprogramaciones se piden por mensaje directo.</li><li><b>Invitaciones (código del 100% o cargadas en Reservas):</b> se confirman solas, sin comprobante.</li><li><b>Confirmación:</b> manual, cuando llega el comprobante por WhatsApp. Sin comprobante, el lugar se libera después de ${holdTxt(s.holdMin)}.</li><li><b>Contraseña del panel:</b> se cambia en Netlify (variable ADMIN_PASSWORD).</li></ul>`;
  }
}

function msgPreview() {
  const ta = $('#sMsg'), out = $('#msgPrev'); if (!ta || !out) return;
  const sample = D.res.find(r => r.status === 'confirmada') || { name: 'Ana Pérez', code: 'MI-7K3P', albumId: (D.albums[0] || {}).id, date: todayIso(), time: '20:00', kind: 'fixed', seats: ['B2', 'B3'], people: 2, total: 24000, paid: 24000 };
  out.textContent = fillMsg(ta.value, sample);
}

/* ================= eventos ================= */
const copyOf = k => JSON.parse(JSON.stringify(D[k]));
document.addEventListener('click', e => {
  const t = e.target, c = s => t.closest(s); let n;
  if ((n = c('[data-close]'))) { $('#' + n.getAttribute('data-close')).hidden = true; return; }
  if (!D) return;
  if ((n = c('[data-tab]'))) { tab = n.getAttribute('data-tab'); renderAdmin(); return; }
  if ((n = c('[data-tk]'))) { ticketAction(n.getAttribute('data-tk'), n.getAttribute('data-id')); return; }
  if ((n = c('[data-vin]'))) { const ta = $('#sMsg'), v = '{' + n.getAttribute('data-vin') + '}', p = ta.selectionStart ?? ta.value.length; ta.value = ta.value.slice(0, p) + v + ta.value.slice(ta.selectionEnd ?? p); ta.focus(); ta.selectionStart = ta.selectionEnd = p + v.length; msgPreview(); return; }
  if ((n = c('[data-act=msgSave]'))) { save('settings', { [msgKey]: $('#sMsg').value }, 'Mensaje guardado'); return; }
  if ((n = c('[data-act=msgReset]'))) { $('#sMsg').value = DEFAULT_MSGS[msgKey]; msgPreview(); toast('Texto original restaurado: tocá Guardar mensaje'); return; }
  if ((n = c('[data-act=inv]'))) { openInv(); return; }
  if ((n = c('[data-act=invGo]'))) { createInv(); return; }
  if ((n = c('[data-ikind]'))) { inv.kind = n.getAttribute('data-ikind'); inv.err = ''; renderInv(); return; }
  if ((n = c('[data-iseat]'))) { const x = n.getAttribute('data-iseat'); inv.seats = inv.seats.includes(x) ? inv.seats.filter(y => y !== x) : [...inv.seats, x]; n.setAttribute('aria-pressed', inv.seats.includes(x)); return; }
  if ((n = c('[data-adm=delete],[data-adm=purge]')) && !n.dataset.sure) { n.dataset.sure = 1; n.textContent = n.getAttribute('data-adm') === 'purge' ? '¿Borrar todas? Tocá de nuevo' : '¿Borrar? Tocá de nuevo'; return; } // no se puede deshacer
  if ((n = c('[data-adm]'))) { resAction(n.getAttribute('data-adm'), n.getAttribute('data-id')); return; }
  if ((n = c('[data-mk]'))) { const a = n.getAttribute('data-mk'), id = n.getAttribute('data-id'); setTimeout(() => setMark(a, id, true), 400); return; } // el link abre WhatsApp
  if ((n = c('[data-unmk]'))) { setMark(n.getAttribute('data-unmk'), n.getAttribute('data-id'), false); return; }
  if ((n = c('[data-lpng]'))) { listPng(n.getAttribute('data-lpng')); return; }
  if ((n = c('[data-act=placeSave]'))) { const v = Object.fromEntries(Object.entries(PLACE_F).map(([id, k]) => [k, $('#' + id).value])); placeDraft = v; save('settings', v, 'Sección Dónde actualizada'); return; }
  if ((n = c('[data-act=infoAll]'))) { renderInfo(); $('#ovList').hidden = false; return; }
  if ((n = c('[data-mkey]'))) { const ta = $('#sMsg'); if (ta && ta.value !== D.settings[msgKey] && !n.dataset.sure) { n.dataset.sure = 1; toast('Hay cambios sin guardar. Guardalos, o tocá de nuevo para descartarlos.'); return; } msgKey = n.getAttribute('data-mkey'); renderTab(); return; }
  if ((n = c('[data-calnav]'))) { calM += +n.getAttribute('data-calnav'); if (calM < 0) { calM = 11; calY--; } if (calM > 11) { calM = 0; calY++; } renderCal(); return; }
  if ((n = c('[data-block]'))) { const di = n.getAttribute('data-block'), L = D.blocked.includes(di) ? D.blocked.filter(x => x !== di) : [...D.blocked, di]; save('blocked', L, D.blocked.includes(di) ? 'Día desbloqueado' : 'Día bloqueado'); return; }
  if ((n = c('[data-delev]'))) { const id = n.getAttribute('data-delev'); save('events', D.events.filter(x => x.id !== id), 'Función quitada'); return; }
  if ((n = c('[data-delalb]'))) {
    const id = n.getAttribute('data-delalb');
    if (D.events.some(x => x.albumId === id && +evStart(x) > Date.now()) || D.res.some(r => r.albumId === id && active(r) && +resStart(r) > Date.now())) { toast('Ese disco está en una función o reserva próxima.'); return; }
    save('albums', D.albums.filter(x => x.id !== id), 'Disco quitado'); return;
  }
  if ((n = c('[data-pdel]'))) { const l = listOf(n); save(l, D[l].filter(p => p.id !== n.getAttribute('data-pdel')), 'Foto quitada'); return; }
  if ((n = c('[data-pmove]'))) { const l = listOf(n), L = copyOf(l), i = L.findIndex(p => p.id === n.getAttribute('data-pmove')), j = i + +n.getAttribute('data-dir'); if (i > -1 && j >= 0 && j < L.length) { [L[i], L[j]] = [L[j], L[i]]; save(l, L, 'Orden guardado'); } return; }
  if ((n = c('[data-cdel]'))) { save('codes', D.codes.filter(x => x.code !== n.getAttribute('data-cdel')), 'Código quitado'); return; }
  if ((n = c('[data-act]'))) {
    const a = n.getAttribute('data-act');
    if (a === 'logout') { logout(); D = null; gate(); }
    if (a === 'reload') { mark('Actualizando…'); reload().then(() => { renderAdmin(); toast('Datos actualizados'); }, er => toast(er.message)); }
    if (a === 'addEv') {
      const d = $('#nDate').value, tm = $('#nTime').value, al = $('#nAlb').value;
      if (!d || !tm || !al) { toast('Completá fecha, hora y disco'); return; }
      save('events', [...copyOf('events'), { id: uid('e'), date: d, time: tm, albumId: al, price: Number($('#nPrice').value) || 0 }], 'Función agregada');
    }
    if (a === 'addAlb') {
      const ti = $('#aTitle').value.trim(), du = Number($('#aDur').value) || 0;
      if (!ti || du < 1) { toast('Escribí el disco y su duración'); return; }
      save('albums', [...copyOf('albums'), { id: uid('a'), title: ti, artist: $('#aArt').value.trim(), year: Number($('#aYear').value) || null, dur: du, custom: $('#aCus').checked }], 'Disco agregado');
    }
    if (a === 'mailTest') { testMail(); return; }
    if (a === 'genCode' || a === 'guestCode') {
      const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', Dg = '23456789', pick = s => s[Math.floor(Math.random() * s.length)]; let v;
      do { const ch = [pick(Dg), pick(Dg), pick(L), pick(L), pick(L), pick(L)]; for (let i = ch.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ch[i], ch[j]] = [ch[j], ch[i]]; } v = ch.join(''); } while (D.codes.some(x => x.code === v));
      $('#ncCode').value = v;
      if (a === 'guestCode') { $('#ncPct').value = 100; $('#ncMax').value = 2; $('#ncFun').value = '1'; toast('Revisá los datos y tocá Crear código'); }
    }
    if (a === 'addCode') {
      const v = $('#ncCode').value.trim().toUpperCase(), pc = Math.round(Number($('#ncPct').value));
      if (!validCode(v)) { toast('El código lleva entre 6 y 20 caracteres, solo letras o números, sin espacios.'); return; }
      if (D.codes.some(x => x.code === v)) { toast('Ese código ya existe.'); return; }
      if (!(pc >= 1 && pc <= 100)) { toast('El porcentaje va de 1 a 100.'); return; }
      save('codes', [...copyOf('codes'), { code: v, pct: pc, on: true, max: Number($('#ncMax').value) || null, fun: !!$('#ncFun').value }], 'Código ' + v + ' creado');
    }
  }
});
document.addEventListener('change', e => {
  const t = e.target; if (!D || !t.getAttribute) return;
  const k = t.getAttribute('data-k');
  if (t.hasAttribute('data-inv')) { inv[t.getAttribute('data-inv')] = t.value; if (t.matches('select:not(#iTime):not(#iPeo),#iDate')) renderInv(); return; }
  if (t.hasAttribute('data-ev')) { const L = copyOf('events'), ev = L.find(x => x.id === t.getAttribute('data-ev')); if (ev) { ev[k] = k === 'price' ? (Number(t.value) || 0) : t.value; save('events', L); } }
  else if (t.hasAttribute('data-alb')) { const L = copyOf('albums'), al = L.find(x => x.id === t.getAttribute('data-alb')); if (al) { al[k] = k === 'custom' ? t.checked : k === 'dur' ? Math.max(1, Number(t.value) || 1) : k === 'year' ? (Number(t.value) || null) : t.value; save('albums', L); } }
  else if (t.hasAttribute('data-set')) { save('settings', { [t.getAttribute('data-set')]: t.value.trim() }); }
  else if (t.hasAttribute('data-arr')) setMark('arrive', t.getAttribute('data-arr'), t.checked);
  else if (t.id === 'lisSel') { lisKey = t.value; renderTab(); }
  else if (t.id === 'sMsg') { /* se guarda con el botón */ }
  else if (t.hasAttribute('data-photo')) photoUpload(t);
  else if (t.hasAttribute('data-pcap')) { const l = listOf(t), L = copyOf(l), p = L.find(x => x.id === t.getAttribute('data-pcap')); if (p) { p.cap = t.value.trim(); save(l, L); } }
  else if (t.hasAttribute('data-cof')) { const L = copyOf('codes'), c = L.find(x => x.code === t.getAttribute('data-c')), f = t.getAttribute('data-cof'); if (c) { if (f === 'fun') c.fun = !!t.value; else if (f === 'max') c.max = Number(t.value) || null; else c.pct = Math.min(100, Math.max(1, Math.round(Number(t.value) || 1))); save('codes', L); } }
  else if (t.hasAttribute('data-con')) { const L = copyOf('codes'), c = L.find(x => x.code === t.getAttribute('data-con')); if (c) { c.on = t.checked; save('codes', L, c.on ? 'Código activado' : 'Código desactivado'); } }
});
document.addEventListener('input', e => {
  if (e.target.matches('#iName,#iPhone')) inv[e.target.getAttribute('data-inv')] = e.target.value;
  if (e.target.id === 'sMsg') msgPreview();
  if (PLACE_F[e.target.id]) { placeDraft = { ...placeDraft, [PLACE_F[e.target.id]]: e.target.value }; $('#pDirty').hidden = false; }
});
document.addEventListener('toggle', e => { if (e.target.id === 'canc') cancOpen = e.target.open; }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape') $('#ovList').hidden = true; });

/* ================= arranque ================= */
(async () => {
  if (!KEY) { gate(); return; }
  try { await reload(); renderAdmin(); } catch (e) { gate(KEY ? '' : e.message); }
})();
setInterval(() => { if (D && !busy && !markN && ['res', 'lis'].includes(tab) && $('#ovList').hidden && !document.activeElement.matches('input:not([type=checkbox]),select,textarea')) reload().then(renderAdmin).catch(() => {}); }, 30000);
