// Compte, abonnement Pro, quotas gratuits et éléments d'interface communs aux outils.
import {
  SUPABASE_URL, SUPABASE_ANON_KEY,
  BRAND, SUPPORT_WHATSAPP, SUPPORT_WHATSAPP_DISPLAY, ANON_DAILY_TRIALS, DEFAULT_FREE_DAILY_USES, DEFAULT_PRO_PRICE, DIRECT_PAYMENT_METHODS,
} from './config.js';
import { icon, hydrateIcons } from './icons.js';

export const ROOT = new URL('../', import.meta.url).href;
export const isConfigured = !SUPABASE_URL.includes('VOTRE-PROJET') && !SUPABASE_ANON_KEY.startsWith('VOTRE');
// Chargement paresseux : les outils hors ligne fonctionnent même si Supabase est injoignable.
const db = () => import('./supabase.js').then((m) => m.sb);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

// ---------- Compte ----------
// Lien d'invitation : ?parrain=CODE est mémorisé jusqu'à la création du compte
try {
  const c = new URLSearchParams(location.search).get('parrain');
  if (c && /^[A-Za-z0-9]{4,16}$/.test(c)) localStorage.setItem('ka-parrain', c.toUpperCase());
} catch { /* stockage indisponible */ }
async function claimReferral(sb, user) {
  let code = null, done = null;
  try { code = localStorage.getItem('ka-parrain'); done = localStorage.getItem(`ka-parrain-fait-${user.id}`); } catch { /* ignoré */ }
  if (!code && !done) code = user.user_metadata?.parrain || null;  // code saisi à l'inscription, même si le mail est ouvert sur un autre appareil
  if (!code || done) return;
  try { localStorage.removeItem('ka-parrain'); localStorage.setItem(`ka-parrain-fait-${user.id}`, '1'); } catch { /* ignoré */ }
  const { data } = await sb.rpc('claim_referral', { p_code: code });
  if (data?.ok && data.days > 0) setTimeout(() => toast(`Bienvenue ! ${data.days} jours de Pro offerts grâce à votre parrain.`), 800);
}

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
      await claimReferral(sb, user).catch(() => {});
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
        const { data, error } = await sb.from('app_settings').select('*').eq('id', 1).maybeSingle();
        return error || !data ? fallback : { ...fallback, ...data, support_whatsapp: data.support_whatsapp || SUPPORT_WHATSAPP };
      } catch {
        return fallback;
      }
    })();
  }
  return settingsPromise;
}

// ---------- Quotas ----------
// Sans compte : ANON_DAILY_TRIALS essai(s) par outil et par jour, comptés sur l'appareil.
// Avec compte : limite comptée par le serveur (fonction use_tool), impossible à remettre à zéro.
// Pro : illimité.
const TOOL_NAMES = { scanner: 'le scanner', photo: 'la photo d’identité', pdf: 'la compression PDF', video: 'la compression vidéo', studio: 'le Studio', pdftools: 'les outils PDF', documents: 'les documents', portfolio: 'le portfolio' };
const localDay = () => new Date(Date.now() + 3600_000).toISOString().slice(0, 10); // heure du Niger
const dayKey = (tool, scope) => `ka-${scope}-${tool}-${localDay()}`;
function readLocal(tool, scope) {
  try { return Number(localStorage.getItem(dayKey(tool, scope))) || 0; } catch { return 0; }
}
function bumpLocal(tool, scope) {
  try { localStorage.setItem(dayKey(tool, scope), String(readLocal(tool, scope) + 1)); } catch { /* stockage indisponible */ }
}

let quotaPromise = null;
/** Utilisations restantes aujourd'hui : { pro, limit, remaining: { scanner, photo, pdf, video, studio, pdftools, documents, portfolio } } */
export function getQuota(force = false) {
  if (quotaPromise && !force) return quotaPromise;
  quotaPromise = (async () => {
    const acc = await getAccount();
    if (acc.pro) return { pro: true };
    if (!acc.user) {
      const remaining = {};
      for (const t of Object.keys(TOOL_NAMES)) remaining[t] = Math.max(0, ANON_DAILY_TRIALS - readLocal(t, 'trial'));
      return { pro: false, anonymous: true, limit: ANON_DAILY_TRIALS, remaining };
    }
    try {
      const sb = await db();
      const { data, error } = await sb.rpc('tool_quota');
      if (error) throw error;
      return { ...data, pro: !!data.pro };
    } catch {
      const remaining = {};
      for (const t of Object.keys(TOOL_NAMES)) remaining[t] = Math.max(0, DEFAULT_FREE_DAILY_USES - readLocal(t, 'offline'));
      return { pro: false, offline: true, limit: DEFAULT_FREE_DAILY_USES, remaining };
    }
  })();
  return quotaPromise;
}

