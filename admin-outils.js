/* Outils de l'administration : annulation, corbeille, dossiers, sélection multiple, vérification, sauvegarde automatique
   et lien avec le téléphone. Chargé avant le script de admin.html : rien ne s'exécute ici avant l'ouverture de la page. */
const byId = id => document.getElementById(id);
const mk = (tag, attrs = {}, ...kids) => { const e = Object.assign(document.createElement(tag), attrs); e.append(...kids.filter(k => k != null)); return e; };
const RED = '#CC0000', GREEN = '#059669', BLUE = '#2563eb';

// Durée moyenne d'un slide, en secondes, animation comprise
const SECONDS = { NI: 50, NT: 40, NB: 50, NP: 40, AD: 240, V: 30, C: 90, T: 120, N: 45, S: 30, I: 35, M: 60, L: 270, A: 90, B: 360, G: 60, P: 30 };
function duration(types) {
  const m = Math.round(types.reduce((n, t) => n + (SECONDS[t] || 40), 0) / 60);
  return m < 60 ? `environ ${Math.max(1, m)} min` : `environ ${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

/* ─── Annuler ───────────────────────────────────────────────────────── */
const undo = { list: null, now: '', stack: [], busy: Promise.resolve() };
const readList = async id => (await BQ_DB.getSlides()).filter(s => s.listId === id);

// Après chaque affichage de la liste : si le contenu enregistré a changé, l'ancien devient annulable.
function watchChanges() {
  undo.busy = undo.busy.then(async () => {
    const id = currentListId, json = JSON.stringify(await readList(id));
    if (id !== currentListId) return;
    if (undo.list !== id) Object.assign(undo, { list: id, now: json, stack: [] });
    else if (json !== undo.now) { undo.stack.push(undo.now); if (undo.stack.length > 50) undo.stack.shift(); undo.now = json; autosaveSoon(); }
    byId('undo-btn').disabled = !undo.stack.length;
  }).catch(() => {});
}
async function undoChange() {
  await undo.busy;
  if (!undo.stack.length || undo.list !== currentListId) return;
  const old = JSON.parse(undo.stack.pop()), keep = new Set(old.map(s => s.id));
  for (const s of await readList(currentListId)) if (!keep.has(s.id)) await BQ_DB.delSlide(s.id);
  for (const s of old) await BQ_DB.putSlide(s);
  undo.now = JSON.stringify(await readList(currentListId));
  await loadAll();
  autosaveSoon();
  toast('Modification annulée', BLUE);
}
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); undoChange(); }
});

/* ─── Parties : dossiers et corbeille ───────────────────────────────── */
const TRASH_DAYS = 30;
function getTrash() { try { return JSON.parse(localStorage.bq_trash || '[]'); } catch (_) { return []; } }
const setTrash = t => { localStorage.bq_trash = JSON.stringify(t); };

async function deleteQList(id) {
  const lists = getQLists(), l = lists.find(x => x.id === id);
  if (!l) return;
  setTrash([{ list: l, at: Date.now() }, ...getTrash()]);
  saveQLists(lists.filter(x => x.id !== id));
  if (currentListId === id) {
    const rest = getQLists();
    if (rest.length) { setActiveListId(rest[0].id); currentListId = rest[0].id; } else ensureList();
    clearEditor(); updateListHeader(); loadAll();
  }
  renderListsModal();
  toast('Partie mise à la corbeille', BLUE);
}
function restoreList(id) {
  const t = getTrash(), x = t.find(e => e.list.id === id);
  if (!x) return;
  setTrash(t.filter(e => e !== x));
  saveQLists([...getQLists().filter(l => l.id !== id), x.list]);
  renderListsModal();
  toast('Partie récupérée', GREEN);
}
async function destroyList(id) {
  for (const s of await readList(id)) await BQ_DB.delSlide(s.id);
  localStorage.bq_bdm_lists = JSON.stringify(loadBDMData().filter(l => l.partyId !== id));
  setTrash(getTrash().filter(e => e.list.id !== id));
}
async function emptyTrash() {
  if (!confirm('Supprimer définitivement les parties de la corbeille ?')) return;
  for (const e of getTrash()) await destroyList(e.list.id);
  renderListsModal();
}
async function purgeTrash() { for (const e of getTrash()) if (Date.now() - e.at > TRASH_DAYS * 864e5) await destroyList(e.list.id); }

function moveToFolder(id) {
  const lists = getQLists(), l = lists.find(x => x.id === id), known = [...new Set(lists.map(x => x.folder).filter(Boolean))];
  const name = prompt('Dossier de cette partie (laissez vide pour l\'en sortir)' + (known.length ? '\nDossiers existants : ' + known.join(', ') : ''), l.folder || '');
  if (name === null) return;
  l.folder = name.trim().slice(0, 40);
  saveQLists(lists); renderListsModal();
}
function renderListsModal() {
  const lists = getQLists(), ul = byId('qlists-ul'), trash = getTrash();
  const small = (text, onclick, cls = 'btn-gray', title = '') => mk('button', { className: `btn ${cls} btn-small`, textContent: text, onclick, title });
  const row = l => {
    const on = l.id === currentListId;
    const d = mk('div', { className: 'row' }, mk('div', { className: 'txt' }, mk('div', { className: 'main', textContent: l.name || '(sans nom)' })),
      on ? mk('span', { className: 'bqp-note', textContent: 'ouverte' }) : small('Ouvrir', () => switchList(l.id), 'btn-yellow'),
      small('Renommer', () => renameQList(l.id)), small('📁', () => moveToFolder(l.id), 'btn-gray', 'Ranger dans un dossier'), small('🗑', () => deleteQList(l.id), 'btn-gray', 'Mettre à la corbeille'));
    if (on) d.style.outline = '2px solid #EDD400';
    return d;
  };
  const out = [], folders = [...new Set(lists.map(l => l.folder).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
  folders.forEach(f => {
    const inside = lists.filter(l => l.folder === f);
    const det = mk('details', { open: inside.some(l => l.id === currentListId) || folders.length < 4 }, mk('summary', { textContent: `📁 ${f} (${inside.length})` }), ...inside.map(row));
    out.push(det);
  });
  if (folders.length) out.push(mk('span', { className: 'bqp-label', textContent: 'Sans dossier' }));
  out.push(...lists.filter(l => !l.folder).map(row));
  if (!lists.length) out.push(mk('p', { className: 'bqp-note', textContent: 'Aucune partie.' }));
  if (trash.length) {
    out.push(mk('details', {}, mk('summary', { textContent: `🗑 Corbeille (${trash.length})` }),
      mk('p', { className: 'bqp-note', textContent: `Les parties y restent ${TRASH_DAYS} jours.` }),
      ...trash.map(e => mk('div', { className: 'row' }, mk('div', { className: 'txt' }, mk('div', { className: 'main', textContent: e.list.name || '(sans nom)' }), mk('div', { className: 'sub', textContent: 'Supprimée le ' + new Date(e.at).toLocaleDateString('fr-FR') })), small('Récupérer', () => restoreList(e.list.id), 'btn-yellow'))),
      small('Vider la corbeille', emptyTrash, 'btn-red')));
  }
  ul.replaceChildren(...out);
}

/* ─── Public de la partie ────────────────────────────────────────────── */
// La partie ouverte décide du public : la banque et les remplacements suivent
function usePublic(id) {
  const l = getQLists().find(x => x.id === id);
  // Les parties d'avant les modes Colo et Adultes étaient tous publics
  BQ_BANK.public = l?.public || (l?.name ? 'tous' : localStorage.bq_public || 'colo');
  BQ_BANK.age = l?.age || 0;
  BQ_BANK.group = l?.group && BQ_BANK.groups().some(g => g.id === l.group) ? l.group : '';
}

/* ─── Remplacer une question par une autre du même type ─────────────── */
const SWAPPABLE = ['N', 'S', 'I', 'M', 'L', 'A', 'T', 'C', 'G', 'P'];
const canSwap = s => SWAPPABLE.includes(s.type) && !(s.type === 'C' && s.candSource === 'telephones');
const usedHere = () => new Set(slides.flatMap(s => s.qids || []));
const serieOf = s => BQ_BANK.all('S', true).find(q => (s.qids || []).includes(q.id))?.theme || (s.question || '').split(' : ')[0];

function swapped(s, qs) {
  return { id: s.id, listId: s.listId, order: s.order, type: s.type, ...(s.candSource && { candSource: s.candSource }), ...BQ_BANK.toSlideData(s.type, qs) };
}
// Rend les slides modifiés, ou null s'il n'y a plus d'exemple
function drawSwap(s) {
  const used = usedHere();
  if (s.type === 'S') {
    const theme = serieOf(s), more = BQ_BANK.pickSerie(1, [], used, theme)[0];
    if (more?.theme === theme) return [swapped(s, [more])];
    // Série épuisée : les questions d'un même couple se jouent à la suite, on les change donc toutes
    const block = slides.filter(x => x.type === 'S' && serieOf(x) === theme), qs = BQ_BANK.pickSerie(block.length, [], used);
    return qs.length < block.length ? null : block.map((x, i) => swapped(x, [qs[i]]));
  }
  const n = BQ_BANK.perSlide(s.type), qs = s.type === 'L' ? BQ_BANK.pickMenus([], used) : BQ_BANK.pick(BQ_BANK.codeOf(s), n, [], used);
  return qs.length < n ? null : [swapped(s, qs)];
}
async function swapMany(ids) {
  try { await BQ_BANK.load(); } catch (e) { toast('La banque de questions ne se charge pas : ' + e.message, RED); return []; }
  usePublic(currentListId);
  const done = new Map(); let failed = 0;
  for (const id of ids) {
    if (done.has(id)) continue;
    const s = slides.find(x => x.id === id); if (!s || !canSwap(s)) { failed++; continue; }
    const out = drawSwap(s); if (!out) { failed++; continue; }
    for (const x of out) { done.set(x.id, x); slides[slides.findIndex(y => y.id === x.id)] = x; await BQ_DB.putSlide(x); }
  }
  await loadAll();
  if (failed) toast(failed > 1 ? `${failed} slides n'ont pas pu être remplacés` : 'Pas d\'autre exemple disponible ici', RED);
  else toast(done.size > 1 ? `${done.size} slides remplacés` : 'Question remplacée', GREEN);
  return [...done.values()];
}
const swapSlide = id => swapMany([id]);

