import { mountHeader, getAccount, getSettings, getQuota, proModal, toast, esc, fmt, icon, hydrateIcons, ROOT } from '../shared/account.js';
import { sb, isConfigured } from '../shared/supabase.js';
import { pollPayment } from '../shared/pay.js';

mountHeader({ title: 'Mon compte' });
const $ = (s, r = document) => r.querySelector(s);
const view = $('#view');
const params = new URLSearchParams(location.search);

/** Redirection autorisée uniquement vers une page du portail. */
function safeNext() {
  const n = params.get('next');
  if (!n) return null;
  try {
    const u = new URL(n, location.href);
    return u.origin === location.origin && u.href.startsWith(ROOT) ? u.href : null;
  } catch { return null; }
}

const fmtDate = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '');
const daysUntil = (d) => Math.ceil((new Date(`${String(d).slice(0, 10)}T23:59:59`) - Date.now()) / 864e5);

function friendly(e) {
  const m = e?.message || String(e);
  if (/Invalid login credentials/i.test(m)) return 'E-mail ou mot de passe incorrect.';
  if (/Email not confirmed/i.test(m)) return 'Confirmez d’abord votre e-mail (lien reçu par mail).';
  if (/already registered|already been registered/i.test(m)) return 'Un compte existe déjà avec cet e-mail. Connectez-vous.';
  if (/Failed to fetch/i.test(m)) return 'Connexion impossible. Vérifiez votre réseau.';
  if (/rate limit|too many/i.test(m)) return 'Trop de tentatives. Patientez quelques minutes.';
  if (/Password should be/i.test(m)) return 'Mot de passe trop court ou trop simple.';
  return m;
}

// ---------- Connexion, inscription, mot de passe oublié ----------
const POINTS = [
  ['receipt', 'Tous vos outils au même endroit', 'Factures, scanner, photos, documents, caisse et plus.'],
  ['lock', 'Vos données vous suivent', 'Retrouvez-les sur tous vos appareils.'],
  ['star', 'Gratuit pour commencer', 'Passez Pro seulement quand vous en avez besoin.'],
];

async function giftLine() {
  const s = await getSettings();
  const d = Number(s.referral_invitee_days);
  let code = null;
  try { code = localStorage.getItem('ka-parrain'); } catch { /* ignoré */ }
  return code && d > 0 ? `<div class="au-gift">${icon('star')} Invité par un ami : <b>${d} jour${d > 1 ? 's' : ''} de Pro</b> offerts à l’inscription.</div>` : '';
}

async function authShell(title, sub, body) {
  const gift = await giftLine();
  view.innerHTML = `<div class="au">
    <aside class="au-side">
      <div class="au-brand"><img src="${ROOT}icon.svg" alt="" width="34" height="34">Kayan Aiki</div>
      <div><h2>Un seul compte pour tous vos outils.</h2>
        <ul class="au-points">${POINTS.map(([ic, t, d]) => `<li><span class="ic-wrap">${icon(ic)}</span><span><b>${t}</b>${d}</span></li>`).join('')}</ul></div>
      ${gift}
    </aside>
    <section class="au-main"><h1>${title}</h1><p class="sub">${sub}</p>${body}</section></div>`;
  hydrateIcons(view);
}

const eyeBtn = `<button type="button" class="eye" aria-label="Afficher le mot de passe">${icon('eye')}</button>`;
function bindEye(root) {
  root.querySelectorAll('.pw').forEach((w) => {
    const input = w.querySelector('input'), btn = w.querySelector('.eye');
    btn.addEventListener('click', () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.innerHTML = icon(show ? 'eyeOff' : 'eye');
      btn.setAttribute('aria-label', show ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
    });
  });
}
const GOOGLE = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"/><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z"/><path fill="#FBBC05" d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.05l3.01-2.33z"/><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 9 0 9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"/></svg>';
const APPLE = '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.37 12.6c-.02-2.2 1.8-3.26 1.88-3.31-1.03-1.5-2.62-1.71-3.19-1.73-1.36-.14-2.65.8-3.34.8-.69 0-1.75-.78-2.88-.76-1.48.02-2.85.86-3.61 2.19-1.54 2.67-.39 6.62 1.1 8.79.73 1.06 1.6 2.25 2.74 2.21 1.1-.04 1.52-.71 2.85-.71 1.33 0 1.71.71 2.87.69 1.19-.02 1.94-1.08 2.66-2.15.84-1.23 1.19-2.42 1.2-2.48-.03-.01-2.3-.88-2.28-3.54zM14.2 6.1c.6-.73 1.01-1.75.9-2.76-.87.04-1.92.58-2.54 1.31-.56.65-1.05 1.69-.92 2.69.97.08 1.96-.49 2.56-1.24z"/></svg>';

