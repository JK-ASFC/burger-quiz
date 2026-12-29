// Construit data/banque.json à partir des fichiers banque/*.txt et contrôle leur contenu.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIN = 200;
const errors = [];

const UNIVERS = {
  'Animaux et nature': ['Animaux', 'Animaux et nature', 'Animaux au téléphone', 'Petit zoo de nuit'],
  'Cinéma': ['Cinéma', 'Emojis : film ou série', 'Films racontés par quelqu\'un qui n\'a rien suivi', 'Cinéma du dimanche soir'],
  'Musique': ['Musique', 'Danse et musique', 'Arts et spectacles', 'Chansons lues par un huissier', 'Musique et casseroles'],
  'Cuisine': ['Cuisine', 'Recettes dictées de travers', 'Dans la cuisine de mamie', 'Cadeaux de gourmand', 'Métiers de bouche'],
  'Histoire': ['Histoire', 'L\'histoire de France en sursis', 'Histoire très ancienne'],
  'Géographie': ['Géographie', 'Avis une étoile', 'Géographie en chaussettes', 'Vacances à la mer', 'Drapeaux : à quel pays est-ce ?', 'Drapeaux en images', 'Silhouettes : quel est ce pays ?', 'Transports et voyages', 'Sorties et transports'],
  'Sport': ['Sport', 'Sport en pantoufles', 'Sport et plein air', 'Adresse'],
  'Télé et pop culture': ['Télé et pop culture', 'Culture', 'Fausses pubs', 'Personnages en réunion parents-profs', 'Télé, zapette et plateau-repas'],
  'Sciences': ['Sciences', 'Sciences et nature', 'Corps médical, corps du délit', 'Objets et inventions', 'Le Burger des chiffres', 'Sciences et techniques'],
  'Langue et contes': ['Langue', 'Langue et littérature', 'Langue et absurde', 'Langue au chat', 'Expressions', 'Littérature et contes', 'Emojis : expression française', 'Contes et légendes', 'Paroles et bluff', 'Langue et expressions', 'Expressions traduites par un robot', 'Proverbes en panne', 'Contes en version courte', 'Contes du matin', 'Petites annonces louches', 'Mots interdits'],
  'Colo': ['Vie de colo', 'Défis avec trois fois rien', 'Grands jeux en modèle réduit', 'Adresse et équilibre', 'Mimes et imitations qui dépensent', 'Spécial colo', 'À la colo', 'L\'animateur en pleine forme', 'Le Burger de la colo', 'Le Burger des pyjamas', 'Défis de colo'],
  'Mots simples': ['En mots simples', 'Quatre images'],
  'Entre adultes': [],
};
// Un titre de section peut imposer son univers : « ## Thème @ Univers ».
const forced = {};
const universOf = (theme, pub) => pub === 'adulte' ? 'Entre adultes' : forced[theme] || Object.keys(UNIVERS).find(u => UNIVERS[u].includes(theme)) || 'Humour et divers';

function hash(s) {
  let h = 2166136261;
  for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return h >>> 0;
}

// Trois publics. Sans indication, une question convient à tout le monde.
//   banque/colo/…           seulement en mode Colo
//   banque/adultes/…        seulement en mode Adultes
//   « (grands) » en tête    jamais en mode Colo
function read(file, fields, make, key = c => c[0]) {
  return [['', ''], ['colo/', 'colo'], ['adultes/', 'adulte']].filter(([dir]) => fs.existsSync(path.join(root, 'banque', dir + file)))
    .flatMap(([dir, pub]) => readFile(dir + file, pub, fields, make, key));
}
function readFile(file, pub, fields, make, key) {
  let theme = '';
  const out = [];
  fs.readFileSync(path.join(root, 'banque', file), 'utf8').split('\n').forEach((raw, i) => {
    const big = raw.startsWith('(grands) '), line = (big ? raw.slice(9) : raw).trim();
    if (line.startsWith('## ')) {
      const [name, u] = line.slice(3).split(' @ ').map(x => x.trim());
      theme = name;
      if (u) { if (u !== 'Humour et divers' && !UNIVERS[u]) errors.push(`${file}:${i + 1} : univers inconnu « ${u} »`); forced[name] = u; }
      return;
    }
    if (!line || line.startsWith('#')) return;
    const c = line.split('|').map(x => x.trim());
    if (c.length !== fields || c.some(x => !x)) { errors.push(`${file}:${i + 1} : ${fields} champs attendus`); return; }
    out.push({ theme, pub: big ? 'grand' : pub, key: key(c, theme), data: make(c, out.length, theme, `${file}:${i + 1}`) });
  });
  return out;
}