/* ─── Sélection multiple ────────────────────────────────────────────── */
const multi = { on: false, sel: new Set() };
function multiMode(on = !multi.on) { multi.on = on; multi.sel.clear(); renderList(); }
function multiToggle(id) { multi.sel.has(id) ? multi.sel.delete(id) : multi.sel.add(id); renderList(); }
function renderMulti() {
  byId('multi-btn').textContent = multi.on ? 'Terminer' : 'Sélectionner';
  const bar = byId('multi-bar'); bar.style.display = multi.on ? 'flex' : 'none';
  if (!multi.on) return;
  [...multi.sel].forEach(id => { if (!slides.some(s => s.id === id)) multi.sel.delete(id); });
  const n = multi.sel.size, ids = () => slides.filter(s => multi.sel.has(s.id)).map(s => s.id);
  const b = (text, onclick, off = !n) => mk('button', { className: 'btn btn-gray btn-small', textContent: text, onclick, disabled: off });
  bar.replaceChildren(mk('span', { textContent: n ? `${n} sélectionné${n > 1 ? 's' : ''}` : 'Cochez des slides' }),
    b(n === slides.length && n ? 'Aucun' : 'Tous', () => { const all = n !== slides.length; multi.sel = new Set(all ? slides.map(s => s.id) : []); renderList(); }, !slides.length),
    b('↻ Remplacer', () => swapMany(ids())), b('▲ Au début', () => multiPlace(ids(), true)), b('▼ À la fin', () => multiPlace(ids(), false)),
    b('Copier vers…', () => multiCopy(ids(), false)), b('Déplacer vers…', () => multiCopy(ids(), true)), b('✕ Supprimer', () => multiDelete(ids())));
}
async function reorder(list) { for (const [i, s] of list.entries()) { s.order = i; await BQ_DB.putSlide(s); } }
async function multiPlace(ids, first) {
  const a = slides.filter(s => ids.includes(s.id)), rest = slides.filter(s => !ids.includes(s.id));
  await reorder(first ? [...a, ...rest] : [...rest, ...a]); await loadAll();
}
async function multiDelete(ids) {
  for (const id of ids) await BQ_DB.delSlide(id);
  await reorder(slides.filter(s => !ids.includes(s.id)));
  await loadAll(); toast(`${ids.length} slide${ids.length > 1 ? 's' : ''} supprimé${ids.length > 1 ? 's' : ''}. « Annuler » pour revenir en arrière.`, BLUE);
}
function multiCopy(ids, move) {
  const others = getQLists().filter(l => l.id !== currentListId);
  if (!others.length) { toast('Il n\'y a pas d\'autre partie.', RED); return; }
  openTool(move ? 'Déplacer vers' : 'Copier vers', others.map(l => mk('button', { className: 'btn btn-gray', style: 'display:block;width:100%;margin-bottom:8px;text-align:left', textContent: l.name || '(sans nom)', onclick: async () => {
    const at = (await readList(l.id)).length;
    for (const [i, id] of ids.entries()) await BQ_DB.putSlide({ ...JSON.parse(JSON.stringify(slides.find(s => s.id === id))), id: BQ_DB.uuid(), listId: l.id, order: at + i });
    byId('tool-modal').classList.remove('open');
    if (move) await multiDelete(ids);
    toast(`${ids.length} slide${ids.length > 1 ? 's' : ''} ${move ? 'déplacé' : 'copié'}${ids.length > 1 ? 's' : ''} vers « ${l.name || 'sans nom'} »`, GREEN);
  } })));
}

