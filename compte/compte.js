import { mountHeader, getAccount, getSettings, getQuota, proModal, toast, esc, fmt, icon, ROOT } from '../shared/account.js';
import { sb, isConfigured } from '../shared/supabase.js';
import { BRAND } from '../shared/config.js';
import { pollPayment } from '../shared/pay.js';

mountHeader({ title: 'Mon compte' });
const $ = (s) => document.querySelector(s);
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

function friendly(e) {
  const m = e?.message || String(e);
  if (/Invalid login credentials/i.test(m)) return 'E-mail ou mot de passe incorrect.';
  if (/Email not confirmed/i.test(m)) return 'Confirmez d’abord votre e-mail (lien reçu par mail).';
  if (/already registered/i.test(m)) return 'Un compte existe déjà avec cet e-mail. Connectez-vous.';
  if (/Failed to fetch/i.test(m)) return 'Connexion impossible. Vérifiez votre réseau.';
  return m;
}

// ---------- Connexion / inscription ----------
function renderLogin() {
  view.innerHTML = `
    <h1>Connexion</h1>
    <p class="lead">Un seul compte pour tous les outils ${BRAND} et pour Facturo.</p>
    <form id="auth" class="card" style="display:flex;flex-direction:column;gap:.7rem">
      <label>E-mail<input type="email" name="email" required autocomplete="email"></label>
      <label>Mot de passe<input type="password" name="password" required minlength="6" autocomplete="current-password"></label>
      <button class="btn primary big" value="login">Se connecter</button>
      <button class="btn" value="signup">Créer un compte</button>
      <button class="link small" type="button" id="forgot">Mot de passe oublié ?</button>
    </form>`;
  const form = $('#auth');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const action = e.submitter?.value || 'login';
    const email = form.elements.email.value.trim();
    const password = form.elements.password.value;
    form.querySelectorAll('button').forEach((b) => (b.disabled = true));
    try {
      if (action === 'signup') {
        const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.href } });
        if (error) throw error;
        if (!data.session) {
          view.innerHTML = `<div class="card"><h2>Vérifiez vos e-mails</h2><p>Un lien de confirmation a été envoyé à <b>${esc(email)}</b>. Cliquez dessus pour activer votre compte.</p></div>`;
          return;
        }
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      await afterLogin();
    } catch (err) {
      toast(friendly(err), true);
    } finally {
      form.querySelectorAll('button').forEach((b) => (b.disabled = false));
    }
  });
  $('#forgot').addEventListener('click', async () => {
    const email = form.elements.email.value.trim();
    if (!email) return toast('Saisissez d’abord votre e-mail.', true);
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${ROOT}compte/` });
    toast(error ? friendly(error) : 'E-mail de réinitialisation envoyé.', !!error);
  });
}

function renderNewPassword() {
  view.innerHTML = `
    <h1>Nouveau mot de passe</h1>
    <form id="np" class="card" style="display:flex;flex-direction:column;gap:.7rem">
      <label>Nouveau mot de passe<input type="password" name="password" required minlength="6" autocomplete="new-password"></label>
      <button class="btn primary">Enregistrer</button>
    </form>`;
  $('#np').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { error } = await sb.auth.updateUser({ password: e.target.elements.password.value });
    if (error) return toast(friendly(error), true);
    toast('Mot de passe modifié.');
    renderAccount();
  });
}

async function afterLogin() {
  await getAccount(true);
  const next = safeNext();
  if (next) location.href = next;
  else location.href = `${ROOT}compte/`;
}

// ---------- Compte connecté ----------
async function renderAccount() {
  const acc = await getAccount(true);
  if (!acc.user) return renderLogin();
  const s = await getSettings();
  const q = acc.pro ? null : await getQuota(true);
  const quotaLine = q?.remaining
    ? `<p class="small muted">Aujourd’hui : scanner ${q.remaining.scanner}, photo ${q.remaining.photo}, PDF ${q.remaining.pdf}, vidéo ${q.remaining.video}, Studio ${q.remaining.studio}, outils PDF ${q.remaining.pdftools}, documents ${q.remaining.documents}, portfolio ${q.remaining.portfolio} utilisation(s) gratuite(s) restante(s) sur ${q.limit}.</p>`
    : '';
  const { data: payments } = await sb.from('pro_payments').select('reference,months,amount,status,applied,created_at').order('created_at', { ascending: false }).limit(5);
  const plan = acc.suspended
    ? '<span class="warn">Compte suspendu : contactez le support.</span>'
    : acc.pro
      ? `<b class="good">Pro</b>${acc.plan_until ? ` jusqu’au <b>${fmtDate(acc.plan_until)}</b>` : ' (sans date de fin)'}`
      : `<b>Gratuit</b>${acc.plan === 'pro' && acc.plan_until ? ` <span class="warn">(Pro expiré le ${fmtDate(acc.plan_until)})</span>` : ''}`;

  view.innerHTML = `
    <h1>Mon compte</h1>
    <div class="card">
      <p style="margin-top:0">${esc(acc.user.email)}</p>
      <p>Abonnement : ${plan}</p>
      ${quotaLine}
      <div class="row">
        <a class="btn primary" href="${ROOT}paiement/">${acc.pro ? 'Prolonger mon abonnement' : `Passer Pro, ${fmt(s.pro_monthly_price)} FCFA par mois`}</a>
        <button class="btn" id="other-pay" type="button">Payer par transfert</button>
      </div>
    </div>
    <div id="pay-check"></div>
    ${payments?.length ? `<div class="card"><h2>Mes paiements en ligne</h2>
      <ul style="list-style:none;padding:0;margin:0">${payments.map((p) => `
        <li style="display:flex;justify-content:space-between;gap:1rem;padding:.4rem 0;border-top:1px solid var(--border)">
          <span>${fmtDate(p.created_at)}, ${p.months} mois<br><span class="small muted">${esc(p.reference)}</span></span>
          <span><b>${fmt(p.amount)} FCFA</b><br><span class="small ${p.applied ? 'good' : p.status === 'failed' ? 'warn' : 'muted'}">${p.applied ? 'Payé' : { initiated: 'Non finalisé', pending: 'En cours', failed: 'Échoué', refunded: 'Remboursé', succeeded: 'Payé' }[p.status] || p.status}</span></span>
        </li>`).join('')}</ul></div>` : ''}
    <div class="card" id="ref-card"><h2>Inviter des amis</h2><p class="muted small" style="margin:0">Chargement…</p></div>
    <div class="card">
      <h2>Outils</h2>
      <nav class="acc-tools">
        <a href="${ROOT}scanner/">${icon('scan')}<span>Scanner de documents</span>${icon('chevronRight', 'go')}</a>
        <a href="${ROOT}photo-identite/">${icon('idcard')}<span>Photo d’identité</span>${icon('chevronRight', 'go')}</a>
        <a href="${ROOT}compresser/">${icon('compress')}<span>Compresser un PDF ou une vidéo</span>${icon('chevronRight', 'go')}</a>
        <a href="${ROOT}pdf/">${icon('layers')}<span>Outils PDF</span>${icon('chevronRight', 'go')}</a>
        <a href="${ROOT}studio/">${icon('studio')}<span>Studio</span>${icon('chevronRight', 'go')}</a>
        <a href="${ROOT}facturo/">${icon('receipt')}<span>Facturo</span>${icon('chevronRight', 'go')}</a>
      </nav>
    </div>
    ${acc.is_admin ? `
    <div class="card acc-admin">
      <div>
        <h2>Espace administrateur</h2>
        <p class="small muted" style="margin:0">Comptes, abonnements, paiements, statistiques et réglages de la plateforme.</p>
      </div>
      <a class="btn" href="${ROOT}admin/">Ouvrir l’administration</a>
    </div>` : ''}
    <button class="link small" id="logout" type="button" style="color:var(--muted)">Se déconnecter</button>`;
  $('#other-pay').addEventListener('click', () => proModal());
  loadReferral();
  $('#logout').addEventListener('click', async () => {
    await sb.auth.signOut();
    location.href = ROOT;
  });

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

// ---------- Démarrage ----------
if (!isConfigured) {
  view.innerHTML = '<div class="card">Configuration requise : renseignez Supabase dans <code>shared/config.js</code>.</div>';
} else {
  sb.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') setTimeout(renderNewPassword, 0);
  });
  if (location.hash.includes('type=recovery')) renderNewPassword();
  else renderAccount();
}

async function loadReferral() {
  const box = $('#ref-card');
  try {
    const { data, error } = await sb.rpc('my_referral');
    if (error) throw error;
    const link = `${ROOT}?parrain=${data.code}`;
    const msg = `Je te conseille Kayan Aiki : factures, scanner, photo d’identité, CV et plus, gratuit sur téléphone. Inscris-toi avec mon lien et reçois ${data.invitee_days} jours de Pro offerts : ${link}`;
    box.innerHTML = `<h2>Inviter des amis</h2>
      <p class="small muted" style="margin-top:0">Votre ami reçoit <b>${data.invitee_days} jours de Pro</b> à l’inscription. Vous recevez <b>${data.referrer_days} jours de Pro</b> quand il prend son premier abonnement.</p>
      <div class="row"><input id="ref-link" readonly value="${esc(link)}" style="flex:1;min-width:200px;margin:0"><button class="btn" id="ref-copy" type="button">Copier</button><a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">Envoyer sur WhatsApp</a></div>
      <p class="small muted" style="margin-bottom:0">${data.invited} ami(s) inscrit(s), ${data.rewarded} abonné(s) : ${data.rewarded * data.referrer_days} jours gagnés.</p>`;
    $('#ref-copy').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(link); toast('Lien copié.'); } catch { $('#ref-link').select(); }
    });
  } catch (e) {
    console.warn('Parrainage indisponible', e);
    box.remove();
  }
}
