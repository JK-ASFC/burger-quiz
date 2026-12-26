/* Partager une partie : lien, fichier, ou envoi direct vers un autre écran. Celui qui reçoit a toujours sa propre copie. */
const BQ_PARTAGE = (() => {
  const read = (k, d) => { try { return JSON.parse(localStorage[k] || '') || d; } catch (_) { return d; } };
  const MEDIA = ['mediaName', 'cand1Photo', 'cand2Photo', 'picA', 'picB', 'picC', 'picD'];
  const SKIP = ['id', 'listId', 'order'];
  const bare = s => Object.fromEntries(Object.entries(s).filter(([k, v]) => !SKIP.includes(k) && v !== '' && v != null));
  const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

  /* ── Emballer ── */
  // Une question de la banque non modifiée voyage par son numéro : le lien reste court
  function short(slide) {
    const s = bare(slide), code = BQ_BANK.codeOf(s), qs = (s.qids || []).map(find);
    if (!qs.length || qs.some(q => !q || q.mine)) return s;
    return same(bare({ type: BQ_BANK.realType(code), ...BQ_BANK.toSlideData(code, qs) }), s) ? { t: code, q: s.qids } : s;
  }
  let index = null;
  function find(id) {
    index ||= new Map(['N', 'NI', 'NP', 'NT', 'NB', 'S', 'I', 'M', 'L', 'A', 'AD', 'B', 'T', 'C', 'G', 'P'].flatMap(t => BQ_BANK.all(t, true)).map(q => [q.id, q]));
    return index.get(id);
  }
  // withMedia : photos et sons importés, réduits à 3 Mo par fichier et 20 Mo en tout
  async function pack(id, withMedia) {
    await BQ_BANK.load(); index = null;
    const l = read('bq_qlists', []).find(x => x.id === id) || {}, slides = await BQ_DB.getSlidesByList(id);
    const bdm = slides.some(s => s.type === 'B') ? read('bq_bdm_lists', []).find(b => b.id === (l.bdmId || localStorage.bq_active_bdm)) : null;
    const p = { partage: 1, name: l.name || 'Partie sans nom', public: l.public || '', age: l.age || 0, teams: l.teams || 0, answers: l.answers || '', room: l.room || '', slides: slides.map(short) };
    if (bdm) p.bdm = bdm.questions.map(q => { const b = q.qid && find(q.qid); return b && !b.mine && b.data.question === q.text && (b.data.hostNote || '') === (q.answer || '') ? q.qid : q; });
    const names = [...new Set(slides.flatMap(s => MEDIA.map(k => s[k])).filter(Boolean))], left = [];
    let total = 0; const media = [];
    for (const name of names) {
      const blob = (await BQ_DB.getMedia(name).catch(() => null))?.blob;
      if (!blob) continue;                       // image du site : rien à envoyer
      if (!withMedia || blob.size > 3e6 || total + blob.size > 20e6) { left.push(name); continue; }
      total += blob.size;
      media.push({ name, type: blob.type, data: await new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(blob); }) });
    }
    if (media.length) p.media = media;
    return { pack: p, left };
  }

  /* ── Déballer : on ne garde que du texte simple, jamais de code ── */
  const text = v => String(v).slice(0, 2000).replace(/</g, '‹').replace(/>/g, '›');
  const file = v => { const t = String(v).slice(0, 160); return /^[\p{L}\p{N}\p{Extended_Pictographic}\u200d\ufe0f _.()'’/-]+$/u.test(t) && !t.includes('..') ? t : ''; };
  const KEY = /^[A-Za-z][A-Za-z0-9]{0,30}$/;
  function clean(v, k, depth = 0) {
    if (typeof v === 'number' || typeof v === 'boolean') return v;
    if (typeof v === 'string') return MEDIA.includes(k) ? file(v) : text(v);
    if (depth > 3 || !v) return '';
    if (Array.isArray(v)) return v.slice(0, 60).map(x => clean(x, k, depth + 1));
    return Object.fromEntries(Object.entries(v).filter(([n]) => KEY.test(n)).slice(0, 60).map(([n, x]) => [n, clean(x, n, depth + 1)]));
  }
  const one = (v, list) => list.includes(v) ? v : '';
  async function unpack(p) {
    if (!p || p.partage !== 1 || !Array.isArray(p.slides)) throw new Error('ce n\'est pas une partie de Burger Quiz');
    await BQ_BANK.load(); index = null;
    const mode = one(p.public, ['colo', 'tous', 'adulte']), was = [BQ_BANK.public, BQ_BANK.age], used = new Set();
    let changed = 0; const slides = [], keep = v => String(v).slice(0, 80);
    try {
      if (mode) BQ_BANK.public = mode; BQ_BANK.age = p.age;
      for (const s of p.slides.slice(0, 300)) {
        if (!s || typeof s !== 'object') continue;
        if (s.t) {
          const code = one(s.t, ['N', 'NI', 'NP', 'NT', 'NB', 'S', 'I', 'M', 'L', 'A', 'AD', 'T', 'C', 'G', 'P']); if (!code) continue;
          let qs = [].concat(s.q || []).map(q => find(keep(q))).filter(Boolean);
          // La question n'existe plus dans la banque : une autre du même genre la remplace
          if (qs.length < [].concat(s.q || []).length || !qs.length) { qs = BQ_BANK.pick(code, BQ_BANK.perSlide(code), [], used); changed++; }
          if (!qs.length) continue;
          qs.forEach(q => used.add(q.id));
          slides.push({ type: BQ_BANK.realType(code), ...BQ_BANK.toSlideData(code, qs) });
        } else if (one(s.type, [...'VNSIMLABCGTP'])) { const c = clean(s); if (Array.isArray(s.qids)) c.qids = s.qids.map(keep); c.type = s.type; if (!['colo', 'grand', 'adulte'].includes(c.public)) delete c.public; slides.push(c); }
      }
    } finally { [BQ_BANK.public, BQ_BANK.age] = was; }
    if (!slides.length) throw new Error('cette partie est vide');
    const bdm = Array.isArray(p.bdm) ? p.bdm.slice(0, 10).map(q => { const b = typeof q === 'string' && find(keep(q)); return b ? BQ_BANK.toBdmQuestions([b])[0] : clean(q && typeof q === 'object' ? q : { text: '', answer: '' }); }) : null;
    return { name: text(p.name || 'Partie partagée').slice(0, 110), public: mode, age: BQ_BANK.AGES[p.age] ? +p.age : 0, teams: Math.min(BQ_TEAMS.MAX, Math.max(0, Math.floor(+p.teams) || 0)),
      answers: one(p.answers, ['tel', 'equipe', 'cartons']), room: one(p.room, ['petite', 'calme']), slides, bdm, changed, media: Array.isArray(p.media) ? p.media.slice(0, 120) : [] };
  }
  // Nouveaux numéros partout : modifier la copie ne change pas l'original
  async function add(u) {
    const id = BQ_DB.uuid(), lists = read('bq_qlists', []), renamed = {};
    for (const m of u.media) {
      const name = file(m?.name), d = /^data:((?:image|audio|video)\/[\w.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(m?.data || '');
      if (!name || !d || d[1].includes('svg')) continue;
      const blob = new File([Uint8Array.from(atob(d[2]), c => c.charCodeAt(0))], name, { type: d[1] }), local = (await BQ_DB.getMedia(name).catch(() => null))?.blob;
      const as = local && local.size !== blob.size ? `${id.slice(0, 8)}-${name}` : name;
      renamed[name] = as; await BQ_DB.putMedia(as, blob);
    }
    for (const [i, s] of u.slides.entries()) { const c = { ...s, id: BQ_DB.uuid(), listId: id, order: i }; for (const k of MEDIA) if (renamed[c[k]]) c[k] = renamed[c[k]]; await BQ_DB.putSlide(c); }
    let bdmId = '';
    if (u.bdm) { bdmId = BQ_DB.uuid(); localStorage.bq_bdm_lists = JSON.stringify([...read('bq_bdm_lists', []), { id: bdmId, partyId: id, name: u.name, questions: u.bdm }]); }
    let name = u.name; for (let n = 1; lists.some(l => l.name === name); n++) name = `${u.name} (copie${n > 1 ? ' ' + n : ''})`;
    lists.push({ id, name, bdmId, teams: u.teams, public: u.public, answers: u.answers, room: u.room, age: u.age });
    localStorage.bq_qlists = JSON.stringify(lists);
    return { id, name };
  }

  /* ── Lien : la partie est dans l'adresse elle-même, rien n'est envoyé sur un serveur ── */
  const b64 = u => btoa(Array.from(u, c => String.fromCharCode(c)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  async function through(data, stream) { return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer()); }
  // Depuis le programme sans internet, le lien mène au site public : l'adresse locale n'existe que sur ce Wi-Fi
  const page = () => BQ_LIVE.local ? 'https://jk-asfc.github.io/burger-quiz/admin.html' : new URL('admin.html', location.href).href;
  async function link(p) { const { media, ...light } = p; return page() + '#partie=' + b64(await through(new TextEncoder().encode(JSON.stringify(light)), new CompressionStream('deflate-raw'))); }
  async function fromLink(hash) {
    const raw = Uint8Array.from(atob(hash.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    // Un lien piégé pourrait gonfler sans fin : on s'arrête à 3 Mo
    const r = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = []; let size = 0;
    for (;;) { const { done, value } = await r.read(); if (done) break; size += value.length; if (size > 3e6) { r.cancel(); throw new Error('lien trop lourd'); } parts.push(value); }
    return JSON.parse(await new Blob(parts).text());
  }

  /* ── Envoi direct : l'autre écran affiche un QR code, celui-ci le scanne ── */
  const room = secret => 'bq-p-' + secret, SIZE = 60000;
  function receive(secret, got, onStatus, progress) {
    let parts = [], n = 0, last = '';
    const ch = BQ_LIVE.join(room(secret), { part: async m => {
      if (typeof m.d !== 'string' || !(m.n > 0 && m.n < 600) || !(m.i >= 0 && m.i < m.n)) return;
      if (m.id !== last) { last = m.id; parts = []; n = m.n; }
      parts[m.i] = m.d; ch.send('got', { i: m.i, id: m.id });
      const have = parts.filter(x => x != null).length; progress(have / n);
      if (have === n && parts.length === n) { const all = parts.join(''); parts = []; n = 0; try { got(JSON.parse(all)); } catch (_) { /* envoi abîmé : l'autre écran peut recommencer */ } }
    } }, onStatus);
    return ch;
  }
  function send(secret, p, progress) {
    return new Promise((ok, ko) => {
      const all = JSON.stringify(p), n = Math.ceil(all.length / SIZE), id = BQ_LIVE.newCode(); let i = 0, tries = 0, timer;
      const end = (fn, v) => { clearTimeout(timer); ch.leave(); fn(v); };
      const push = () => { clearTimeout(timer); if (tries++ > 6) { end(ko, new Error('l\'autre écran ne répond pas')); return; } ch.send('part', { i, n, id, d: all.slice(i * SIZE, (i + 1) * SIZE) }); timer = setTimeout(push, 2500); };
      const ch = BQ_LIVE.join(room(secret), { got: m => { if (m.id !== id || m.i !== i) return; i++; tries = 0; progress(i / n); if (i === n) end(ok); else push(); } }, on => { if (on) push(); });
      timer = setTimeout(push, 4000);
    });
  }
  return { pack, unpack, add, link, fromLink, receive, send };
})();