// « Un adolescent » devient « un adolescent » en milieu de phrase, mais « Le Caire » garde sa majuscule.
const mid = s => (s === 'Le Caire' ? s : s.replace(/^(Un|Une|Le|La|Mon|Ma) /, x => x.toLowerCase()));
const num = i => String(i + 1).padStart(3, '0');
const imageData = (kind, question) => (c, i) => ({ title: 'IMAGE', question, mediaName: `banque/${kind}-${num(i)}.svg`, hostNote: c[1] });

// Quatre réponses mélangées, toujours dans le même ordre d'une construction à l'autre
function four(question, answers, seed, where) {
  if (new Set(answers.map(a => a.toLowerCase())).size !== 4) errors.push(`${where} : réponses en double`);
  const d = { question };
  answers.map((a, k) => ({ a, k, h: hash(seed + k) })).sort((x, y) => x.h - y.h)
    .forEach((o, n) => { d['answer' + 'ABCD'[n]] = o.a; if (o.k === 0) d.correctAnswer = 'ABCD'[n]; });
  return d;
}
// Image dévoilée petit à petit : les trois mauvaises réponses viennent de la même liste
function mystery(file, kind, question) {
  const list = read(file, 2, c => c[1], c => c[1]).map(x => x.data);
  return list.map((name, i) => {
    const traps = list.filter(x => x !== name).sort((a, b) => hash(name + a) - hash(name + b)).slice(0, 3);
    return { theme: 'Images mystères', key: 'mystere' + kind + name, data: { variant: 'image', ...four(question, [name, ...traps], kind + name, file), mediaName: `banque/${kind}-${num(i)}.svg` } };
  });
}

// Quatre images au choix : chaque réponse a son nom et son image, un emoji ou un fichier
function pictures(question, answers, where) {
  const d = { ...four(question, answers.map(a => a.name), 'quatre' + question + answers[0].name, where) };
  for (const l of 'ABCD') d['pic' + l] = answers.find(a => a.name === d['answer' + l]).pic;
  return d;
}
function flags() {
  const list = read('images-pays.txt', 2, (c, i) => ({ name: c[1], pic: `banque/drapeau-${num(i)}.svg` }), c => c[1]).map(x => x.data);
  return list.map(x => {
    const traps = list.filter(y => y !== x).sort((a, b) => hash('d' + x.name + a.name) - hash('d' + x.name + b.name)).slice(0, 3);
    const d = pictures(`Quel est ce drapeau : ${x.name} ?`, [x, ...traps], 'images-pays.txt');
    return { theme: 'Drapeaux en images', key: 'drapeaux' + x.name, data: { variant: 'photos', ...d, question: `Où est le drapeau de ce pays : ${x.name} ?`, hideNames: 1 } };
  });
}

