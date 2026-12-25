/* Nuggets particuliers : image dévoilée petit à petit, trouvez l'intrus, blind test. */
const BQ_NUGGETS = (() => {
  const TITLES = { image: 'IMAGE MYSTERE', photos: 'NUGGETS', intrus: 'TROUVEZ L\'INTRUS', blind: 'BLIND TEST' };
  const COLS = 6, ROWS = 4, STEP = 1300;
  let cur = null; // { kind, tiles, timer, audio, playing, paused }
  const el = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; return e; };

  function stop() {
    if (!cur) return;
    clearInterval(cur.timer); clearTimeout(cur.clip);
    cur.audio?.pause(); BQ_AIRS.stop();
    cur = null;
  }
  const quiet = () => BQ_ECRAN.busy || BQ_ECRAN.jingle || BQ_ECRAN.veil || BQ_ECRAN.podiumOn;

  function show(s, url) {
    stop();
    if (s.variant === 'image' && url) {
      const box = el('div', 'mystere'), img = new Image(), grid = el('div', 'mystere-grille');
      img.src = url; img.alt = '';
      const tiles = Array.from({ length: COLS * ROWS }, (_, i) => { const t = el('i', (i % COLS + Math.floor(i / COLS)) % 2 ? 'r' : 'j', '?'); grid.append(t); return t; });
      for (let i = tiles.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [tiles[i], tiles[j]] = [tiles[j], tiles[i]]; }
      box.append(img, grid);
      place(box);
      cur = { kind: 'image', tiles, paused: false };
      cur.timer = setInterval(() => { if (!cur.paused && !quiet()) more(); }, STEP);
    }
    if (s.variant === 'blind') {
      const disc = el('div', 'blind'), v = el('div', 'vinyle'); v.append(el('b', '', '?'));
      const bars = el('div', 'barres'); for (let i = 0; i < 14; i++) bars.append(el('i', ''));
      disc.append(v, bars, el('div', 'blind-aide', 'P : écouter, ou arrêter'));
      place(disc);
      cur = { kind: 'blind', s, url, playing: false, disc };
      // Le son attend la fin de l'annonce de l'épreuve
      const mine = cur;
      cur.timer = setInterval(() => { if (cur !== mine || quiet()) return; clearInterval(mine.timer); if (!mine.playing) clip(true); }, 400);
    }
  }
  function place(node) {
    const box = document.getElementById('media-extra');
    box.replaceChildren(node); box.style.display = 'block';
    document.getElementById('info').classList.add('has-media');
  }
  function more(n = 1) {
    if (cur?.kind !== 'image') return;
    for (; n > 0 && cur.tiles.length; n--) cur.tiles.pop().classList.add('parti');
    if (!cur.tiles.length) clearInterval(cur.timer);
  }
  function clip(on = !cur?.playing) {
    if (cur?.kind !== 'blind') return;
    const c = cur;
    clearInterval(c.timer); clearTimeout(c.clip);
    c.audio?.pause(); BQ_AIRS.stop();
    const end = () => { c.playing = false; c.audio?.pause(); c.disc.classList.remove('joue'); };
    if (!on) return end();
    c.playing = true; c.disc.classList.add('joue');
    if (c.s.air) { if (!BQ_AIRS.play(c.s.air, BQ_ECRAN.volume(), end)) end(); return; }
    if (!c.url) return end();
    c.audio ||= new Audio(c.url);
    c.audio.volume = BQ_ECRAN.volume();
    c.audio.currentTime = Math.max(0, parseFloat(String(c.s.clipStart || 0).replace(',', '.')) || 0);
    c.audio.onended = end;
    c.audio.play().catch(end);
    const len = parseFloat(String(c.s.clipLength || '').replace(',', '.'));
    if (len > 0) c.clip = setTimeout(end, len * 1000);
  }
  // Quatre images au lieu de quatre phrases : un emoji ou un fichier par réponse
  async function pictures(s) {
    const box = document.getElementById('reponses'), on = s.variant === 'photos';
    box.classList.toggle('images', on); box.classList.toggle('sans-nom', on && !!s.hideNames);
    box.querySelectorAll('.pic').forEach(p => p.remove());
    if (!on) return;
    for (const l of 'ABCD') {
      const name = s['pic' + l] || '', pic = el('span', 'pic');
      if (/\.\w{2,4}$/.test(name)) { const i = new Image(); i.alt = ''; i.src = await BQ_DB.mediaURL(name); pic.append(i); } else pic.textContent = name;
      document.getElementById('reponse' + l).before(pic);
    }
  }
  function reveal() {
    if (cur?.kind === 'image') more(Infinity);
    if (cur?.kind === 'blind') cur.disc.classList.add('trouve');
  }
  return { title: s => TITLES[s.variant] || 'NUGGETS', show, stop, pictures, more, clip, reveal,
           pause: () => { if (cur?.kind === 'image') cur.paused = !cur.paused; },
           volume: v => { if (cur?.audio) cur.audio.volume = v; },
           get state() { return cur && { kind: cur.kind, left: cur.tiles?.length || 0, playing: !!cur.playing, paused: !!cur.paused }; } };
})();
