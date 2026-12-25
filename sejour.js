/* Questions sur le séjour et images mystères du centre. Chargé après invites.js et admin-outils.js. */

// Ajoute des questions à la partie ouverte : chacune rejoint les autres de son épreuve, juste après la dernière
async function addQuestions(list, what) {
  const at = slides.length;
  for (const [i, q] of list.entries()) await BQ_DB.putSlide({ id: BQ_DB.uuid(), listId: currentListId, order: at + i, type: q.type, ...q.data });
  const all = await readList(currentListId), old = all.slice(0, at);
  for (const t of new Set(list.map(q => q.type))) {
    const fresh = all.slice(at).filter(s => s.type === t), last = old.map(s => s.type).lastIndexOf(t);
    old.splice(last < 0 ? old.length : last + 1, 0, ...fresh);
  }
  await reorder(old);
  byId('tool-modal').classList.remove('open'); await loadAll();
  toast(`${list.length} question${list.length > 1 ? 's' : ''} ${what} ajoutée${list.length > 1 ? 's' : ''}`, GREEN);
}
const fourAnswers = (right, wrong) => {
  const opts = BQ_BANK.shuffle([right, ...wrong]);
  return { answerA: opts[0], answerB: opts[1], answerC: opts[2], answerD: opts[3], correctAnswer: 'ABCD'[opts.indexOf(right)] };
};