/**
 * Consomme une utilisation de l'outil, juste avant de produire le résultat.
 * Renvoie true si autorisé ; sinon affiche la bonne fenêtre (compte ou Pro) et renvoie false.
 */
export async function consumeUse(tool) {
  const acc = await getAccount();
  const name = TOOL_NAMES[tool] || 'cet outil';
  if (acc.suspended) {
    proModal('Votre compte est suspendu. Contactez le support sur WhatsApp.');
    return false;
  }

  // Sans compte : un essai local, puis invitation à créer un compte gratuit
  if (!acc.user) {
    if (readLocal(tool, 'trial') >= ANON_DAILY_TRIALS) {
      accountModal(`Vous avez utilisé votre essai gratuit du jour pour ${name}.`);
      return false;
    }
    bumpLocal(tool, 'trial');
    quotaPromise = null;
    refreshChip();
    return true;
  }

  // Avec compte : décision du serveur
  try {
    const sb = await db();
    const { data, error } = await sb.rpc('use_tool', { p_tool: tool });
    if (error) throw error;
    quotaPromise = null;
    refreshChip();
    if (data.ok) return true;
    if (data.reason === 'suspendu') proModal('Votre compte est suspendu. Contactez le support sur WhatsApp.');
    else if (data.reason === 'maintenance' || data.reason === 'service_off') toast('Ce service est momentanément indisponible.', true);
    else proModal(`Vous avez utilisé vos ${data.limit} utilisations gratuites du jour pour ${name}. Revenez demain ou passez Pro.`);
    return false;
  } catch (e) {
    // Hors connexion : les outils fonctionnent quand même, avec un compteur local de secours
    console.warn('Quota serveur indisponible', e);
    if (acc.pro) return true;
    if (readLocal(tool, 'offline') >= DEFAULT_FREE_DAILY_USES) {
      proModal(`Vous avez atteint la limite gratuite du jour pour ${name}.`);
      return false;
    }
    bumpLocal(tool, 'offline');
    quotaPromise = null;
    refreshChip();
    return true;
  }
}

