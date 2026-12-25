/* Blind test : airs traditionnels et classiques, tous dans le domaine public, joués par le navigateur.
   Notes : c à b pour l'octave du milieu, C à B pour celle du dessus, « , » pour celle du dessous, r pour un silence.
   Le chiffre donne la durée en croches. */
const BQ_AIRS = (() => {
  const LIST = [
    // [id, titre, réponse drôle, piège, piège, vitesse (ms par croche), notes, pas en mode colo]
    ['frere-jacques', 'Frère Jacques', 'La sonnerie de l\'animateur', 'Au clair de la lune', 'Alouette', 230, 'c2 d2 e2 c2 c2 d2 e2 c2 e2 f2 g4 e2 f2 g4 g1 a1 g1 f1 e2 c2 g1 a1 g1 f1 e2 c2 c2 g,2 c4 c2 g,2 c4'],
    ['clair-lune', 'Au clair de la lune', 'Au clair de la lampe frontale', 'Frère Jacques', 'Il était un petit navire', 220, 'c2 c2 c2 d2 e4 d4 c2 e2 d2 d2 c8 c2 c2 c2 d2 e4 d4 c2 e2 d2 d2 c8'],
    ['ah-vous-dirai-je', 'Ah ! vous dirai-je, maman', 'Ah ! vous dirai-je, mamie', 'Sur le pont d\'Avignon', 'Vive le vent', 220, 'c2 c2 g2 g2 a2 a2 g4 f2 f2 e2 e2 d2 d2 c4 g2 g2 f2 f2 e2 e2 d4'],
    ['anniversaire', 'Joyeux anniversaire', 'Joyeux dentiste', 'Mon beau sapin', 'La Marseillaise', 250, 'g,1 g,1 a,2 g,2 c2 b,4 g,1 g,1 a,2 g,2 d2 c4 g,1 g,1 g2 e2 c2 b,2 a,4 f1 f1 e2 c2 d2 c4'],
    ['ode-joie', 'L\'Ode à la joie', 'L\'Ode à la soie dentaire', 'La Marche nuptiale', 'La Lettre à Élise', 210, 'e2 e2 f2 g2 g2 f2 e2 d2 c2 c2 d2 e2 e3 d1 d4 e2 e2 f2 g2 g2 f2 e2 d2 c2 c2 d2 e2 d3 c1 c4'],
    ['vive-le-vent', 'Vive le vent', 'Vive le ventilateur', 'Mon beau sapin', 'Douce nuit', 170, 'e2 e2 e4 e2 e2 e4 e2 g2 c3 d1 e8 f2 f2 f3 f1 f2 e2 e2 e1 e1 e2 d2 d2 e2 d4 g4'],
    ['pont-avignon', 'Sur le pont d\'Avignon', 'Sur le pont, il manque un bout', 'Alouette', 'Frère Jacques', 190, 'c2 c2 c4 d2 d2 d4 e2 f2 g2 c2 b,2 c2 d2 g,2 c2 c2 c4 d2 d2 d4 e2 f2 g2 c2 d2 b,2 c4'],
    ['alouette', 'Alouette, gentille alouette', 'Alouette, méchante mouette', 'Une souris verte', 'Sur le pont d\'Avignon', 220, 'c3 d1 e2 e2 d1 c1 d1 e1 c2 g,2 c3 d1 e2 e2 d1 c1 d1 e1 c4'],
    ['elise', 'La Lettre à Élise', 'Le SMS à Élise', 'Le Lac des cygnes', 'L\'Ode à la joie', 190, 'E1 D#1 E1 D#1 E1 b1 D1 C1 a3 c1 e1 a1 b3 e1 g#1 b1 C3 e1 E1 D#1 E1 D#1 E1 b1 D1 C1 a3 c1 e1 a1 b3 e1 C1 b1 a4'],
    ['marseillaise', 'La Marseillaise', 'La Bordelaise', 'La Marche nuptiale', 'L\'air du toréador', 230, 'g,1 g,1 g,1 c2 c2 d2 d2 g3 e1 c1 c1 e1 c1 a,2 f4 d1 b,1 c4'],
    ['beau-sapin', 'Mon beau sapin', 'Mon sapin en plastique', 'Douce nuit', 'Vive le vent', 260, 'g,2 c3 c1 c4 d2 e3 e1 e4 e2 d2 e2 f4 b,4 d4 c4'],
    ['saints', 'When the Saints Go Marching In', 'When the Sandwich Go Marching In', 'La Cucaracha', 'Oh ! Susanna', 170, 'c2 e2 f2 g8 r2 c2 e2 f2 g8 r2 c2 e2 f2 g4 e4 c4 e4 d8 e2 e2 d2 c6 e4 g4 g2 f8 e2 f2 g4 e4 c4 d4 c8'],
    ['cucaracha', 'La Cucaracha', 'La Moustiquaria', 'L\'air du toréador', 'La Bamba', 170, 'c1 c1 c1 f3 a2 c1 c1 c1 f3 a4 r1 f3 f1 e1 e1 d1 d1 c6'],
    ['toreador', 'L\'air du toréador, dans Carmen', 'L\'air du radiateur', 'La Cucaracha', 'Guillaume Tell', 200, 'C4 D3 C1 a4 a4 a3 g1 a3 a#1 a8'],
    ['cinquieme', 'La Cinquième symphonie de Beethoven', 'Le livreur qui sonne', 'La Petite Musique de nuit', 'Le Lac des cygnes', 190, 'g1 g1 g1 d#8 r2 f1 f1 f1 d8 r2 g1 g1 g1 d#1 g#1 g#1 g#1 g1 D#1 D#1 D#1 C6'],
    ['marche-nuptiale', 'La Marche nuptiale', 'La marche arrière', 'La Marseillaise', 'L\'Ode à la joie', 270, 'c2 f3 f1 f6 c2 g3 e1 f6 c2 f3 a#1 a3 g1 f2 e2 f2 g6'],
    ['guillaume-tell', 'Guillaume Tell', 'Guillaume Selle, à cheval', 'L\'air du toréador', 'Le Printemps de Vivaldi', 105, 'g,1 g,1 g,2 g,1 g,1 g,2 g,1 g,1 c2 d2 e2 g,1 g,1 g,2 g,1 g,1 c2 e1 e1 d2 b,2 g,2 g,1 g,1 g,2 g,1 g,1 g,2 g,1 g,1 c2 d2 e2 c1 e1 g6 f1 e1 d1 c2 e2 c2'],
    ['douce-nuit', 'Douce nuit', 'Douce nuit, sauf dans la chambre 4', 'Mon beau sapin', 'La Lettre à Élise', 280, 'g3 a1 g2 e6 g3 a1 g2 e6 D4 D2 b6 C4 C2 g6'],
    ['petite-musique', 'La Petite Musique de nuit', 'Le petit bruit de la nuit', 'Le Printemps de Vivaldi', 'La Cinquième symphonie de Beethoven', 190, 'g4 r1 d1 g4 r1 d1 g1 d1 g1 b1 D4 r2 C4 r1 a1 C4 r1 a1 C1 a1 f#1 a1 d4'],
    ['lac-cygnes', 'Le Lac des cygnes', 'La mare aux canards', 'La Lettre à Élise', 'Dans l\'antre du roi de la montagne', 300, 'E4 a1 b1 C1 D1 E3 C1 E3 C1 E3 a1 C1 a1 f1 C1 a6'],
    ['roi-montagne', 'Dans l\'antre du roi de la montagne', 'Dans la cave du voisin', 'Guillaume Tell', 'Le Lac des cygnes', 220, 'a,1 b,1 c1 d1 e1 c1 e2 d#1 b,1 d#2 d1 a#,1 d2 a,1 b,1 c1 d1 e1 c1 e1 a1 g1 e1 c1 e1 g4'],
    ['printemps', 'Le Printemps de Vivaldi', 'Le rhume des foins', 'La Petite Musique de nuit', 'La Marche nuptiale', 190, 'c2 e2 e2 e2 d1 c1 g6 g1 f1 e2 e2 e2 d1 c1 g6 g1 f1 e2 f1 g1 f2 e2 d2'],
    ['susanna', 'Oh ! Susanna', 'Oh ! La banane', 'Dans la ferme de Mathurin', 'When the Saints Go Marching In', 170, 'c1 d1 e2 g2 g3 a1 g2 e2 c3 d1 e2 e2 d2 c2 d6 c1 d1 e2 g2 g3 a1 g2 e2 c3 d1 e2 e2 d2 d2 c6'],
    ['yankee', 'Yankee Doodle', 'Le poney de mon oncle', 'Oh ! Susanna', 'God Save the King', 180, 'c2 c2 d2 e2 c2 e2 d4 c2 c2 d2 e2 c4 b,4 c2 c2 d2 e2 f2 e2 d2 c2 b,2 g,2 a,2 b,2 c4 c4'],
    ['revoir', 'Ce n\'est qu\'un au revoir', 'Ce n\'est qu\'un au frigo', 'Douce nuit', 'Mon beau sapin', 250, 'g,2 c3 c1 c2 e2 d3 c1 d2 e2 c3 c1 e2 g2 a6 a2 g3 e1 e2 c2 d3 c1 d2 e2 c3 a,1 a,2 g,2 c6'],
    ['amazing', 'Amazing Grace', 'Amazing grasse matinée', 'Ce n\'est qu\'un au revoir', 'Greensleeves', 300, 'g,2 c4 e1 c1 e4 d2 c4 a,2 g,4 g,2 c4 e1 c1 e4 d2 g8'],
    ['greensleeves', 'Greensleeves', 'Les manches trop longues', 'Amazing Grace', 'La Lettre à Élise', 210, 'a2 C4 D2 E3 F1 E2 D4 b2 g3 a1 b2 C4 a2 a3 g#1 a2 b4 g#2 e4'],
    ['danube', 'Le Beau Danube bleu', 'Le Beau Danube vert', 'La Marche nuptiale', 'La Petite Musique de nuit', 210, 'c2 c2 e2 g2 g4 G2 G4 E2 E4 r2 c2 c2 e2 g2 g4 G2 G4 F2 F4'],
    ['cancan', 'Le French cancan', 'Le French croissant', 'Guillaume Tell', 'La Marche turque', 120, 'c4 d1 f1 e1 d1 g2 g2 g1 a1 e1 f1 d2 d2 d1 f1 e1 d1 c1 C1 b1 a1 g1 f1 e1 d1 c4 d1 f1 e1 d1 g2 g2 g1 a1 e1 f1 d2 d2 d1 f1 e1 d1 c1 g1 d1 e1 c4'],
    ['toccata', 'La Toccata de Bach', 'Le vampire qui a mal aux dents', 'La Cinquième symphonie de Beethoven', 'La Chevauchée des Walkyries', 170, 'A1 G1 A8 r2 G1 F1 E1 D1 C#4 D8 r3 a1 g1 a8 r2 e2 f2 c#2 d8'],
    ['walkyries', 'La Chevauchée des Walkyries', 'La chevauchée des vaches qui rient', 'La Toccata de Bach', 'Dans l\'antre du roi de la montagne', 170, 'f#2 b3 f#1 b2 D6 b6 D3 b1 D2 F#6 D6 F#3 D1 F#2 A6 a6 D3 a1 D2 F#8'],
    ['nouveau-monde', 'La Symphonie du Nouveau Monde', 'La symphonie du nouveau canapé', 'Au matin, dans Peer Gynt', 'Le Lac des cygnes', 280, 'e3 g1 g4 e3 d1 c4 d2 e2 g3 e1 d8 e3 g1 g4 e3 d1 c4 d2 e2 d3 c1 c8'],
    ['pomp', 'Pomp and Circumstance', 'Pompe à vélo et circonstance', 'God Save the King', 'L\'Ode à la joie', 270, 'C4 b1 C1 D2 a4 g4 f4 e1 f1 g2 d8 e4 f#1 g1 a2 d4 g6'],
    ['malbrough', 'Malbrough s\'en va-t-en guerre', 'Malbrough s\'en va-t-à la douche', 'Yankee Doodle', 'Sur le pont d\'Avignon', 190, 'c1 e2 e1 e1 d1 e1 f3 e2 e1 d2 d1 d1 c1 d1 e3 c2 c1 e2 e1 e1 d1 e1 f3 a2 a1 g1 g1 g1 f2 d1 c6'],
    ['bella-ciao', 'Bella ciao', 'Pizza ciao', 'La Cucaracha', 'L\'air de Tetris, Korobeïniki', 190, 'e1 a1 b1 C1 a4 e1 a1 b1 C1 a4 e1 a1 b1 C2 b1 a1 C2 b1 a1 E2 E2 E2 D1 E1 F1 F5'],
    ['tetris', 'L\'air de Tetris, Korobeïniki', 'Le rangement du coffre avant les vacances', 'Bella ciao', 'La Marche turque', 180, 'E2 b1 C1 D2 C1 b1 a2 a1 C1 E2 D1 C1 b3 C1 D2 E2 C2 a2 a4'],
    ['merry', 'We Wish You a Merry Christmas', 'On vous souhaite une joyeuse raclette', 'Vive le vent', 'Les anges dans nos campagnes', 200, 'g,2 c2 c1 d1 c1 b,1 a,2 a,2 a,2 d2 d1 e1 d1 c1 b,2 g,2 g,2 e2 e1 f1 e1 d1 c2 a,2 g,1 g,1 a,2 d2 b,2 c4'],
    ['anges', 'Les anges dans nos campagnes', 'Les vaches dans nos campagnes', 'Mon beau sapin', 'We Wish You a Merry Christmas', 230, 'a2 a2 a2 C2 C3 a#1 a4 a2 g2 a2 C2 a3 g1 f4'],
    ['god-save', 'God Save the King', 'God Save the frites', 'Pomp and Circumstance', 'La Marseillaise', 280, 'c2 c2 d2 b,3 c1 d2 e2 e2 f2 e3 d1 c2 d2 c2 b,2 c6'],
    ['star-spangled', 'L\'hymne des États-Unis', 'L\'hymne du hot-dog', 'La Marseillaise', 'God Save the King', 260, 'g1 e1 c2 e2 g2 C4 E1 D1 C2 e2 f#2 g4 g1 g1 E3 D1 C2 b4 a1 b1 C2 C2 g2 e2 c2'],
    ['turque', 'La Marche turque', 'La marche du kebab', 'Le French cancan', 'Le Vol du bourdon', 110, 'b1 a1 g#1 a1 C4 D1 C1 b1 C1 E4 F1 E1 D#1 E1 B1 A1 G#1 A1 B1 A1 G#1 A1 C2 a2 C4'],
    ['peer-gynt', 'Au matin, dans Peer Gynt', 'Au matin, dans les bouchons', 'Le Printemps de Vivaldi', 'La Symphonie du Nouveau Monde', 260, 'G2 E2 D2 C2 D2 E2 G2 E2 D2 C2 D1 E1 D1 E1 G2 E2 G2 A2 E2 A2 G2 E2 D2 C6'],
    ['mathurin', 'Dans la ferme de Mathurin', 'Dans le frigo de Mathurin', 'Oh ! Susanna', 'Alouette, gentille alouette', 190, 'c2 c2 c2 g,2 a,2 a,2 g,4 e2 e2 d2 d2 c6 g,2 c2 c2 c2 g,2 a,2 a,2 g,4 e2 e2 d2 d2 c6'],
    ['bourdon', 'Le Vol du bourdon', 'Le vol de la dernière frite', 'La Marche turque', 'Dans l\'antre du roi de la montagne', 85, 'E1 D#1 D1 C#1 D1 C#1 C1 b1 C1 b1 a#1 a1 g#1 g1 f#1 f1 e1 d#1 d1 c#1 d1 c#1 c1 b,1 c1 c#1 d1 d#1 e1 f1 e1 d#1 e1 f1 e1 d#1 e1 f1 f#1 g1 g#1 a1 a#1 b1 C1 C#1 D1 D#1 E4'],
    ['pachelbel', 'Le Canon de Pachelbel', 'Le canon à confettis', 'Le Printemps de Vivaldi', 'Au matin, dans Peer Gynt', 260, 'E4 D4 C4 b4 a4 g4 a4 b4 C2 E2 G2 F2 E2 C2 E2 D2 C6'],
    ['menuet', 'Le Menuet en sol', 'Le menu en sol', 'La Petite Musique de nuit', 'La Berceuse de Brahms', 200, 'D2 g1 a1 b1 C1 D2 g2 g2 E2 C1 D1 E1 F#1 G2 g2 g2'],
    ['brahms', 'La Berceuse de Brahms', 'La berceuse du directeur', 'Douce nuit', 'Le Menuet en sol', 260, 'e1 e1 g4 e1 e1 g4 e1 g1 C2 b2 a2 a2 g2 d1 e1 f2 d2 d1 e1 f4 d1 f1 b1 a1 g2 b2 C4'],
  ];
  const SEMI = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
  const parse = s => s.split(' ').map(t => {
    const [, n, sharp, low, len] = /^([a-gA-Gr])(#?)(,?)(\d+)$/.exec(t);
    if (n === 'r') return { len: +len };
    const midi = 60 + SEMI[n.toLowerCase()] + (sharp ? 1 : 0) + (n < 'a' ? 12 : 0) - (low ? 12 : 0);
    return { f: 440 * 2 ** ((midi - 69) / 12), len: +len };
  });
  let playing = null;
  function stop() { if (playing) { playing.gain.gain.cancelScheduledValues(0); playing.gain.gain.value = 0; playing.gain.disconnect(); clearTimeout(playing.t); playing = null; } }
  // Rend la durée en secondes, ou 0 si l'air n'existe pas
  function play(id, vol = 1, done = () => {}) {
    stop();
    const air = LIST.find(a => a[0] === id); if (!air) return 0;
    const c = BQ_SONS.audio(), gain = c.createGain(), unit = air[5] / 1000;
    gain.gain.value = vol; gain.connect(c.destination);
    let t = c.currentTime + 0.1;
    for (const { f, len } of parse(air[6])) {
      const d = len * unit;
      if (f) [[f, 'triangle', 0.4], [f * 2, 'sine', 0.12]].forEach(([freq, type, g]) => {
        const o = c.createOscillator(), e = c.createGain();
        o.type = type; o.frequency.value = freq;
        e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + 0.015); e.gain.exponentialRampToValueAtTime(0.001, t + Math.max(0.12, d * 0.95));
        o.connect(e).connect(gain); o.start(t); o.stop(t + d + 0.02);
      });
      t += d;
    }
    const dur = t - c.currentTime;
    playing = { gain, t: setTimeout(() => { playing = null; done(); }, dur * 1000) };
    return dur;
  }
  // Les airs entrent dans la banque comme des Nuggets « blind test »
  const items = LIST.map(([id, title, fun, a, b], i) => {
    const all = [title, fun, a, b], turn = (i * 7 + title.length) % 4, order = [0, 1, 2, 3].map(k => all[(k + turn) % 4]);
    return { id: 'AIR-' + id, type: 'N', theme: 'Airs connus', univers: 'Musique', data: { variant: 'blind', air: id, question: 'Quel est cet air ?', answerA: order[0], answerB: order[1], answerC: order[2], answerD: order[3], correctAnswer: 'ABCD'[order.indexOf(title)] } };
  });
  return { play, stop, items, parse, LIST, titles: LIST.map(a => a[1]), get playing() { return !!playing; } };
})();
