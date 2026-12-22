/* Liaison en direct entre l'écran de jeu et les téléphones (canaux Supabase Realtime, rien n'est enregistré en base).
   Deux canaux : celui des candidats (code court) et celui du meneur (secret long, seul à recevoir les réponses). */
const BQ_LIVE = (() => {
  const cfg = window.BQ_CONFIG || {};
  const enabled = !!(cfg.supabaseUrl && window.supabase);
  let sb = null;
  const client = () => sb ||= window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey,
    { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'bq-live' } });

  // handlers : { événement: fonction(données) } ; onStatus(true|false) suit la connexion.
  function join(name, handlers, onStatus = () => {}) {
    const ch = client().channel(name, { config: { broadcast: { self: false } } });
    for (const [event, fn] of Object.entries(handlers)) ch.on('broadcast', { event }, m => fn(m.payload || {}));
    let ok = false;
    ch.subscribe(s => { ok = s === 'SUBSCRIBED'; onStatus(ok); });
    return {
      send: (event, payload = {}) => { if (ok) ch.send({ type: 'broadcast', event, payload }); return ok; },
      leave: () => client().removeChannel(ch),
    };
  }

  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const random = n => [...crypto.getRandomValues(new Uint8Array(n))];
  const newCode   = () => random(5).map(x => LETTERS[x % LETTERS.length]).join('');
  const newSecret = () => random(16).map(x => x.toString(16).padStart(2, '0')).join('');

  // Garde l'écran du téléphone allumé quand le navigateur le permet.
  async function stayAwake() {
    try { await navigator.wakeLock?.request('screen'); } catch (_) { /* refusé : sans conséquence */ }
  }
  return { enabled, join, newCode, newSecret, stayAwake,
           players: code => 'bq-j-' + code, host: secret => 'bq-r-' + secret };
})();