/* ─── Fenêtre commune ───────────────────────────────────────────────── */
function openTool(title, body, foot = [], wide = false) {
  byId('tool-title').textContent = title;
  byId('tool-body').replaceChildren(...body);
  byId('tool-foot').replaceChildren(...foot); byId('tool-foot').style.display = foot.length ? '' : 'none';
  byId('tool-box').classList.toggle('small', !wide);
  byId('tool-modal').classList.add('open');
}

/* ─── Vérifications ─────────────────────────────────────────────────── */
const txt = v => (v || '').trim();
async function mediaMissing(name) {
  if ((await BQ_DB.getMedia(name))?.blob) return false;
  try { return !(await fetch(await BQ_DB.mediaURL(name), { method: 'HEAD' })).ok; } catch (_) { return true; }
}
// Ce qui gênerait la partie : [{ id, text }]
async function partyProblems() {
  const out = [], add = (s, i, text) => out.push({ id: s.id, text: `${i + 1}. ${TYPES[s.type]?.label || s.type} : ${text}` });
  const known = new Map(), party = getQLists().find(l => l.id === currentListId), bdm = loadBDMData().find(l => l.id === (party?.bdmId || getActiveBDMId()));
  for (const [i, s] of slides.entries()) {
    if (party?.public && !BQ_BANK.suits(s.public || '', party.public) && s.public !== 'colo') add(s, i, `cette question n'est pas prévue pour le mode ${BQ_BANK.PUBLICS[party.public].name}`);
    if (party?.public && s.type === 'B' && bdm?.questions?.some(q => q.public && q.public !== 'colo' && !BQ_BANK.suits(q.public, party.public))) add(s, i, `des questions du Burger de la mort ne sont pas prévues pour le mode ${BQ_BANK.PUBLICS[party.public].name}`);
    if (s.type === 'N' && s.variant === 'image' && !s.mediaName) add(s, i, 'il manque l\'image mystère');
    if (s.type === 'N' && s.variant === 'photos' && ['A', 'B', 'C', 'D'].some(l => !txt(s['pic' + l]))) add(s, i, 'il manque une des quatre images');
    if (s.type === 'N' && s.variant === 'blind' && !s.mediaName && !s.air) add(s, i, 'il manque le son du blind test');
    if (s.type === 'N') {
      if (!txt(s.question)) add(s, i, 'la question est vide');
      if (['A', 'B', 'C', 'D'].some(l => !txt(s['answer' + l]))) add(s, i, 'il manque une des quatre réponses');
      if (!s.correctAnswer) add(s, i, 'la bonne réponse n\'est pas indiquée');
    } else if (s.type === 'S') { if (!txt(s.question)) add(s, i, 'la question est vide'); if (!txt(s.answer)) add(s, i, 'il manque la réponse'); }
    else if (s.type === 'L') {
      const n = [1, 2, 3].filter(k => txt(s['item' + k])); if (!n.length) add(s, i, 'aucun menu');
      n.forEach(k => { const q = s[`item${k}Questions`] || []; if (!q.length) add(s, i, `« ${s['item' + k]} » n'a pas de question`); else if (q.some(x => !txt(x.q) || !txt(x.a))) add(s, i, `« ${s['item' + k]} » a une question ou une réponse vide`); });
    } else if (s.type === 'I') { if (!s.mediaName) add(s, i, 'il manque l\'image'); if (!txt(s.hostNote)) add(s, i, 'la réponse pour l\'animateur est vide'); }
    else if (s.type === 'M') { if (!txt(s.question) && !txt(s.answer)) add(s, i, 'le menu est vide'); }
    else if (s.type === 'A') { if (!txt(s.title) && !txt(s.answer)) add(s, i, 'l\'addition est vide'); }
    else if (s.type === 'V') { if (!s.mediaName) add(s, i, 'il manque la vidéo'); }
    else if (s.type === 'C' && s.candSource !== 'telephones') { if (!txt(s.cand1Name) && !txt(s.cand2Name)) add(s, i, 'aucun prénom'); }
    else if (s.type === 'P') { if (!txt(s.brand) && !txt(s.slogan)) add(s, i, 'la publicité est vide'); }
    else if (s.type === 'B') {
      const id = getQLists().find(l => l.id === currentListId)?.bdmId || getActiveBDMId(), l = loadBDMData().find(x => x.id === id), n = (l?.questions || []).filter(q => txt(q.text)).length;
      if (!l) add(s, i, 'aucune liste de questions n\'est active'); else if (n < 10) add(s, i, `la liste « ${l.name} » n'a que ${n} question${n > 1 ? 's' : ''} sur 10`);
    }
    if (party?.public === 'colo' && s.note) BQ_CONTROLE.kind(s.note, slides.flatMap(x => [x.cand1Name, x.cand2Name])).forEach(t => add(s, i, 'votre note : ' + t));
    BQ_CONTROLE.question(s, s.type, party?.public).forEach(t => add(s, i, t));
    if (s.type === 'B') (bdm?.questions || []).flatMap(q => BQ_CONTROLE.question(q, 'B', party?.public)).forEach(t => add(s, i, t));
    for (const m of [s.mediaName, s.cand1Photo, s.cand2Photo].filter(Boolean)) {
      if (!known.has(m)) known.set(m, await mediaMissing(m));
      if (known.get(m)) add(s, i, `le fichier « ${m} » est introuvable`);
    }
  }
  return out;
}
const problemRows = list => list.map(p => mk('button', { className: 'row', style: 'width:100%;border:0;color:#eee;text-align:left;font:inherit;cursor:pointer', onclick: () => { byId('tool-modal').classList.remove('open'); selectSlide(p.id); document.querySelector(`.slide-item[data-id="${p.id}"]`)?.scrollIntoView({ block: 'center' }); } }, '⚠️ ' + p.text));

