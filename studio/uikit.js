// Bibliothèque de composants d'interface : chaque élément est un cadre à mise en page automatique.
import { makeLayer } from './engine.js';

const G = '#087443', GD = '#05583a', Y = '#f5a900', INK = '#123c2d', SOFT = '#e6f3ec', LINE = '#dde3dc', PAPER = '#ffffff', MUTED = '#5b616d';
const FONT = 'Plus Jakarta Sans';

const txt = (text, o = {}) => [makeLayer('text', { text, font: FONT, size: 16, weight: 400, color: INK, lh: 1.3, autoW: true, w: 200, h: 24, ...o })];
const box = (o, layout, ...kids) => {
  const f = makeLayer('shape', { kind: 'rect', fill: '', frame: true, layout: layout ? { dir: 'col', gap: 0, pad: 0, align: 'start', justify: 'start', fit: 'hug', ...layout } : undefined, w: 100, h: 100, ...o });
  if (!layout) delete f.layout;
  const out = [f];
  for (const k of kids) { k[0].parent = f.id; out.push(...k); }
  return out;
};
const rect = (o) => [makeLayer('shape', { kind: 'rect', fill: SOFT, w: 100, h: 100, ...o })];
const ico = (name, size = 28, color = G) => [makeLayer('icon', { name, color, w: size, h: size })];
const place = (tree, x, y) => { const r = tree[0], dx = x - r.x, dy = y - r.y; for (const l of tree) { l.x += dx; l.y += dy; } return tree; };

const button = (label, kind = 'primary') => {
  const st = { primary: { fill: G, color: '#fff' }, accent: { fill: Y, color: INK }, outline: { fill: '', color: G, stroke: G, strokeW: 2 }, pill: { fill: G, color: '#fff', radius: 999 } }[kind];
  const t = txt(label, { weight: 700, color: st.color, tag: 'span' });
  return box({ name: `Bouton ${label}`, tag: 'button', fill: st.fill, radius: st.radius ?? 12, stroke: st.stroke || '', strokeW: st.strokeW || 0 }, { dir: 'row', pad: kind === 'pill' ? 16 : 16, align: 'center', justify: 'center' }, t);
};
const field = (placeholder, w = 320) => {
  const t = txt(placeholder, { color: '#8b93a1', tag: 'span' }); t[0].x = 16; t[0].y = 14;
  return box({ name: 'Champ', tag: 'input', fill: PAPER, radius: 12, stroke: LINE, strokeW: 2, w, h: 48 }, null, t);
};