/** Boutons Google et Apple, affichés seulement si l'administrateur les a activés. */
async function socialBlock(mode) {
  const s = await getSettings();
  const btns = [];
  if (s.auth_google) btns.push(`<button type="button" class="soc" data-provider="google">${GOOGLE}<span>Continuer avec Google</span></button>`);
  if (s.auth_apple) btns.push(`<button type="button" class="soc" data-provider="apple">${APPLE}<span>Continuer avec Apple</span></button>`);
  if (!btns.length) return '';
  return `<div class="socials">${btns.join('')}${mode === 'signup' ? '<p class="small muted" style="margin:.2rem 0 0;text-align:center">En continuant, vous acceptez les conditions d’utilisation et la politique de confidentialité.</p>' : ''}</div><div class="or"><span>ou avec votre e-mail</span></div>`;
}
function bindSocial(root) {
  root.querySelectorAll('[data-provider]').forEach((b) => b.addEventListener('click', async () => {
    const code = root.querySelector('[name=code]')?.value.trim().toUpperCase();
    try { if (code && /^[A-Z0-9]{4,16}$/.test(code)) localStorage.setItem('ka-parrain', code); sessionStorage.setItem('ka-oauth', '1'); } catch { /* ignoré */ }
    b.disabled = true;
    const { error } = await sb.auth.signInWithOAuth({ provider: b.dataset.provider, options: { redirectTo: `${ROOT}compte/${location.search}` } });
    if (error) { toast(friendly(error), true); b.disabled = false; }
  }));
}

const busy = (form, on) => form.querySelectorAll('button').forEach((b) => (b.disabled = on));

function strength(p) {
  let n = 0;
  if (p.length >= 8) n++;
  if (p.length >= 11) n++;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) n++;
  if (/\d/.test(p) && /[^A-Za-z0-9]|[A-Z]/.test(p)) n++;
  return p ? Math.max(1, n) : 0;
}

async function renderLogin() {
  const soc = await socialBlock('login');
  await authShell('Bon retour', 'Connectez-vous pour retrouver vos outils et vos données.', `${soc}
    <form id="login" novalidate>
      <label>E-mail<input type="email" name="email" required autocomplete="email" inputmode="email" placeholder="vous@exemple.com"></label>
      <label>Mot de passe<span class="pw"><input type="password" name="password" required autocomplete="current-password">${eyeBtn}</span></label>
      <div style="text-align:right;margin-top:-.4rem"><a href="#/oubli" class="small">Mot de passe oublié ?</a></div>
      <button class="btn primary big">Se connecter</button>
    </form>
    <p class="switch">Pas encore de compte ? <a href="#/inscription">Créer un compte gratuit</a></p>`);
  bindEye(view); bindSocial(view);
  const form = $('#login');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = form.email.value.trim(), password = form.password.value;
    if (!email || !password) return toast('Saisissez votre e-mail et votre mot de passe.', true);
    busy(form, true);
    try {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
      await afterLogin();
    } catch (err) { toast(friendly(err), true); busy(form, false); }
  });
}