async function readyToPlay() {
  if (!slides.length) { toast('Cette partie est vide.', RED); return false; }
  byId('play-btn').disabled = true;
  let list = [];
  try { list = await partyProblems(); } finally { byId('play-btn').disabled = false; }
  if (!list.length) return true;
  openTool('À corriger avant de jouer', [mk('p', { className: 'bqp-note', style: 'margin-bottom:12px', textContent: 'Cliquez sur une ligne pour ouvrir le slide.' }), ...problemRows(list)],
    [mk('span', { className: 'grow' }), mk('button', { className: 'btn btn-green', textContent: 'Jouer quand même', onclick: () => { byId('tool-modal').classList.remove('open'); playCurrentList(true); } })]);
  return false;
}

const withTimeout = (p, ms, value) => Promise.race([p, new Promise(r => setTimeout(() => r(value), ms))]);
function canPlay(name) {
  return withTimeout((async () => {
    const url = await BQ_DB.mediaURL(name), m = document.createElement(/\.(mp3|wav|ogg|m4a)$/i.test(name) ? 'audio' : 'video');
    return new Promise(r => { m.onloadeddata = () => r(true); m.onerror = () => r(false); m.preload = 'auto'; m.muted = true; m.src = url; });
  })(), 15000, false);
}
async function openCheck() {
  const line = label => { const s = mk('span', { textContent: '…', style: 'width:26px;text-align:center' }), t = mk('div', { className: 'main', textContent: label }), d = mk('div', { className: 'sub' });
    return { el: mk('div', { className: 'row' }, s, mk('div', { className: 'txt' }, t, d)), set: (ok, more = '') => { s.textContent = ok === true ? '✅' : ok === null ? '➖' : '❌'; d.textContent = more; d.style.whiteSpace = 'normal'; } }; };
  const L = { party: line('Questions et réponses de la partie'), media: line('Vidéos et sons'), net: line('Internet et liaison avec les téléphones'), host: line('Votre téléphone de meneur'), off: line('Jeu disponible sans internet'), space: line('Place sur cet ordinateur') };
  const problems = mk('div');
  const sound = mk('div', { className: 'row' }, mk('span', { textContent: '🔊', style: 'width:26px;text-align:center' }), mk('div', { className: 'txt' }, mk('div', { className: 'main', textContent: 'Le son sort-il des bonnes enceintes ?' })),
    mk('button', { className: 'btn btn-gray btn-small', textContent: 'Essayer', onclick: () => BQ_SONS.jingle('bravo') }));
  openTool('Vérifier avant la soirée', [...Object.values(L).map(x => x.el), sound, problems], [mk('span', { className: 'grow' }), mk('button', { className: 'btn btn-yellow', textContent: 'Recommencer', onclick: openCheck })]);
  await Promise.all([
    (async () => { if (!slides.length) return L.party.set(false, 'La partie ouverte est vide.'); const p = await partyProblems(); L.party.set(!p.length, p.length ? `${p.length} point${p.length > 1 ? 's' : ''} à corriger, listé${p.length > 1 ? 's' : ''} plus bas` : `${slides.length} slides, ${duration(slides.map(s => s.type))}`); problems.replaceChildren(...problemRows(p)); })(),
    (async () => {
      const av = [...new Set(slides.map(s => s.mediaName).filter(n => /\.(mp4|webm|mov|mp3|wav|ogg|m4a)$/i.test(n || '')))], bad = [];
      for (const n of av) if (!await canPlay(n)) bad.push(n);
      L.media.set(av.length ? !bad.length : null, bad.length ? 'Ne se lisent pas : ' + bad.join(', ') : av.length ? `${av.length} fichier${av.length > 1 ? 's' : ''} lu${av.length > 1 ? 's' : ''} sans problème` : 'Aucune vidéo dans cette partie');
    })(),
    (async () => {
      if (!BQ_LIVE.enabled) return L.net.set(false, 'La base en ligne n\'est pas configurée.');
      let link, t = performance.now();
      const ok = await withTimeout(new Promise(r => { link = BQ_LIVE.join('bq-test-' + BQ_LIVE.newSecret(), {}, x => x && r(true)); }), 8000, false);
      link?.leave();
      L.net.set(ok, ok ? `Connecté en ${Math.round(performance.now() - t)} ms` : 'Pas de réponse : les buzzers et la régie ne marcheront pas.');
    })(),
    (async () => {
      let s = null; try { s = JSON.parse(localStorage.bq_session || 'null'); } catch (_) {}
      if (!s?.secret) return L.host.set(null, 'Pas encore associé. Le QR code apparaît à l\'ouverture d\'une partie.');
      let link; const ok = await withTimeout(new Promise(r => { link = BQ_LIVE.join(BQ_LIVE.host(s.secret), { hello: () => r(true), refresh: () => r(true) }); }), 10000, false);
      link?.leave(); L.host.set(ok || null, ok ? 'La régie répond.' : 'Ouvrez la régie sur votre téléphone, puis recommencez.');
    })(),
    (async () => {
      const keys = 'caches' in window ? await caches.keys() : [], c = keys.find(k => k.startsWith('bq-')), hit = c && await (await caches.open(c)).match('burgerquizz.html', { ignoreSearch: true });
      L.off.set(hit ? true : null, hit ? BQ_LIVE.local ? 'Tout passe par le Wi-Fi local, téléphones compris.' : 'Le jeu s\'ouvre même sans connexion. Pour les téléphones aussi, il faut le programme « Burger Quiz sans internet » (voir le guide).' : 'Laissez cette page ouverte une minute avec internet, puis recommencez.');
    })(),
    (async () => { const e = await navigator.storage?.estimate?.(); if (!e?.quota) return L.space.set(null, 'Information non disponible'); const free = (e.quota - e.usage) / 1e6; await navigator.storage.persist?.(); L.space.set(free > 200, `${Math.round(e.usage / 1e6)} Mo utilisés`); })(),
  ]);
}