export const KIT = [
  { cat: 'Boutons', items: [
    { id: 'btn-primary', label: 'Principal', build: (x, y) => place(button('Commencer', 'primary'), x, y) },
    { id: 'btn-accent', label: 'Accent', build: (x, y) => place(button('Passer Pro', 'accent'), x, y) },
    { id: 'btn-outline', label: 'Contour', build: (x, y) => place(button('En savoir plus', 'outline'), x, y) },
    { id: 'btn-pill', label: 'Pilule', build: (x, y) => place(button('Essayer gratuitement', 'pill'), x, y) },
  ] },
  { cat: 'Formulaires', items: [
    { id: 'field', label: 'Champ de texte', build: (x, y) => place(field('Votre adresse e-mail'), x, y) },
    { id: 'login', label: 'Formulaire de connexion', build: (x, y) => place(box({ name: 'Connexion', fill: PAPER, radius: 20, stroke: LINE, strokeW: 2, sh: 24 }, { pad: 32, gap: 16, align: 'stretch' },
      txt('Se connecter', { size: 28, weight: 800, tag: 'h2' }), txt('Retrouvez vos documents et vos factures.', { color: MUTED, w: 320, autoW: false }), field('E-mail'), field('Mot de passe'), button('Connexion', 'primary')), x, y) },
  ] },
  { cat: 'Cartes', items: [
    { id: 'card-product', label: 'Carte produit', build: (x, y) => place(box({ name: 'Carte produit', fill: PAPER, radius: 20, stroke: LINE, strokeW: 2, sh: 24 }, { pad: 16, gap: 14 },
      rect({ w: 288, h: 180, radius: 12, fill: SOFT, name: 'Image' }), txt('Impression d’affiches', { size: 20, weight: 800, tag: 'h3' }), txt('85 000 FCFA', { size: 18, weight: 700, color: G }), button('Commander', 'primary')), x, y) },
    { id: 'card-stat', label: 'Carte chiffre', build: (x, y) => place(box({ name: 'Carte chiffre', fill: SOFT, radius: 20 }, { pad: 24, gap: 6 },
      txt('Chiffre d’affaires', { color: MUTED, size: 15 }), txt('1 250 000', { size: 40, weight: 800, tag: 'p' }), txt('+12 % ce mois-ci', { size: 15, weight: 700, color: G })), x, y) },
    { id: 'card-profile', label: 'Carte profil', build: (x, y) => place(box({ name: 'Carte profil', fill: PAPER, radius: 20, stroke: LINE, strokeW: 2 }, { pad: 24, gap: 12, align: 'center' },
      rect({ kind: 'ellipse', w: 88, h: 88, fill: G, name: 'Avatar' }), txt('Aïcha Moussa', { size: 20, weight: 800, tag: 'h3' }), txt('Graphiste à Niamey', { color: MUTED, size: 15 })), x, y) },
    { id: 'card-price', label: 'Carte tarif', build: (x, y) => place(box({ name: 'Carte tarif', fill: INK, radius: 24 }, { pad: 32, gap: 14 },
      txt('Pro', { size: 18, weight: 700, color: Y }), txt('1 000 FCFA', { size: 44, weight: 800, color: '#fff' }), txt('par mois, sans engagement', { size: 15, color: '#cfe8da' }), button('Passer Pro', 'accent')), x, y) },
  ] },
  { cat: 'Navigation', items: [
    { id: 'navbar', label: 'Barre de navigation', build: (x, y) => place(box({ name: 'Barre de navigation', tag: 'nav', fill: PAPER, stroke: LINE, strokeW: 1, w: 1200, h: 72 }, { dir: 'row', pad: 16, align: 'center', justify: 'between', fit: 'fixed' },
      txt('Kayan Aiki', { size: 22, weight: 800, color: G, tag: 'span' }),
      box({ name: 'Liens', tag: 'div' }, { dir: 'row', gap: 32, align: 'center' }, txt('Outils', { weight: 700, tag: 'span' }), txt('Tarifs', { weight: 700, tag: 'span' }), txt('Contact', { weight: 700, tag: 'span' })),
      button('Se connecter', 'primary')), x, y) },
    { id: 'tabs', label: 'Onglets', build: (x, y) => place(box({ name: 'Onglets', fill: SOFT, radius: 14 }, { dir: 'row', pad: 6, gap: 6 },
      box({ name: 'Onglet actif', fill: G, radius: 10 }, { dir: 'row', pad: 12 }, txt('Factures', { weight: 700, color: '#fff', tag: 'span' })),
      box({ name: 'Onglet', fill: '', radius: 10 }, { dir: 'row', pad: 12 }, txt('Devis', { weight: 700, tag: 'span' })),
      box({ name: 'Onglet', fill: '', radius: 10 }, { dir: 'row', pad: 12 }, txt('Clients', { weight: 700, tag: 'span' }))), x, y) },
  ] },
  { cat: 'Sections', items: [
    { id: 'hero', label: 'Section d’accueil', build: (x, y) => place(box({ name: 'Section d’accueil', tag: 'section', fill: SOFT, radius: 28, w: 1200, h: 460 }, { pad: 64, gap: 20, align: 'center', justify: 'center', fit: 'fixed' },
      txt('Vos démarches, en quelques minutes.', { size: 56, weight: 800, align: 'center', tag: 'h1' }),
      txt('Scannez, convertissez et facturez depuis votre téléphone.', { size: 20, color: MUTED, align: 'center', tag: 'p' }),
      box({ name: 'Actions', tag: 'div' }, { dir: 'row', gap: 12 }, button('Essayer gratuitement', 'primary'), button('Voir les tarifs', 'outline'))), x, y) },
    { id: 'features', label: 'Trois avantages', build: (x, y) => {
      const feat = (ic, t, d) => box({ name: 'Avantage', fill: PAPER, radius: 20, stroke: LINE, strokeW: 2 }, { pad: 24, gap: 12 }, ico(ic, 36), txt(t, { size: 20, weight: 800, tag: 'h3' }), txt(d, { color: MUTED, w: 300, autoW: false }));
      return place(box({ name: 'Trois avantages', tag: 'section' }, { dir: 'row', gap: 24 }, feat('scan', 'Rapide', 'Un document scanné en moins d’une minute.'), feat('lock', 'Privé', 'Vos fichiers restent sur votre téléphone.'), feat('tag', 'Abordable', 'Gratuit pour commencer, Pro à 1 000 FCFA.')), x, y);
    } },
    { id: 'footer', label: 'Pied de page', build: (x, y) => place(box({ name: 'Pied de page', tag: 'footer', fill: INK, w: 1200, h: 120 }, { dir: 'row', pad: 32, align: 'center', justify: 'between', fit: 'fixed' },
      txt('Kayan Aiki', { size: 20, weight: 800, color: '#fff', tag: 'span' }), txt('© 2026 Kayan Aiki. Tous droits réservés.', { size: 14, color: '#cfe8da', tag: 'span' })), x, y) },
  ] },
];
export const kitItem = (id) => KIT.flatMap((c) => c.items).find((i) => i.id === id);

/** Page d'accueil complète, utilisée comme modèle. */
export function landingTemplate() {
  const root = makeLayer('shape', { kind: 'rect', fill: PAPER, frame: true, w: 1440, h: 900, layout: { dir: 'col', gap: 48, pad: 0, align: 'center', justify: 'start', fit: 'hug' }, name: 'Page' });
  const items = ['navbar', 'hero', 'features', 'footer'].map((id) => kitItem(id).build(0, 0));
  const out = [root];
  for (const t of items) { t[0].parent = root.id; out.push(...t); }
  return out;
}
