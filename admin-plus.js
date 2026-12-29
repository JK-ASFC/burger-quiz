/* Outils de création de l'administration. S'appuie sur les fonctions de admin.html. */
const $ = id => document.getElementById(id);
const ORDER = ['C', 'T', 'N', 'NI', 'NP', 'NT', 'NB', 'S', 'I', 'M', 'L', 'A', 'AD', 'B', 'G', 'P'];
const COUNT_LABELS = { C: 'Candidats (2 par slide)', T: 'Toss', N: 'Nuggets', NI: 'Images mystères, dévoilées petit à petit', NP: 'Nuggets illustrés, quatre images', NT: 'Trouvez l\'intrus', NB: 'Blind test, airs connus', S: 'Sel ou Poivre', I: 'Images', M: 'Menus express (une question)',
                       L: 'Choix de 3 menus', A: 'Additions', AD: 'Défis physiques de l\'Addition', B: 'Burger de la mort', G: 'Cadeau', P: 'Fausses pubs, entre deux épreuves' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ERR = '#CC0000', OK = '#059669';

const expand = o => ORDER.flatMap(t => Array(o[t] || 0).fill(t));
const TEMPLATES = [
  { id: 'veillee', name: 'Veillée de colo',   desc: 'Images mystères, intrus et airs connus', seq: expand({ C: 1, T: 1, N: 6, NI: 3, NT: 3, NB: 3, S: 8, L: 2, A: 6, B: 1 }), publics: ['colo'], answers: 'tel' },
  { id: 'simple',  name: 'En mots simples',   desc: 'Phrases courtes et images, pour les petits ou pour qui apprend le français', seq: expand({ T: 1, N: 10, NP: 10, NB: 3, A: 3, AD: 2 }), publics: ['colo'], univers: ['Mots simples'], age: 6, answers: 'tel' },
  { id: 'bouge',   name: 'On bouge !',        desc: 'Des défis physiques entre les questions', seq: expand({ T: 1, N: 6, NP: 4, S: 8, AD: 8, B: 1 }), publics: ['colo'] },
  { id: 'tournoi', name: 'Grand tournoi',     desc: 'Beaucoup d\'équipes, tout le monde répond', seq: expand({ T: 1, N: 10, NI: 5, NT: 5, NB: 4, S: 8, A: 6, B: 1, G: 1 }), answers: 'tel' },
  { id: 'grands',  name: 'Soirée sans enfants', desc: 'Les sujets qui fâchent, avec le sourire', seq: expand({ T: 1, N: 10, NT: 2, S: 8, L: 2, A: 8, B: 1, G: 1 }), publics: ['adulte'], univers: ['Entre adultes'] },
  { id: 'full',    name: 'Émission complète', desc: 'Toutes les épreuves, dans l\'ordre de l\'émission', seq: expand({ C: 1, T: 1, N: 8, S: 8, L: 2, A: 10, B: 1, G: 1 }) },
  { id: 'short',   name: 'Partie rapide',     desc: 'Un peu de tout, quand le temps est court',       seq: expand({ T: 1, N: 4, S: 4, L: 1, A: 4, B: 1, G: 1 }) },
  { id: 'family',  name: 'En famille',        desc: 'Animaux, contes et cuisine, avec des images', seq: expand({ C: 1, T: 1, N: 6, S: 8, I: 5, L: 1, A: 5, B: 1, G: 1 }),
    univers: ['Animaux et nature', 'Cuisine', 'Langue et contes', 'Humour et divers'] },
  { id: 'pop',     name: 'Spécial pop culture', desc: 'Cinéma, musique et télé',            seq: expand({ C: 1, T: 1, N: 8, S: 8, I: 4, L: 1, A: 8, B: 1, G: 1 }),
    univers: ['Cinéma', 'Musique', 'Télé et pop culture'] },
  { id: 'brain',   name: 'Culture générale',  desc: 'Histoire, géographie et sciences',     seq: expand({ N: 10, S: 8, I: 5, L: 2, A: 10, B: 1 }),
    univers: ['Histoire', 'Géographie', 'Sciences'] },
  { id: 'images',  name: 'Tout en images',    desc: 'Emojis, drapeaux et silhouettes',      seq: expand({ T: 1, I: 20, B: 1, G: 1 }) },
];

function openModal(id)  { $(id).classList.add('open'); }
function closeModal(id) { $(id).classList.remove('open'); }
document.querySelectorAll('.bqp-modal').forEach(m => m.addEventListener('mousedown', e => { if (e.target === m) m.classList.remove('open'); }));
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const open = [...document.querySelectorAll('.bqp-modal.open')].pop();
  if (open) open.classList.remove('open');
  $('more-menu').classList.remove('open');
});
async function bankReady() {
  try { await BQ_BANK.load(); return true; }
  catch (e) { toast('La banque de questions ne se charge pas : ' + e.message, ERR); return false; }
}

/* ─── Menu « Plus » ─────────────────────────────────────────────────── */
$('more-btn').onclick = e => { e.stopPropagation(); $('more-menu').classList.toggle('open'); };
document.addEventListener('click', () => $('more-menu').classList.remove('open'));

/* ─── Composer une partie ───────────────────────────────────────────── */
const comp = { tpl: '', univers: [], draft: [], bdmTheme: '', bdm: [], jingles: true, used: new Set(), serie: '' };

function myTemplates()      { try { return JSON.parse(localStorage.bq_templates || '[]'); } catch (_) { return []; } }
function saveMyTemplates(l) { localStorage.bq_templates = JSON.stringify(l); }

async function openComposer() {
  if (!await bankReady()) return;
  $('cmp-name').value = '';
  BQ_BANK.public = localStorage.bq_public || 'colo';
  $('cmp-teams').value = '';
  comp.answers = null;
  BQ_BANK.group = BQ_BANK.groups().some(g => g.id === localStorage.bq_group) ? localStorage.bq_group : '';
  BQ_BANK.age = BQ_BANK.groups().find(g => g.id === BQ_BANK.group)?.age || localStorage.bq_age || 0;
  $('cmp-avoid').checked = true; BQ_BANK.avoidPlayed = true; showPlayed();
  applyTemplate(templates()[0]);
  openModal('composer-modal');
}

