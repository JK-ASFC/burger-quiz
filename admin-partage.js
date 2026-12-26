/* Administration : partager, recevoir et choisir une partie prête, et préparer depuis un téléphone. */
const onPhone = () => matchMedia('(max-width: 900px)').matches;
function qrImage(url, alt) { const q = qrcode(0, 'L'); q.addData(url); q.make(); return mk('img', { src: q.createDataURL(6, 24), alt, style: 'display:block;width:min(300px,80vw);height:auto;margin:14px auto;background:#fff;image-rendering:pixelated;border-radius:8px' }); }
const note = textContent => mk('p', { className: 'bqp-note', style: 'margin:8px 0', textContent });
const wide = (cls, textContent, onclick) => mk('button', { className: 'btn ' + cls, style: 'display:block;width:100%;margin-top:10px;min-height:46px;font-size:15px', textContent, onclick });
function save(name, type, body) { const a = mk('a', { href: URL.createObjectURL(new Blob([body], { type })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }

/* ─── Envoyer ───────────────────────────────────────────────────────── */
async function openShare() {
  if (!slides.length) { toast('Cette partie est vide : rien à partager.', RED); return; }
  let light, left;
  try { ({ pack: light, left } = await BQ_PARTAGE.pack(currentListId, false)); } catch (e) { toast('Partage impossible : ' + e.message, RED); return; }
  const url = await BQ_PARTAGE.link(light), said = `Une partie de Burger Quiz pour toi : « ${light.name} ». Ouvre ce lien, tu auras ta propre copie.`;
  const status = mk('p', { className: 'bqp-note', style: 'margin-top:12px' }); status.setAttribute('role', 'status');
  const full = async () => { status.textContent = 'Préparation…'; const r = await BQ_PARTAGE.pack(currentListId, true); status.textContent = r.left.length ? `Trop lourd, à renvoyer à part : ${r.left.join(', ')}` : ''; return r.pack; };
  openTool('Partager « ' + light.name + ' »', [
    note('La personne reçoit sa propre copie. Ce qu\'elle change ne touche pas votre partie. Le lien contient les réponses : ne l\'envoyez pas aux joueurs.'),
    navigator.share ? wide('btn-yellow', '📤 Envoyer le lien', () => navigator.share({ title: 'Burger Quiz', text: said, url }).catch(() => {})) : null,
    wide(navigator.share ? 'btn-gray' : 'btn-yellow', '🔗 Copier le lien', async () => { try { await navigator.clipboard.writeText(url); toast('Lien copié', GREEN); } catch (_) { status.replaceChildren('Copiez ce lien : ', mk('textarea', { value: url, readOnly: true, rows: 4, style: 'width:100%' })); } }),
    left.length ? note(`Le lien n'emporte pas les photos et les sons que vous avez importés (${left.length}). Utilisez le fichier ou l'envoi direct pour les garder.`) : null,
    url.length < 2700 ? mk('details', { style: 'margin-top:12px' }, mk('summary', { textContent: 'Faire scanner le lien' }), qrImage(url, 'QR code de la partie')) : null,
    wide('btn-gray', '⬇ Télécharger le fichier, photos comprises', async () => { const p = await full(); save(p.name.replace(/[^\p{L}\p{N} -]/gu, '').trim() + '.burgerquiz.json', 'application/json', JSON.stringify(p)); }),
    note('Pour l\'envoyer directement à l\'ordinateur du jeu : ouvrez l\'administration sur cet ordinateur, choisissez « Recevoir une partie », puis scannez le QR code avec l\'appareil photo de ce téléphone.'),
    status].filter(Boolean));
}

/* ─── Recevoir ──────────────────────────────────────────────────────── */
let receiving = null;
function stopReceiving() { receiving?.leave(); receiving = null; }
function openReceive() {
  stopReceiving();
  const status = note('Connexion…'), secret = BQ_LIVE.newSecret(); status.setAttribute('role', 'status');
  const ask = wide('btn-gray', '📄 Ouvrir un fichier reçu', () => byId('importJSON').click());
  if (!BQ_LIVE.enabled) { openTool('Recevoir une partie', [note('L\'envoi direct demande internet.'), ask]); return; }
  receiving = BQ_PARTAGE.receive(secret, p => { stopReceiving(); offer(p); }, on => { status.textContent = on ? 'Prêt. Scannez ce code avec le téléphone où se trouve la partie.' : 'Connexion en cours, internet est nécessaire.'; }, r => { status.textContent = `Réception : ${Math.round(r * 100)} %`; });
  openTool('Recevoir une partie', [note('Une partie préparée sur un téléphone arrive ici, avec ses photos.'), qrImage(new URL('admin.html', location.href).href + '#vers=' + secret, 'QR code pour envoyer une partie à cet écran'), status, ask]);
}
new MutationObserver(() => { if (!byId('tool-modal').classList.contains('open')) stopReceiving(); }).observe(byId('tool-modal'), { attributes: true, attributeFilter: ['class'] });

async function offer(raw) {
  let u; try { u = await BQ_PARTAGE.unpack(raw); } catch (e) { toast('Impossible d\'ouvrir : ' + e.message, RED); return; }
  const kinds = [...new Set(u.slides.map(s => TYPES[BQ_BANK.codeOf(s)]?.label).filter(Boolean))].join(', ');
  openTool('Une partie pour vous', [mk('h3', { style: 'color:#EDD400;font-size:20px;margin-bottom:6px', textContent: u.name }),
    note(`${u.slides.length} slides, ${duration(u.slides.map(s => s.type))}. ${u.public ? 'Mode ' + BQ_BANK.PUBLICS[u.public].name + '.' : ''}`), note(kinds),
    u.changed ? note(`${u.changed} question${u.changed > 1 ? 's ont' : ' a'} changé dans la banque et ${u.changed > 1 ? 'sont remplacées' : 'est remplacée'} par une autre du même genre.`) : null,
    note('Vous aurez votre propre copie, l\'original ne change pas.')].filter(Boolean),
    [mk('span', { className: 'grow' }), mk('button', { className: 'btn btn-gray', textContent: 'Non merci', onclick: () => closeModal('tool-modal') }),
     mk('button', { className: 'btn btn-yellow', textContent: 'Garder ma copie', onclick: async e => { e.target.disabled = true; await keepCopy(u); } })]);
}
async function keepCopy(u) {
  try {
    const { id, name } = await BQ_PARTAGE.add(u);
    closeModal('tool-modal'); switchList(id); const b = getQLists().find(l => l.id === id)?.bdmId; if (b) setActiveBDMId(b);
    autosaveSoon(); toast(`« ${name} » est à vous : ${u.slides.length} slides`, GREEN);
  } catch (e) { toast('Copie impossible : ' + e.message, RED); }
}
// Le téléphone vient de scanner le code de l'ordinateur : quelle partie envoyer ?
function chooseToSend(secret) {
  const all = getQLists().filter(l => l.name), status = note(''); status.setAttribute('role', 'status');
  openTool('Envoyer à l\'autre écran', [all.length ? note('Quelle partie envoyer ?') : note('Aucune partie sur ce téléphone. Composez-en une, puis scannez de nouveau le code.'),
    ...all.map(l => wide('btn-gray', l.name, async e => {
      const buttons = [...byId('tool-body').querySelectorAll('button')]; buttons.forEach(b => b.disabled = true); status.textContent = 'Envoi…';
      try { const { pack, left } = await BQ_PARTAGE.pack(l.id, true); await BQ_PARTAGE.send(secret, pack, r => { status.textContent = `Envoi : ${Math.round(r * 100)} %`; });
        status.textContent = '✅ Partie envoyée. Acceptez-la sur l\'autre écran.' + (left.length ? ` Trop lourd, resté ici : ${left.join(', ')}.` : ''); }
      catch (err) { status.textContent = '⚠️ Envoi impossible : ' + err.message + '. Affichez un nouveau code et recommencez.'; buttons.forEach(b => b.disabled = false); }
    })), status]);
}
async function readHash() {
  const [, kind, value] = /^#(partie|vers)=([\w-]+)$/.exec(location.hash) || []; if (!kind) return;
  history.replaceState(null, '', location.pathname + location.search);
  if (kind === 'vers') { if (/^[0-9a-f]{32}$/.test(value)) chooseToSend(value); return; }
  try { await offer(await BQ_PARTAGE.fromLink(value)); } catch (_) { toast('Ce lien est incomplet. Demandez qu\'on vous le renvoie.', RED); }
}
addEventListener('hashchange', readHash);

/* ─── Parties prêtes à jouer ────────────────────────────────────────── */
let library = null;
async function openLibrary(filter = localStorage.bq_public || 'colo') {
  try { library ||= await fetch('data/parties.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }); } catch (_) { toast('Les parties prêtes ne se chargent pas.', RED); return; }
  const chips = mk('div', { className: 'chips', style: 'margin-bottom:14px' }, ...Object.entries(BQ_BANK.PUBLICS).map(([k, p]) => mk('button', { className: 'chip' + (k === filter ? ' on' : ''), textContent: `${p.icon} ${p.name}`, onclick: () => openLibrary(k) })));
  const list = library.filter(p => p.public === filter);
  openTool('Parties prêtes à jouer', [chips, ...list.map(p => mk('div', { className: 'row lib' }, mk('span', { className: 'lib-icon', textContent: p.icon }), mk('div', { className: 'txt' }, mk('div', { className: 'main', textContent: p.name }),
    mk('div', { className: 'sub', textContent: `${p.desc} ${p.slides.length} slides, ${duration(p.slides.map(s => s.t || s.type))}.${p.age ? ' Dès ' + p.age + ' ans.' : ''}` })),
    mk('button', { className: 'btn btn-yellow', textContent: 'Prendre', onclick: async e => { e.target.disabled = true; await bankReady(); try { await keepCopy(await BQ_PARTAGE.unpack({ partage: 1, ...p })); } catch (x) { toast(x.message, RED); } } })))], [], true);
}

/* ─── Téléphone : une chose à la fois, la liste ou l'éditeur ────────── */
function phoneView(edit) { document.body.classList.toggle('edition', !!edit); if (edit) byId('editor').scrollTop = 0; }
const selectBefore = selectSlide; selectSlide = function (id) { const r = selectBefore(id); if (onPhone()) phoneView(true); return r; };
const clearBefore = clearEditor; clearEditor = function () { const r = clearBefore(); phoneView(false); return r; };
async function moveSlide(by) {
  const i = slides.findIndex(s => s.id === currentId), j = i + by; if (i < 0 || !slides[j]) return;
  [slides[i], slides[j]] = [slides[j], slides[i]];
  for (const [k, s] of slides.entries()) if (s.order !== k) { s.order = k; await BQ_DB.putSlide(s); }
  renderList(); toast(`Slide ${j + 1} sur ${slides.length}`, GREEN);
}
byId('editor').prepend(mk('div', { id: 'phone-bar' }, mk('button', { className: 'btn btn-gray', textContent: '← Toutes les slides', onclick: () => phoneView(false) }), mk('button', { className: 'btn btn-gray', textContent: '↑', ariaLabel: 'Monter', onclick: () => moveSlide(-1) }), mk('button', { className: 'btn btn-gray', textContent: '↓', ariaLabel: 'Descendre', onclick: () => moveSlide(1) })));
byId('play-btn').addEventListener('click', e => { if (!onPhone()) return; e.stopImmediatePropagation(); openShare(); }, true);
const playLabel = () => { byId('play-btn').textContent = onPhone() ? '📤 Envoyer' : '▶ Jouer'; }; addEventListener('resize', playLabel); playLabel();
readHash();
