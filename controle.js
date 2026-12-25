/* Contrôle des questions, des vannes et des gages. Partagé par l'administration et la régie. */
const BQ_CONTROLE = (() => {
  const flat = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').toLowerCase().replace(/[’']/g, '\'');
  const found = (list, text) => { const t = ' ' + flat(text).replace(/[^a-z0-9' -]/g, ' ').replace(/['-]/g, ' ').replace(/\s+/g, ' ') + ' '; return list.filter(w => t.includes(' ' + w + ' ')); };
  // Sujets à garder pour les grands
  const ADULT = ['alcool', 'alcools', 'alcoolique', 'biere', 'bieres', 'vin rouge', 'vin blanc', 'vins', 'vodka', 'whisky', 'rhum', 'tequila', 'pastis', 'champagne', 'cocktail', 'ivre', 'bourre', 'cigarette', 'cigarettes', 'clope', 'tabac', 'fumer', 'vapoter',
    'drogue', 'drogues', 'cannabis', 'joint', 'cocaine', 'heroine droguee', 'dealer', 'sexe', 'sexuel', 'sexuelle', 'sexy', 'orgasme', 'preservatif', 'capote', 'strip', 'strip tease', 'porno', 'erotique', 'nichon', 'nichons', 'seins', 'penis', 'vagin', 'prostituee', 'libertin', 'viagra',
    'suicide', 'se suicider', 'viol', 'violeur', 'nazi', 'nazis', 'hitler', 'terroriste', 'attentat', 'torture', 'casino', 'ex mari', 'ex femme', 'adultere', 'amant', 'maitresse cachee'];
  // Gage ou vanne qui vise une personne, son corps, sa famille ou ses difficultés
  const TARGET = ['gros', 'grosse', 'gras', 'obese', 'maigre', 'moche', 'laid', 'laide', 'nul', 'nulle', 'bete', 'stupide', 'idiot', 'idiote', 'debile', 'cretin', 'cretine', 'pue', 'puant', 'boutons', 'acne', 'lunettes', 'appareil dentaire', 'begaie', 'begayer', 'handicape', 'handicapee', 'fou furieux', 'poux', 'pipi au lit', 'pleurnichard', 'pleurnicheuse', 'bebe a sa maman',
    'redouble', 'redoubler', 'divorce', 'orphelin', 'tes parents', 'ta mere', 'ton pere', 'sa mere', 'son pere', 'couleur de peau', 'accent africain', 'accent chinois', 'accent arabe', 'religion', 'pauvre', 'roux', 'rousse', 'le plus petit de', 'la plus petite de', 'le plus faible', 'dernier de la classe', 'sans amis', 'amoureux de', 'amoureuse de', 'embrasse', 'embrasser', 'bisou'];
  // Gages à éviter en colo : nourriture, humiliation, danger
  const FORFEIT = ['mange', 'manger', 'avale', 'avaler', 'bois', 'boire', 'leche', 'lecher', 'moutarde dans', 'piment', 'oignon cru', 'vinaigre', 'deshabille', 'deshabiller', 'enleve ton pantalon', 'enlevez votre pantalon', 'enleve ton tee shirt', 'torse nu', 'culotte', 'slip', 'a genoux', 'rampe', 'rampez', 'ramper', 'demande pardon', 'demandez pardon', 'pieds de', 'claque', 'gifle', 'fessee', 'retiens ta respiration', 'retenez votre respiration', 'yeux bandes', 'saute de', 'ridicule', 'honte', 'insulte', 'insultez', 'telephone de'];
  const SPELL = [[/\bsa va\b/i, 'ça va'], [/\bmalgr(é|e)s\b/i, 'malgré'], [/\bparmis\b/i, 'parmi'], [/\bcomme m[êe]me\b/i, 'quand même'], [/\bquelque soit\b/i, 'quel que soit'], [/\bsi j['’]aurai/i, 'si j\'avais'], [/\bconnection\b/i, 'connexion'], [/\blanguage\b/i, 'langage'], [/\bbiensur\b|\bbien sur\b/i, 'bien sûr'],
    [/\bapell?ez?\b|\bapelle/i, 'appelle'], [/\bc['’]est (qui|quoi|quel) /i, '', true], [/\bcombiens\b/i, 'combien'], [/\bquel est la\b/i, 'quelle est la'], [/\bquelle est le\b/i, 'quel est le'], [/\bquels? est les\b/i, 'quels sont les'], [/\bdifferent\b/i, 'différent'], [/\bcelebre\b/i, 'célèbre'], [/\bevenement\b/i, 'événement'], [/\bdeuxieme\b/i, 'deuxième'], [/\btroisieme\b/i, 'troisième'],
    [/\bpays bas\b/i, 'Pays-Bas'], [/\betats[- ]unis\b/, 'États-Unis'], [/\bai[- ]je manger\b/i, 'ai-je mangé'], [/\bils on\b/i, 'ils ont'], [/\bon ait\b/i, 'on est'], [/\b(a|à) t['’]il\b/i, 'a-t-il'], [/\bya\b/i, 'il y a'], [/\bplusieur\b/i, 'plusieurs'], [/\bmillion d/i, '', true], [/\bnuméros?\s+n°/i, 'numéro']];

  const texts = d => ['question', 'answer', 'answerA', 'answerB', 'answerC', 'answerD', 'hostNote', 'title', 'plus', 'item1', 'item2', 'item3', 'gameName', 'instructions', 'brand', 'slogan', 'name', 'description', 'note', 'text']
    .map(k => d[k]).concat([1, 2, 3].flatMap(n => (d[`item${n}Questions`] || []).flatMap(q => [q.q, q.a])), (d.questions || []).flatMap(q => [q.q, q.a, q.text, q.answer])).filter(x => typeof x === 'string' && x.trim());

  function adult(list) { return [...new Set(list.flatMap(t => [...found(ADULT, t), ...(typeof BQ_EXTRAS === 'undefined' ? [] : BQ_EXTRAS.rude(t))]))]; }
  function spelling(t) {
    const out = [];
    for (const [re, good, skip] of SPELL) if (!skip && re.test(t)) out.push(`« ${re.exec(t)[0]} » : plutôt « ${good} » ?`);
    const twice = /(?:^|\s)(\p{L}{2,})\s+\1(?=\s|[.,;:!?]|$)/iu.exec(t);
    if (twice && !/^(nous|vous|meuh|bip|tic|toc|miam|chut|non|oui|très|ouga|bla|la|boum|ha|hi|ho)$/i.test(twice[1])) out.push(`mot écrit deux fois : « ${twice[1]} »`);
    if (/\S {2,}\S/.test(t)) out.push('espaces en trop');
    if (/\p{L}[,;](?=\p{L})/u.test(t)) out.push('il manque une espace après une virgule');
    return out;
  }
  const same = s => flat(s).replace(/^(un|une|le|la|les|l'|des|du|de la|d'|en|au|a la) ?/, '').replace(/[^a-z0-9]/g, '');
  // Ce qui cloche dans une question : [texte]. En mode Colo, on cherche aussi les sujets adultes.
  function question(d, type, mode) {
    const out = [], all = texts(d);
    if (mode === 'colo') { const a = adult(all); if (a.length) out.push(`sujet à réserver aux grands : ${a.map(x => `« ${x} »`).join(', ')}`); }
    if (type === 'N') {
      const seen = new Map();
      ['A', 'B', 'C', 'D'].forEach(l => { const v = d['answer' + l], k = same(v); if (!k) return; if (seen.has(k)) out.push(`les réponses ${seen.get(k)} et ${l} se ressemblent trop : « ${v} »`); else seen.set(k, l); });
    }
    if (type === 'N' && d.question && !d.variant && !/[?…:!]\s*$/.test(d.question)) out.push('il manque le point d\'interrogation');
    all.flatMap(spelling).forEach(t => { if (!out.includes(t)) out.push(t); });
    return out;
  }
  // Une vanne ou un gage qui pourrait blesser quelqu'un
  function kind(text, names = []) {
    const t = ' ' + flat(text) + ' ', out = [];
    const who = names.filter(n => n && n.trim().length > 1 && t.replace(/[^a-z]/g, ' ').includes(' ' + flat(n).trim() + ' '));
    if (who.length) out.push(`${who.join(' et ')} : cité${who.length > 1 ? 's' : ''} par son prénom`);
    const a = found(TARGET, text); if (a.length) out.push(`peut viser une personne : ${a.map(x => `« ${x} »`).join(', ')}`);
    return out;
  }
  const forfeit = (text, names) => { const f = found(FORFEIT, text); return [...kind(text, names), ...(f.length ? [`à éviter en colo : ${f.map(x => `« ${x} »`).join(', ')}`] : []), ...adult([text]).map(w => `sujet à réserver aux grands : « ${w} »`)]; };
  return { question, kind, forfeit, adult, texts, same };
})();
