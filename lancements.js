/* Lancements d'épreuve dessinés pour ce site : une scène de quatre secondes et demie par épreuve, avec sa musique.
   Aucun extrait de l'émission. Chaque scène est une fonction du temps, dessinée dans un cadre de 1920 × 1080. */
const BQ_LANCEMENTS = (() => {
  const LENGTH = 4.6, TAU = Math.PI * 2, INK = '#111', MAYO = '#EDD400', KETCHUP = '#CC0000';
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const at = (t, a, b) => clamp((t - a) / (b - a));
  const out = x => 1 - (1 - x) ** 3, back = x => x <= 0 ? 0 : 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;
  // Hasard toujours pareil : la scène est la même à chaque image
  const rnd = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

  function tools(c) {
    const ink = (fill, w = 12) => { c.fillStyle = fill; c.fill(); if (w) { c.strokeStyle = INK; c.lineWidth = w; c.lineJoin = 'round'; c.stroke(); } };
    const box = (x, y, w, h, r, fill, line = 12) => { c.beginPath(); c.roundRect(x, y, w, h, r); ink(fill, line); };
    const dot = (x, y, rx, ry, fill, line = 12) => { c.beginPath(); c.ellipse(x, y, Math.abs(rx), Math.abs(ry), 0, 0, TAU); ink(fill, line); };
    const put = (x, y, angle, scale, draw) => { c.save(); c.translate(x, y); c.rotate(angle); c.scale(scale, scale); draw(); c.restore(); };
    const rays = (a, b, t, x = 960, y = 540) => { c.fillStyle = a; c.fillRect(0, 0, 1920, 1080); c.fillStyle = b; for (let i = 0; i < 12; i++) { const g = i * TAU / 12 + t * .25; c.beginPath(); c.moveTo(x, y); c.arc(x, y, 1400, g, g + TAU / 24); c.fill(); } };
    const burst = (n, x, y, t, colours, speed = 900) => { if (t <= 0) return; for (let i = 0; i < n; i++) { const g = rnd(i) * TAU, v = speed * (.35 + rnd(i + 50)), px = x + Math.cos(g) * v * t, py = y + Math.sin(g) * v * t + 900 * t * t; put(px, py, t * 9 * (rnd(i + 9) - .5), 1, () => { c.fillStyle = colours[i % colours.length]; c.fillRect(-14, -9, 28, 18); }); } };
    function title(text, t, y = 540, colours = ['#fff'], size = 190) {
      c.font = `${size}px BQ, Arial`; c.textBaseline = 'middle'; c.textAlign = 'left';
      const w = c.measureText(text).width, k = Math.min(1, 1500 / w); let x = 960 - w * k / 2;
      const show = back(at(t, 0, .35)); if (!show) return;
      put(960, y, -.03, show, () => box(-w * k / 2 - 70, -size * .62, w * k + 140, size * 1.24, 40, '#000', 0));
      [...text].forEach((ch, i) => { const cw = c.measureText(ch).width * k, s = back(at(t, .12 + i * .04, .42 + i * .04)); if (s) put(x + cw / 2, y - (x + cw / 2 - 960) * .03 + Math.sin(t * 5 + i) * 6, -.03, s * k, () => { c.fillStyle = colours[i % colours.length]; c.fillText(ch, -c.measureText(ch).width / 2, 0); }); x += cw; });
    }
    return { ink, box, dot, put, rays, burst, title };
  }

  const nugget = (c, d, i) => { const r = 60 + rnd(i) * 26; c.beginPath(); for (let k = 0; k <= 8; k++) { const g = k * TAU / 8, q = r * (.86 + rnd(i * 9 + k % 8) * .3), x = Math.cos(g) * q * 1.25, y = Math.sin(g) * q; k ? c.lineTo(x, y) : c.moveTo(x, y); } c.closePath(); d.ink('#E39A2D', 11); c.fillStyle = '#F7C566'; for (let k = 0; k < 6; k++) { c.beginPath(); c.arc((rnd(i + k * 3) - .5) * r * 1.4, (rnd(i + k * 7) - .5) * r, 6, 0, TAU); c.fill(); } };
  const shaker = (c, d, body, letter, colour) => { d.box(-105, -120, 210, 300, 46, body); d.box(-92, -205, 184, 92, 40, '#C9CED6'); c.fillStyle = INK; for (const x of [-44, 0, 44]) { c.beginPath(); c.arc(x, -170, 9, 0, TAU); c.fill(); } c.fillStyle = colour; c.font = '150px BQ, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(letter, 0, 40); };

  const SCENES = {
    // Une pièce-burger tourne en l'air, une face par équipe
    T(c, t, d) {
      d.rays('#5b1a86', '#6d24a0', t);
      const h = at(t, .1, 2.3), y = 860 - Math.sin(h * Math.PI) * 640, flip = Math.cos(h * TAU * 4.5), land = at(t, 2.3, 2.6);
      const shake = land && land < 1 ? Math.sin(land * 30) * 14 * (1 - land) : 0;
      if (t < 3) { d.dot(960, 985, 210 * (.5 + .5 * h), 34, 'rgba(0,0,0,.35)', 0); d.put(960 + shake, h < 1 ? y : 860 - out(at(t, 2.5, 2.9)) * 320, 0, 1 + out(at(t, 2.5, 2.9)) * .5, () => { d.dot(0, 0, 190, 190 * (h < 1 ? Math.max(.09, Math.abs(flip)) : 1), flip > 0 && h < 1 ? MAYO : KETCHUP, 16); if (h >= 1 || Math.abs(flip) > .35) { c.scale(1, h < 1 ? Math.abs(flip) : 1); c.font = '170px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🍔', 0, 8); } }); }
      d.burst(46, 960, 540, at(t, 2.85, 4.6) * 1.75, [MAYO, KETCHUP, '#fff', '#8E4A24']);
      d.title('TOSS', t - 2.85, 540, [MAYO, '#fff'], 260);
    },
    // Pluie de nuggets dans un pot de sauce
    N(c, t, d) {
      d.rays('#D97706', '#E48A1B', t);
      const pot = out(at(t, 0, .4)), top = 1080 - 330 * pot;
      for (let i = 0; i < 16; i++) { const s = .25 + i * .13, f = at(t, s, s + .75); if (f > 0 && f < 1) d.put(960 + (rnd(i) - .5) * 1500 * (1 - f) + (rnd(i + 3) - .5) * 330, -140 + (top + 170) * f * f, t * 6 * (rnd(i) - .5), 1, () => nugget(c, d, i)); if (f >= 1) { const e = (t - s - .75) * 1.6; if (e < 1) for (const k of [-1, 0, 1]) d.dot(960 + k * 210 * e + (rnd(i) - .5) * 260, top - Math.sin(e * Math.PI) * 170, 20 * (1 - e) + 5, 20 * (1 - e) + 5, KETCHUP, 5); } }
      d.dot(960, top, 420, 74, '#8d0000'); d.dot(960, top + 6, 372, 52, KETCHUP, 0);
      c.beginPath(); c.moveTo(540, top); c.quadraticCurveTo(560, top + 380, 680, top + 400); c.lineTo(1240, top + 400); c.quadraticCurveTo(1360, top + 380, 1380, top); c.ellipse(960, top, 420, 74, 0, 0, Math.PI); c.closePath(); d.ink('#fff', 14);
      d.title('NUGGETS', t - 2.7, 470, ['#fff', MAYO]);
    },
    // Deux salières qui se secouent dessus
    S(c, t, d) {
      c.fillStyle = '#0b6f89'; c.fillRect(0, 0, 960, 1080); c.fillStyle = '#E9EEF2'; c.fillRect(960, 0, 960, 1080);
      const come = out(at(t, 0, .5)), beat = Math.abs(Math.sin(t * 9)), clash = at(t, 2.4, 2.65), dx = 640 - 330 * clash + 500 * at(t, 2.65, 2.95);
      for (let i = 0; i < 110; i++) { const s = .5 + rnd(i) * 1.9, f = t - s; if (f < 0 || f > 1.1) continue; const side = i % 2 ? 1 : -1; c.fillStyle = side < 0 ? '#fff' : INK; c.beginPath(); c.arc(960 + side * (520 - f * 480 * rnd(i + 4)), 470 + f * 260 + 520 * f * f, 8 + rnd(i) * 7, 0, TAU); c.fill(); }
      for (const s of [-1, 1]) d.put(960 + s * (dx + 700 * (1 - come)), 430 - beat * 70, -s * (1.9 - clash * .9), 1.25, () => shaker(c, d, s < 0 ? '#fff' : '#2b2b2b', s < 0 ? 'S' : 'P', s < 0 ? '#0891b2' : '#fff'));
      if (clash >= 1) { d.burst(60, 960, 480, (t - 2.65) * .9, ['#fff', INK, '#9aa3ad'], 1100); const f = 1 - at(t, 2.65, 2.95); c.fillStyle = `rgba(255,255,255,${f * .8})`; c.fillRect(0, 0, 1920, 1080); }
      d.title('SEL OU POIVRE', t - 2.75, 560, ['#fff'], 170);
    },
    // Trois plateaux qui se découvrent, le dernier déborde
    L(c, t, d) {
      d.rays('#312a8c', '#3d35a6', t);
      ['🍟', '🥤', '🤯'].forEach((e, i) => {
        const come = back(at(t, .1 + i * .3, .6 + i * .3)), lift = out(at(t, 1.25 + i * .35, 1.6 + i * .35)), x = 960 + (i - 1) * 560, y = 640 + (1 - come) * 800 - at(t, 2.7, 2.95) * -700;
        d.dot(x, y + 120, 235, 46, '#C9CED6');
        const wob = lift >= 1 ? Math.sin(t * 14 + i) * .06 : 0;
        if (lift) d.put(x, y + 10 - 40 * lift, wob, .4 + .6 * lift + (i === 2 ? .35 * lift : 0), () => { c.font = '230px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(e, 0, 0); });
        d.put(x + lift * 90 * (i - 1), y - lift * 820, lift * .5 * (i - 1 || .5), 1, () => { c.beginPath(); c.arc(0, 105, 200, Math.PI, 0); c.closePath(); d.ink('#E7EAEE', 13); d.dot(0, -112, 24, 24, MAYO); c.fillStyle = INK; c.font = '120px BQ, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(i + 1, 0, 20); });
      });
      d.burst(40, 960, 700, at(t, 2.7, 4.6) * 1.9, [MAYO, '#fff', '#ff7a59']);
      d.title('MENUS', t - 2.75, 520, [MAYO, '#fff', '#ff9d85'], 250);
    },
    // Des photos prises au flash, qui s'empilent
    I(c, t, d) {
      d.rays('#036c4b', '#057a55', t);
      ['🦒', '🏰', '🍝', '👽', '🚲', '🐙'].forEach((e, i) => { const s = .2 + i * .38, f = back(at(t, s, s + .28)); if (!f) return; d.put(960 + (rnd(i + 2) - .5) * 980, 520 + (rnd(i + 11) - .5) * 360, (rnd(i + 5) - .5) * .7, 1.5 - .5 * f, () => { d.box(-190, -210, 380, 430, 12, '#fff'); d.box(-160, -180, 320, 300, 4, ['#F6B73C', '#7cc4ff', '#ff9d85', '#b79cff', '#9be08a', '#ffd9f0'][i], 6); c.font = '190px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(e, 0, -22); }); });
      for (let i = 0; i < 6; i++) { const f = t - .2 - i * .38; if (f > 0 && f < .16) { c.fillStyle = `rgba(255,255,255,${.75 * (1 - f / .16)})`; c.fillRect(0, 0, 1920, 1080); } }
      d.title('IMAGES', t - 2.75, 540, ['#fff', MAYO], 230);
    },
    // Un paquet qui a très envie de s'ouvrir
    G(c, t, d) {
      d.rays('#B45309', '#C8640F', t);
      const open = at(t, 2.2, 2.6), shiver = t < 2.2 ? Math.sin(t * 42) * 22 * at(t, .5, 2.1) : 0, y = 1300 - 520 * back(at(t, 0, .5)), sq = 1 + (t < 2.2 ? Math.sin(t * 21) * .05 * at(t, .8, 2.1) : 0);
      c.save(); c.translate(960 + shiver, y + 230); c.scale(1 / sq, sq); c.translate(0, -230);
      d.box(-250, -60, 500, 290, 16, KETCHUP, 14); d.box(-45, -60, 90, 290, 0, MAYO, 8);
      d.put(open * 330, -100 - open * 900, open * 2.2, 1, () => { d.box(-285, -60, 570, 110, 16, KETCHUP, 14); d.box(-45, -60, 90, 110, 0, MAYO, 8); for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 82, -108, 88, 48, s * -.4, 0, TAU); d.ink(MAYO, 11); } d.dot(0, -84, 34, 34, MAYO); });
      c.restore();
      d.burst(90, 960, 700, at(t, 2.25, 4.6) * 2.1, [MAYO, '#fff', KETCHUP, '#7cc4ff', '#9be08a'], 1250);
      d.title('CADEAU', t - 2.6, 470, [MAYO, '#fff'], 230);
    },
  };

  /* ── Musique : une basse et un petit air originaux, puis un accord au moment du titre ── */
  const TUNES = { T: [0, 4, 7, 12, 7, 4, 7, 12], N: [0, 0, 3, 0, 5, 0, 6, 7], S: [0, 7, 0, 7, 1, 8, 2, 9], L: [0, 4, 5, 7, 9, 7, 5, 11], I: [12, 7, 9, 5, 12, 7, 14, 16], G: [0, 2, 4, 5, 7, 9, 11, 12] };
  const HIT = { T: 2.85, N: 2.7, S: 2.65, L: 2.75, I: 2.75, G: 2.4 };
  function music(t, vol) {
    try {
      const { tone, noise } = BQ_SONS.parts, c = BQ_SONS.audio(), g = c.createGain(); g.gain.value = vol * .8; g.connect(c.destination);
      const f = n => 220 * 2 ** (n / 12), hit = HIT[t], step = hit / 16;
      for (let i = 0; i < 16; i++) { const n = TUNES[t][i % 8] + (i > 7 ? 2 : 0); tone(c, g, i * step, f(n), f(n), step * .8, 'square', .09); if (i % 2 === 0) { tone(c, g, i * step, 120, 48, .13, 'sine', .55); tone(c, g, i * step, f(TUNES[t][0] - 24 + (i % 8 === 6 ? 5 : 0)), f(TUNES[t][0] - 24), step * 1.5, 'triangle', .3); } else noise(c, g, i * step, .05, 7000, .22, .7); }
      for (const n of [0, 4, 7, 12, 16]) tone(c, g, hit, f(n), f(n), 1.5, 'sawtooth', .09);
      tone(c, g, hit, 110, 40, .5, 'sine', .8); noise(c, g, hit, 1.1, 6000, .4, .4);
      return () => { g.gain.setTargetAtTime(0, c.currentTime, .04); setTimeout(() => g.disconnect(), 400); };
    } catch (_) { return () => {}; }
  }

  function frame(canvas, scene, t) {
    const c = canvas.getContext('2d'), k = Math.max(canvas.width / 1920, canvas.height / 1080);
    c.setTransform(k, 0, 0, k, (canvas.width - 1920 * k) / 2, (canvas.height - 1080 * k) / 2);
    SCENES[scene](c, t, tools(c));
  }
  // Renvoie de quoi l'arrêter ; done est appelé une seule fois, à la fin ou à l'arrêt
  function play(canvas, scene, vol, done) {
    const fit = () => { const k = Math.min(1, 1920 / innerWidth); canvas.width = innerWidth * k; canvas.height = innerHeight * k; };
    fit(); const hush = music(scene, vol), start = performance.now(); let over = false, raf;
    const stop = () => { if (over) return; over = true; cancelAnimationFrame(raf); clearTimeout(safe); hush(); done(); };
    // Un onglet caché n'anime plus rien : la partie ne doit pas rester bloquée
    const safe = setTimeout(stop, LENGTH * 1000 + 400);
    const loop = () => { if (over) return; const t = (performance.now() - start) / 1000; if (t >= LENGTH) return stop(); try { frame(canvas, scene, t); } catch (_) { return stop(); } raf = requestAnimationFrame(loop); };
    (document.fonts?.load('100px BQ') || Promise.resolve()).catch(() => {}); loop();
    return stop;
  }
  const on = () => localStorage.bq_lancements !== '0' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  return { has: t => !!SCENES[t], on, play, frame, LENGTH, NAMES: Object.keys(SCENES) };
})();
