/* Groupes d'enfants de l'administration : âge, questions déjà posées, reprise des groupes d'AniGame. Chargé après admin-outils.js. */
const AGE_LABEL = a => BQ_BANK.AGES[a] || 'Tous les âges';
const BRACKET = years => years < 9 ? 6 : years < 12 ? 9 : years < 15 ? 12 : 15;

function groupOptions(sel = BQ_BANK.group) {
  return '<option value="">Aucun groupe en particulier</option>' + BQ_BANK.groups().map(g => `<option value="${escAttr(g.id)}" ${g.id === sel ? 'selected' : ''}>${escHtml(g.name)}${g.age ? `, ${AGE_LABEL(g.age)}` : ''}</option>`).join('');
}
function patchGroup(id, fields) { BQ_BANK.saveGroups(BQ_BANK.groups().map(g => g.id === id ? { ...g, ...fields } : g)); }

// Fenêtre « Mes groupes ». done() est appelée après chaque changement.
function openGroups(done = () => {}) {
  const redraw = () => { openGroups(done); done(); };
  const age = (value, onchange) => { const s = mk('select', { onchange }); s.append(...[['', 'Tous les âges'], ...Object.entries(BQ_BANK.AGES)].map(([v, t]) => mk('option', { value: v, textContent: t, selected: String(value || '') === v }))); s.setAttribute('aria-label', 'Âge du groupe'); return s; };
  const rows = BQ_BANK.groups().map(g => {
    const n = Object.keys(g.played || {}).length;
    return mk('div', { className: 'row' }, mk('div', { className: 'txt' }, mk('div', { className: 'main', textContent: g.name }), mk('div', { className: 'sub', textContent: n ? `${n} question${n > 1 ? 's' : ''} déjà posée${n > 1 ? 's' : ''}` : 'Aucune question posée pour le moment' })),
      age(g.age, e => { patchGroup(g.id, { age: +e.target.value || 0 }); redraw(); }),
      mk('button', { className: 'btn btn-gray btn-small', textContent: g.kids?.length ? `🧒 ${g.kids.length}` : '🧒 Enfants', title: 'Prénoms des enfants du groupe', onclick: () => openKids(g.id, () => redraw()) }),
      mk('button', { className: 'btn btn-gray btn-small', textContent: 'Renommer', onclick: () => { const v = (prompt('Nom du groupe :', g.name) || '').trim().slice(0, 40); if (v) { patchGroup(g.id, { name: v }); redraw(); } } }),
      n ? mk('button', { className: 'btn btn-gray btn-small', textContent: 'Tout oublier', title: 'Oublier les questions déjà posées à ce groupe', onclick: () => { if (confirm(`Oublier les questions déjà posées à « ${g.name} » ? Elles pourront revenir.`)) { patchGroup(g.id, { played: {} }); redraw(); } } }) : null,
      mk('button', { className: 'btn btn-gray btn-small', textContent: '🗑', title: 'Supprimer ce groupe', onclick: () => { if (confirm(`Supprimer le groupe « ${g.name} » ? Ses parties restent.`)) { BQ_BANK.saveGroups(BQ_BANK.groups().filter(x => x.id !== g.id)); if (BQ_BANK.group === g.id) BQ_BANK.group = ''; redraw(); } } }));
  });
  const name = mk('input', { type: 'text', placeholder: 'Ex : Les Loutres', maxLength: 40 }), a = age('', () => {});
  name.setAttribute('aria-label', 'Nom du nouveau groupe');
  const add = () => { const v = name.value.trim(); if (!v) return name.focus(); BQ_BANK.saveGroups([...BQ_BANK.groups(), { id: BQ_DB.uuid(), name: v, age: +a.value || 0, played: {} }]); redraw(); };
  name.onkeydown = e => { if (e.key === 'Enter') add(); };
  openTool('Mes groupes', [mk('p', { className: 'bqp-note', style: 'margin-bottom:12px', textContent: 'Un groupe retient les questions qu\'il a déjà eues : la partie suivante les évite. Tout reste sur cet ordinateur.' }), ...rows,
    mk('div', { className: 'row', style: 'gap:8px' }, name, a, mk('button', { className: 'btn btn-yellow btn-small', textContent: 'Ajouter', onclick: add }))]);
  name.style.flex = '1';
}

