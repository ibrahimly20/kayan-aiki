// Modèles intégrés. Chaque modèle est un document du Studio avec des champs {{nom}}.
import { makeLayer, newDoc } from '../studio/engine.js';

const G = '#087443', GD = '#05583a', Y = '#f5a900', INK = '#123c2d', SOFT = '#e6f3ec', MUTED = '#5b616d', W = '#ffffff', PAPER = '#f7f8f3';
const F = 'Plus Jakarta Sans';
const T = (text, o = {}) => makeLayer('text', { text, font: F, size: 24, weight: 400, color: INK, lh: 1.4, w: 400, h: 40, ...o });
const R = (o) => makeLayer('shape', { kind: 'rect', fill: G, ...o });
const stack = (o, ...kids) => {
  const f = makeLayer('shape', { kind: 'rect', fill: '', frame: true, name: 'Bloc', layout: { dir: 'col', gap: 14, pad: 0, align: 'start', justify: 'start', fit: 'hug' }, w: 100, h: 100, ...o });
  const out = [f]; for (const k of kids) { if (k.parent == null) k.parent = f.id; out.push(k); } return out;
};
const doc = (w, h, bg, layers) => { const d = newDoc(w, h, bg); d.layers = layers.flat(); return d; };
const title = (text, x, o = {}) => T(text, { size: 22, weight: 800, color: G, w: 360, needs: o.needs, ...o });

/* ---------- CV ---------- */
const cvSide = () => doc(1240, 1754, W, [
  R({ x: 0, y: 0, w: 410, h: 1754, fill: G }),
  stack({ x: 44, y: 70, w: 320 },
    T('{{nom}}', { size: 52, weight: 800, color: W, w: 320, lh: 1.08 }),
    T('{{titre}}', { size: 26, weight: 700, color: Y, w: 320 }),
    T('CONTACT', { size: 20, weight: 800, color: Y, w: 320 }),
    T('{{email}}\n{{tel}}\n{{ville}}', { size: 23, color: W, w: 320 }),
    T('COMPÉTENCES', { size: 20, weight: 800, color: Y, w: 320, needs: 'competences' }),
    T('{{competences}}', { size: 23, color: W, w: 320 }),
    T('LANGUES', { size: 20, weight: 800, color: Y, w: 320, needs: 'langues' }),
    T('{{langues}}', { size: 23, color: W, w: 320 })),
  stack({ x: 460, y: 80, w: 730 },
    T('PROFIL', { size: 24, weight: 800, color: G, w: 730, needs: 'resume' }), T('{{resume}}', { size: 24, w: 730 }),
    T('EXPÉRIENCE', { size: 24, weight: 800, color: G, w: 730, needs: 'experiences' }), T('{{experiences}}', { size: 24, w: 730 }),
    T('FORMATION', { size: 24, weight: 800, color: G, w: 730, needs: 'formations' }), T('{{formations}}', { size: 24, w: 730 })),
]);
const cvClassic = () => doc(1240, 1754, W, [
  stack({ x: 70, y: 70, w: 1100, layout: { dir: 'col', gap: 10, pad: 0, align: 'center', justify: 'start', fit: 'hug' } },
    T('{{nom}}', { size: 64, weight: 800, align: 'center', w: 1100 }), T('{{titre}}', { size: 30, weight: 700, color: G, align: 'center', w: 1100 }),
    T('{{email}}   ·   {{tel}}   ·   {{ville}}', { size: 22, color: MUTED, align: 'center', w: 1100 })),
  R({ x: 70, y: 290, w: 1100, h: 5, fill: Y }),
  stack({ x: 70, y: 330, w: 1100, layout: { dir: 'col', gap: 14, pad: 0, align: 'start', justify: 'start', fit: 'hug' } },
    T('PROFIL', { size: 24, weight: 800, color: G, w: 1100, needs: 'resume' }), T('{{resume}}', { w: 1100 }),
    T('EXPÉRIENCE', { size: 24, weight: 800, color: G, w: 1100, needs: 'experiences' }), T('{{experiences}}', { w: 1100 }),
    T('FORMATION', { size: 24, weight: 800, color: G, w: 1100, needs: 'formations' }), T('{{formations}}', { w: 1100 }),
    T('COMPÉTENCES', { size: 24, weight: 800, color: G, w: 1100, needs: 'competences' }), T('{{competences}}', { w: 1100 }),
    T('LANGUES', { size: 24, weight: 800, color: G, w: 1100, needs: 'langues' }), T('{{langues}}', { w: 1100 })),
]);
const cvBand = () => doc(1240, 1754, PAPER, [
  R({ x: 0, y: 0, w: 1240, h: 300, fill: INK }), R({ x: 0, y: 300, w: 1240, h: 10, fill: Y }),
  stack({ x: 70, y: 80, w: 700 }, T('{{nom}}', { size: 60, weight: 800, color: W, w: 700, lh: 1.08 }), T('{{titre}}', { size: 28, weight: 700, color: Y, w: 700 })),
  stack({ x: 800, y: 90, w: 380 }, T('{{email}}\n{{tel}}\n{{ville}}', { size: 22, color: W, w: 370, align: 'right' })),
  stack({ x: 70, y: 360, w: 340 }, T('COMPÉTENCES', { size: 22, weight: 800, color: G, w: 340, needs: 'competences' }), T('{{competences}}', { size: 23, w: 340 }),
    T('LANGUES', { size: 22, weight: 800, color: G, w: 340, needs: 'langues' }), T('{{langues}}', { size: 23, w: 340 })),
  stack({ x: 470, y: 360, w: 700 }, T('PROFIL', { size: 24, weight: 800, color: G, w: 700, needs: 'resume' }), T('{{resume}}', { size: 24, w: 700 }),
    T('EXPÉRIENCE', { size: 24, weight: 800, color: G, w: 700, needs: 'experiences' }), T('{{experiences}}', { size: 24, w: 700 }),
    T('FORMATION', { size: 24, weight: 800, color: G, w: 700, needs: 'formations' }), T('{{formations}}', { size: 24, w: 700 })),
]);