/* ─── Sauvegarde automatique en ligne ───────────────────────────────── */
const auto = { t: 0, running: false, again: false };
// Écrit sans passer par saveQLists, qui relancerait une sauvegarde
function noteSaved(id, at) {
  const lists = getQLists(), l = lists.find(x => x.id === id); if (!l) return;
  l.cloudAt = at; localStorage.bq_qlists = JSON.stringify(lists); autoStatus('ok');
}
function autoStatus(kind, text) {
  const b = byId('cloud-btn'); if (!b) return;
  b.textContent = { ok: '☁ Enregistré', busy: '☁ Envoi…', ko: '☁ Non enregistré' }[kind] || '☁ En ligne';
  b.title = text || '';
}
function autosaveSoon() { clearTimeout(auto.t); auto.t = setTimeout(autosave, 4000); }
async function autosave() {
  if (typeof cloudAdmin === 'undefined' || !cloudAdmin || localStorage.bq_autosave === '0' || !currentListId) return;
  if (auto.running) { auto.again = true; return; }
  const l = getQLists().find(x => x.id === currentListId);
  if (!l?.name || !slides.length) return;
  auto.running = true; autoStatus('busy');
  try {
    const cur = (await BQ_CLOUD.listAll()).find(p => p.id === l.id);
    // Une version en ligne que ce navigateur ne connaît pas : on ne l'écrase jamais tout seul
    if (cur && cur.updated_at !== l.cloudAt) { autoStatus('ko', 'Cette partie a été modifiée ailleurs. Ouvrez « En ligne » pour choisir la bonne version.'); toast('Partie modifiée ailleurs : ouvrez « En ligne » pour choisir la version à garder.', RED); return; }
    const { tooBig, updatedAt } = await BQ_CLOUD.saveParty(l, !!cur?.published);
    noteSaved(l.id, updatedAt);
    if (tooBig.length) autoStatus('ok', 'Trop lourds pour la base : ' + tooBig.join(', '));
  } catch (e) { autoStatus('ko', e.message); }
  finally { auto.running = false; if (auto.again) { auto.again = false; autosaveSoon(); } }
}

