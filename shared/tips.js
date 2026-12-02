// Visite guidée contextuelle : explique chaque outil au nouvel utilisateur, directement sur la page.
import { getAccount, esc, icon, hydrateIcons } from './account.js';

const TOURS = {
  scanner: [
    { sel: '#drop', t: 'Ajoutez vos pages', d: 'Prenez le document en photo ou choisissez des images de votre téléphone. Vous pouvez ajouter plusieurs pages.' },
    { t: 'Recadrez en un geste', d: 'Après chaque photo, ajustez les coins pour redresser le document, puis choisissez un filtre pour le rendre net.' },
    { t: 'Exportez en PDF', d: 'Donnez un nom au fichier, choisissez la qualité et téléchargez le PDF. Le bouton « Extraire le texte » lit le document pour vous.' },
  ],
  'photo-identite': [
    { sel: '#preset', t: 'Choisissez le format', d: 'Passeport, visa, carte d’identité : les dimensions exactes sont déjà réglées.' },
    { sel: '#drop', t: 'Ajoutez votre photo', d: 'Prenez-vous en photo de face, visage dégagé, devant un mur clair. Le fond sera remplacé par du blanc.' },
    { t: 'Ajustez le cadrage', d: 'Déplacez la photo et réglez le zoom pour placer le visage dans les repères. Le bouton de retouche corrige les détails du détourage.' },
    { t: 'Téléchargez', d: 'Récupérez la photo seule, ou une planche prête à imprimer avec plusieurs photos sur une feuille.' },
  ],
  documents: [
    { sel: '#kinds', t: 'Quel document ?', d: 'CV, lettre, carte de visite, reçu, attestation… Choisissez le type en haut.' },
    { sel: '#models', t: 'Un modèle prêt à remplir', d: 'Touchez le modèle qui vous plaît. Vous pouvez en changer à tout moment sans perdre votre texte.' },
    { sel: '#fields', t: 'Remplissez les champs', d: 'L’aperçu se met à jour pendant que vous écrivez. Les montants s’écrivent aussi en lettres.' },
    { t: 'Téléchargez', d: 'Exportez en PDF pour imprimer ou envoyer, ou en image pour le partager sur WhatsApp.' },
  ],
  caisse: [
    { sel: '#tabs', t: 'Cinq onglets, une caisse', d: 'Vente pour encaisser, Produits pour votre stock, Crédits pour les clients qui paient plus tard, Dépenses, et Bilan pour votre bénéfice.' },
    { t: 'Commencez par vos produits', d: 'Dans « Produits », ajoutez vos articles avec leur prix de vente, leur prix d’achat et le stock. Le prix d’achat sert à calculer votre bénéfice.' },
    { t: 'Encaissez en quelques touches', d: 'Dans « Vente », touchez les produits, choisissez espèces, mobile money ou crédit, puis « Encaisser ». Le stock baisse tout seul et vous pouvez envoyer le reçu sur WhatsApp.' },
  ],
  studio: [
    { sel: '#b-new', t: 'Partez d’un modèle', d: 'Affiches, cartes, faire-part, visuels pour les réseaux : choisissez un modèle ou une page blanche.' },
    { sel: '#stage', t: 'Touchez pour modifier', d: 'Touchez un texte ou une image pour le changer, le déplacer ou le redimensionner.' },
    { sel: '#panel', t: 'Réglages de l’élément', d: 'Couleurs, police, taille et position de l’élément sélectionné se règlent ici.' },
    { sel: '#b-export', t: 'Exportez', d: 'Téléchargez votre création en image ou en PDF.' },
  ],
  pdf: [
    { sel: '.tabs', t: 'Plusieurs outils PDF', d: 'Fusionner, garder certaines pages, séparer, pivoter, signer et remplir, ou convertir en images.' },
    { sel: '#merge-drop', t: 'Ajoutez vos fichiers', d: 'Choisissez des PDF ou des photos. Vous réorganisez ensuite l’ordre avant d’enregistrer.' },
  ],
  compresser: [
    { sel: '.tabs', t: 'Quel fichier alléger ?', d: 'PDF, image, vidéo, ou « Photo pour formulaire » pour obtenir des dimensions et un poids exacts.' },
    { sel: '#pdf-drop', t: 'Déposez votre fichier', d: 'Indiquez la taille visée, par exemple pour un envoi par WhatsApp ou un formulaire en ligne. Le fichier reste sur votre téléphone.' },
  ],
  portfolio: [
    { sel: '#steps', t: 'Votre site en quelques étapes', d: 'Remplissez votre contenu, choisissez un modèle, réglez le référencement, puis suivez le guide pour le publier.' },
    { t: 'Publication gratuite', d: 'Le site se publie sur GitHub, gratuitement. Le guide vous explique comment, jusqu’à votre propre nom de domaine.' },
  ],
  facturo: [
    { t: 'Bienvenue dans Facturo', d: 'Créez des devis et des factures en FCFA, avec le montant en lettres et un PDF prêt à envoyer.' },
    { t: 'Les premiers pas', d: 'Renseignez d’abord votre entreprise (nom, logo, coordonnées), ajoutez vos clients, puis créez votre premier devis. Un devis accepté se transforme en facture.' },
  ],
};