/* ---------- Lettre ---------- */
const bodyText = (w, o = {}) => T('{{corps}}\n\n{{formule}}\n\n{{nom}}', { size: 26, lh: 1.5, w, body: true, ...o });
const lettreClassic = () => doc(1240, 1754, W, [
  stack({ x: 110, y: 110, w: 1020, layout: { dir: 'col', gap: 18, pad: 0, align: 'start', justify: 'start', fit: 'hug' } },
    T('{{nom}}\n{{adresse}}\n{{tel}}\n{{email}}', { size: 24, w: 1020 }),
    T('{{dest}}', { size: 26, align: 'right', w: 1020 }),
    T('{{lieu}}, le {{date}}', { size: 24, align: 'right', w: 1020, color: MUTED }),
    T('Objet : {{objet}}', { size: 26, weight: 800, w: 1020 }), bodyText(1020)),
]);
const lettreModern = () => doc(1240, 1754, W, [
  R({ x: 0, y: 0, w: 28, h: 1754, fill: G }), R({ x: 28, y: 0, w: 8, h: 1754, fill: Y }),
  stack({ x: 120, y: 90, w: 1000, layout: { dir: 'col', gap: 18, pad: 0, align: 'start', justify: 'start', fit: 'hug' } },
    T('{{nom}}', { size: 46, weight: 800, color: G, w: 1000 }), T('{{adresse}}  ·  {{tel}}  ·  {{email}}', { size: 21, color: MUTED, w: 1000 }),
    R({ w: 1000, h: 3, fill: SOFT }),
    T('{{dest}}', { size: 26, align: 'right', w: 1000 }), T('{{lieu}}, le {{date}}', { size: 24, align: 'right', w: 1000, color: MUTED }),
    T('Objet : {{objet}}', { size: 26, weight: 800, color: G, w: 1000 }), bodyText(1000)),
]);
const lettreCentered = () => doc(1240, 1754, W, [
  stack({ x: 110, y: 100, w: 1020, layout: { dir: 'col', gap: 16, pad: 0, align: 'start', justify: 'start', fit: 'hug' } },
    T('{{nom}}', { size: 40, weight: 800, align: 'center', w: 1020 }), T('{{adresse}}  ·  {{tel}}  ·  {{email}}', { size: 21, color: MUTED, align: 'center', w: 1020 }),
    R({ w: 1020, h: 4, fill: Y }),
    T('{{dest}}', { size: 26, w: 1020 }), T('{{lieu}}, le {{date}}', { size: 24, align: 'right', w: 1020, color: MUTED }),
    T('Objet : {{objet}}', { size: 26, weight: 800, w: 1020 }), bodyText(1020)),
]);