async function renderSignup() {
  let code = '';
  try { code = localStorage.getItem('ka-parrain') || ''; } catch { /* ignoré */ }
  const soc = await socialBlock('signup');
  await authShell('Créer votre compte', 'C’est gratuit et ça prend une minute.', `${soc}
    <form id="signup" novalidate>
      <label>Prénom et nom<input name="name" required autocomplete="name" placeholder="Ibrahim Ly"></label>
      <label>E-mail<input type="email" name="email" required autocomplete="email" inputmode="email" placeholder="vous@exemple.com"></label>
      <label><span>Numéro WhatsApp <span class="opt">(facultatif)</span></span><input type="tel" name="phone" autocomplete="tel" inputmode="tel" placeholder="99 73 56 15"></label>
      <label>Mot de passe<span class="pw"><input type="password" name="password" required minlength="8" autocomplete="new-password">${eyeBtn}</span>
        <span class="meter" id="meter" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="hint" id="pwhint">8 caractères minimum.</span></label>
      <label><span>Code de parrainage <span class="opt">(facultatif)</span></span><input name="code" value="${esc(code)}" maxlength="16" autocapitalize="characters" placeholder="Si un ami vous a invité"></label>
      <label class="terms"><input type="checkbox" name="terms" required><span>J’accepte les <a href="${ROOT}legal/cgu.html" target="_blank" rel="noopener">conditions d’utilisation</a> et la <a href="${ROOT}legal/confidentialite.html" target="_blank" rel="noopener">politique de confidentialité</a>.</span></label>
      <button class="btn primary big">Créer mon compte</button>
    </form>
    <p class="switch">Déjà inscrit ? <a href="#/connexion">Se connecter</a></p>`);
  bindEye(view); bindSocial(view);
  const form = $('#signup'), meter = $('#meter'), hint = $('#pwhint');
  form.password.addEventListener('input', () => {
    const n = strength(form.password.value);
    meter.className = `meter${n ? ` s${n}` : ''}`;
    hint.textContent = !n ? '8 caractères minimum.' : ['', 'Faible : ajoutez des caractères.', 'Correct.', 'Bien.', 'Solide.'][n];
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = form.name.value.trim(), email = form.email.value.trim(), password = form.password.value;
    const phone = form.phone.value.replace(/[^\d+]/g, ''), ref = form.code.value.trim().toUpperCase();
    if (!name) return toast('Indiquez votre prénom et votre nom.', true);
    if (!email) return toast('Indiquez votre e-mail.', true);
    if (password.length < 8) return toast('Le mot de passe doit contenir au moins 8 caractères.', true);
    if (!form.terms.checked) return toast('Acceptez les conditions pour continuer.', true);
    if (ref && !/^[A-Z0-9]{4,16}$/.test(ref)) return toast('Ce code de parrainage n’est pas valide.', true);
    busy(form, true);
    try {
      if (ref) { try { localStorage.setItem('ka-parrain', ref); } catch { /* ignoré */ } }
      const data = { full_name: name, ...(phone ? { phone } : {}), ...(ref ? { parrain: ref } : {}) };
      const { data: res, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: `${ROOT}compte/`, data } });
      if (error) throw error;
      if (res.user && res.user.identities && res.user.identities.length === 0) throw new Error('already registered');
      if (!res.session) return renderCheckMail(email);
      await afterLogin();
    } catch (err) { toast(friendly(err), true); busy(form, false); }
  });
}

async function renderCheckMail(email) {
  await authShell('Vérifiez vos e-mails', 'Une dernière étape pour activer votre compte.', `
    <div class="au-center">
      <div class="big-ic">${icon('mail')}</div>
      <p>Nous avons envoyé un lien de confirmation à <b>${esc(email)}</b>. Ouvrez-le pour activer votre compte.</p>
      <p class="small muted">Rien reçu ? Regardez dans les courriers indésirables, puis renvoyez le lien.</p>
      <button class="btn" id="resend" type="button">Renvoyer le lien</button>
      <p class="switch"><a href="#/connexion">Retour à la connexion</a></p>
    </div>`);
  $('#resend').addEventListener('click', async (e) => {
    e.target.disabled = true;
    const { error } = await sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: `${ROOT}compte/` } });
    toast(error ? friendly(error) : 'Lien renvoyé.', !!error);
    setTimeout(() => { e.target.disabled = false; }, 30000);
  });
}