const templates = () => TEMPLATES.filter(t => !t.publics || t.publics.includes(BQ_BANK.public));
const PUBLIC_HTML = () => Object.entries(BQ_BANK.PUBLICS).map(([k, p]) => `<button class="cmp-tpl ${BQ_BANK.public === k ? 'on' : ''}" data-public="${k}" aria-pressed="${BQ_BANK.public === k}"><b>${p.icon} ${p.name}</b><span>${p.desc}</span></button>`).join('');
function setPublic(p) { BQ_BANK.public = p; localStorage.bq_public = p; }
$('cmp-publics').onclick = e => {
  const p = e.target.closest('[data-public]')?.dataset.public; if (!p || p === BQ_BANK.public) return;
  setPublic(p); comp.bdmTheme = ''; comp.answers = null;
  applyTemplate(templates()[0]);
};
function useGroup(id) {
  BQ_BANK.group = id; localStorage.bq_group = id;
  const g = BQ_BANK.groups().find(x => x.id === id);
  if (g?.age) BQ_BANK.age = g.age;
  showPlayed(); redraw();
}
$('cmp-group').onchange = e => useGroup(e.target.value);
$('cmp-groups').onclick = () => openGroups(() => useGroup(BQ_BANK.groups().some(g => g.id === BQ_BANK.group) ? BQ_BANK.group : ''));
$('cmp-age').onclick = e => { const b = e.target.closest('[data-age]'); if (!b) return; BQ_BANK.age = b.dataset.age; localStorage.bq_age = b.dataset.age; redraw(); };
$('cmp-answers').onchange = e => { comp.answers = e.target.value; if (comp.answers === 'cartons') $('cmp-cand').value = ''; };

function drawOne(type) {
  let qs;
  if (type === 'S') qs = BQ_BANK.pickSerie(1, comp.univers, comp.used, comp.serie);
  else if (type === 'L') qs = BQ_BANK.pickMenus(comp.univers, comp.used);
  else qs = BQ_BANK.pick(type, BQ_BANK.perSlide(type), comp.univers, comp.used);
  if (type === 'S') comp.serie = qs[0]?.theme || '';
  return { type, qs };
}
// Les affirmations d'un même couple se jouent à la suite : on change donc toute la série.
function swapSerie(theme) {
  const at = comp.draft.flatMap((d, i) => d.type === 'S' && d.qs[0]?.theme === theme ? [i] : []);
  const used = new Set([...comp.used, ...BQ_BANK.all('S').filter(q => q.theme === theme).map(q => q.id)]);
  const qs = BQ_BANK.pickSerie(at.length, comp.univers, used);
  if (qs.length < at.length) return false;
  at.forEach((i, k) => { comp.draft[i] = { type: 'S', qs: [qs[k]] }; comp.used.add(qs[k].id); });
  comp.serie = qs[0].theme;
  return true;
}
function drawBdm() {
  const themes = BQ_BANK.bdmThemes();
  if (comp.bdmTheme && themes.has(comp.bdmTheme)) comp.bdm = themes.get(comp.bdmTheme).slice(0, 10);
  else comp.bdm = BQ_BANK.pick('B', 10, comp.univers);
}
function applyTemplate(t) {
  comp.tpl = t.id;
  comp.univers = [...(t.univers || [])];
  if (t.age) BQ_BANK.age = t.age;
  if (comp.answers == null) $('cmp-answers').value = t.answers || '';
  $('cmp-cand').value = t.answers === 'tel' ? 'telephones' : '';
  redraw(t.seq);
}
function redraw(seq = comp.draft.map(d => d.type)) {
  comp.used = new Set();
  comp.serie = '';
  comp.draft = seq.filter(t => ORDER.includes(t) && !(t === 'AD' && BQ_BANK.public !== 'colo')).map(t => t === 'B' ? { type: 'B', qs: [] } : drawOne(t));
  drawBdm();
  renderComposer();
}

function changeCount(type, delta) {
  const idx = comp.draft.map(d => d.type).lastIndexOf(type);
  if (delta < 0) { if (idx >= 0) comp.draft.splice(idx, 1); }
  else {
    const item = type === 'B' ? { type, qs: [] } : drawOne(type);
    if (type !== 'B' && item.qs.length < BQ_BANK.perSlide(type)) { toast('Tous les exemples de cette catégorie sont déjà utilisés.', ERR); return; }
    let at = idx + 1;
    if (type === 'P') {
      // Une pub se glisse au changement d'épreuve, là où il n'y en a pas encore
      const free = comp.draft.map((d, i) => i).filter(i => i && comp.draft[i].type !== 'P' && comp.draft[i - 1].type !== 'P' && comp.draft[i].type !== comp.draft[i - 1].type);
      if (!free.length) { toast('Il y a déjà une pub entre toutes les épreuves.', ERR); return; }
      at = free[Math.floor(free.length / 2)];
    } else if (idx < 0) {
      at = comp.draft.findIndex(d => ORDER.indexOf(d.type) > ORDER.indexOf(type));
      if (at < 0) at = comp.draft.length;
    }
    comp.draft.splice(at, 0, item);
  }
  renderComposer();
}

