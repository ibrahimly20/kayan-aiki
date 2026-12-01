// Compte, abonnement Pro, quotas gratuits et éléments d'interface communs aux outils.
import {
  SUPABASE_URL, SUPABASE_ANON_KEY,
  BRAND, SUPPORT_WHATSAPP, SUPPORT_WHATSAPP_DISPLAY, FREE_DAILY_USES, DEFAULT_PRO_PRICE, DIRECT_PAYMENT_METHODS,
} from './config.js';

export const ROOT = new URL('../', import.meta.url).href;
export const isConfigured = !SUPABASE_URL.includes('VOTRE-PROJET') && !SUPABASE_ANON_KEY.startsWith('VOTRE');
// Chargement paresseux : les outils hors ligne fonctionnent même si Supabase est injoignable.
const db = () => import('./supabase.js').then((m) => m.sb);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

// ---------- Compte ----------
let accountPromise = null;
export function getAccount(force = false) {
  if (accountPromise && !force) return accountPromise;
  accountPromise = (async () => {
    if (!isConfigured) return { user: null, pro: false };
    try {
      const sb = await db();
      const { data } = await sb.auth.getSession();
      const user = data.session?.user ?? null;
      if (!user) return { user: null, pro: false };
      const { data: acc, error } = await sb.rpc('my_account');
      if (error) throw error;
      return { user, ...acc, pro: !!acc.is_pro && !acc.suspended };
    } catch (e) {
      console.warn('Compte indisponible', e);
      return { user: null, pro: false, offline: true };
    }
  })();
  return accountPromise;
}

let settingsPromise = null;
export function getSettings() {
  if (!settingsPromise) {
    settingsPromise = (async () => {
      const fallback = { pro_monthly_price: DEFAULT_PRO_PRICE, support_whatsapp: SUPPORT_WHATSAPP, payment_instructions: '' };
      if (!isConfigured) return fallback;
      try {
        const sb = await db();
        const { data, error } = await sb.from('app_settings').select('pro_monthly_price,payment_instructions,support_whatsapp,free_monthly_docs').eq('id', 1).maybeSingle();
        return error || !data ? fallback : { ...fallback, ...data, support_whatsapp: data.support_whatsapp || SUPPORT_WHATSAPP };
      } catch {
        return fallback;
      }
    })();
  }
  return settingsPromise;
}

// ---------- Quota gratuit (par appareil, par jour) ----------
const dayKey = (tool) => `ka-usage-${tool}-${new Date().toISOString().slice(0, 10)}`;
function readUses(tool) {
  try { return Number(localStorage.getItem(dayKey(tool))) || 0; } catch { return 0; }
}
export function usesLeft(tool) {
  return Math.max(0, FREE_DAILY_USES - readUses(tool));
}
export function recordUse(tool) {
  try { localStorage.setItem(dayKey(tool), String(readUses(tool) + 1)); } catch { /* stockage indisponible */ }
  refreshChip();
}
/** Vérifie qu'une utilisation est permise ; sinon affiche l'offre Pro et renvoie false. */
export async function checkQuota(tool) {
  const acc = await getAccount();
  if (acc.pro) return true;
  if (usesLeft(tool) > 0) return true;
  proModal(`Vous avez utilisé vos ${FREE_DAILY_USES} traitements gratuits du jour pour cet outil.`);
  return false;
}
/** Bloque une fonction réservée au Pro. Renvoie true si autorisé. */
export async function requirePro(reason) {
  const acc = await getAccount();
  if (acc.pro) return true;
  proModal(reason);
  return false;
}

