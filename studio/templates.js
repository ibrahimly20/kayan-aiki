// Modèles prêts à modifier. Chaque modèle est construit par code : aucune image à télécharger.
import { makeLayer, newDoc } from './engine.js';

const BLUE = '#087443', NAVY = '#092d22', SKY = '#e6f3ec', ORANGE = '#f5a900', INK = '#111827', WHITE = '#ffffff';

const T = (text, o) => makeLayer('text', { text, ...o });
const R = (o) => makeLayer('shape', { kind: 'rect', ...o });
const E = (o) => makeLayer('shape', { kind: 'ellipse', ...o });
const I = (name, o) => makeLayer('icon', { name, ...o });

import { MORE_BUILDER } from './templates-more.js';
import { FAIREPART_BUILDER } from './templates-fairepart.js';
import { landingTemplate, kitItem } from './uikit.js';
import { reflow } from './layout.js';
const MORE = MORE_BUILDER({ T, R, E, I, doc, BLUE, NAVY, SKY, ORANGE, INK, WHITE });
const FAIREPART = FAIREPART_BUILDER({ T, R, E, I, doc, BLUE, NAVY, SKY, ORANGE, INK, WHITE });

function doc(w, h, bg, layers) { const d = newDoc(w, h, bg); d.layers = layers; return d; }

export const CATEGORIES = ['Commerce', 'Événements', 'Fêtes', 'Emploi et études', 'Professionnel', 'Faire-part', 'Réseaux sociaux', 'Web et interface'];