/** Fenêtre : créer un compte gratuit (pour les visiteurs sans compte). */
export async function accountModal(reason = '') {
  const s = await getSettings();
  document.querySelector('.ka-modal')?.remove();
  const next = encodeURIComponent(location.href);
  const el = document.createElement('div');
  el.className = 'ka-modal';
  el.innerHTML = `
    <div class="ka-modal-box" role="dialog" aria-modal="true" aria-labelledby="ka-acc-title">
      <button class="ka-close" aria-label="Fermer">${icon('close')}</button>
      <h2 id="ka-acc-title">Continuez gratuitement</h2>
      ${reason ? `<p class="ka-reason">${esc(reason)}</p>` : ''}
      <p>Avec un compte gratuit, vous avez <b>${s.free_daily_tool_uses ?? DEFAULT_FREE_DAILY_USES} utilisations par jour</b> de chaque outil.</p>
      <a class="btn primary block" href="${ROOT}compte/?next=${next}#/inscription">Créer un compte gratuit</a>
      <p class="ka-small center" style="margin:.7rem 0 .3rem">Déjà inscrit ? <a href="${ROOT}compte/?next=${next}">Se connecter</a></p>
      <p class="ka-small center">Besoin de plus ? <button class="link ka-go-pro" type="button">Voir l’offre Pro</button></p>
    </div>`;
  const close = () => el.remove();
  el.addEventListener('click', (e) => {
    if (e.target.closest('.ka-go-pro')) { close(); proModal(); return; }
    if (e.target === el || e.target.closest('.ka-close')) close();
  });
  document.body.append(el);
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
      <button class="ka-close" aria-label="Fermer">${icon('close')}</button>
      <h2 id="ka-pro-title">${BRAND} Pro</h2>
      ${reason ? `<p class="ka-reason">${esc(reason)}</p>` : ''}
      <ul class="ka-checks">
        <li>${icon('check')}<span>Tous les outils, sans limite quotidienne</span></li>
        <li>${icon('check')}<span>Gros fichiers, longues vidéos, PDF de plusieurs pages</span></li>
        <li>${icon('check')}<span>Devis et factures illimités dans Facturo</span></li>
        <li>${icon('check')}<span>Détourage photo détaillé : haute précision et réglages fins</span></li>
      </ul>
      <p class="ka-price">${fmt(s.pro_monthly_price)} FCFA <span>par mois</span></p>
      <p class="ka-small">12 mois pour le prix de 10.</p>
      <a class="btn primary block big" href="${ROOT}paiement/">${icon('card')}Payer en ligne</a>
      <details class="ka-direct">
        <summary>Payer par transfert au ${SUPPORT_WHATSAPP_DISPLAY}</summary>
        <p class="ka-small">Envoyez le montant au <b>${SUPPORT_WHATSAPP_DISPLAY}</b> par ${DIRECT_PAYMENT_METHODS.join(', ')}, puis envoyez le reçu sur WhatsApp au même numéro. Nous activons votre abonnement après vérification.</p>
        <a class="btn wa block" target="_blank" rel="noopener" href="${await subscribeLink()}">${icon('message')}Envoyer le reçu sur WhatsApp</a>
      </details>
      ${acc.user ? '' : `<p class="ka-small center" style="margin-top:1rem">L’abonnement est rattaché à votre compte. <a href="${ROOT}compte/?next=${next}">Se connecter</a></p>`}
    </div>`;
  const close = () => el.remove();
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('.ka-close')) close(); });
  document.addEventListener('keydown', function onKey(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onKey); } });
  document.body.append(el);
  el.querySelector('.btn.primary')?.focus();
}

// ---------- En-tête commun ----------
let chipEl = null;
async function refreshChip(toolKey) {
  if (!chipEl) return;
  const acc = await getAccount();
  const tool = toolKey || chipEl.dataset.tool;
  if (acc.pro) {
    chipEl.innerHTML = `${adminLink(acc)}<a class="ka-chip pro" href="${ROOT}compte/">${icon('check')}Pro</a>`;
    return;
  }
  let left = '';
  if (tool) {
    const q = await getQuota();
    const n = q.remaining?.[tool];
    if (n != null) {
      const word = q.anonymous ? `essai${n > 1 ? 's' : ''} gratuit${n > 1 ? 's' : ''}` : `gratuit${n > 1 ? 's' : ''}`;
      left = `<span class="ka-left">${n} ${word} aujourd’hui</span>`;
    }
  }
  chipEl.innerHTML = `${left}${adminLink(acc)}<button class="ka-chip go-pro" type="button">Passer Pro</button>
    ${acc.user ? `<a class="ka-chip" href="${ROOT}compte/">${icon('user')}Mon compte</a>` : `<a class="ka-chip" href="${ROOT}compte/?next=${encodeURIComponent(location.href)}">Se connecter</a>`}`;
  chipEl.querySelector('.go-pro').addEventListener('click', () => proModal());
}
function adminLink(acc) {
  return acc.is_admin ? `<a class="ka-chip ka-admin" href="${ROOT}admin/">Administration</a>` : '';
}
/** Change l'outil affiché dans le compteur (ex. onglets PDF / vidéo). */
export function setHeaderTool(tool) {
  if (!chipEl) return;
  chipEl.dataset.tool = tool;
  refreshChip(tool);
}

export function mountHeader({ title = '', tool = '' } = {}) {
  const header = document.createElement('header');
  header.className = 'ka-top no-print';
  header.innerHTML = `
    <a class="ka-brand" href="${ROOT}"><img class="ka-mark" src="${ROOT}icon.svg" alt="" width="30" height="30">${BRAND}</a>
    ${title ? `<span class="ka-sep">/</span><span class="ka-title">${esc(title)}</span>` : ''}
    <div class="ka-account" data-tool="${esc(tool)}"></div>`;
  document.body.prepend(header);
  chipEl = header.querySelector('.ka-account');
  refreshChip(tool);
  hydrateIcons();
  registerSW();
  import('./services.js').then((m) => m.applyGate()).catch(() => {});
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

export { esc, fmt, icon, hydrateIcons };