/* ---------- Texte en PDF ---------- */
const footer = (color = MUTED) => T('{{page}} / {{pages}}', { x: 70, y: 1672, w: 1100, size: 20, color, align: 'center', every: true });
const texteClassic = () => doc(1240, 1754, W, [
  stack({ x: 110, y: 110, w: 1020, layout: { dir: 'col', gap: 14, pad: 0, align: 'start', justify: 'start', fit: 'hug' } },
    T('{{titre}}', { size: 54, weight: 700, font: 'Playfair Display', align: 'center', w: 1020, lh: 1.15 }), T('{{auteur}}  ·  {{date}}', { size: 21, color: MUTED, align: 'center', w: 1020 }),
    R({ w: 1020, h: 3, fill: Y }), T('{{contenu}}', { size: 27, lh: 1.55, w: 1020, body: true, font: 'Roboto Slab' })),
  footer(),
]);
const texteModern = () => doc(1240, 1754, W, [
  R({ x: 0, y: 0, w: 1240, h: 280, fill: G, every: false }), R({ x: 0, y: 280, w: 1240, h: 8, fill: Y }),
  stack({ x: 90, y: 90, w: 1060 }, T('{{titre}}', { size: 54, weight: 800, color: W, w: 1060, lh: 1.1 }), T('{{auteur}}  ·  {{date}}', { size: 22, color: '#cfe8da', w: 1060 })),
  stack({ x: 90, y: 340, w: 1060 }, T('{{contenu}}', { size: 27, lh: 1.55, w: 1060, body: true })),
  footer(),
]);
const texteReport = () => doc(1240, 1754, PAPER, [
  R({ x: 70, y: 0, w: 6, h: 1754, fill: Y, every: true }),
  stack({ x: 120, y: 100, w: 1020 }, T('{{titre}}', { size: 44, weight: 800, color: INK, w: 1020 }), T('Par {{auteur}} — {{date}}', { size: 21, color: G, weight: 700, w: 1020 }),
    T('{{contenu}}', { size: 26, lh: 1.55, w: 1020, body: true })),
  T('{{titre}}', { x: 120, y: 1672, w: 800, size: 18, color: MUTED, every: true }), T('{{page}}', { x: 1040, y: 1672, w: 100, size: 20, color: INK, weight: 700, align: 'right', every: true }),
]);
const texteSimple = () => doc(1240, 1754, W, [
  stack({ x: 120, y: 120, w: 1000 }, T('{{contenu}}', { size: 28, lh: 1.6, w: 1000, body: true })),
]);

/* ---------- Cartes de visite (recto + verso) ---------- */
const QRBOX = (x, y, s) => [R({ x: x - 16, y: y - 16, w: s + 32, h: s + 32, fill: W, radius: 18 }), makeLayer('shape', { kind: 'rect', fill: '#e6f3ec', x, y, w: s, h: s, qr: true, name: 'QR code' })];
const contactLines = (color) => T('{{tel}}\n{{email}}\n{{site}}\n{{adresse}}', { size: 26, color, w: 560, lh: 1.5 });
const carteModern = () => [
  doc(1050, 600, G, [R({ x: 760, y: -140, w: 560, h: 560, kind: 'ellipse', fill: GD }), R({ x: 700, y: 330, w: 420, h: 420, kind: 'ellipse', fill: Y }),
    stack({ x: 70, y: 90, w: 600, layout: { dir: 'col', gap: 10, pad: 0, align: 'start', justify: 'start', fit: 'hug' } }, T('{{nom}}', { size: 60, weight: 800, color: W, w: 600, lh: 1.05 }), T('{{titre}}', { size: 30, weight: 700, color: Y, w: 600 }), T(' ', { size: 22, w: 600 }), contactLines(W))]),
  doc(1050, 600, INK, [R({ x: 0, y: 0, w: 1050, h: 14, fill: Y }), ...QRBOX(70, 150, 300),
    stack({ x: 450, y: 170, w: 520 }, T('{{entreprise}}', { size: 56, weight: 800, color: W, w: 520, lh: 1.1 }), T('Scannez pour nous contacter', { size: 26, color: Y, weight: 700, w: 520 }))]),
];
const carteSober = () => [
  doc(1050, 600, W, [R({ x: 0, y: 0, w: 22, h: 600, fill: Y }), R({ x: 22, y: 0, w: 6, h: 600, fill: G }),
    stack({ x: 90, y: 80, w: 800, layout: { dir: 'col', gap: 8, pad: 0, align: 'start', justify: 'start', fit: 'hug' } }, T('{{nom}}', { size: 58, weight: 800, w: 800 }), T('{{titre}}', { size: 28, weight: 700, color: G, w: 800 }), T('{{entreprise}}', { size: 24, color: MUTED, w: 800 }), T(' ', { size: 20, w: 800 }), contactLines(INK))]),
  doc(1050, 600, G, [T('{{entreprise}}', { x: 70, y: 230, w: 910, size: 72, weight: 800, color: W, align: 'center' }), R({ x: 445, y: 380, w: 160, h: 8, fill: Y })]),
];
const carteDark = () => [
  doc(1050, 600, INK, [R({ x: 70, y: 70, w: 90, h: 8, fill: Y }),
    stack({ x: 70, y: 110, w: 900, layout: { dir: 'col', gap: 8, pad: 0, align: 'start', justify: 'start', fit: 'hug' } }, T('{{nom}}', { size: 60, weight: 800, color: Y, w: 900 }), T('{{titre}}', { size: 28, weight: 700, color: W, w: 900 }), T(' ', { size: 20, w: 900 }), contactLines('#cfe8da'))]),
  doc(1050, 600, W, [...QRBOX(375, 130, 300), T('{{entreprise}}', { x: 70, y: 500, w: 910, size: 36, weight: 800, color: G, align: 'center' })]),
];
const carteQr = () => [
  doc(1050, 600, W, [R({ x: 0, y: 520, w: 1050, h: 80, fill: G }), ...QRBOX(720, 90, 220),
    stack({ x: 70, y: 80, w: 600, layout: { dir: 'col', gap: 8, pad: 0, align: 'start', justify: 'start', fit: 'hug' } }, T('{{nom}}', { size: 54, weight: 800, w: 600, lh: 1.05 }), T('{{titre}}', { size: 28, weight: 700, color: G, w: 600 }), T(' ', { size: 20, w: 600 }), T('{{tel}}\n{{email}}\n{{site}}', { size: 25, w: 600, lh: 1.5 })),
    T('{{entreprise}}', { x: 70, y: 538, w: 910, size: 30, weight: 700, color: W })]),
  doc(1050, 600, G, [makeLayer('icon', { name: 'star', color: Y, x: 485, y: 150, w: 80, h: 80 }), T('{{entreprise}}', { x: 70, y: 270, w: 910, size: 64, weight: 800, color: W, align: 'center' }), T('{{adresse}}', { x: 70, y: 400, w: 910, size: 28, color: '#cfe8da', align: 'center' })]),
];


