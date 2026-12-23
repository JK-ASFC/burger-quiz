/* Liaison en direct entre l'écran de jeu et les téléphones (canaux Supabase Realtime, rien n'est enregistré en base).
   L'écran parle à tous les téléphones sur le canal du code court. Chaque téléphone a sa propre ligne avec l'écran, au nom secret :
   les autres ne reçoivent ni ses réponses ni ses messages, et le nombre de messages reste raisonnable avec soixante joueurs.
   Le canal du meneur (secret long) est le seul à recevoir les bonnes réponses. */
const BQ_LIVE = (() => {
  const cfg = window.BQ_CONFIG || {};
  const enabled = !!(cfg.supabaseUrl && window.supabase);
  let sb = null;
  const client = () => sb ||= window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey,
    { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'bq-live' } });

  const leaving = new Map();
  // handlers : { événement: fonction(données) } ; onStatus(true|false) suit la connexion.
  function join(name, handlers, onStatus = () => {}) {
    let ok = false, ch = null, left = false;
    // Un canal qu'on vient de quitter doit être vraiment fermé avant d'être rouvert
    (leaving.get(name) || Promise.resolve()).then(() => {
      if (left) return;
      ch = client().channel(name, { config: { broadcast: { self: false } } });
      for (const [event, fn] of Object.entries(handlers)) ch.on('broadcast', { event }, m => { if (!left) fn(m.payload || {}); });
      ch.subscribe(s => { if (left) return; ok = s === 'SUBSCRIBED'; onStatus(ok); });
    });
    return {
      send: (event, payload = {}) => { if (ok) ch.send({ type: 'broadcast', event, payload }); return ok; },
      leave: () => {
        left = true; ok = false;
        if (!ch) return;
        const p = client().removeChannel(ch).catch(() => {}).then(() => { if (leaving.get(name) === p) leaving.delete(name); });
        leaving.set(name, p);
      },
    };
  }

  // Un message sans s'abonner au canal : pour frapper à la porte de l'écran
  async function knock(name, event, payload) {
    try {
      const r = await fetch(cfg.supabaseUrl + '/realtime/v1/api/broadcast', { method: 'POST', headers: { apikey: cfg.supabaseKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [{ topic: name, event, payload, private: false }] }) });
      return r.ok;
    } catch (_) { return false; }
  }

  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const random = n => [...crypto.getRandomValues(new Uint8Array(n))];
  const newCode   = () => random(5).map(x => LETTERS[x % LETTERS.length]).join('');
  const newSecret = () => random(16).map(x => x.toString(16).padStart(2, '0')).join('');

  // Garde l'écran du téléphone allumé. Le navigateur peut lâcher le verrou : on le reprend à chaque retour et à chaque toucher.
  let lock = null, wanted = false;
  async function stayAwake() {
    wanted = true;
    if (lock || document.hidden || !navigator.wakeLock) return;
    try {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { lock = null; if (wanted) setTimeout(stayAwake, 500); });
    } catch (_) { lock = null; }
  }
  document.addEventListener('visibilitychange', () => { if (wanted) stayAwake(); });
  document.addEventListener('pointerup', () => { if (wanted) stayAwake(); });
  return { enabled, join, knock, newCode, newSecret, stayAwake, canStayAwake: 'wakeLock' in navigator,
           door: code => 'bq-s-' + code, line: id => 'bq-t-' + id, players: code => 'bq-j-' + code, host: secret => 'bq-r-' + secret };
})();