function renderComposer() {
  const mine = myTemplates();
  $('cmp-publics').innerHTML = PUBLIC_HTML();
  $('cmp-colo').style.display = BQ_BANK.public === 'colo' ? '' : 'none';
  $('cmp-group').innerHTML = groupOptions();
  $('cmp-age').innerHTML = [['', 'Tous les âges'], ...Object.entries(BQ_BANK.AGES)].map(([v, t]) => `<button class="chip ${String(BQ_BANK.age || '') === v ? 'on' : ''}" data-age="${v}" aria-pressed="${String(BQ_BANK.age || '') === v}">${t}</button>`).join('');
  $('cmp-tpls').innerHTML = [...templates(), ...mine.map(t => ({ ...t, desc: 'Mon modèle', seq: t.sequence, own: true }))]
    .map(t => `<button class="cmp-tpl ${comp.tpl === t.id ? 'on' : ''}" data-tpl="${esc(t.id)}"><b>${esc(t.name)}</b><span>${esc(t.desc)}, ${t.seq.length} slides</span></button>`).join('');
  $('cmp-del-tpl').style.display = mine.some(t => t.id === comp.tpl) ? '' : 'none';
  $('cmp-univers').innerHTML = `<button class="chip ${comp.univers.length ? '' : 'on'}" data-u="">Tous</button>` +
    BQ_BANK.univers.filter(u => u === 'Colo' || u === 'Mots simples' ? BQ_BANK.public === 'colo' : u === 'Entre adultes' ? BQ_BANK.public === 'adulte' : true).map(u => `<button class="chip ${comp.univers.includes(u) ? 'on' : ''}" data-u="${esc(u)}">${esc(u)}</button>`).join('');
  const n = {}; comp.draft.forEach(d => n[d.type] = (n[d.type] || 0) + 1);
  $('cmp-counts').innerHTML = ORDER.filter(t => t !== 'AD' || BQ_BANK.public === 'colo').map(t => `<div class="cmp-count"><span class="type-badge ${TYPES[t].cls}">${TYPES[t].icon}</span>
    <span class="name">${COUNT_LABELS[t]}</span>
    <button data-c="${t}" data-d="-1" aria-label="Moins de ${COUNT_LABELS[t]}">−</button><span class="n">${n[t] || 0}</span>
    <button data-c="${t}" data-d="1" aria-label="Plus de ${COUNT_LABELS[t]}" ${['B', 'G'].includes(t) && n[t] ? 'disabled' : ''}>+</button></div>`).join('');
  $('cmp-room-line').style.display = n.AD ? '' : 'none';
  const sel = $('cmp-bdm');
  sel.innerHTML = '<option value="">Mélange de 10 questions</option>' + [...BQ_BANK.bdmThemes()].filter(([, q]) => q.length >= 10)
    .map(([t]) => `<option ${t === comp.bdmTheme ? 'selected' : ''}>${esc(t)}</option>`).join('');

  $('cmp-preview').innerHTML = comp.draft.map((d, i) => {
    let main, sub = '', img = '';
    if (d.type === 'B') {
      main = 'Burger de la mort : ' + (comp.bdmTheme || 'mélange de 10 questions');
      sub = comp.bdm.map(q => q.data.question).join('  ·  ');
    } else if (BQ_BANK.perSlide(d.type) > 1) {
      main = d.qs.map(q => BQ_BANK.label(q).main).join('  /  ');
      sub = d.type === 'C' ? d.qs.map(q => q.data.job).join('  /  ') : d.qs.map(q => q.data.questions.length + ' questions').join('  /  ');
    } else {
      const l = BQ_BANK.label(d.qs[0]); main = l.main; sub = l.sub;
      if (d.qs[0]?.change || d.qs[0]?.data.change) sub += '  ·  🕐 à revérifier, la réponse peut changer';
      if (l.image) img = `<img src="img/${esc(l.image)}" alt="">`;
    }
    return `<div class="row"><span class="type-badge ${TYPES[d.type].cls}" title="${esc(TYPES[d.type].label)}">${TYPES[d.type].icon}</span>${img}
      <div class="txt"><div class="main">${esc(main)}</div><div class="sub">${esc(sub)}</div></div>
      <button class="icon-btn" data-swap="${i}">Changer</button>
      <button class="icon-btn" data-rm="${i}" aria-label="Retirer ce slide">✕</button></div>`;
  }).join('') || '<p class="bqp-note">Choisissez un modèle ou ajoutez des épreuves à gauche.</p>';
  $('cmp-total').textContent = comp.draft.length + (comp.draft.length > 1 ? ' slides' : ' slide') + ', ' + duration(comp.draft.map(d => d.type));
  $('cmp-create').disabled = !comp.draft.length;
}

$('cmp-tpls').onclick = e => {
  const id = e.target.closest('[data-tpl]')?.dataset.tpl; if (!id) return;
  const own = myTemplates().find(t => t.id === id);
  applyTemplate(own ? { ...own, seq: own.sequence } : TEMPLATES.find(t => t.id === id));
};
$('cmp-univers').onclick = e => {
  const b = e.target.closest('[data-u]'); if (!b) return;
  const u = b.dataset.u;
  comp.univers = !u ? [] : comp.univers.includes(u) ? comp.univers.filter(x => x !== u) : [...comp.univers, u];
  redraw();
};
$('cmp-counts').onclick = e => { const b = e.target.closest('[data-c]'); if (b) changeCount(b.dataset.c, +b.dataset.d); };
$('cmp-bdm').onchange = e => { comp.bdmTheme = e.target.value; drawBdm(); renderComposer(); };
$('cmp-preview').onclick = e => {
  const s = e.target.closest('[data-swap]'), r = e.target.closest('[data-rm]');
  if (r) { comp.draft.splice(+r.dataset.rm, 1); renderComposer(); }
  if (s) {
    const i = +s.dataset.swap, type = comp.draft[i].type;
    if (type === 'B') drawBdm();
    else if (type === 'S') {
      if (!swapSerie(comp.draft[i].qs[0].theme)) toast('Plus d\'autre série assez longue ici.', ERR);
    }
    else {
      const next = drawOne(type);
      if (next.qs.length < BQ_BANK.perSlide(type)) { toast('Plus d\'autre exemple disponible ici.', ERR); return; }
      comp.draft[i] = next;
    }
    renderComposer();
  }
};
// Plus d'équipes : autant de Nuggets pour chacune, et assez de menus pour tout le monde
$('cmp-teams').onchange = e => {
  const n = +e.target.value; if (!n || $('cmp-answers').value) return;
  const count = t => comp.draft.filter(d => d.type === t).length;
  if (count('N')) while (count('N') % n) { const b = count('N'); changeCount('N', 1); if (count('N') === b) break; }
  if (count('L')) while (count('L') * 3 < n) { const b = count('L'); changeCount('L', 1); if (count('L') === b) break; }
};
function showPlayed() {
  const n = Object.keys(BQ_BANK.played()).length, where = BQ_BANK.group ? 'par ce groupe' : 'sur cet ordinateur';
  $('cmp-played').textContent = n ? `${n} question${n > 1 ? 's' : ''} déjà jouée${n > 1 ? 's' : ''} ${where}.` : `Aucune question jouée pour le moment ${where}.`;
  $('cmp-forget').style.display = n ? '' : 'none';
}
$('cmp-avoid').onchange = e => { BQ_BANK.avoidPlayed = e.target.checked; redraw(); };
$('cmp-forget').onclick = () => { if (confirm('Oublier les questions déjà jouées ? Elles pourront revenir.')) { if (BQ_BANK.group) patchGroup(BQ_BANK.group, { played: {} }); else delete localStorage.bq_played; showPlayed(); redraw(); } };
function deleteTemplate() {
  if (!confirm('Supprimer ce modèle ?')) return;
  const id = comp.tpl;
  saveMyTemplates(myTemplates().filter(t => t.id !== id));
  if (cloudAdmin) BQ_CLOUD.removeParty(id).catch(e => toast('Modèle non supprimé en ligne : ' + e.message, ERR));
  applyTemplate(templates()[0]);
}