async function renderForgot() {
  await authShell('Mot de passe oublié', 'Saisissez votre e-mail : nous vous envoyons un lien pour en choisir un nouveau.', `
    <form id="forgot" novalidate>
      <label>E-mail<input type="email" name="email" required autocomplete="email" inputmode="email" placeholder="vous@exemple.com"></label>
      <button class="btn primary big">Envoyer le lien</button>
    </form>
    <p class="switch"><a href="#/connexion">Retour à la connexion</a></p>`);
  const form = $('#forgot');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = form.email.value.trim();
    if (!email) return toast('Saisissez votre e-mail.', true);
    busy(form, true);
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${ROOT}compte/` });
    if (error) { toast(friendly(error), true); busy(form, false); return; }
    form.outerHTML = `<div class="result">${icon('checkCircle')}<span>Si un compte existe avec <b>${esc(email)}</b>, un e-mail vient d’être envoyé.</span></div>`;
    hydrateIcons(view);
  });
}

async function renderNewPassword() {
  await authShell('Nouveau mot de passe', 'Choisissez un mot de passe d’au moins 8 caractères.', `
    <form id="np" novalidate>
      <label>Nouveau mot de passe<span class="pw"><input type="password" name="password" required minlength="8" autocomplete="new-password">${eyeBtn}</span></label>
      <button class="btn primary big">Enregistrer</button>
    </form>`);
  bindEye(view);
  $('#np').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (e.target.password.value.length < 8) return toast('Au moins 8 caractères.', true);
    const { error } = await sb.auth.updateUser({ password: e.target.password.value });
    if (error) return toast(friendly(error), true);
    toast('Mot de passe modifié.');
    history.replaceState(null, '', `${ROOT}compte/`);
    renderAccount();
  });
}

function renderAuth() {
  const r = location.hash.replace(/^#\/?/, '');
  if (r === 'inscription') return renderSignup();
  if (r === 'oubli') return renderForgot();
  return renderLogin();
}

async function afterLogin() {
  await getAccount(true);
  const next = safeNext();
  location.href = next || `${ROOT}compte/`;
}

// ---------- Compte connecté ----------
const TOOLS = [
  ['scan', 'Scanner', 'scanner/'], ['idcard', 'Photo d’identité', 'photo-identite/'], ['file', 'Documents', 'documents/'],
  ['receipt', 'Facturo', 'facturo/'], ['bag', 'Caisse et stock', 'caisse/'], ['studio', 'Studio', 'studio/'],
  ['layers', 'Outils PDF', 'pdf/'], ['compress', 'Compression', 'compresser/'], ['globe', 'Portfolio', 'portfolio/'],
];
const QUOTA_LABELS = { scanner: 'Scanner', photo: 'Photo', pdf: 'Compression', video: 'Vidéo', studio: 'Studio', pdftools: 'Outils PDF', documents: 'Documents', portfolio: 'Portfolio' };

async function renderAccount() {
  const acc = await getAccount(true);
  if (!acc.user) return renderAuth();
  try { if (sessionStorage.getItem('ka-oauth')) { sessionStorage.removeItem('ka-oauth'); const n = safeNext(); if (n) { location.href = n; return; } } } catch { /* ignoré */ }
  const [s, q] = await Promise.all([getSettings(), acc.pro ? null : getQuota(true)]);
  const { data: payments } = await sb.from('pro_payments').select('reference,months,amount,status,applied,created_at').order('created_at', { ascending: false }).limit(5);
  const md = acc.user.user_metadata || {};
  const email = acc.user.email || '';
  const name = md.full_name || md.name || email.split('@')[0];
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
  const left = acc.pro && acc.plan_until ? daysUntil(acc.plan_until) : null;
  const soon = left !== null && left <= 7;

  let plan;
  if (acc.suspended) {
    plan = `<div class="card ac-plan free"><div class="lab">Compte suspendu</div><div class="big">Accès limité</div><p>Contactez le support sur WhatsApp pour retrouver l’accès à vos données.</p></div>`;
  } else if (acc.pro) {
    plan = `<div class="card ac-plan${soon ? ' warn-soon' : ''}"><div class="lab">Abonnement</div><div class="big">Pro${left !== null ? ` : ${left} jour${left > 1 ? 's' : ''} restant${left > 1 ? 's' : ''}` : ''}</div>
      <p>${acc.plan_until ? `Actif jusqu’au ${fmtDate(acc.plan_until)}.` : 'Actif, sans date de fin.'} Utilisation illimitée de tous les outils.</p>
      <a class="btn" href="${ROOT}paiement/">Prolonger mon abonnement</a></div>`;
  } else {
    const use = q?.remaining ? Object.entries(QUOTA_LABELS).map(([k, l]) => {
      const r = q.remaining[k] ?? 0, lim = q.limit || 1, pct = Math.round((r / lim) * 100);
      return `<div><div class="t"><span>${l}</span><span>${r}/${q.limit}</span></div><div class="bar ${r === 0 ? 'zero' : pct <= 34 ? 'low' : ''}"><i style="width:${pct}%"></i></div></div>`;
    }).join('') : '';
    plan = `<div class="card ac-plan free"><div class="lab">Abonnement</div><div class="big">Plan gratuit</div>
      <p class="muted">${acc.plan === 'pro' && acc.plan_until ? `Votre Pro a expiré le ${fmtDate(acc.plan_until)}. ` : ''}${q?.limit ?? 3} utilisations par outil et par jour. Pro : illimité, ${fmt(s.pro_monthly_price)} FCFA par mois.</p>
      <div class="row"><a class="btn primary" href="${ROOT}paiement/">Passer Pro</a><button class="btn" id="other-pay" type="button">Payer par transfert</button></div>
      ${use ? `<div class="ac-use" aria-label="Utilisations restantes aujourd’hui">${use}</div>` : ''}</div>`;
  }

  const STATUS = { initiated: 'Non finalisé', pending: 'En cours', failed: 'Échoué', refunded: 'Remboursé', succeeded: 'Payé' };
  view.innerHTML = `
    <div class="ac-head"><div class="ac-av" aria-hidden="true">${esc(initials)}</div><div><h1>${esc(name)}</h1><p>${esc(email)}</p></div></div>
    <div id="pay-check"></div>
    <div class="ac-grid">
      <div class="ac-col">
        ${plan}
        <div class="card" id="ref-card"><h2 style="margin:0 0 .5rem;font-size:1.1rem">Inviter des amis</h2><p class="muted small" style="margin:0">Chargement…</p></div>
        ${payments?.length ? `<div class="card"><div class="ac-card-h"><h2>Mes paiements</h2></div>
          <ul style="list-style:none;padding:0;margin:0">${payments.map((p) => `<li style="display:flex;justify-content:space-between;gap:1rem;padding:.55rem 0;border-top:1px solid var(--rule)">
            <span>${fmtDate(p.created_at)} · ${p.months} mois<br><span class="small muted">${esc(p.reference)}</span></span>
            <span style="text-align:right"><b>${fmt(p.amount)} FCFA</b><br><span class="small ${p.applied ? 'good' : p.status === 'failed' ? 'warn' : 'muted'}">${p.applied ? 'Payé' : STATUS[p.status] || p.status}</span></span></li>`).join('')}</ul></div>` : ''}
      </div>
      <div class="ac-col">
        <div class="card"><div class="ac-card-h"><h2>Mes outils</h2></div>
          <nav class="ac-tools">${TOOLS.map(([ic, l, href]) => `<a href="${ROOT}${href}"><span class="ic-wrap">${icon(ic)}</span>${l}</a>`).join('')}</nav></div>
        <div class="card ac-set"><div class="ac-card-h"><h2>Paramètres</h2></div>
          <details><summary>Modifier mon profil</summary>
            <form id="prof"><label>Prénom et nom<input name="name" value="${esc(md.full_name || md.name || '')}" autocomplete="name"></label>
            <label>Numéro WhatsApp<input name="phone" type="tel" value="${esc(md.phone || '')}" autocomplete="tel" inputmode="tel"></label>
            <button class="btn primary">Enregistrer</button></form></details>
          <details><summary>Changer le mot de passe</summary>
            <form id="pwf"><label>Nouveau mot de passe<input type="password" name="password" minlength="8" required autocomplete="new-password"></label>
            <button class="btn primary">Mettre à jour</button></form></details>
          <details><summary>Visite guidée</summary><p class="small muted" style="margin:.6rem 0">Revoir les premiers pas pour bien démarrer.</p><button class="btn" id="tour" type="button">Relancer la visite</button></details>
          <div style="border-top:1px solid var(--rule);padding-top:.8rem;margin-top:.4rem"><button class="link small" id="logout" type="button" style="color:var(--muted)">Se déconnecter</button></div>
        </div>
        ${acc.is_admin ? `<div class="card acc-admin"><div><h2 style="margin:0 0 .2rem;font-size:1.05rem">Espace administrateur</h2><p class="small muted" style="margin:0">Comptes, paiements, statistiques et réglages.</p></div><a class="btn" href="${ROOT}admin/">Ouvrir</a></div>` : ''}
      </div>
    </div>`;
  hydrateIcons(view);
  $('#other-pay')?.addEventListener('click', () => proModal());
  $('#logout').addEventListener('click', async () => { await sb.auth.signOut(); location.href = ROOT; });
  $('#tour').addEventListener('click', () => import('../shared/onboarding.js').then((m) => m.openOnboarding({ force: true })));
  $('#prof').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { error } = await sb.auth.updateUser({ data: { full_name: e.target.name.value.trim(), phone: e.target.phone.value.replace(/[^\d+]/g, '') } });
    if (error) return toast(friendly(error), true);
    toast('Profil mis à jour.'); renderAccount();
  });
  $('#pwf').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { error } = await sb.auth.updateUser({ password: e.target.password.value });
    if (error) return toast(friendly(error), true);
    e.target.reset(); toast('Mot de passe modifié.');
  });
  loadReferral();

  // Retour depuis la page de paiement iMoney
  const ref = params.get('ref');
  if (params.get('paiement') === 'retour' && ref && /^KA-[0-9A-F]{24}$/.test(ref)) checkReturn(ref);
}

async function checkReturn(ref) {
  const box = $('#pay-check');
  box.innerHTML = '<div class="card"><h2>Vérification du paiement…</h2><p class="muted small">Cela peut prendre quelques secondes.</p></div>';
  const r = await pollPayment(ref, { every: 5000, tries: 24 });
  if (r?.applied) {
    sessionStorage.removeItem('ka-pay');
    box.innerHTML = `<div class="result" style="margin-bottom:1rem">${icon('checkCircle')}<span><b>Paiement confirmé. Votre abonnement Pro est actif.</b></span></div>`;
    history.replaceState(null, '', `${ROOT}compte/`);
    setTimeout(renderAccount, 1500);
  } else if (r?.status === 'failed') {
    box.innerHTML = '<div class="card"><h2>Paiement échoué</h2><p>Aucun montant n’a été validé. Vous pouvez réessayer.</p></div>';
  } else {
    box.innerHTML = `<div class="card"><h2>Paiement en attente</h2><p>La confirmation n’est pas encore arrivée. Rechargez cette page dans quelques minutes, ou contactez-nous sur WhatsApp avec la référence <b>${esc(ref)}</b>.</p></div>`;
  }
}

async function loadReferral() {
  const box = $('#ref-card');
  try {
    const { data, error } = await sb.rpc('my_referral');
    if (error) throw error;
    const link = `${ROOT}?parrain=${data.code}`;
    const jours = (n) => `${n} jour${n > 1 ? 's' : ''}`;
    const msg = `Je te conseille Kayan Aiki : factures, scanner, photo d’identité, CV, caisse et plus, gratuit sur téléphone. Inscris-toi avec mon lien${data.invitee_days > 0 ? ` et reçois ${jours(data.invitee_days)} de Pro en cadeau` : ''} : ${link}`;
    box.innerHTML = `<div class="ac-card-h"><h2>Inviter des amis</h2></div>
      <p class="small muted" style="margin-top:0">${data.invitee_days > 0 ? `Votre ami reçoit <b>${jours(data.invitee_days)} de Pro</b> à l’inscription. ` : ''}${data.referrer_days > 0 ? `Vous recevez <b>${jours(data.referrer_days)} de Pro</b> quand il prend son premier abonnement.` : ''}</p>
      <div class="row"><input id="ref-link" readonly value="${esc(link)}" style="flex:1;min-width:180px;margin:0"><button class="btn" id="ref-copy" type="button">Copier</button></div>
      <p style="margin:.7rem 0 0"><a class="btn wa block" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">Envoyer sur WhatsApp</a></p>
      <p class="small muted" style="margin-bottom:0">${data.invited} ami(s) inscrit(s), ${data.rewarded} abonné(s) : ${data.rewarded * data.referrer_days} jours gagnés.</p>`;
    $('#ref-copy').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(link); toast('Lien copié.'); } catch { $('#ref-link').select(); }
    });
  } catch (e) {
    console.warn('Parrainage indisponible', e);
    box.remove();
  }
}

// ---------- Démarrage ----------
if (!isConfigured) {
  view.innerHTML = '<div class="card">Configuration requise : renseignez Supabase dans <code>shared/config.js</code>.</div>';
} else {
  sb.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') setTimeout(renderNewPassword, 0);
  });
  window.addEventListener('hashchange', async () => { if (!(await getAccount()).user) renderAuth(); });
  if (location.hash.includes('type=recovery')) renderNewPassword();
  else renderAccount();
}
