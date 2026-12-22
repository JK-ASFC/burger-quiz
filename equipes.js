/* Équipes : deux à six, chacune au nom d'une sauce. Partagé par l'écran, la régie, les buzzers et l'administration. */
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
  ];
  const MIN = 2, MAX = 6;
  const byId = Object.fromEntries(LIST.map(t => [t.id, t]));
  const get  = id => byId[id];
  const has  = id => Object.hasOwn(byId, id);
  const name = id => byId[id]?.name || '';
  // Police du jeu : majuscules sans accent
  const caps = id => name(id).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

  // Plus il y a d'équipes, moins chacune joue : le nombre de miams à atteindre baisse.
  const GOALS = { 2: 25, 3: 20, 4: 16, 5: 14, 6: 12 };
  const goalFor = n => GOALS[Math.max(MIN, Math.min(MAX, n))];
  // Environ deux candidats par équipe
  const countFor = players => Math.max(MIN, Math.min(MAX, Math.ceil(players / 2)));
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
