// Construit data/banque.json à partir des fichiers banque/*.txt et contrôle leur contenu.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIN = 200;
const errors = [];

const UNIVERS = {
  'Animaux et nature': ['Animaux', 'Animaux et nature', 'La ménagerie'],
  'Cinéma': ['Cinéma', 'Emojis : film ou série', 'Spécial cinéma', 'Super-héros'],
  'Musique': ['Musique', 'Danse et musique', 'Musique à fond', 'Arts et spectacles'],
  'Cuisine': ['Cuisine', 'Spécial cuisine', 'Burger et cuisine', 'Cadeaux de gourmand', 'Métiers de bouche'],
  'Histoire': ['Histoire', 'Histoire en vrac'],
  'Géographie': ['Géographie', 'Capitales', 'Tour du monde', 'Drapeaux : à quel pays est-ce ?', 'Silhouettes : quel est ce pays ?', 'Transports et voyages', 'Sorties et transports'],
  'Sport': ['Sport', 'Sport en sueur', 'Sport et plein air', 'Adresse'],
  'Télé et pop culture': ['Télé et pop culture', 'Culture', 'Années 80 et 90'],
  'Sciences': ['Sciences', 'Sciences et nature', 'Sciences éclair', 'Corps humain', 'Espace et sciences', 'Inventions et objets', 'Calcul', 'Séries logiques', 'Sciences et techniques', 'Que des chiffres'],
  'Langue et contes': ['Langue', 'Langue et littérature', 'Langue et absurde', 'Langue au chat', 'Expressions', 'Littérature et contes', 'Emojis : expression française', 'Contes et légendes', 'Mots en « eau »', 'Paroles et bluff'],
};
const universOf = theme => Object.keys(UNIVERS).find(u => UNIVERS[u].includes(theme)) || 'Humour et divers';

function hash(s) {
  let h = 2166136261;
  for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return h >>> 0;
}

function read(file, fields, make, key = c => c[0]) {
  let theme = '';
  const out = [];
  fs.readFileSync(path.join(root, 'banque', file), 'utf8').split('\n').forEach((raw, i) => {
    const line = raw.trim();
    if (line.startsWith('## ')) { theme = line.slice(3).trim(); return; }
    if (!line || line.startsWith('#')) return;
    const c = line.split('|').map(x => x.trim());
    if (c.length !== fields || c.some(x => !x)) { errors.push(`${file}:${i + 1} : ${fields} champs attendus`); return; }
    out.push({ theme, key: key(c), data: make(c, out.length, theme, `${file}:${i + 1}`) });
  });
  return out;
}

const num = i => String(i + 1).padStart(3, '0');
const imageData = (kind, question) => (c, i) => ({ title: 'IMAGE', question, mediaName: `banque/${kind}-${num(i)}.svg`, hostNote: c[1] });

const banks = {
  N: read('nuggets.txt', 5, (c, i, t, where) => {
    const answers = c.slice(1);
    if (new Set(answers.map(a => a.toLowerCase())).size !== 4) errors.push(`${where} : réponses en double`);
    const order = answers.map((a, k) => ({ a, k, h: hash(c[0] + k) })).sort((x, y) => x.h - y.h);
    const d = { question: c[0] };
    order.forEach((o, n) => { d['answer' + 'ABCD'[n]] = o.a; if (o.k === 0) d.correctAnswer = 'ABCD'[n]; });
    return d;
  }),
  S: read('sel-ou-poivre.txt', 3, (c, i, t, where) => {
    if (!'SP'.includes(c[1])) errors.push(`${where} : S ou P attendu`);
    return { question: c[0], answer: `${c[1] === 'S' ? 'SEL (vrai)' : 'POIVRE (faux)'} : ${c[2]}` };
  }),
  I: [
    ...read('images-emojis.txt', 2, (c, i, t) => imageData('emoji', t.includes('film') ? 'Quel film ou quelle série se cache ici ?' : 'Quelle expression se cache ici ?')(c, i), c => 'emoji' + c[1]),
    ...read('images-pays.txt', 2, imageData('drapeau', 'À quel pays appartient ce drapeau ?'), c => 'drapeau' + c[1]),
    ...read('images-silhouettes.txt', 2, imageData('silhouette', 'Quel est ce pays ?'), c => 'silhouette' + c[1]),
  ],
  M: read('menus-simples.txt', 3, c => ({ question: c[0], answer: c[1], hostNote: c[2] }), c => c[0] + c[1]),
  L: read('menus.txt', 4, (c, i, t, where) => ({
    name: c[0].replace(/^Menu /, ''),
    questions: c.slice(1).map(x => {
      const p = x.split(' > ');
      if (p.length !== 2) errors.push(`${where} : « question > réponse » attendu`);
      return { q: p[0], a: p[1] };
    }),
  })),
  A: read('additions.txt', 3, c => ({ title: c[0], answer: c[1], hostNote: c[2] }), c => c[0] + c[1]),
  B: read('burger-de-la-mort.txt', 2, c => ({ question: c[0], hostNote: c[1] })),
  C: read('candidats.txt', 3, c => ({ name: c[0], age: c[1], job: c[2] })),
  G: read('cadeaux.txt', 2, c => ({ title: c[0], description: c[1], enabled: true })),
  T: read('toss.txt', 2, c => ({ gameName: c[0], gameType: 'personnalise', instructions: c[1] })),
};

const items = [];
const ids = new Map();
for (const [type, list] of Object.entries(banks)) {
  if (list.length < MIN) errors.push(`${type} : ${list.length} exemples, il en faut ${MIN}`);
  for (const { theme, key, data } of list) {
    const id = `${type}-${hash(key.toLowerCase()).toString(36)}`;
    if (ids.has(id)) errors.push(`${type} : doublon « ${key} »`);
    ids.set(id, key);
    if (data.mediaName && !fs.existsSync(path.join(root, 'img', data.mediaName))) errors.push('Image absente : ' + data.mediaName);
    items.push({ id, type, theme, univers: universOf(theme), data });
  }
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
fs.writeFileSync(path.join(root, 'data/banque.json'), JSON.stringify({ univers: [...Object.keys(UNIVERS), 'Humour et divers'], items }));
for (const [t, l] of Object.entries(banks)) console.log(t, l.length);
