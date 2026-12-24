/* Ramas de la portada: crecen al cargar, se mueven al pasar el cursor o el dedo
   y, si se activa el sonido, cada hoja toca una nota. */
(() => {
  const cv = document.getElementById('ramas'), g = cv.getContext('2d'), sec = document.getElementById('inicio');
  const quieto = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let W = 0, H = 0, ramas = [], hojas = [], golpes = [], t0 = performance.now(), visible = true, raf = 0, px = -1, py = -1;

  let semilla = 7;
  const rnd = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;

  function rama(x, y, ang, largo, ancho, nivel, nace) {
    const n = 14, pts = [[x, y]], paso = largo / n;
    const curva = (rnd() - .5) * .16;
    const dura = largo * 2.1;
    for (let i = 1; i <= n; i++) {
      ang += curva + (rnd() - .5) * .2;
      x += Math.cos(ang) * paso; y += Math.sin(ang) * paso;
      if (nivel && fuera(x, y)) break;
      pts.push([x, y]);
      if (nivel < 4 && i > 3 && rnd() < [.4, .3, .2, .1][nivel])
        rama(x, y, ang + (rnd() < .5 ? -1 : 1) * (.45 + rnd() * .55), largo * (.38 + rnd() * .24), ancho * (1 - i / n * .6) * .62, nivel + 1, nace + dura * i / n);
      if (nivel > 1 && rnd() < .1) hoja(x, y, ang + (rnd() < .5 ? -1.1 : 1.1), nace + dura * i / n);
    }
    ramas.push({ pts, ancho, nace, dura });
    if (nivel > 0) hoja(x, y, ang, nace + dura);
  }
  /* zona del logo y los textos: ahí no entran ramas */
  const fuera = (x, y) => W > 880 ? x < W * .52 && y > H * .1 : y > H * .4;
  function hoja(x, y, ang, nace) { if (fuera(x, y)) return; hojas.push({ x, y, ang, nace, tam: 7 + rnd() * 7, e: 0, ult: 0 }); }

  function armar() {
    const r = sec.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    if (W === r.width && Math.abs(H - r.height) < 120) return;
    W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
    semilla = 7; ramas = []; hojas = [];
    if (W > 880) {
      rama(W + 10, H * .34, Math.PI * 1.02, W * .4, W * .011, 0, 0);
      rama(W + 10, H * .08, Math.PI * .93, W * .3, W * .007, 0, 300);
      rama(W + 10, H * .74, Math.PI * 1.1, W * .25, W * .007, 0, 500);
    } else {
      rama(W + 10, H * .2, Math.PI * 1.02, W * .85, 8, 0, 0);
      rama(W + 10, H * .33, Math.PI * 1.08, W * .5, 6, 0, 400);
    }
  }

  function mover(x, y, t) {
    const lejos = Math.max(0, 1 - Math.abs(W - x) / (W * .1)), k = 1 - lejos;
    let dx = Math.sin(t * .0007 + y * .006) * 3 * k, dy = Math.sin(t * .0009 + x * .005) * 4 * k;
    for (const p of golpes) {
      const q = (x - p.x) ** 2 + (y - p.y) ** 2; if (q > 60000) continue;
      const a = p.f * Math.exp(-(t - p.t) / 520) * Math.exp(-q / 14000) * Math.sin((t - p.t) * .034) * k;
      dx += a * .5; dy += a;
    }
    return [x + dx, y + dy];
  }

  function cuadro(ahora) {
    const t = quieto ? 1e6 : ahora - t0, tm = quieto ? 0 : ahora;
    golpes = golpes.filter(p => ahora - p.t < 2600);
    g.clearRect(0, 0, W, H); g.lineCap = 'round'; g.lineJoin = 'round';
    for (const pasada of [0, 1]) {
      g.strokeStyle = pasada ? '#fdfef8' : 'rgba(0,0,0,.4)';
      for (const r of ramas) {
        const av = Math.min(1, (t - r.nace) / r.dura) * (r.pts.length - 1); if (av <= 0) continue;
        let a = mover(...r.pts[0], tm); const o = pasada ? 0 : 5;
        for (let i = 1; i <= Math.ceil(av); i++) {
          const f = Math.min(1, av - i + 1), p = r.pts[i - 1], q = r.pts[i];
          const b = mover(p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, tm);
          g.lineWidth = Math.max(1.1, r.ancho * (1 - i / r.pts.length * .72));
          g.beginPath(); g.moveTo(a[0] + o, a[1] + o); g.lineTo(b[0] + o, b[1] + o); g.stroke(); a = b;
        }
      }
    }
    for (const h of hojas) {
      const s = Math.min(1, (t - h.nace) / 500); if (s <= 0) continue;
      const [x, y] = mover(h.x, h.y, tm); h.vx = x; h.vy = y; h.e *= .95;
      const l = h.tam * s * (1 + h.e * .7);
      g.save(); g.translate(x, y); g.rotate(h.ang + Math.sin(tm * .002 + h.x) * .12 + Math.sin(tm * .04) * h.e * .5);
      g.fillStyle = h.e > .25 ? '#e6f59a' : '#bccf62';
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * .8, -l * .75, l * 1.9, 0); g.quadraticCurveTo(l * .8, l * .75, 0, 0); g.fill();
      g.restore();
    }
    raf = visible && !quieto ? requestAnimationFrame(cuadro) : 0;
  }
  const seguir = () => { if (!raf) raf = requestAnimationFrame(cuadro); };

  /* sonido */
  let ac = null, salida = null, suena = false;
  const NOTAS = [110, 130.81, 146.83, 164.81, 196, 220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99, 880];
  function encender() {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    if (!ac) {
      ac = new AC(); salida = ac.createGain(); salida.gain.value = .5;
      const eco = ac.createDelay(1), vuelve = ac.createGain(), comp = ac.createDynamicsCompressor();
      eco.delayTime.value = .34; vuelve.gain.value = .36;
      salida.connect(comp); salida.connect(eco); eco.connect(vuelve); vuelve.connect(eco); vuelve.connect(comp); comp.connect(ac.destination);
    }
    ac.resume(); return true;
  }
  function nota(h) {
    const t = ac.currentTime, o = ac.createOscillator(), o2 = ac.createOscillator(), v = ac.createGain(), f = ac.createBiquadFilter();
    const hz = NOTAS[Math.min(NOTAS.length - 1, Math.max(0, Math.floor((1 - h.y / H) * NOTAS.length)))];
    o.type = 'triangle'; o.frequency.value = hz; o2.type = 'sine'; o2.frequency.value = hz * 2.003;
    f.type = 'lowpass'; f.frequency.setValueAtTime(hz * 7, t); f.frequency.exponentialRampToValueAtTime(hz * 1.4, t + .7);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(.2, t + .006); v.gain.exponentialRampToValueAtTime(.0005, t + 1.5);
    o.connect(f); o2.connect(f); f.connect(v);
    if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, h.x / W * 2 - 1)); v.connect(p); p.connect(salida); } else v.connect(salida);
    o.start(t); o2.start(t); o.stop(t + 1.6); o2.stop(t + 1.6);
  }

  function pasar(e) {
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, ahora = performance.now();
    const vel = px < 0 ? 6 : Math.hypot(x - px, y - py); px = x; py = y; let n = 0;
    for (const h of hojas) if (h.vx && Math.hypot(h.vx - x, h.vy - y) < 34 && ahora - h.ult > 260) {
      h.ult = ahora; h.e = 1;
      if (n++ < 3) { golpes.push({ x: h.x, y: h.y, t: ahora, f: Math.min(16, 6 + vel * .5) }); if (suena) nota(h); }
    }
    if (golpes.length > 14) golpes.splice(0, golpes.length - 14);
    if (quieto && n) seguir();
  }
  sec.addEventListener('pointermove', pasar); sec.addEventListener('pointerdown', e => { px = -1; pasar(e); });

  const bt = document.getElementById('sonido'), pista = document.getElementById('pista');
  bt.addEventListener('click', () => {
    suena = suena ? false : encender();
    bt.setAttribute('aria-pressed', suena); bt.textContent = suena ? 'Apagar el sonido' : 'Tocar las ramas';
    pista.textContent = suena ? 'Pasá el cursor o el dedo por las hojas.' : '';
    if (suena) [...hojas].sort((a, b) => b.x - a.x).filter((_, i) => i % 9 === 0).slice(0, 5).forEach((h, i) => setTimeout(() => { if (!suena) return; h.e = 1; golpes.push({ x: h.x, y: h.y, t: performance.now(), f: 10 }); nota(h); seguir(); }, i * 170));
  });

  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) seguir(); }).observe(sec);
  addEventListener('resize', () => { armar(); seguir(); });
  armar(); seguir();
})();