export const TEMPLATES = [
  {
    cat: 'Commerce', id: 'promo', label: 'Promotion', w: 1080, h: 1350,
    build: () => doc(1080, 1350, NAVY, [
      E({ x: 560, y: -240, w: 760, h: 760, fill: BLUE, fill2: '#2a9d68' }),
      E({ x: -200, y: 940, w: 560, h: 560, fill: '#0f2a7a' }),
      T('GRANDE VENTE', { x: 80, y: 120, w: 700, size: 40, weight: 700, color: ORANGE, font: 'Montserrat' }),
      T('Jusqu’à\n50 %\nde réduction', { x: 80, y: 190, w: 900, size: 124, weight: 800, color: WHITE, lh: 1.02 }),
      T('Sur toute la collection, du lundi au samedi. Quantités limitées.', { x: 80, y: 740, w: 700, size: 42, weight: 400, color: '#c4e2d2', lh: 1.3 }),
      R({ x: 80, y: 960, w: 520, h: 120, fill: ORANGE, radius: 60 }),
      T('Je commande', { x: 80, y: 990, w: 520, size: 52, weight: 700, color: NAVY, align: 'center' }),
      I('phone', { x: 80, y: 1176, w: 56, h: 56, color: WHITE }),
      T('+227 00 00 00 00', { x: 156, y: 1181, w: 600, size: 46, weight: 700, color: WHITE }),
    ]),
  },
  {
    cat: 'Événements', id: 'event', label: 'Affiche d’événement', w: 1240, h: 1754,
    build: () => doc(1240, 1754, WHITE, [
      R({ x: 0, y: 0, w: 1240, h: 1000, fill: BLUE, fill2: '#043f29' }),
      E({ x: 780, y: 480, w: 700, h: 700, fill: 'rgba(255,255,255,.1)' }),
      T('CONFÉRENCE', { x: 90, y: 110, w: 800, size: 46, weight: 700, color: '#b7dcc8', font: 'Montserrat' }),
      T('Entreprendre\nau Niger', { x: 90, y: 190, w: 1060, size: 190, weight: 800, color: WHITE, lh: 1, font: 'Bebas Neue' }),
      T('Rencontres, ateliers et conseils pour lancer votre activité.', { x: 90, y: 680, w: 800, size: 48, weight: 400, color: WHITE, lh: 1.3 }),
      I('calendar', { x: 90, y: 1110, w: 70, h: 70, color: BLUE }),
      T('Samedi 20 décembre\nà 9 h', { x: 190, y: 1105, w: 900, size: 60, weight: 700, color: INK, lh: 1.15 }),
      I('pin', { x: 90, y: 1350, w: 70, h: 70, color: BLUE }),
      T('Palais des congrès\nNiamey', { x: 190, y: 1345, w: 900, size: 60, weight: 700, color: INK, lh: 1.15 }),
      R({ x: 0, y: 1594, w: 1240, h: 160, fill: NAVY }),
      T('Entrée libre. Inscription au +227 00 00 00 00', { x: 90, y: 1640, w: 1060, size: 44, weight: 700, color: WHITE }),
    ]),
  },
  {
    cat: 'Professionnel', id: 'card', label: 'Carte de visite', w: 1050, h: 600,
    build: () => doc(1050, 600, WHITE, [
      R({ x: 0, y: 0, w: 400, h: 600, fill: BLUE, fill2: '#043f29' }),
      T('MA', { x: 0, y: 200, w: 400, size: 190, weight: 800, color: WHITE, align: 'center', font: 'Bebas Neue' }),
      T('Prénom Nom', { x: 460, y: 90, w: 540, size: 66, weight: 800, color: INK }),
      T('Fonction ou activité', { x: 460, y: 175, w: 540, size: 36, weight: 400, color: '#4b5563' }),
      R({ x: 460, y: 245, w: 90, h: 6, fill: ORANGE }),
      I('phone', { x: 460, y: 300, w: 44, h: 44, color: BLUE }),
      T('+227 00 00 00 00', { x: 525, y: 303, w: 480, size: 36, weight: 700, color: INK }),
      I('mail', { x: 460, y: 370, w: 44, h: 44, color: BLUE }),
      T('nom@exemple.com', { x: 525, y: 373, w: 480, size: 36, weight: 400, color: INK }),
      I('pin', { x: 460, y: 440, w: 44, h: 44, color: BLUE }),
      T('Niamey, Niger', { x: 525, y: 443, w: 480, size: 36, weight: 400, color: INK }),
    ]),
  },
  {
    cat: 'Commerce', id: 'offer', label: 'Offre du jour', w: 1080, h: 1080,
    build: () => doc(1080, 1080, SKY, [
      E({ x: 140, y: 140, w: 800, h: 800, fill: BLUE, fill2: '#043f29' }),
      T('OFFRE DU JOUR', { x: 140, y: 290, w: 800, size: 48, weight: 700, color: '#b7dcc8', align: 'center', font: 'Montserrat' }),
      T('-30 %', { x: 140, y: 360, w: 800, size: 250, weight: 800, color: WHITE, align: 'center', lh: 1 }),
      T('sur votre première commande', { x: 240, y: 660, w: 600, size: 48, weight: 400, color: WHITE, align: 'center', lh: 1.25 }),
      R({ x: 330, y: 880, w: 420, h: 100, fill: ORANGE, radius: 50 }),
      T('Profitez-en', { x: 330, y: 903, w: 420, size: 46, weight: 700, color: NAVY, align: 'center' }),
    ]),
  },
  {
    cat: 'Événements', id: 'invite', label: 'Invitation', w: 1080, h: 1350,
    build: () => doc(1080, 1350, '#fbf8f1', [
      R({ x: 50, y: 50, w: 980, h: 1250, fill: '', stroke: '#b08d3c', strokeW: 4 }),
      R({ x: 75, y: 75, w: 930, h: 1200, fill: '', stroke: '#b08d3c', strokeW: 1.5 }),
      T('Vous êtes invités', { x: 140, y: 250, w: 800, size: 54, weight: 400, color: '#7a6330', align: 'center', font: 'Playfair Display', italic: true }),
      T('Mariage de\nAïssa & Moussa', { x: 140, y: 380, w: 800, size: 110, weight: 700, color: INK, align: 'center', lh: 1.12, font: 'Playfair Display' }),
      R({ x: 480, y: 780, w: 120, h: 4, fill: '#b08d3c' }),
      T('Samedi 20 décembre 2026\nà 15 h', { x: 140, y: 840, w: 800, size: 54, weight: 400, color: INK, align: 'center', lh: 1.3, font: 'Playfair Display' }),
      T('Salle des fêtes, Niamey', { x: 140, y: 1040, w: 800, size: 46, weight: 400, color: '#7a6330', align: 'center', font: 'Playfair Display' }),
    ]),
  },
  {
    cat: 'Emploi et études', id: 'hiring', label: 'Recrutement', w: 1080, h: 1080,
    build: () => doc(1080, 1080, NAVY, [
      R({ x: 80, y: 80, w: 24, h: 330, fill: ORANGE }),
      T('NOUS\nRECRUTONS', { x: 140, y: 70, w: 860, size: 170, weight: 800, color: WHITE, lh: 0.98, font: 'Bebas Neue' }),
      T('Assistant(e) commercial(e)', { x: 80, y: 500, w: 920, size: 56, weight: 700, color: WHITE }),
      T('Niamey. CDI. Débutants acceptés.\nEnvoyez votre CV par WhatsApp.', { x: 80, y: 600, w: 920, size: 44, weight: 400, color: '#c4e2d2', lh: 1.35 }),
      R({ x: 80, y: 860, w: 560, h: 110, fill: BLUE, radius: 55 }),
      I('message', { x: 120, y: 886, w: 58, h: 58, color: WHITE }),
      T('+227 00 00 00 00', { x: 200, y: 890, w: 440, size: 44, weight: 700, color: WHITE }),
    ]),
  },
  {
    cat: 'Réseaux sociaux', id: 'quote', label: 'Citation', w: 1080, h: 1920,
    build: () => doc(1080, 1920, BLUE, [
      R({ x: 0, y: 0, w: 1080, h: 1920, fill: '#0c9a5c', fill2: '#043f29' }),
      T('“', { x: 90, y: 330, w: 300, size: 420, weight: 800, color: 'rgba(255,255,255,.25)', font: 'Playfair Display' }),
      T('La réussite appartient à ceux qui commencent aujourd’hui.', { x: 90, y: 640, w: 900, size: 100, weight: 700, color: WHITE, lh: 1.15, font: 'Playfair Display' }),
      R({ x: 90, y: 1260, w: 120, h: 6, fill: ORANGE }),
      T('Votre nom', { x: 90, y: 1310, w: 900, size: 52, weight: 700, color: WHITE }),
    ]),
  },
  {
    cat: 'Commerce', id: 'menu', label: 'Tarifs ou menu', w: 874, h: 1240,
    build: () => {
      const rows = [['Prestation simple', '5 000'], ['Prestation standard', '10 000'], ['Prestation complète', '20 000'], ['Livraison', '1 000']];
      const L = [
        R({ x: 0, y: 0, w: 874, h: 300, fill: BLUE, fill2: '#043f29' }),
        T('Nos tarifs', { x: 70, y: 90, w: 740, size: 120, weight: 800, color: WHITE, font: 'Bebas Neue' }),
        T('Prix en FCFA, valables jusqu’à fin décembre.', { x: 70, y: 220, w: 740, size: 32, weight: 400, color: '#cfe8da' }),
      ];
      rows.forEach(([a, b], i) => {
        const y = 380 + i * 150;
        L.push(T(a, { x: 70, y, w: 520, size: 44, weight: 700, color: INK }));
        L.push(T('Description courte de la prestation.', { x: 70, y: y + 58, w: 520, size: 28, weight: 400, color: '#6b7280' }));
        L.push(T(`${b} F`, { x: 540, y: y + 14, w: 264, size: 44, weight: 800, color: BLUE, align: 'right' }));
        L.push(R({ x: 70, y: y + 110, w: 734, h: 2, fill: '#e5e7eb' }));
      });
      L.push(R({ x: 70, y: 1040, w: 734, h: 120, fill: SKY, radius: 20 }));
      L.push(T('Commandes : +227 00 00 00 00', { x: 70, y: 1078, w: 734, size: 42, weight: 700, color: BLUE, align: 'center' }));
      return doc(874, 1240, WHITE, L);
    },
  },
  ...MORE,
  ...FAIREPART,
  {
    cat: 'Web et interface', id: 'web-landing', label: 'Page d’accueil web', w: 1440, h: 1000,
    build: () => { const d = doc(1440, 1000, WHITE, landingTemplate()); const r = d.layers[0]; r.x = 120; r.y = 0; reflow(d); return d; },
  },
  {
    cat: 'Web et interface', id: 'web-login', label: 'Écran de connexion mobile', w: 390, h: 844,
    build: () => {
      const d = doc(390, 844, '#f7f8f3', []);
      const card = kitItem('login').build(0, 0); card[0].x = 20; card[0].y = 120; d.layers.push(...card);
      card.forEach((l) => { if (l.type === 'shape' && l.tag === 'input') l.w = 262; });
      d.layers.forEach((l) => { if (l.type === 'text' && !l.autoW && l.w > 300) l.w = 262; });
      reflow(d); return d;
    },
  },
  {
    cat: 'Web et interface', id: 'web-kit', label: 'Planche de composants', w: 1440, h: 1000,
    build: () => {
      const d = doc(1440, 1000, '#f7f8f3', []); let x = 60, y = 60;
      for (const id of ['btn-primary', 'btn-accent', 'btn-outline', 'btn-pill']) { const t = kitItem(id).build(x, y); d.layers.push(...t); x += 280; }
      x = 60; y = 160; for (const id of ['card-product', 'card-stat', 'card-profile', 'card-price']) { const t = kitItem(id).build(x, y); d.layers.push(...t); x += 330; }
      const f = kitItem('field').build(60, 600); d.layers.push(...f); d.layers.push(...kitItem('tabs').build(460, 600));
      reflow(d); return d;
    },
  },
  {
    cat: 'Vierge', id: 'blank', label: 'Page vierge', w: 1080, h: 1080,
    build: () => newDoc(1080, 1080, WHITE),
  },
];
