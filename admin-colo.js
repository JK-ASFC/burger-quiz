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