const banks = {
  N: [
    ...read('nuggets.txt', 5, (c, i, t, where) => four(c[0], c.slice(1), c[0], where)),
    ...read('intrus.txt', 5, (c, i, t, where) => ({ variant: 'intrus', ...four('Trouvez l\'intrus', c.slice(0, 4), c.join(), where), hostNote: c[4] }), c => 'intrus' + c.slice(0, 4).join()),
    ...read('simples.txt', 6, (c, i, t, where) => ({ ...four(c[0], c.slice(1, 5), c[0], where), plus: c[5] })),
    ...read('images-quatre.txt', 6, (c, i, t, where) => ({ variant: 'photos', ...pictures(c[0], c.slice(1, 5).map(x => { const [, pic, name] = /^(\S+) (.+)$/.exec(x) || []; return { pic, name }; }), where), plus: c[5] }), c => 'quatre' + c[0]),
    ...flags(),
    ...mystery('images-pays.txt', 'drapeau', 'À quel pays appartient ce drapeau ?'),
    ...mystery('images-silhouettes.txt', 'silhouette', 'Quel est ce pays ?'),
  ],
  S: read('sel-ou-poivre.txt', 3, (c, i, t, where) => {
    const [a, b] = t.split(' / ');
    if (!b || !['1', '2', 'D'].includes(c[1])) errors.push(`${where} : série « Choix 1 / Choix 2 » et réponse 1, 2 ou D attendues`);
    const good = { 1: a, 2: b, D: 'Les deux' }[c[1]] || '';
    return { question: `${a}, ${mid(b)} ou les deux : ${c[0]} ?`, answer: `${good.toUpperCase()}. ${c[2]}` };
  }, (c, t) => t + c[0]),
  I: [
    ...read('images-emojis.txt', 2, (c, i, t) => imageData('emoji', t.includes('film') ? 'Quel film ou quelle série se cache ici ?' : 'Quelle expression se cache ici ?')(c, i), c => 'emoji' + c[1]),
    ...read('images-pays.txt', 2, imageData('drapeau', 'À quel pays appartient ce drapeau ?'), c => 'drapeau' + c[1]),
    ...read('images-silhouettes.txt', 2, imageData('silhouette', 'Quel est ce pays ?'), c => 'silhouette' + c[1]),
  ],
  M: read('menus-simples.txt', 3, c => ({ question: c[0], answer: c[1], hostNote: c[2] }), c => c[0] + c[1]),
  L: read('menus.txt', 6, (c, i, t, where) => ({
    name: c[0].replace(/^Menu /, ''),
    ...(t === 'Menus à rallonge' && { rallonge: true }),
    questions: c.slice(1).map(x => {
      const p = x.split(' > ');
      if (p.length !== 2) errors.push(`${where} : « question > réponse » attendu`);
      return { q: p[0], a: p[1] };
    }),
  })),
  A: [
    ...read('additions.txt', 3, c => ({ title: c[0], answer: c[1], hostNote: c[2] }), c => c[0] + c[1]),
    ...read('defis.txt', 6, c => ({ variant: 'defi', title: c[0], answer: c[1], hostNote: c[2], material: c[3], calm: c[4], small: c[5] }), c => 'defi' + c[0]),
  ],
  B: read('burger-de-la-mort.txt', 2, c => ({ question: c[0].replace(/^\+ /, ''), hostNote: c[1], ...(c[0].startsWith('+ ') && { suite: 1 }) }), c => c[0].replace(/^\+ /, '')),
  C: read('candidats.txt', 3, c => ({ name: c[0], age: c[1], job: c[2] })),
  G: read('cadeaux.txt', 2, c => ({ title: c[0], description: c[1], enabled: true })),
  T: read('toss.txt', 2, c => ({ gameName: c[0], gameType: 'personnalise', instructions: c[1] })),
};