// Avant de garder une question : ce qui cloche, et l'accord de la personne
function okToKeep(datas, type) {
  const bad = [...new Set(datas.flatMap(d => BQ_CONTROLE.question(d, type, BQ_BANK.public)))];
  return !bad.length || confirm('À relire avant de garder cette question :\n\n' + bad.map(b => '- ' + b).join('\n') + '\n\nLa garder quand même ?');
}

/* ─── Prénoms du groupe, et équipes formées d'avance ────────────────── */
const kidList = text => [...new Set(text.split(/[\n,;]+/).map(x => x.trim().slice(0, 20)).filter(Boolean))].slice(0, 60);
function openKids(id, back) {
  const g = BQ_BANK.groups().find(x => x.id === id), area = mk('textarea', { rows: 10, value: (g.kids || []).join('\n'), style: 'width:100%;background:#111;border:1px solid #444;border-radius:6px;color:#eee;padding:10px;font:16px Arial' });
  area.setAttribute('aria-label', 'Prénoms, un par ligne');
  openTool('Enfants de « ' + g.name + ' »', [mk('p', { className: 'bqp-note', style: 'margin-bottom:10px', textContent: 'Un prénom par ligne, sans nom de famille. La liste reste sur cet appareil : elle n\'est ni publiée ni partagée.' }), area],
    [mk('span', { className: 'grow' }), mk('button', { className: 'btn btn-yellow', textContent: 'Garder', onclick: () => { patchGroup(id, { kids: kidList(area.value) }); back(); } })]);
}

const squadPick = { groups: new Set(), mix: false, n: 4 };
function openSquads() {
  const groups = BQ_BANK.groups(), chosen = groups.filter(g => squadPick.groups.has(g.id)), kids = chosen.flatMap(g => g.kids || []);
  const line = (type, checked, text, onchange, disabled) => mk('label', { className: 'row' }, mk('input', { type, checked, disabled, onchange }), mk('span', { className: 'txt', textContent: text }));
  const n = squadPick.mix ? squadPick.n : chosen.length, ok = squadPick.mix ? kids.length >= n : n >= 2 && n <= BQ_TEAMS.MAX;
  const size = mk('select', { disabled: !squadPick.mix, onchange: e => { squadPick.n = +e.target.value; openSquads(); } }, ...Array.from({ length: BQ_TEAMS.MAX - 1 }, (_, i) => mk('option', { value: i + 2, textContent: `${i + 2} équipes`, selected: squadPick.n === i + 2 })));
  size.setAttribute('aria-label', 'Nombre d\'équipes');
  const now = BQ_SUITE.squads(currentListId);
  openTool('Former les équipes', [
    mk('p', { className: 'bqp-note', textContent: 'Pour la partie ouverte. Les équipes s\'affichent avant de lancer le jeu, et chaque enfant qui entre son prénom sur un téléphone arrive dans la bonne sauce.' }),
    groups.length ? mk('span', { className: 'bqp-label', textContent: 'Qui joue ?' }) : mk('p', { className: 'bqp-note', style: 'margin-top:12px', textContent: 'Aucun groupe pour le moment.' }),
    ...groups.map(g => line('checkbox', squadPick.groups.has(g.id), g.name + (g.kids?.length ? `, ${g.kids.length} enfant${g.kids.length > 1 ? 's' : ''}` : ', prénoms non remplis'), e => { squadPick.groups[e.target.checked ? 'add' : 'delete'](g.id); openSquads(); })),
    mk('button', { className: 'btn btn-gray btn-small', textContent: 'Mes groupes et leurs enfants', onclick: () => openGroups() }),
    mk('span', { className: 'bqp-label', textContent: 'Comment ?' }),
    line('radio', !squadPick.mix, 'Un groupe par équipe', () => { squadPick.mix = false; openSquads(); }),
    line('radio', squadPick.mix, 'Mélanger les groupes, chaque équipe reçoit autant d\'enfants de chacun', () => { squadPick.mix = true; openSquads(); }), size,
    now ? mk('div', { style: 'margin-top:16px' }, mk('span', { className: 'bqp-label', textContent: 'Équipes de cette partie' }), ...Object.entries(now).map(([t, q]) => mk('p', { className: 'bqp-note', textContent: `${BQ_TEAMS.name(t)}${q.name ? ' (' + q.name + ')' : ''} : ${q.kids.join(', ') || 'sans prénoms'}` })),
      mk('button', { className: 'btn btn-gray btn-small', style: 'margin-top:8px', textContent: 'Défaire ces équipes', onclick: () => { BQ_SUITE.saveSquads(currentListId, null); openSquads(); } })) : null].filter(Boolean),
    [mk('span', { className: 'grow', textContent: ok ? '' : squadPick.mix ? 'Il faut au moins un enfant par équipe.' : `Cochez de 2 à ${BQ_TEAMS.MAX} groupes.` }), mk('button', { className: 'btn btn-yellow', textContent: now ? 'Refaire les équipes' : 'Former les équipes', disabled: !ok, onclick: () => makeSquads(chosen, n) })]);
}
function makeSquads(chosen, n) {
  const teams = BQ_TEAMS.grow(['mayo', 'ketchup'], n), out = {};
  if (squadPick.mix) {
    teams.forEach(t => { out[t] = { name: '', kids: [] }; });
    chosen.flatMap(g => BQ_BANK.shuffle([...(g.kids || [])])).forEach((k, i) => out[teams[i % n]].kids.push(k));
  } else chosen.forEach((g, i) => { out[teams[i]] = { name: g.name, kids: g.kids || [] }; });
  BQ_SUITE.saveSquads(currentListId, out);
  const lists = getQLists(), l = lists.find(x => x.id === currentListId); l.teams = n; saveQLists(lists);
  openSquads(); toast('Équipes formées', GREEN);
}