async function createParty() {
  const name = $('cmp-name').value.trim() || 'Partie du ' + new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  $('cmp-create').disabled = true;
  const id = BQ_DB.uuid(), out = [];
  let bdmId = '';
  const has = t => comp.draft.some(d => d.type === t);
  const jingles = $('cmp-jingles').checked;
  comp.draft.forEach((d, i) => {
    const first = comp.draft.findIndex(x => x.type === d.type) === i;
    if (jingles && first && d.type === 'A') out.push({ type: 'V', mediaName: 'addition.mp4' });
    if (jingles && first && d.type === 'B') out.push({ type: 'V', mediaName: 'burger-mort.mp4' });
    out.push(d.type === 'B' ? { type: 'B', question: comp.bdm[0]?.data.question || '' } : { type: BQ_BANK.realType(d.type), ...BQ_BANK.toSlideData(d.type, d.qs), ...(d.type === 'C' && { candSource: $('cmp-cand').value }) });
  });
  for (const [i, s] of out.entries()) await BQ_DB.putSlide({ ...s, id: BQ_DB.uuid(), listId: id, order: i });
  if (has('B')) {
    bdmId = BQ_DB.uuid();
    const lists = loadBDMData();
    lists.push({ id: bdmId, partyId: id, name: `${name} (${comp.bdmTheme || 'mélange'})`, questions: BQ_BANK.toBdmQuestions(comp.bdm) });
    saveBDMData(lists);
  }
  // La liste vide et sans nom créée au premier lancement ne sert plus à rien.
  const all = await BQ_DB.getSlides();
  const lists = getQLists().filter(l => l.name || all.some(s => s.listId === l.id));
  lists.push({ id, name, bdmId, teams: +$('cmp-teams').value || 0, public: BQ_BANK.public, answers: $('cmp-answers').value, room: $('cmp-room').value, ...(BQ_BANK.public === 'colo' && { group: BQ_BANK.group, age: BQ_BANK.age }) });
  saveQLists(lists);
  closeModal('composer-modal');
  currentListId = id;
  switchList(id);
  if (bdmId) setActiveBDMId(bdmId);
  toast(`« ${name} » est prête : ${out.length} slides`, OK);
}

async function saveAsTemplate() {
  const seq = slides.map(BQ_BANK.codeOf).filter(t => ORDER.includes(t));
  if (!seq.length) { toast('Cette liste est vide : rien à garder comme modèle.', ERR); return; }
  const name = (prompt('Nom du modèle (il garde les épreuves et leur ordre, pas les questions) :', getListName(currentListId)) || '').trim();
  if (!name) return;
  const t = { id: BQ_DB.uuid(), name, sequence: seq };
  saveMyTemplates([...myTemplates(), t]);
  try { if (cloudAdmin) await BQ_CLOUD.saveTemplate(t); toast('Modèle enregistré', OK); }
  catch (e) { toast('Modèle gardé dans ce navigateur, pas en ligne : ' + e.message, ERR); }
}

/* ─── Banque ────────────────────────────────────────────────────────── */
const bank = { type: 'N', mode: 'add', sel: new Set(), onPick: null };
const BANK_TYPES = ['N', 'NI', 'NP', 'NT', 'NB', 'S', 'I', 'M', 'L', 'A', 'AD', 'B', 'T', 'C', 'G', 'P'];
const BANK_NAMES = { L: 'Menus à 5 questions', M: 'Menus express', B: 'Burger de la mort', I: 'Images' };

// Articles de Wikipédia où les réponses ont été retrouvées, trouvés par scripts/chercher-sources.py
let sources = null;
async function loadSources() { try { sources ||= await fetch('data/sources.json').then(r => r.ok ? r.json() : {}); } catch (_) { sources ||= {}; } }
function sourceHtml(q) {
  if (q.mine || !sources) return '';
  const found = [...new Set(q.type === 'L' ? (q.data.questions || []).map((_, i) => sources[q.id + '#' + i]) : [sources[q.id]])].filter(Boolean);
  return found.length ? `<div class="sub">Source : ${found.map(t => `<a href="https://fr.wikipedia.org/wiki/${esc(encodeURIComponent(t.replace(/ /g, '_')))}" target="_blank" rel="noopener">${esc(t)}</a>`).join(', ')}</div>` : '';
}
async function openBank(type = 'N', onPick = null) {
  usePublic(currentListId);
  if (!await bankReady()) return;
  await loadSources();
  BQ_BANK.age = getQLists().find(l => l.id === currentListId)?.age || 0;
  Object.assign(bank, { type, onPick, sel: new Set() });
  $('bank-title').textContent = onPick ? 'Choisir un exemple' : 'Banque de questions';
  $('bank-tabs').style.display = onPick ? 'none' : '';
  $('bank-search').value = '';
  renderBank(true);
  openModal('bank-modal');
}

function bankMatches() {
  const words = norm($('bank-search').value).split(/\s+/).filter(Boolean), theme = $('bank-theme').value;
  return BQ_BANK.all(bank.type).filter(q => {
    if (theme && q.theme !== theme) return false;
    if (!words.length) return true;
    const l = BQ_BANK.label(q), hay = norm(`${l.main} ${l.sub} ${q.theme}`);
    return words.every(w => hay.includes(w));
  });
}
function norm(s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }

$('bank-public').onchange = e => { BQ_BANK.public = e.target.value; bank.sel.clear(); renderBank(true); };
function renderBank(resetTheme) {
  $('bank-public').innerHTML = Object.entries(BQ_BANK.PUBLICS).map(([k, p]) => `<option value="${k}" ${k === BQ_BANK.public ? 'selected' : ''}>${p.icon} ${p.name}</option>`).join('');
  $('bank-public').disabled = !!bank.onPick;
  $('bank-tabs').innerHTML = BANK_TYPES.map(t => `<button class="bank-tab ${TYPES[t].cls} ${t === bank.type ? 'on' : ''}" data-t="${t}">${TYPES[t].icon} ${BANK_NAMES[t] || TYPES[t].label} (${BQ_BANK.all(t).length})</button>`).join('');
  if (resetTheme) {
    $('bank-theme').innerHTML = '<option value="">Tous les thèmes</option>' + [...new Set(BQ_BANK.all(bank.type).map(q => q.theme))].map(t => `<option>${esc(t)}</option>`).join('');
  }
  const list = bankMatches();
  $('bank-list').innerHTML = list.map(q => {
    const l = BQ_BANK.label(q);
    return `<label class="row ${bank.sel.has(q.id) ? 'sel' : ''}">
      <input type="${bank.onPick ? 'radio' : 'checkbox'}" name="bank-q" value="${esc(q.id)}" ${bank.sel.has(q.id) ? 'checked' : ''}>
      ${l.image ? `<img src="img/${esc(l.image)}" alt="" loading="lazy">` : ''}
      <div class="txt"><div class="main">${q.mine ? '<span class="mine">PERSO</span>' : ''}${esc(l.main)}</div><div class="sub">${esc(l.sub)}</div>${sourceHtml(q)}</div>
      <span class="theme">${esc(q.theme)}</span>
      <button class="icon-btn" data-hide="${esc(q.id)}" title="Retirer de la banque" aria-label="Retirer de la banque">✕</button></label>`;
  }).join('') || '<p class="bqp-note">Aucun exemple ne correspond à cette recherche.</p>';
  const hidden = BQ_BANK.hiddenCount(bank.type);
  $('bank-restore').style.display = hidden ? '' : 'none';
  $('bank-restore').textContent = `Remettre les ${hidden} retirés`;
  renderBankFoot(list.length);
}
function renderBankFoot(n = bankMatches().length) {
  const k = bank.sel.size, per = BQ_BANK.perSlide(bank.type), b = $('bank-add');
  $('bank-info').textContent = `${n} exemple${n > 1 ? 's' : ''}` + (k && !bank.onPick ? `, ${k} sélectionné${k > 1 ? 's' : ''}` : '') +
    (per > 1 && !bank.onPick ? (bank.type === 'L' ? '. 3 menus font un slide.' : '. 2 candidats font un slide.') : '');
  b.disabled = !k;
  b.textContent = bank.onPick ? 'Utiliser cet exemple' : bank.type === 'B' ? 'Créer une liste avec la sélection' : `Ajouter à la partie`;
  $('bank-random').style.display = bank.onPick ? 'none' : '';
}
$('bank-tabs').onclick = e => { const t = e.target.closest('[data-t]')?.dataset.t; if (t) { bank.type = t; bank.sel.clear(); renderBank(true); } };
$('bank-search').oninput = () => renderBank();
$('bank-theme').onchange = () => renderBank();
$('bank-list').addEventListener('change', e => {
  if (bank.onPick) bank.sel.clear();
  e.target.checked ? bank.sel.add(e.target.value) : bank.sel.delete(e.target.value);
  document.querySelectorAll('#bank-list label.row').forEach(l => l.classList.toggle('sel', bank.sel.has(l.querySelector('input').value)));
  renderBankFoot();
});
$('bank-list').addEventListener('click', async e => {
  const id = e.target.closest('[data-hide]')?.dataset.hide; if (!id) return;
  e.preventDefault();
  const q = BQ_BANK.all(bank.type).find(x => x.id === id);
  if (!confirm(q.mine && !BQ_BANK.isBuiltin(id) ? 'Supprimer définitivement cette question personnelle ?' : 'Retirer cet exemple de la banque ? Vous pourrez le remettre.')) return;
  bank.sel.delete(id);
  if (BQ_BANK.isBuiltin(id)) await storeQuestion({ ...q, hidden: true });
  else await dropQuestion(id);
  renderBank();
});
async function restoreHidden() {
  for (const q of Object.values(BQ_BANK.customs())) if (q.type === bank.type && q.hidden) await dropQuestion(q.id);
  renderBank();
}
function bankRandom() {
  const pool = bankMatches().filter(q => !bank.sel.has(q.id));
  if (bank.type === 'S' || bank.type === 'L') {
    // Une série entière pour Sel ou Poivre ; deux menus à thème et un à rallonge pour les menus.
    const out = new Set(BQ_BANK.all(bank.type).filter(q => !pool.includes(q)).map(q => q.id));
    (bank.type === 'S' ? BQ_BANK.pickSerie(Infinity, [], out) : BQ_BANK.pickMenus([], out)).forEach(q => bank.sel.add(q.id));
    renderBank();
    return;
  }
  BQ_BANK.shuffle(pool.filter(q => !q.data.suite)).slice(0, bank.type === 'B' ? 10 : 5).forEach(q => bank.sel.add(q.id));
  renderBank();
}

async function bankAdd() {
  const byId = new Map(BQ_BANK.all(bank.type).map(q => [q.id, q]));
  const qs = [...bank.sel].map(id => byId.get(id)).filter(Boolean);
  if (!qs.length) return;
  if (bank.onPick) { closeModal('bank-modal'); return bank.onPick(qs[0]); }
  if (bank.type === 'B') {
    if (qs.length > 10) { toast('Une liste Burger de la mort contient 10 questions au plus.', ERR); return; }
    const l = { id: BQ_DB.uuid(), name: 'Sélection de la banque', questions: BQ_BANK.toBdmQuestions(qs) };
    saveBDMData([...loadBDMData(), l]);
    closeModal('bank-modal'); openBDMPanel(); selectBDMList(l.id);
    toast('Liste créée. Activez-la pour l\'utiliser dans la partie.', OK);
    return;
  }
  const per = BQ_BANK.perSlide(bank.type);
  let order = slides.length;
  for (let i = 0; i < qs.length; i += per)
    await BQ_DB.putSlide({ type: BQ_BANK.realType(bank.type), ...BQ_BANK.toSlideData(bank.type, qs.slice(i, i + per)), id: BQ_DB.uuid(), listId: currentListId, order: order++ });
  const added = order - slides.length;
  bank.sel.clear();
  await loadAll();
  renderBank();
  toast(added > 1 ? `${added} slides ajoutés à la partie` : '1 slide ajouté à la partie', OK);
}

