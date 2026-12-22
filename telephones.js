/* Écran de jeu : reçoit les buzzers des candidats et les commandes du meneur, et leur renvoie l'état de la partie. */
(() => {
  const $ = id => document.getElementById(id);
  const PLAYER_TIMEOUT = 35000, HOST_TIMEOUT = 25000;
  const RULES = {
    V: 'Vidéo en cours. Suivant pour continuer.',
    N: 'Chacun son tour, pas de rapidité. 1 miam par bonne réponse.',
    get S() { return 'Rapidité : lisez bien les deux choix. ' + (active().length > 2 ? 'Après une erreur, les autres équipes tentent leur chance.' : 'Une erreur donne le miam à l\'autre équipe.'); },
    I: 'Laissez tout le monde regarder, puis donnez la parole.',
    M: 'L\'équipe répond ensemble. 1 miam par bonne réponse.',
    get L() { return active().length > 3 ? 'Chaque équipe choisit un menu, à tour de rôle. Les équipes sans menu jouent le slide suivant.' : 'Une équipe choisit un menu, puis les autres choisissent parmi ceux qui restent.'; },
    A: 'Faites n\'importe quoi, ils buzzent, et vous donnez les miams.',
    B: 'Lisez les dix questions à la suite. Aucune réponse avant la fin.',
    C: 'Présentez les candidats.', G: 'Montrez le cadeau.', T: 'Le gagnant prend la main.',
    P: 'Lisez la publicité avec le plus grand sérieux.',
  };

  let session = null, players = new Map(), hosts = new Map(), link = null, hostLink = null, online = false;
  let round = { open: false, winner: null, blocked: [], times: [] }, roundKey = null, muted = false;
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
    if (link) { link.leave(); hostLink.leave(); }
    try { session = renew ? null : JSON.parse(localStorage.bq_session || 'null'); } catch (_) { session = null; }
    if (!session?.code || !session?.secret) {
      session = { code: BQ_LIVE.newCode(), secret: BQ_LIVE.newSecret() };
      localStorage.bq_session = JSON.stringify(session);
    }
    if (renew) { cands.clear(); stage = 'wait'; }
    players = new Map(); hosts = new Map(); lastView = lastState = '';
    link = BQ_LIVE.join(BQ_LIVE.players(session.code), {
      hello: onHello, buzz: onBuzz, photo: onPhoto,
      ask: () => { lastState = ''; },
      bye: p => { players.delete(p.id); cands.delete(p.id); renderPanel(); },
    }, ok => { online = ok; lastState = ''; if (ok) link.send('who'); renderPanel(); });
    hostLink = BQ_LIVE.join(BQ_LIVE.host(session.secret), {
      hello: p => { const n = hostCount(); seen(p); if (hostCount() !== n) { lastView = ''; renderPanel(); sendPhotos(); } },
      refresh: p => { seen(p); lastView = ''; sendPhotos(); },
      cmd: c => { seen(c); command(c); tick(); },
    }, ok => { lastView = ''; if (ok) hostLink.send('who'); });
  }

  function onHello(p) {
    if (!p.id || typeof p.id !== 'string' || p.id.length > 40) return;
    const old = players.get(p.id);
    if (!old && players.size >= 60) return;
    // Une équipe absente de la partie (ou « auto ») : on rejoint la moins nombreuse
    const team = active().includes(p.team) ? p.team : old && active().includes(old.team) ? old.team : smallest(p.id);
    const name = String(p.name || 'Sans nom').slice(0, 20), wasHere = !!old && here(old);
    const w = old || { id: p.id, sound: freeSound(p.sound) };
    if (old && Number.isInteger(p.sound) && p.sound !== old.asked) w.sound = freeSound(p.sound, p.id);
    if (Number.isInteger(p.sound)) w.asked = p.sound;
    Object.assign(w, { name, seen: Date.now() });
    if (typeof p.re === 'number') { const d = Date.now() - p.re; if (d >= 0 && d < 20000) w.rtt = d; }
    if (Number.isInteger(p.bat) && p.bat >= 0 && p.bat <= 100) w.bat = p.bat;
    const moved = w.team !== team;
    w.team = team;
    players.set(p.id, w);
    if ('job' in p) {
      const c = cands.get(p.id) || { photo: '', key: '', out: false };
      Object.assign(c, { id: p.id, name, team, job: String(p.job || '').slice(0, 40), avatar: BQ_TEAMS.AVATARS.includes(p.avatar) ? p.avatar : '' });
      if (!p.photoKey) c.photo = c.key = '';
      else if (p.photoKey !== c.key) link.send('need', { id: c.id });
      cands.set(c.id, c);
    }
    if (p.team !== team) link.send('assign', { id: p.id, team });
    if (!wasHere || p.fresh) lastState = '';
    if (!wasHere || moved || w.shownName !== name) { w.shownName = name; autoTeams(); renderPanel(); }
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
    link.send('assign', { id, team });
    renderPanel();
  }
  function useTeams(ids) {
    ids = BQ_TEAMS.clean(ids);
    if (lobby) { lobby.teams = ids; if (!lobby.goalSet) lobby.goal = BQ_TEAMS.goalFor(ids.length); }
    else {
      // Une équipe qui arrive en cours de partie part au niveau de la dernière
      const low = Math.min(...state.teams.map(t => state[t]));
      ids.forEach(t => { if (!state.teams.includes(t)) state[t] = low; });
      state.teams = ids;
      state.goal = Math.min(25, Math.max(state.goal, ...ids.map(t => state[t] + 1)));
      scoreLog.length = 0;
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
    if (!lobby) { state[to] = pts; saveState(); refreshScores(); }
    mine.forEach(p => move(p.id, to));
  }
  // Tant que le meneur n'a rien réglé, une équipe s'ouvre quand les autres se remplissent
  function autoTeams() {
    if (!lobby?.auto) return;
    const n = BQ_TEAMS.countFor(present().length + 1);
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
    if (!c || typeof p.photo !== 'string' || p.photo.length > 120000 || !PHOTO.test(p.photo)) return;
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
      w.append(names, el('div', 'cand-wait-text', !online ? 'Une connexion internet est nécessaire.' : l.length ? 'ESPACE : présenter les candidats' : 'Photo, prénom, métier : à vous de jouer !'));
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
      f.append(r, el('div', '', c.name)); box.append(f);
    });
    return box;
  }
  window.BQ_PHONE = { open: () => { stage = 'wait'; renderStage(); }, next: nextCandidate, faces };

  /* ── Buzzers : l'écran de jeu tranche, le premier message reçu gagne ── */
  const canBuzz = () => round.open && !BQ_ECRAN.busy && !muted && !BQ_ECRAN.veil && !BQ_ECRAN.jingle && !BQ_ECRAN.podiumOn;
  function onBuzz(p) {
    onHello(p);
    const who = players.get(p.id);
    if (!who) return;
    if (lobby) return testBuzz(who);
    const ms = Number.isFinite(p.ms) && p.ms >= 0 && p.ms < 600000 ? Math.round(p.ms) : null;
    if (round.winner) {   // buzz arrivé juste après : utile au meneur, sans effet sur le jeu
      if (Date.now() - round.at < 4000 && round.times.length < 8 && !round.times.some(t => t.id === who.id) && !round.blocked.includes(who.team)) round.times.push({ id: who.id, name: who.name, team: who.team, ms });
      return;
    }
    if (!canBuzz() || round.blocked.includes(who.team)) return;
    round.winner = { id: who.id, name: who.name, team: who.team, ms };
    round.times = [round.winner];
    round.at = Date.now();
    round.open = false;
    BQ_SONS.buzz(who.sound, BQ_ECRAN.volume());
    tick();
  }
  const setRound = r => { round = { open: false, winner: null, blocked: [], times: [], ...r }; };
  const autoOpen = s => !!s && (['S', 'A'].includes(s.type) || (s.type === 'T' && s.gameType === 'buzzer'));

  /* ── Essai des buzzers avant de commencer ── */
  function testBuzz(p) {
    p.tested = true;
    BQ_SONS.buzz(p.sound, BQ_ECRAN.volume());
    link.send('tested', { id: p.id });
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
    }
    if (lobby) { if (c === 'launch' || (c === 'resume' && lobby.resume)) lobby.go(c === 'resume'); return; }
    if (c === 'podium') return BQ_ECRAN.podium(!BQ_ECRAN.podiumOn);
    if (c === 'undo') return undoScore();
    if (c === 'note') { const s = slides[state.idx]; if (s && s.id === id) { s.note = String(text || '').slice(0, 600); notes(s); } return; }
    if (KEYS[c]) {
      if (c === 'menuExit' && menuActiveItem === null) return;
      return key(KEYS[c]);
    }
    const w = round.winner;
    switch (c) {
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
      case 'right':  if (w) { give(w.team, n); setRound({}); } return;
      case 'wrong':  if (w) { state.teams.filter(t => t !== w.team).forEach((t, i) => give(t, n, i)); setRound({}); } return;
      case 'other':  if (w) { const blocked = [...round.blocked, w.team]; setRound({ open: blocked.length < state.teams.length, blocked }); } return;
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

  // À 25 miams, la question s'affiche sur le téléphone du meneur ; sans lui, à l'écran comme avant.
  window.BQ_ASK_BDM = () => hostHere() ? new Promise(r => { askBdm = r; tick(); }) : confirm('Lancer le Burger de la Mort ?');

  // Efface ce que les candidats ont donné : ici, sur le téléphone du meneur et sur les leurs
  function forget() {
    link?.send('forget'); hostLink?.send('forget');
    cands.clear(); players.clear(); stage = 'wait'; lastState = lastView = '';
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

  function view() {
    const s = slides[state.idx] || slides[0];
    const v = { type: s?.type || '', name: NAMES[s?.type] || 'Aucune question', idx: Math.min(state.idx, slides.length - 1) + 1, total: slides.length,
                rule: RULES[s?.type] || '', next: headline(slides[state.idx + 1]), teams: active().map(t => ({ id: t, score: lobby ? 0 : state[t] })), goal: lobby ? lobby.goal : state.goal,
                undo: scoreLog.length && !lobby ? scoreLog[scoreLog.length - 1] : null, note: s?.note || '', slideId: s?.id || '', muted, volume: BQ_ECRAN.volume(), veil: BQ_ECRAN.veil?.kind || '', podium: BQ_ECRAN.podiumOn, hosts: hostCount(),
                question: '', answer: '', points: s?.type === 'A' ? 3 : 1, can: ['prev', 'next'],
                buzz: round, players: [...players.values()].map(p => ({ id: p.id, name: p.name, team: p.team, sound: p.sound, tested: !!p.tested, bat: p.bat ?? null, net: !here(p) ? 0 : p.rtt == null || p.rtt < 400 ? 3 : p.rtt < 1200 ? 2 : 1 })) };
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
        return { ...v, question: s.question, choices: ['A', 'B', 'C', 'D'].map(l => ({ l, t: s['answer' + l] || '', ok: l === s.correctAnswer })),
                 selected: answerState?.selected || '', revealed: !!answerState?.revealed, can: ['prev', 'next', 'reveal', 'hide'] };
      case 'S': return { ...v, question: s.question, answer: s.answer, revealed: !!answerState?.revealed, can: ['prev', 'next', 'reveal', 'hide'] };
      case 'M': return { ...v, question: [s.question, s.answer].filter(Boolean).join('\n'), answer: s.hostNote };
      case 'I': return { ...v, question: s.question || s.title, answer: s.hostNote };
      case 'A': return { ...v, question: [s.title, s.answer].filter(Boolean).join('\n'), answer: s.hostNote };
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
    if (k !== roundKey) { roundKey = k; setRound({ open: autoOpen(s) }); }
    const n = present().length;
    if (n !== tick.n) { tick.n = n; renderPanel(); }
    if (link && online && Date.now() - (tick.ping || 0) > 10000) { tick.ping = Date.now(); link.send('ping', { t: tick.ping }); }
    renderWinner();
    renderStage();
    if (!link) return;
    const st = JSON.stringify({ lobby: !!lobby, open: canBuzz(), muted, winner: round.winner, blocked: round.blocked, teams: active().map(t => [t, lobby ? 0 : state[t]]), goal: lobby ? lobby.goal : state.goal });
    if (st !== lastState && link.send('state', JSON.parse(st))) lastState = st;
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

  function qr(text) {
    const q = qrcode(0, 'M');
    q.addData(text); q.make();
    const img = new Image();
    img.src = q.createDataURL(8, 16);
    return img;
  }
  const pageUrl = page => new URL(page, location.href.split(/[?#]/)[0]).href;
  let hostQr = false;
  function renderPanel() {
    const n = present().length, h = hostCount();
    $('tel-btn').textContent = h || n ? `📱 ${n} buzzer${n > 1 ? 's' : ''}${h ? ' + meneur' : ''}` : '📱 Téléphones (T)';
    if (!$('tel-panel').classList.contains('on') || !session) return;
    const url = pageUrl;
    $('tel-status').textContent = online ? '' : 'Connexion en cours. Une connexion internet est nécessaire.';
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
    $('tel-players').replaceChildren(...present().map(p => { const s = el('span', 'sauce-bg ' + p.team, (p.tested && lobby ? '✓ ' : '') + p.name); s.dataset.id = p.id; return s; }));
    if (lobby) {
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
  $('tel-host-show').onclick = () => { hostQr = !hostQr; renderPanel(); };
  $('tel-moins').onclick = e => { e.currentTarget.blur(); setCount(active().length - 1); };
  $('tel-plus').onclick = e => { e.currentTarget.blur(); setCount(active().length + 1); };
  $('tel-renew').onclick = () => {
    if (!confirm('Créer de nouveaux codes ? Tous les téléphones devront scanner à nouveau.')) return;
    start(true); renderPanel();
  };
  document.body.addEventListener('keyup', e => { if (e.keyCode === 84 && !['INPUT', 'TEXTAREA'].includes(e.target.tagName)) toggle(); });

  /* ── Accueil : QR codes à l'écran jusqu'au lancement officiel ── */
  window.BQ_LOBBY = listId => new Promise(done => {
    // Un simple rechargement en pleine partie ne repasse pas par l'accueil
    if (!BQ_LIVE.enabled || sessionStorage.bq_started === 'liste:' + listId) return done();
    const same = localStorage.bq_state_list === listId;
    const played = same && state.idx < slides.length && (state.idx || state.teams.some(t => state[t]));
    let planned = 0;
    try { planned = JSON.parse(localStorage.bq_qlists || '[]').find(l => l.id === listId)?.teams || 0; } catch (_) {}
    const teams = BQ_TEAMS.grow(['mayo', 'ketchup'], Math.min(BQ_TEAMS.MAX, planned || 2));
    lobby = {
      teams, auto: !planned, goal: BQ_TEAMS.goalFor(teams.length), goalSet: false,
      resume: played ? `Reprendre à la question ${state.idx + 1} (${state.teams.map(t => BQ_TEAMS.name(t) + ' ' + state[t]).join(', ')})` : '',
      go: async resume => {
        if (!lobby) return;
        const l = lobby; lobby = null;
        if (!resume) {
          // Les équipes ouvertes d'avance et restées vides ne jouent pas
          const full = l.auto ? l.teams.filter((t, i) => i < 2 || present().some(p => p.team === t)) : l.teams;
          state.teams = BQ_TEAMS.clean(full);
          state.goal = l.goalSet ? l.goal : BQ_TEAMS.goalFor(state.teams.length);
          state.teams.forEach(t => { state[t] = 0; });
          state.idx = 0; scoreLog.length = 0;
        }
        for (const p of players.values()) if (!state.teams.includes(p.team)) move(p.id, smallest(p.id));
        saveState(); refreshScores();
        sessionStorage.bq_started = 'liste:' + listId;
        localStorage.bq_state_list = listId;
        window.removeEventListener('keyup', keys, true);
        $('tel-panel').classList.remove('on', 'lobby');
        BQ_ECRAN.fullSoon();
        if (!resume) await BQ_ECRAN.opening();
        done();
      },
    };
    // Aucune touche du jeu ne doit agir derrière l'accueil ; Entrée lance la partie
    const keys = e => { e.stopPropagation(); if (e.key === 'Enter' && e.target === document.body) lobby.go(false); };
    window.addEventListener('keyup', keys, true);
    $('tel-go').onclick = () => lobby?.go(false);
    $('tel-resume').onclick = () => lobby?.go(true);
    $('tel-resume').textContent = lobby.resume;
    $('tel-resume').style.display = lobby.resume ? '' : 'none';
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
  navigator.serviceWorker?.register('sw.js').catch(() => {});
})();
