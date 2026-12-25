/* Titres secrets des joueurs et filtre des messages d'équipe. */
const BQ_EXTRAS = (() => {
  // Valables pour toutes et tous
  const TITLES = ['As de la frite', 'Majesté du cornichon', 'Génie de la moutarde', 'Terreur des nuggets', 'Star de la mayo', 'Légende du ketchup', 'Maestro de la spatule', 'Champion·ne du plateau', 'Gardien·ne du dernier nugget', 'Capitaine Oignon',
    'Agent secret Zéro Sauce', 'Fantôme du drive', 'Ninja de la serviette', 'Shérif du comptoir', 'Pirate du milkshake', 'Vampire du ketchup', 'Astronaute du cheddar', 'Dompteur·se de steaks', 'Acrobate du plateau', 'Détective Cornichon',
    'Prophète de la friteuse', 'Pilote de caddie', 'Diva du double cheese', 'Virtuose de la paille', 'Ministre des Miams', 'Élève modèle du bacon', 'Boss de la salade', 'Docteur Cheeseburger', 'Professeur Pickles', 'Baron·ne du barbecue',
    'Comte Dracufrite', 'Super Tomate', 'Oracle des sauces', 'Guide touristique du frigo', 'Somnambule du goûter', 'Archéologue du fond du sac', 'Météorologue de la purée', 'Cascadeur·se de la mayo', 'Poète du pop-corn', 'Marathon des miettes',
    'Hypnotiseur·se de frites', 'Zorro du ketchup', 'Tornade du tiroir à couverts', 'Yéti de la glace vanille', 'Licorne au fromage', 'Dragon du piment', 'Hibou de la veillée', 'Moustique officiel', 'Sirène du soda', 'Robot à burgers',
    'Mammouth du goûter', 'Koala du canapé', 'Flamme de la friteuse', 'Bouclier anti-épinards', 'Radar à desserts', 'Notaire des nuggets', 'Arbitre des frites molles', 'Collection de chaussettes seules', 'Mascotte non officielle', 'Cerveau du groupe, paraît-il',
    'Buzzer sur pattes', 'Éclair au chocolat', 'Chef d\'orchestre des casseroles', 'Porte-bonheur en mousse', 'Force tranquille du flan', 'Grand vizir du grille-pain', 'Pop star de la douche', 'Trésor perdu de la colo', 'Expert·e en siestes', 'Volcan de purée',
    'Bibliothécaire des blagues', 'Sentinelle du frigo', 'Toque d\'or', 'Fourchette d\'argent', 'Cuillère de bronze', 'Patate chaude', 'Patate douce', 'Patate légendaire', 'Comète du comptoir', 'Panda du petit déj\'',
    'Tigre du tiramisu', 'Loutre en vacances', 'Raton du dessert', 'Phénix du feu de camp', 'Cactus câlin', 'Météore des miams', 'Pharaon du sésame', 'Gladiateur·rice du gras', 'Samouraï de la sauce', 'Viking de la vaisselle',
    'Magicien·ne du micro-ondes', 'Tambour de la tribu', 'Boussole déréglée', 'Lampe frontale humaine', 'Écho de la montagne', 'Bolide en claquettes'];
  function title(used) {
    const free = TITLES.filter(t => !used.has(t)), l = free.length ? free : TITLES;
    return l[Math.floor(Math.random() * l.length)];
  }

  // En mode Colo : gros mots remplacés. Partout : pas de lien, d'adresse ni de numéro de téléphone.
  const BAD = ['merde', 'putain', 'pute', 'putes', 'salope', 'salopes', 'salaud', 'connard', 'connards', 'connasse', 'con', 'conne', 'cons', 'connes', 'encule', 'encules', 'enculer', 'batard', 'batards', 'fdp', 'ntm', 'tg', 'pd', 'pede', 'pedes', 'gouine', 'tapette',
    'bite', 'bites', 'couille', 'couilles', 'chatte', 'cul', 'sexe', 'porno', 'niquer', 'nique', 'niker', 'baiser', 'baise', 'branler', 'branleur', 'negre', 'negro', 'bougnoule', 'youpin', 'bicot', 'chinetoque', 'mongol', 'triso', 'gogol', 'gogole', 'debile', 'debiles', 'attarde',
    'grosse', 'moche', 'suicide', 'creve', 'crever', 'bordel', 'chiant', 'chiante', 'chier', 'emmerde', 'bouffon', 'bouffonne', 'abruti', 'abrutie', 'fuck', 'bitch', 'shit', 'asshole', 'dick'];
  const flat = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/0/g, 'o').replace(/[1!]/g, 'i').replace(/3/g, 'e').replace(/[4@]/g, 'a').replace(/[5$]/g, 's').replace(/(.)\1{2,}/g, '$1');
  function clean(text, strict) {
    let t = String(text || '').replace(/[\u0000-\u001f\u200b-\u200f\u2028-\u202e]/g, ' ').trim().slice(0, 140);
    t = t.replace(/\S+@\S+/g, '🍔').replace(/(https?:\/\/|www\.)\S+/gi, '🍔').replace(/\b[a-z0-9-]+\.(com|fr|net|org|io|gg|me|tv|app)\b\S*/gi, '🍔').replace(/(?:\+?\d[\s.-]?){8,}/g, '🍔');
    if (strict) {
      t = t.replace(/[\p{L}\p{N}@$!]+/gu, w => BAD.includes(flat(w)) || BAD.includes(flat(w).replace(/[^a-z]/g, '')) ? '🍔' : w);
      // Lettres séparées : « m e r d e »
      const glued = flat(t).replace(/[^a-z]/g, '');
      if (/(?:^|\s)\S(?:[\s._-]+\S){2,}/.test(t) && BAD.some(b => b.length > 3 && glued.includes(b))) t = '🍔🍔🍔';
    }
    return t;
  }
  // Mots normaux dans une question, à ne filtrer que dans les messages
  const MILD = ['grosse', 'moche', 'chatte', 'bouffon', 'creve', 'cul'];
  const rude = text => (String(text || '').match(/[\p{L}\p{N}@$!-]+/gu) || []).filter(w => BAD.includes(flat(w)) && !MILD.includes(flat(w)));
  return { title, clean, rude };
})();
