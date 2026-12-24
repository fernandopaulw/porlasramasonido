/* Panel de la web de PORLASRAMAS SONIDO. Los cambios quedan en borrador en este navegador hasta tocar "Publicar cambios". */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DEMO = window.PANEL_DEMO, BASE = DEMO ? '' : '/';
  const src = u => { u = String(u ?? '').trim(); return !u ? '' : /^(https?:|data:image|\/)/i.test(u) ? u : BASE + u; };
  const css = u => src(u) ? `style="background-image:url('${esc(src(u).replace(/['"()\\\s]/g, encodeURIComponent))}')"` : '';
  const ytId = u => (String(u ?? '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/|live\/)([\w-]{11})/) || [])[1] || '';
  const uid = p => p + Math.random().toString(36).slice(2, 9);
  const copia = o => JSON.parse(JSON.stringify(o));
  const mem = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} }, del(k) { try { localStorage.removeItem(k); } catch {} } };
  const LLAVE = 'mi_admin_key', BORR = 'web_borrador'; // LLAVE es la misma sesión que el panel de reservas
  let KEY = ''; try { KEY = sessionStorage.getItem(LLAVE) || ''; } catch {}

  let S = null, publicado = '', rev = null, hayAnterior = false, tab = 'producciones', abierta = '', busca = '', ocupado = false;

  async function api(ruta, op = {}) {
    if (DEMO) return DEMO(ruta, op);
    let r; try { r = await fetch('/web-api/admin/' + ruta, { ...op, headers: { 'x-admin-key': KEY, ...(op.headers || {}) } }); } catch { throw new Error('No hay conexión. Probá de nuevo.'); }
    let d = {}; try { d = await r.json(); } catch {}
    if (r.status === 401) { KEY = ''; try { sessionStorage.removeItem(LLAVE); } catch {} const e = new Error(d.error || 'Contraseña incorrecta.'); e.salir = true; throw e; }
    if (!r.ok) throw new Error(d.error || (r.status === 413 ? 'El archivo es demasiado pesado.' : 'No se pudo completar. Probá de nuevo.'));
    return d;
  }
  const falla = e => { if (e.salir) entrada('La sesión venció. Entrá de nuevo: tus cambios siguen guardados en este navegador.'); else aviso(e.message); };

  function aviso(t, boton, fn) {
    const a = $('#aviso'); a.innerHTML = `<span>${esc(t)}</span>${boton ? `<button type="button">${esc(boton)}</button>` : ''}`; a.hidden = false;
    if (boton) $('button', a).onclick = () => { a.hidden = true; fn(); };
    clearTimeout(aviso.t); aviso.t = setTimeout(() => { a.hidden = true; }, boton ? 9000 : 4500);
  }

  /* ---------- entrada ---------- */
  function entrada(msg = '') {
    $('#barra').hidden = true;
    $('#app').innerHTML = `<form class="gate" id="gate"><img src="${BASE}img/logo.png" alt="PORLASRAMAS SONIDO"><h1>Panel de la web</h1><div class="c"><label for="pw">Contraseña</label><input type="password" id="pw" autocomplete="current-password"></div><p class="err" role="alert">${esc(msg)}</p><button class="b">Entrar</button></form>`;
    $('#pw').focus();
    $('#gate').onsubmit = async e => { e.preventDefault(); KEY = $('#pw').value; try { await abrir(); try { sessionStorage.setItem(LLAVE, KEY); } catch {} } catch (er) { entrada(er.message); } };
  }
  async function abrir() {
    const [d, base] = await Promise.all([api('contenido'), fetch(BASE + 'contenido.json').then(r => r.json())]);
    recibir({ ...d, contenido: { ...base, ...(d.contenido || {}) } });
    const b = mem.get(BORR);
    if (b) { try { const x = JSON.parse(b); if (x.rev === rev && x.S) { S = x.S; if (sucio()) aviso('Recuperé los cambios que no habías publicado.'); } else mem.del(BORR); } catch { mem.del(BORR); } }
    pintar();
  }
  function recibir(d) { S = copia(d.contenido); publicado = JSON.stringify(d.contenido); rev = d.rev || null; hayAnterior = !!d.hayAnterior; }
  const sucio = () => !!S && JSON.stringify(S) !== publicado;
  function toco() { const s = sucio(); $('#barra').hidden = !s; if (s) mem.set(BORR, JSON.stringify({ rev, S })); else mem.del(BORR); }

  /* ---------- campos ---------- */
  const leer = k => k.split('.').reduce((o, x) => o?.[x], S);
  const poner = (k, v) => { const p = k.split('.'), u = p.pop(); p.reduce((o, x) => o[x], S)[u] = v; };
  const campo = (k, et, o = {}) => `<div class="c${o.largo ? ' t' : ''}"><label for="${k}">${et}</label>${o.area ? `<textarea id="${k}" data-k="${k}">${esc(leer(k))}</textarea>` : `<input type="${o.tipo || 'text'}" id="${k}" data-k="${k}" value="${esc(leer(k))}"${o.lista ? ` list="${o.lista}"` : ''}${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}>`}${o.nota ? `<small>${o.nota}</small>` : ''}</div>`;
  const casilla = (k, et) => `<label class="ck"><input type="checkbox" id="${k}" data-k="${k}"${leer(k) ? ' checked' : ''}>${et}</label>`;
  const foto = (k, et, o = {}) => `<div class="c t"><span class="et">${et}</span><div class="foto"><div class="m${o.logo ? ' logo' : ''}" ${css(leer(k) || o.auto)}>${leer(k) || o.auto ? '' : 'Sin foto'}</div><div class="ac"><label class="b suave sube">${leer(k) ? 'Cambiar foto' : 'Subir foto'}<input type="file" accept="image/*" data-subir="${k}"${o.logo ? ' data-logo' : ''}></label>${leer(k) && !o.fija ? `<button type="button" class="b borrar" data-a="quitar" data-k="${k}">${o.auto ? 'Usar la miniatura de YouTube' : 'Quitar foto'}</button>` : ''}${o.nota ? `<small>${o.nota}</small>` : ''}</div></div></div>`;
  const flechas = (k, i, n) => `<button type="button" class="b suave i" data-a="mover" data-k="${k}" data-i="${i}" data-d="-1" aria-label="Subir"${i ? '' : ' disabled'}>↑</button><button type="button" class="b suave i" data-a="mover" data-k="${k}" data-i="${i}" data-d="1" aria-label="Bajar"${i < n - 1 ? '' : ' disabled'}>↓</button>`;
  const quitar = (k, i, t = 'Eliminar') => `<button type="button" class="b borrar" data-a="eliminar" data-k="${k}" data-i="${i}">${t}</button>`;

  /* ---------- secciones ---------- */
  const mini = p => p.foto || (ytId(p.video) ? (window.MINIS_LOCAL ? `${window.MINIS_LOCAL}${ytId(p.video)}.jpg` : `https://i.ytimg.com/vi/${ytId(p.video)}/mqdefault.jpg`) : '');
  const TABS = {
    inicio: ['Inicio', () => `<h2>Inicio</h2><p class="ayuda">La portada: tu logo, la frase y la foto de fondo.</p><div class="campos">${campo('inicio.texto', 'Frase de presentación', { area: 1, largo: 1 })}${foto('inicio.foto', 'Foto de fondo', { nota: 'Mejor horizontal, de 1600 píxeles de ancho o más.' })}${foto('inicio.logo', 'Logo', { logo: 1, fija: 1, nota: 'PNG con fondo transparente. Va sobre fondo oscuro.' })}</div>`],
    producciones: ['Producciones', () => {
      const it = S.producciones.items, q = busca.toLowerCase(), cats = [...new Set(it.map(p => p.cat).filter(Boolean))];
      const filas = it.map((p, i) => [p, i]).filter(([p]) => !q || [p.titulo, p.tipo, p.cat, p.anio, p.creditos].join(' ').toLowerCase().includes(q) || p.id === abierta);
      return `<div class="top"><div><h2>Producciones</h2><p class="ayuda">El orden de esta lista es el orden de la web. Las destacadas (hasta 5) pasan en grande arriba de todo.</p></div><button type="button" class="b" data-a="nueva">Agregar producción</button></div>
      <div class="campos">${campo('producciones.titulo', 'Título de la sección')}${campo('producciones.intro', 'Texto de la sección')}</div>
      <div class="herr"><input type="text" id="busca" placeholder="Buscar por nombre, año o tipo" aria-label="Buscar producción" value="${esc(busca)}"></div>
      <datalist id="cats">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist>
      <div>${filas.map(([p, i]) => { const k = `producciones.items.${i}`, ab = p.id === abierta; return `<div class="fila${ab ? ' ab' : ''}" data-fila="${esc(p.id)}"><div class="r"><div class="mi" ${css(mini(p))}></div><div><b>${esc(p.titulo || 'Sin título')}</b><span>${esc([p.tipo, p.anio].filter(Boolean).join(', '))}</span> ${p.destacada ? '<span class="est">Destacada</span>' : ''} ${p.oculta ? '<span class="est">Oculta</span>' : ''}</div><div class="ac">${q ? '' : flechas('producciones.items', i, it.length)}<button type="button" class="b suave" data-a="editar" data-id="${esc(p.id)}" aria-expanded="${ab}">${ab ? 'Cerrar' : 'Editar'}</button></div></div>
      ${ab ? `<div class="det"><div class="campos">${campo(k + '.titulo', 'Título', { largo: 1 })}${campo(k + '.video', 'Link del video de YouTube', { largo: 1, ph: 'https://www.youtube.com/watch?v=...', nota: 'Pegá el link tal como lo copiás de YouTube. Sin video, se muestra solo la ficha.' })}${campo(k + '.tipo', 'Tipo', { ph: 'Videoclip, Disco, Cortometraje...' })}${campo(k + '.anio', 'Año')}${campo(k + '.cat', 'Categoría', { lista: 'cats', nota: 'Arma los filtros de la web. Elegí una o escribí una nueva.' })}${campo(k + '.creditos', 'Dirección o producción', { ph: 'Dir. ...' })}${campo(k + '.roles', 'Qué hiciste', { area: 1, largo: 1 })}${foto(k + '.foto', 'Imagen de portada', { auto: p.foto ? '' : mini(p), nota: 'Si no subís nada, usa la miniatura del video.' })}<div>${casilla(k + '.destacada', 'Destacada')}${casilla(k + '.oculta', 'Ocultar de la web')}</div></div><div class="pie">${quitar('producciones.items', i, 'Eliminar producción')}<button type="button" class="b suave" data-a="editar" data-id="${esc(p.id)}">Listo</button></div></div>` : ''}</div>`; }).join('') || '<p class="ayuda">No hay producciones con esa búsqueda.</p>'}</div>`; }],
    servicios: ['Servicios', () => { const it = S.servicios.items; return `<h2>Servicios</h2><div class="campos">${campo('servicios.titulo', 'Título de la sección')}${campo('servicios.intro', 'Texto de la sección')}${foto('servicios.foto', 'Foto')}</div><div class="top" style="margin-top:2.2rem"><h3>Lista de servicios</h3><button type="button" class="b" data-a="agregar" data-k="servicios.items">Agregar servicio</button></div>${it.map((s, i) => `<div class="it s"><div><input type="text" id="se${i}" data-k="servicios.items.${i}.titulo" value="${esc(s.titulo)}" aria-label="Servicio" placeholder="Nombre del servicio"><textarea id="sd${i}" data-k="servicios.items.${i}.detalle" aria-label="Detalle" placeholder="Detalle (opcional)">${esc(s.detalle)}</textarea></div><div class="ac">${flechas('servicios.items', i, it.length)}${quitar('servicios.items', i)}</div></div>`).join('')}`; }],
    equipamiento: ['Equipamiento', () => { const gs = S.equipamiento.grupos; return `<div class="top"><div><h2>Equipamiento</h2><p class="ayuda">Cada grupo tiene su foto y su lista de equipos.</p></div><button type="button" class="b" data-a="agregar" data-k="equipamiento.grupos">Agregar grupo</button></div><div class="campos">${campo('equipamiento.titulo', 'Título de la sección')}${campo('equipamiento.intro', 'Texto de la sección (opcional)')}</div>${gs.map((g, i) => { const k = `equipamiento.grupos.${i}`; return `<section class="grupo"><div class="top"><h3>${esc(g.nombre || 'Grupo nuevo')}</h3><div class="ac" style="display:flex;gap:.3rem">${flechas('equipamiento.grupos', i, gs.length)}${quitar('equipamiento.grupos', i, 'Eliminar grupo')}</div></div><div class="campos">${campo(k + '.nombre', 'Nombre del grupo')}${foto(k + '.foto', 'Foto del grupo')}</div><h3 style="margin-top:1.4rem">Equipos</h3>${g.items.map((e, j) => `<div class="it"><input type="text" id="en${i}-${j}" data-k="${k}.items.${j}.nombre" value="${esc(e.nombre)}" aria-label="Equipo" placeholder="Marca y modelo"><input type="url" id="el${i}-${j}" data-k="${k}.items.${j}.link" value="${esc(e.link)}" aria-label="Link" placeholder="Link (opcional)"><div class="ac">${flechas(k + '.items', j, g.items.length)}${quitar(k + '.items', j)}</div></div>`).join('')}<button type="button" class="b suave" style="margin-top:.9rem" data-a="agregar" data-k="${k}.items">Agregar equipo</button></section>`; }).join('')}`; }],
    sobre: ['Sobre mí y CV', () => `<h2>Sobre mí</h2><div class="campos">${campo('sobre.titulo', 'Título de la sección')}${campo('sobre.nombre', 'Nombre')}${campo('sobre.oficio', 'Oficio', { largo: 1 })}${campo('sobre.texto', 'Texto', { area: 1, largo: 1 })}${foto('sobre.foto', 'Foto')}</div><section class="grupo"><h3>CV</h3><p class="ayuda">Subí un PDF de hasta 4,5 MB y reemplaza al anterior. Es público: conviene que no tenga DNI ni domicilio.</p><div class="pie" style="justify-content:flex-start"><label class="b sube">${S.sobre.cv ? 'Reemplazar CV' : 'Subir CV'}<input type="file" accept="application/pdf" data-cv></label>${S.sobre.cv ? `<a class="b suave" href="${esc(src(S.sobre.cv))}" target="_blank" rel="noopener">Ver el CV cargado</a><button type="button" class="b borrar" data-a="quitar" data-k="sobre.cv">Quitar CV</button>` : ''}</div><div class="campos">${campo('sobre.cvFecha', 'Fecha de actualización', { nota: 'Se completa sola al subir un CV. Vacía, no se muestra.' })}</div></section>`],
    inmersiva: ['Música Inmersiva', () => `<h2>Música Inmersiva</h2><p class="ayuda">El bloque del inicio que lleva a las reservas. Las funciones, los discos y los pagos se manejan en el <a href="/admin/">panel de reservas</a>.</p><div style="margin-top:1rem">${casilla('inmersiva.visible', 'Mostrar en el inicio y en el menú')}</div><div class="campos">${campo('inmersiva.texto', 'Texto', { area: 1, largo: 1 })}${campo('inmersiva.boton', 'Texto del botón')}${foto('inmersiva.foto', 'Imagen de fondo')}</div>`],
    contacto: ['Contacto', () => `<h2>Contacto</h2><div class="campos">${campo('contacto.titulo', 'Título de la sección')}${campo('contacto.texto', 'Texto (opcional)')}${campo('contacto.email', 'Mail', { tipo: 'email' })}${campo('contacto.whatsapp', 'WhatsApp', { nota: 'Con código de país y de área, solo números. Ej: 5493764245659' })}${campo('contacto.instagram', 'Link de Instagram', { tipo: 'url' })}${campo('contacto.facebook', 'Link de Facebook', { tipo: 'url' })}${campo('contacto.youtube', 'Link de YouTube', { tipo: 'url' })}${foto('contacto.foto', 'Foto de fondo')}</div>`]
  };

  function pintar() {
    if (!$('.tabs')) $('#app').innerHTML = `<div class="cab"><h1>Panel de la web</h1><div><a class="b suave" href="${DEMO ? 'web.html' : '/'}" target="_blank" rel="noopener">Ver la web</a><a class="b suave" href="/admin/"${DEMO ? ' hidden' : ''}>Reservas de Música Inmersiva</a><button type="button" class="b suave" data-a="anterior" id="btAnt">Volver a la versión anterior</button><button type="button" class="b suave" data-a="salir"${DEMO ? ' hidden' : ''}>Salir</button></div></div><div class="tabs" role="tablist"></div><main></main>`;
    $('#btAnt').hidden = !hayAnterior;
    $('.tabs').innerHTML = Object.entries(TABS).map(([k, t]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${k === tab}">${t[0]}</button>`).join('');
    $('main').innerHTML = TABS[tab][1](); toco();
  }

  /* ---------- subir archivos ---------- */
  async function achicar(f, logo) {
    let bm; try { bm = await createImageBitmap(f, { imageOrientation: 'from-image' }); } catch { throw new Error('No se pudo leer esa imagen. Probá con un JPG o PNG.'); }
    const png = logo || f.type === 'image/png', tope = logo ? 1000 : 2000, e = Math.min(1, tope / Math.max(bm.width, bm.height)), c = document.createElement('canvas');
    c.width = Math.round(bm.width * e); c.height = Math.round(bm.height * e); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(bm, 0, 0, c.width, c.height);
    const a = (t, q) => new Promise(r => c.toBlob(r, t, q));
    if (png) { const b = await a('image/png'); if (logo || b.size < 1.2e6) return b; const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const h = o.getContext('2d'); h.fillStyle = '#000'; h.fillRect(0, 0, o.width, o.height); h.drawImage(c, 0, 0); g.drawImage(o, 0, 0); }
    return a('image/jpeg', .86);
  }
  async function subir(input) {
    const f = input.files[0]; if (!f || ocupado) return; const cv = 'cv' in input.dataset, k = cv ? 'sobre.cv' : input.dataset.subir;
    ocupado = true; aviso(cv ? 'Subiendo el CV...' : 'Subiendo la foto...'); clearTimeout(aviso.t);
    // se guarda el objeto y no la posición, por si la lista se reordena mientras sube
    const p = k.split('.'), u = p.pop(), obj = p.reduce((o, x) => o[x], S);
    try {
      if (cv && f.type !== 'application/pdf') throw new Error('El CV tiene que ser un PDF.');
      if (cv && f.size > 4.5 * 1024 * 1024) throw new Error(`Ese PDF pesa ${(f.size / 1048576).toFixed(1).replace('.', ',')} MB y el máximo es 4,5 MB. Exportalo con menor calidad de imagen.`);
      const b = cv ? f : await achicar(f, 'logo' in input.dataset);
      const d = await api('archivo', { method: 'POST', body: b, headers: { 'content-type': b.type } });
      obj[u] = d.src; if (cv) S.sobre.cvFecha = new Date().toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
      ocupado = false; pintar(); aviso(cv ? 'CV cargado. Falta publicar los cambios.' : 'Foto cargada. Falta publicar los cambios.');
    } catch (e) { ocupado = false; input.value = ''; falla(e); }
  }

  /* ---------- acciones ---------- */
  const NUEVO = { 'servicios.items': () => ({ id: uid('s'), titulo: '', detalle: '' }), 'equipamiento.grupos': () => ({ id: uid('g'), nombre: '', foto: '', items: [] }) };
  async function publicar(b) {
    if (ocupado) return; ocupado = true; b.disabled = true; b.textContent = 'Publicando...';
    const enviado = copia(S);
    try { const d = await api('contenido', { method: 'PUT', body: JSON.stringify({ contenido: enviado, rev }), headers: { 'content-type': 'application/json' } }); publicado = JSON.stringify(enviado); rev = d.rev; hayAnterior = d.hayAnterior; $('#btAnt').hidden = !hayAnterior; toco(); aviso('Cambios publicados. Ya se ven en la web.'); }
    catch (e) { falla(e); }
    finally { ocupado = false; b.disabled = false; b.textContent = 'Publicar cambios'; }
  }
  const A = {
    nueva() { const p = { id: uid('p-'), titulo: '', tipo: '', cat: '', roles: '', creditos: '', anio: String(new Date().getFullYear()), video: '', foto: '', destacada: false, oculta: false }; busca = ''; S.producciones.items.unshift(p); abierta = p.id; pintar(); document.getElementById('producciones.items.0.titulo').focus(); },
    editar(b) { abierta = abierta === b.dataset.id ? '' : b.dataset.id; pintar(); document.querySelector(`[data-fila="${b.dataset.id}"]`)?.scrollIntoView({ block: 'nearest' }); },
    agregar(b) { const k = b.dataset.k, l = leer(k); l.push((NUEVO[k] || (() => ({ nombre: '', link: '' })))()); pintar(); const i = [...document.querySelectorAll(`[data-k^="${k}.${l.length - 1}."]`)][0]; i?.focus(); i?.scrollIntoView({ block: 'center' }); },
    mover(b) { const l = leer(b.dataset.k), i = +b.dataset.i, j = i + +b.dataset.d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; pintar(); const s = d => document.querySelector(`[data-a=mover][data-k="${b.dataset.k}"][data-i="${j}"][data-d="${d}"]:not([disabled])`); (s(b.dataset.d) || s(-b.dataset.d))?.focus(); },
    eliminar(b) { const l = leer(b.dataset.k), i = +b.dataset.i, [x] = l.splice(i, 1); pintar(); aviso(`Eliminaste ${x.titulo || x.nombre || 'un ítem'}.`, 'Deshacer', () => { l.splice(i, 0, x); pintar(); }); },
    quitar(b) { const k = b.dataset.k, v = leer(k); poner(k, ''); pintar(); aviso(k === 'sobre.cv' ? 'CV quitado.' : 'Foto quitada.', 'Deshacer', () => { poner(k, v); pintar(); }); },
    descartar() { const v = S; S = JSON.parse(publicado); pintar(); aviso('Cambios descartados.', 'Deshacer', () => { S = v; pintar(); }); },
    publicar,
    async anterior(b) {
      if (sucio()) return aviso('Primero publicá o descartá los cambios que tenés sin publicar.');
      b.disabled = true; try { recibir(await api('restaurar', { method: 'POST' })); pintar(); aviso('La web volvió a la versión anterior. Tocá otra vez para deshacer.'); } catch (e) { falla(e); } finally { b.disabled = false; }
    },
    salir() { KEY = ''; try { sessionStorage.removeItem(LLAVE); } catch {} S = null; entrada(); }
  };
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-tab]'), b = e.target.closest('[data-a]');
    if (t) { tab = t.dataset.tab; pintar(); $(`[data-tab=${tab}]`).focus(); scrollTo(0, 0); } else if (b) A[b.dataset.a](b);
  });
  document.addEventListener('input', e => {
    const x = e.target;
    if (x.id === 'busca') { busca = x.value; const p = x.selectionStart; pintar(); const n = $('#busca'); n.focus(); n.setSelectionRange(p, p); return; }
    if (x.dataset.k) { poner(x.dataset.k, x.type === 'checkbox' ? x.checked : x.value); toco(); }
  });
  document.addEventListener('change', e => {
    const x = e.target; if (x.type === 'file') return subir(x);
    if (/\.video$/.test(x.dataset.k || '')) { if (x.value.trim() && !ytId(x.value)) aviso('Ese link no parece ser de un video de YouTube.'); const i = x.dataset.k.split('.')[2], m = src(mini(S.producciones.items[i])); x.closest('.fila').querySelectorAll('.mi,.foto .m').forEach(d => { d.style.backgroundImage = m ? `url("${m}")` : ''; if (d.matches('.m')) d.textContent = m ? '' : 'Sin foto'; }); }
    if (/\.destacada$/.test(x.dataset.k || '')) { if (S.producciones.items.filter(p => p.destacada && !p.oculta).length > 5) aviso('Hay más de 5 destacadas: en la web se ven las primeras 5 de la lista.'); }
  });
  addEventListener('beforeunload', e => { if (sucio()) e.preventDefault(); });

  if (KEY || DEMO) abrir().catch(e => entrada(e.salir ? '' : e.message)); else entrada();
})();