/* ---------- Courriers administratifs et reçus ---------- */
const sign = (w, extra = []) => [T('{{lieu}}, le {{date}}', { size: 24, align: 'right', w, color: MUTED }), ...extra, T('Signature', { size: 24, weight: 700, align: 'right', w })];
const twoSign = (w, a, b) => stack({ w, layout: { dir: 'row', gap: 40, pad: 0, align: 'start', justify: 'start', fit: 'hug' } }, T(a, { size: 24, weight: 700, w: (w - 40) / 2 }), T(b, { size: 24, weight: 700, w: (w - 40) / 2, align: 'right' }));
const para = (text, w, o = {}) => T(text, { size: 28, lh: 1.6, w, ...o });
const CONTENT = {
  recu: (w) => [T('Reçu n° {{numero}}', { size: 28, weight: 700, color: G, w }), T('Bon pour {{montant_fmt}} FCFA', { size: 48, weight: 800, w }),
    para('Je soussigné(e) {{recu_par}}, reconnais avoir reçu de {{recu_de}} la somme de {{montant_fmt}} francs CFA ({{montant_lettres}}), au titre de : {{motif}}.\n\nMode de paiement : {{mode}}.', w), ...sign(w)],
  attestation: (w) => [para('Je soussigné(e) {{attestant}}, {{qualite}}, atteste que {{beneficiaire}}, né(e) le {{naissance}} à {{lieu_naissance}}, {{objet}}\n\nCette attestation est délivrée à l’intéressé(e) pour servir et valoir ce que de droit.', w), ...sign(w)],
  procuration: (w) => [para('Je soussigné(e) {{mandant}}, né(e) le {{naissance}}, demeurant à {{adresse}}, titulaire de la pièce d’identité suivante : {{piece}},\n\ndonne par la présente procuration à {{mandataire}}, titulaire de la pièce d’identité suivante : {{piece2}}, afin de {{objet}}\n\nLa présente procuration est valable {{duree}}.\n\nFait pour servir et valoir ce que de droit.', w), ...sign(w, [T('Signature précédée de la mention « Bon pour pouvoir »', { size: 22, align: 'right', color: MUTED, w })])],
  dette: (w) => [para('Je soussigné(e) {{debiteur}}, titulaire de la pièce d’identité suivante : {{d_piece}}, reconnais devoir à {{creancier}} la somme de {{montant_fmt}} francs CFA ({{montant_lettres}}).\n\nJe m’engage à rembourser cette somme {{echeance}}.\n\n{{modalites}}\n\nFait en deux exemplaires, pour servir et valoir ce que de droit.', w),
    T('{{lieu}}, le {{date}}', { size: 24, align: 'right', w, color: MUTED }), twoSign(w, 'Le créancier\n{{creancier}}', 'Le débiteur\n{{debiteur}}\n(précédé de « Lu et approuvé »)')].flat(),
  livraison: (w) => [T('N° {{numero}}  ·  {{date}}', { size: 26, weight: 700, color: G, w }), T('Expéditeur : {{societe}}\nClient : {{client}}\nAdresse de livraison : {{adresse}}', { size: 27, lh: 1.55, w }),
    R({ w, h: 4, fill: G }),
    stack({ w, layout: { dir: 'row', gap: 20, pad: 0, align: 'start', justify: 'start', fit: 'hug' } }, T('Désignation', { size: 24, weight: 800, color: G, w: w - 220 }), T('Quantité', { size: 24, weight: 800, color: G, w: 200, align: 'right' })),
    stack({ w, layout: { dir: 'row', gap: 20, pad: 0, align: 'start', justify: 'start', fit: 'hug' } }, T('{{art_noms}}', { size: 27, lh: 1.7, w: w - 220 }), T('{{art_qtes}}', { size: 27, lh: 1.7, w: 200, align: 'right' })),
    R({ w, h: 2, fill: SOFT }), T('Remarques : {{remarques}}', { size: 24, color: MUTED, w }),
    twoSign(w, 'Le livreur\n{{livreur}}', 'Le client\n(nom, date et signature)')].flat(),
};
const TITLE = { recu: 'REÇU DE PAIEMENT', attestation: 'ATTESTATION', procuration: 'PROCURATION', dette: 'RECONNAISSANCE DE DETTE', livraison: 'BON DE LIVRAISON' };
const adminClassic = (kind) => () => [doc(1240, 1754, W, [
  stack({ x: 110, y: 110, w: 1020, layout: { dir: 'col', gap: 22, pad: 0, align: 'start', justify: 'start', fit: 'hug' } },
    T(TITLE[kind], { size: 54, weight: 800, align: 'center', w: 1020 }), R({ w: 1020, h: 5, fill: Y }), ...CONTENT[kind](1020))])];