/* ─── Sons et vidéos personnels ─────────────────────────────────────── */
const JINGLE_SLOTS = [['debut', 'Générique du début'], ['T', 'Toss'], ['N', 'Nuggets'], ['S', 'Sel ou Poivre'], ['L', 'Menus'], ['I', 'Images'], ['A', 'Addition'], ['B', 'Burger de la mort'], ['G', 'Cadeau']];
async function loadCustomMedia() {
  byId('set-lisible').checked = localStorage.bq_lisible === '1';
  byId('set-lancements').checked = localStorage.bq_lancements !== '0';
  const row = async (key, label, accept, test, own) => {
    const rec = await BQ_DB.getMedia(key), file = mk('input', { type: 'file', accept, hidden: true });
    file.onchange = async () => { const f = file.files[0]; if (!f) return; await BQ_DB.putMedia(key, f); autosaveSoon(); await loadCustomMedia(); toast('Fichier ajouté', GREEN); };
    const b = (text, onclick) => mk('button', { className: 'btn btn-gray btn-small', textContent: text, onclick });
    return mk('div', { className: 'row' }, mk('div', { className: 'txt' }, mk('div', { className: 'main', textContent: label }), mk('div', { className: 'sub', textContent: rec?.blob ? rec.blob.name || 'Votre fichier' : own || (test ? 'Son du site' : 'Animation') })),
      test || rec?.blob ? b('▶', () => { if (rec?.blob) preview(rec.blob); else test(); }) : null, b(rec?.blob ? 'Changer' : 'Ajouter', () => file.click()),
      rec?.blob ? b('✕', async () => { await BQ_DB.delMedia(key); autosaveSoon(); loadCustomMedia(); }) : null, file);
  };
  byId('set-jingles').replaceChildren(...await Promise.all(JINGLE_SLOTS.map(([k, l]) => row(`__jingle_${k}__`, l, 'video/*', BQ_LANCEMENTS.has(k) && (() => previewLaunch(k, l)), BQ_LANCEMENTS.has(k) && 'Lancement du site'))));
  byId('set-sounds').replaceChildren(...await Promise.all(Object.entries(BQ_SONS.JINGLES).map(([k, j]) => row(`__son_${k}__`, j.label, 'audio/*', () => BQ_SONS.jingle(k)))));
}
function previewLaunch(k, label) {
  const canvas = mk('canvas', { style: 'width:100%;aspect-ratio:16/9;background:#000;border-radius:8px' });
  openTool('Lancement : ' + label, [canvas]);
  const stop = BQ_LANCEMENTS.play(canvas, k, 1, () => watch.disconnect()), watch = new MutationObserver(() => { if (!byId('tool-modal').classList.contains('open')) stop(); });
  watch.observe(byId('tool-modal'), { attributes: true });
}
function preview(blob) {
  const url = URL.createObjectURL(blob), m = mk(blob.type.startsWith('video') ? 'video' : 'audio', { src: url, controls: true, autoplay: true, style: 'width:100%' });
  openTool(blob.name || 'Aperçu', [m]);
}