async function storeQuestion(q) {
  // Une question personnelle garde le public de la partie où elle est née : rien ne passe en Colo par accident
  if (!q.hidden && !BQ_BANK.isBuiltin(q.id) && !('public' in q.data)) q.data.public = { colo: '', tous: 'grand', adulte: 'adulte' }[BQ_BANK.public];
  const c = BQ_BANK.put(q);
  // Les fausses pubs personnelles restent dans ce navigateur
  if (cloudAdmin && c.type !== 'P') try { await BQ_CLOUD.saveQuestion(c); BQ_BANK.markSynced(c.id); } catch (e) { toast('Gardé dans ce navigateur, pas en ligne : ' + e.message, ERR); }
}
async function dropQuestion(id) {
  if (cloudAdmin && BQ_BANK.customs()[id]?.type !== 'P') try { await BQ_CLOUD.deleteQuestion(id); } catch (e) { toast('Suppression en ligne impossible : ' + e.message, ERR); return; }
  BQ_BANK.drop(id);
}

/* ─── Remplir le slide ouvert ───────────────────────────────────────── */
function renderFillBar(s) {
  const bar = $('fill-bar');
  if (!BANK_TYPES.includes(s.type)) { bar.innerHTML = ''; bar.style.display = 'none'; return; }
  bar.style.display = s.type === 'C' && s.candSource === 'telephones' ? 'none' : '';
  const parts = s.type === 'L' ? [1, 2, 3].map(n => [n, 'Menu ' + n]) : s.type === 'C' ? [[1, 'Candidat 1'], [2, 'Candidat 2']] : [[1, 'Choisir un exemple']];
  bar.innerHTML = `<span>Remplir depuis la banque</span>` + parts.map(([n, l]) => `<button class="btn btn-gray" onclick="fillFromBank(${n})">${l}</button>`).join('') +
    `<button class="btn btn-yellow" onclick="fillRandom()">Au hasard</button>`;
}
async function applyExample(q, n) {
  const s = slides.find(x => x.id === currentId); if (!s) return;
  if (s.type === 'L') { collectMenuListData(s); s['item' + n] = q.data.name; s[`item${n}Questions`] = BQ_BANK.clone(q.data.questions); }
  else if (s.type === 'C') { await saveCandidatsSlide(s); const p = 'cand' + n; s[p + 'Name'] = q.data.name; s[p + 'Age'] = q.data.age; s[p + 'Job'] = q.data.job; }
  else { delete s.public; Object.assign(s, BQ_BANK.toSlideData(s.type, [q])); }
  if (s.type === 'L' || s.type === 'C') { s.qids = [...(s.qids || [])]; s.qids[n - 1] = q.id; s.qids = Array.from(s.qids, x => x || ''); }
  await BQ_DB.putSlide(s);
  selectSlide(s.id);
}
function fillFromBank(n) {
  const s = slides.find(x => x.id === currentId);
  if (s) openBank(BQ_BANK.codeOf(s), q => applyExample(q, n));
}
async function fillRandom() {
  const s = slides.find(x => x.id === currentId);
  if (!s || !await bankReady()) return;
  const qs = BQ_BANK.pick(BQ_BANK.codeOf(s), BQ_BANK.perSlide(s.type), [], usedHere());
  for (const [i, q] of qs.entries()) await applyExample(q, i + 1);
}

// Garde le slide ouvert comme question personnelle réutilisable.
async function slideToBank() {
  const s = slides.find(x => x.id === currentId); if (!s) return;
  if (!BANK_TYPES.includes(s.type)) { toast('Les vidéos restent dans la partie, pas dans la banque.', ERR); return; }
  await saveSlide();
  const add = [];
  if (s.type === 'L') [1, 2, 3].forEach(n => { if (s['item' + n]) add.push({ name: s['item' + n], questions: s[`item${n}Questions`] || [] }); });
  else if (s.type === 'C') [1, 2].forEach(n => { const p = 'cand' + n; if (s[p + 'Name']) add.push({ name: s[p + 'Name'], age: s[p + 'Age'], job: s[p + 'Job'] }); });
  else {
    const { id, listId, order, type, mediaType, mediaName, note, qids, public: _, ...data } = s;
    if (mediaName?.startsWith('banque/')) data.mediaName = mediaName;
    add.push(data);
  }
  if (!add.some(d => Object.values(d).some(v => typeof v === 'string' && v.trim()))) { toast('Remplissez d\'abord ce slide.', ERR); return; }
  if (!okToKeep(add, s.type)) return;
  for (const data of add) await storeQuestion({ id: `P-${BQ_DB.uuid()}`, type: s.type, theme: 'Mes questions', data });
  toast('Ajouté à votre banque, pour : ' + { colo: 'tout le monde', tous: 'Tous publics et Adultes', adulte: 'Adultes seulement' }[BQ_BANK.public] + (s.mediaName && !s.mediaName.startsWith('banque/') ? ' (sans le média)' : ''), OK);
}

/* ─── Parties en ligne ──────────────────────────────────────────────── */
let cloudAdmin = false;

async function refreshCloud() {
  if (!BQ_CLOUD.enabled) return;
  try { cloudAdmin = await BQ_CLOUD.isAdmin(); } catch (_) { cloudAdmin = false; }
  if (cloudAdmin) await syncCloud();
}
async function syncCloud() {
  try {
    const toPush = BQ_BANK.mergeRemote(await BQ_CLOUD.listQuestions());
    for (const q of toPush.filter(q => q.type !== 'P')) { await BQ_CLOUD.saveQuestion(q); BQ_BANK.markSynced(q.id); }
    const online = (await BQ_CLOUD.listAll()).filter(p => p.is_template), local = myTemplates();
    for (const t of local) if (!online.some(o => o.id === t.id)) await BQ_CLOUD.saveTemplate(t);
    const { data, error } = await fetchTemplates();
    if (!error) saveMyTemplates(data);
  } catch (e) { toast('Synchronisation impossible : ' + e.message, ERR); }
}
async function fetchTemplates() {
  try {
    const rows = [];
    for (const p of (await BQ_CLOUD.listAll()).filter(p => p.is_template)) {
      const full = await BQ_CLOUD.getParty(p.id);
      rows.push({ id: p.id, name: p.name, sequence: full.slides.map(s => s.type) });
    }
    return { data: rows };
  } catch (error) { return { error }; }
}

