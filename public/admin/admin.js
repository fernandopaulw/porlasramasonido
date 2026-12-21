import {
  R, pad, at, addMin, addDaysIso, todayIso, weekdayOf, digits, hm, dmy, longDate, whenTxt, money, monthTitle,
  F_MON, F_WK, F_DAY, cap,
  validCode, depositOf, resStart, balance, firstPay, limitOf, expired, active, payState, albumOf, evStart, buildCtx, takenSet
} from '/js/core.js';
import { drawTicket, loadTicketFonts } from '/admin/ticket.js';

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
  if (busy) return; busy = true; mark('Guardando…');
  try { take(await api('config', { method: 'PUT', body: JSON.stringify({ section, value }) })); toast(ok); }
  catch (e) { toast(e.message); try { await reload(); } catch {} }
  finally { busy = false; mark(''); renderTab(); }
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
const TABS = [['res', 'Reservas'], ['fun', 'Funciones'], ['alb', 'Discos'], ['cal', 'Calendario'], ['fot', 'Fotos'], ['set', 'Precios y ajustes']];
function renderAdmin() {
  const pend = D.res.filter(r => r.status === 'pendiente' && !expired(r)).length;
  $('#admBox').innerHTML = `<div class="adm-top"><div><div class="eyebrow">Música Inmersiva · Panel</div><h2>Administración</h2></div>
    <div class="row"><span class="saving" id="saving"></span><button class="btn ghost sm" data-act="reload" type="button">Actualizar</button><a class="btn ghost sm" href="/inmersiva/" target="_blank" rel="noopener">Ver la web</a><button class="btn ghost sm" data-act="logout" type="button">Salir</button></div></div>
    <div class="tabs" role="tablist">${TABS.map(t => `<button class="tab" role="tab" aria-selected="${tab === t[0]}" data-tab="${t[0]}">${t[1]}${t[0] === 'res' && pend ? ` (${pend})` : ''}</button>`).join('')}</div><div id="admBody"></div>`;
  renderTab();
}
const albumOpts = sel => D.albums.map(a => `<option value="${esc(a.id)}"${a.id === sel ? ' selected' : ''}>${esc(a.artist ? a.artist + ' · ' : '')}${esc(a.title)} · ${a.dur} min</option>`).join('');
const waLink = (txt, num) => `https://wa.me/${num || D.settings.phone}?text=${encodeURIComponent(txt)}`;