/* ─── Questions sur notre séjour ────────────────────────────────────── */
const STAY = {
  cook:     { label: 'Prénom du cuisinier ou de la cuisinière', ex: 'Michel', q: () => 'Qui prépare nos repas ici ?', pool: ['Bernard', 'Sylvie', 'Mamadou', 'Josette', 'Karim', 'Brigitte'], fun: ['Un raton laveur très organisé', 'Le micro-ondes, tout seul', 'Personne, ça pousse dans l\'assiette'] },
  dish:     { label: 'Le plat que tout le monde a adoré', ex: 'Les lasagnes', q: () => 'Quel plat a fait le plus d\'heureux au séjour ?', pool: ['Les pâtes à la bolognaise', 'Le hachis parmentier', 'La pizza', 'Le poulet frites', 'Les crêpes', 'Le couscous'], fun: ['L\'eau tiède, en entrée', 'Le deuxième bout de pain', 'La nappe, à la sauce tomate'] },
  place:    { label: 'Ville ou village du séjour', ex: 'Saint-Jean-de-Monts', q: () => 'Dans quelle commune sommes-nous ?', pool: ['Trifouilly-les-Oies', 'Montcuq', 'Plougastel', 'Villard-de-Lans', 'La Bourboule', 'Port-Leucate'], fun: ['Nulle part, le GPS s\'est arrêté avant', 'À côté du car', 'Au fond, à gauche'] },
  center:   { label: 'Nom du centre', ex: 'Les Hirondelles', q: () => 'Comment s\'appelle notre centre ?', pool: ['Les Mouettes', 'Le Grand Chêne', 'Les Marmottes', 'La Source', 'Les Embruns', 'Le Petit Bois'], fun: ['Le Palace, d\'après le directeur', 'L\'Hôtel des Chaussettes', 'Chez nous, mais en plus grand'] },
  best:     { label: 'L\'activité préférée', ex: 'Le canoë', q: () => 'Quelle activité a eu le plus de succès ?', pool: ['L\'accrobranche', 'Le canoë', 'La piscine', 'Le tir à l\'arc', 'L\'équitation', 'La grande chasse au trésor'], fun: ['La vaisselle', 'La recherche de la chaussette', 'Le rangement de la chambre'] },
  outing:   { label: 'Une sortie du séjour', ex: 'Le zoo', q: () => 'Où sommes-nous allés en sortie ?', pool: ['Au zoo', 'À la plage', 'Au château', 'À la ferme', 'À l\'aquarium', 'Au marché'], fun: ['Au bout du parking', 'Deux fois au même rond-point', 'Au rayon des yaourts'] },
  lost:     { label: 'Un objet perdu, puis retrouvé', ex: 'La gourde bleue', q: () => 'Quel objet a disparu avant d\'être retrouvé ?', pool: ['Une casquette', 'Un maillot de bain', 'Une gourde', 'Une lampe de poche', 'Un doudou', 'Une basket'], fun: ['Le sommeil des animateurs', 'La patience du directeur', 'Le mot « chut »'] },
  joke:     { label: 'La blague ou la phrase du séjour', ex: 'On n\'est pas en retard, on est en avance pour demain', q: () => 'Quelle phrase a-t-on le plus entendue ?', pool: ['Chut !', 'C\'est quand qu\'on mange ?', 'Qui a vu ma serviette ?', 'On se met en rang !', 'Encore cinq minutes !'], fun: ['Je range tout de suite', 'Non merci, plus de dessert', 'J\'adore me coucher tôt'] },
  song:     { label: 'La chanson du séjour', ex: 'La tribu de Dana', q: () => 'Quelle chanson a tourné en boucle ?', pool: ['La Macarena', 'Alouette', 'Le générique de Pokémon', 'Libérée, délivrée', 'Dans la ferme de Mathurin'], fun: ['Le bip du four de la cuisine', 'Le ronflement de la chambre 4', 'La sonnerie du réveil'] },
  wake:     { label: 'L\'heure du réveil', ex: '8 h 30', q: () => 'À quelle heure se lève-t-on ici ?', pool: ['7 h 15', '7 h 45', '8 h 15', '9 h', '9 h 30'], fun: ['Trop tôt', 'Quand le voisin de chambre tousse', 'À midi, mais seulement en rêve'] },
  weather:  { label: 'Le temps du plus mauvais jour', ex: 'Un orage', q: () => 'Quel temps avons-nous eu le pire jour ?', pool: ['Un orage', 'Du brouillard', 'Une pluie sans fin', 'De la grêle', 'Un vent à décorner les bœufs'], fun: ['Une pluie de chaussettes', 'Un soleil, mais timide', 'De la neige, dans le congélateur'] },
  count:    { label: 'Combien d\'enfants au séjour ?', ex: '42', q: () => 'Combien sommes-nous au séjour ?', num: true, fun: ['Trop pour la salle de bain', 'Un de plus qu\'hier, c\'est louche', 'Demandez à la feuille d\'appel'] },
  animal:   { label: 'Un animal croisé pendant le séjour', ex: 'Un écureuil', q: () => 'Quel animal avons-nous croisé ?', pool: ['Un renard', 'Un écureuil', 'Une chèvre', 'Un hérisson', 'Un crabe', 'Un chevreuil'], fun: ['Un dragon, mais de loin', 'Un moustique géant, dans la chambre 2', 'Le chat du voisin, déguisé'] },
  leader:   { label: 'L\'animateur qui chante tout le temps (avec son accord)', ex: 'Inès', q: () => 'Quel animateur chante du matin au soir ?', pool: ['Le directeur', 'Le chauffeur du car', 'Le surveillant de baignade', 'L\'infirmière'], fun: ['Le lavabo du premier étage', 'Tous, et en même temps', 'La porte qui grince'] },
};
function stayQuestions(info) {
  return Object.entries(STAY).flatMap(([k, f]) => {
    const right = (info[k] || '').trim(); if (!right) return [];
    let pool = f.pool;
    if (f.num) { const n = parseInt(right, 10); if (!n) return []; pool = [n + 7, Math.max(2, n - 5), n + 15, n + 3].map(String); }
    const wrong = [], ok = v => ![right, ...wrong].some(w => BQ_CONTROLE.same(w) === BQ_CONTROLE.same(v));
    for (const v of BQ_BANK.shuffle(pool)) if (wrong.length < 2 && ok(v)) wrong.push(v);
    return [{ type: 'N', data: { question: f.q(), ...fourAnswers(right, [...wrong, BQ_BANK.shuffle(f.fun)[0]]) } }];
  });
}
function openStay() {
  let saved = {}; try { saved = JSON.parse(localStorage.bq_sejour || '{}'); } catch (_) {}
  const grid = mk('div', { className: 'guest-grid' }), res = mk('div'), own = mk('div'); let made = [];
  for (const [k, f] of Object.entries(STAY)) { const i = mk('input', { type: 'text', value: saved[k] || '', placeholder: f.ex, maxLength: 70 }); i.dataset.k = k; grid.append(mk('label', {}, f.label, i)); }
  const extra = (q = {}) => { const r = mk('div', { className: 'guest' }), g = mk('div', { className: 'guest-grid' }); [['q', 'Votre question', 'Qui a gagné la course en sac ?'], ['a', 'Bonne réponse', 'La chambre 3'], ['b', 'Piège', 'La chambre 5'], ['c', 'Piège', 'Les animateurs'], ['d', 'Réponse drôle', 'Le sac']].forEach(([k, label, ph]) => { const i = mk('input', { type: 'text', value: q[k] || '', placeholder: ph, maxLength: 120 }); i.dataset.k = k; g.append(mk('label', {}, label, i)); }); r.append(g, mk('button', { className: 'btn btn-gray btn-small', style: 'margin-top:10px', textContent: 'Retirer', onclick: () => r.remove() })); return r; };
  (saved.own || []).forEach(q => own.append(extra(q)));
  const values = box => Object.fromEntries([...box.querySelectorAll('input')].map(i => [i.dataset.k, i.value.trim()]));
  const add = mk('button', { className: 'btn btn-yellow', textContent: 'Ajouter à la partie', disabled: true, onclick: () => { const boxes = res.querySelectorAll('input'); addQuestions(made.filter((_, i) => boxes[i].checked), 'sur le séjour'); } });
  const count = () => { const n = [...res.querySelectorAll('input')].filter(i => i.checked).length; add.disabled = !n; add.textContent = n ? `Ajouter ${n} question${n > 1 ? 's' : ''} à la partie` : 'Ajouter à la partie'; };
  openTool('Questions sur notre séjour', [
    mk('p', { className: 'bqp-note', style: 'margin-bottom:14px', textContent: 'Remplissez ce que vous voulez, laissez le reste vide : les mauvaises réponses s\'écrivent toutes seules. Évitez le nom de famille des enfants, et demandez son accord à toute personne citée.' }),
    grid, own, mk('button', { className: 'btn btn-gray', style: 'margin-top:12px', textContent: '+ Une question à vous', onclick: () => own.append(extra()) }), mk('div', { style: 'height:16px' }), res],
    [mk('span', { className: 'grow' }), mk('button', { className: 'btn btn-gray', textContent: '🪄 Écrire les questions', onclick: () => {
      const info = values(grid), mine = [...own.children].map(values).filter(q => q.q && q.a);
      localStorage.bq_sejour = JSON.stringify({ ...info, own: mine });
      made = [...stayQuestions(info), ...mine.map(q => ({ type: 'N', data: { question: q.q, ...fourAnswers(q.a, [q.b || 'Personne', q.c || 'Tout le monde', q.d || 'La réponse D, comme d\'habitude']) } }))];
      res.replaceChildren(...(made.length ? made.map(q => { const bad = BQ_CONTROLE.question(q.data, 'N', 'colo'); return mk('label', { className: 'row' }, mk('input', { type: 'checkbox', checked: !bad.length, onchange: count }), mk('div', { className: 'txt' }, mk('div', { className: 'main', textContent: q.data.question }), mk('div', { className: 'sub', textContent: (bad.length ? '⚠️ ' + bad.join(', ') + '  ·  ' : '') + 'ABCD'.split('').map(l => (l === q.data.correctAnswer ? '✓ ' : '') + q.data['answer' + l]).join('  ·  ') }))); })
        : [mk('p', { className: 'bqp-note', textContent: 'Remplissez au moins une case.' })]));
      count(); res.scrollIntoView({ behavior: 'smooth' });
    } }), add], true);
}

