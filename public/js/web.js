/* PORLASRAMAS SONIDO: arma la página con el contenido que se carga desde el panel (/admin/web/). */
(async () => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const url = u => { u = String(u ?? '').trim(); return /^(https?:\/\/|data:image\/|\/(?!\/)|#)/i.test(u) || /^[\w-]+\/[\w.\/-]+$/.test(u) ? u : ''; };
  const fondo = u => url(u) ? `style="background-image:url('${esc(url(u).replace(/['"()\\\s]/g, encodeURIComponent))}')"` : '';
  const ytId = u => (String(u ?? '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/|live\/)([\w-]{11})/) || [])[1] || '';
  const quieto = matchMedia('(prefers-reduced-motion:reduce)').matches;

  /* contenido: primero lo guardado en el panel; si no hay nada, el archivo contenido.json */
  async function traer(u, ms) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
    try { const r = await fetch(u, { signal: c.signal }); return r.ok ? await r.json() : null; } catch { return null; } finally { clearTimeout(t); }
  }
  const [vivo, base] = await Promise.all([window.CONTENIDO_DEMO ? window.CONTENIDO_DEMO() : traer('/web-api/contenido', 5000), traer('contenido.json', 8000)]);
  const C = { ...(base || {}), ...((vivo && vivo.contenido) || {}) };
  if (!C.producciones) { $('#producciones').innerHTML = '<div class="todas"><p>No se pudo cargar el contenido. Actualizá la página.</p></div>'; return; }

  /* portadas de video: foto propia, o la miniatura de YouTube en la mejor calidad que exista */
  const mini = p => { const id = ytId(p.video); return url(p.foto) ? [url(p.foto)] : id ? [`https://i.ytimg.com/vi/${id}/maxresdefault.jpg`, `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, ...(window.MINIS_LOCAL ? [`${window.MINIS_LOCAL}${id}.jpg`] : [])] : []; };
  const cargar = lista => new Promise(ok => { const prob = i => { if (i >= lista.length) return ok(''); const m = new Image(); m.onload = () => (m.naturalWidth <= 120 ? prob(i + 1) : ok(lista[i])); m.onerror = () => prob(i + 1); m.src = lista[i]; }; prob(0); });

  /* inicio */
  const ini = C.inicio; $('#heroTxt').textContent = ini.texto || '';
  if (url(ini.logo)) { $('#heroLogo').src = url(ini.logo); $('.brand img').src = url(ini.logo); }
  cargar([url(ini.foto)].filter(Boolean)).then(u => { if (u) { const f = $('#heroFoto'); f.style.backgroundImage = `url("${u}")`; f.classList.add('lista'); } });

  /* producciones */
  const pr = C.producciones, obras = (pr.items || []).filter(p => !p.oculta), dest = obras.filter(p => p.destacada).slice(0, 5);
  const cats = [...new Set(obras.map(p => p.cat).filter(Boolean))];
  const linea = p => [p.tipo, p.anio].filter(Boolean).join(', ');
  let filtro = '', todas = false, orden = obras;
  const CUANTAS = 9;
  const titulo = `<h2>${esc(pr.titulo)}</h2>${pr.intro ? `<p>${esc(pr.intro)}</p>` : ''}`;
  $('#producciones').innerHTML = (dest.length ? `<div class="escena" id="escena"><div class="tit">${titulo}</div><div class="lado"><div id="esTxt"></div><div class="progs">${dest.map((p, i) => `<button type="button" data-i="${i}"><span>${esc(p.titulo)}</span><span>${esc(p.anio)}</span></button>`).join('')}${dest.length > 1 && !quieto ? '<button type="button" class="pausa">Pausar</button>' : ''}</div></div><div class="pantalla">${dest.map(() => '<div class="tela"></div>').join('')}</div></div>` : '') +
    `<div class="todas">${dest.length ? '' : titulo}${cats.length > 1 ? `<div class="filtros" role="group" aria-label="Filtrar producciones"><button type="button" data-c="" aria-pressed="true">Todas<sup>${obras.length}</sup></button>${cats.map(c => `<button type="button" data-c="${esc(c)}" aria-pressed="false">${esc(c)}<sup>${obras.filter(p => p.cat === c).length}</sup></button>`).join('')}</div>` : ''}<div class="grilla" id="grilla"></div><button class="btn mas" id="mas" type="button" hidden></button></div>`;
  function pintar() {
    orden = obras.filter(p => !filtro || p.cat === filtro);
    const ver = todas ? orden : orden.slice(0, CUANTAS), gr = $('#grilla');
    gr.innerHTML = ver.map(p => `<button type="button" class="obra${ytId(p.video) ? '' : ' sinvideo'}" data-id="${esc(p.id)}"><div class="p"></div><b>${esc(p.titulo)}</b><span>${esc(linea(p))}</span><span>${esc(p.roles)}</span></button>`).join('') || '<p>Todavía no hay producciones en esta categoría.</p>';
    $$('.obra', gr).forEach((b, i) => cargar(mini(ver[i])).then(u => { if (u) { const m = new Image(); m.src = u; m.alt = ''; $('.p', b).append(m); } }));
    const m = $('#mas'); m.hidden = ver.length === orden.length; m.textContent = `Ver las ${orden.length} producciones`;
  }
  $('#producciones').addEventListener('click', e => {
    const f = e.target.closest('[data-c]'), o = e.target.closest('[data-id]');
    if (f) { filtro = f.dataset.c; todas = !!filtro; $$('.filtros button').forEach(b => b.setAttribute('aria-pressed', b === f)); pintar(); }
    else if (o) abrir(o.dataset.id, orden);
    else if (e.target.id === 'mas') { const n = $$('.obra').length; todas = true; pintar(); $$('.obra')[n]?.focus({ preventScroll: true }); }
  });
  pintar();

  /* destacadas */
  if (dest.length) {
    const es = $('#escena'), telas = $$('.tela', es), btns = $$('.progs [data-i]', es), pausa = $('.pausa', es); let act = 0, reloj = 0, auto = dest.length > 1 && !quieto, enVista = false;
    dest.forEach((p, i) => cargar(mini(p)).then(u => { if (u) telas[i].style.backgroundImage = `url("${u}")`; }));
    const ir = i => {
      act = (i + dest.length) % dest.length; const p = dest[act];
      telas.forEach((t, j) => t.classList.toggle('on', j === act)); btns.forEach((b, j) => b.setAttribute('aria-current', j === act));
      $('#esTxt').innerHTML = `<h3>${esc(p.titulo)}</h3><p class="meta">${esc(linea(p))}. ${esc(p.roles)}</p>${ytId(p.video) ? '<button class="btn" type="button" id="esVer">Ver video</button>' : ''}`;
      clearTimeout(reloj); es.classList.toggle('auto', auto && enVista); if (auto && enVista) reloj = setTimeout(() => ir(act + 1), 7000);
    };
    const parar = () => { auto = false; clearTimeout(reloj); es.classList.remove('auto'); if (pausa) pausa.textContent = 'Reanudar'; };
    es.addEventListener('click', e => {
      const b = e.target.closest('[data-i]');
      if (b) { parar(); ir(+b.dataset.i); } else if (e.target.id === 'esVer') { parar(); abrir(dest[act].id, dest); }
      else if (e.target === pausa) { if (auto) parar(); else { auto = true; pausa.textContent = 'Pausar'; ir(act + 1); } }
    });
    ir(0);
    new IntersectionObserver(([x]) => { enVista = x.isIntersecting; if (auto) { clearTimeout(reloj); es.classList.toggle('auto', enVista); if (enVista) reloj = setTimeout(() => ir(act + 1), 7000); } }, { threshold: .35 }).observe(es);
  }

  /* visor */
  const visor = $('#visor'); let cola = [], pos = 0;
  function abrir(id, lista) { cola = lista.filter(p => ytId(p.video)); pos = cola.findIndex(p => p.id === id); if (pos < 0) return; mostrar(); if (!visor.open) visor.showModal(); }
  function mostrar() {
    const p = cola[pos], id = ytId(p.video);
    $('#vVideo').innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0" title="${esc(p.titulo)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
    $('#vTit').textContent = p.titulo; $('#vTxt').textContent = [linea(p), p.roles, p.creditos].filter(Boolean).join('\n'); $('#vYt').href = `https://www.youtube.com/watch?v=${id}`;
    $('#vAnt').hidden = $('#vSig').hidden = cola.length < 2;
  }
  const pasar = d => { pos = (pos + d + cola.length) % cola.length; mostrar(); };
  $('#vAnt').onclick = () => pasar(-1); $('#vSig').onclick = () => pasar(1); $('#vX').onclick = () => visor.close();
  visor.addEventListener('close', () => { $('#vVideo').innerHTML = ''; });
  visor.addEventListener('click', e => { if (e.target === visor) visor.close(); });

  /* música inmersiva */
  const mi = C.inmersiva, linkMi = url(mi?.link) || '/inmersiva/';
  $$('[data-mi]').forEach(a => { a.href = linkMi; a.hidden = !mi?.visible; });
  if (mi?.visible) $('#inmersiva').innerHTML = `<a href="${esc(linkMi)}" ${fondo(mi.foto)}><div class="caja"><img src="img/titulo-mi.png" alt="Música Inmersiva" width="1078" height="297" loading="lazy"><p>${esc(mi.texto)}</p><span class="btn">${esc(mi.boton || 'Reservar')}</span></div></a>`;
  else $('#inmersiva').hidden = true;

  /* servicios */
  const se = C.servicios;
  $('#servicios').innerHTML = `<div class="t"><h2>${esc(se.titulo)}</h2>${se.intro ? `<p>${esc(se.intro)}</p>` : ''}<ul>${(se.items || []).map(s => `<li>${esc(s.titulo)}${s.detalle ? `<p>${esc(s.detalle)}</p>` : ''}</li>`).join('')}</ul></div><div class="f" ${fondo(se.foto)}></div>`;

  /* equipamiento */
  const eq = C.equipamiento, gs = eq.grupos || [];
  $('#equipamiento').innerHTML = `<h2>${esc(eq.titulo)}</h2>${eq.intro ? `<p class="intro">${esc(eq.intro)}</p>` : ''}<div class="rack"><div>${gs.map((x, i) => `<h3><button type="button" aria-expanded="${!i}" aria-controls="eq${i}" data-g="${i}">${esc(x.nombre)}</button></h3><div class="lista${i ? '' : ' on'}" id="eq${i}"><ul>${(x.items || []).map(e => `<li>${url(e.link) ? `<a href="${esc(url(e.link))}" target="_blank" rel="noopener">${esc(e.nombre)}</a>` : esc(e.nombre)}</li>`).join('')}</ul></div>`).join('')}</div><div class="fotos">${gs.map((x, i) => url(x.foto) ? `<img src="${esc(url(x.foto))}" alt="${esc(x.nombre)}" data-f="${i}" class="${i ? '' : 'on'}" loading="lazy">` : '').join('')}</div></div>`;
  $('#equipamiento').addEventListener('click', e => {
    const b = e.target.closest('[data-g]'); if (!b) return;
    $$('[data-g]').forEach(x => { const on = x === b; x.setAttribute('aria-expanded', on); $('#eq' + x.dataset.g).classList.toggle('on', on); });
    $$('.fotos img').forEach(m => m.classList.toggle('on', m.dataset.f === b.dataset.g));
  });

  /* sobre mí */
  const so = C.sobre;
  $('#sobre-mi').innerHTML = `<div class="f" role="img" aria-label="${esc(so.nombre)}" ${fondo(so.foto)}></div><div class="t"><h2>${esc(so.titulo)}</h2><h3>${esc(so.nombre)}</h3><p class="oficio">${esc(so.oficio)}</p><p class="bio">${esc(so.texto)}</p>${url(so.cv) ? `<a class="btn" href="${esc(url(so.cv))}" target="_blank" rel="noopener">Ver mi CV</a>${so.cvFecha ? `<small>Actualizado: ${esc(so.cvFecha)}</small>` : ''}` : ''}</div>`;

  /* contacto */
  const co = C.contacto, wa = String(co.whatsapp || '').replace(/\D/g, ''), waUrl = `https://wa.me/${wa}?text=${encodeURIComponent('Hola Fernando! Te escribo desde porlasramasonido.com')}`;
  const waTxt = wa.replace(/^549(\d{4})(\d{6})$/, '+54 9 $1 $2');
  const cs = $('#contacto'); if (url(co.foto)) cs.style.backgroundImage = `linear-gradient(90deg,rgba(0,0,0,.88),rgba(0,0,0,.45)),url("${url(co.foto)}")`;
  cs.innerHTML = `<h2>${esc(co.titulo)}</h2>${co.texto ? `<p class="intro">${esc(co.texto)}</p>` : ''}${co.email ? `<a class="correo" href="mailto:${esc(co.email)}">${esc(co.email)}</a>` : ''}${wa ? `<a class="correo" href="${esc(waUrl)}" target="_blank" rel="noopener">${esc(waTxt)}</a>` : ''}<div class="acc">${[['Instagram', co.instagram], ['Facebook', co.facebook], ['YouTube', co.youtube]].filter(r => url(r[1])).map(r => `<a class="btn hueco" href="${esc(url(r[1]))}" target="_blank" rel="noopener">${r[0]}</a>`).join('')}</div>`;
  if (wa) { const b = $('#wa'); b.href = waUrl; b.target = '_blank'; b.rel = 'noopener'; b.hidden = false; }
  $('#anio').textContent = new Date().getFullYear();

  /* si entraron con un enlace a una sección, ir ahora que ya tiene contenido */
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
})();

/* encabezado, menú y movimiento de la foto */
(() => {
  const h = document.getElementById('top'), nav = document.getElementById('nav'), mb = document.getElementById('menuBtn'), foto = document.getElementById('heroFoto'), wa = document.getElementById('wa');
  const quieto = matchMedia('(prefers-reduced-motion:reduce)').matches; let cita = false;
  const alMover = () => { cita = false; const y = scrollY; h.classList.toggle('fijo', y > innerHeight * .6); wa.classList.toggle('on', y > innerHeight * .8 && y + innerHeight * 1.4 < document.documentElement.scrollHeight); if (!quieto && y < innerHeight) foto.style.transform = `translateY(${y * .22}px)`; };
  addEventListener('scroll', () => { if (!cita) { cita = true; requestAnimationFrame(alMover); } }, { passive: true }); alMover();
  const menu = on => { nav.classList.toggle('abierto', on); mb.setAttribute('aria-expanded', on); mb.textContent = on ? 'Cerrar' : 'Menú'; document.body.style.overflow = on ? 'hidden' : ''; };
  mb.addEventListener('click', () => menu(!nav.classList.contains('abierto')));
  nav.addEventListener('click', e => { if (e.target.closest('a')) menu(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape') menu(false); });
  addEventListener('resize', () => { if (innerWidth > 880) menu(false); });
  const links = [...nav.querySelectorAll('a[href^="#"]')];
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(a => a.classList.toggle('aca', a.hash === '#' + e.target.id)); }), { rootMargin: '-45% 0px -50%' });
  document.querySelectorAll('main>section').forEach(s => io.observe(s));
})();