/* ─── Effacer les données des candidats ─────────────────────────────── */
async function forgetCandidates() {
  if (!confirm('Effacer prénoms, âges, métiers et photos des candidats, ainsi que les enfants de vos groupes, dans toutes les parties de ce navigateur ?\nLes téléphones connectés à une partie ouverte sont effacés aussi. Les parties déjà enregistrées en ligne gardent leur copie jusqu\'au prochain enregistrement.')) return;
  const all = await BQ_DB.getSlides(), photos = new Set();
  for (const s of all) {
    if (![1, 2].some(n => s[`cand${n}Name`] || s[`cand${n}Photo`] || s[`cand${n}Job`])) continue;
    for (const n of [1, 2]) { if (s[`cand${n}Photo`]) photos.add(s[`cand${n}Photo`]); for (const k of ['Name', 'Age', 'Job', 'Photo']) delete s[`cand${n}${k}`]; }
    delete s.qids; await BQ_DB.putSlide(s);
  }
  const still = new Set((await BQ_DB.getSlides()).map(s => s.mediaName));
  for (const p of photos) if (!still.has(p)) await BQ_DB.delMedia(p).catch(() => {});
  delete localStorage.bq_buzzer; delete localStorage.bq_invites; delete localStorage.bq_equipes; delete localStorage.bq_macolo;
  BQ_BANK.saveGroups(BQ_BANK.groups().map(({ kids, ...g }) => g));
  let s = null; try { s = JSON.parse(localStorage.bq_session || 'null'); } catch (_) {}
  if (s?.secret && BQ_LIVE.enabled) {
    let link; const ok = await withTimeout(new Promise(r => { link = BQ_LIVE.join(BQ_LIVE.host(s.secret), {}, x => x && r(true)); }), 5000, false);
    if (ok) link.send('cmd', { h: 'admin', c: 'forget' });
    setTimeout(() => link?.leave(), 1000);
  }
  // Rien à annuler ici : les anciennes données ne doivent pas revenir
  undo.list = null;
  await loadAll();
  toast('Données des candidats effacées', GREEN);
}

/* ─── Lien avec le téléphone : répétition et idées de questions ─────── */
const book = { link: null, seen: 0, box: null, done: new Set() };
const bookSecret = () => localStorage.bq_carnet_secret ||= BQ_LIVE.newSecret();
function bookSlides() {
  return slides.map(s => { const { listId, order, cand1Photo, cand2Photo, mediaType, ...x } = s; return x; });
}
function bookBdm() {
  const id = getQLists().find(l => l.id === currentListId)?.bdmId || getActiveBDMId();
  return (loadBDMData().find(l => l.id === id)?.questions || []).filter(q => txt(q.text)).map(q => ({ text: q.text, answer: q.answer }));
}
// Envoi par paquets : un message en direct a une taille limitée
function sendBook() {
  const all = bookSlides(), parts = [[]]; let size = 0;
  for (const s of all) { const n = JSON.stringify(s).length; if (size + n > 50000 && parts.at(-1).length) { parts.push([]); size = 0; } parts.at(-1).push(s); size += n; }
  const at = Date.now();
  parts.forEach((p, i) => setTimeout(() => book.link.send('party', { at, i, n: parts.length, id: currentListId, name: getListName(currentListId) || 'Partie sans nom', slides: p, ...(i === 0 && { bdm: bookBdm() }) }), i * 150));
}
function startBook() {
  if (book.link || !BQ_LIVE.enabled) return;
  const once = async (p, fn) => { if (!p.uid) return; if (!book.done.has(p.uid)) { book.done.add(p.uid); await fn(); } book.link.send('ack', { uid: p.uid }); };
  book.link = BQ_LIVE.join('bq-c-' + bookSecret(), {
    hello: () => { book.seen = Date.now(); bookStatus(); sendBook(); },
    note: p => once(p, async () => {
      const s = (await BQ_DB.getSlides()).find(x => x.id === p.id); if (!s) return;
      s.note = String(p.text || '').slice(0, 600); await BQ_DB.putSlide(s); await loadAll();
    }),
    swap: p => once(p, async () => {
      if (!slides.some(s => s.id === p.id)) return;
      const out = await swapMany([p.id]);
      book.link.send('slides', { slides: bookSlides().filter(s => out.some(o => o.id === s.id)) });
      if (!out.length) book.link.send('slides', { slides: [], none: true });
    }),
    idea: p => once(p, async () => {
      const t = p.q?.type; if (!['N', 'S', 'M', 'A', 'B'].includes(t) || typeof p.q.data !== 'object') return;
      const data = {}; for (const k of ['question', 'answerA', 'answerB', 'answerC', 'answerD', 'correctAnswer', 'answer', 'title', 'hostNote']) if (typeof p.q.data[k] === 'string') data[k] = p.q.data[k].slice(0, 500);
      await storeQuestion({ id: 'P-' + String(p.uid).slice(0, 60), type: t, theme: 'Mes idées', data });
      toast('Une question de votre téléphone est arrivée dans la banque', GREEN);
    }),
  });
}
function bookStatus() { if (book.box) book.box.textContent = Date.now() - book.seen < 60000 ? '✓ Téléphone connecté, la partie est envoyée' : 'En attente de votre téléphone…'; }
function openNotebook() {
  if (!BQ_LIVE.enabled) { toast('La base en ligne n\'est pas configurée.', RED); return; }
  startBook();
  const url = BQ_LIVE.pageUrl('carnet.html') + '#' + bookSecret(), q = qrcode(0, 'M'); q.addData(url); q.make();
  book.box = mk('p', { style: 'text-align:center;font-weight:bold;color:#EDD400;margin-top:14px' }); bookStatus();
  openTool('Votre carnet sur téléphone', [
    mk('p', { className: 'bqp-note', textContent: `Scannez ce code pour répéter « ${getListName(currentListId) || 'cette partie'} » : lire les questions, noter vos vannes, remplacer ce qui ne vous plaît pas. Vous pourrez aussi y noter des idées de questions à tout moment, même loin de l'ordinateur.` }),
    mk('img', { src: q.createDataURL(8, 16), alt: 'QR code du carnet', style: 'display:block;margin:16px auto;width:260px;border-radius:10px;image-rendering:pixelated' }),
    mk('p', { className: 'bqp-note', textContent: 'Ce code montre les réponses : gardez-le pour vous. Les idées et les changements arrivent ici quand cette page est ouverte.' }), book.box]);
}