// ---------- WhatsApp ----------
export function whatsappLink(phone, text) {
  return `https://wa.me/${String(phone || '').replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
}
/** Message WhatsApp pour un paiement direct (reçu à envoyer au support). */
export async function subscribeLink() {
  const [acc, s] = await Promise.all([getAccount(), getSettings()]);
  const who = acc.user ? `Mon compte : ${acc.user.email}` : 'Je n’ai pas encore de compte.';
  return whatsappLink(s.support_whatsapp, `Bonjour, je viens de payer ${BRAND} Pro (${fmt(s.pro_monthly_price)} FCFA / mois) par paiement direct.\n${who}\nMoyen utilisé (Nita, Amana, MyNita, AmanaTa, iMoney Finance, Airtel Money) : \nVoici mon reçu :`);
}

// ---------- Fenêtre « Passer Pro » ----------
export async function proModal(reason = '') {
  const [acc, s] = await Promise.all([getAccount(), getSettings()]);
  document.querySelector('.ka-modal')?.remove();
  const next = encodeURIComponent(location.href);
  const el = document.createElement('div');
  el.className = 'ka-modal';
  el.innerHTML = `
    <div class="ka-modal-box" role="dialog" aria-modal="true" aria-labelledby="ka-pro-title">
      <button class="ka-close" aria-label="Fermer">×</button>
      <div class="ka-pill">PRO</div>
      <h2 id="ka-pro-title">Passez à ${BRAND} Pro</h2>
      ${reason ? `<p class="ka-reason">${esc(reason)}</p>` : ''}
      <ul class="ka-checks">
        <li>Tous les outils sans limite quotidienne</li>
        <li>Gros fichiers, longues vidéos, PDF de plusieurs pages</li>
        <li>Facturo : devis et factures illimités</li>
      </ul>
      <p class="ka-price">${fmt(s.pro_monthly_price)} FCFA <span>/ mois · 12 mois = 10 payés</span></p>
      <a class="btn primary block" href="${ROOT}paiement/">Payer en ligne · activation immédiate</a>
      <details class="ka-direct">
        <summary>Ou payer directement au ${SUPPORT_WHATSAPP_DISPLAY}</summary>
        <p class="ka-small">Envoyez le montant au <b>${SUPPORT_WHATSAPP_DISPLAY}</b> par ${DIRECT_PAYMENT_METHODS.join(', ')}, puis envoyez le reçu sur WhatsApp au même numéro. Activation dès vérification.</p>
        <a class="btn wa block" target="_blank" rel="noopener" href="${await subscribeLink()}">Envoyer mon reçu sur WhatsApp</a>
      </details>
      ${acc.user ? '' : `<p class="ka-small center">L’abonnement est lié à votre compte.<br><a href="${ROOT}compte/?next=${next}">Se connecter ou créer un compte</a></p>`}
    </div>`;
  const close = () => el.remove();
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('.ka-close')) close(); });
  document.addEventListener('keydown', function onKey(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onKey); } });
  document.body.append(el);
}

// ---------- En-tête commun ----------
let chipEl = null;
async function refreshChip(toolKey) {
  if (!chipEl) return;
  const acc = await getAccount();
  const tool = toolKey || chipEl.dataset.tool;
  if (acc.pro) {
    chipEl.innerHTML = `<a class="ka-chip pro" href="${ROOT}compte/">PRO ✓</a>`;
  } else {
    const left = tool ? `<span class="ka-left">${usesLeft(tool)} gratuit${usesLeft(tool) > 1 ? 's' : ''} aujourd’hui</span>` : '';
    chipEl.innerHTML = `${left}<button class="ka-chip go-pro" type="button">Passer Pro</button>
      ${acc.user ? `<a class="ka-chip" href="${ROOT}compte/">Mon compte</a>` : `<a class="ka-chip" href="${ROOT}compte/?next=${encodeURIComponent(location.href)}">Se connecter</a>`}`;
    chipEl.querySelector('.go-pro').addEventListener('click', () => proModal());
  }
}

export function mountHeader({ title = '', tool = '' } = {}) {
  const header = document.createElement('header');
  header.className = 'ka-top no-print';
  header.innerHTML = `
    <a class="ka-brand" href="${ROOT}">${BRAND}</a>
    ${title ? `<span class="ka-sep">/</span><span class="ka-title">${esc(title)}</span>` : ''}
    <div class="ka-account" data-tool="${esc(tool)}"></div>`;
  document.body.prepend(header);
  chipEl = header.querySelector('.ka-account');
  refreshChip(tool);
  registerSW();
}

// ---------- Petits utilitaires d'interface ----------
export function toast(msg, isError = false) {
  let t = document.querySelector('.ka-toast');
  if (!t) {
    t = document.createElement('div');
    t.className = 'ka-toast';
    t.setAttribute('role', 'status');
    document.body.append(t);
  }
  t.textContent = msg;
  t.className = `ka-toast show${isError ? ' error' : ''}`;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.className = 'ka-toast'), 4500);
}

export function formatBytes(n) {
  if (n < 1024) return `${n} o`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} Ko`;
  return `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Partage natif (WhatsApp, etc.) quand le navigateur le permet. */
export function canShareFile(file) {
  try { return !!navigator.canShare?.({ files: [file] }); } catch { return false; }
}
export async function shareFile(file, title) {
  try {
    await navigator.share({ files: [file], title });
  } catch (e) {
    if (e.name !== 'AbortError') toast('Partage impossible sur cet appareil. Téléchargez le fichier.', true);
  }
}

export function registerSW() {
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register(`${ROOT}sw.js`).catch(() => {});
  }
}

export { esc, fmt };
