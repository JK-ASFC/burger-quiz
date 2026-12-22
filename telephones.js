/* Écran de jeu : reçoit les buzzers des candidats et les commandes du meneur, et leur renvoie l'état de la partie. */
(() => {
  const $ = id => document.getElementById(id);
  const TEAMS = { mayo: 'MAYO', ketchup: 'KETCHUP' };
  const PLAYER_TIMEOUT = 35000, HOST_TIMEOUT = 25000;
  const RULES = {
    V: 'Vidéo en cours. Suivant pour continuer.',
    N: 'Chacun son tour, pas de rapidité. 1 miam par bonne réponse.',
    S: 'Rapidité : lisez bien les deux choix. Une erreur donne le miam à l\'autre équipe.',
    I: 'Laissez tout le monde regarder, puis donnez la parole.',
    M: 'L\'équipe répond ensemble. 1 miam par bonne réponse.',
    L: 'L\'équipe choisit un menu, puis l\'autre équipe choisit parmi ceux qui restent.',
    A: 'Faites n\'importe quoi, ils buzzent, et vous donnez les miams.',
    B: 'Lisez les dix questions à la suite. Aucune réponse avant la fin.',
    C: 'Présentez les candidats.', G: 'Montrez le cadeau.', T: 'Le gagnant prend la main.',
  };

  let session = null, players = new Map(), hostSeen = 0, link = null, hostLink = null, online = false;
  let round = { open: false, winner: null, blocked: [] }, roundKey = null;
  // Présentation : fiches envoyées par les téléphones, gardées le temps de la page. stage = 'wait', 'all' ou l'id présenté
  const cands = new Map();
  let stage = 'wait';
  let lobby = null; // accueil avant la partie : { go(reprendre), resume: texte ou '' }
  let askBdm = null, lastView = '', lastState = '';

  const hostHere = () => Date.now() - hostSeen < HOST_TIMEOUT;

  /* ── Connexion ── */
  function start(renew = false) {
    if (link) { link.leave(); hostLink.leave(); }
    try { session = renew ? null : JSON.parse(localStorage.bq_session || 'null'); } catch (_) { session = null; }
    if (!session?.code || !session?.secret) {
      session = { code: BQ_LIVE.newCode(), secret: BQ_LIVE.newSecret() };
      localStorage.bq_session = JSON.stringify(session);
    }
    if (renew) { cands.clear(); stage = 'wait'; }
    players = new Map(); hostSeen = 0; lastView = lastState = '';
    link = BQ_LIVE.join(BQ_LIVE.players(session.code), { hello: onHello, buzz: onBuzz, photo: onPhoto, bye: p => { players.delete(p.id); cands.delete(p.id); renderPanel(); } },
      ok => { online = ok; lastState = ''; if (ok) link.send('who'); renderPanel(); });
    hostLink = BQ_LIVE.join(BQ_LIVE.host(session.secret), {
      hello: () => { const first = !hostHere(); hostSeen = Date.now(); if (first) { lastView = ''; renderPanel(); sendPhotos(); } },
      refresh: () => { hostSeen = Date.now(); lastView = ''; sendPhotos(); },
      cmd: c => { hostSeen = Date.now(); command(c); tick(); },
    }, () => { lastView = ''; });
  }

  function onHello(p) {
    if (!p.id || !TEAMS[p.team]) return;
    const old = players.get(p.id);
    if (!old && players.size >= 60) return;
    const name = String(p.name || 'Sans nom').slice(0, 20);
    players.set(p.id, { id: String(p.id), name, team: p.team, seen: Date.now() });
    if ('job' in p) {
      const c = cands.get(p.id) || { photo: '', key: '', out: false };
      Object.assign(c, { id: String(p.id), name, team: p.team, job: String(p.job || '').slice(0, 40) });
      if (!p.photoKey) c.photo = c.key = '';
      else if (p.photoKey !== c.key) link.send('need', { id: c.id });
      cands.set(c.id, c);
    }
    if (!old || p.fresh) lastState = '';
    if (!old || old.name !== name || old.team !== p.team) renderPanel();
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
    if (c.photo) { const i = new Image(); i.src = c.photo; i.alt = ''; photo.append(i); }
    else photo.append(el('div', 'cand-letter', [...c.name][0]?.toUpperCase() || '?'));
    // La police du jeu n'a pas de lettres accentuées
    box.append(photo, el('div', 'cand-name' + (/[^ -~]/.test(c.name) ? ' plain' : ''), c.name));
    if (c.job) box.append(el('div', 'cand-job', c.job));
    box.append(el('div', 'cand-team ' + c.team, TEAMS[c.team]));
    return box;
  }
  function renderStage() {
    if (!phoneSlide()) return;
    if (BQ_LIVE.enabled && !link) start();
    const l = cast(), disp = $('custom-display');
    if (stage !== 'all' && stage !== 'wait' && !l.some(c => c.id === stage)) stage = 'wait';
    if (stage === 'all' && !l.length) stage = 'wait';
    const sig = JSON.stringify([stage, online, session?.code, l.map(c => [c.id, c.name, c.job, c.team, c.key])]);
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
  window.BQ_PHONE = { open: () => { stage = 'wait'; renderStage(); }, next: nextCandidate };

  /* ── Buzzers : l'écran de jeu tranche, le premier message reçu gagne ── */
  function onBuzz(p) {
    onHello(p);
    const who = players.get(p.id);
    if (!who || !round.open || round.winner || round.blocked.includes(who.team)) return;
    round.winner = { id: who.id, name: who.name, team: who.team };
    round.open = false;
    buzzSound(who.team);
    tick();
  }
  const setRound = r => { round = { open: false, winner: null, blocked: [], ...r }; };
  const autoOpen = s => !!s && (['S', 'A'].includes(s.type) || (s.type === 'T' && s.gameType === 'buzzer'));

  let audio = null;
  function buzzSound(team) {
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      audio.resume();
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
      o.type = 'square';
      o.frequency.setValueAtTime(team === 'mayo' ? 660 : 330, t);
      o.frequency.setValueAtTime(team === 'mayo' ? 880 : 220, t + 0.15);
      g.gain.setValueAtTime(0.25, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      o.connect(g).connect(audio.destination);
      o.start(t); o.stop(t + 0.6);
    } catch (_) { /* pas de son : le nom s'affiche quand même */ }
  }

  /* ── Points ── */
  function give(team, n) {
    if (!TEAMS[team] || !Number.isInteger(n) || !n || Math.abs(n) > 25) return;
    const before = state[team];
    score(team, n);
    const d = state[team] - before;
    if (!d) return;
    const pop = el('div', 'tel-points ' + team, `${d > 0 ? '+' : '−'}${Math.abs(d)} ${TEAMS[team]}`);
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

  function command({ c, team, n, id }) {
    if (lobby) { if (c === 'launch' || (c === 'resume' && lobby.resume)) lobby.go(c === 'resume'); return; }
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
      case 'wrong':  if (w) { give(w.team === 'mayo' ? 'ketchup' : 'mayo', n); setRound({}); } return;
      case 'other':  if (w) setRound({ open: true, blocked: [w.team] }); return;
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

  /* ── Ce que voit le meneur ── */
  const bdmLists = () => {
    try { return JSON.parse(localStorage.bq_bdm_lists || '[]').filter(l => (l.questions || []).some(q => (q.text || '').trim())); }
    catch (_) { return []; }
  };
  const NAMES = { V: 'Vidéo', N: 'Nuggets', S: 'Sel ou Poivre', I: 'Image', M: 'Menu', L: 'Menus', A: 'Addition',
                  B: 'Burger de la mort', C: 'Candidats', G: 'Cadeau', T: 'Toss' };
  function headline(s) {
    if (!s) return '';
    const t = { L: [s.item1, s.item2, s.item3].filter(Boolean).join(' / '),
                C: s.candSource === 'telephones' ? 'par téléphone' : [s.cand1Name, s.cand2Name].filter(Boolean).join(' et '),
                A: [s.title, s.answer].filter(Boolean).join(' : '), M: [s.question, s.answer].filter(Boolean).join(' : '),
                G: s.title, T: s.gameName, V: s.mediaName }[s.type] ?? s.question ?? '';
    return `${NAMES[s.type] || ''}${t ? ' : ' + t : ''}`;
  }

  function view() {
    const s = slides[state.idx] || slides[0];
    const v = { type: s?.type || '', name: NAMES[s?.type] || 'Aucune question', idx: Math.min(state.idx, slides.length - 1) + 1, total: slides.length,
                rule: RULES[s?.type] || '', next: headline(slides[state.idx + 1]), scores: { mayo: state.mayo, ketchup: state.ketchup },
                question: '', answer: '', note: '', points: s?.type === 'A' ? 3 : 1, can: ['prev', 'next'],
                buzz: round, players: [...players.values()].map(({ id, name, team }) => ({ id, name, team })) };
    if (lobby) return { ...v, mode: 'lobby', name: 'Avant la partie', rule: 'Les candidats scannent le QR code affiché à l\'écran.', next: headline(slides[0]), total: 0, can: [],
                        question: players.size ? `${players.size} candidat${players.size > 1 ? 's' : ''} connecté${players.size > 1 ? 's' : ''}` : 'En attente des candidats', resume: lobby.resume };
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
        return { ...v, mode: 'cands', stage, cands: [...cands.values()].map(({ id, name, team, job, out }) => ({ id, name, team, job, out })),
                 question: now ? [now.name, now.job, TEAMS[now.team]].filter(Boolean).join(', ') : stage === 'all' ? 'Tous les candidats sont à l\'écran.' : 'Salle d\'attente : le QR code est à l\'écran.',
                 can: ['prev', 'next', ...(cast().length && stage !== 'all' ? ['reveal'] : [])] };
      }
      return { ...v, question: [1, 2].filter(n => s[`cand${n}Name`]).map(n =>
        [s[`cand${n}Name`], s[`cand${n}Age`] && s[`cand${n}Age`] + ' ans', s[`cand${n}Job`], TEAMS[s[`cand${n}Team`]]].filter(Boolean).join(', ')).join('\n'),
        can: ['prev', 'next', ...(s.cand2Name && candPhase < 2 ? ['reveal'] : [])] };
      case 'T': return { ...v, question: [s.gameName, s.instructions].filter(Boolean).join('\n'), can: ['prev', 'next', ...(s.mediaName ? ['reveal'] : [])] };
      case 'G': return { ...v, question: [s.title, s.description].filter(Boolean).join('\n') };
      case 'V': return { ...v, question: s.mediaName, can: ['prev', 'next', 'replay'] };
      case 'B': return { ...v, question: 'Lancez les dix questions quand le candidat est prêt.', can: ['prev', 'next', 'bdmStart'] };
    }
    return { ...v, question: s.question };
  }

  /* ── Diffusion : on compare à la dernière version envoyée, clavier et téléphone restent donc d'accord ── */
  function tick() {
    const s = lobby ? null : slides[state.idx], k = s ? s.id || state.idx : null;
    if (k !== roundKey) { roundKey = k; setRound({ open: autoOpen(s) }); }
    for (const p of players.values()) if (Date.now() - p.seen > PLAYER_TIMEOUT) { players.delete(p.id); renderPanel(); }
    renderWinner();
    renderStage();
    if (!link) return;
    const st = JSON.stringify({ open: round.open, winner: round.winner, blocked: round.blocked, mayo: state.mayo, ketchup: state.ketchup });
    if (st !== lastState && link.send('state', JSON.parse(st))) lastState = st;
    if (hostHere()) {
      const vw = JSON.stringify(view());
      if (vw !== lastView && hostLink.send('view', JSON.parse(vw))) lastView = vw;
    }
    const here = hostHere();
    if (here !== tick.here) { tick.here = here; renderPanel(); }
  }

  /* ── Affichage à l'écran ── */
  function renderWinner() {
    const box = $('tel-winner'), w = round.winner;
    box.className = w ? 'on ' + w.team : '';
    if (w) { box.querySelector('b').textContent = w.name; box.querySelector('span').textContent = TEAMS[w.team]; }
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
    const here = hostHere();
    $('tel-btn').textContent = here || players.size ? `📱 ${players.size} buzzer${players.size > 1 ? 's' : ''}${here ? ' + meneur' : ''}` : '📱 Téléphones (T)';
    if (!$('tel-panel').classList.contains('on') || !session) return;
    const url = pageUrl;
    $('tel-status').textContent = online ? '' : 'Connexion en cours. Une connexion internet est nécessaire.';
    const play = url('buzzer.html') + '#' + session.code;
    $('tel-qr-play').replaceChildren(qr(play));
    $('tel-code').textContent = session.code;
    $('tel-url').textContent = url('buzzer.html').replace(/^https?:\/\//, '');
    if (here) hostQr = false;
    $('tel-host-ok').style.display = here ? '' : 'none';
    $('tel-host-show').style.display = here || hostQr ? 'none' : '';
    $('tel-qr-host').replaceChildren(...(hostQr ? [qr(url('regie.html') + '#' + session.secret)] : []));
    $('tel-players').replaceChildren(...[...players.values()].map(p => el('span', p.team, p.name)));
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
  $('tel-host-show').onclick = () => { hostQr = true; renderPanel(); };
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
    const played = same && state.idx < slides.length && (state.idx || state.mayo || state.ketchup);
    lobby = {
      resume: played ? `Reprendre à la question ${state.idx + 1} (Mayo ${state.mayo}, Ketchup ${state.ketchup})` : '',
      go: resume => {
        if (!lobby) return;
        lobby = null;
        if (!resume) { state.mayo = state.ketchup = state.idx = 0; saveState(); refreshScores(); }
        sessionStorage.bq_started = 'liste:' + listId;
        localStorage.bq_state_list = listId;
        window.removeEventListener('keyup', keys, true);
        $('tel-panel').classList.remove('on', 'lobby');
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
  });

  // Après un rechargement de la page, les téléphones déjà associés se reconnectent seuls.
  if (BQ_LIVE.enabled && localStorage.bq_session) start();
  setInterval(tick, 200);
})();