async function openCloud() { openModal('cloud-modal'); await renderCloud(); }

async function renderCloud() {
  const box = $('cloud-body');
  if (!BQ_CLOUD.enabled) { box.innerHTML = '<p class="bqp-note">La base en ligne n\'est pas configurée.</p>'; return; }
  box.innerHTML = '<p class="bqp-note">Chargement…</p>';
  let u;
  try { u = await BQ_CLOUD.user(); cloudAdmin = u ? await BQ_CLOUD.isAdmin() : false; }
  catch (e) { box.innerHTML = `<p class="bqp-note">Connexion à la base impossible : ${esc(e.message)}</p>`; return; }
  if (!u) {
    box.innerHTML = `<p class="bqp-note">Connectez-vous pour retrouver vos parties sur n'importe quel ordinateur et les publier sur la page d'accueil. Sans compte, tout reste dans ce navigateur.</p>
      <form id="cloud-login"><label class="bqp-label" for="cl-mail">E-mail</label><input type="email" id="cl-mail" required autocomplete="username" style="width:100%">
      <label class="bqp-label" for="cl-pass">Mot de passe</label><input type="password" id="cl-pass" required minlength="8" autocomplete="current-password" style="width:100%">
      <div style="display:flex;gap:10px;margin-top:18px"><button class="btn btn-yellow" value="in">Se connecter</button><button class="btn btn-gray" value="up">Créer un compte</button></div></form>`;
    $('cloud-login').onsubmit = async e => {
      e.preventDefault();
      try {
        const r = await (e.submitter?.value === 'up' ? BQ_CLOUD.signUp : BQ_CLOUD.signIn)($('cl-mail').value.trim(), $('cl-pass').value);
        if (!r.session) { toast('Compte créé. Confirmez-le avec l\'e-mail reçu, puis connectez-vous ici.', OK); return; }
        await refreshCloud(); renderCloud();
      } catch (err) { toast(err.message === 'Invalid login credentials' ? 'E-mail ou mot de passe incorrect.' : 'Connexion impossible : ' + err.message, ERR); }
    };
    return;
  }
  const out = `<button class="btn btn-gray btn-small" id="cl-out">Se déconnecter</button>`;
  const bindOut = () => $('cl-out').onclick = async () => { await BQ_CLOUD.signOut(); cloudAdmin = false; renderCloud(); };
  if (!cloudAdmin) {
    box.innerHTML = `<p class="bqp-note">Ce compte n'est pas encore administrateur du Burger Quiz. Entrez le code d'administration, une seule fois.</p>
      <form id="cloud-claim"><label class="bqp-label" for="cl-code">Code d'administration</label><input type="text" id="cl-code" required autocomplete="off" style="width:100%">
      <div style="display:flex;gap:10px;margin-top:18px"><button class="btn btn-yellow">Valider</button>${out}</div></form>`;
    bindOut(); $('cl-out').type = 'button';
    $('cloud-claim').onsubmit = async e => {
      e.preventDefault();
      try {
        if (!await BQ_CLOUD.claim($('cl-code').value)) { toast('Code incorrect ou déjà utilisé.', ERR); return; }
        await refreshCloud(); renderCloud();
      } catch (err) { toast('Validation impossible : ' + err.message, ERR); }
    };
    return;
  }
  let rows;
  try { rows = (await BQ_CLOUD.listAll()).filter(p => !p.is_template); }
  catch (e) { box.innerHTML = `<p class="bqp-note">Lecture impossible : ${esc(e.message)}</p>`; return; }
  const cur = rows.find(p => p.id === currentListId), name = getListName(currentListId);
  box.innerHTML = `<div class="row"><div class="txt"><div class="main">${esc(name || 'Partie sans nom')}</div>
      <div class="sub">${slides.length} slides dans ce navigateur, ${cur ? 'enregistrée en ligne le ' + new Date(cur.updated_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : 'pas encore en ligne'}</div></div>
      <button class="btn btn-yellow" id="cl-save">Enregistrer en ligne</button></div>
    <p class="bqp-note" style="margin:10px 0 0">Une partie publiée est jouable par tous depuis la page d'accueil, photos des candidats comprises.</p>
    <label class="bqp-note" style="display:flex;gap:8px;align-items:center;margin-top:12px;cursor:pointer"><input type="checkbox" id="cl-auto" ${localStorage.bq_autosave === '0' ? '' : 'checked'}> Enregistrer en ligne automatiquement après chaque modification</label>
    <span class="bqp-label">Mes parties en ligne</span>` +
    (rows.map(p => `<div class="row"><div class="txt"><div class="main">${esc(p.name)}</div><div class="sub">${p.published ? 'Publiée sur l\'accueil' : 'Privée'}</div></div>
      <button class="icon-btn" data-open="${esc(p.id)}">Ouvrir ici</button>
      <button class="icon-btn" data-pub="${esc(p.id)}" data-v="${p.published ? '' : '1'}">${p.published ? 'Dépublier' : 'Publier'}</button>
      <button class="icon-btn" data-del="${esc(p.id)}" aria-label="Supprimer en ligne">✕</button></div>`).join('') || '<p class="bqp-note">Aucune partie en ligne.</p>') +
    `<div style="margin-top:18px">${out}</div>`;
  bindOut();
  const busy = async (btn, fn) => {
    btn.disabled = true;
    try { await fn(); } catch (e) { toast('Échec : ' + e.message, ERR); }
    await renderCloud();
  };
  $('cl-auto').onchange = e => { localStorage.bq_autosave = e.target.checked ? '1' : '0'; autosaveSoon(); };
  $('cl-save').onclick = e => busy(e.target, async () => {
    if (!name) { toast('Donnez d\'abord un nom à la partie (bouton Liste, Renommer).', ERR); return; }
    if (!slides.length) { toast('Cette partie est vide.', ERR); return; }
    if (cur && !confirm('Remplacer la version en ligne par celle de ce navigateur ?')) return;
    const { tooBig, updatedAt } = await BQ_CLOUD.saveParty(getQLists().find(l => l.id === currentListId), !!cur?.published, m => toast(m, '#2563eb'));
    noteSaved(currentListId, updatedAt);
    toast(tooBig.length ? 'Enregistrée, sauf les fichiers de plus de 50 Mo : ' + tooBig.join(', ') : 'Partie enregistrée en ligne', tooBig.length ? ERR : OK);
  });
  box.querySelectorAll('[data-open]').forEach(b => b.onclick = () => busy(b, async () => {
    if (getQLists().some(l => l.id === b.dataset.open) && !confirm('Remplacer la version de ce navigateur par celle en ligne ?')) return;
    await BQ_CLOUD.openParty(b.dataset.open, m => toast(m, '#2563eb'));
    switchList(b.dataset.open);
    toast('Partie ouverte', OK);
  }));
  box.querySelectorAll('[data-pub]').forEach(b => b.onclick = () => busy(b, () => BQ_CLOUD.setPublished(b.dataset.pub, !!b.dataset.v)));
  box.querySelectorAll('[data-del]').forEach(b => b.onclick = () => busy(b, async () => {
    if (confirm('Supprimer cette partie en ligne ? La copie de ce navigateur reste.')) await BQ_CLOUD.removeParty(b.dataset.del);
  }));
}