/* ── Âges et explications : banque/ages.txt et banque/notes-nuggets.txt ── */
const AGES = ['6', '9', '12', '15'];
const lines = f => fs.readFileSync(path.join(root, 'banque', f), 'utf8').split('\n').map((l, i) => [l.trim(), `${f}:${i + 1}`]).filter(([l]) => l && !l.startsWith('#'));
const ageOf = (raw, where) => { const a = raw.replace('!', '').trim(); if (!AGES.includes(a)) errors.push(`${where} : âge 6, 9, 12 ou 15 attendu`); return { age: +a, change: raw.includes('!') }; };
const shortKey = (type, x) => type === 'M' ? x.data.question.replace(/^Menu /, '') : type === 'L' ? x.data.name : x.key;
const rank = new Map(); // question → précision de la règle : 1 catégorie, 2 section, 3 nom
function annotate(x, level, note) { if ((rank.get(x) || 0) <= level) { rank.set(x, level); Object.assign(x, note); } }
for (const [line, where] of lines('ages.txt')) {
  const [type, a, names] = line.split('|').map(s => s.trim()), note = ageOf(a, where);
  for (const name of names.split(';').map(s => s.trim())) {
    const list = banks[type].filter(x => name === '*' || x.theme === name);
    list.forEach(x => annotate(x, name === '*' ? 1 : 2, note));
    if (list.length) continue;
    const exact = banks[type].filter(x => shortKey(type, x) === name), some = exact.length ? exact : banks[type].filter(x => shortKey(type, x).startsWith(name));
    if (!exact.length && some.length !== 1) errors.push(`${where} : « ${name} » désigne ${some.length} question(s)`);
    some.forEach(x => annotate(x, 3, note));
  }
}
const starts = (x, s) => x.key.toLowerCase().startsWith(s.toLowerCase());
const taken = new Set();
for (const [line, where] of lines('notes-nuggets.txt')) {
  const [a, start, plus] = line.split('|').map(s => s.trim()), hit = banks.N.filter(x => !x.data.variant && !taken.has(x) && starts(x, start));
  if (!plus || hit.length !== 1) { errors.push(`${where} : « ${start} » désigne ${hit.length} question(s)`); continue; }
  taken.add(hit[0]);
  annotate(hit[0], 3, ageOf(a, where));
  hit[0].data.plus = plus;
}

const PUBLICS = { colo: p => !p || p === 'colo', tous: p => !p || p === 'grand', adulte: p => !p || p === 'grand' || p === 'adulte' };
const items = [];
const ids = new Map();
for (const [type, list] of Object.entries(banks)) {
  for (const [mode, ok] of Object.entries(PUBLICS)) {
    const n = list.filter(x => ok(x.pub) && !x.data.variant).length;
    if (n < MIN) errors.push(`${type} : ${n} exemples en mode ${mode}, il en faut ${MIN}`);
  }
  for (const { theme, pub, key, data, age, change } of list) {
    const id = `${type}-${hash(key.toLowerCase()).toString(36)}`;
    if (ids.has(id)) errors.push(`${type} : doublon « ${key} »`);
    ids.set(id, key);
    if (data.mediaName && !fs.existsSync(path.join(root, 'img', data.mediaName))) errors.push('Image absente : ' + data.mediaName);
    items.push({ id, type, theme, univers: universOf(theme, pub), ...(pub && { public: pub }), ...(age && !['grand', 'adulte'].includes(pub) && { age }), ...(change && { change: 1 }), data });
  }
}
// Les contrôles de l'administration s'appliquent aussi à la banque : aucun sujet adulte ne doit pouvoir sortir en Colo
const box = {}; vm.createContext(box);
vm.runInContext(['extras.js', 'controle.js'].map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n') + '\nthis.check = BQ_CONTROLE.question;', box);
for (const q of items) for (const p of box.check(q.data, q.type, PUBLICS.colo(q.public) ? 'colo' : 'tous')) errors.push(`${q.type} « ${q.data.question || q.data.name || q.data.title} » : ${p}`);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
fs.writeFileSync(path.join(root, 'data/banque.json'), JSON.stringify({ univers: [...Object.keys(UNIVERS), 'Humour et divers'], items }));
for (const [t, l] of Object.entries(banks)) console.log(t, l.length, Object.entries(PUBLICS).map(([m, ok]) => `${m} ${l.filter(x => ok(x.pub)).length}`).join(', '));
for (const a of AGES) console.log(`à partir de ${a} ans :`, Object.entries(banks).map(([t, l]) => `${t} ${l.filter(x => PUBLICS.colo(x.pub) && x.age === +a).length}`).join(', '));
