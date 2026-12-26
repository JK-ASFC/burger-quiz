// Compose les parties prêtes à jouer (data/parties.json) avec le tirage du site, toujours le même pour une banque donnée.
// À relancer après scripts/build-banque.mjs.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), src = f => fs.readFileSync(path.join(root, f), 'utf8');

const P = [
  ['animaux', '🦁', 'La ménagerie', 'Bêtes à poils, à plumes et à questions.', 'colo', 9, ['Animaux et nature'], { T: 1, N: 8, NI: 3, NP: 3, S: 8, L: 1, A: 5, B: 1 }],
  ['petits', '🧸', 'Première veillée des petits', 'Phrases courtes, images et quelques mimes.', 'colo', 6, ['Mots simples', 'Animaux et nature'], { T: 1, N: 8, NP: 8, NB: 3, A: 3, AD: 2 }],
  ['monde', '🌍', 'Le tour du monde', 'Drapeaux, capitales et silhouettes de pays.', 'colo', 9, ['Géographie'], { T: 1, N: 8, NI: 4, NP: 4, S: 8, L: 1, A: 4, B: 1 }],
  ['cinema', '🎬', 'Ciné-colo', 'Films, dessins animés et personnages.', 'colo', 9, ['Cinéma', 'Télé et pop culture'], { T: 1, N: 8, NT: 3, S: 8, I: 4, L: 1, A: 6, B: 1 }],
  ['musique', '🎵', 'La boum', 'Airs à reconnaître et chansons à mimer.', 'colo', 9, ['Musique'], { T: 1, N: 5, NB: 10, S: 8, A: 6, B: 1 }],
  ['sport', '🤸', 'On bouge tout', 'Un défi physique toutes les deux questions.', 'colo', 9, ['Sport', 'Colo'], { T: 1, N: 8, S: 8, AD: 8, B: 1 }],
  ['cuisine', '🍔', 'À table !', 'Tout ce qui se mange, ou presque.', 'colo', 9, ['Cuisine'], { T: 1, N: 8, NT: 2, S: 8, L: 1, A: 5, B: 1 }],
  ['contes', '🐉', 'Il était une fois', 'Contes, légendes, livres et expressions.', 'colo', 9, ['Langue et contes'], { T: 1, N: 8, NT: 3, S: 8, L: 1, A: 5, B: 1 }],
  ['sciences', '🔬', 'Les petits savants', 'Corps, planètes, inventions et chiffres.', 'colo', 12, ['Sciences', 'Animaux et nature'], { T: 1, N: 10, NT: 3, S: 8, L: 1, A: 4, B: 1 }],
  ['pluie', '🌧️', 'Vingt minutes de pluie', 'Sans rien installer, en attendant l\'éclaircie.', 'colo', 9, ['Colo', 'Humour et divers'], { N: 6, S: 4, A: 3, B: 1 }],
  ['derniere', '🌟', 'La dernière soirée', 'La grande partie de fin de séjour, tout le monde joue.', 'colo', 9, ['Colo', 'Humour et divers'], { C: 1, T: 1, N: 8, NI: 3, NP: 3, NB: 3, S: 8, L: 2, A: 6, AD: 3, B: 1 }],
  ['ados', '😎', 'Veillée des ados', 'Plus dur, plus de pièges.', 'colo', 15, ['Télé et pop culture', 'Histoire', 'Musique'], { T: 1, N: 10, NT: 4, NB: 4, S: 8, L: 2, A: 6, B: 1 }],
  ['famille', '👵', 'Le repas de famille', 'De sept à soixante-dix-sept ans.', 'tous', 0, ['Cuisine', 'Langue et contes', 'Animaux et nature'], { T: 1, N: 8, NI: 3, S: 8, L: 1, A: 6, B: 1, G: 1 }],
  ['emission', '📺', 'La grande émission', 'Toutes les épreuves, dans l\'ordre.', 'tous', 0, [], { C: 1, T: 1, N: 8, S: 8, L: 2, A: 10, B: 1, G: 1 }],
  ['culture', '🎓', 'Culture générale', 'Histoire, géographie et sciences.', 'tous', 0, ['Histoire', 'Géographie', 'Sciences'], { T: 1, N: 10, S: 8, I: 4, L: 2, A: 6, B: 1 }],
  ['adultes', '🔞', 'Les enfants sont couchés', 'Les sujets qui fâchent, avec le sourire.', 'adulte', 0, ['Entre adultes'], { T: 1, N: 10, S: 8, L: 2, A: 8, B: 1, G: 1 }],
];
const ORDER = ['C', 'T', 'N', 'NI', 'NP', 'NT', 'NB', 'S', 'I', 'L', 'A', 'AD', 'B', 'G'];
function seeded(text) { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 1 | h); h ^= h + Math.imul(h ^ (h >>> 7), 61 | h); return ((h ^ (h >>> 14)) >>> 0) / 4294967296; }; }

const box = { localStorage: {}, console, structuredClone, fetch: async f => ({ ok: true, json: async () => JSON.parse(src(f)) }) };
vm.createContext(box);
vm.runInContext(['pubs.js', 'sons.js', 'airs.js', 'banque.js'].map(src).join('\n') + '\nthis.B = BQ_BANK; this.setRandom = f => { Math.random = f; };', box);
const { B } = box; await B.load();
const out = P.map(([id, icon, name, desc, pub, age, univers, counts]) => {
  box.setRandom(seeded(id)); B.public = pub; B.age = age;
  const used = new Set(), slides = [], add = (t, qs) => { if (!qs.length) throw new Error(`${name} : pas assez de ${t}`); slides.push({ t, q: [...qs].map(q => q.id) }); };
  for (const t of ORDER) {
    if (t === 'B' && counts.B) { slides.push({ type: 'V', mediaName: 'burger-mort.mp4' }, { type: 'B' }); continue; }
    if (t === 'A' && counts.A) slides.push({ type: 'V', mediaName: 'addition.mp4' });
    if (t === 'S' && counts.S) { for (const q of B.pickSerie(counts.S, univers, used)) add('S', [q]); continue; }
    for (let i = 0; i < (counts[t] || 0); i++) { const qs = t === 'L' ? B.pickMenus(univers, used) : B.pick(t, B.perSlide(t), univers, used); qs.forEach(q => used.add(q.id)); add(t, qs); }
  }
  return { id, icon, name, desc, public: pub, ...(age && { age }), slides, ...(counts.B && { bdm: [...B.pick('B', 10, univers, used)].map(q => q.id) }) };
});
fs.writeFileSync(path.join(root, 'data/parties.json'), JSON.stringify(out));
console.log(out.map(p => `${p.name} : ${p.slides.length} slides`).join('\n'));
