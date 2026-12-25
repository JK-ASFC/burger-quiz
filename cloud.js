/* Parties en ligne : lecture et écriture dans Supabase, médias compris. */
const BQ_CLOUD = (() => {
  const BUCKET = 'bq-medias';
  const SPECIAL = ['__bdm_music__', '__victory_music__', '__generique_fin__',
    ...['debut', 'T', 'N', 'S', 'L', 'I', 'A', 'B', 'G'].map(t => `__jingle_${t}__`),
    ...['bravo', 'rate', 'tambour', 'applaudir', 'rires', 'gong', 'suspense', 'temps'].map(t => `__son_${t}__`)];
  const MAX_SIZE = 50 * 1024 * 1024;
  const cfg = window.BQ_CONFIG || {};
  const sb = (cfg.supabaseUrl && window.supabase)
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { storageKey: 'bq-auth' } }) : null;

  function must({ data, error }) { if (error) throw new Error(error.message || 'Erreur Supabase'); return data; }
  const read = (k, d) => { try { return JSON.parse(localStorage[k] || '') || d; } catch (_) { return d; } };

  async function user() { return sb ? (await sb.auth.getSession()).data.session?.user || null : null; }
  async function isAdmin() {
    const u = await user();
    return !!u && must(await sb.from('bq_admins').select('user_id').eq('user_id', u.id)).length > 0;
  }
  const signIn  = async (email, password) => must(await sb.auth.signInWithPassword({ email, password }));
  const signUp  = async (email, password) => must(await sb.auth.signUp({ email, password, options: { emailRedirectTo: new URL('admin.html', location.href).href } }));
  const signOut = () => sb.auth.signOut();
  const claim   = async code => must(await sb.rpc('bq_claim_admin', { code }));

  /* ── Questions ── */
  const listQuestions = async () => {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const page = must(await sb.from('bq_questions').select('id,type,theme,data,hidden').order('id').range(from, from + 999));
      rows.push(...page);
      if (page.length < 1000) return rows;
    }
  };
  const saveQuestion   = async q => must(await sb.from('bq_questions').upsert({ id: q.id, type: q.type, theme: q.theme, data: q.data, hidden: !!q.hidden }));
  const deleteQuestion = async id => must(await sb.from('bq_questions').delete().eq('id', id));

  /* ── Parties ── */
  const listPublished = async () => must(await sb.from('bq_parties').select('id,name,updated_at')
    .eq('published', true).eq('is_template', false).order('updated_at', { ascending: false }));
  const listAll = async () => must(await sb.from('bq_parties').select('id,name,published,is_template,updated_at').order('updated_at', { ascending: false }));
  const getParty = async id => must(await sb.from('bq_parties').select('*').eq('id', id).single());
  const setPublished = async (id, published) => must(await sb.from('bq_parties').update({ published }).eq('id', id));

  async function removeParty(id) {
    const files = must(await sb.storage.from(BUCKET).list(id, { limit: 1000 }));
    if (files.length) must(await sb.storage.from(BUCKET).remove(files.map(f => `${id}/${f.name}`)));
    must(await sb.from('bq_parties').delete().eq('id', id));
  }

  const saveTemplate = async t => must(await sb.from('bq_parties').upsert(
    { id: t.id, name: t.name, is_template: true, published: false, slides: t.sequence.map(type => ({ type })) }));

  const mediaOf = s => [s.mediaName, s.cand1Photo, s.cand2Photo].filter(Boolean);

  // Envoie la liste locale, ses médias importés, les listes du Burger de la mort et le « retour au calme ».
  async function saveParty(list, published, progress = () => {}) {
    const slides = await BQ_DB.getSlidesByList(list.id);
    const names  = [...new Set([...slides.flatMap(mediaOf), ...SPECIAL])];
    const media  = [], tooBig = [];
    const bdm    = read('bq_bdm_lists', []).filter(l => (l.questions || []).some(q => (q.text || '').trim()));
    const active = list.bdmId || localStorage.bq_active_bdm || '';
    const row = {
      id: list.id, name: list.name, published, is_template: false, slides,
      bdm_lists: bdm.filter(l => l.id === active || !l.partyId || l.partyId === list.id),
      settings: { media, activeBdm: active, retourCalme: read('bq_retour_calme', {}), teams: list.teams || 0, public: list.public || '', answers: list.answers || '', age: list.age || 0, room: list.room || '' },
    };
    const old = must(await sb.storage.from(BUCKET).list(list.id, { limit: 1000 }));
    const keep = new Set();
    for (const name of names) {
      const blob = (await BQ_DB.getMedia(name))?.blob;
      if (!blob) continue;                       // fichier du site (img/ ou videos/) : rien à envoyer
      if (blob.size > MAX_SIZE) { tooBig.push(name); continue; }
      const ext  = (name.match(/\.([a-z0-9]{1,5})$/i)?.[1] || 'bin').toLowerCase();
      const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))]
        .slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
      const file = `${hash}.${ext}`;
      media.push({ name, file, type: blob.type, size: blob.size, label: blob.name || name });
      if (!keep.has(file) && !old.some(o => o.name === file)) {
        progress(`Envoi de ${blob.name || name}…`);
        must(await sb.storage.from(BUCKET).upload(`${list.id}/${file}`, blob, { contentType: blob.type || 'application/octet-stream', upsert: true }));
      }
      keep.add(file);
    }
    must(await sb.from('bq_parties').upsert(row));
    const stale = old.filter(o => !keep.has(o.name)).map(o => `${list.id}/${o.name}`);
    if (stale.length) must(await sb.storage.from(BUCKET).remove(stale));
    const { updated_at } = must(await sb.from('bq_parties').select('updated_at').eq('id', list.id).single());
    return { tooBig, updatedAt: updated_at };
  }

  // Copie une partie en ligne dans ce navigateur, sans écraser un média local différent.
  async function openParty(id, progress = () => {}) {
    const p = await getParty(id);
    const st = p.settings || {}, renamed = {};
    const blobs = [];
    for (const m of st.media || []) {
      const local = (await BQ_DB.getMedia(m.name))?.blob;
      if (local && local.size === m.size) continue;
      if (local && SPECIAL.includes(m.name)) continue;
      progress(`Téléchargement de ${m.label || m.name}…`);
      const data = must(await sb.storage.from(BUCKET).download(`${id}/${m.file}`));
      const name = local ? `${id.slice(0, 8)}-${m.name}` : m.name;
      if (local) renamed[m.name] = name;
      blobs.push([name, new File([data], m.label || m.name, { type: m.type })]);
    }
    for (const [name, blob] of blobs) await BQ_DB.putMedia(name, blob);

    for (const s of await BQ_DB.getSlidesByList(id)) await BQ_DB.delSlide(s.id);
    for (const [i, s] of p.slides.entries()) {
      const c = { ...s, id: BQ_DB.uuid(), listId: id, order: i };
      for (const k of ['mediaName', 'cand1Photo', 'cand2Photo']) if (renamed[c[k]]) c[k] = renamed[c[k]];
      await BQ_DB.putSlide(c);
    }
    const mine = p.bdm_lists || [];
    const others = read('bq_bdm_lists', []).filter(l => !mine.some(m => m.id === l.id));
    localStorage.bq_bdm_lists = JSON.stringify([...others, ...mine]);
    if (st.activeBdm && mine.some(l => l.id === st.activeBdm)) localStorage.bq_active_bdm = st.activeBdm;
    if (st.retourCalme?.titre || st.retourCalme?.message) localStorage.bq_retour_calme = JSON.stringify(st.retourCalme);

    const lists = read('bq_qlists', []).filter(l => l.id !== id);
    lists.push({ id, name: p.name, bdmId: st.activeBdm || '', teams: st.teams || 0, public: st.public || '', answers: st.answers || '', age: st.age || 0, room: st.room || '', cloudAt: p.updated_at });
    localStorage.bq_qlists = JSON.stringify(lists);
    return p;
  }

  return { enabled: !!sb, user, isAdmin, signIn, signUp, signOut, claim, listQuestions, saveQuestion, deleteQuestion,
           listPublished, listAll, setPublished, removeParty, saveTemplate, saveParty, openParty };
})();
