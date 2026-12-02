// Faire-part et invitations : mariage, naissance, baptême, décès, remerciements. Textes d'exemple à remplacer.
export function FAIREPART_BUILDER({ T, R, E, I, doc, BLUE, NAVY, SKY, ORANGE, INK, WHITE }) {
  const GOLD = '#b8923a', CREAM = '#fbf6ea', ROSE = '#f4d9d9', DEEP = '#123c2d';
  const frame = (x, y, w, h, color, sw = 3) => R({ x, y, w, h, fill: '', stroke: color, strokeW: sw });
  const cat = 'Faire-part';

  return [
    {
      cat, id: 'fp-mariage', label: 'Faire-part de mariage', w: 1080, h: 1500,
      build: () => doc(1080, 1500, CREAM, [
        frame(50, 50, 980, 1400, GOLD, 4), frame(74, 74, 932, 1352, GOLD, 1.5),
        I('heart', { x: 480, y: 150, w: 120, h: 120, color: GOLD, sw: 1.3 }),
        T('Ont la joie de vous annoncer\nleur mariage', { x: 120, y: 330, w: 840, size: 46, weight: 400, color: '#6b5a2e', align: 'center', lh: 1.3, font: 'Playfair Display' }),
        T('Aminata\n&\nIbrahim', { x: 120, y: 470, w: 840, size: 150, weight: 400, color: DEEP, align: 'center', lh: 1.05, font: 'Pacifico' }),
        R({ x: 440, y: 1000, w: 200, h: 3, fill: GOLD }),
        T('Samedi 20 décembre 2026\nà 16 heures', { x: 120, y: 1050, w: 840, size: 56, weight: 700, color: INK, align: 'center', lh: 1.3, font: 'Playfair Display' }),
        T('Salle des fêtes, Quartier Plateau\nNiamey', { x: 120, y: 1230, w: 840, size: 44, weight: 400, color: '#6b5a2e', align: 'center', lh: 1.35 }),
      ]),
    },
    {
      cat, id: 'fp-invit-mariage', label: 'Invitation de mariage (couleurs)', w: 1080, h: 1500,
      build: () => doc(1080, 1500, DEEP, [
        E({ x: -260, y: -300, w: 900, h: 900, fill: '#0f5a3f' }), E({ x: 620, y: 1000, w: 800, h: 800, fill: '#0f5a3f' }),
        R({ x: 90, y: 90, w: 900, h: 1320, fill: WHITE, radius: 450 }),
        T('VOUS ÊTES INVITÉS AU MARIAGE DE', { x: 180, y: 360, w: 720, size: 32, weight: 700, color: GOLD, align: 'center', font: 'Montserrat' }),
        T('Fatima\net\nMoussa', { x: 180, y: 440, w: 720, size: 130, weight: 400, color: DEEP, align: 'center', lh: 1.05, font: 'Pacifico' }),
        R({ x: 440, y: 970, w: 200, h: 4, fill: ORANGE }),
        T('Dimanche 11 janvier 2027', { x: 180, y: 1020, w: 720, size: 50, weight: 700, color: INK, align: 'center', font: 'Playfair Display' }),
        T('Cérémonie à 11 h, réception à 14 h\nHôtel Gaweye, Niamey', { x: 180, y: 1110, w: 720, size: 38, weight: 400, color: '#4b5563', align: 'center', lh: 1.4 }),
        T('Réponse souhaitée : +227 00 00 00 00', { x: 180, y: 1260, w: 720, size: 32, weight: 700, color: DEEP, align: 'center' }),
      ]),
    },
    {
      cat, id: 'fp-savedate', label: 'Réservez la date', w: 1080, h: 1080,
      build: () => doc(1080, 1080, ROSE, [
        frame(60, 60, 960, 960, '#8a4b4b', 3),
        T('RÉSERVEZ LA DATE', { x: 120, y: 200, w: 840, size: 46, weight: 700, color: '#8a4b4b', align: 'center', font: 'Montserrat' }),
        T('20.12.26', { x: 120, y: 330, w: 840, size: 230, weight: 400, color: INK, align: 'center', font: 'Bebas Neue' }),
        T('Aminata et Ibrahim se marient', { x: 120, y: 650, w: 840, size: 80, weight: 400, color: DEEP, align: 'center', font: 'Pacifico' }),
        T('L’invitation officielle suivra', { x: 120, y: 850, w: 840, size: 40, weight: 400, color: '#6b4040', align: 'center' }),
      ]),
    },
    {
      cat, id: 'fp-naissance', label: 'Faire-part de naissance', w: 1080, h: 1500,
      build: () => doc(1080, 1500, '#fff4f0', [
        E({ x: 170, y: 150, w: 740, h: 740, fill: '#ffe1d6' }), E({ x: 330, y: 310, w: 420, h: 420, fill: WHITE }),
        I('heart', { x: 440, y: 420, w: 200, h: 200, color: '#ff7aa8', sw: 1.4 }),
        T('Bienvenue au monde', { x: 60, y: 950, w: 960, size: 80, weight: 400, color: '#c2410c', align: 'center', font: 'Pacifico' }),
        T('Aminata', { x: 90, y: 1110, w: 900, size: 130, weight: 700, color: INK, align: 'center', font: 'Playfair Display' }),
        T('née le 12 novembre 2026\nfille de Fatima et Moussa Ibrahim', { x: 90, y: 1270, w: 900, size: 42, weight: 400, color: '#7c4a3a', align: 'center', lh: 1.4 }),
      ]),
    },
    {
      cat, id: 'fp-bapteme', label: 'Invitation au baptême', w: 1080, h: 1500,
      build: () => doc(1080, 1500, '#eaf4ff', [
        R({ x: 0, y: 0, w: 1080, h: 560, fill: '#cfe3fb' }), E({ x: 340, y: 140, w: 400, h: 400, fill: WHITE }),
        I('star', { x: 440, y: 240, w: 200, h: 200, color: GOLD, sw: 1.4 }),
        T('CÉRÉMONIE DU BAPTÊME', { x: 90, y: 640, w: 900, size: 42, weight: 700, color: BLUE, align: 'center', font: 'Montserrat' }),
        T('Mohamed\nAmine', { x: 90, y: 720, w: 900, size: 140, weight: 400, color: INK, align: 'center', lh: 1.05, font: 'Pacifico' }),
        R({ x: 440, y: 1060, w: 200, h: 4, fill: ORANGE }),
        T('Vendredi 9 janvier 2027, à 10 h\nChez la famille Ibrahim, Quartier Yantala', { x: 90, y: 1110, w: 900, size: 46, weight: 400, color: '#334155', align: 'center', lh: 1.4 }),
        T('Un repas sera servi après la cérémonie', { x: 90, y: 1300, w: 900, size: 36, weight: 700, color: BLUE, align: 'center' }),
      ]),
    },
    {
      cat, id: 'fp-deces', label: 'Faire-part de décès', w: 1080, h: 1500,
      build: () => doc(1080, 1500, '#f4f4f1', [
        frame(60, 60, 960, 1380, '#374151', 2),
        T('Inna lillahi wa inna ilayhi raji’un', { x: 120, y: 190, w: 840, size: 44, weight: 400, color: '#374151', align: 'center', font: 'Playfair Display' }),
        T('La famille a la profonde tristesse de vous annoncer le décès de', { x: 140, y: 330, w: 800, size: 40, weight: 400, color: '#4b5563', align: 'center', lh: 1.4 }),
        T('El Hadj Souley\nAbdou', { x: 120, y: 480, w: 840, size: 110, weight: 400, color: INK, align: 'center', lh: 1.1, font: 'Playfair Display' }),
        T('survenu le 28 novembre 2026, à l’âge de 74 ans', { x: 140, y: 810, w: 800, size: 40, weight: 400, color: '#4b5563', align: 'center', lh: 1.4 }),
        R({ x: 440, y: 940, w: 200, h: 3, fill: '#9ca3af' }),
        T('La prière aura lieu à la mosquée de\nQuartier Lazaret, Niamey, après la prière de Dhohr.\nLes condoléances sont reçues au domicile familial.', { x: 140, y: 990, w: 800, size: 38, weight: 400, color: INK, align: 'center', lh: 1.5 }),
        T('Que Dieu l’accueille en Son vaste paradis.', { x: 140, y: 1290, w: 800, size: 40, weight: 400, color: '#374151', align: 'center', font: 'Playfair Display' }),
      ]),
    },
    {
      cat, id: 'fp-merci', label: 'Remerciements', w: 1080, h: 1080,
      build: () => doc(1080, 1080, ORANGE, [
        E({ x: -200, y: -200, w: 640, h: 640, fill: '#ffb84d' }), E({ x: 700, y: 700, w: 600, h: 600, fill: '#ff7a00' }),
        T('Merci', { x: 90, y: 250, w: 900, size: 260, weight: 400, color: WHITE, align: 'center', font: 'Pacifico' }),
        T('Merci d’avoir partagé ce moment avec nous.\nVotre présence, vos prières et vos messages\nnous ont profondément touchés.', { x: 100, y: 580, w: 880, size: 38, weight: 400, color: NAVY, align: 'center', lh: 1.45 }),
        T('La famille Ibrahim', { x: 120, y: 930, w: 840, size: 56, weight: 700, color: NAVY, align: 'center', font: 'Playfair Display' }),
      ]),
    },
  ];
}
