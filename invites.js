/* Questions personnalisées : quelques infos sur vos invités, et des questions prêtes à jouer. */
const GUESTS = (() => {
  const de = n => /^[aeiouyhàâéèêëîïôöûü]/i.test(n) ? 'd\'' + n : 'de ' + n;
  // Pour chaque info : la question, des réponses plausibles et une réponse absurde
  const FACTS = {
    food:  { label: 'Plat préféré', ex: 'La raclette', q: n => `Quel est le plat préféré ${de(n)} ?`, s: v => `ne dit jamais non à ce plat : ${v}`,
      pool: ['La raclette', 'Les lasagnes', 'Le couscous', 'La blanquette', 'Les sushis', 'Le poulet frites', 'La tartiflette', 'La pizza', 'Les moules frites', 'Le gratin dauphinois'],
      fun: ['Tout ce qui se trouve dans l\'assiette du voisin', 'Le fond du paquet de chips', 'Un verre d\'eau, mais gratuit', 'La même chose que vous, mais en plus grand'] },
    hobby: { label: 'Passion ou loisir', ex: 'Le jardinage', q: n => `Que fait ${n} de son temps libre ?`, s: v => `y passe ses week-ends : ${v}`,
      pool: ['Le jardinage', 'Le tricot', 'La pétanque', 'Le karaoké', 'La course à pied', 'Les jeux vidéo', 'Les puzzles', 'La pêche', 'La brocante', 'La danse'],
      fun: ['Chercher ses clés', 'Dire « on y va » sans se lever', 'Répondre « j\'arrive » depuis son lit', 'Regarder tourner la machine à laver'] },
    fear:  { label: 'Grande peur', ex: 'Les araignées', q: n => `Quelle est la plus grande peur ${de(n)} ?`, s: v => `prend ses jambes à son cou dans ce cas : ${v}`,
      pool: ['Les araignées', 'Le vide', 'Les clowns', 'Le noir', 'Les serpents', 'L\'avion', 'Les pigeons', 'Le dentiste', 'Les guêpes'],
      fun: ['Un téléphone à 3 % de batterie', 'La question « et toi, tu fais quoi dans la vie ? »', 'Le partage de l\'addition', 'Un message vocal de sept minutes'] },
    habit: { label: 'Manie ou petite habitude', ex: 'Arriver en retard', q: n => `Quelle est la petite manie ${de(n)} ?`, s: v => `fait ça tout le temps : ${v}`,
      pool: ['Arriver en retard', 'Parler pendant les films', 'Perdre son téléphone', 'Raconter deux fois la même histoire', 'Couper la parole', 'Chanter sous la douche', 'Finir les assiettes des autres', 'Prendre tout en photo'],
      fun: ['Saluer les pigeons par leur prénom', 'Vérifier que le frigo est bien froid, toutes les dix minutes', 'Applaudir quand le bus arrive', 'Ranger les chips par taille'] },
    song:  { label: 'Chanson honteuse', ex: 'La danse des canards', q: n => `Quelle chanson ${n} chante à pleins poumons en voiture ?`, s: v => `la connaît par cœur et ne s'en cache même pas : « ${v} »`,
      pool: ['La danse des canards', 'Les Lacs du Connemara', 'Alexandrie Alexandra', 'Joe le taxi', 'Partenaire particulier', 'La Macarena', 'Le lion est mort ce soir'],
      fun: ['La musique d\'attente des impôts', 'Le bip du radar de recul', 'L\'annonce du quai numéro 3', 'La sonnerie du micro-ondes'] },
    star:  { label: 'Idole ou coup de cœur célèbre', ex: 'Céline Dion', q: n => `Qui est l'idole ${de(n)} ?`, s: v => `voue un culte à cette célébrité : ${v}`,
      pool: ['Céline Dion', 'Zinédine Zidane', 'Jean-Jacques Goldman', 'Beyoncé', 'Louis de Funès', 'Harry Potter', 'Mylène Farmer', 'Thomas Pesquet'],
      fun: ['La voix du GPS', 'Le boulanger, mais seulement le dimanche', 'Sa propre photo de profil', 'Le monsieur de la météo'] },
    hate:  { label: 'Ne supporte pas', ex: 'Le lundi matin', q: n => `Qu'est-ce que ${n} ne supporte pas ?`, s: v => `ne supporte vraiment pas ça : ${v}`,
      pool: ['Le lundi matin', 'Les embouteillages', 'La coriandre', 'Les gens en retard', 'Le bruit de mastication', 'Les réunions', 'Le froid', 'Les spoilers'],
      fun: ['Les ronds-points trop ronds', 'Les cuillères qui regardent de travers', 'Le mot « moite »', 'Les escaliers qui montent'] },
    job:   { label: 'Métier', ex: 'Infirmier', q: n => `Que fait ${n} dans la vie ?`, s: v => `exerce ce métier : ${v}`,
      pool: ['Comptable', 'Kiné', 'Prof de sport', 'Électricien', 'Libraire', 'Pharmacien', 'Chauffeur de bus', 'Architecte'],
      fun: ['Son possible, mais sans promesse', 'Testeur de canapés', 'Agent secret, mais tout le monde est au courant', 'Dresseur de moules'] },
  };
  const BOTH = ['respire en ce moment même', 'possède au moins une chaussette sans sa jumelle', 'a déjà dit « j\'arrive » sans avoir quitté la maison', 'aura faim avant la fin de cette partie'];
  const norm = s => (s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^(le |la |les |l'|un |une |des )/, '');
  const pickOne = a => a[Math.floor(Math.random() * a.length)];
  // Les noms propres et les titres gardent leur majuscule
  const inside = (k, v) => k === 'star' || k === 'song' ? v : v[0].toLowerCase() + v.slice(1);

  // guests : [{ name, food, hobby… }] → [{ type, data, main, sub }]
  function make(guests) {
    guests = guests.filter(g => g.name?.trim()).map(g => ({ ...g, name: g.name.trim() }));
    const out = [];
    for (const g of guests) for (const [k, f] of Object.entries(FACTS)) {
      const right = g[k]?.trim(); if (!right) continue;
      const others = guests.filter(o => o !== g).map(o => o[k]?.trim()).filter(v => v && norm(v) !== norm(right));
      const wrong = [];
      for (const v of [...BQ_BANK.shuffle(others), ...BQ_BANK.shuffle(f.pool)]) if (wrong.length < 2 && norm(v) !== norm(right) && !wrong.some(w => norm(w) === norm(v))) wrong.push(v);
      const opts = BQ_BANK.shuffle([right, ...wrong, pickOne(f.fun)]), at = 'ABCD'[opts.indexOf(right)];
      out.push({ type: 'N', main: f.q(g.name), sub: 'Réponse : ' + right, data: { question: f.q(g.name), answerA: opts[0], answerB: opts[1], answerC: opts[2], answerD: opts[3], correctAnswer: at } });
    }
    for (let i = 0; i + 1 < guests.length; i += 2) {
      const a = guests[i], b = guests[i + 1], head = `${a.name}, ${b.name} ou les deux : `, lines = [];
      for (const [k, f] of Object.entries(FACTS)) {
        const va = a[k]?.trim(), vb = b[k]?.trim();
        if (va && vb && norm(va) === norm(vb)) lines.push([f.s(inside(k, va)), 'LES DEUX']);
        else { if (va) lines.push([f.s(inside(k, va)), a.name.toUpperCase()]); if (vb) lines.push([f.s(inside(k, vb)), b.name.toUpperCase()]); }
      }
      if (lines.length < 2) continue;
      const serie = BQ_BANK.shuffle([...BQ_BANK.shuffle(lines).slice(0, 6), [pickOne(BOTH), 'LES DEUX']]);
      serie.forEach(([q, r]) => out.push({ type: 'S', main: head + q + ' ?', sub: 'Réponse : ' + r, data: { question: head + q + ' ?', answer: r } }));
    }
    for (const g of guests) {
      if (g.habit?.trim()) out.push({ type: 'A', main: `L'addition ${de(g.name)}`, sub: 'Le meneur imite la manie, on devine qui c\'est', data: { title: 'L\'addition des invités', answer: 'Je vous mime la manie de quelqu\'un ici. C\'est qui, et c\'est quoi ?', hostNote: `${g.name} : ${g.habit.trim()}` } });
    }
    return out;
  }
  return { FACTS, make };
})();

function openGuests() {
  let saved = []; try { saved = JSON.parse(localStorage.bq_invites || '[]'); } catch (_) {}
  const box = mk('div'), res = mk('div');
  const card = (g = {}) => {
    const c = mk('div', { className: 'guest' }), grid = mk('div', { className: 'guest-grid' });
    const field = (k, label, ph) => { const i = mk('input', { type: 'text', value: g[k] || '', placeholder: ph, maxLength: 60 }); i.dataset.k = k; grid.append(mk('label', {}, label, i)); };
    field('name', 'Prénom', 'Léa');
    for (const [k, f] of Object.entries(GUESTS.FACTS)) field(k, f.label, f.ex);
    c.append(grid, mk('button', { className: 'btn btn-gray btn-small', style: 'margin-top:10px', textContent: 'Retirer', onclick: () => c.remove() }));
    return c;
  };
  (saved.length ? saved : [{}, {}]).forEach(g => box.append(card(g)));
  const read = () => [...box.children].map(c => Object.fromEntries([...c.querySelectorAll('input')].map(i => [i.dataset.k, i.value.trim()]))).filter(g => g.name);
  let made = [];
  const add = mk('button', { className: 'btn btn-yellow', textContent: 'Ajouter à la partie', disabled: true, onclick: async () => {
    const keep = made.filter((_, i) => res.querySelectorAll('input')[i].checked);
    const at = slides.length;
    for (const [i, q] of keep.entries()) await BQ_DB.putSlide({ id: BQ_DB.uuid(), listId: currentListId, order: at + i, type: q.type, ...q.data });
    // Chaque question rejoint les autres de son épreuve, juste après la dernière
    const all = await readList(currentListId), old = all.slice(0, at), fresh = all.slice(at);
    for (const t of ['N', 'S', 'A']) { const f = fresh.filter(s => s.type === t); if (!f.length) continue; const last = old.map(s => s.type).lastIndexOf(t); old.splice(last < 0 ? old.length : last + 1, 0, ...f); }
    await reorder(old);
    byId('tool-modal').classList.remove('open'); await loadAll();
    toast(`${keep.length} question${keep.length > 1 ? 's' : ''} sur vos invités ajoutée${keep.length > 1 ? 's' : ''}`, GREEN);
  } });
  const count = () => { const n = [...res.querySelectorAll('input')].filter(i => i.checked).length; add.disabled = !n; add.textContent = n ? `Ajouter ${n} question${n > 1 ? 's' : ''} à la partie` : 'Ajouter à la partie'; };
  openTool('Questions sur vos invités', [
    mk('p', { className: 'bqp-note', style: 'margin-bottom:14px', textContent: 'Remplissez ce que vous savez, même deux ou trois cases par personne. Les invités vont par deux pour le Sel ou Poivre. Ces infos restent dans ce navigateur ; une partie enregistrée ou publiée en ligne contient les questions que vous y ajoutez.' }),
    box, mk('button', { className: 'btn btn-gray', textContent: '+ Un invité', onclick: () => box.append(card()) }), mk('div', { style: 'height:16px' }), res],
    [mk('span', { className: 'grow' }), mk('button', { className: 'btn btn-gray', textContent: '🪄 Écrire les questions', onclick: () => {
      const g = read(); localStorage.bq_invites = JSON.stringify(g);
      made = GUESTS.make(g);
      res.replaceChildren(...(made.length ? made.map(q => { const i = mk('input', { type: 'checkbox', checked: true, onchange: count }); return mk('label', { className: 'row' }, i, mk('span', { className: 'type-badge ' + TYPES[q.type].cls, textContent: TYPES[q.type].icon }), mk('div', { className: 'txt' }, mk('div', { className: 'main', textContent: q.main }), mk('div', { className: 'sub', textContent: q.type === 'N' ? ['A', 'B', 'C', 'D'].map(l => (l === q.data.correctAnswer ? '✓ ' : '') + q.data['answer' + l]).join('  ·  ') : q.sub }))); })
        : [mk('p', { className: 'bqp-note', textContent: 'Donnez au moins un prénom et une info.' })]));
      count(); res.scrollIntoView({ behavior: 'smooth' });
    } }), add], true);
}
