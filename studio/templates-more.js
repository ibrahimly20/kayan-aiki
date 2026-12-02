// Modèles supplémentaires, classés par catégorie. Textes d'exemple à remplacer.
export function MORE_BUILDER({ T, R, E, I, doc, BLUE, NAVY, SKY, ORANGE, INK, WHITE }) {
  const GOLD = '#c9a24a', CREAM = '#fbf6ea', PLUM = '#3b1a5a', TEAL = '#0b5d6b', SAND = '#f6efe3', RED = '#e11d48';
  const PHONE = '+227 00 00 00 00';
  const pill = (x, y, w, h, color, label, tc, size = 44) => [R({ x, y, w, h, fill: color, radius: h / 2 }), T(label, { x, y: y + (h - size * 1.15) / 2, w, size, weight: 700, color: tc, align: 'center' })];
  const contact = (x, y, w, color = WHITE, size = 44) => [I('phone', { x, y: y - 4, w: size * 1.2, h: size * 1.2, color }), T(PHONE, { x: x + size * 1.6, y, w: w - size * 1.6, size, weight: 700, color })];

  return [
    // ---------- Commerce ----------
    {
      cat: 'Commerce', id: 'opening', label: 'Ouverture de boutique', w: 1080, h: 1350,
      build: () => doc(1080, 1350, ORANGE, [
        E({ x: -260, y: -260, w: 720, h: 720, fill: '#ffa64d' }),
        E({ x: 640, y: 880, w: 700, h: 700, fill: '#ff7a00' }),
        T('GRANDE OUVERTURE', { x: 80, y: 130, w: 920, size: 46, weight: 700, color: NAVY, font: 'Montserrat' }),
        T('Notre boutique\nouvre ses portes', { x: 80, y: 210, w: 920, size: 120, weight: 800, color: WHITE, lh: 1.04 }),
        R({ x: 80, y: 600, w: 120, h: 8, fill: NAVY }),
        T('Samedi 20 décembre, dès 9 h\nQuartier Plateau, Niamey', { x: 80, y: 650, w: 920, size: 52, weight: 700, color: NAVY, lh: 1.3 }),
        T('Réductions d’ouverture, cadeaux et rafraîchissements offerts.', { x: 80, y: 860, w: 700, size: 44, weight: 400, color: WHITE, lh: 1.3 }),
        ...pill(80, 1110, 560, 110, NAVY, 'Venez nombreux', WHITE, 50),
        ...contact(80, 1270, 800, NAVY, 40),
      ]),
    },
    {
      cat: 'Commerce', id: 'collection', label: 'Nouvelle collection', w: 1080, h: 1080,
      build: () => doc(1080, 1080, CREAM, [
        R({ x: 60, y: 60, w: 960, h: 960, fill: '', stroke: INK, strokeW: 3 }),
        T('NOUVEAUTÉ', { x: 120, y: 150, w: 840, size: 40, weight: 700, color: '#8a6d1f', align: 'center', font: 'Montserrat' }),
        T('Nouvelle\ncollection', { x: 120, y: 240, w: 840, size: 150, weight: 700, color: INK, align: 'center', lh: 1.02, font: 'Playfair Display' }),
        R({ x: 480, y: 600, w: 120, h: 4, fill: GOLD }),
        T('Tissus, tenues et accessoires choisis avec soin.', { x: 190, y: 650, w: 700, size: 46, weight: 400, color: '#4b4538', align: 'center', lh: 1.3, font: 'Playfair Display' }),
        ...pill(300, 840, 480, 100, INK, 'Découvrir', WHITE, 44),
      ]),
    },
    {
      cat: 'Commerce', id: 'delivery', label: 'Livraison à domicile', w: 1080, h: 1080,
      build: () => doc(1080, 1080, BLUE, [
        E({ x: 560, y: 520, w: 760, h: 760, fill: '#2a9d68' }),
        T('LIVRAISON', { x: 80, y: 110, w: 900, size: 190, weight: 800, color: WHITE, font: 'Bebas Neue' }),
        T('à domicile', { x: 80, y: 270, w: 900, size: 130, weight: 400, color: '#b7dcc8', font: 'Pacifico' }),
        T('Commandez par WhatsApp, recevez chez vous le jour même à Niamey.', { x: 80, y: 520, w: 700, size: 52, weight: 400, color: WHITE, lh: 1.3 }),
        ...pill(80, 780, 640, 120, ORANGE, 'Je commande', NAVY, 52),
        ...contact(80, 960, 800, WHITE, 46),
      ]),
    },
    {
      cat: 'Commerce', id: 'sale', label: 'Soldes', w: 1200, h: 630,
      build: () => doc(1200, 630, RED, [
        E({ x: 760, y: -140, w: 640, h: 640, fill: '#be123c' }),
        T('SOLDES', { x: 70, y: 60, w: 700, size: 220, weight: 800, color: WHITE, font: 'Bebas Neue' }),
        T('Jusqu’à -70 %', { x: 70, y: 340, w: 760, size: 90, weight: 800, color: '#ffe08a' }),
        T('Du 1er au 15 janvier. Dans toutes nos boutiques.', { x: 70, y: 470, w: 760, size: 40, weight: 400, color: WHITE }),
        T('-70%', { x: 830, y: 170, w: 340, size: 140, weight: 800, color: WHITE, align: 'center', font: 'Bebas Neue' }),
      ]),
    },
    {
      cat: 'Commerce', id: 'flash', label: 'Vente flash (story)', w: 1080, h: 1920,
      build: () => doc(1080, 1920, NAVY, [
        E({ x: 140, y: 360, w: 800, h: 800, fill: BLUE, fill2: '#2a9d68' }),
        T('VENTE FLASH', { x: 80, y: 150, w: 920, size: 80, weight: 800, color: ORANGE, align: 'center', font: 'Montserrat' }),
        T('-40 %', { x: 140, y: 600, w: 800, size: 250, weight: 800, color: WHITE, align: 'center', lh: 1 }),
        T('aujourd’hui seulement', { x: 140, y: 920, w: 800, size: 54, weight: 400, color: '#cfe8da', align: 'center' }),
        T('Sur une sélection de produits.\nStock limité.', { x: 140, y: 1280, w: 800, size: 56, weight: 700, color: WHITE, align: 'center', lh: 1.3 }),
        ...pill(240, 1560, 600, 120, ORANGE, 'Commander', NAVY, 54),
        T(PHONE, { x: 140, y: 1740, w: 800, size: 50, weight: 700, color: WHITE, align: 'center' }),
      ]),
    },
    {
      cat: 'Commerce', id: 'restaurant', label: 'Menu du jour', w: 874, h: 1240,
      build: () => {
        const L = [
          R({ x: 0, y: 0, w: 874, h: 1240, fill: '#1f1a14' }),
          R({ x: 40, y: 40, w: 794, h: 1160, fill: '', stroke: GOLD, strokeW: 2 }),
          T('Menu du jour', { x: 80, y: 110, w: 714, size: 96, weight: 400, color: GOLD, align: 'center', font: 'Playfair Display', italic: true }),
          T('Restaurant Le Sahel', { x: 80, y: 235, w: 714, size: 32, weight: 400, color: '#e8dcc0', align: 'center', font: 'Montserrat' }),
        ];
        [['Entrées', 'Salade fraîche, brochettes', '2 000'], ['Plat', 'Riz sauce arachide, poulet', '3 500'], ['Poisson', 'Capitaine grillé, attiéké', '5 000'], ['Dessert', 'Fruits de saison', '1 500']].forEach(([a, b, c], i) => {
          const y = 360 + i * 170;
          L.push(T(a, { x: 90, y, w: 460, size: 42, weight: 700, color: WHITE, font: 'Playfair Display' }));
          L.push(T(b, { x: 90, y: y + 62, w: 520, size: 28, weight: 400, color: '#cdbf9c' }));
          L.push(T(`${c} F`, { x: 580, y: y + 6, w: 204, size: 40, weight: 700, color: GOLD, align: 'right' }));
          L.push(R({ x: 90, y: y + 125, w: 694, h: 1.5, fill: '#4a4033' }));
        });
        L.push(T('Réservations : ' + PHONE, { x: 80, y: 1090, w: 714, size: 34, weight: 700, color: WHITE, align: 'center' }));
        return doc(874, 1240, '#1f1a14', L);
      },
    },
    {
      cat: 'Commerce', id: 'pricelist', label: 'Liste de services', w: 1080, h: 1350,
      build: () => {
        const L = [
          R({ x: 0, y: 0, w: 1080, h: 330, fill: TEAL }),
          T('Salon de coiffure', { x: 80, y: 80, w: 920, size: 54, weight: 700, color: '#bfe6ec', font: 'Montserrat' }),
          T('Nos prestations', { x: 80, y: 160, w: 920, size: 96, weight: 800, color: WHITE }),
        ];
        [['Tresses simples', '5 000'], ['Tresses avec mèches', '10 000'], ['Brushing', '3 000'], ['Soins du cheveu', '7 000'], ['Coiffure de mariée', '25 000']].forEach(([a, b], i) => {
          const y = 410 + i * 140;
          L.push(T(a, { x: 80, y, w: 640, size: 50, weight: 700, color: INK }));
          L.push(T(`${b} F`, { x: 700, y, w: 300, size: 50, weight: 800, color: TEAL, align: 'right' }));
          L.push(R({ x: 80, y: y + 88, w: 920, h: 2, fill: '#d6e4e7' }));
        });
        L.push(...pill(80, 1170, 920, 110, TEAL, `Rendez-vous : ${PHONE}`, WHITE, 44));
        return doc(1080, 1350, WHITE, L);
      },
    },

    // ---------- Événements ----------
    {
      cat: 'Événements', id: 'birthday', label: 'Anniversaire', w: 1080, h: 1350,
      build: () => doc(1080, 1350, '#fff3e0', [
        E({ x: -140, y: -140, w: 440, h: 440, fill: '#ffb74d' }), E({ x: 800, y: 140, w: 360, h: 360, fill: '#f5a900' }),
        E({ x: 700, y: 1000, w: 520, h: 520, fill: '#7c3aed' }), E({ x: -120, y: 1050, w: 360, h: 360, fill: '#087443' }),
        T('Joyeux', { x: 80, y: 280, w: 920, size: 110, weight: 400, color: '#7c3aed', align: 'center', font: 'Pacifico' }),
        T('ANNIVERSAIRE', { x: 80, y: 430, w: 920, size: 130, weight: 800, color: INK, align: 'center', font: 'Bebas Neue' }),
        T('Fatima\nfête ses 25 ans', { x: 80, y: 600, w: 920, size: 90, weight: 800, color: '#ff6a00', align: 'center', lh: 1.1 }),
        T('Samedi 20 décembre à 18 h\nChez Fatima, Niamey', { x: 80, y: 880, w: 920, size: 50, weight: 700, color: INK, align: 'center', lh: 1.35 }),
      ]),
    },
    {
      cat: 'Événements', id: 'party', label: 'Soirée ou concert', w: 1240, h: 1754,
      build: () => doc(1240, 1754, '#0b0b1a', [
        E({ x: -300, y: -200, w: 1000, h: 1000, fill: '#5b21b6' }), E({ x: 600, y: 700, w: 900, h: 900, fill: '#087443' }),
        R({ x: 0, y: 0, w: 1240, h: 1754, fill: 'rgba(11,11,26,.55)' }),
        T('EN DIRECT', { x: 90, y: 130, w: 900, size: 52, weight: 700, color: ORANGE, font: 'Montserrat' }),
        T('NUIT\nÉLECTRIQUE', { x: 90, y: 220, w: 1100, size: 300, weight: 800, color: WHITE, lh: 0.92, font: 'Bebas Neue' }),
        T('Avec DJ Sahel et invités surprise', { x: 90, y: 900, w: 900, size: 58, weight: 400, color: '#d9ccff' }),
        R({ x: 90, y: 1060, w: 1060, h: 4, fill: ORANGE }),
        T('Samedi 27 décembre\n21 h, Hôtel Gaweye', { x: 90, y: 1110, w: 1000, size: 76, weight: 700, color: WHITE, lh: 1.2 }),
        T('Entrée : 3 000 F. Réservations : ' + PHONE, { x: 90, y: 1520, w: 1060, size: 48, weight: 700, color: ORANGE }),
      ]),
    },
    {
      cat: 'Événements', id: 'baby', label: 'Naissance ou baptême', w: 1080, h: 1350,
      build: () => doc(1080, 1350, '#eaf4ff', [
        E({ x: 140, y: 120, w: 800, h: 800, fill: '#d6e8ff' }), E({ x: 300, y: 280, w: 480, h: 480, fill: WHITE }),
        I('heart', { x: 440, y: 420, w: 200, h: 200, color: '#ff7aa8', sw: 1.4 }),
        T('Bienvenue', { x: 80, y: 960, w: 920, size: 130, weight: 400, color: BLUE, align: 'center', font: 'Pacifico' }),
        T('Aminata', { x: 80, y: 1120, w: 920, size: 110, weight: 700, color: INK, align: 'center', font: 'Playfair Display' }),
        T('née le 12 novembre 2026', { x: 80, y: 1250, w: 920, size: 42, weight: 400, color: '#5b6b85', align: 'center' }),
      ]),
    },
    {
      cat: 'Événements', id: 'sport', label: 'Tournoi sportif', w: 1080, h: 1080,
      build: () => doc(1080, 1080, '#0d3b1f', [
        R({ x: 0, y: 700, w: 1080, h: 380, fill: '#14532d' }), R({ x: 520, y: 700, w: 40, h: 380, fill: '#1c6b3a' }),
        E({ x: 340, y: 760, w: 400, h: 400, fill: '', stroke: '#1c6b3a', strokeW: 10 }),
        T('TOURNOI', { x: 80, y: 100, w: 920, size: 260, weight: 800, color: WHITE, font: 'Bebas Neue' }),
        T('DE FOOTBALL', { x: 80, y: 340, w: 920, size: 130, weight: 800, color: ORANGE, font: 'Bebas Neue' }),
        T('16 équipes, un seul vainqueur. Inscriptions ouvertes.', { x: 80, y: 520, w: 800, size: 46, weight: 400, color: '#d1fae5', lh: 1.3 }),
        T('Stade municipal, 10 janvier. ' + PHONE, { x: 80, y: 900, w: 920, size: 46, weight: 700, color: WHITE }),
      ]),
    },
    {
      cat: 'Événements', id: 'meeting', label: 'Réunion ou assemblée', w: 1200, h: 630,
      build: () => doc(1200, 630, WHITE, [
        R({ x: 0, y: 0, w: 380, h: 630, fill: NAVY }), I('calendar', { x: 110, y: 200, w: 160, h: 160, color: WHITE, sw: 1.3 }),
        T('ASSEMBLÉE\nGÉNÉRALE', { x: 440, y: 90, w: 720, size: 130, weight: 800, color: NAVY, lh: 0.95, font: 'Bebas Neue' }),
        T('Tous les membres sont invités à participer et à voter.', { x: 440, y: 340, w: 700, size: 38, weight: 400, color: '#4b5563', lh: 1.3 }),
        R({ x: 440, y: 450, w: 700, h: 3, fill: BLUE }),
        T('Dimanche 14 décembre, 10 h. Salle polyvalente.', { x: 440, y: 480, w: 720, size: 36, weight: 700, color: INK }),
      ]),
    },

    // ---------- Fêtes ----------
    {
      cat: 'Fêtes', id: 'tabaski', label: 'Tabaski', w: 1080, h: 1350,
      build: () => doc(1080, 1350, '#0b3b2e', [
        E({ x: 600, y: -160, w: 700, h: 700, fill: '#0f4d3b' }), E({ x: 760, y: 120, w: 160, h: 160, fill: GOLD }), E({ x: 820, y: 100, w: 160, h: 160, fill: '#0f4d3b' }),
        T('Tabaski', { x: 80, y: 360, w: 920, size: 210, weight: 400, color: GOLD, align: 'center', font: 'Lobster' }),
        T('Moubarak', { x: 80, y: 600, w: 920, size: 150, weight: 700, color: WHITE, align: 'center', font: 'Playfair Display' }),
        R({ x: 460, y: 840, w: 160, h: 4, fill: GOLD }),
        T('Que cette fête apporte paix, santé\net joie à votre famille.', { x: 80, y: 900, w: 920, size: 52, weight: 400, color: '#d4efe4', align: 'center', lh: 1.35 }),
        T('Famille Issaka', { x: 80, y: 1180, w: 920, size: 50, weight: 700, color: GOLD, align: 'center' }),
      ]),
    },
    {
      cat: 'Fêtes', id: 'ramadan', label: 'Ramadan', w: 1080, h: 1080,
      build: () => doc(1080, 1080, '#1b1464', [
        E({ x: 520, y: 80, w: 460, h: 460, fill: '#f6d36b' }), E({ x: 620, y: 40, w: 460, h: 460, fill: '#1b1464' }),
        E({ x: 140, y: 160, w: 40, h: 40, fill: '#f6d36b' }), E({ x: 300, y: 90, w: 24, h: 24, fill: WHITE }), E({ x: 220, y: 300, w: 20, h: 20, fill: '#f6d36b' }),
        T('Ramadan', { x: 80, y: 520, w: 920, size: 190, weight: 400, color: '#f6d36b', align: 'center', font: 'Lobster' }),
        T('Karim', { x: 80, y: 740, w: 920, size: 140, weight: 700, color: WHITE, align: 'center', font: 'Playfair Display' }),
        T('Excellent mois de piété et de partage.', { x: 80, y: 940, w: 920, size: 46, weight: 400, color: '#c7c3ee', align: 'center' }),
      ]),
    },
    {
      cat: 'Fêtes', id: 'eid', label: 'Aïd Moubarak (story)', w: 1080, h: 1920,
      build: () => doc(1080, 1920, TEAL, [
        E({ x: -300, y: 1200, w: 900, h: 900, fill: '#0e6f80' }), E({ x: 640, y: -200, w: 700, h: 700, fill: '#0e6f80' }),
        T('Aïd', { x: 80, y: 560, w: 920, size: 260, weight: 400, color: '#ffe08a', align: 'center', font: 'Lobster' }),
        T('Moubarak', { x: 80, y: 860, w: 920, size: 190, weight: 700, color: WHITE, align: 'center', font: 'Playfair Display' }),
        R({ x: 440, y: 1150, w: 200, h: 5, fill: '#ffe08a' }),
        T('Que Dieu accepte nos prières\net comble vos foyers de bonheur.', { x: 120, y: 1220, w: 840, size: 54, weight: 400, color: '#d2eef2', align: 'center', lh: 1.35 }),
      ]),
    },
    {
      cat: 'Fêtes', id: 'newyear', label: 'Bonne année', w: 1080, h: 1080,
      build: () => doc(1080, 1080, '#0a1033', [
        E({ x: 60, y: 60, w: 960, h: 960, fill: '', stroke: GOLD, strokeW: 3 }),
        T('2027', { x: 80, y: 220, w: 920, size: 360, weight: 800, color: GOLD, align: 'center', font: 'Bebas Neue' }),
        T('Bonne année', { x: 80, y: 640, w: 920, size: 140, weight: 400, color: WHITE, align: 'center', font: 'Pacifico' }),
        T('Santé, réussite et bonheur pour tous.', { x: 80, y: 850, w: 920, size: 46, weight: 400, color: '#c9d1ff', align: 'center' }),
      ]),
    },
    {
      cat: 'Fêtes', id: 'independence', label: 'Fête nationale (3 août)', w: 1080, h: 1350,
      build: () => doc(1080, 1350, WHITE, [
        R({ x: 0, y: 0, w: 1080, h: 360, fill: '#e05206' }), R({ x: 0, y: 990, w: 1080, h: 360, fill: '#0db02b' }),
        E({ x: 440, y: 520, w: 200, h: 200, fill: '#e05206' }),
        T('3 AOÛT', { x: 80, y: 120, w: 920, size: 220, weight: 800, color: WHITE, align: 'center', font: 'Bebas Neue' }),
        T('Fête de l’indépendance', { x: 80, y: 760, w: 920, size: 80, weight: 700, color: INK, align: 'center', font: 'Playfair Display' }),
        T('Vive le Niger, uni dans la paix\net le travail.', { x: 80, y: 1050, w: 920, size: 56, weight: 700, color: WHITE, align: 'center', lh: 1.3 }),
      ]),
    },

    // ---------- Emploi et études ----------
    {
      cat: 'Emploi et études', id: 'job', label: 'Offre d’emploi', w: 1240, h: 1754,
      build: () => doc(1240, 1754, WHITE, [
        R({ x: 0, y: 0, w: 1240, h: 520, fill: BLUE, fill2: '#043f29' }),
        T('NOUS RECRUTONS', { x: 90, y: 110, w: 1000, size: 56, weight: 700, color: '#b7dcc8', font: 'Montserrat' }),
        T('Chargé(e) de clientèle', { x: 90, y: 200, w: 1060, size: 130, weight: 800, color: WHITE, lh: 1.02 }),
        T('Missions', { x: 90, y: 640, w: 500, size: 56, weight: 800, color: BLUE }),
        T('Accueillir et conseiller les clients\nSuivre les commandes et les paiements\nTenir le fichier clients à jour', { x: 90, y: 730, w: 1060, size: 46, weight: 400, color: INK, lh: 1.5 }),
        T('Profil recherché', { x: 90, y: 1040, w: 700, size: 56, weight: 800, color: BLUE }),
        T('Niveau BAC+2 minimum\nBonne maîtrise du français\nSens du contact et rigueur', { x: 90, y: 1130, w: 1060, size: 46, weight: 400, color: INK, lh: 1.5 }),
        R({ x: 0, y: 1500, w: 1240, h: 254, fill: NAVY }),
        T('Envoyez votre CV et votre lettre de motivation\npar WhatsApp au ' + PHONE, { x: 90, y: 1560, w: 1060, size: 46, weight: 700, color: WHITE, lh: 1.35 }),
      ]),
    },
    {
      cat: 'Emploi et études', id: 'tutoring', label: 'Cours particuliers', w: 1080, h: 1350,
      build: () => doc(1080, 1350, '#fff8e1', [
        R({ x: 0, y: 0, w: 1080, h: 120, fill: '#ffca28' }), E({ x: 640, y: 300, w: 560, h: 560, fill: '#ffecb3' }),
        T('COURS\nPARTICULIERS', { x: 80, y: 200, w: 920, size: 190, weight: 800, color: INK, lh: 0.95, font: 'Bebas Neue' }),
        T('Mathématiques, physique, français et anglais.\nDu collège à la terminale.', { x: 80, y: 650, w: 860, size: 52, weight: 400, color: '#4b4538', lh: 1.35 }),
        T('À domicile ou à distance', { x: 80, y: 880, w: 860, size: 52, weight: 700, color: INK }),
        T('Résultats garantis par un professeur expérimenté.', { x: 80, y: 970, w: 860, size: 40, weight: 400, color: '#4b4538' }),
        ...pill(80, 1130, 620, 120, INK, PHONE, '#ffca28', 52),
      ]),
    },
    {
      cat: 'Emploi et études', id: 'enrol', label: 'Inscriptions ouvertes', w: 1080, h: 1080,
      build: () => doc(1080, 1080, BLUE, [
        E({ x: -200, y: 700, w: 700, h: 700, fill: '#2a9d68' }), E({ x: 700, y: -180, w: 560, h: 560, fill: '#05583a' }),
        T('RENTRÉE 2026-2027', { x: 80, y: 120, w: 920, size: 48, weight: 700, color: '#b7dcc8', font: 'Montserrat' }),
        T('Inscriptions\nouvertes', { x: 80, y: 210, w: 920, size: 150, weight: 800, color: WHITE, lh: 1 }),
        T('Maternelle, primaire et collège.\nDossier à retirer au secrétariat.', { x: 80, y: 560, w: 860, size: 50, weight: 400, color: WHITE, lh: 1.35 }),
        ...pill(80, 800, 540, 110, ORANGE, 'Inscrivez-vous', NAVY, 48),
        T('École Les Pionniers. ' + PHONE, { x: 80, y: 960, w: 920, size: 40, weight: 700, color: WHITE }),
      ]),
    },
    {
      cat: 'Emploi et études', id: 'training', label: 'Formation professionnelle', w: 1200, h: 630,
      build: () => doc(1200, 630, '#0f172a', [
        E({ x: 760, y: -120, w: 620, h: 620, fill: '#087443' }), E({ x: 880, y: 260, w: 520, h: 520, fill: '#f5a900' }),
        T('FORMATION', { x: 70, y: 70, w: 700, size: 190, weight: 800, color: WHITE, font: 'Bebas Neue' }),
        T('Initiez-vous au marketing digital\net lancez votre activité en ligne.', { x: 70, y: 310, w: 720, size: 42, weight: 400, color: '#cbd5e1', lh: 1.35 }),
        T('3 semaines. Certificat remis. ' + PHONE, { x: 70, y: 500, w: 780, size: 36, weight: 700, color: '#ffb066' }),
      ]),
    },
    {
      cat: 'Emploi et études', id: 'cover', label: 'Page de garde de mémoire', w: 1240, h: 1754,
      build: () => doc(1240, 1754, WHITE, [
        R({ x: 60, y: 60, w: 1120, h: 1634, fill: '', stroke: NAVY, strokeW: 4 }),
        T('UNIVERSITÉ ABDOU MOUMOUNI\nFaculté des Sciences Économiques', { x: 120, y: 130, w: 1000, size: 42, weight: 700, color: NAVY, align: 'center', lh: 1.4 }),
        R({ x: 520, y: 330, w: 200, h: 4, fill: ORANGE }),
        T('MÉMOIRE DE FIN D’ÉTUDES', { x: 120, y: 460, w: 1000, size: 46, weight: 700, color: BLUE, align: 'center', font: 'Montserrat' }),
        T('Titre de votre mémoire\nen deux ou trois lignes', { x: 120, y: 600, w: 1000, size: 82, weight: 700, color: INK, align: 'center', lh: 1.2, font: 'Playfair Display' }),
        T('Présenté par : Prénom NOM', { x: 120, y: 1100, w: 1000, size: 44, weight: 700, color: INK, align: 'center' }),
        T('Sous la direction de : Pr Prénom NOM', { x: 120, y: 1180, w: 1000, size: 40, weight: 400, color: '#4b5563', align: 'center' }),
        T('Année universitaire 2026-2027', { x: 120, y: 1540, w: 1000, size: 40, weight: 700, color: NAVY, align: 'center' }),
      ]),
    },

    // ---------- Professionnel ----------
    {
      cat: 'Professionnel', id: 'card2', label: 'Carte de visite sombre', w: 1050, h: 600,
      build: () => doc(1050, 600, NAVY, [
        E({ x: 700, y: -160, w: 520, h: 520, fill: BLUE }),
        T('Prénom Nom', { x: 80, y: 90, w: 700, size: 76, weight: 800, color: WHITE }),
        T('Consultant en gestion', { x: 80, y: 190, w: 700, size: 38, weight: 400, color: '#9bd3b5' }),
        R({ x: 80, y: 270, w: 100, h: 6, fill: ORANGE }),
        I('phone', { x: 80, y: 340, w: 44, h: 44, color: '#9bd3b5' }), T(PHONE, { x: 145, y: 343, w: 600, size: 36, weight: 700, color: WHITE }),
        I('mail', { x: 80, y: 410, w: 44, h: 44, color: '#9bd3b5' }), T('nom@exemple.com', { x: 145, y: 413, w: 600, size: 36, weight: 400, color: WHITE }),
        I('globe', { x: 80, y: 480, w: 44, h: 44, color: '#9bd3b5' }), T('www.exemple.com', { x: 145, y: 483, w: 600, size: 36, weight: 400, color: WHITE }),
      ]),
    },
    {
      cat: 'Professionnel', id: 'card3', label: 'Carte de visite minimale', w: 1050, h: 600,
      build: () => doc(1050, 600, WHITE, [
        R({ x: 0, y: 0, w: 1050, h: 14, fill: BLUE }),
        T('Entreprise\nExemple', { x: 80, y: 90, w: 500, size: 80, weight: 800, color: BLUE, lh: 1, font: 'Montserrat' }),
        T('Prénom Nom', { x: 80, y: 350, w: 500, size: 44, weight: 700, color: INK }),
        T('Directeur commercial', { x: 80, y: 410, w: 500, size: 32, weight: 400, color: '#6b7280' }),
        T(PHONE + '\nnom@exemple.com\nNiamey, Niger', { x: 620, y: 320, w: 380, size: 32, weight: 400, color: INK, lh: 1.6, align: 'right' }),
      ]),
    },
    {
      cat: 'Professionnel', id: 'badge', label: 'Carte de membre', w: 1050, h: 600,
      build: () => doc(1050, 600, WHITE, [
        R({ x: 0, y: 0, w: 1050, h: 170, fill: BLUE, fill2: '#043f29' }),
        T('ASSOCIATION JEUNESSE ET AVENIR', { x: 50, y: 56, w: 950, size: 44, weight: 800, color: WHITE, font: 'Montserrat' }),
        R({ x: 50, y: 230, w: 240, h: 300, fill: '#e5e7eb', radius: 14 }), I('user', { x: 100, y: 300, w: 140, h: 140, color: '#9ca3af', sw: 1.2 }),
        T('CARTE DE MEMBRE', { x: 340, y: 220, w: 650, size: 30, weight: 700, color: BLUE, font: 'Montserrat' }),
        T('Prénom NOM', { x: 340, y: 275, w: 650, size: 62, weight: 800, color: INK }),
        T('N° 0001\nValable jusqu’au 31/12/2027', { x: 340, y: 380, w: 650, size: 34, weight: 400, color: '#4b5563', lh: 1.5 }),
      ]),
    },
    {
      cat: 'Professionnel', id: 'letterhead', label: 'En-tête de lettre', w: 1240, h: 1754,
      build: () => doc(1240, 1754, WHITE, [
        R({ x: 0, y: 0, w: 1240, h: 24, fill: BLUE }),
        T('Entreprise Exemple', { x: 90, y: 90, w: 700, size: 62, weight: 800, color: BLUE }),
        T('Conseil, formation et services', { x: 90, y: 170, w: 700, size: 32, weight: 400, color: '#6b7280' }),
        T('BP 1234, Niamey, Niger\n' + PHONE + '\ncontact@exemple.com', { x: 700, y: 90, w: 450, size: 28, weight: 400, color: '#4b5563', lh: 1.6, align: 'right' }),
        R({ x: 90, y: 290, w: 1060, h: 2, fill: '#d1d5db' }),
        T('Objet : ', { x: 90, y: 440, w: 1060, size: 36, weight: 700, color: INK }),
        T('Écrivez votre lettre ici.', { x: 90, y: 520, w: 1060, size: 34, weight: 400, color: '#9ca3af' }),
        R({ x: 90, y: 1620, w: 1060, h: 2, fill: '#d1d5db' }),
        T('RCCM NI-NIM-2026-A-00000 | NIF 00000/R', { x: 90, y: 1650, w: 1060, size: 24, weight: 400, color: '#9ca3af', align: 'center' }),
      ]),
    },
    {
      cat: 'Professionnel', id: 'certificate', label: 'Attestation ou certificat', w: 1754, h: 1240,
      build: () => doc(1754, 1240, '#fffdf7', [
        R({ x: 50, y: 50, w: 1654, h: 1140, fill: '', stroke: GOLD, strokeW: 6 }), R({ x: 80, y: 80, w: 1594, h: 1080, fill: '', stroke: GOLD, strokeW: 2 }),
        T('CERTIFICAT', { x: 140, y: 190, w: 1474, size: 130, weight: 700, color: NAVY, align: 'center', font: 'Playfair Display' }),
        T('de réussite', { x: 140, y: 350, w: 1474, size: 60, weight: 400, color: GOLD, align: 'center', font: 'Pacifico' }),
        T('Décerné à', { x: 140, y: 500, w: 1474, size: 40, weight: 400, color: '#6b7280', align: 'center' }),
        T('Prénom NOM', { x: 140, y: 570, w: 1474, size: 110, weight: 700, color: INK, align: 'center', font: 'Playfair Display', italic: true }),
        T('pour avoir suivi avec succès la formation en gestion de projet.', { x: 240, y: 750, w: 1274, size: 42, weight: 400, color: '#374151', align: 'center', lh: 1.4 }),
        R({ x: 240, y: 1020, w: 400, h: 2, fill: INK }), T('Le directeur', { x: 240, y: 1035, w: 400, size: 30, weight: 400, color: '#6b7280', align: 'center' }),
        R({ x: 1114, y: 1020, w: 400, h: 2, fill: INK }), T('Niamey, le 1er décembre 2026', { x: 1114, y: 1035, w: 400, size: 30, weight: 400, color: '#6b7280', align: 'center' }),
      ]),
    },

    // ---------- Réseaux sociaux ----------
    {
      cat: 'Réseaux sociaux', id: 'testimonial', label: 'Avis d’un client', w: 1080, h: 1080,
      build: () => doc(1080, 1080, SKY, [
        R({ x: 100, y: 120, w: 880, h: 840, fill: WHITE, radius: 40 }),
        T('“', { x: 160, y: 130, w: 300, size: 300, weight: 800, color: BLUE, font: 'Playfair Display' }),
        T('Un service rapide, sérieux et un résultat au-delà de mes attentes. Je recommande.', { x: 170, y: 400, w: 740, size: 58, weight: 700, color: INK, lh: 1.3 }),
        R({ x: 170, y: 780, w: 90, h: 6, fill: ORANGE }),
        T('Nom du client', { x: 170, y: 820, w: 740, size: 44, weight: 800, color: BLUE }),
        T('Entrepreneur, Niamey', { x: 170, y: 880, w: 740, size: 34, weight: 400, color: '#6b7280' }),
      ]),
    },
    {
      cat: 'Réseaux sociaux', id: 'announce', label: 'Annonce importante', w: 1080, h: 1080,
      build: () => doc(1080, 1080, RED, [
        E({ x: 600, y: 600, w: 700, h: 700, fill: '#be123c' }),
        I('info', { x: 80, y: 90, w: 110, h: 110, color: WHITE, sw: 1.6 }),
        T('INFORMATION', { x: 80, y: 250, w: 920, size: 150, weight: 800, color: WHITE, font: 'Bebas Neue' }),
        T('Nos bureaux seront fermés du 24 au 26 décembre. Reprise des activités le 27.', { x: 80, y: 470, w: 860, size: 62, weight: 700, color: WHITE, lh: 1.3 }),
        T('Merci de votre compréhension.', { x: 80, y: 860, w: 860, size: 44, weight: 400, color: '#ffd5de' }),
      ]),
    },
    {
      cat: 'Réseaux sociaux', id: 'fbcover', label: 'Couverture Facebook', w: 1640, h: 624,
      build: () => doc(1640, 624, BLUE, [
        E({ x: 1100, y: -200, w: 700, h: 700, fill: '#2a9d68' }), E({ x: 1300, y: 300, w: 500, h: 500, fill: '#05583a' }),
        T('Entreprise Exemple', { x: 90, y: 150, w: 1100, size: 96, weight: 800, color: WHITE }),
        T('Conseil, vente et livraison à Niamey', { x: 90, y: 300, w: 1000, size: 54, weight: 400, color: '#cfe8da' }),
        ...pill(90, 440, 520, 90, ORANGE, PHONE, NAVY, 42),
      ]),
    },
    {
      cat: 'Réseaux sociaux', id: 'thumb', label: 'Miniature vidéo', w: 1280, h: 720,
      build: () => doc(1280, 720, '#111827', [
        E({ x: 760, y: -140, w: 700, h: 700, fill: BLUE }), E({ x: 900, y: 300, w: 560, h: 560, fill: ORANGE }),
        T('COMMENT\nGAGNER DE\nL’ARGENT', { x: 60, y: 60, w: 900, size: 190, weight: 800, color: WHITE, lh: 0.95, font: 'Bebas Neue' }),
        R({ x: 60, y: 600, w: 560, h: 80, fill: ORANGE }),
        T('Méthode simple, étape par étape', { x: 60, y: 618, w: 560, size: 32, weight: 800, color: INK, align: 'center' }),
      ]),
    },
    {
      cat: 'Réseaux sociaux', id: 'poll', label: 'Question (story)', w: 1080, h: 1920,
      build: () => doc(1080, 1920, '#7c3aed', [
        E({ x: -200, y: -200, w: 700, h: 700, fill: '#6d28d9' }), E({ x: 700, y: 1300, w: 700, h: 700, fill: '#a78bfa' }),
        T('Question du jour', { x: 80, y: 300, w: 920, size: 60, weight: 700, color: '#ddd6fe', align: 'center', font: 'Montserrat' }),
        T('Quel produit voulez-vous voir en boutique ?', { x: 80, y: 480, w: 920, size: 110, weight: 800, color: WHITE, align: 'center', lh: 1.12 }),
        R({ x: 140, y: 1100, w: 800, h: 140, fill: WHITE, radius: 70 }), T('Votre réponse ici', { x: 140, y: 1145, w: 800, size: 48, weight: 400, color: '#9ca3af', align: 'center' }),
        T('Répondez en message privé', { x: 80, y: 1360, w: 920, size: 44, weight: 700, color: WHITE, align: 'center' }),
      ]),
    },
  ];
}
