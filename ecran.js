/* Écran de jeu : habillage entre les épreuves, sons, vainqueurs, pause, messages, plein écran et grands écrans. */
const BQ_ECRAN = (() => {
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const NAMES = { N: 'NUGGETS', S: 'SEL OU POIVRE', I: 'IMAGES', M: 'MENUS', L: 'MENUS', A: 'ADDITION', B: 'BURGER DE LA MORT', T: 'TOSS', G: 'CADEAU' };

  /* ── Volume général : vidéos, musiques et sons ── */
  let vol = 1;
  try { const v = parseFloat(localStorage.bq_volume); if (v >= 0 && v <= 1) vol = v; } catch (_) {}
  function setVolume(v) {
    if (!(v >= 0 && v <= 1)) return;
    vol = v; localStorage.bq_volume = String(v);
    document.querySelectorAll('video, audio').forEach(m => { m.volume = vol; });
    if (bdmAudio) bdmAudio.volume = 0.75 * vol;
    if (victoryAudio) victoryAudio.volume = 0.85 * vol;
    if (custom) custom.volume = vol;
    BQ_NUGGETS.volume(vol);
  }
  document.addEventListener('play', e => { if ('volume' in e.target) e.target.volume = vol; }, true);

  /* ── Clavier de sons : le son importé dans les paramètres, sinon celui du site ── */
  let custom = null;
  async function sound(id) {
    if (!Object.hasOwn(BQ_SONS.JINGLES, id)) return;
    const rec = await BQ_DB.getMedia(`__son_${id}__`).catch(() => null);
    if (custom) { custom.pause(); URL.revokeObjectURL(custom.src); custom = null; }
    if (!rec?.blob) { BQ_SONS.jingle(id, vol); return; }
    custom = new Audio(URL.createObjectURL(rec.blob));
    custom.volume = vol;
    custom.play().catch(() => BQ_SONS.jingle(id, vol));
  }

  /* ── Passage d'une épreuve à l'autre : la vidéo de l'épreuve si elle existe, sinon une animation ── */
  let jingle = null, pending = null;
  const family = s => s?.type === 'M' ? 'L' : s?.type;
  function endJingle() {
    if (!jingle) return;
    const j = jingle; jingle = null;
    if (j.stop) { j.stop(); $('epreuve').className = ''; j.done(); return; }
    const v = $('epreuve-video'); v.pause(); v.removeAttribute('src'); v.load();
    URL.revokeObjectURL(j.url);
    $('epreuve').className = '';
    j.done();
  }
  function playJingle(rec, name) {
    return new Promise(done => {
      endJingle();
      const v = $('epreuve-video');
      jingle = { name, done, url: URL.createObjectURL(rec.blob) };
      $('epreuve').className = 'video';
      v.src = jingle.url; v.volume = vol;
      v.onended = v.onerror = endJingle;
      v.play().catch(endJingle);
    });
  }
  // Sans vidéo personnelle, le lancement dessiné pour le site
  function playLaunch(t, name) {
    endJingle();
    $('epreuve').className = 'dessin';
    jingle = { name, done: courage, stop: () => {} };
    const mine = jingle; mine.stop = BQ_LANCEMENTS.play($('epreuve-dessin'), t, vol, () => { if (jingle === mine) endJingle(); });
  }
  async function enter(from, to) {
    const t = family(to);
    if (!NAMES[t] || t === family(from)) return;
    if (from?.type !== 'V') {
      pending = to;   // buzzers fermés pendant l'annonce de l'épreuve
      const rec = await BQ_DB.getMedia(`__jingle_${t}__`).catch(() => null);
      pending = null;
      if (slides[state.idx] !== to) return;
      if (rec?.blob) { playJingle(rec, NAMES[t]); return; }
      if (BQ_LANCEMENTS.has(t) && BQ_LANCEMENTS.on()) { playLaunch(t, NAMES[t]); return; }
    }
    if (from?.type === 'V') return;
    const box = $('epreuve');
    $('epreuve-nom').textContent = NAMES[t];
    box.className = ''; void box.offsetWidth; box.className = 'anime';
    clearTimeout(enter.t); enter.t = setTimeout(() => { if (!jingle) box.className = ''; courage(); }, 1700);
  }
  // La toute première épreuve a aussi son lancement
  function first() { const t = family(slides[0]); if (NAMES[t] && !jingle && BQ_LANCEMENTS.has(t) && BQ_LANCEMENTS.on()) playLaunch(t, NAMES[t]); }
  async function opening() {
    const rec = await BQ_DB.getMedia('__jingle_debut__').catch(() => null);
    if (rec?.blob) await playJingle(rec, 'GÉNÉRIQUE');
  }
  /* ── Un mot d'encouragement pour l'équipe à la traîne, sans toucher aux points ni dire qu'elle est dernière ── */
  let lastCheer = '';
  function courage(asked) {
    const rank = [...state.teams].sort((a, b) => state[a] - state[b]), low = rank[0];
    // Tout seul : seulement si une équipe est vraiment à la traîne
    if (!asked && (window.BQ_PHONE?.courage === false || state[rank[1]] === state[low] || state[rank.at(-1)] - state[low] < 4)) return;
    const list = BQ_GAGES.courage.filter(x => x !== lastCheer);
    lastCheer = list[Math.floor(Math.random() * list.length)];
    const box = $('courage');
    box.className = 'on ' + low + ' sauce-bg'; box.textContent = lastCheer.replace('{e}', 'Équipe ' + BQ_TEAMS.name(low));
    clearTimeout(courage.t); courage.t = setTimeout(() => { box.className = low + ' sauce-bg'; }, 6000);
  }

  // Pendant la vidéo d'une épreuve, « suivant » la passe sans changer de question
  window.addEventListener('keyup', e => {
    if (!jingle) return;
    e.stopPropagation();
    if ([39, 32, 27, 13].includes(e.keyCode)) endJingle();
  }, true);

  /* ── Voile sur l'écran : pause, noir, message, gage ── */
  let veil = null; // { kind, text, team }
  function setVeil(v) {
    veil = v;
    const box = $('voile');
    box.className = v ? 'on ' + v.kind : '';
    box.replaceChildren();
    if (v?.kind === 'pause') box.append(el('div', 'voile-titre', 'PETITE PAUSE'), el('div', 'voile-texte', 'On revient tout de suite'));
    if (v?.kind === 'message') box.append(el('div', 'voile-carte', v.text));
    if (v?.kind === 'gage') {
      const c = el('div', 'voile-carte'); c.append(el('div', 'voile-gage', 'GAGE'));
      if (v.team) c.append(el('div', 'voile-equipe sauce-bg ' + v.team, BQ_TEAMS.name(v.team)));
      c.append(el('div', '', v.text)); box.append(c);
    }
    if (v?.kind === 'pause' || v?.kind === 'noir') document.querySelectorAll('video, audio').forEach(m => { if (!m.paused) { m.pause(); m.dataset.pause = '1'; } });
    else document.querySelectorAll('[data-pause]').forEach(m => { delete m.dataset.pause; m.play().catch(() => {}); });
  }

  /* ── Écran des vainqueurs ── */
  let podiumOn = false;
  function podium(on) {
    if (on === podiumOn) return;
    podiumOn = on;
    const box = $('podium');
    box.className = on ? 'on' : '';
    if (!on) { arreterParticules(); stopVictoryMusic(); return; }
    // En plusieurs veillées, le classement final additionne tout
    const before = BQ_SUITE.before(new URLSearchParams(location.search).get('list')), sum = t => state[t] + (before?.scores[t] || 0);
    const rank = [...state.teams].sort((a, b) => sum(b) - sum(a)), best = sum(rank[0]);
    const first = rank.filter(t => sum(t) === best);
    const win = el('div', 'podium-win');
    first.forEach(t => {
      const c = el('div', 'podium-equipe ' + t);
      c.append(el('div', 'podium-nom', BQ_TEAMS.caps(t)));
      const f = window.BQ_PHONE?.faces(t); if (f) c.append(f);
      win.append(c);
    });
    const rest = el('div', 'podium-reste');
    rank.filter(t => !first.includes(t)).forEach((t, i) => rest.append(el('span', 'sauce-bg ' + t, `${first.length + i + 1}. ${BQ_TEAMS.name(t)}, ${sum(t)}`)));
    const all = first.length === state.teams.length;
    box.replaceChildren(el('div', 'podium-titre', all ? 'ÉGALITÉ PARFAITE' : first.length > 1 ? 'VAINQUEURS EX ÆQUO' : 'LES VAINQUEURS'), win,
      el('div', 'podium-score', best + (best > 1 ? ' miams' : ' miam')), rest, before ? el('div', 'podium-aide', `Total de ${before.count + 1} veillées`) : '', el('div', 'podium-aide', 'Échap : revenir au jeu'));
    lancerParticules([...first.map(t => BQ_TEAMS.get(t).color), '#FFFFFF', '#EDD400']);
    startVictoryMusic();
  }
  window.addEventListener('keyup', e => {
    if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (podiumOn) { e.stopPropagation(); if ([86, 27, 37, 32].includes(e.keyCode)) podium(false); }
    else if (veil && e.keyCode === 27) { e.stopPropagation(); setVeil(null); }
    else if (e.keyCode === 86 && !$('tel-panel').classList.contains('lobby')) podium(true);
  }, true);

  /* ── Fausse publicité ── */
  async function pub(s) {
    $('screen').classList.add('pub-mode');
    const box = el('div', 'pub-carte');
    box.append(el('div', 'pub-tag', 'PUBLICITÉ'), el('div', 'pub-marque', s.brand || ''), el('div', 'pub-slogan', s.slogan || ''));
    if (s.mediaName) {
      const url = await resolveURL(s.mediaName), video = /\.(mp4|webm|mov)$/i.test(s.mediaName);
      if (url) { const m = el(video ? 'video' : 'img', 'pub-media'); m.src = url; if (video) m.autoplay = true; else m.alt = ''; box.append(m); }
    } else if (s.emoji) box.append(el('div', 'pub-emoji', s.emoji));
    box.append(el('div', 'pub-mention', s.small || ''));
    $('custom-display').replaceChildren(box);
    $('custom-display').style.display = 'block';
  }

  /* ── Questions déjà jouées : la composition suivante les évite ── */
  function played(ids) {
    ids = (ids || []).filter(Boolean);
    if (!ids.length) return;
    let p = {}; try { p = JSON.parse(localStorage.bq_played || '{}'); } catch (_) {}
    ids.forEach(id => { p[id] = Date.now(); });
    localStorage.bq_played = JSON.stringify(p);
    // Et dans la mémoire du groupe pour qui la partie a été préparée
    try {
      const id = JSON.parse(localStorage.bq_qlists || '[]').find(l => l.id === new URLSearchParams(location.search).get('list'))?.group, all = JSON.parse(localStorage.bq_groups || '[]'), g = id && all.find(x => x.id === id);
      if (g) { g.played ||= {}; ids.forEach(q => { g.played[q] = Date.now(); }); localStorage.bq_groups = JSON.stringify(all); }
    } catch (_) {}
  }
  function shown(s) { if (s?.type !== 'B') played(s?.qids); preloadNext(); }

  /* ── « Le savais-tu ? », une phrase sous la bonne réponse ── */
  let savaisTimer = 0;
  function savais(text) {
    const box = $('savais');
    clearTimeout(savaisTimer); box.className = '';
    if (!text || localStorage.bq_savais === '0') return;
    box.replaceChildren(el('b', '', 'Le savais-tu ?'), el('span', '', text));
    savaisTimer = setTimeout(() => { box.className = 'on'; }, 900);
  }

  /* ── Chargement en avance ── */
  const loaded = new Map();
  const files = s => [s?.mediaName, s?.cand1Photo, s?.cand2Photo].filter(Boolean);
  function load(name) {
    if (!loaded.has(name)) loaded.set(name, (async () => {
      const rec = await BQ_DB.getMedia(name).catch(() => null);
      if (rec?.blob) return true;
      const r = await fetch(await BQ_DB.mediaURL(name));
      if (!r.ok) throw new Error(name);
      await r.blob();
      return true;
    })().catch(() => { loaded.delete(name); return false; }));
    return loaded.get(name);
  }
  function preloadNext() { slides.slice(state.idx + 1, state.idx + 4).flatMap(files).forEach(load); }
  async function preload(progress) {
    const all = [...new Set(slides.flatMap(files))]; let done = 0; const missing = [];
    const todo = [...all];
    progress(0, all.length, missing);
    await Promise.all([1, 2, 3, 4].map(async () => {
      while (todo.length) { const n = todo.shift(); if (!await load(n)) missing.push(n); progress(++done, all.length, missing); }
    }));
  }

  /* ── Plein écran : le navigateur exige un clic ou une touche sur l'ordinateur ── */
  let wantFull = false;
  function full() {
    wantFull = false;
    if (document.fullscreenElement || !document.documentElement.requestFullscreen) return;
    document.documentElement.requestFullscreen().catch(() => {});
  }
  function fullSoon() { if (navigator.userActivation?.isActive) full(); else wantFull = true; }
  ['pointerup', 'keydown'].forEach(n => window.addEventListener(n, e => { if (wantFull && e.key !== 'Escape') full(); }, true));

  /* ── Vidéoprojecteur et 4K : tout est agrandi dans la même proportion ── */
  function fit() {
    const k = Math.max(1, Math.min(innerWidth / 1920, innerHeight / 1080));
    document.documentElement.style.zoom = k > 1.02 ? k : '';
    document.documentElement.style.setProperty('--k', k > 1.02 ? k : 1);
  }
  addEventListener('resize', fit); fit();
  if (localStorage.bq_lisible === '1') document.documentElement.classList.add('lisible');
  if (localStorage.bq_gros === '1') document.documentElement.classList.add('gros');

  return { volume: () => vol, setVolume, sound, enter, opening, podium, pub, played, shown, savais, courage, preload, fullSoon, setVeil,
           get veil() { return veil; }, get jingle() { return jingle?.name || ''; }, get busy() { return !!pending || $('epreuve').className === 'anime'; }, get podiumOn() { return podiumOn; }, endJingle, first };
})();
