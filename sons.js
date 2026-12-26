/* Sons fabriqués par le navigateur : clavier de sons du meneur et un buzzer différent par candidat. */
const BQ_SONS = (() => {
  let ctx = null;
  function audio() {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function out(c, vol) { const g = c.createGain(); g.gain.value = vol; g.connect(c.destination); return g; }
  function tone(c, to, at, f0, f1, dur, type = 'square', gain = 0.22) {
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(g).connect(to); o.start(t); o.stop(t + dur + 0.02);
  }
  let noiseBuf = null;
  function noise(c, to, at, dur, freq, gain = 0.3, q = 1) {
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at;
    s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    s.connect(f).connect(g).connect(to); s.start(t, Math.random()); s.stop(t + dur);
  }

  const JINGLES = {
    bravo:    { label: '🎉 Bravo',          make(c, o) { [523, 659, 784, 1047].forEach((f, i) => tone(c, o, i * 0.11, f, f, 0.25, 'triangle', 0.4)); [523, 659, 784, 1047].forEach(f => tone(c, o, 0.46, f, f, 0.9, 'triangle', 0.22)); } },
    rate:     { label: '😬 Raté',           make(c, o) { [[311, 0], [294, 0.32], [277, 0.64]].forEach(([f, t]) => tone(c, o, t, f, f * 0.98, 0.3, 'sawtooth', 0.2)); tone(c, o, 0.96, 262, 170, 1, 'sawtooth', 0.22); } },
    tambour:  { label: '🥁 Tambour',        make(c, o) { for (let i = 0; i < 46; i++) noise(c, o, i * 0.045, 0.07, 240, 0.25 + i * 0.012); noise(c, o, 2.15, 1.1, 6000, 0.5, 0.4); tone(c, o, 2.15, 120, 50, 0.4, 'sine', 0.8); } },
    applaudir:{ label: '👏 Applaudissements', make(c, o) { for (let i = 0; i < 260; i++) { const t = Math.random() * 3; noise(c, o, t, 0.03 + Math.random() * 0.03, 900 + Math.random() * 1600, 0.35 * (1 - t / 3.6), 1.2); } } },
    rires:    { label: '😂 Rires',          make(c, o) { for (let v = 0; v < 6; v++) { const base = 170 + v * 45, off = Math.random() * 0.25, n = 6 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) { tone(c, o, off + i * 0.19, base * (1.25 - i * 0.04), base * (1 - i * 0.04), 0.13, 'sawtooth', 0.05); noise(c, o, off + i * 0.19, 0.12, 1000 + v * 130, 0.16, 3); } } } },
    gong:     { label: '🔔 Gong',           make(c, o) { [98, 147, 233, 311, 415].forEach((f, i) => tone(c, o, 0, f, f * 0.995, 3 - i * 0.35, 'sine', 0.32 / (i * 0.5 + 1))); } },
    suspense: { label: '😱 Suspense',       make(c, o) { for (let i = 0; i < 8; i++) { tone(c, o, i * 0.5, 62, 45, 0.18, 'sine', 0.8); tone(c, o, i * 0.5 + 0.17, 58, 42, 0.16, 'sine', 0.5); } tone(c, o, 0, 220, 330, 4, 'sawtooth', 0.04); } },
    temps:    { label: '⏰ Temps écoulé',   make(c, o) { [0, 0.18, 0.36].forEach(t => tone(c, o, t, 880, 880, 0.12, 'square', 0.18)); tone(c, o, 0.54, 440, 440, 0.8, 'square', 0.2); } },
  };

  // Un son par candidat : [début, fréquence, fréquence finale, durée, forme]
  const BUZZERS = [
    ['Klaxon',    [[0, 330, 330, 0.18, 'sawtooth'], [0, 415, 415, 0.18, 'sawtooth'], [0.24, 330, 330, 0.4, 'sawtooth'], [0.24, 415, 415, 0.4, 'sawtooth']]],
    ['Canard',    [[0, 520, 260, 0.16, 'sawtooth'], [0.2, 500, 240, 0.2, 'sawtooth']]],
    ['Laser',     [[0, 2200, 120, 0.4, 'square']]],
    ['Cloche',    [[0, 1318, 1318, 0.7, 'sine'], [0, 1975, 1975, 0.5, 'sine']]],
    ['Sirène',    [[0, 500, 900, 0.25, 'triangle'], [0.25, 900, 500, 0.25, 'triangle'], [0.5, 500, 900, 0.25, 'triangle']]],
    ['Robot',     [[0, 220, 220, 0.09, 'square'], [0.1, 440, 440, 0.09, 'square'], [0.2, 165, 165, 0.09, 'square'], [0.3, 660, 660, 0.15, 'square']]],
    ['Rebond',    [[0, 200, 700, 0.18, 'sine'], [0.2, 250, 800, 0.15, 'sine'], [0.36, 300, 900, 0.12, 'sine']]],
    ['Trompette', [[0, 392, 392, 0.12, 'sawtooth'], [0.13, 523, 523, 0.12, 'sawtooth'], [0.26, 659, 659, 0.4, 'sawtooth']]],
    ['Sonnette',  [[0, 784, 784, 0.3, 'sine'], [0.3, 622, 622, 0.5, 'sine']]],
    ['Grenouille',[[0, 120, 180, 0.12, 'square'], [0.15, 120, 200, 0.2, 'square']]],
    ['Fusée',     [[0, 90, 1500, 0.7, 'sawtooth']]],
    ['Chat',      [[0, 600, 950, 0.2, 'triangle'], [0.2, 950, 450, 0.4, 'triangle']]],
    ['Vache',     [[0, 150, 190, 0.25, 'sawtooth'], [0.25, 190, 110, 0.6, 'sawtooth']]],
    ['Poussin',   [[0, 2300, 3100, 0.07, 'sine'], [0.12, 2300, 3100, 0.07, 'sine'], [0.24, 2300, 3100, 0.07, 'sine']]],
    ['Méchant',   [[0, 110, 70, 0.7, 'square'], [0, 116, 74, 0.7, 'square']]],
    ['Fête',      [[0, 700, 1100, 0.1, 'square'], [0.1, 900, 1300, 0.1, 'square'], [0.2, 1100, 1700, 0.3, 'square']]],
  ];

  function jingle(id, vol = 1) {
    if (!JINGLES[id]) return;
    try { const c = audio(); JINGLES[id].make(c, out(c, vol)); } catch (_) { /* pas de son disponible */ }
  }
  function buzz(i, vol = 1) {
    try { const c = audio(), o = out(c, vol); (BUZZERS[i] || BUZZERS[0])[1].forEach(([t, a, b, d, w]) => tone(c, o, t, a, b, d, w, w === 'sine' ? 0.4 : 0.2)); }
    catch (_) { /* pas de son disponible */ }
  }
  return { JINGLES, parts: { tone, noise }, BUZZERS: BUZZERS.map(b => b[0]), jingle, buzz, audio, state: () => ctx?.state || 'suspended' };
})();