/* ─── Groupes envoyés par « Ma colo » (AniGame, même adresse) ───────── */
// Lus une fois, puis effacés : { v: 1, groupes: [{ id, nom, age, enfants: [prénoms] }] }
function readMaColo() {
  let d = null; try { d = JSON.parse(localStorage.bq_macolo || 'null'); } catch (_) {}
  delete localStorage.bq_macolo;
  if (location.hash === '#macolo') history.replaceState(null, '', location.pathname);
  // AniGame donne 24 heures pour les reprendre
  if (!(Date.now() - d?.at < 864e5)) return;
  const groups = (d?.v === 1 && Array.isArray(d.groupes) ? d.groupes : []).slice(0, 40).map(g => ({ from: String(g?.id || g?.nom || '').slice(0, 80), name: String(g?.nom || '').trim().slice(0, 40), age: +g?.age > 0 ? BRACKET(+g.age) : 0, kids: kidList(Array.isArray(g?.enfants) ? g.enfants.map(String).join('\n') : '') })).filter(g => g.name);
  if (!groups.length) return;
  openTool('Groupes de « Ma colo »', [mk('p', { className: 'bqp-note', style: 'margin-bottom:10px', textContent: 'Ils deviennent vos groupes ici. Un groupe déjà repris est mis à jour et garde sa mémoire des questions.' }),
    ...groups.map(g => mk('p', { className: 'bqp-note', textContent: `${g.name}, ${AGE_LABEL(g.age)} : ${g.kids.length} enfant${g.kids.length > 1 ? 's' : ''}` }))],
    [mk('span', { className: 'grow' }), mk('button', { className: 'btn btn-gray', textContent: 'Non merci', onclick: () => byId('tool-modal').classList.remove('open') }), mk('button', { className: 'btn btn-yellow', textContent: 'Reprendre ces groupes', onclick: () => {
      const mine = BQ_BANK.groups();
      for (const g of groups) { const old = mine.find(x => x.from === g.from) || mine.find(x => !x.from && x.name === g.name); if (old) Object.assign(old, g); else mine.push({ id: BQ_DB.uuid(), played: {}, ...g }); squadPick.groups.add((old || mine.at(-1)).id); }
      BQ_BANK.saveGroups(mine); openSquads();
    } })]);
}
addEventListener('load', () => { if (localStorage.bq_macolo) readMaColo(); });
