/* Jeu disponible sans internet. Les pages viennent du réseau quand il répond, sinon de la copie ; images et vidéos, de la copie d'abord. */
const CACHE = 'bq-v2';
const CORE = ['./', 'index.html', 'admin.html', 'burgerquizz.html', 'guide.html', 'fiche.html', 'imprimer.html', 'style.css', 'ecran.css', 'telephones.css', 'admin-plus.css',
  'buzzer.html', 'regie.html', 'scores.html', 'equipes.js', 'sons.js', 'airs.js', 'extras.js', 'controle.js', 'gages.js', 'suite.js', 'lancements.js', 'partage.js', 'admin-partage.js', 'data/parties.json', 'autrement.html', 'lisibilite.html', 'admin-colo.js', 'sejour.js', 'nuggets.js', 'pubs.js', 'config.js', 'db.js', 'banque.js', 'cloud.js', 'direct.js', 'ecran.js', 'fonctions.js', 'telephones.js', 'invites.js', 'admin-outils.js', 'admin-plus.js',
  'vendor/supabase.js', 'vendor/qrcode.js', 'data/banque.json', 'manifest.webmanifest', 'horse.woff2', 'Avenir-Black.ttf', 'videos/addition.mp4', 'videos/burger-mort.mp4', 'videos/fin.mp3',
  'img/logo.png', 'img/mayo.png', 'img/ketchup.png', 'img/icone-192.png', ...['composer', 'check', 'accueil', 'nuggets', 'regie', 'buzzer'].map(n => `img/guide/${n}.webp`), ...Array.from({ length: 26 }, (_, i) => `img/score-${String(i).padStart(2, '0')}.jpg`)];

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.addAll(CORE);
  self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('bq-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
  // Images de la banque : en arrière-plan, sans bloquer l'installation
  const c = await caches.open(CACHE), bank = await (await c.match('data/banque.json')).json();
  const imgs = [...new Set(bank.items.map(q => q.data.mediaName).filter(Boolean))].map(n => 'img/' + n);
  for (let i = 0; i < imgs.length; i += 10) await Promise.all(imgs.slice(i, i + 10).map(async u => { if (!await c.match(u)) await c.add(u).catch(() => {}); }));
})()));

const isMedia = p => /\/(img|videos|vendor)\/|\.(woff2|ttf)$/.test(p);
async function ranged(req, res) {
  const m = /bytes=(\d+)-(\d*)/.exec(req.headers.get('range') || '');
  if (!m || res.status !== 200) return res;
  const b = await res.blob(), from = +m[1], to = m[2] ? Math.min(+m[2], b.size - 1) : b.size - 1;
  return new Response(b.slice(from, to + 1), { status: 206, headers: { 'Content-Type': res.headers.get('Content-Type') || '', 'Content-Range': `bytes ${from}-${to}/${b.size}`, 'Content-Length': String(to - from + 1), 'Accept-Ranges': 'bytes' } });
}
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), copy = () => c.match(req, { ignoreSearch: true, ignoreVary: true });
    if (isMedia(url.pathname)) {
      const hit = await copy(); if (hit) return ranged(req, hit);
      const res = await fetch(req); if (res.status === 200) c.put(req, res.clone()).catch(() => {}); return res;
    }
    const net = fetch(req).then(res => { if (res.status === 200) c.put(url.origin + url.pathname, res.clone()).catch(() => {}); return res; });
    net.catch(() => {});
    // Réseau trop lent : la copie prend le relais
    const slow = new Promise(r => setTimeout(async () => { const hit = await copy(); if (hit) r(hit); }, 4000));
    try { return await Promise.race([net, slow]); } catch (err) { const hit = await copy(); if (hit) return hit; throw err; }
  })());
});
