// Services du portail pouvant être fermés par l'administration, bandeau d'annonce et mode maintenance.
import { getSettings, getAccount, esc, ROOT } from './account.js';

export const SERVICES = [
  { key: 'facturo', label: 'Facturo (factures et devis)' },
  { key: 'scanner', label: 'Scanner PDF' },
  { key: 'photo-identite', label: 'Photo d’identité' },
  { key: 'documents', label: 'Documents (CV, lettres, courriers)' },
  { key: 'studio', label: 'Studio' },
  { key: 'pdf', label: 'Outils PDF' },
  { key: 'compresser', label: 'Compression et photo pour formulaire' },
  { key: 'portfolio', label: 'Portfolio' },
  { key: 'caisse', label: 'Caisse et stock' },
];

const ALWAYS_OPEN = ['admin', 'compte', 'paiement', 'legal'];

/** Clé du service correspondant à la page courante (null pour l'accueil et les pages système). */
export function currentService() {
  const base = new URL(ROOT).pathname;
  const seg = location.pathname.slice(base.length).split('/')[0].replace(/\.html$/, '');
  return seg || null;
}

function closedPage(title, text, isAdmin) {
  const d = document.createElement('div');
  d.className = 'ka-closed';
  d.innerHTML = `<div class="ka-closed-box"><h1>${esc(title)}</h1><p>${esc(text)}</p>
    <p><a href="${ROOT}">Retour à l’accueil</a></p></div>`;
  document.body.append(d);
  document.body.style.overflow = 'hidden';
}

function loadCss() {
  if (document.querySelector('link[data-overlays]')) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = new URL('./overlays.css', import.meta.url).href; l.dataset.overlays = '';
  document.head.append(l);
}

export async function applyGate() {
  let s, acc;
  try { [s, acc] = await Promise.all([getSettings(), getAccount()]); } catch { return; }
  const admin = !!acc?.is_admin;
  loadCss();
  const off = new Set(s.disabled_services || []);
  const seg = currentService();

  if (s.announcement && !document.querySelector('.ka-announce')) {
    const b = document.createElement('div');
    b.className = 'ka-announce no-print';
    b.setAttribute('role', 'status');
    b.textContent = s.announcement;
    const top = document.querySelector('.ka-top');
    (top || document.body).insertAdjacentElement(top ? 'afterend' : 'afterbegin', b);
  }

  // Accueil : marque les services fermés
  document.querySelectorAll('[data-service]').forEach((el) => {
    const k = el.dataset.service;
    if ((s.maintenance || off.has(k)) && !admin) {
      el.classList.add('is-off');
      el.setAttribute('aria-disabled', 'true');
      el.removeAttribute('href');
      const go = el.querySelector('.tool-go');
      if (go) go.textContent = 'Momentanément indisponible';
    }
  });

  if (acc?.user && (!seg || seg === 'compte')) import('./onboarding.js').then((m) => m.maybeOnboard()).catch(() => {});

  if (!seg || ALWAYS_OPEN.includes(seg)) return;
  const closed = s.maintenance || off.has(seg);
  if (!closed) { import('./tips.js').then((m) => m.startTour(seg)).catch(() => {}); return; }
  if (admin) {
    const b = document.createElement('div');
    b.className = 'ka-announce warn no-print';
    b.textContent = s.maintenance ? 'Mode maintenance actif : seuls les administrateurs voient cette page.' : 'Ce service est désactivé pour les utilisateurs. Vous le voyez car vous êtes administrateur.';
    document.querySelector('.ka-top')?.insertAdjacentElement('afterend', b);
    return;
  }
  closedPage(s.maintenance ? 'Maintenance en cours' : 'Service momentanément indisponible',
    s.maintenance ? (s.maintenance_message || 'Nous revenons très vite. Merci de votre patience.') : 'Ce service est en pause. Les autres outils restent disponibles.');
}