function openOther() { window.open('autrement.html?list=' + encodeURIComponent(currentListId)); }
function openSheet() { window.open('fiche.html?list=' + encodeURIComponent(currentListId)); }

BQ_BANK.load().catch(() => {});
refreshCloud();

/* ─── Blind test avec ses propres sons : un slide par fichier ────────── */
async function importBlind(files) {
  files = [...files].filter(f => f.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a)$/i.test(f.name));
  if (!files.length) { toast('Choisissez des fichiers son (MP3, WAV, OGG ou M4A).', ERR); return; }
  const nice = f => f.name.replace(/\.[^.]+$/, '').replace(/^\d+[\s._-]+/, '').replace(/_/g, ' ').trim();
  const box = document.createElement('div');
  box.innerHTML = '<p class="bqp-note" style="margin-bottom:12px">Vérifiez les titres : ce sont les réponses. Les mauvaises réponses viennent de vos autres morceaux.</p>' +
    files.map((f, i) => `<div class="row"><div class="txt"><input type="text" data-i="${i}" value="${esc(nice(f))}" aria-label="Titre ${i + 1}" style="width:100%"></div></div>`).join('') +
    '<label class="bqp-label" for="bl-len">Durée de chaque extrait, en secondes</label><input type="text" id="bl-len" value="15" inputmode="numeric" style="width:90px">';
  const go = document.createElement('button'); go.className = 'btn btn-yellow'; go.textContent = files.length > 1 ? `Créer ${files.length} slides` : 'Créer le slide';
  go.onclick = async () => {
    go.disabled = true;
    const names = [...box.querySelectorAll('[data-i]')].map((x, i) => x.value.trim() || nice(files[i])), len = Math.max(3, parseInt($('bl-len').value) || 15);
    let order = slides.length;
    for (const [i, f] of files.entries()) {
      const traps = BQ_BANK.shuffle([...new Set(names)].filter(n => n !== names[i])).slice(0, 3);
      for (const t of BQ_BANK.shuffle(BQ_AIRS.titles)) if (traps.length < 3 && t !== names[i]) traps.push(t);
      const four = BQ_BANK.shuffle([names[i], ...traps]), mediaName = `blind-${BQ_DB.uuid().slice(0, 8)}-${f.name}`;
      await BQ_DB.putMedia(mediaName, f);
      await BQ_DB.putSlide({ id: BQ_DB.uuid(), listId: currentListId, order: order++, type: 'N', variant: 'blind', question: 'Quel est ce morceau ?', answerA: four[0], answerB: four[1], answerC: four[2], answerD: four[3],
        correctAnswer: 'ABCD'[four.indexOf(names[i])], clipStart: '0', clipLength: String(len), mediaName, mediaType: f.type });
    }
    $('tool-modal').classList.remove('open');
    await loadAll();
    toast(`${files.length} blind test${files.length > 1 ? 's' : ''} ajouté${files.length > 1 ? 's' : ''} à la fin de la partie`, OK);
  };
  const grow = document.createElement('span'); grow.className = 'grow';
  openTool('Blind test avec vos sons', [box], [grow, go]);
}
$('blind-files').onchange = e => { importBlind(e.target.files); e.target.value = ''; };

/* ─── Changer le public d'une partie déjà créée ──────────────────────── */
function openPublic() {
  const box = document.createElement('div'); box.className = 'cmp-tpls'; box.style.gridTemplateColumns = '1fr'; box.innerHTML = PUBLIC_HTML();
  box.onclick = async e => {
    const p = e.target.closest('[data-public]')?.dataset.public; if (!p) return;
    const lists = getQLists(), l = lists.find(x => x.id === currentListId); if (!l) return;
    l.public = p; saveQLists(lists); setPublic(p); box.innerHTML = PUBLIC_HTML();
    const bad = slides.filter(s => s.public && s.public !== 'colo' && !BQ_BANK.suits(s.public, p));
    // Le Burger de la mort est une liste à part : on en tire une nouvelle
    const data = loadBDMData(), burger = data.find(x => x.id === l.bdmId);
    if (burger?.questions.some(q => q.public && q.public !== 'colo' && !BQ_BANK.suits(q.public, p)) && await bankReady()) { burger.questions = BQ_BANK.toBdmQuestions(BQ_BANK.pick('B', 10)); saveBDMData(data); }
    if (bad.length && confirm(`${bad.length} question${bad.length > 1 ? 's ne conviennent' : ' ne convient'} pas au mode ${BQ_BANK.PUBLICS[p].name}. Les remplacer ?`)) await swapMany(bad.map(s => s.id));
    toast(`Partie en mode ${BQ_BANK.PUBLICS[p].name}`, OK);
  };
  openTool('À qui s\'adresse cette partie ?', [box]);
}
