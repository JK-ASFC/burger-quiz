/* Écran de jeu : reçoit les buzzers des candidats et les commandes du meneur, et leur renvoie l'état de la partie. */
(() => {
  const $ = id => document.getElementById(id);
  const PLAYER_TIMEOUT = 35000, HOST_TIMEOUT = 25000, MAX_PLAYERS = 90, FAIR_WAIT = 350, LATE = 1200;
  const RULES = {
    V: 'Vidéo en cours. Suivant pour continuer.',
    get N() { return mode() === 'cartons' ? 'Toutes les équipes lèvent leur carton A, B, C ou D. Touchez ensuite celles qui ont juste.' : ans.mode === 'tel' ? 'Tout le monde répond sur son téléphone. 1 miam par équipe qui a juste.' : 'Chacun son tour, pas de rapidité. 1 miam par bonne réponse.'; },
    get S() { return 'Rapidité : lisez bien les deux choix. ' + (active().length > 2 ? 'Après une erreur, les autres équipes tentent leur chance.' : 'Une erreur donne le miam à l\'autre équipe.'); },
    I: 'Laissez tout le monde regarder, puis donnez la parole.',
    M: 'L\'équipe répond ensemble. 1 miam par bonne réponse.',
    get L() { return active().length > 3 ? 'Chaque équipe choisit un menu, à tour de rôle. Les équipes sans menu jouent le slide suivant.' : 'Une équipe choisit un menu, puis les autres choisissent parmi ceux qui restent.'; },
    A: 'Faites n\'importe quoi, ils buzzent, et vous donnez les miams.',
    B: 'Lisez les dix questions à la suite. Aucune réponse avant la fin.',
    C: 'Présentez les candidats.', G: 'Montrez le cadeau.', T: 'Le gagnant prend la main.',
    P: 'Lisez la publicité avec le plus grand sérieux.',
  };

  /* ── Réglages de la partie ── */
  const listId = new URLSearchParams(location.search).get('list') || '';
  let party = {};
  try { party = JSON.parse(localStorage.bq_qlists || '[]').find(l => l.id === listId) || {}; } catch (_) {}
  const colo = party.public === 'colo';
  const PUBLIC_NAMES = { colo: '🏕️ Mode Colo', tous: '👨‍👩‍👧 Tous publics', adulte: '🔞 Mode Adultes' };
  // En colo, pas de photo d'enfant à l'écran sans que l'animateur l'ait décidé
  const opts = { photos: !colo, chat: true, qr: true, auto: true, solo: party.answers === 'equipe', courage: true };
  // Réponses sur les téléphones : celles de la question en cours, par joueur
  const MODES = ['tel', 'cartons'];
  const ans = { mode: party.answers === 'equipe' ? 'tel' : MODES.includes(party.answers) ? party.answers : '', ok: new Set(), okPaid: false, open: false, team: '', by: new Map(), cd: null, closedAt: 0, paid: new Set(), right: null, key: null };
  // Internet coupé en pleine partie : les réponses passent aux cartons, sans rien perdre, puis reviennent aux téléphones
  const backup = { on: false, since: 0 };
  const mode = () => backup.on && ans.mode === 'tel' ? 'cartons' : ans.mode;
  const chats = new Map(); // équipe : derniers messages, jamais enregistrés
  let news = null, verdict = null;

  let session = null, players = new Map(), hosts = new Map(), link = null, hostLink = null, online = false;
  let round = { open: false, winner: null, blocked: [], times: [], wait: null }, roundKey = null, muted = false;
  const lines = new Map(); // identifiant du téléphone : sa ligne directe avec l'écran
  let door = null;
  // Présentation : fiches envoyées par les téléphones, gardées le temps de la page. stage = 'wait', 'all' ou l'id présenté
  const cands = new Map();
  let stage = 'wait';
  let lobby = null; // accueil avant la partie : { go(reprendre), resume: texte ou '', teams, auto, goal }
  let askBdm = null, lastView = '', lastState = '';

  const hostCount = () => [...hosts.values()].filter(t => Date.now() - t < HOST_TIMEOUT).length;
  const hostHere = () => hostCount() > 0;
  const seen = p => { hosts.set(String(p.h || 'meneur').slice(0, 40), Date.now()); if (hosts.size > 20) hosts.delete(hosts.keys().next().value); };
  const here = p => Date.now() - p.seen < PLAYER_TIMEOUT;
  const present = () => [...players.values()].filter(here);
  const active = () => lobby ? lobby.teams : state.teams;

  /* ── Connexion ── */
  function start(renew = false) {
    if (link) { link.leave(); hostLink.leave(); door.leave(); lines.forEach(l => l.leave()); lines.clear(); }
    try { session = renew ? null : JSON.parse(localStorage.bq_session || 'null'); } catch (_) { session = null; }
    if (!session?.code || !session?.secret) {
      session = { code: BQ_LIVE.newCode(), secret: BQ_LIVE.newSecret() };
      localStorage.bq_session = JSON.stringify(session);
    }
    if (renew) { cands.clear(); stage = 'wait'; delete localStorage.bq_roster; }
    players = new Map(); hosts = new Map(); lastView = lastState = '';
    link = BQ_LIVE.join(BQ_LIVE.players(session.code), {}, ok => { online = ok; lastState = ''; if (ok) link.send('who'); renderPanel(); });
    door = BQ_LIVE.join(BQ_LIVE.door(session.code), { hi: p => { if (p.ask) lastState = ''; else openLine(p.id); } });
    restoreRoster();
    hostLink = BQ_LIVE.join(BQ_LIVE.host(session.secret), {
      hello: p => { const n = hostCount(); seen(p); if (hostCount() !== n) { lastView = ''; renderPanel(); sendPhotos(); sendChats(); } },
      refresh: p => { seen(p); lastView = ''; sendPhotos(); sendChats(); },
      cmd: c => { seen(c); command(c); tick(); },
    }, ok => { lastView = ''; if (ok) hostLink.send('who'); });
  }

  /* ── Une ligne par téléphone ── */
  const ID = /^[0-9a-f]{32}$/;
  function openLine(id) {
    if (!ID.test(id || '')) return;
    if (lines.has(id)) { lines.get(id).send('hey'); return; }
    if (lines.size >= MAX_PLAYERS) {
      const gone = [...lines.keys()].find(k => !players.has(k) || !here(players.get(k)));
      if (!gone) return;
      drop(gone);
    }
    const l = BQ_LIVE.join(BQ_LIVE.line(id), {
      hello: p => onHello({ ...p, id }), buzz: p => onBuzz({ ...p, id }), photo: p => onPhoto({ ...p, id }),
      answer: p => onAnswer(id, p), chat: p => onChat(id, p), bye: () => drop(id),
    }, ok => { if (ok) l.send('hey'); });
    lines.set(id, l);
  }
  function drop(id) { lines.get(id)?.leave(); lines.delete(id); players.delete(id); cands.delete(id); saveRoster(); renderPanel(); }
  const tell = (id, event, payload) => lines.get(id)?.send(event, payload);
  function greet(p, full) {
    const a = ans.by.get(p.id);
    tell(p.id, 'you', { n: p.n, team: p.team, sound: p.sound, title: p.title, k: ans.key, a: a?.l || '', ...(full && { chat: (chats.get(p.team) || []).slice(-10) }) });
  }

  // Les joueurs inscrits survivent à une panne de l'ordinateur : même équipe, même son, même titre
  const HOURS = 6 * 3600e3;
  function saveRoster() { localStorage.bq_roster = JSON.stringify({ at: Date.now(), code: session?.code, list: [...players.values()].map(({ id, n, name, team, sound, title }) => ({ id, n, name, team, sound, title })) }); }
  function restoreRoster() {
    let r = null; try { r = JSON.parse(localStorage.bq_roster || 'null'); } catch (_) {}
    if (!r || r.code !== session.code || Date.now() - r.at > HOURS) return;
    for (const p of r.list) if (ID.test(p.id) && BQ_TEAMS.has(p.team)) { players.set(p.id, { ...p, seen: 0 }); openLine(p.id); }
  }

  function onHello(p) {
    const old = players.get(p.id);
    // Une équipe absente de la partie (ou « auto ») : on rejoint la moins nombreuse
    const placed = !old && !opts.solo ? BQ_SUITE.teamOf(listId, p.name) : '';   // équipes préparées dans l'administration
    let team = active().includes(placed) ? placed : active().includes(p.team) ? p.team : old && active().includes(old.team) ? old.team : smallest(p.id);
    // Un téléphone par équipe : une sauce déjà prise renvoie vers une sauce libre
    if (opts.solo && present().some(x => x.id !== p.id && x.team === team)) team = smallest(p.id);
    const name = String(p.name || 'Sans nom').slice(0, 20), wasHere = !!old && here(old);
    const w = old || { id: p.id, n: 1 + Math.max(0, ...[...players.values()].map(x => x.n)), sound: freeSound(p.sound), title: BQ_EXTRAS.title(new Set([...players.values()].map(x => x.title))) };
    if (old && Number.isInteger(p.sound) && p.sound !== old.asked) w.sound = freeSound(p.sound, p.id);
    if (Number.isInteger(p.sound)) w.asked = p.sound;
    Object.assign(w, { name, seen: Date.now() });
    if (typeof p.re === 'number') { const d = Date.now() - p.re - (p.held > 0 ? p.held : 0); if (d >= 0 && d < 20000) w.rtt = d; }
    if (Number.isInteger(p.bat) && p.bat >= 0 && p.bat <= 100) w.bat = p.bat;
    const moved = w.team !== team;
    w.team = team;
    players.set(p.id, w);
    if ('job' in p) {
      const c = cands.get(p.id) || { photo: '', key: '', out: false };
      Object.assign(c, { id: p.id, name, team, job: String(p.job || '').slice(0, 40), avatar: BQ_TEAMS.AVATARS.includes(p.avatar) ? p.avatar : '' });
      if (!p.photoKey || !opts.photos) c.photo = c.key = '';
      else if (p.photoKey !== c.key) tell(c.id, 'need');
      cands.set(c.id, c);
    }
    if (!old || p.fresh || p.team !== team || !wasHere) greet(w, p.fresh || !old);
    // Arrivée en cours de partie : le jeu continue, un mot discret suffit
    if (!old && !lobby) announce(`${name} rejoint l'équipe ${BQ_TEAMS.name(team)}`, team);
    if (!wasHere || p.fresh) lastState = '';
    if (!old || moved || w.shownName !== name) saveRoster();
    if (!wasHere || moved || w.shownName !== name) { w.shownName = name; autoTeams(); renderPanel(); }
  }
  function announce(text, team) {
    news = { id: Date.now(), text };
    const t = el('div', 'tel-arrivee ' + team, text);
    document.body.append(t); setTimeout(() => t.remove(), 4000);
  }
  const SOUND_COUNT = BQ_SONS.BUZZERS.length;
  // Deux candidats n'ont jamais le même son tant qu'il en reste
  function freeSound(want, id) {
    const used = new Set([...players.values()].filter(p => p.id !== id).map(p => p.sound));
    const start = Number.isInteger(want) && want >= 0 && want < SOUND_COUNT ? want : players.size % SOUND_COUNT;
    for (let i = 0; i < SOUND_COUNT; i++) if (!used.has((start + i) % SOUND_COUNT)) return (start + i) % SOUND_COUNT;
    return start;
  }

  /* ── Équipes ── */
  function smallest(id) {
    const n = t => [...players.values()].filter(p => p.team === t && p.id !== id).length;
    return [...active()].sort((a, b) => n(a) - n(b))[0];
  }
  function move(id, team) {
    const p = players.get(id);
    if (!p || !active().includes(team)) return;
    p.team = team;
    if (cands.has(id)) cands.get(id).team = team;
    const a = ans.by.get(id); if (a) a.team = team;
    greet(p, true); saveRoster();
    renderPanel();
  }
  const goalOf = n => BQ_TEAMS.goalFor(n, !!ans.mode);
  function useTeams(ids) {
    ids = BQ_TEAMS.clean(ids);
    if (lobby) { lobby.teams = ids; if (!lobby.goalSet) lobby.goal = goalOf(ids.length); }
    else {
      // Une équipe qui arrive en cours de partie part au niveau de la dernière
      const low = Math.min(...state.teams.map(t => state[t]));
      ids.forEach(t => { if (!state.teams.includes(t)) state[t] = low; });
      state.teams = ids;
      state.goal = Math.min(25, Math.max(state.goal, ...ids.map(t => state[t] + 1)));
      saveState(); refreshScores();
    }
    for (const p of players.values()) if (!ids.includes(p.team)) move(p.id, smallest(p.id));
    lastState = ''; renderPanel();
  }
  function swapTeam(from, to) {
    if (!active().includes(from) || active().includes(to) || !BQ_TEAMS.has(to)) return;
    const ids = active().map(t => t === from ? to : t), mine = [...players.values()].filter(p => p.team === from);
    const pts = state[from];
    useTeams(ids);
    if (!lobby) { state[to] = pts; scoreLog.forEach(e => { if (e.team === from) e.team = to; }); saveLog(); saveState(); refreshScores(); }
    mine.forEach(p => move(p.id, to));
  }
  // Tant que le meneur n'a rien réglé, une équipe s'ouvre quand les autres se remplissent
  function autoTeams() {
    if (!lobby?.auto) return;
    const n = opts.solo ? Math.min(BQ_TEAMS.MAX, present().length + 1) : BQ_TEAMS.countFor(present().length + 1);
    if (n > lobby.teams.length) useTeams(BQ_TEAMS.grow(lobby.teams, n));
  }
  function setCount(n) {
    if (!lobby || !(n >= BQ_TEAMS.MIN && n <= BQ_TEAMS.MAX)) return;
    lobby.auto = false;
    useTeams(n < lobby.teams.length ? lobby.teams.slice(0, n) : BQ_TEAMS.grow(lobby.teams, n));
  }
  function spread() {
    const l = present().map(p => [Math.random(), p.id]).sort((a, b) => a[0] - b[0]);
    l.forEach(([, id], i) => move(id, active()[i % active().length]));
  }

  /* ── Présentation des candidats ── */
  const PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
  function onPhoto(p) {
    const c = cands.get(p.id);
    if (!c || !opts.photos || typeof p.photo !== 'string' || p.photo.length > 120000 || !PHOTO.test(p.photo)) return;
    c.photo = p.photo; c.key = String(p.key || '').slice(0, 40);
    if (hostHere()) hostLink.send('photo', { id: c.id, photo: c.photo });
  }
  // Envoi espacé : Supabase limite le nombre de messages par seconde
  function sendPhotos() {
    [...cands.values()].filter(c => c.photo).forEach((c, i) => setTimeout(() => hostLink.send('photo', { id: c.id, photo: c.photo }), 200 * (i + 1)));
  }
  const phoneSlide = () => { if (lobby) return null; const s = slides[state.idx]; return s?.type === 'C' && s.candSource === 'telephones' ? s : null; };
  const cast = () => [...cands.values()].filter(c => !c.out);
  function portrait(c, letter = 'cand-letter') {
    if (c.photo) { const i = new Image(); i.src = c.photo; i.alt = ''; return i; }
    return el('div', letter, c.avatar || [...(c.name || '')][0]?.toUpperCase() || '?');
  }
  function show(to) {
    if (!phoneSlide()) return;
    stage = to === 'all' || to === 'wait' || cast().some(c => c.id === to) ? to : 'wait';
    renderStage();
  }
  function nextCandidate() {
    const l = cast(), i = l.findIndex(c => c.id === stage);
    if (!l.length || stage === 'all') return;
    if (stage === 'wait' || i < 0) show(l[0].id);
    else if (i < l.length - 1) show(l[i + 1].id);
    else if (l.length > 1) show('all');
  }
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  function card(c) {
    const box = el('div', 'cand-card'), photo = el('div', 'cand-photo-wrap ' + c.team);
    photo.append(portrait(c));
    // La police du jeu n'a pas de lettres accentuées
    box.append(photo, el('div', 'cand-name' + (/[^ -~]/.test(c.name) ? ' plain' : ''), c.name));
    if (c.job) box.append(el('div', 'cand-job', c.job));
    box.append(el('div', 'cand-team ' + c.team, BQ_TEAMS.caps(c.team)));
    return box;
  }
  function renderStage() {
    if (!phoneSlide()) return;
    if (BQ_LIVE.enabled && !link) start();
    const l = cast(), disp = $('custom-display');
    if (stage !== 'all' && stage !== 'wait' && !l.some(c => c.id === stage)) stage = 'wait';
    if (stage === 'all' && !l.length) stage = 'wait';
    const sig = JSON.stringify([stage, online, session?.code, l.map(c => [c.id, c.name, c.job, c.team, c.key, c.avatar])]);
    if (disp.firstChild && renderStage.sig === sig) return;
    renderStage.sig = sig;
    if (stage === 'wait') {
      const w = el('div', 'cand-wait'), names = el('div', 'cand-names');
      l.forEach(c => names.append(el('span', c.team, c.name)));
      w.append(el('div', 'cand-wait-title', 'Les candidats arrivent'));
      if (session) {
        const url = pageUrl('buzzer.html');
        w.append(qr(url + '#' + session.code), el('div', 'cand-wait-text', `Scannez, ou ouvrez ${url.replace(/^https?:\/\//, '')} avec le code ${session.code}`));
      }
      w.append(names, el('div', 'cand-wait-text', !online ? (BQ_LIVE.local ? 'Le programme Burger Quiz est fermé.' : 'Une connexion internet est nécessaire.') : l.length ? 'ESPACE : présenter les candidats' : (opts.photos ? 'Photo' : 'Avatar') + ', prénom, métier : à vous de jouer !'));
      disp.replaceChildren(w);
    } else {
      const g = el('div', 'candidats-grid' + (stage === 'all' ? (l.length > 3 ? ' many' : '') : ' single'));
      l.filter(c => stage === 'all' || c.id === stage).forEach(c => g.append(card(c)));
      disp.replaceChildren(g);
    }
    disp.style.display = 'block';
  }
  // Portraits d'une équipe, pour les vainqueurs : téléphones d'abord, sinon fiches préparées
  function faces(team) {
    let l = cast().filter(c => c.team === team);
    if (!l.length) l = slides.filter(s => s.type === 'C' && s.candSource !== 'telephones').flatMap(s => [1, 2].filter(n => s[`cand${n}Name`] && s[`cand${n}Team`] === team)
      .map(n => ({ name: s[`cand${n}Name`], file: s[`cand${n}Photo`] })));
    if (!l.length) return null;
    const box = el('div', 'faces');
    l.slice(0, 8).forEach(c => {
      const f = el('div', 'face'), r = el('div', 'rond');
      r.append(portrait(c, 'lettre'));
      if (c.file) resolveURL(c.file).then(u => { if (u) { const i = new Image(); i.src = u; i.alt = ''; r.replaceChildren(i); } });
      f.append(r, el('div', '', c.name));
      const title = players.get(c.id)?.title; if (title) f.append(el('small', '', title));
      box.append(f);
    });
    return box;
  }
  window.BQ_PHONE = { get courage() { return opts.courage; }, challenge: s => challenge(s), closing, revealed, hidden, open: () => { stage = 'wait'; renderStage(); }, next: nextCandidate, faces };

  /* ── Buzzers : l'écran de jeu tranche, le premier message reçu gagne ── */
  const canBuzz = () => round.open && !BQ_ECRAN.busy && !muted && !BQ_ECRAN.veil && !BQ_ECRAN.jingle && !BQ_ECRAN.podiumOn;
  function onBuzz(p) {
    onHello(p);
    const who = players.get(p.id);
    if (!who) return;
    if (lobby) return testBuzz(who);
    const ms = Number.isFinite(p.ms) && p.ms >= 0 && p.ms < 600000 ? Math.round(p.ms) : null;
    const b = { id: who.id, n: who.n, name: who.name, team: who.team, ms, fair: fairTime(who, ms) };
    if (round.winner) {   // buzz arrivé juste après : utile au meneur, sans effet sur le jeu
      if (Date.now() - round.at < 4000 && round.times.length < 8 && !round.times.some(t => t.id === who.id) && !round.blocked.includes(who.team)) round.times.push(b);
      return;
    }
    if (!canBuzz() || round.blocked.includes(who.team) || round.times.some(t => t.id === who.id)) return;
    round.times.push(b);
    // On laisse une fraction de seconde aux connexions lentes, puis le doigt le plus rapide gagne
    if (!round.wait) { const r = round; r.wait = setTimeout(() => decide(r), present().length > 1 ? FAIR_WAIT : 0); }
  }
  // Temps entre l'ouverture vue sur le téléphone et l'appui : l'attente du réseau ne compte pas
  function fairTime(who, ms) {
    const elapsed = Date.now() - (round.openedAt || Date.now());
    if (ms != null && ms <= elapsed + 150 && elapsed - ms < 3000) return Math.max(100, ms);
    return Math.max(100, elapsed - Math.min(1500, who.rtt || 0));
  }
  function decide(r) {
    if (r !== round || round.winner || !round.times.length) return;
    round.times.sort((a, b) => a.fair - b.fair);
    round.winner = round.times[0];
    round.at = Date.now();
    round.open = false;
    BQ_SONS.buzz(players.get(round.winner.id)?.sound || 0, BQ_ECRAN.volume());
    tick();
  }
  const setRound = r => { clearTimeout(round.wait); round = { open: false, winner: null, blocked: [], times: [], wait: null, openedAt: Date.now(), ...r }; };
  const autoOpen = s => !!s && (['S', 'A'].includes(s.type) || (s.type === 'T' && s.gameType === 'buzzer'));

  /* ── Réponses A, B, C, D sur les téléphones ── */
  const nuggets = () => { const s = lobby || BQ_ECRAN.jingle ? null : slides[state.idx]; return s?.type === 'N' && !inBDMMode && !generiqueActive && !goodbyeActive ? s : null; };
  const asking = () => mode() === 'tel' ? nuggets() : null;
  const cards = () => mode() === 'cartons' ? nuggets() : null;
  const canAnswer = () => !!asking() && ans.open && !answerState?.revealed && !BQ_ECRAN.busy && !BQ_ECRAN.veil && !BQ_ECRAN.podiumOn;
  const answering = p => state.teams.includes(p.team) && (!ans.team || p.team === ans.team);
  function onAnswer(id, { k, l }) {
    const p = players.get(id);
    if (!p || !asking() || k !== ans.key || !['A', 'B', 'C', 'D'].includes(l) || !answering(p) || answerState?.revealed) return;
    // Une réponse partie à temps mais ralentie par le réseau compte quand même
    if (!canAnswer() && Date.now() - ans.closedAt > LATE) return tell(id, 'ack', { k, l: ans.by.get(id)?.l || '', late: true });
    const old = ans.by.get(id);
    ans.by.set(id, { l, team: p.team, at: old?.l === l ? old.at : Date.now() });
    tell(id, 'ack', { k, l });
  }
  function closeAnswers() { if (ans.open) { ans.open = false; ans.closedAt = Date.now(); } ans.cd = null; }
  // Réponse d'une équipe : la plus choisie, et à égalité celle donnée en premier
  function teamAnswers() {
    const out = new Map();
    for (const t of state.teams) {
      const l = [...ans.by.values()].filter(a => a.team === t); if (!l.length) continue;
      const n = x => l.filter(a => a.l === x).length, first = x => Math.min(...l.filter(a => a.l === x).map(a => a.at));
      out.set(t, [...new Set(l.map(a => a.l))].sort((a, b) => n(b) - n(a) || first(a) - first(b))[0]);
    }
    return out;
  }
  // Appelé avant d'afficher la bonne réponse : vrai si l'écran doit attendre les derniers téléphones
  let closingT = 0;
  function closing(then) {
    if (!asking() || !ans.open) return false;
    closeAnswers(); tick();
    clearTimeout(closingT);
    const key = ans.key;
    closingT = setTimeout(() => { if (ans.key === key) then(); }, LATE - 300);
    return true;
  }
  // Cartons : le meneur touche les équipes qui ont juste, avant ou après la réponse
  function cardOk(team) {
    if (!cards() || !state.teams.includes(team)) return;
    const on = !ans.ok.has(team);
    on ? ans.ok.add(team) : ans.ok.delete(team);
    if (ans.okPaid) score(team, on ? 1 : -1);
    renderCards(); saveLive();
  }
  function revealed(again) {
    if (cards()) {
      if (ans.key === null) tick();
      if (!again && !ans.okPaid && ans.ok.size) scoreMany([...ans.ok].map(t => [t, 1]));
      ans.okPaid = true;
      return renderCards();
    }
    if (asking() && ans.key === null) tick();
    const s = asking(); if (!s || ans.right) return;
    closeAnswers();
    const teams = teamAnswers(), good = [...teams].filter(([, l]) => l === s.correctAnswer).map(([t]) => t);
    for (const [t, l] of teams) document.getElementById('row-' + l)?.append(el('span', 'choix-equipe sauce-bg ' + t, BQ_TEAMS.get(t).mark));
    ans.right = good;
    if (again || !ans.by.size) return;
    const pay = opts.auto && !ans.paid.has(s.id) && good.length;
    if (pay) { ans.paid.add(s.id); scoreMany(good.map(t => [t, 1])); }
    const box = el('div', 'tel-bilan');
    box.append(el('b', '', !good.length ? 'Aucune équipe n\'a trouvé !' : pay ? '+1 miam' : 'Bien joué'), ...good.map(t => el('span', 'sauce-bg ' + t, BQ_TEAMS.get(t).mark + ' ' + BQ_TEAMS.name(t))));
    document.body.append(box); setTimeout(() => box.remove(), 4500);
    BQ_ECRAN.sound(good.length ? 'bravo' : 'rate');
  }
  function hidden() { document.querySelectorAll('.choix-equipe').forEach(x => x.remove()); ans.right = null; }
  function newQuestion(s, k) {
    document.querySelectorAll('.choix-equipe').forEach(x => x.remove());
    const back = saved?.ans?.key === k ? saved.ans : null; saved = null;
    if (backup.on && online) backup.on = false;
    Object.assign(ans, { ok: new Set(back?.ok || []), okPaid: !!back?.okPaid, key: k, team: '', cd: null, closedAt: 0, right: null, open: !!s && s.type === 'N' && !(back && !back.open), by: new Map(back?.by || []) });
  }

  /* ── Discussion entre coéquipiers ── */
  function onChat(id, { text }) {
    const p = players.get(id);
    if (!p || !opts.chat || p.hush || Date.now() - (p.chatAt || 0) < 900) return;
    text = BQ_EXTRAS.clean(text, colo);
    if (!text) return;
    p.chatAt = Date.now();
    const m = { id: p.chatAt + '-' + p.n, n: p.n, name: p.name, text }, l = chats.get(p.team) || [];
    l.push(m); if (l.length > 30) l.shift(); chats.set(p.team, l);
    for (const q of players.values()) if (q.team === p.team) tell(q.id, 'chat', m);
    if (hostHere()) hostLink.send('chat', { team: p.team, ...m });
  }
  const sendChats = () => { if (chats.size) hostLink.send('chats', { all: Object.fromEntries([...chats].map(([t, l]) => [t, l.slice(-15)])) }); };

  /* ── Historique des points, envoyé quand le meneur l'ouvre ── */
  let histUntil = 0, histSent = '';
  function sendHistory() {
    if (Date.now() > histUntil || !hostHere()) return;
    const l = scoreLog.slice(-80).reverse().map(e => ({ id: e.id, team: e.team, delta: e.delta, at: e.at, q: (e.idx ?? 0) + 1, name: NAMES[slides[e.idx]?.type] || '' })), j = JSON.stringify(l);
    if (j !== histSent && hostLink.send('history', { l })) histSent = j;
  }

  /* ── Sauvegarde continue : une panne ne fait rien perdre ── */
  let saved = null, lastLive = '';
  function saveLive() {
    if (lobby || !partySlide) return;
    const j = JSON.stringify({ list: listId, mode: ans.mode, opts, paid: [...ans.paid], inside: insideState(), ans: { key: ans.key, open: ans.open, by: [...ans.by], ok: [...ans.ok], okPaid: ans.okPaid } });
    if (j !== lastLive) { lastLive = j; localStorage.bq_live = j; localStorage.bq_live_at = Date.now(); }
  }
  function loadLive() {
    let l = null; try { l = JSON.parse(localStorage.bq_live || 'null'); } catch (_) {}
    if (l?.list !== listId) return {};
    ans.mode = MODES.includes(l.mode) ? l.mode : ''; Object.assign(opts, l.opts); ans.paid = new Set(l.paid);
    saved = l;
    return l.inside || {};
  }

  /* ── Essai des buzzers avant de commencer ── */
  function testBuzz(p) {
    p.tested = true;
    BQ_SONS.buzz(p.sound, BQ_ECRAN.volume());
    tell(p.id, 'tested');
    renderPanel();
    const chip = [...$('tel-players').children].find(c => c.dataset.id === p.id);
    if (chip) { chip.classList.add('essai'); setTimeout(() => chip.classList.remove('essai'), 700); }
  }

  /* ── Points ── */
  function give(team, n, row = 0) {
    if (!state.teams.includes(team) || !Number.isInteger(n) || !n || Math.abs(n) > 25) return;
    const before = state[team];
    score(team, n);
    const d = state[team] - before;
    if (!d) return;
    const pop = el('div', 'tel-points ' + team, `${d > 0 ? '+' : '−'}${Math.abs(d)} ${BQ_TEAMS.name(team).toUpperCase()}`);
    pop.style.marginTop = row * 130 + 'px';
    document.body.append(pop);
    setTimeout(() => pop.remove(), 1900);
  }

  function giveAll(teams, n) {
    if (!Number.isInteger(n) || n < 1 || n > 25) return;
    scoreMany(teams.map(t => [t, n]));
    const box = el('div', 'tel-bilan'); box.append(el('b', '', `+${n} pour toutes les autres`)); document.body.append(box); setTimeout(() => box.remove(), 2500);
  }

  /* ── Commandes du meneur : les mêmes touches qu'au clavier ── */
  function key(code) {
    const e = new Event('keyup', { bubbles: true });
    e.keyCode = code;
    document.body.dispatchEvent(e);
  }
  const KEYS = { next: 39, prev: 37, reveal: 32, hide: 48, replay: 80, menuExit: 27, a1: 49, a2: 50, a3: 51, a4: 52 };
  const shown = id => { const d = $(id)?.style.display; return !!d && d !== 'none'; };

  const notes = s => { if (s?.id) BQ_DB.putSlide(s).catch(() => {}); };
  function command({ c, team, n, id, text, to, v }) {
    // Commandes utilisables à tout moment, même avant le lancement
    switch (c) {
      case 'sound':   return void BQ_ECRAN.sound(id);
      case 'volume':  return BQ_ECRAN.setVolume(v);
      case 'mute':    muted = !muted; return;
      case 'pause': case 'noir': return BQ_ECRAN.setVeil(BQ_ECRAN.veil?.kind === c ? null : { kind: c });
      case 'message': text = String(text || '').trim().slice(0, 300); return BQ_ECRAN.setVeil(text ? { kind: 'message', text } : null);
      case 'gage':    text = String(text || '').trim().slice(0, 300); return void (text && BQ_ECRAN.setVeil({ kind: 'gage', text, team: active().includes(team) ? team : '' }));
      case 'cheer':   return void (lobby || BQ_ECRAN.courage(true));
      case 'unveil':  return BQ_ECRAN.setVeil(null);
      case 'teamCount': return setCount(n);
      case 'teamSwap':  return swapTeam(team, to);
      case 'teamAdd':   if (active().length < BQ_TEAMS.MAX) { if (lobby) setCount(active().length + 1); else useTeams(BQ_TEAMS.grow(active(), active().length + 1)); } return;
      case 'teamDel':   if (active().length > BQ_TEAMS.MIN && active().includes(team)) { if (lobby) lobby.auto = false; useTeams(active().filter(t => t !== team)); } return;
      case 'teamMove':  return move(id, team);
      case 'spread':    return spread();
      case 'goal':
        if (!Number.isInteger(n) || n < 5 || n > 25) return;
        if (lobby) { lobby.goal = n; lobby.goalSet = true; }
        else if (state.teams.every(t => state[t] < n)) { state.goal = n; saveState(); refreshScores(); }
        return;
      case 'forget':    return forget();
      case 'answers':   setAnswers(MODES.includes(v) ? v : ''); return;
      case 'opt':       if (Object.hasOwn(opts, id)) setOpt(id, !!v); return;
      case 'hush':      { const p = players.get(id); if (p) p.hush = !p.hush; return; }
      case 'chatDel':   for (const l of chats.values()) { const i = l.findIndex(m => m.id === id); if (i >= 0) l.splice(i, 1); } for (const p of players.values()) tell(p.id, 'chatDel', { id }); hostLink.send('chatDel', { id }); return;
      case 'history':   histUntil = Date.now() + 15000; if (v) histSent = ''; return sendHistory();
    }
    if (lobby) { if (c === 'launch' || (c === 'resume' && lobby.resume)) lobby.go(c === 'resume'); return; }
    if (c === 'podium') return BQ_ECRAN.podium(!BQ_ECRAN.podiumOn);
    if (c === 'undo') return undoScore();
    if (c === 'fix') { removePoint(n); return sendHistory(); }
    if (c === 'note') { const s = slides[state.idx]; if (s && s.id === id) { s.note = String(text || '').slice(0, 600); notes(s); } return; }
    if (KEYS[c]) {
      if (c === 'menuExit' && menuActiveItem === null) return;
      return key(KEYS[c]);
    }
    const w = round.winner;
    switch (c) {
      case 'room':     room = ['calme', 'petite'].includes(v) ? v : ''; if (slides[state.idx]?.type === 'A' && !inBDMMode) $('reponse').textContent = challenge(slides[state.idx]); return;
      case 'cardOk':   return cardOk(team);
      case 'ansOpen':  if (asking() && !answerState?.revealed) { ans.open = true; ans.cd = null; } return;
      case 'ansClose': return closeAnswers();
      case 'ansTeam':  ans.team = state.teams.includes(team) ? team : ''; return;
      case 'timer':    if (asking() && !answerState?.revealed && n >= 3 && n <= 90) { ans.open = true; ans.cd = { id: Date.now(), secs: n, end: Date.now() + n * 1000 }; } return;
      case 'imgMore':  return BQ_NUGGETS.more(4);
      case 'imgAll':   return BQ_NUGGETS.more(Infinity);
      case 'imgPause': return BQ_NUGGETS.pause();
      case 'clip':     return BQ_NUGGETS.clip();
      case 'points': return give(team, n);
      case 'candShow': return show(id);
      case 'candOut':  { const x = cands.get(id); if (x) x.out = !x.out; return; }
      case 'candPhones': case 'candCards': {
        const s = slides[state.idx];
        if (s?.type !== 'C') return;
        s.candSource = c === 'candPhones' ? 'telephones' : '';
        showSlide();
        return;
      }
      case 'open':   return setRound({ open: true });
      case 'close':  return setRound({});
      case 'right':  if (w) { say(w, true); give(w.team, n); setRound({}); } return;
      case 'wrong':  if (w) { say(w, false); const l = state.teams.filter(t => t !== w.team); if (l.length > 3) giveAll(l, n); else l.forEach((t, i) => give(t, n, i)); setRound({}); } return;
      case 'other':  if (w) { say(w, false); const blocked = [...round.blocked, w.team]; setRound({ open: blocked.length < state.teams.length, blocked }); } return;
      case 'bdmYes': case 'bdmNo': if (askBdm) { askBdm(c === 'bdmYes'); askBdm = null; } return;
      case 'bdmStart':   if (!inBDMMode) lancerBurgerDeLaMort(); return;
      case 'bdmWin':     if (inBDMMode) bdmSuccess(); return;
      case 'bdmFail':    if (inBDMMode) bdmFail(); return;
      case 'bdmQuit':    if (inBDMMode) exitBDM(); return;
      case 'bdmList':    if (shown('bdm-fail-overlay') && bdmLists().some(l => l.id === id)) bdmStartOtherList(id); return;
      case 'bdmListNo':  $('bdm-fail-overlay').style.display = 'none'; return;
      case 'winCredits': if (shown('bdm-win-overlay')) bdmWinGenerique(); return;
      case 'winOther':   if (shown('bdm-win-overlay')) bdmWinRetourBDM(); return;
      case 'winClose':   if (shown('bdm-win-overlay')) exitBDMWin(); return;
    }
  }

  const say = (w, ok) => { verdict = { id: Date.now(), n: w.n, team: w.team, ok }; };
  function setAnswers(mode) {
    ans.mode = mode;
    if (!mode || mode === 'cartons') backup.on = false;
    if (lobby && !lobby.goalSet) lobby.goal = goalOf(lobby.teams.length);
    if (asking() && !answerState?.revealed) ans.open = true;
    lastState = ''; renderPanel();
  }
  function setOpt(id, v) {
    opts[id] = v;
    if (id === 'photos') { if (!v) { cands.forEach(c => { c.photo = c.key = ''; }); hostLink.send('noPhotos'); } link.send('who'); }
    lastState = lastView = ''; renderPanel();
  }

  // À 25 miams, la question s'affiche sur le téléphone du meneur ; sans lui, à l'écran comme avant.
  window.BQ_ASK_BDM = () => hostHere() ? new Promise(r => { askBdm = r; tick(); }) : confirm('Lancer le Burger de la Mort ?');

  // Efface ce que les candidats ont donné : ici, sur le téléphone du meneur et sur les leurs
  function forget() {
    link?.send('forget'); hostLink?.send('forget');
    cands.clear(); players.clear(); chats.clear(); ans.by.clear(); stage = 'wait'; lastState = lastView = '';
    setTimeout(() => { lines.forEach(l => l.leave()); lines.clear(); lastState = ''; }, 1500);
    delete localStorage.bq_roster;
    renderPanel(); renderStage();
  }

  /* ── Ce que voit le meneur ── */
  const bdmLists = () => {
    try { return JSON.parse(localStorage.bq_bdm_lists || '[]').filter(l => (l.questions || []).some(q => (q.text || '').trim())); }
    catch (_) { return []; }
  };
  const NAMES = { V: 'Vidéo', N: 'Nuggets', S: 'Sel ou Poivre', I: 'Image', M: 'Menu', L: 'Menus', A: 'Addition',
                  B: 'Burger de la mort', C: 'Candidats', G: 'Cadeau', T: 'Toss', P: 'Fausse pub' };
  function headline(s) {
    if (!s) return '';
    const t = { L: [s.item1, s.item2, s.item3].filter(Boolean).join(' / '),
                C: s.candSource === 'telephones' ? 'par téléphone' : [s.cand1Name, s.cand2Name].filter(Boolean).join(' et '),
                A: [s.title, s.answer].filter(Boolean).join(' : '), M: [s.question, s.answer].filter(Boolean).join(' : '),
                G: s.title, T: s.gameName, V: s.mediaName, P: s.brand }[s.type] ?? s.question ?? '';
    return `${NAMES[s.type] || ''}${t ? ' : ' + t : ''}`;
  }

  function undoable() {
    if (lobby || !scoreLog.length) return null;
    const e = scoreLog.at(-1);
    return { team: e.team, delta: e.delta, n: e.b ? scoreLog.filter(x => x.b === e.b).length : 1 };
  }
  const cardsView = () => cards() ? { ok: [...ans.ok], paid: ans.okPaid, backup: backup.on } : null;
  function answersView() {
    if (!asking()) return null;
    const teams = teamAnswers(), who = present().filter(answering);
    return { open: ans.open, team: ans.team, left: ans.cd ? Math.max(0, Math.ceil((ans.cd.end - Date.now()) / 1000)) : null, n: who.filter(p => ans.by.has(p.id)).length, total: who.length,
             teams: state.teams.filter(t => !ans.team || t === ans.team).map(t => [t, teams.get(t) || '']) };
  }
  // Sur le téléphone : l'emoji avec le nom, ou rien que la lettre quand le nom donnerait la réponse
  const phoneAnswer = (q, l) => q.hideNames && !answerState?.revealed ? 'Image ' + l : [q['pic' + l] && !/\.\w{2,4}$/.test(q['pic' + l]) ? q['pic' + l] : '', q['answer' + l] || ''].filter(Boolean).join(' ');

  // Défis physiques : version normale, calme ou petite salle, au choix du meneur
  let room = ['calme', 'petite'].includes(party.room) ? party.room : '';
  const challenge = s => { const other = room === 'calme' ? s.calm : room === 'petite' ? s.small : ''; return s.answer + (other ? `\n${room === 'calme' ? 'Version calme' : 'Version petite salle'} : ${other}` : ''); };
  function view() {
    const s = slides[state.idx] || slides[0];
    const v = { type: s?.type || '', name: NAMES[s?.type] || 'Aucune question', idx: Math.min(state.idx, slides.length - 1) + 1, total: slides.length,
                rule: RULES[s?.type] || '', next: headline(slides[state.idx + 1]), teams: active().map(t => ({ id: t, score: lobby ? 0 : state[t] })), goal: lobby ? lobby.goal : state.goal,
                undo: undoable(),
                answers: ans.mode, opts, public: party.public || '', publicName: PUBLIC_NAMES[party.public] || '', news, media: BQ_NUGGETS.state, ans: answersView(), cards: cardsView(), note: s?.note || '', slideId: s?.id || '', muted, volume: BQ_ECRAN.volume(), veil: BQ_ECRAN.veil?.kind || '', podium: BQ_ECRAN.podiumOn, hosts: hostCount(),
                question: '', answer: '', points: s?.type === 'A' ? 3 : 1, can: ['prev', 'next'],
                buzz: { open: round.open, winner: round.winner, blocked: round.blocked, times: round.winner ? round.times : [] }, players: [...players.values()].map(p => ({ id: p.id, name: p.name, team: p.team, sound: p.sound, tested: !!p.tested, title: p.title, hush: !!p.hush, bat: p.bat ?? null, net: !here(p) ? 0 : p.rtt == null || p.rtt < 400 ? 3 : p.rtt < 1200 ? 2 : 1 })) };
    if (lobby) return { ...v, mode: 'lobby', name: 'Avant la partie', rule: 'Les candidats scannent le QR code affiché à l\'écran.', next: headline(slides[0]), total: 0, can: [], auto: lobby.auto, note: '',
                        question: present().length ? `${present().length} candidat${present().length > 1 ? 's' : ''} connecté${present().length > 1 ? 's' : ''}` : 'En attente des candidats', resume: lobby.resume };
    if (BQ_ECRAN.jingle) return { ...v, mode: 'jingle', name: 'Vidéo de l\'épreuve', rule: 'Suivant pour la passer.', question: BQ_ECRAN.jingle, can: ['next'] };
    if (BQ_ECRAN.podiumOn) return { ...v, mode: 'podium', name: 'Vainqueurs', rule: 'Les vainqueurs sont à l\'écran.', can: [] };
    if (askBdm) return { ...v, mode: 'ask' };
    if (goodbyeActive) return { ...v, mode: 'end', name: 'Fin', rule: '', question: 'Merci à tous, bonne nuit !', can: ['next'] };
    if (generiqueActive) return { ...v, mode: 'end', name: 'Générique de fin', rule: '', can: ['next'] };
    if (shown('bdm-fail-overlay')) return { ...v, mode: 'lists', lists: bdmLists().slice(0, 40).map(l => ({ id: l.id, name: l.name || 'Sans nom' })) };
    if (shown('bdm-win-overlay')) return { ...v, mode: 'win' };
    if (inBDMMode) {
      const base = { ...v, name: 'Burger de la mort', rule: RULES.B, next: bdmQuestions[bdmQIdx + 1]?.text || 'Récapitulatif' };
      if (bdmRecapActive) return { ...base, mode: 'recap', next: '', can: ['prev'], list: bdmQuestions.map(q => ({ q: q.text, a: q.answer || '' })) };
      const q = bdmQuestions[bdmQIdx];
      return { ...base, mode: 'bdm', idx: bdmQIdx + 1, total: bdmQuestions.length, question: q?.text || '', answer: q?.answer || '' };
    }
    if (!s) return v;
    if (menuHubActive && menuActiveItem === null) {
      return { ...v, mode: 'hub', menus: [1, 2, 3].filter(n => s['item' + n]).map(n => ({ n, name: s['item' + n], done: menuDoneSet.has(n - 1) })) };
    }
    if (menuActiveItem !== null) {
      const qs = s[`item${menuActiveItem + 1}Questions`] || [], q = qs[menuQIdx];
      return { ...v, mode: 'menu', name: s['item' + (menuActiveItem + 1)], idx: menuQIdx + 1, total: qs.length, rule: '',
               question: q?.q || '', answer: q?.a || '', next: qs[menuQIdx + 1]?.q || 'Retour aux menus', can: ['prev', 'next', 'reveal', 'hide', 'menuExit'], revealed: menuQAnswerRevealed };
    }
    switch (s.type) {
      case 'N':
        return { ...v, name: s.variant ? { image: 'Image mystère', intrus: 'Trouvez l\'intrus', blind: 'Blind test' }[s.variant] || v.name : v.name, question: s.question, answer: s.hostNote || '', plus: s.plus || '', change: !!s.change, choices: ['A', 'B', 'C', 'D'].map(l => ({ l, t: s['answer' + l] || '', ok: l === s.correctAnswer })),
                 selected: answerState?.selected || '', revealed: !!answerState?.revealed, can: ['prev', 'next', 'reveal', 'hide'] };
      case 'S': return { ...v, question: s.question, answer: s.answer, revealed: !!answerState?.revealed, can: ['prev', 'next', 'reveal', 'hide'] };
      case 'M': return { ...v, question: [s.question, s.answer].filter(Boolean).join('\n'), answer: s.hostNote };
      case 'I': return { ...v, question: s.question || s.title, answer: s.hostNote };
      case 'A': return { ...v, question: [s.title, challenge(s)].filter(Boolean).join('\n'), answer: s.hostNote, ...(s.calm || s.small ? { room, material: s.material || '' } : {}) };
      case 'C': if (phoneSlide()) {
        const now = cands.get(stage);
        return { ...v, mode: 'cands', stage, cands: [...cands.values()].map(({ id, name, team, job, out, avatar }) => ({ id, name, team, job, out, avatar })),
                 question: now ? [now.name, now.job, BQ_TEAMS.name(now.team)].filter(Boolean).join(', ') : stage === 'all' ? 'Tous les candidats sont à l\'écran.' : 'Salle d\'attente : le QR code est à l\'écran.',
                 can: ['prev', 'next', ...(cast().length && stage !== 'all' ? ['reveal'] : [])] };
      }
      return { ...v, question: [1, 2].filter(n => s[`cand${n}Name`]).map(n =>
        [s[`cand${n}Name`], s[`cand${n}Age`] && s[`cand${n}Age`] + ' ans', s[`cand${n}Job`], BQ_TEAMS.name(s[`cand${n}Team`])].filter(Boolean).join(', ')).join('\n'),
        can: ['prev', 'next', ...(s.cand2Name && candPhase < 2 ? ['reveal'] : [])] };
      case 'T': return { ...v, question: [s.gameName, s.instructions].filter(Boolean).join('\n'), can: ['prev', 'next', ...(s.mediaName ? ['reveal'] : [])] };
      case 'G': return { ...v, question: [s.title, s.description].filter(Boolean).join('\n') };
      case 'P': return { ...v, question: [s.brand, s.slogan].filter(Boolean).join('\n') };
      case 'V': return { ...v, question: s.mediaName, can: ['prev', 'next', 'replay'] };
      case 'B': return { ...v, question: 'Lancez les dix questions quand le candidat est prêt.', can: ['prev', 'next', 'bdmStart'] };
    }
    return { ...v, question: s.question };
  }

  /* ── Diffusion : on compare à la dernière version envoyée, clavier et téléphone restent donc d'accord ── */
  function tick() {
    const s = lobby || BQ_ECRAN.jingle ? null : slides[state.idx], k = s ? s.id || state.idx : null;
    if (k !== roundKey) { roundKey = k; verdict = null; newQuestion(s, k); setRound({ open: autoOpen(s) }); }
    if (ans.cd && Date.now() >= ans.cd.end) { closeAnswers(); BQ_ECRAN.sound('temps'); }
    // Le chronomètre des buzzers part quand ils s'ouvrent vraiment, après l'annonce de l'épreuve
    const can = canBuzz(); if (can && !tick.could) round.openedAt = Date.now(); tick.could = can;
    const n = present().length;
    if (n !== tick.n) { tick.n = n; renderPanel(); }
    if (link && online && Date.now() - (tick.ping || 0) > 10000) { tick.ping = Date.now(); link.send('ping', { t: tick.ping }); lines.forEach((l, id) => { if (!players.has(id)) l.send('hey'); }); }
    renderWinner();
    watchNet();
    renderAnswers();
    renderCards();
    renderMini();
    renderStage();
    saveLive();
    sendHistory();
    if (!link) return;
    const q = asking(), w = round.winner;
    const st = JSON.stringify({ lobby: !!lobby, open: canBuzz(), muted, winner: w && { n: w.n, name: w.name, team: w.team, ms: w.ms }, blocked: round.blocked, verdict, chat: opts.chat && !opts.solo, photos: opts.photos, solo: opts.solo, taken: opts.solo ? present().map(p => p.team) : [], colo,
      q: q && { k: ans.key, a: ['A', 'B', 'C', 'D'].map(l => phoneAnswer(q, l)), on: canAnswer(), team: ans.team, cd: ans.cd && { id: ans.cd.id, secs: ans.cd.secs }, rv: answerState?.revealed ? q.correctAnswer : '', won: ans.right || [] },
      ep: lobby ? '' : NAMES[slides[state.idx]?.type] || '', teams: active().map(t => [t, lobby ? 0 : state[t]]), goal: lobby ? lobby.goal : state.goal });
    // Jamais plus de quatre envois par seconde : chaque envoi part vers tous les téléphones
    if (st !== lastState && Date.now() - (tick.sent || 0) > 240 && link.send('state', JSON.parse(st))) { lastState = st; tick.sent = Date.now(); }
    if (hostHere()) {
      const vw = JSON.stringify(view());
      if (vw !== lastView && hostLink.send('view', JSON.parse(vw))) lastView = vw;
    }
    const h = hostCount();
    if (h !== tick.here) { tick.here = h; renderPanel(); }
  }

  /* ── Affichage à l'écran ── */
  function renderWinner() {
    const box = $('tel-winner'), w = round.winner;
    box.className = w ? 'on sauce-bg ' + w.team : '';
    if (w) { box.querySelector('b').textContent = w.name; box.querySelector('span').textContent = BQ_TEAMS.name(w.team).toUpperCase() + (w.ms == null ? '' : ' · ' + (w.ms / 1000).toFixed(2).replace('.', ',') + ' s'); }
  }

  function renderAnswers() {
    const box = $('tel-rep'), a = ans.open || ans.cd ? answersView() : null;
    if (!a || !canAnswer()) { box.className = ''; return; }
    const sig = [a.n, a.total, a.left].join();
    box.className = 'on' + (a.left != null && a.left <= 5 ? ' vite' : '');
    if (box.dataset.sig === sig) return;
    box.dataset.sig = sig;
    box.replaceChildren(...(a.left != null ? [el('b', '', String(a.left))] : []), el('span', '', a.total ? `📱 ${a.n} sur ${a.total} ${a.n > 1 ? 'ont' : 'a'} répondu` : '📱 Répondez sur votre téléphone'));
  }
  // Coupure d'internet : on prévient, et le jeu continue avec les cartons
  function watchNet() {
    const box = $('tel-secours');
    if (lobby || !link || !players.size) { box.className = ''; return; }
    const ok = online && navigator.onLine;
    if (ok) backup.since = 0; else backup.since ||= Date.now();
    const cut = !ok && Date.now() - backup.since > 5000;
    if (cut && ans.mode === 'tel' && !backup.on) { closeAnswers(); backup.on = true; lastView = ''; }
    if (box.classList.contains('on') === cut) return;
    box.className = cut ? 'on' : '';
    box.textContent = cut ? 'Internet est coupé : levez la main ou un carton. Les points sont gardés.' : '';
  }
  // Après la réponse, les équipes s'affichent en bas : un clic donne le miam, un autre le reprend
  function renderCards() {
    const box = $('tel-cartons'), s = cards(), on = !!s && !BQ_ECRAN.busy && !BQ_ECRAN.veil && !BQ_ECRAN.podiumOn, done = !!answerState?.revealed;
    const sig = on ? JSON.stringify([ans.key, done, [...ans.ok], state.teams, hostHere()]) : '';
    if (box.dataset.sig === sig) return;
    box.dataset.sig = sig; box.className = on ? 'on' : '';
    if (!on) return;
    box.replaceChildren(el('b', '', done ? 'Qui a juste ?' : 'Levez votre carton A, B, C ou D !'), ...(done ? state.teams.map(t => {
      const b = el('button', 'sauce-bg ' + t + (ans.ok.has(t) ? ' ok' : ''), (ans.ok.has(t) ? '✓ ' : '') + BQ_TEAMS.get(t).mark + ' ' + BQ_TEAMS.name(t));
      b.setAttribute('aria-pressed', ans.ok.has(t)); b.onclick = () => { b.blur(); cardOk(t); }; return b;
    }) : []));
  }
  // Petit QR code permanent, pour les retardataires
  function renderMini() {
    const s = slides[state.idx], on = opts.qr && ans.mode !== 'cartons' && !!link && online && !lobby && present().length > 0 && !['V', 'P'].includes(s?.type) && !phoneSlide() && !inBDMMode && !BQ_ECRAN.jingle && !generiqueActive && !goodbyeActive;
    const box = $('tel-mini');
    box.classList.toggle('on', on);
    if (!on || box.dataset.code === session.code) return;
    box.dataset.code = session.code;
    box.replaceChildren(qr(pageUrl('buzzer.html') + '#' + session.code), el('b', '', session.code));
  }

  function qr(text) {
    const q = qrcode(0, 'M');
    q.addData(text); q.make();
    const img = new Image();
    img.src = q.createDataURL(8, 16);
    return img;
  }
  const pageUrl = BQ_LIVE.pageUrl;
  let hostQr = false;
  function playerChip(p) {
    const s = el('span', 'sauce-bg ' + p.team + (p.tested && lobby ? ' ok' : '')); s.dataset.id = p.id;
    if (lobby) {
      const c = cands.get(p.id), i = el('i'); i.append(portrait(c || p, 'lettre'));
      s.style.setProperty('--d', (p.n * 0.37 % 2) + 's'); s.style.setProperty('--t', (2.2 + p.n * 0.53 % 1.4) + 's');
      s.append(i, el('b', '', p.name));
    } else s.append(p.name);
    return s;
  }
  function renderPanel() {
    const n = present().length, h = hostCount();
    $('tel-btn').textContent = h || n ? `📱 ${n} buzzer${n > 1 ? 's' : ''}${h ? ' + meneur' : ''}` : '📱 Téléphones (T)';
    $('tel-answers').textContent = ans.mode === 'cartons' ? '🅰️ Sans téléphone : cartons A, B, C, D' : ans.mode === 'tel' ? (opts.solo ? '📱 Un téléphone par équipe' : '📱 Un téléphone par joueur') : '🗣️ Nuggets : réponses à l\'oral';
    if (!$('tel-panel').classList.contains('on') || !session) return;
    const url = pageUrl;
    $('tel-title').textContent = lobby && ans.mode === 'cartons' ? 'Préparez vos cartons !' : 'Prenez vos téléphones !';
    $('tel-status').textContent = BQ_LIVE.local && !BQ_LIVE.bases.length ? 'Cet ordinateur n\'est relié à aucun réseau. Branchez-le au Wi-Fi des téléphones, puis rechargez la page.' : online || ans.mode === 'cartons' ? '' : BQ_LIVE.local ? 'Le programme Burger Quiz est fermé. Rouvrez-le pour relier les téléphones.' : 'Connexion en cours. Une connexion internet est nécessaire.';
    $('tel-adresse').hidden = !(BQ_LIVE.local && lobby && BQ_LIVE.bases.length > 1);
    const play = url('buzzer.html') + '#' + session.code;
    $('tel-qr-play').replaceChildren(qr(play));
    $('tel-code').textContent = session.code;
    $('tel-url').textContent = url('buzzer.html').replace(/^https?:\/\//, '');
    if (h && !tick.hadHost) hostQr = false;
    tick.hadHost = h > 0;
    $('tel-host-ok').style.display = h ? '' : 'none';
    $('tel-host-ok').textContent = h > 1 ? `✓ ${h} régies connectées` : '✓ Régie connectée';
    $('tel-host-show').textContent = hostQr ? 'Cacher le QR code' : h ? 'Ajouter un second meneur' : 'Afficher mon QR code';
    $('tel-qr-host').replaceChildren(...(hostQr ? [qr(url('regie.html') + '#' + session.secret)] : []));
    $('tel-players').replaceChildren(...present().map(p => { return playerChip(p); }));
    $('tel-panel').classList.toggle('sans-tel', !!lobby && ans.mode === 'cartons');
    if (lobby) {
      $('tel-public').textContent = PUBLIC_NAMES[party.public] || '';
      $('tel-panel').dataset.foule = n > 24 ? 'grande' : n > 10 ? 'moyenne' : '';
      const names = lobby.teams.map(t => el('b', 'sauce-bg ' + t, BQ_TEAMS.get(t).mark + ' ' + BQ_TEAMS.name(t)));
      $('tel-nb').replaceChildren(...names, ` ${lobby.goal} miams pour gagner`);
      $('tel-moins').disabled = lobby.teams.length <= BQ_TEAMS.MIN; $('tel-plus').disabled = lobby.teams.length >= BQ_TEAMS.MAX;
    }
  }
  function toggle(on = !$('tel-panel').classList.contains('on')) {
    if (lobby) return;
    if (on && !BQ_LIVE.enabled) { alert('Les téléphones ont besoin de la base en ligne (config.js).'); return; }
    hostQr = false;
    $('tel-panel').classList.toggle('on', on);
    if (on && !link) start();
    renderPanel();
  }

  $('tel-btn').onclick = e => { e.currentTarget.blur(); toggle(); };
  $('tel-close').onclick = () => toggle(false);
  $('tel-adresse').onclick = e => { e.currentTarget.blur(); BQ_LIVE.nextBase(); renderPanel(); };
  $('tel-answers').onclick = e => { e.currentTarget.blur(); 
    // Oral, un téléphone chacun, un par équipe, cartons
    if (ans.mode === 'tel' && !opts.solo) { opts.solo = true; setAnswers('tel'); }
    else { opts.solo = false; setAnswers({ '': 'tel', tel: 'cartons', cartons: '' }[ans.mode]); }
  };
  $('tel-scores').onclick = e => { e.currentTarget.blur(); window.open('scores.html#' + session.code, 'bq-scores'); };
  $('tel-host-show').onclick = () => { hostQr = !hostQr; renderPanel(); };
  $('tel-moins').onclick = e => { e.currentTarget.blur(); setCount(active().length - 1); };
  $('tel-plus').onclick = e => { e.currentTarget.blur(); setCount(active().length + 1); };
  $('tel-renew').onclick = () => {
    if (!confirm('Créer de nouveaux codes ? Tous les téléphones devront scanner à nouveau.')) return;
    start(true); renderPanel();
  };
  document.body.addEventListener('keyup', e => { if (e.keyCode === 84 && !['INPUT', 'TEXTAREA'].includes(e.target.tagName)) toggle(); });

  /* ── Accueil : QR codes à l'écran jusqu'au lancement officiel ── */
  // Partie interrompue il y a moins de six heures : la reprendre passe avant tout
  const recent = () => !!lobby?.resume && Date.now() - (+localStorage.bq_live_at || 0) < HOURS;
  window.BQ_LOBBY = listId => new Promise(done => {
    // Un simple rechargement en pleine partie ne repasse pas par l'accueil
    if (!BQ_LIVE.enabled || sessionStorage.bq_started === 'liste:' + listId) return done(BQ_LIVE.enabled ? loadLive() : false);
    const same = localStorage.bq_state_list === listId;
    const played = same && state.idx < slides.length && (state.idx || state.teams.some(t => state[t]));
    // Deuxième veillée : les mêmes équipes reviennent, avec leur total d'avant affiché
    const before = BQ_SUITE.before(listId), again = before && BQ_TEAMS.clean(Object.keys(before.scores));
    const planned = again?.length || party.teams || 0;
    const teams = again || BQ_TEAMS.grow(['mayo', 'ketchup'], Math.min(BQ_TEAMS.MAX, planned || 2));
    const squads = BQ_SUITE.squads(listId);
    $('tel-equipes').replaceChildren(...teams.filter(t => squads?.[t]).map(t => { const q = squads[t], s = el('span', 'sauce-bg ' + t); s.append(el('b', '', BQ_TEAMS.name(t) + (q.name ? ' : ' + q.name : '')), q.kids.length ? el('i', '', q.kids.join(', ')) : ''); return s; }));
    $('tel-suite').textContent = before ? 'Avant ce soir : ' + [...teams].sort((a, b) => (before.scores[b] || 0) - (before.scores[a] || 0)).map(t => `${BQ_TEAMS.name(t)} ${before.scores[t] || 0}`).join(', ') + '. Ces miams s\'ajoutent au classement final.' : '';
    lobby = {
      teams, auto: !planned, goal: goalOf(teams.length), goalSet: false,
      resume: played ? `Reprendre à la question ${state.idx + 1} (${[...state.teams].sort((a, b) => state[b] - state[a]).slice(0, 4).map(t => BQ_TEAMS.name(t) + ' ' + state[t]).join(', ')}${state.teams.length > 4 ? '…' : ''})` : '',
      go: async resume => {
        if (!lobby) return;
        const l = lobby; lobby = null;
        const inside = resume ? { ...loadLive() } : null;
        if (!resume) {
          // Les équipes ouvertes d'avance et restées vides ne jouent pas
          const full = l.auto ? l.teams.filter((t, i) => i < 2 || present().some(p => p.team === t)) : l.teams;
          state.teams = BQ_TEAMS.clean(full);
          state.goal = l.goalSet ? l.goal : goalOf(state.teams.length);
          state.teams.forEach(t => { state[t] = 0; });
          state.idx = 0; scoreLog.length = 0; saveLog(); ans.paid.clear();
          delete localStorage.bq_live;
        }
        for (const p of players.values()) if (!state.teams.includes(p.team)) move(p.id, smallest(p.id));
        saveState(); refreshScores();
        sessionStorage.bq_started = 'liste:' + listId;
        localStorage.bq_state_list = listId;
        window.removeEventListener('keyup', keys, true);
        $('tel-panel').classList.remove('on', 'lobby');
        BQ_ECRAN.fullSoon();
        if (!resume) await BQ_ECRAN.opening();
        done(resume ? inside : false);
        if (!resume) BQ_ECRAN.first();
      },
    };
    // Aucune touche du jeu ne doit agir derrière l'accueil ; Entrée lance la partie
    const keys = e => { e.stopPropagation(); if (e.key === 'Enter' && e.target === document.body) lobby.go(recent()); };
    window.addEventListener('keyup', keys, true);
    $('tel-go').onclick = () => lobby?.go(false);
    $('tel-resume').onclick = () => lobby?.go(true);
    $('tel-resume').textContent = lobby.resume;
    $('tel-resume').style.display = lobby.resume ? '' : 'none';
    $('tel-launch').classList.toggle('reprise', recent());
    $('tel-panel').classList.add('on', 'lobby');
    if (!link) start();
    renderPanel();
    BQ_ECRAN.preload((n, all, missing) => {
      $('tel-media').textContent = n < all ? `Préparation des images et vidéos : ${n} sur ${all}` : missing.length ? 'Introuvables : ' + missing.join(', ') : all ? '✓ Images et vidéos prêtes' : '';
    });
  });

  // Après un rechargement de la page, les téléphones déjà associés se reconnectent seuls.
  if (BQ_LIVE.enabled && localStorage.bq_session) start();
  setInterval(tick, 200);
  addEventListener('pagehide', saveLive);
  navigator.serviceWorker?.register('sw.js').catch(() => {});
})();
