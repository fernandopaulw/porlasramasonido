import { resStart, limitOf, balance, albumOf, money, placeLine, cap, hm, dmy, F_WK, F_DAY, F_MON } from '/js/core.js';

// Dibuja el ticket de Música Inmersiva en un canvas de 1080 × 1920 (formato vertical de celular).
// data: { kind:'fixed'|'custom', code, title, artist, year, dur, weekday, day, month, time, seats:[], people,
//         name, total, paid, balance, balanceUntil, disc:{code,pct}|null, address }
// img:  { bg (fondo-alto.jpg), bits (fondo-binario.jpg), title (titulo.png), logo (logo-porlasramas.png) }
export const TICKET_W = 1080, TICKET_H = 1920;

const C = { bg: '#02060d', panel: '#060d19', line: '#1d2d48', ink: '#f3f6fc', mute: '#97a6bf', dim: '#5f6f8a', teal: '#55d6c0', tealDk: '#2f9c8c', blue: '#3f3bd9', blueHi: '#7a76ff', warn: '#f0b35a' };
const F = { d: "'TkArchivo','Archivo','Arial Black',sans-serif", b: "'TkManrope','Manrope','Segoe UI',sans-serif", m: "'TkMono','JetBrains Mono',ui-monospace,monospace" };

// Tipografías del ticket, incluidas en el sitio para que siempre salga igual
let fontsReady = null;
export function loadTicketFonts(base = '/admin/fonts/') {
  if (!fontsReady) {
    const list = [['TkArchivo', 'archivo.woff2', { weight: '100 900', stretch: '62% 125%' }],
      ...[500, 600, 700].map(w => ['TkManrope', `manrope-${w}.woff2`, { weight: String(w) }]),
      ...[500, 600, 700, 800].map(w => ['TkMono', `jetbrains-${w}.woff2`, { weight: String(w) }])];
    fontsReady = Promise.all(list.map(([fam, file, desc]) => new FontFace(fam, `url(${base}${file})`, desc).load().then(f => document.fonts.add(f)).catch(() => {})));
  }
  return fontsReady;
}

function font(ctx, size, weight, fam, stretch = 'normal') { ctx.font = `${weight} ${size}px ${fam}`; try { ctx.fontStretch = stretch; } catch {} }
function track(ctx, px) { try { ctx.letterSpacing = px + 'px'; } catch {} }
function cover(ctx, im, x, y, w, h, fx = .5, fy = .5) {
  const k = Math.max(w / im.width, h / im.height), sw = w / k, sh = h / k;
  ctx.drawImage(im, (im.width - sw) * fx, (im.height - sh) * fy, sw, sh, x, y, w, h);
}
function wrap(ctx, text, maxW, maxLines) {
  const words = String(text).split(/\s+/), lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; } }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { const keep = lines.slice(0, maxLines); let last = keep[maxLines - 1] + ' ' + lines.slice(maxLines).join(' '); while (ctx.measureText(last + '…').width > maxW && last.length) last = last.slice(0, -1); keep[maxLines - 1] = last.trim() + '…'; return keep; }
  return lines;
}
function fitSize(ctx, text, maxW, start, min, weight, fam, stretch) {
  let s = start; for (; s > min; s -= 2) { font(ctx, s, weight, fam, stretch); if (ctx.measureText(text).width <= maxW) break; } return s;
}
function label(ctx, txt, x, y, color = C.mute) { font(ctx, 24, 600, F.m); track(ctx, 5); ctx.fillStyle = color; ctx.fillText(txt.toUpperCase(), x, y); track(ctx, 0); }
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }

function seatMap(ctx, x, y, size, seats) {
  // 3 × 3 butacas vistas desde arriba, el frente (parlantes) arriba
  const gap = size * .14, cw = (size - gap * 2) / 3;
  ctx.fillStyle = C.dim; for (let i = 0; i < 3; i++) { rr(ctx, x + i * (cw + gap) + cw * .3, y, cw * .4, 10, 3); ctx.fill(); }
  font(ctx, 17, 500, F.m); track(ctx, 3); ctx.fillStyle = C.dim; ctx.textAlign = 'center'; ctx.fillText('FRENTE', x + size / 2, y - 12); track(ctx, 0);
  const R = ['A', 'B', 'C'];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const id = R[r] + (c + 1), on = seats.includes(id), sx = x + c * (cw + gap), sy = y + 28 + r * (cw + gap);
    rr(ctx, sx, sy, cw, cw, cw * .28); ctx.fillStyle = on ? C.blue : '#0a1424'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = on ? C.blueHi : '#22324d'; ctx.stroke();
    font(ctx, cw * .36, 700, F.m); ctx.fillStyle = on ? '#fff' : '#34445f'; ctx.fillText(id, sx + cw / 2, sy + cw * .62);
  }
  ctx.textAlign = 'left';
}

export function drawTicket(canvas, d, img) {
  canvas.width = TICKET_W; canvas.height = TICKET_H;
  const ctx = canvas.getContext('2d'), W = TICKET_W, P = 84;
  ctx.textBaseline = 'alphabetic';

  // ---------- fondo
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, TICKET_H);
  if (img.bits) { ctx.globalAlpha = .55; cover(ctx, img.bits, 0, 760, W, 1160, .5, 1); ctx.globalAlpha = 1; }
  if (img.bg) cover(ctx, img.bg, 0, 0, W, 760, .5, .4);
  let g = ctx.createLinearGradient(0, 0, 0, 760);
  g.addColorStop(0, 'rgba(2,6,13,.85)'); g.addColorStop(.35, 'rgba(2,6,13,.2)'); g.addColorStop(.7, 'rgba(2,6,13,.35)'); g.addColorStop(1, 'rgba(2,6,13,1)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, 761);
  g = ctx.createLinearGradient(0, 760, 0, TICKET_H); g.addColorStop(0, 'rgba(2,6,13,1)'); g.addColorStop(.35, 'rgba(2,6,13,.78)'); g.addColorStop(1, 'rgba(2,6,13,.9)');
  ctx.fillStyle = g; ctx.fillRect(0, 760, W, TICKET_H - 760);

  // ---------- encabezado: título
  if (img.title) { const tw = W - P * 2 + 20, th = tw * img.title.height / img.title.width; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 30; ctx.drawImage(img.title, (W - tw) / 2, 92, tw, th); ctx.shadowBlur = 0; }
  font(ctx, 26, 500, F.m); track(ctx, 8); ctx.fillStyle = '#dfe6f2'; ctx.textAlign = 'center';
  ctx.fillText('EXPERIENCIA SENSORIAL · 5.1', W / 2, 400); ctx.textAlign = 'left'; track(ctx, 0);

  // ---------- tipo de entrada
  let y = 610;
  const kind = d.kind === 'fixed' ? 'Entrada · Función' : 'Entrada · Sesión privada';
  font(ctx, 26, 700, F.m); track(ctx, 6); const kw = ctx.measureText(kind.toUpperCase()).width + 40; track(ctx, 0);
  rr(ctx, P, y - 40, kw, 56, 28); ctx.fillStyle = 'rgba(85,214,192,.12)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = C.tealDk; ctx.stroke();
  font(ctx, 26, 700, F.m); track(ctx, 6); ctx.fillStyle = C.teal; ctx.fillText(kind.toUpperCase(), P + 20, y - 3); track(ctx, 0);

  // ---------- disco
  y += 96;
  font(ctx, 68, 900, F.d, 'expanded');
  const tl = wrap(ctx, d.title.toUpperCase(), W - P * 2, 2);
  let ts = 68; if (tl.length === 1) ts = fitSize(ctx, tl[0], W - P * 2, 84, 56, 900, F.d, 'expanded'); else font(ctx, ts, 900, F.d, 'expanded');
  ctx.fillStyle = C.ink; tl.forEach((l, i) => { if (tl.length > 1) font(ctx, 68, 900, F.d, 'expanded'); ctx.fillText(l, P, y + i * 72); });
  y += (tl.length - 1) * 72 + 54;
  font(ctx, 36, 600, F.b); ctx.fillStyle = C.mute;
  ctx.fillText([d.artist, d.year, d.dur ? d.dur + ' min' : ''].filter(Boolean).join('  ·  '), P, y);

  // ---------- fecha y hora
  y += 44; ctx.fillStyle = C.line; ctx.fillRect(P, y, W - P * 2, 2);
  y += 60; label(ctx, 'Fecha · ' + d.weekday, P, y); ctx.textAlign = 'right'; label(ctx, 'Hora', W - P, y); ctx.textAlign = 'left';
  y += 88;
  font(ctx, 92, 900, F.d, 'expanded'); ctx.fillStyle = C.ink;
  ctx.fillText(`${d.day} ${d.month.toUpperCase()}`, P, y);
  ctx.textAlign = 'right'; ctx.fillText(d.time, W - P, y); ctx.textAlign = 'left';

  // ---------- butacas / personas + plano
  y += 46; ctx.fillStyle = C.line; ctx.fillRect(P, y, W - P * 2, 2);
  const mapSize = 220, mapX = W - P - mapSize, blockTop = y + 52;
  y = blockTop + 8;
  if (d.kind === 'fixed') {
    label(ctx, d.seats.length === 1 ? 'Butaca' : 'Butacas', P, y);
    let cx = P; const cy = y + 26;
    d.seats.forEach(s => { font(ctx, 52, 800, F.m); const w = ctx.measureText(s).width + 44; if (cx + w > mapX - 30) return; rr(ctx, cx, cy, w, 84, 14); ctx.fillStyle = C.blue; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = C.blueHi; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fillText(s, cx + 22, cy + 60); cx += w + 14; });
    y = cy + 84 + 62;
  } else {
    label(ctx, 'Sala completa', P, y);
    font(ctx, 64, 900, F.d, 'expanded'); ctx.fillStyle = C.ink; ctx.fillText(`${d.people} ${d.people === 1 ? 'PERSONA' : 'PERSONAS'}`, P, y + 86);
    y += 86 + 62;
  }
  seatMap(ctx, mapX, blockTop + 8, mapSize, d.kind === 'fixed' ? d.seats : ['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'C1', 'C2', 'C3']);

  label(ctx, 'A nombre de', P, y);
  font(ctx, 44, 700, F.b); ctx.fillStyle = C.ink; ctx.fillText(wrap(ctx, d.name, mapX - P - 30, 1)[0], P, y + 58);

  // ---------- pago
  y = Math.max(y + 58 + 44, blockTop + 8 + 28 + mapSize + 44);
  const paidAll = d.balance <= 0;
  rr(ctx, P, y, W - P * 2, 88, 16);
  ctx.fillStyle = paidAll ? 'rgba(85,214,192,.10)' : 'rgba(240,179,90,.10)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = paidAll ? C.tealDk : '#6b5328'; ctx.stroke();
  font(ctx, 26, 700, F.m); track(ctx, 4); ctx.fillStyle = paidAll ? C.teal : C.warn; ctx.fillText(d.free ? '✓ INVITACIÓN' : paidAll ? '✓ PAGADO' : 'SEÑA PAGADA', P + 28, y + 54); track(ctx, 0);
  font(ctx, 32, 600, F.b); ctx.fillStyle = C.ink; ctx.textAlign = 'right';
  ctx.fillText(d.free ? 'Sin cargo' : paidAll ? d.totalTxt + (d.disc ? `  ·  código ${d.disc.code} −${d.disc.pct}%` : '') : `Saldo ${d.balanceTxt} hasta ${d.balanceUntil}`, W - P - 28, y + 55);
  ctx.textAlign = 'left';

  // ---------- troquel
  const cut = Math.max(1520, y + 88 + 64);
  ctx.fillStyle = '#000'; [[0, cut], [W, cut]].forEach(([cx, cy]) => { ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.fill(); });
  ctx.setLineDash([16, 14]); ctx.lineWidth = 3; ctx.strokeStyle = '#2a3c5a'; ctx.beginPath(); ctx.moveTo(56, cut); ctx.lineTo(W - 56, cut); ctx.stroke(); ctx.setLineDash([]);

  // ---------- talón: código + logo
  const stubH = TICKET_H - cut, lw = 250, colW = W - P * 2 - lw - 40;
  y = cut + Math.max(64, (stubH - 236) / 2 + 22);
  label(ctx, 'Código de reserva', P, y);
  font(ctx, 84, 800, F.m); track(ctx, 4); ctx.fillStyle = C.teal; ctx.fillText(d.code, P, y + 94); track(ctx, 0);
  font(ctx, 30, 700, F.b); ctx.fillStyle = C.ink; ctx.fillText('Presentá este ticket al ingresar.', P, y + 150);
  font(ctx, 27, 500, F.b); ctx.fillStyle = C.mute;
  wrap(ctx, d.address, colW, 2).forEach((l, i) => ctx.fillText(l, P, y + 194 + i * 38));
  if (img.logo) { const lh = lw * img.logo.height / img.logo.width; ctx.drawImage(img.logo, W - P - lw + 18, cut + (stubH - lh) / 2, lw, lh); }
  return canvas;
}

/* ================= lista de la sesión en PNG (1080 de ancho, alto según la cantidad de reservas) =================
   d: { kind, title, artist, date, time, reservas, people, arrived, printed, rows:[{ name, phone, seats:[], people, code, due, arrived }] } */
export function drawList(canvas, d, img) {
  const W = 1080, P = 60, HEAD = 640, ROW = 158, FOOT = 190;
  canvas.width = W; canvas.height = Math.max(1920, HEAD + d.rows.length * ROW + FOOT);
  const H = canvas.height, ctx = canvas.getContext('2d');
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
  if (img.bits) { ctx.globalAlpha = .28; cover(ctx, img.bits, 0, 0, W, H, .5, 1); ctx.globalAlpha = 1; }
  ctx.fillStyle = 'rgba(2,6,13,.55)'; ctx.fillRect(0, 0, W, H);

  if (img.title) { const tw = 520, th = tw * img.title.height / img.title.width; ctx.drawImage(img.title, P - 4, 56, tw, th); }
  if (img.logo) { const lw = 210, lh = lw * img.logo.height / img.logo.width; ctx.drawImage(img.logo, W - P - lw + 14, 44, lw, lh); }

  let y = 282;
  label(ctx, d.kind === 'fixed' ? 'Lista de ingreso · Función' : 'Lista de ingreso · Sesión privada', P, y, C.teal);
  y += 74; const ts = fitSize(ctx, d.title.toUpperCase(), W - P * 2, 60, 34, 900, F.d, 'expanded');
  font(ctx, ts, 900, F.d, 'expanded'); ctx.fillStyle = C.ink; ctx.fillText(wrap(ctx, d.title.toUpperCase(), W - P * 2, 1)[0], P, y);
  y += 46; font(ctx, 32, 600, F.b); ctx.fillStyle = C.mute; ctx.fillText(d.artist, P, y);
  y += 74; const dt = `${d.date} · ${d.time} HS`.toUpperCase(), ds = fitSize(ctx, dt, W - P * 2, 46, 28, 900, F.d, 'expanded');
  font(ctx, ds, 900, F.d, 'expanded'); ctx.fillStyle = C.ink; ctx.fillText(dt, P, y);
  y += 58; font(ctx, 30, 700, F.b); ctx.fillStyle = C.teal;
  ctx.fillText(`${d.reservas} ${d.reservas === 1 ? 'reserva' : 'reservas'}  ·  ${d.people} ${d.people === 1 ? 'persona' : 'personas'}  ·  ${d.arrived} de ${d.reservas} ${d.arrived === 1 ? 'llegó' : 'llegaron'}`, P, y);

  d.rows.forEach((r, i) => {
    const t = HEAD + i * ROW, mid = t + ROW / 2;
    ctx.fillStyle = C.line; ctx.fillRect(P, t, W - P * 2, 2);
    // casilla
    rr(ctx, P, mid - 32, 64, 64, 12); ctx.fillStyle = r.arrived ? C.tealDk : C.panel; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = r.arrived ? C.teal : '#4a5d80'; ctx.stroke();
    if (r.arrived) { ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.moveTo(P + 16, mid + 2); ctx.lineTo(P + 28, mid + 15); ctx.lineTo(P + 49, mid - 13); ctx.stroke(); }
    // butacas, a la derecha (de a 3 por renglón)
    const SW = 78, SH = 52, SG = 8, X0 = W - P - (SW * 3 + SG * 2);
    if (r.seats.length) {
      const lines = Math.ceil(r.seats.length / 3), k = lines > 2 ? .84 : 1, sh = SH * k, top = mid - (lines * sh + (lines - 1) * SG * k) / 2;
      r.seats.forEach((s, j) => {
        const n = Math.floor(j / 3), inRow = Math.min(3, r.seats.length - n * 3), sx = W - P - inRow * SW - (inRow - 1) * SG + (j % 3) * (SW + SG), sy = top + n * (sh + SG * k);
        rr(ctx, sx, sy, SW, sh, 10); ctx.fillStyle = C.blue; ctx.fill();
        font(ctx, 32 * k, 800, F.m); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(s, sx + SW / 2, sy + sh / 2 + 11 * k);
      });
    } else { font(ctx, 28, 700, F.b); ctx.fillStyle = C.ink; ctx.textAlign = 'right'; ctx.fillText('Sala completa', W - P, mid - 4); ctx.fillStyle = C.mute; ctx.fillText(`${r.people} pers.`, W - P, mid + 34); }
    ctx.textAlign = 'left';
    // nombre, teléfono, código
    const x = P + 92, mw = X0 - x - 20;
    font(ctx, 38, 700, F.b); ctx.fillStyle = C.ink; ctx.fillText(wrap(ctx, r.name, mw, 1)[0], x, mid - 24);
    font(ctx, 31, 600, F.m); ctx.fillStyle = C.teal; ctx.fillText(wrap(ctx, r.phone, mw, 1)[0], x, mid + 18);
    font(ctx, 25, 600, F.b); ctx.fillStyle = r.due ? C.warn : C.mute; ctx.fillText(r.due ? `${r.code}  ·  Debe ${r.due}` : r.code, x, mid + 56);
  });
  const end = HEAD + d.rows.length * ROW; ctx.fillStyle = C.line; ctx.fillRect(P, end, W - P * 2, 2);
  font(ctx, 24, 500, F.b); ctx.fillStyle = C.dim; ctx.fillText(`Lista generada el ${d.printed}`, P, H - 64);
  return canvas;
}

/* ================= ticket de una reserva (lo usan el panel y la web) =================
   D: { albums, settings } */
let TIMG = null;
const loadImg = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
export async function ticketAssets() {
  if (!TIMG) {
    await loadTicketFonts();
    const [bg, bits, title, logo] = await Promise.all(['/inmersiva/img/fondo-alto.jpg', '/inmersiva/img/fondo-binario.jpg', '/inmersiva/img/titulo.png', '/img/logo.png'].map(loadImg));
    TIMG = { bg, bits, title, logo };
  }
  return TIMG;
}
export function ticketData(r, D) {
  const a = albumOf(D, r.albumId), s = resStart(r), lim = limitOf(r), b = balance(r);
  return {
    kind: r.kind, code: r.code, title: a.title, artist: a.artist, year: a.year, dur: a.dur,
    weekday: cap(F_WK.format(s)), day: F_DAY.format(s), month: F_MON.format(s).replace('.', ''), time: r.time,
    seats: r.seats, people: r.people, name: r.name, totalTxt: money(r.total), free: r.total <= 0, disc: r.disc,
    balance: b, balanceTxt: money(b), balanceUntil: `${F_WK.format(lim).slice(0, 3)} ${dmy(lim).slice(0, 5)} ${hm(lim)}`,
    address: placeLine(D.settings)
  };
}
export async function ticketBlob(r, D) {
  const c = document.createElement('canvas');
  drawTicket(c, ticketData(r, D), await ticketAssets());
  return await new Promise(ok => c.toBlob(ok, 'image/png'));
}
export const ticketName = r => `Ticket ${r.code} - Musica Inmersiva.png`;