const adminModern = (kind) => () => [doc(1240, 1754, W, [
  R({ x: 0, y: 0, w: 1240, h: 250, fill: G }), R({ x: 0, y: 250, w: 1240, h: 10, fill: Y }), T(TITLE[kind], { x: 90, y: 90, w: 1060, size: 56, weight: 800, color: W }),
  stack({ x: 90, y: 330, w: 1060, layout: { dir: 'col', gap: 22, pad: 0, align: 'start', justify: 'start', fit: 'hug' } }, ...CONTENT[kind](1060))])];
const adminModels = (kind) => [{ id: `${kind}-classic`, label: 'Classique', build: adminClassic(kind) }, { id: `${kind}-modern`, label: 'Moderne', build: adminModern(kind) }];

export const MODELS = {
  recu: adminModels('recu'), attestation: adminModels('attestation'), procuration: adminModels('procuration'), dette: adminModels('dette'), livraison: adminModels('livraison'),
  cv: [{ id: 'cv-side', label: 'Barre latérale', build: () => [cvSide()] }, { id: 'cv-classic', label: 'Classique', build: () => [cvClassic()] }, { id: 'cv-band', label: 'Bandeau', build: () => [cvBand()] }],
  lettre: [{ id: 'l-classic', label: 'Classique', build: () => [lettreClassic()] }, { id: 'l-modern', label: 'Moderne', build: () => [lettreModern()] }, { id: 'l-center', label: 'En-tête centré', build: () => [lettreCentered()] }],
  carte: [{ id: 'c-modern', label: 'Moderne', build: carteModern }, { id: 'c-sober', label: 'Sobre', build: carteSober }, { id: 'c-dark', label: 'Foncée', build: carteDark }, { id: 'c-qr', label: 'Avec QR code', build: carteQr }],
  texte: [{ id: 't-classic', label: 'Classique', build: () => [texteClassic()] }, { id: 't-modern', label: 'Moderne', build: () => [texteModern()] }, { id: 't-report', label: 'Rapport', build: () => [texteReport()] }, { id: 't-simple', label: 'Texte simple', build: () => [texteSimple()] }],
};
