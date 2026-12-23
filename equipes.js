/* Équipes : deux à seize, chacune au nom d'une sauce. Partagé par l'écran, la régie, les buzzers et l'administration. */
const BQ_TEAMS = (() => {
  // mark : un signe par équipe, pour les reconnaître sans dépendre de la couleur
  const LIST = [
    { id: 'mayo',      name: 'Mayo',      color: '#EDD400', on: '#111', mark: '●' },
    { id: 'ketchup',   name: 'Ketchup',   color: '#CC0000', on: '#fff', mark: '▲' },
    { id: 'barbecue',  name: 'Barbecue',  color: '#7B3F1D', on: '#fff', mark: '■' },
    { id: 'roquefort', name: 'Roquefort', color: '#2F62C9', on: '#fff', mark: '◆' },
    { id: 'pesto',     name: 'Pesto',     color: '#2C7D3F', on: '#fff', mark: '★' },
    { id: 'samourai',  name: 'Samouraï',  color: '#F58220', on: '#111', mark: '✚' },
    { id: 'andalouse', name: 'Andalouse', color: '#FF9DB0', on: '#111', mark: '♥' },
    { id: 'blanche',   name: 'Blanche',   color: '#F2F2F2', on: '#111', mark: '○' },
    { id: 'harissa',    name: 'Harissa',    color: '#A3124A', on: '#fff', mark: '✖' },
    { id: 'tartare',    name: 'Tartare',    color: '#A9D63F', on: '#111', mark: '◐' },
    { id: 'algerienne', name: 'Algérienne', color: '#8A4FC4', on: '#fff', mark: '☾' },
    { id: 'curry',      name: 'Curry',      color: '#9C7A00', on: '#fff', mark: '✹' },
    { id: 'bearnaise',  name: 'Béarnaise',  color: '#17A8A0', on: '#111', mark: '♣' },
    { id: 'aioli',      name: 'Aïoli',      color: '#F1D9A6', on: '#111', mark: '♦' },
    { id: 'moutarde',   name: 'Moutarde',   color: '#2B3A8C', on: '#fff', mark: '♠' },
    { id: 'poivre',     name: 'Poivre',     color: '#5A5A5A', on: '#fff', mark: '✱' },
  ];
  const MIN = 2, MAX = 16;
  const byId = Object.fromEntries(LIST.map(t => [t.id, t]));
  const get  = id => byId[id];
  const has  = id => Object.hasOwn(byId, id);
  const name = id => byId[id]?.name || '';
  // Police du jeu : majuscules sans accent
  const caps = id => name(id).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

  // Plus il y a d'équipes, moins chacune joue : le nombre de miams à atteindre baisse.
  const GOALS = { 2: 25, 3: 20, 4: 16, 5: 14, 6: 12, 7: 11, 8: 10, 9: 9, 10: 9, 11: 8, 12: 8 };
  // Quand tout le monde répond sur son téléphone, chaque équipe marque à chaque question : l'objectif reste haut.
  const goalFor = (n, together) => Math.max(together ? 15 : 0, GOALS[Math.max(MIN, Math.min(MAX, n))] || 7);
  // Deux candidats par équipe jusqu'à six équipes, puis environ quatre
  const countFor = players => Math.max(MIN, Math.min(MAX, players <= 12 ? Math.ceil(players / 2) : Math.max(6, Math.ceil(players / 4))));
  function grow(ids, n) {
    const out = [...ids];
    for (const t of LIST) { if (out.length >= n) break; if (!out.includes(t.id)) out.push(t.id); }
    return out.slice(0, Math.max(n, MIN));
  }
  const clean = ids => {
    const ok = [...new Set((Array.isArray(ids) ? ids : []).filter(has))].slice(0, MAX);
    return ok.length >= MIN ? ok : ['mayo', 'ketchup'];
  };

  const AVATARS = ['🍔', '🍟', '🌭', '🥓', '🧀', '🥒', '🍅', '🧅', '🦄', '🐸', '🐙', '🦖', '🐔', '🤖', '👽', '🤡', '👑', '💩'];

  // Couleurs disponibles partout sous forme de variables : .mayo { --c; --on }
  const css = document.createElement('style');
  css.textContent = LIST.map(t => `.${t.id}{--c:${t.color};--on:${t.on}}`).join('') +
    LIST.map(t => '.' + t.id + '.sauce-bg').join(',') + '{background:var(--c);color:var(--on)}';
  document.head.append(css);

  return { LIST, MIN, MAX, get, has, name, caps, goalFor, countFor, grow, clean, AVATARS };
})();