const NEEDS_ACCOUNT = new Set(['caisse', 'facturo']);
function loadCss() {
  if (document.querySelector('link[data-tips]')) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = new URL('./tips.css', import.meta.url).href; l.dataset.tips = '';
  document.head.append(l);
}
const flag = (k) => `ka-tour-${k}`;
const isVisible = (el) => el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
let current = null;

function done(seg, user) {
  try { localStorage.setItem(flag(seg), '1'); } catch { /* ignoré */ }
  if (user) {
    const tours = [...new Set([...(user.user_metadata?.tours || []), seg])];
    import('./supabase.js').then((m) => m.sb.auth.updateUser({ data: { tours } })).catch(() => {});
  }
}

export function hasTour(seg) { return !!TOURS[seg]; }

export function runTour(seg, { user = null, mark = true } = {}) {
  const steps = TOURS[seg];
  if (!steps || current) return;
  loadCss();
  let i = 0;
  const root = document.createElement('div');
  root.className = 'tip';
  root.innerHTML = '<div class="tip-spot" hidden></div><div class="tip-card" role="dialog" aria-live="polite"></div>';
  document.body.append(root);
  current = root;
  const spot = root.querySelector('.tip-spot'), card = root.querySelector('.tip-card');

  const place = () => {
    const st = steps[i], el = st.sel ? document.querySelector(st.sel) : null;
    if (!isVisible(el)) { spot.hidden = true; card.className = 'tip-card center'; card.style.cssText = ''; return; }
    const r = el.getBoundingClientRect(), pad = 6;
    spot.hidden = false;
    Object.assign(spot.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
    card.className = 'tip-card';
    const w = Math.min(340, innerWidth - 24), cardH = card.offsetHeight || 170;
    const below = r.bottom + cardH + 20 < innerHeight;
    card.style.width = `${w}px`;
    card.style.left = `${Math.max(12, Math.min(r.left, innerWidth - w - 12))}px`;
    card.style.top = `${below ? r.bottom + 14 : Math.max(12, r.top - cardH - 14)}px`;
  };
  const draw = () => {
    const st = steps[i], last = i === steps.length - 1, el = st.sel ? document.querySelector(st.sel) : null;
    if (isVisible(el)) el.scrollIntoView({ block: 'center', behavior: 'instant' in window ? 'instant' : 'auto' });
    card.innerHTML = `<div class="tip-count">${i + 1} sur ${steps.length}</div><h3>${esc(st.t)}</h3><p>${esc(st.d)}</p>
      <div class="tip-nav"><button type="button" class="tip-skip" data-skip>${last ? '' : 'Passer'}</button>${i ? '<button type="button" class="tip-btn" data-back>Retour</button>' : ''}<button type="button" class="tip-btn pri" data-next>${last ? 'Compris' : 'Suivant'}</button></div>`;
    place();
    requestAnimationFrame(place);
    card.querySelector('[data-next]').focus({ preventScroll: true });
  };
  const close = (finished) => {
    root.remove(); current = null;
    window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true);
    document.removeEventListener('keydown', onKey);
    if (mark) done(seg, user);
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  card.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.skip !== undefined) return close();
    if (b.dataset.back !== undefined) { i--; return draw(); }
    if (i === steps.length - 1) return close(true);
    i++; draw();
  });
  window.addEventListener('resize', place); window.addEventListener('scroll', place, true);
  document.addEventListener('keydown', onKey);
  draw();
}

function addHelpButton(seg) {
  const host = document.querySelector('.ka-top') || document.querySelector('#nav');
  if (!host || host.querySelector('.ka-help')) return;
  loadCss();
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'ka-help no-print'; b.title = 'Aide : visite guidée de cet outil'; b.setAttribute('aria-label', 'Aide : visite guidée de cet outil');
  b.innerHTML = icon('info');
  b.addEventListener('click', () => runTour(seg, { mark: false }));
  const anchor = host.querySelector('.ka-account');
  anchor ? host.insertBefore(b, anchor) : host.append(b);
  hydrateIcons(b);
}

/** Lance la visite d'un outil la première fois, pour les nouveaux comptes et les visiteurs. */
export async function startTour(seg) {
  if (!TOURS[seg]) return;
  const acc = await getAccount();
  const u = acc.user;
  if (!u && NEEDS_ACCOUNT.has(seg)) return;  // page de connexion affichée à la place de l'outil
  addHelpButton(seg);
  if (u && Date.now() - Date.parse(u.created_at) > 14 * 864e5) return;
  try { if (localStorage.getItem(flag(seg))) return; } catch { return; }
  if (u?.user_metadata?.tours?.includes(seg)) return;
  // Attend que l'outil soit affiché (Facturo charge après la connexion)
  const first = TOURS[seg][0];
  for (let n = 0; n < 10; n++) {
    await new Promise((r) => setTimeout(r, n ? 700 : 1200));
    if (document.querySelector('.ob, .ka-modal, .ka-closed')) continue;
    if (!first.sel || isVisible(document.querySelector(first.sel)) || n >= 4) return runTour(seg, { user: u });
  }
}