/* ─── Images mystères : des objets du centre pris en photo ──────────── */
const PLACE_TRAPS = ['Une poignée de porte', 'Un extincteur', 'Le robinet de la douche', 'Une raquette', 'La cloche du repas', 'Un ballon dégonflé', 'Le panneau de basket', 'Une lampe de poche', 'Un plateau de cantine', 'Le portail', 'Un banc', 'La boîte aux lettres', 'Un tapis de gym', 'Une échelle de lit'];
const PLACE_FUN = ['Le trésor du directeur', 'Un vaisseau spatial en panne', 'Ce qui fait du bruit la nuit', 'Une œuvre d\'art contemporain', 'La chaussette perdue de lundi'];
const shrink = file => new Promise((ok, no) => {
  const i = new Image(), u = URL.createObjectURL(file);
  i.onload = () => { const k = Math.min(1, 1400 / Math.max(i.width, i.height)), c = mk('canvas', { width: Math.round(i.width * k), height: Math.round(i.height * k) }); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(b => b ? ok(b) : no(new Error('image illisible')), 'image/jpeg', 0.85); };
  i.onerror = () => { URL.revokeObjectURL(u); no(new Error('image illisible')); };
  i.src = u;
});
function openPlacePhotos() {
  const list = mk('div'), shots = [];
  const add = mk('button', { className: 'btn btn-yellow', textContent: 'Ajouter à la partie', disabled: true, onclick: async () => {
    add.disabled = true;
    const all = shots.filter(s => s.name.value.trim()), out = [];
    for (const s of all) {
      const right = s.name.value.trim(), file = `centre-${BQ_DB.uuid().slice(0, 8)}.jpg`;
      const others = [...BQ_BANK.shuffle(all.filter(o => o !== s).map(o => o.name.value.trim())), ...BQ_BANK.shuffle(PLACE_TRAPS)], wrong = [];
      for (const v of others) if (wrong.length < 2 && ![right, ...wrong].some(w => BQ_CONTROLE.same(w) === BQ_CONTROLE.same(v))) wrong.push(v);
      await BQ_DB.putMedia(file, s.blob);
      out.push({ type: 'N', data: { variant: 'image', question: 'Qu\'est-ce que c\'est, ici, au centre ?', ...fourAnswers(right, [...wrong, BQ_BANK.shuffle(PLACE_FUN)[0]]), mediaName: file, mediaType: 'image/jpeg' } });
    }
    await addQuestions(out, 'en photo');
  } });
  const count = () => { const n = shots.filter(s => s.name.value.trim()).length; add.disabled = !n; add.textContent = n ? `Ajouter ${n} image${n > 1 ? 's' : ''} mystère${n > 1 ? 's' : ''}` : 'Ajouter à la partie'; };
  const input = mk('input', { type: 'file', accept: 'image/*', multiple: true, style: 'display:none', onchange: async e => {
    for (const f of [...e.target.files]) {
      try {
        const blob = await shrink(f), name = mk('input', { type: 'text', placeholder: 'Qu\'est-ce que c\'est ? Ex : La cloche du repas', maxLength: 60, oninput: count }), img = mk('img', { src: URL.createObjectURL(blob), alt: '' }), s = { blob, name };
        name.style.flex = '1'; name.setAttribute('aria-label', 'Nom de l\'objet photographié');
        const row = mk('div', { className: 'row' }, img, name, mk('button', { className: 'icon-btn', textContent: '✕', title: 'Retirer cette photo', onclick: () => { shots.splice(shots.indexOf(s), 1); row.remove(); count(); } }));
        shots.push(s); list.append(row);
      } catch (_) { toast(`« ${f.name} » n'est pas une image lisible.`, RED); }
    }
    e.target.value = ''; count();
  } });
  input.id = 'place-files';
  openTool('Images mystères du centre', [
    mk('p', { className: 'bqp-note', style: 'margin-bottom:12px', textContent: 'Photographiez de près des objets du centre : une poignée, une cloche, un bout de tente. À l\'écran, l\'image se dévoile petit à petit. Ne photographiez pas les enfants.' }),
    input, mk('button', { className: 'btn btn-gray', textContent: '📷 Prendre ou choisir des photos', onclick: () => input.click() }), mk('div', { style: 'height:12px' }), list],
    [mk('span', { className: 'grow' }), add], true);
}