/* ================= reservas ================= */
const VARS = [['nombre', 'Nombre del cliente'], ['codigo', 'Código de reserva'], ['disco', 'Nombre del disco'], ['artista', 'Artista'], ['fecha', 'Ej: Sábado 10 de enero'], ['hora', 'Ej: 21:30'], ['butacas', 'Butacas o “Sala completa · N personas”'], ['personas', 'Cantidad de personas'], ['total', 'Total de la reserva'], ['saldo', 'Saldo y hasta cuándo (vacío si ya pagó todo)'], ['direccion', 'Dirección del lugar']];
function fillMsg(tpl, r) {
  const a = album(r.albumId), b = balance(r);
  const v = {
    nombre: r.name, codigo: r.code, disco: a.title, artista: a.artist, fecha: longDate(r.date), hora: r.time,
    butacas: r.kind === 'fixed' ? (r.seats.length === 1 ? 'Butaca: ' : 'Butacas: ') + r.seats.join(', ') : `Sala completa · ${r.people} ${r.people === 1 ? 'persona' : 'personas'}`,
    personas: String(r.people), total: money(r.total),
    saldo: b > 0 ? `Saldo: ${money(b)}, se paga hasta el ${whenTxt(limitOf(r)).toLowerCase()} a ${D.settings.payLink}` : '',
    direccion: D.settings.address
  };
  // cada línea con una palabra entre llaves que queda vacía (o solo con su etiqueta, ej. "Saldo: ") se borra
  return String(tpl || '').split('\n').map(line => {
    if (!/\{\w+\}/.test(line)) return line;
    let empty = false;
    const out = line.replace(/\{(\w+)\}/g, (m, k) => { if (!(k in v)) return m; if (!v[k]) empty = true; return v[k]; });
    return empty && out.replace(/[^:]*:\s*$/, '').trim() === '' ? null : out;
  }).filter(l => l !== null).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
const confirmMsg = r => fillMsg(D.settings.confirmMsg, r);

/* ---- ticket PNG ---- */
let TIMG = null;
const loadImg = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
async function ticketAssets() {
  if (!TIMG) {
    await loadTicketFonts();
    const [bg, bits, title, logo] = await Promise.all(['/inmersiva/img/fondo-alto.jpg', '/inmersiva/img/fondo-binario.jpg', '/inmersiva/img/titulo.png', '/img/logo.png'].map(loadImg));
    TIMG = { bg, bits, title, logo };
  }
  return TIMG;
}
function ticketData(r) {
  const a = album(r.albumId), s = resStart(r), lim = limitOf(r), b = balance(r);
  return {
    kind: r.kind, code: r.code, title: a.title, artist: a.artist, year: a.year, dur: a.dur,
    weekday: cap(F_WK.format(s)), day: F_DAY.format(s), month: F_MON.format(s).replace('.', ''), time: r.time,
    seats: r.seats, people: r.people, name: r.name, totalTxt: money(r.total), disc: r.disc,
    balance: b, balanceTxt: money(b), balanceUntil: `${F_WK.format(lim).slice(0, 3)} ${dmy(lim).slice(0, 5)} ${hm(lim)}`,
    address: 'SUM de La Cabaña de los Muñecos · ' + D.settings.address
  };
}
async function ticketBlob(r) {
  const c = document.createElement('canvas');
  drawTicket(c, ticketData(r), await ticketAssets());
  return await new Promise(ok => c.toBlob(ok, 'image/png'));
}
const ticketName = r => `Ticket ${r.code} - Musica Inmersiva.png`;
async function ticketAction(kind, id) {
  const r = D.res.find(x => x.id === id); if (!r) return;
  mark('Generando ticket…');
  try {
    const blob = await ticketBlob(r);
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
  const a = album(r.albumId), [st, cls] = payState(r), bl = balance(r), cli = digits(r.phone); let acts = '';
  if (r.status === 'pendiente') acts = `<button class="btn sm" data-adm="ok" data-id="${r.id}" type="button">${expired(r) ? 'Confirmar igual' : 'Confirmar pago'} · ${money(firstPay(r))}</button><button class="btn ghost sm" data-adm="cancel" data-id="${r.id}" type="button">Cancelar</button>`;
  else if (r.status === 'confirmada') {
    acts = (canShareFiles ? `<button class="btn sm" data-tk="share" data-id="${r.id}" type="button">Compartir ticket</button>` : '') +
      `<button class="btn ${canShareFiles ? 'ghost ' : ''}sm" data-tk="dl" data-id="${r.id}" type="button">Descargar ticket</button><a class="btn ghost sm" href="${esc(waLink(confirmMsg(r), cli))}" target="_blank" rel="noopener">Enviar confirmación</a>`;
    if (bl > 0) acts += `<button class="btn sm" data-adm="bal" data-id="${r.id}" type="button">Saldo recibido · ${money(bl)}</button><a class="btn ghost sm" href="${esc(waLink(remindMsg(r), cli))}" target="_blank" rel="noopener">Recordar saldo</a>`;
    acts += `<button class="btn ghost sm" data-adm="cancel" data-id="${r.id}" type="button">Cancelar</button>`;
  } else acts = `<button class="btn ghost sm" data-adm="restore" data-id="${r.id}" type="button">Restaurar como pendiente</button>`;
  return `<div class="rrow"><div><b>${esc(r.code)}</b><small>${r.kind === 'fixed' ? 'Función' : 'Sesión'}</small><span class="pill ${cls}" style="margin-top:.4rem">${st}</span></div><div>${esc(r.name)}<small>${esc(r.phone)}</small></div><div>${esc(a.title)}<small>${esc(whenTxt(resStart(r)))} · ${r.kind === 'fixed' ? esc(r.seats.join(', ')) : r.people + ' pers.'}</small></div><div>${money(r.paid)} de ${money(r.total)}${r.disc ? `<small>Código ${esc(r.disc.code)} · −${r.disc.pct}%</small>` : ''}${bl > 0 && r.status === 'confirmada' ? `<small>Saldo ${money(bl)} hasta ${esc(hm(limitOf(r)))} del ${esc(dmy(limitOf(r)))}</small>` : ''}</div><div class="ra">${acts}</div></div>`;
}
async function resAction(action, id) {
  if (busy) return; busy = true; mark('Guardando…');
  try { const d = await api('reserva', { method: 'POST', body: JSON.stringify({ id, action }) }); take(d); toast(d.msg || 'Listo'); }
  catch (e) { toast(e.message); try { await reload(); } catch {} }
  finally { busy = false; renderAdmin(); }
}

/* ---- listas por sesión (CSV) ---- */
function sessions() {
  const from = Date.now() - 3 * 3600000, L = [];
  D.events.filter(e => +evStart(e) >= from).sort(byStart).forEach(e => { const rs = D.res.filter(r => r.kind === 'fixed' && r.eventId === e.id && r.status === 'confirmada'); L.push({ key: 'e:' + e.id, start: evStart(e), title: album(e.albumId).title, kind: 'Función', rs, people: rs.reduce((n, r) => n + r.people, 0) }); });
  D.res.filter(r => r.kind === 'custom' && r.status === 'confirmada' && +resStart(r) >= from).forEach(r => L.push({ key: 'r:' + r.id, start: resStart(r), title: album(r.albumId).title, kind: 'Sesión personalizada', rs: [r], people: r.people }));
  return L.sort((a, b) => a.start - b.start);
}
function listsHTML() {
  const L = sessions();
  return `<details style="margin-top:1rem"><summary class="lbl" style="cursor:pointer">Listas por sesión · descargar confirmadas</summary><div class="lists">${L.length ? L.map(x => `<div class="lrow"><div>${esc(whenTxt(x.start))}<small>${x.kind} · ${esc(x.title)}</small></div><div>${x.rs.length} ${x.rs.length === 1 ? 'reserva' : 'reservas'} · ${x.people} ${x.people === 1 ? 'persona' : 'personas'}</div><div class="ra"><button class="btn sm" data-csv="${x.key}" type="button"${x.rs.length ? '' : ' disabled'}>Descargar</button><button class="btn ghost sm" data-csvv="${x.key}" type="button"${x.rs.length ? '' : ' disabled'}>Ver</button></div></div>`).join('') : '<p class="hint">No hay sesiones próximas.</p>'}</div></details>`;
}
const CSV_HEAD = ['Código', 'Tipo', 'Fecha', 'Hora', 'Disco', 'Artista', 'Duración (min)', 'Butacas', 'Personas', 'Nombre', 'WhatsApp', 'Subtotal', 'Código descuento', 'Descuento %', 'Total', 'Pagado', 'Saldo', 'Saldo hasta', 'Estado', 'Reservada el'];
function csvFor(key) {
  const x = sessions().find(s => s.key === key); if (!x) return null;
  const q = v => { v = String(v ?? ''); return /[";\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const rows = x.rs.map(r => { const a = album(r.albumId), lim = limitOf(r); return [r.code, r.kind === 'fixed' ? 'Función' : 'Sesión personalizada', dmy(resStart(r)), r.time, a.title, a.artist, a.dur, r.seats.join(' '), r.people, r.name, r.phone, r.subtotal ?? r.total, r.disc ? r.disc.code : '', r.disc ? r.disc.pct : '', r.total, r.paid, balance(r), balance(r) > 0 ? dmy(lim) + ' ' + hm(lim) : '', payState(r)[0], dmy(new Date(r.created)) + ' ' + hm(new Date(r.created))]; });
  const fx = x.rs[0] || {};
  const name = `musica-inmersiva_${x.key.startsWith('e:') ? D.events.find(e => 'e:' + e.id === x.key).date : fx.date}_${hm(x.start).replace(':', '')}.csv`;
  return { x, name, text: [CSV_HEAD, ...rows].map(r => r.map(q).join(';')).join('\r\n') };
}
function downloadCSV(key) {
  const c = csvFor(key); if (!c) return;
  const url = URL.createObjectURL(new Blob(['\ufeff' + c.text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = c.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000); toast('Descargando ' + c.name);
}
function viewCSV(key) {
  const c = csvFor(key); if (!c) return;
  $('#lsBox').innerHTML = `<button class="x" data-close="ovList" aria-label="Cerrar">×</button><div class="eyebrow">Lista de confirmadas</div><h3 id="lsTitle">${esc(whenTxt(c.x.start))}</h3><p class="note">${esc(c.x.kind)} · ${esc(c.x.title)} · ${c.x.rs.length} ${c.x.rs.length === 1 ? 'reserva' : 'reservas'}. Formato CSV con punto y coma: se abre en Excel o Google Sheets.</p><textarea class="csv" id="csvTxt" readonly>${esc(c.text)}</textarea><div class="acts"><button class="btn" data-csv="${c.x.key}" type="button">Descargar archivo</button><button class="btn ghost" data-copy="csv" type="button">Copiar todo</button></div>`;
  $('#ovList').hidden = false;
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
    im.onload = () => { const k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); c.toBlob(b => b ? ok(b) : ko(), 'image/jpeg', 0.84); };
    im.src = url;
  });
}
async function photoUpload(input) {
  const f = input.files && input.files[0], id = input.getAttribute('data-photo'); if (!f) return;
  if (!/^image\//.test(f.type)) { toast('Elegí un archivo de imagen (JPG, PNG o WebP).'); return; }
  let blob; try { blob = await resizeImage(f); } catch { toast('No pudimos leer esa imagen.'); return; }
  if (busy) return; busy = true; mark('Subiendo foto…');
  try { take(await api('foto?id=' + encodeURIComponent(id === 'new' ? '' : id), { method: 'POST', body: blob, headers: { 'content-type': 'image/jpeg' } })); toast(id === 'new' ? 'Foto agregada' : 'Foto reemplazada'); }
  catch (e) { toast(e.message); }
  finally { busy = false; mark(''); renderTab(); }
}

/* ================= pestañas ================= */
function renderTab() {
  const b = $('#admBody'); if (!b) return;
  const s = D.settings, now = Date.now(), c = ctx();
  if (tab === 'res') {
    const up = D.res.filter(r => +resStart(r) >= now - 3 * 3600000);
    const grp = [['Esperando comprobante', up.filter(r => r.status === 'pendiente' && !expired(r))], ['Confirmadas', up.filter(r => r.status === 'confirmada')], ['Vencidas sin comprobante (lugar liberado)', up.filter(r => expired(r))], ['Canceladas', up.filter(r => r.status === 'cancelada')]];
    b.innerHTML = `<p class="note" style="margin-top:0">Cuando llegue el comprobante por WhatsApp, tocá <b>Confirmar pago</b>. Una reserva pendiente ocupa su lugar ${R.HOLD_MIN} minutos; después se libera sola.</p>` + listsHTML() +
      (grp.map(([t, L]) => L.length ? `<div class="lbl" style="margin:1.4rem 0 .2rem">${t} · ${L.length}</div><div class="scroll-x"><div class="in">${L.sort((x, y) => resStart(x) - resStart(y)).map(resRow).join('')}</div></div>` : '').join('') || '<p class="empty">Todavía no hay reservas próximas.</p>');
  } else if (tab === 'fun') {
    const evs = D.events.slice().sort(byStart);
    b.innerHTML = `<p class="note" style="margin-top:0">La web muestra las próximas ${R.VISIBLE} funciones y oculta sola las que ya pasaron. Podés cargar más hacia adelante.</p>
     <div class="addbar grid-ev"><div class="fld"><label for="nDate">Fecha</label><input type="date" id="nDate" min="${todayIso()}"></div><div class="fld"><label for="nTime">Hora</label><input type="time" id="nTime" value="20:00"></div><div class="fld"><label for="nAlb">Disco</label><select id="nAlb">${albumOpts()}</select></div><div class="fld"><label for="nPrice">Precio butaca</label><input type="number" id="nPrice" min="0" step="500" value="${s.priceSeat}"></div><span></span><button class="btn sm" data-act="addEv" type="button">Agregar</button></div>
     ${evs.length ? `<div class="scroll-x"><div class="in"><div class="arow head grid-ev"><span>Fecha</span><span>Hora</span><span>Disco</span><span>Precio</span><span>Ocupadas</span><span></span></div>
     ${evs.map(e => { const past = +evStart(e) <= now, n = Object.keys(takenSet(c, e.id)).length; return `<div class="arow grid-ev${past ? ' past' : ''}"><input type="date" data-ev="${e.id}" data-k="date" value="${esc(e.date)}" aria-label="Fecha"><input type="time" data-ev="${e.id}" data-k="time" value="${esc(e.time)}" aria-label="Hora"><select data-ev="${e.id}" data-k="albumId" aria-label="Disco">${albumOpts(e.albumId)}</select><input type="number" data-ev="${e.id}" data-k="price" min="0" step="500" value="${esc(e.price)}" aria-label="Precio"><span class="sold">${n}/${R.SEATS}</span><button class="btn ghost sm" data-delev="${e.id}" type="button">Quitar</button></div>`; }).join('')}</div></div>` : '<p class="empty">Todavía no cargaste funciones.</p>'}`;
  } else if (tab === 'alb') {
    b.innerHTML = `<p class="note" style="margin-top:0">La duración se muestra en la web y se usa para calcular qué horarios quedan libres. Marcá qué discos se pueden elegir en la sesión personalizada.</p>
     <div class="addbar grid-al"><div class="fld"><label for="aTitle">Disco</label><input type="text" id="aTitle"></div><div class="fld"><label for="aArt">Artista</label><input type="text" id="aArt"></div><div class="fld"><label for="aYear">Año</label><input type="number" id="aYear" min="1900" max="2100"></div><div class="fld"><label for="aDur">Duración (min)</label><input type="number" id="aDur" min="1" max="300" value="45"></div><label class="chk"><input type="checkbox" id="aCus" checked> Sesión personalizada</label><button class="btn sm" data-act="addAlb" type="button">Agregar</button></div>
     <div class="scroll-x"><div class="in"><div class="arow head grid-al"><span>Disco</span><span>Artista</span><span>Año</span><span>Duración</span><span>Personalizada</span><span></span></div>
     ${D.albums.map(a => `<div class="arow grid-al"><input type="text" data-alb="${a.id}" data-k="title" value="${esc(a.title)}" aria-label="Disco"><input type="text" data-alb="${a.id}" data-k="artist" value="${esc(a.artist)}" aria-label="Artista"><input type="number" data-alb="${a.id}" data-k="year" min="1900" max="2100" value="${esc(a.year || '')}" aria-label="Año"><input type="number" data-alb="${a.id}" data-k="dur" min="1" max="300" value="${a.dur}" aria-label="Duración en minutos"><label class="chk"><input type="checkbox" data-alb="${a.id}" data-k="custom"${a.custom ? ' checked' : ''}> Disponible</label><button class="btn ghost sm" data-delalb="${a.id}" type="button">Quitar</button></div>`).join('')}</div></div>`;
  } else if (tab === 'cal') {
    b.innerHTML = `<p class="note" style="margin-top:0">Tocá un día para bloquearlo o desbloquearlo. Los días bloqueados no se pueden elegir en la sesión personalizada. Las funciones programadas no cambian.</p>
     <div class="admcal" style="margin-top:1rem"><div class="cal" id="aCal"></div><div class="cal-leg"><span><i style="background:#1a0e18"></i>Bloqueado</span><span><i style="background:var(--teal-hi);border-radius:50%"></i>Función programada</span><span><i style="background:var(--warn);border-radius:50%"></i>Sesión reservada</span></div></div>
     <p class="note" id="blkList"></p>`;
    renderCal();
  } else if (tab === 'fot') {
    b.innerHTML = `<p class="note" style="margin-top:0">Estas fotos se muestran en la sección La sala. Podés agregar, reemplazar, quitar y cambiar el orden. Se achican solas a 1600 px antes de subir.</p>
     <div class="pgrid" style="margin-top:1rem">${D.photos.map((p, i) => `<div class="pcard">${shotHTML(p)}<input type="text" data-pcap="${p.id}" value="${esc(p.cap)}" aria-label="Texto de la foto" maxlength="80"><div class="row"><label class="btn sm filebtn">${p.src ? 'Reemplazar' : 'Subir foto'}<input type="file" accept="image/*" data-photo="${p.id}"></label><button class="btn ghost sm" data-pmove="${p.id}" data-dir="-1" type="button"${i ? '' : ' disabled'} aria-label="Mover antes">←</button><button class="btn ghost sm" data-pmove="${p.id}" data-dir="1" type="button"${i < D.photos.length - 1 ? '' : ' disabled'} aria-label="Mover después">→</button><button class="btn ghost sm" data-pdel="${p.id}" type="button">Quitar</button></div></div>`).join('')}
     <label class="pcard filebtn" style="place-items:center;min-height:200px;cursor:pointer;text-align:center"><span class="lbl">+ Agregar foto</span><input type="file" accept="image/*" data-photo="new"></label></div>`;
  } else {
    b.innerHTML = `<div class="sg"><div>
     <div class="fld"><label for="sPay">Link o alias de pago</label><input type="text" id="sPay" data-set="payLink" value="${esc(s.payLink)}"><span class="note" style="margin:0">Si empieza con https:// se muestra como botón. Si no, como alias para copiar.</span></div>
     <div class="fld"><label for="sRoom">Precio de la sesión personalizada (sala completa)</label><input type="number" id="sRoom" data-set="priceRoom" min="0" step="1000" value="${s.priceRoom}"><span class="note" style="margin:0">Seña del 50%: ${money(depositOf(s.priceRoom))}</span></div>
     <div class="fld"><label for="sSeat">Precio por butaca sugerido para funciones nuevas</label><input type="number" id="sSeat" data-set="priceSeat" min="0" step="500" value="${s.priceSeat}"><span class="note" style="margin:0">Cada función tiene su propio precio en la pestaña Funciones.</span></div>
     <div class="fld"><label for="sGap">Tiempo entre sesiones (min)</label><input type="number" id="sGap" data-set="gapMin" min="0" step="5" value="${s.gapMin}"><span class="note" style="margin:0">Se suma a la duración del disco para que no se pisen dos sesiones.</span></div>
     </div><div>
     <div class="fld"><label for="sAddr">Dirección</label><input type="text" id="sAddr" data-set="address" value="${esc(s.address)}"></div>
     <div class="fld"><label for="sWa">WhatsApp que recibe los mensajes (solo números, con 54 y 9)</label><input type="text" id="sWa" data-set="phone" value="${esc(s.phone)}" inputmode="numeric"></div>
     <div class="fld"><label for="sWaShow">WhatsApp como se muestra</label><input type="text" id="sWaShow" data-set="phoneShow" value="${esc(s.phoneShow)}"></div>
     <div class="fld"><label for="sIg">Instagram</label><input type="text" id="sIg" data-set="instagram" value="${esc(s.instagram)}"></div>
     </div></div>
     <div class="lbl" style="margin:.6rem 0 .3rem">Mensaje de confirmación</div>
     <p class="note" style="margin:0">Es el mensaje que se abre en WhatsApp con <b>Enviar confirmación</b>. Tocá una palabra para insertarla: se reemplaza por los datos de cada reserva. Las líneas que quedan vacías se borran solas.</p>
     <div class="msgedit"><div><textarea class="csv tmpl" id="sMsg" spellcheck="true">${esc(s.confirmMsg || '')}</textarea>
       <div class="vars">${VARS.map(([k, d]) => `<button class="var" type="button" data-vin="${k}" title="${esc(d)}">{${k}}</button>`).join('')}</div>
       <div class="acts" style="margin-top:.8rem"><button class="btn sm" data-act="msgSave" type="button">Guardar mensaje</button><button class="btn ghost sm" data-act="msgReset" type="button">Restaurar texto original</button></div></div>
       <div><span class="lbl">Vista previa con una reserva de ejemplo</span><pre class="msg" id="msgPrev"></pre></div></div>
     <div class="lbl" style="margin:1.6rem 0 .3rem">Códigos de descuento</div>
     <p class="note" style="margin:0">Mínimo 6 caracteres (letras o números, hasta 20) con al menos 2 números. Valen para funciones y sesiones.</p>
     <div class="codebox" style="margin-top:.7rem;flex-wrap:wrap"><input type="text" id="ncCode" maxlength="20" placeholder="Código" style="max-width:240px;text-transform:uppercase;font-family:var(--f-mono)"><input type="number" id="ncPct" min="1" max="100" value="10" style="max-width:110px" aria-label="Porcentaje"><span class="hint" style="align-self:center">%</span><button class="btn ghost sm" data-act="genCode" type="button">Generar</button><button class="btn sm" data-act="addCode" type="button">Crear código</button></div>
     <div class="codes">${D.codes.length ? D.codes.map(c => { const uses = D.res.filter(r => r.disc && r.disc.code === c.code && r.status === 'confirmada').length; return `<div class="crow"><b>${esc(c.code)}</b><label class="chk" style="gap:.3rem"><input type="number" data-cpct="${esc(c.code)}" min="1" max="100" value="${c.pct}" aria-label="Porcentaje de ${esc(c.code)}">%</label><span class="hint">${uses} ${uses === 1 ? 'uso confirmado' : 'usos confirmados'}</span><label class="chk"><input type="checkbox" data-con="${esc(c.code)}"${c.on ? ' checked' : ''}> Activo</label><button class="btn ghost sm" data-cdel="${esc(c.code)}" type="button">Quitar</button></div>`; }).join('') : '<p class="hint">Todavía no hay códigos.</p>'}</div>
     <div class="lbl" style="margin:1.6rem 0 .6rem">Reglas fijas</div>
     <ul class="fixed-rules"><li><b>Funciones:</b> pago del 100% por transferencia · 9 butacas · se ven las próximas 4.</li><li><b>Sesión personalizada:</b> precio por sala completa · 2 días de anticipación · inicio de 14:00 a 22:30 · seña del 50% y saldo hasta 24 h antes · las reprogramaciones se piden por mensaje directo.</li><li><b>Confirmación:</b> manual, cuando llega el comprobante por WhatsApp. Sin comprobante, el lugar se libera a los 30 minutos.</li><li><b>Contraseña del panel:</b> se cambia en Netlify (variable ADMIN_PASSWORD).</li></ul>`;
    msgPreview();
  }
}

const DEFAULT_MSG = 'Hola {nombre}! Recibimos tu pago y tu reserva de Música Inmersiva está confirmada.\nCódigo: {codigo}\nDisco: {disco} · {artista}\nFecha: {fecha} · {hora} hs\n{butacas}\nLugar: {direccion}\n{saldo}\nTe mando tu ticket: presentalo al ingresar. ¡Te esperamos!';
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
  if ((n = c('[data-act=msgSave]'))) { save('settings', { confirmMsg: $('#sMsg').value }, 'Mensaje guardado'); return; }
  if ((n = c('[data-act=msgReset]'))) { $('#sMsg').value = DEFAULT_MSG; msgPreview(); toast('Texto original restaurado: tocá Guardar mensaje'); return; }
  if ((n = c('[data-adm]'))) { resAction(n.getAttribute('data-adm'), n.getAttribute('data-id')); return; }
  if ((n = c('[data-csv]'))) { downloadCSV(n.getAttribute('data-csv')); return; }
  if ((n = c('[data-csvv]'))) { viewCSV(n.getAttribute('data-csvv')); return; }
  if ((n = c('[data-copy]'))) { const ta = $('#csvTxt'); ta.select(); try { navigator.clipboard.writeText(ta.value).then(() => toast('Lista copiada'), () => toast('Texto seleccionado: copialo')); } catch { toast('Texto seleccionado: copialo'); } return; }
  if ((n = c('[data-calnav]'))) { calM += +n.getAttribute('data-calnav'); if (calM < 0) { calM = 11; calY--; } if (calM > 11) { calM = 0; calY++; } renderCal(); return; }
  if ((n = c('[data-block]'))) { const di = n.getAttribute('data-block'), L = D.blocked.includes(di) ? D.blocked.filter(x => x !== di) : [...D.blocked, di]; save('blocked', L, D.blocked.includes(di) ? 'Día desbloqueado' : 'Día bloqueado'); return; }
  if ((n = c('[data-delev]'))) { const id = n.getAttribute('data-delev'); save('events', D.events.filter(x => x.id !== id), 'Función quitada'); return; }
  if ((n = c('[data-delalb]'))) {
    const id = n.getAttribute('data-delalb');
    if (D.events.some(x => x.albumId === id && +evStart(x) > Date.now()) || D.res.some(r => r.albumId === id && active(r) && +resStart(r) > Date.now())) { toast('Ese disco está en una función o reserva próxima.'); return; }
    save('albums', D.albums.filter(x => x.id !== id), 'Disco quitado'); return;
  }
  if ((n = c('[data-pdel]'))) { save('photos', D.photos.filter(p => p.id !== n.getAttribute('data-pdel')), 'Foto quitada'); return; }
  if ((n = c('[data-pmove]'))) { const L = copyOf('photos'), i = L.findIndex(p => p.id === n.getAttribute('data-pmove')), j = i + +n.getAttribute('data-dir'); if (i > -1 && j >= 0 && j < L.length) { [L[i], L[j]] = [L[j], L[i]]; save('photos', L, 'Orden guardado'); } return; }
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
    if (a === 'genCode') {
      const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', Dg = '23456789', pick = s => s[Math.floor(Math.random() * s.length)]; let v;
      do { const ch = [pick(Dg), pick(Dg), pick(L), pick(L), pick(L), pick(L)]; for (let i = ch.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ch[i], ch[j]] = [ch[j], ch[i]]; } v = ch.join(''); } while (D.codes.some(x => x.code === v));
      $('#ncCode').value = v;
    }
    if (a === 'addCode') {
      const v = $('#ncCode').value.trim().toUpperCase(), pc = Math.round(Number($('#ncPct').value));
      if (!validCode(v)) { toast('El código lleva entre 6 y 20 caracteres, solo letras o números, con al menos 2 números.'); return; }
      if (D.codes.some(x => x.code === v)) { toast('Ese código ya existe.'); return; }
      if (!(pc >= 1 && pc <= 100)) { toast('El porcentaje va de 1 a 100.'); return; }
      save('codes', [...copyOf('codes'), { code: v, pct: pc, on: true }], 'Código ' + v + ' creado');
    }
  }
});
document.addEventListener('change', e => {
  const t = e.target; if (!D || !t.getAttribute) return;
  const k = t.getAttribute('data-k');
  if (t.hasAttribute('data-ev')) { const L = copyOf('events'), ev = L.find(x => x.id === t.getAttribute('data-ev')); if (ev) { ev[k] = k === 'price' ? (Number(t.value) || 0) : t.value; save('events', L); } }
  else if (t.hasAttribute('data-alb')) { const L = copyOf('albums'), al = L.find(x => x.id === t.getAttribute('data-alb')); if (al) { al[k] = k === 'custom' ? t.checked : k === 'dur' ? Math.max(1, Number(t.value) || 1) : k === 'year' ? (Number(t.value) || null) : t.value; save('albums', L); } }
  else if (t.hasAttribute('data-set')) { save('settings', { [t.getAttribute('data-set')]: t.value.trim() }); }
  else if (t.id === 'sMsg') { /* se guarda con el botón */ }
  else if (t.hasAttribute('data-photo')) photoUpload(t);
  else if (t.hasAttribute('data-pcap')) { const L = copyOf('photos'), p = L.find(x => x.id === t.getAttribute('data-pcap')); if (p) { p.cap = t.value.trim(); save('photos', L); } }
  else if (t.hasAttribute('data-cpct')) { const L = copyOf('codes'), c = L.find(x => x.code === t.getAttribute('data-cpct')); if (c) { c.pct = Math.min(100, Math.max(1, Math.round(Number(t.value) || 1))); save('codes', L); } }
  else if (t.hasAttribute('data-con')) { const L = copyOf('codes'), c = L.find(x => x.code === t.getAttribute('data-con')); if (c) { c.on = t.checked; save('codes', L, c.on ? 'Código activado' : 'Código desactivado'); } }
});
document.addEventListener('input', e => { if (e.target.id === 'sMsg') msgPreview(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') $('#ovList').hidden = true; });

/* ================= arranque ================= */
(async () => {
  if (!KEY) { gate(); return; }
  try { await reload(); renderAdmin(); } catch (e) { gate(KEY ? '' : e.message); }
})();
setInterval(() => { if (D && !busy && tab === 'res' && $('#ovList').hidden && !document.activeElement.matches('input,select,textarea')) reload().then(renderAdmin).catch(() => {}); }, 60000);
