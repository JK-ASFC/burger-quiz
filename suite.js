/* Partie jouée en plusieurs veillées : les scores de chaque soir sont gardés et s'additionnent. */
const BQ_SUITE = (() => {
  const read = (k, d) => { try { return JSON.parse(localStorage[k] || '') || d; } catch (_) { return d; } };
  // { idPartie: { scores: { mayo: 12 }, at } }
  function keep(id, state) {
    const all = read('bq_totaux', {});
    all[id] = { scores: Object.fromEntries(state.teams.map(t => [t, state[t]])), at: Date.now() };
    const last = Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, 60);
    localStorage.bq_totaux = JSON.stringify(Object.fromEntries(last));
  }
  // Total des veillées d'avant, ou null si cette partie n'est pas une suite
  function before(id) {
    const parties = read('bq_qlists', []), all = read('bq_totaux', {}), scores = {}, seen = new Set([id]);
    let from = parties.find(l => l.id === id)?.after, count = 0;
    while (from && !seen.has(from)) {
      seen.add(from); count++;
      for (const [t, n] of Object.entries(all[from]?.scores || {})) scores[t] = (scores[t] || 0) + n;
      from = parties.find(l => l.id === from)?.after;
    }
    return count && Object.keys(scores).length ? { scores, count } : null;
  }
  // Enfants placés d'avance dans les équipes : { idPartie: { mayo: { name, kids: [prénoms] } } }. Reste sur cet ordinateur.
  const squads = id => read('bq_equipes', {})[id] || null;
  function saveSquads(id, s) { const all = read('bq_equipes', {}); if (s) all[id] = s; else delete all[id]; localStorage.bq_equipes = JSON.stringify(all); }
  const plain = n => String(n || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // L'équipe d'un prénom, sauf si deux enfants le portent dans des équipes différentes
  function teamOf(id, name) {
    const found = Object.entries(squads(id) || {}).filter(([, q]) => q.kids.some(k => plain(k) === plain(name)));
    return plain(name) && found.length === 1 ? found[0][0] : '';
  }
  return { squads, saveSquads, teamOf, keep, before, score: id => read('bq_totaux', {})[id]?.scores || null };
})();
