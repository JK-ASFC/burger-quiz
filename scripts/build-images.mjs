// Fabrique les images de la banque (img/banque/*.svg).
// Dépendances : npm i flag-icons @twemoji/svg world-atlas topojson-client d3-geo
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const modules = process.env.BQ_MODULES || path.join(root, 'node_modules');
const require = createRequire(path.join(modules, 'x.js'));
const { feature } = require('topojson-client');
const { geoPath, geoAzimuthalEqualArea, geoCentroid, geoArea } = require('d3-geo');

const out = path.join(root, 'img/banque');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const lines = f => fs.readFileSync(path.join(root, 'banque', f), 'utf8').split('\n')
  .filter(l => l.trim() && !l.startsWith('#')).map(l => l.replace(/^\(grands\) /, '').split('|').map(x => x.trim()));

// Énigmes en emojis
lines('images-emojis.txt').forEach(([emojis], i) => {
  const parts = [...new Intl.Segmenter('fr', { granularity: 'grapheme' }).segment(emojis)].map(s => s.segment);
  const inner = parts.map((g, k) => {
    const cps = [...g].map(c => c.codePointAt(0).toString(16));
    const names = [cps.join('-'), cps.filter(c => c !== 'fe0f').join('-')];
    const file = names.map(n => path.join(modules, '@twemoji/svg', n.replace(/^00/, '') + '.svg')).find(f => fs.existsSync(f));
    if (!file) throw new Error('Emoji introuvable : ' + g + ' ' + names);
    return fs.readFileSync(file, 'utf8').replace('<svg ', `<svg x="${k * 42 + 3}" y="6" width="36" height="36" `);
  }).join('');
  const w = parts.length * 42;
  fs.writeFileSync(path.join(out, `emoji-${String(i + 1).padStart(3, '0')}.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} 48" width="${w * 8}" height="384"><rect width="${w}" height="48" rx="8" fill="#FFF6C2"/>${inner}</svg>`);
});

// Drapeaux : noms de fichiers neutres, pour ne pas donner la réponse
lines('images-pays.txt').forEach(([code], i) => {
  const svg = fs.readFileSync(path.join(modules, 'flag-icons/flags/4x3', code + '.svg'), 'utf8')
    .replace('<svg ', '<svg width="800" height="600" ');
  fs.writeFileSync(path.join(out, `drapeau-${String(i + 1).padStart(3, '0')}.svg`), svg);
});

// Silhouettes : on garde le territoire principal et ses îles proches
const topo = JSON.parse(fs.readFileSync(path.join(modules, 'world-atlas/countries-50m.json'), 'utf8'));
const world = feature(topo, topo.objects.countries).features;
lines('images-silhouettes.txt').forEach(([id], i) => {
  const f = world.find(x => x.id === id);
  if (!f) throw new Error('Pays introuvable : ' + id);
  let polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  const area = p => geoArea({ type: 'Polygon', coordinates: p });
  const main = polys.reduce((a, b) => area(a) > area(b) ? a : b);
  const c = geoCentroid({ type: 'Polygon', coordinates: main });
  const reach = id === '360' ? 30 : Math.max(7, Math.sqrt(area(main)) * 180 / Math.PI * 1.6);
  polys = polys.filter(p => {
    const d = geoCentroid({ type: 'Polygon', coordinates: p });
    const dx = ((d[0] - c[0] + 540) % 360 - 180) * Math.cos(c[1] * Math.PI / 180);
    return Math.hypot(dx, d[1] - c[1]) < reach;
  });
  const geo = { type: 'MultiPolygon', coordinates: polys };
  const proj = geoAzimuthalEqualArea().rotate([-c[0], -c[1]]).fitExtent([[40, 40], [760, 560]], geo);
  const d = geoPath(proj).digits(1)(geo);
  fs.writeFileSync(path.join(out, `silhouette-${String(i + 1).padStart(3, '0')}.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600"><rect width="800" height="600" rx="24" fill="#FFF6C2"/><path d="${d}" fill="#CC0000"/></svg>`);
});
console.log(fs.readdirSync(out).length + ' images');
