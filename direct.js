/* Liaison en direct entre l'écran de jeu et les téléphones (canaux Supabase Realtime, rien n'est enregistré en base).
   L'écran parle à tous les téléphones sur le canal du code court. Chaque téléphone a sa propre ligne avec l'écran, au nom secret :
   les autres ne reçoivent ni ses réponses ni ses messages, et le nombre de messages reste raisonnable avec soixante joueurs.
   Le canal du meneur (secret long) est le seul à recevoir les bonnes réponses. */
const BQ_LIVE = (() => {
  const cfg = window.BQ_CONFIG || {};
  const enabled = !!cfg.local || !!(cfg.supabaseUrl && window.supabase);
  let sb = null;
  const client = () => sb ||= window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey,
    { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'bq-live' } });

  /* ── Sans internet : le programme local fait passer les messages sur le Wi-Fi (dossier local/) ── */
  const lines = new Map(), waiting = [];
  let ws = null, retry = 300;
  function socket() {
    if (ws) return;
    ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ligne');
    ws.onopen = () => { retry = 300; for (const [name, l] of lines) { say({ j: name }); l.status(true); } waiting.splice(0).forEach(f => f(true)); };
    ws.onmessage = e => { try { const m = JSON.parse(e.data); lines.get(m.n)?.handlers[m.e]?.(m.p || {}); } catch (_) { /* message abîmé */ } };
    ws.onclose = () => { ws = null; for (const l of lines.values()) l.status(false); waiting.splice(0).forEach(f => f(false)); setTimeout(socket, retry); retry = Math.min(retry * 2, 4000); };
  }
  const say = m => { if (ws?.readyState !== 1) return false; ws.send(JSON.stringify(m)); return true; };
  function localJoin(name, handlers, onStatus) {
    const line = { handlers, status: onStatus };
    lines.set(name, line); socket();
    if (say({ j: name })) setTimeout(() => { if (lines.get(name) === line) onStatus(true); });
    return { send: (event, payload = {}) => say({ n: name, e: event, p: payload }),
             leave: () => { if (lines.get(name) !== line) return; lines.delete(name); say({ l: name }); } };
  }
  async function localKnock(name, event, payload) {
    socket();
    if (ws.readyState !== 1 && !await new Promise(r => { waiting.push(r); setTimeout(r, 4000, false); })) return false;
    return say({ n: name, e: event, p: payload });
  }
  // Adresse que les téléphones doivent ouvrir : en local, ce n'est pas « localhost »
  const bases = cfg.bases || [];
  const base = () => cfg.local && ['localhost', '127.0.0.1'].includes(location.hostname) ? (bases.includes(localStorage.bq_adresse) ? localStorage.bq_adresse : bases[0]) || location.href : location.href;
  const nextBase = () => { localStorage.bq_adresse = bases[(bases.indexOf(base()) + 1) % bases.length]; };
  const pageUrl = page => new URL(page, base().split(/[?#]/)[0]).href;

  const leaving = new Map();
  // handlers : { événement: fonction(données) } ; onStatus(true|false) suit la connexion.
  function join(name, handlers, onStatus = () => {}) {
    if (cfg.local) return localJoin(name, handlers, onStatus);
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
    if (cfg.local) return localKnock(name, event, payload);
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
  return { enabled, local: !!cfg.local, bases, base, nextBase, pageUrl, join, knock, newCode, newSecret, stayAwake, canStayAwake: 'wakeLock' in navigator,
           door: code => 'bq-s-' + code, line: id => 'bq-t-' + id, players: code => 'bq-j-' + code, host: secret => 'bq-r-' + secret };
})();
