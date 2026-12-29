/* Banque d'exemples : data/banque.json + questions personnelles (navigateur, puis Supabase si connecté). */
const BQ_BANK = (() => {
  const CUSTOM_KEY = 'bq_custom_questions';
  let builtin = [], univers = [], loading = null;

  function load() {
    if (!loading) {
      loading = fetch('data/banque.json')
        .then(r => { if (!r.ok) throw new Error('Banque introuvable (' + r.status + ')'); return r.json(); })
        .then(d => { builtin = [...d.items, ...(typeof BQ_PUBS === 'undefined' ? [] : BQ_PUBS), ...(typeof BQ_AIRS === 'undefined' ? [] : BQ_AIRS.items)]; univers = d.univers; })
        .catch(e => { loading = null; throw e; });
    }
    return loading;
  }

  // { id: {id, type, theme, data, hidden, synced} }
  function customs() { try { return JSON.parse(localStorage[CUSTOM_KEY] || '{}'); } catch (_) { return {}; } }
  function saveCustoms(c) { localStorage[CUSTOM_KEY] = JSON.stringify(c); }

  /* ── Public de la partie : colo, tous (tous publics) ou adulte ── */
  const PUBLICS = { colo: { name: 'Colo', icon: '🏕️', desc: 'Pour les enfants et les ados. Aucune question sur l\'alcool, le sexe ou la drogue.' },
                    tous: { name: 'Tous publics', icon: '👨‍👩‍👧', desc: 'Famille et amis, sans sujet tabou.' },
                    adulte: { name: 'Adultes', icon: '🔞', desc: 'Tous publics, plus les sujets tabous : drogue, sexe, alcool, argent, dictateurs…' } };
  const SPECIAL = { colo: 'colo', adulte: 'adulte' };
  let pub = PUBLICS[localStorage.bq_public] ? localStorage.bq_public : 'colo';
  const tag = q => q.public || q.data?.public || '';
  const suits = (t, mode = pub) => !t || (mode === 'colo' ? t === 'colo' : mode === 'tous' ? t === 'grand' : t !== 'colo');

  /* ── Tranche d'âge, en mode Colo seulement : 0 pour tous les âges ── */
  const AGES = { 6: '6 à 8 ans', 9: '9 à 11 ans', 12: '12 à 14 ans', 15: '15 à 17 ans' };
  let age = 0;
  const ageOk = q => !age || pub !== 'colo' || !q.age || q.age <= age;
  // S'il manque des questions pour les petits, on complète avec la tranche d'âge suivante
  function widen(n, draw) {
    const asked = age; let out = draw();
    try { while (out.length < n && age && age < 15) { age += 3; out = draw(); } } finally { age = asked; }
    return out;
  }

  // Nuggets particuliers : ils ne sortent au hasard que si on les demande
  const VARIANTS = { NI: 'image', NP: 'photos', NT: 'intrus', NB: 'blind', AD: 'defi' };
  const variantOf = (type, v) => Object.keys(VARIANTS).find(k => k[0] === type && VARIANTS[k] === v);
  const realType = code => code[0];
  const codeOf = s => variantOf(s.type, s.variant) || s.type;
  const isCode = (q, code) => q.type === code[0] && (variantOf(q.type, q.data.variant) || q.type) === code;

  // Une question personnelle de même identifiant remplace celle d'origine ; « hidden » la masque.
  function all(type, anyPublic = false) {
    const c = customs(), ok = q => isCode(q, type) && (anyPublic || (suits(tag(q)) && ageOk(q)));
    const base = builtin.filter(q => !c[q.id] && ok(q));
    const mine = Object.values(c).filter(q => !q.hidden && ok(q))
      .map(q => ({ ...q, univers: builtin.find(b => b.id === q.id)?.univers || 'Mes questions', mine: true }));
    return [...mine, ...base];
  }

  const hiddenCount = type => Object.values(customs()).filter(q => q.hidden && isCode(q, type)).length;

  function put(q) {
    const c = customs();
    c[q.id] = { id: q.id, type: q.type, theme: q.theme || 'Mes questions', data: q.data, hidden: !!q.hidden, synced: false };
    saveCustoms(c);
    return c[q.id];
  }
  function markSynced(id) { const c = customs(); if (c[id]) { c[id].synced = true; saveCustoms(c); } }
  function drop(id) { const c = customs(); delete c[id]; saveCustoms(c); }
  const isBuiltin = id => builtin.some(q => q.id === id);

  // La base fait foi pour ce qui a déjà été synchronisé ; le reste est à envoyer.
  function mergeRemote(rows) {
    const c = customs(), remote = new Map(rows.map(r => [r.id, r])), toPush = [];
    for (const id of Object.keys(c)) {
      if (!c[id].synced) toPush.push(c[id]);
      else if (!remote.has(id)) delete c[id];
    }
    for (const r of rows) if (!c[r.id] || c[r.id].synced) c[r.id] = { id: r.id, type: r.type, theme: r.theme, data: r.data, hidden: r.hidden, synced: true };
    saveCustoms(c);
    return toPush;
  }

  function shuffle(a) {
    a = [...a];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // Questions déjà affichées en jeu dans ce navigateur : { id: date }. On ne les reprend que s'il n'y a rien d'autre.
  const playedHere = () => { try { return JSON.parse(localStorage.bq_played || '{}'); } catch (_) { return {}; } };
  /* ── Groupes d'enfants : chacun a sa propre mémoire. { id, name, age, from, played: { id: date } } ── */
  const groups = () => { try { return JSON.parse(localStorage.bq_groups || '[]'); } catch (_) { return []; } };
  const saveGroups = l => { localStorage.bq_groups = JSON.stringify(l); };
  let group = '';
  // Avec un groupe choisi, seules comptent les questions que ce groupe a déjà eues
  const played = () => groups().find(g => g.id === group)?.played || (group ? {} : playedHere());
  let avoidPlayed = true;
  function freshFirst(pool) {
    if (!avoidPlayed) return pool;
    const p = played();
    return [...pool.filter(q => !p[q.id]), ...pool.filter(q => p[q.id]).sort((a, b) => p[a.id] - p[b.id])];
  }

  // En mode Colo ou Adultes, une question sur deux environ est faite pour ce public
  function mixed(pool) {
    const own = pool.filter(q => tag(q) === SPECIAL[pub]), rest = pool.filter(q => tag(q) !== SPECIAL[pub]);
    if (!SPECIAL[pub] || !own.length) return pool;
    const out = [];
    while (own.length || rest.length) out.push(own.length && (!rest.length || Math.random() < 0.5) ? own.pop() : rest.pop());
    return out;
  }

  // Avec une tranche d'âge, les questions faites pour cet âge passent un peu plus souvent que celles des plus petits
  const nearAge = pool => !age || pub !== 'colo' ? pool
    : pool.map(q => ({ q, k: Math.random() + (age - (q.age || age)) / 3 * 0.3 })).sort((x, y) => x.k - y.k).map(x => x.q);

  // Tire n exemples d'un type, d'abord dans les univers choisis, sans reprendre ceux déjà utilisés.
  const pick = (type, n, wanted = [], used = new Set()) => { const qs = widen(n, () => draw(type, n, wanted, used)); qs.forEach(q => used.add(q.id)); return qs; };
  function draw(type, n, wanted, used) {
    const pool = mixed(nearAge(shuffle(all(type).filter(q => !used.has(q.id) && !q.data.suite))));
    const inside = wanted.length ? pool.filter(q => wanted.includes(q.univers)) : pool;
    return freshFirst([...inside, ...(wanted.length ? pool.filter(q => !wanted.includes(q.univers)) : [])]).slice(0, n);
  }

  // Sel ou Poivre : la suite d'une même série (même couple de choix), ou une nouvelle série.
  const pickSerie = (n, wanted = [], used = new Set(), theme = '') => { const qs = widen(Math.min(n, 8), () => drawSerie(n, wanted, used, theme)); qs.forEach(q => used.add(q.id)); return qs; };
  function drawSerie(n, wanted, used, theme) {
    const free = all('S').filter(q => !used.has(q.id));
    let serie = theme ? free.filter(q => q.theme === theme) : [];
    if (!serie.length) {
      const first = pick('S', 1, wanted, new Set(used))[0];
      serie = first ? free.filter(q => q.theme === first.theme) : [];
    }
    return freshFirst(serie).slice(0, n);
  }

  // Comme dans l'émission : deux menus à thème, et un troisième au titre à rallonge.
  function pickMenus(wanted = [], used = new Set()) {
    const others = keep => new Set([...used, ...all('L').filter(q => !!q.data.rallonge !== keep).map(q => q.id)]);
    const qs = [...pick('L', 2, wanted, others(false)), ...pick('L', 1, [], others(true))];
    qs.forEach(q => used.add(q.id));
    return qs;
  }

  const clone = o => JSON.parse(JSON.stringify(o));

  // Convertit des exemples en données de slide. Un slide « L » prend 3 menus, un slide « C » 2 candidats.
  function toSlideData(type, qs) {
    const tags = qs.map(tag), t = ['adulte', 'grand', 'colo'].find(x => tags.includes(x));
    return { ...slideData(type, qs), ...(t && { public: t }), ...(qs.some(q => q.change || q.data.change) && { change: 1 }), qids: qs.map(q => q.id) };
  }
  function slideData(type, qs) {
    if (type === 'L') {
      const d = {};
      qs.slice(0, 3).forEach((q, i) => { d['item' + (i + 1)] = q.data.name; d[`item${i + 1}Questions`] = clone(q.data.questions); });
      return d;
    }
    if (type === 'C') {
      const d = {};
      qs.slice(0, 2).forEach((q, i) => {
        const p = 'cand' + (i + 1);
        d[p + 'Name'] = q.data.name; d[p + 'Age'] = q.data.age; d[p + 'Job'] = q.data.job;
        d[p + 'Team'] = i ? 'ketchup' : 'mayo';
      });
      return d;
    }
    return clone(qs[0]?.data || {});
  }
  const perSlide = type => type === 'L' ? 3 : type === 'C' ? 2 : 1;

  // Dix questions : une liste thématique complète, ou un mélange.
  // Avec un public en argument, l'âge et le public du moment ne comptent pas. Une question modifiée garde sa place.
  function bdmThemes(mode) {
    const m = new Map(), at = new Map(builtin.map((q, i) => [q.id, i])), rank = q => at.get(q.id) ?? 1e9;
    (mode ? all('B', true).filter(q => suits(tag(q), mode)) : all('B')).sort((a, b) => rank(a) - rank(b)).forEach(q => { if (!m.has(q.theme)) m.set(q.theme, []); m.get(q.theme).push(q); });
    return m;
  }
  const toBdmQuestions = qs => Array.from({ length: 10 }, (_, i) =>
    ({ text: qs[i]?.data.question || '', answer: qs[i]?.data.hostNote || '', ...(qs[i] && { qid: qs[i].id }), ...(qs[i] && tag(qs[i]) && { public: tag(qs[i]) }) }));

  function label(q) {
    const d = q.data;
    switch (q.type) {
      case 'N': return { main: d.question + (d.variant === 'intrus' ? ' : ' + d['answer' + d.correctAnswer] : ''), image: d.mediaName?.startsWith('banque/') ? d.mediaName : '', sub: ['A', 'B', 'C', 'D'].map(l => (l === d.correctAnswer ? '✓ ' : '') + (d['pic' + l] && !d['pic' + l].includes('.') ? d['pic' + l] + ' ' : '') + (d['answer' + l] || '')).join('  ·  ') };
      case 'S': return { main: d.question, sub: d.answer };
      case 'I': return { main: d.question || d.title, sub: d.hostNote ? 'Réponse : ' + d.hostNote : '', image: d.mediaName };
      case 'M': return { main: `${d.question} : ${d.answer}`, sub: d.hostNote ? 'Réponse : ' + d.hostNote : '' };
      case 'L': return { main: d.name, sub: (d.questions || []).map(x => `${x.q} → ${x.a}`).join('  ·  ') };
      case 'A': return { main: `${d.title} : ${d.answer}`, sub: d.material ? `Matériel : ${d.material}  ·  Calme : ${d.calm}  ·  Petite salle : ${d.small}` : d.hostNote ? 'Réponse : ' + d.hostNote : '' };
      case 'B': return { main: d.question, sub: d.hostNote ? 'Réponse : ' + d.hostNote : '' };
      case 'C': return { main: `${d.name}, ${d.age} ans`, sub: d.job };
      case 'G': return { main: d.title, sub: d.description };
      case 'T': return { main: d.gameName, sub: d.instructions };
      case 'P': return { main: `${d.emoji || ''} ${d.brand}`, sub: d.slogan };
      default:  return { main: '', sub: '' };
    }
  }

  return { load, all, put, drop, customs, markSynced, mergeRemote, hiddenCount, isBuiltin, pick, pickSerie, pickMenus, shuffle, clone,
           toSlideData, perSlide, bdmThemes, toBdmQuestions, label, played, playedHere, groups, saveGroups, AGES, PUBLICS, suits, tag, VARIANTS, realType, codeOf,
           get public() { return pub; }, set public(v) { if (PUBLICS[v]) pub = v; },
           get age() { return age; }, set age(v) { age = AGES[v] ? +v : 0; }, get group() { return group; }, set group(v) { group = v || ''; },
           get avoidPlayed() { return avoidPlayed; }, set avoidPlayed(v) { avoidPlayed = v; }, get univers() { return univers; } };
})();