/* ─── Au chargement ─────────────────────────────────────────────────── */
window.addEventListener('load', () => {
  purgeTrash();
  if (localStorage.bq_carnet_secret) startBook();
  navigator.serviceWorker?.register('sw.js').catch(() => {});
});

// Une photo comme réponse, dans « Quatre images »
async function pickAnswerPhoto(field, file) {
  if (!file) return;
  try { const name = `reponse-${BQ_DB.uuid().slice(0, 8)}.jpg`; await BQ_DB.putMedia(name, await shrink(file)); byId('f-' + field).value = name; toast('Photo prête, pensez à enregistrer', GREEN); }
  catch (_) { toast('Cette image ne se lit pas.', RED); }
}

/* ─── Plusieurs veillées ─────────────────────────────────────────────── */
// Coupe à un changement d'épreuve, le plus près possible de la moitié du temps
function halfway() {
  const secs = slides.map(s => SECONDS[s.type] || 40), total = secs.reduce((a, b) => a + b, 0); let sum = 0, best = 0, gap = Infinity;
  slides.forEach((s, i) => { const kind = x => x?.type === 'V' ? 'V' : x?.type; if (i > 1 && kind(slides[i - 1]) !== 'V' && kind(s) !== kind(slides[i - 1]) && Math.abs(sum - total / 2) < gap) { gap = Math.abs(sum - total / 2); best = i; } sum += secs[i]; });
  return best || Math.floor(slides.length / 2);
}
async function splitParty() {
  const lists = getQLists(), l = lists.find(x => x.id === currentListId), at = halfway(), id = BQ_DB.uuid(), name = l.name || 'Partie';
  for (const [i, s] of slides.slice(at).entries()) await BQ_DB.putSlide({ ...s, listId: id, order: i });
  const { cloudAt, ...copy } = l;
  l.name = name + ', première veillée';
  lists.push({ ...copy, id, name: name + ', deuxième veillée', after: l.id });
  saveQLists(lists);
  localStorage.bq_bdm_lists = JSON.stringify(loadBDMData().map(b => b.partyId === l.id && !slides.slice(0, at).some(s => s.type === 'B') ? { ...b, partyId: id } : b));
  undo.list = null; byId('tool-modal').classList.remove('open'); updateListHeader(); await loadAll();
  toast('La partie est coupée en deux. Les miams de la première veillée comptent à la deuxième.', GREEN);
}
function openSeries() {
  const lists = getQLists(), l = lists.find(x => x.id === currentListId), others = lists.filter(x => x.id !== currentListId && x.name && x.after !== currentListId), prev = lists.find(x => x.id === l?.after);
  const at = halfway(), sel = mk('select', { style: 'width:100%', onchange: e => {
    const all = getQLists(), me = all.find(x => x.id === currentListId); me.after = e.target.value; saveQLists(all); openSeries(); toast(e.target.value ? 'Les scores s\'additionneront' : 'Partie indépendante', GREEN);
  } }, mk('option', { value: '', textContent: 'Aucune, c\'est une partie indépendante' }), ...others.map(x => mk('option', { value: x.id, textContent: x.name, selected: x.id === l?.after })));
  sel.setAttribute('aria-label', 'Partie de la veillée précédente');
  const s = prev && BQ_SUITE.score(prev.id);
  openTool('Jouer en deux veillées', [
    mk('p', { className: 'bqp-note', textContent: 'Les mêmes équipes reviennent le lendemain, leurs miams de la veille s\'ajoutent au classement final. Jouez les deux soirs sur le même ordinateur.' }),
    mk('span', { className: 'bqp-label', textContent: 'Couper la partie ouverte en deux' }),
    slides.length > 5 ? mk('p', { className: 'bqp-note', textContent: `Première veillée : ${at} slides, ${duration(slides.slice(0, at).map(x => x.type))}. Deuxième : ${slides.length - at} slides, ${duration(slides.slice(at).map(x => x.type))}. La coupure tombe entre deux épreuves.` }) : mk('p', { className: 'bqp-note', textContent: 'Cette partie est trop courte pour être coupée.' }),
    mk('button', { className: 'btn btn-yellow', style: 'margin-top:8px', textContent: 'Couper en deux', disabled: slides.length < 6, onclick: splitParty }),
    mk('span', { className: 'bqp-label', textContent: 'Ou : la partie ouverte est la suite de' }), sel,
    s ? mk('p', { className: 'bqp-note', style: 'margin-top:8px', textContent: 'Scores gardés : ' + Object.entries(s).map(([t, n]) => `${BQ_TEAMS.name(t)} ${n}`).join(', ') }) : prev ? mk('p', { className: 'bqp-note', style: 'margin-top:8px', textContent: 'Cette partie n\'a pas encore été jouée ici.' }) : null].filter(Boolean));
}
