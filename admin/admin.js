import { mountHeader, getAccount, toast, whatsappLink, ROOT } from '../shared/account.js';
import { sb, isConfigured } from '../shared/supabase.js';
import { esc, fmt, money, fmtDate, today, addDays } from '../facturo/render.js';
import { ANON_DAILY_TRIALS } from '../shared/config.js';

mountHeader({ title: 'Administration' });

const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const must = ({ data, error }) => { if (error) throw error; return data; };
const stat = (label, value, cls = '') => `<div class="stat ${cls}"><div class="stat-label">${label}</div><div class="stat-value">${value}</div></div>`;
const badge = (st) => `<span class="badge b-${st.key}">${esc(st.label)}</span>`;
const safe = (fn) => async (...a) => { try { await fn(...a); } catch (e) { console.error(e); toast(e.message || String(e), true); } };

const PAY_STATUS = {
  initiated: { key: 'brouillon', label: 'Non finalisé' },
  pending: { key: 'partiel', label: 'En cours' },
  succeeded: { key: 'paye', label: 'Payé' },
  failed: { key: 'retard', label: 'Échoué' },
  refunded: { key: 'annule', label: 'Remboursé' },
};

async function main() {
  if (!isConfigured) {
    app.innerHTML = '<div class="card">Configuration requise : renseignez Supabase dans <code>shared/config.js</code>.</div>';
    return;
  }
  const acc = await getAccount();
  if (!acc.user) {
    app.innerHTML = `<div class="card">Connectez-vous avec un compte administrateur. <a href="${ROOT}compte/?next=${encodeURIComponent(location.href)}">Se connecter</a></div>`;
    return;
  }
  if (!acc.is_admin) {
    app.innerHTML = '<div class="card">Accès réservé aux administrateurs.</div>';
    return;
  }
  await render();
}

async function render() {
  const [stats, users, settings, payments, toolStats] = await Promise.all([
    sb.rpc('admin_stats').then(must),
    sb.rpc('admin_users').then(must),
    sb.from('app_settings').select('*').eq('id', 1).single().then(must),
    sb.rpc('admin_pro_payments').then(must),
    sb.rpc('admin_tool_stats').then(must),
  ]);
  const TOOL_LABEL = { scanner: 'Scanner PDF', photo: 'Photo d’identité', pdf: 'Compression PDF', video: 'Compression vidéo', studio: 'Studio', pdftools: 'Outils PDF', documents: 'Documents', portfolio: 'Portfolio' };
  const t = today();
  const month = t.slice(0, 7);
  const paidMonth = payments.filter((p) => p.applied && String(p.created_at).startsWith(month)).reduce((s, p) => s + Number(p.paid_amount || p.amount), 0);

  const planOf = (u) => {
    if (u.suspended) return { key: 'annule', label: 'Suspendu' };
    if (u.plan === 'pro' && (!u.plan_until || u.plan_until >= t)) return { key: 'paye', label: `Pro${u.plan_until ? ` jusqu’au ${fmtDate(u.plan_until)}` : ''}` };
    if (u.plan === 'pro') return { key: 'retard', label: `Pro expiré (${fmtDate(u.plan_until)})` };
    return { key: 'brouillon', label: 'Gratuit' };
  };

  app.innerHTML = `
    <div class="page-head"><h1>Administration</h1></div>
    <div class="stats">
      ${stat('Utilisateurs', stats.users)}
      ${stat('Nouveaux (30 j)', stats.new_users_30d)}
      ${stat('Actifs Facturo (30 j)', stats.active_30d)}
      ${stat('Abonnés Pro', stats.pro, 'good')}
      ${stat('Pro expirant sous 7 j', stats.pro_expiring, stats.pro_expiring ? 'warn' : '')}
      ${stat('Comptes suspendus', stats.suspended ?? 0)}
      ${stat('Encaissé en ligne ce mois', money(paidMonth), 'good')}
      ${stat('Documents Facturo ce mois', stats.docs_month)}
    </div>

    <section class="card">
      <h2>Utilisateurs</h2>
      <div class="row" style="margin-bottom:.6rem">
        <input id="uq" type="search" placeholder="Rechercher un e-mail, une entreprise, un téléphone…" style="flex:1;min-width:220px;margin:0">
        <select id="uf" style="width:auto"><option value="">Tous</option><option value="pro">Pro actifs</option><option value="gratuit">Gratuits</option><option value="expire">Pro expirés</option><option value="suspendu">Suspendus</option></select>
      </div>
      <div class="table-wrap"><table class="data">
        <thead><tr><th>Compte</th><th>Inscrit</th><th>Dernière connexion</th><th class="num">Docs (mois / total)</th><th class="num">Facturé</th><th>Abonnement</th><th>Actions</th></tr></thead>
        <tbody id="ut"></tbody>
      </table></div>
    </section>

    <section class="card">
      <h2>Utilisation des outils (comptes connectés)</h2>
      <div class="table-wrap"><table class="data">
        <thead><tr><th>Outil</th><th class="num">Aujourd’hui</th><th class="num">7 jours</th><th class="num">30 jours</th><th class="num">Utilisateurs (30 j)</th></tr></thead>
        <tbody>${toolStats.map((r) => `
          <tr><td>${TOOL_LABEL[r.tool] || esc(r.tool)}</td><td class="num">${r.today}</td><td class="num">${r.days7}</td><td class="num">${r.days30}</td><td class="num">${r.users30}</td></tr>`).join('')}</tbody>
      </table></div>
      <p class="note">Les essais sans compte (1 par outil et par jour) ne sont pas comptés ici, car ils restent sur l’appareil du visiteur.</p>
    </section>

    <section class="card">
      <h2>Paiements en ligne (iMoney)</h2>
      ${payments.length ? `<div class="table-wrap"><table class="data">
        <thead><tr><th>Date</th><th>Compte</th><th>Référence</th><th>Durée</th><th class="num">Montant</th><th>Moyen</th><th>Statut</th></tr></thead>
        <tbody>${payments.map((p) => `
          <tr>
            <td>${fmtDate(p.created_at)}</td>
            <td>${esc(p.email)}</td>
            <td class="small">${esc(p.reference)}</td>
            <td>${p.months} mois</td>
            <td class="num">${fmt(p.paid_amount || p.amount)}</td>
            <td class="small">${esc(p.payment_method || '—')}${p.msisdn ? `<br>${esc(p.msisdn)}` : ''}</td>
            <td>${badge(PAY_STATUS[p.status] || { key: 'brouillon', label: p.status })}${p.applied ? ' (activé)' : ''}</td>
          </tr>`).join('')}</tbody></table></div>` : '<p class="muted">Aucun paiement en ligne pour le moment.</p>'}
      <p class="note">Les paiements directs (Nita, Amana, MyNita, AmanaTa, iMoney Finance, Airtel Money) reçus sur WhatsApp s’activent à la main avec les boutons « +1 mois » ou « +12 mois » ci-dessus.</p>
    </section>

    <section class="card">
      <h2>Réglages de la plateforme</h2>
      <form id="af" class="grid2">
        <label>Documents Facturo gratuits par mois<input type="number" name="free_monthly_docs" min="0" value="${settings.free_monthly_docs}"></label>
        <label>Utilisations gratuites par outil et par jour (compte gratuit)<input type="number" name="free_daily_tool_uses" min="0" value="${settings.free_daily_tool_uses ?? 3}"></label>
        <label>Prix Pro mensuel (FCFA)<input type="number" name="pro_monthly_price" min="0" step="1" value="${settings.pro_monthly_price}"></label>
        <label class="span2">Instructions de paiement (affichées aux utilisateurs)
          <textarea name="payment_instructions" rows="3">${esc(settings.payment_instructions || '')}</textarea></label>
        <label>WhatsApp du support<input name="support_whatsapp" type="tel" value="${esc(settings.support_whatsapp || '')}" placeholder="22799735615"></label>
        <div class="row end span2"><button class="btn primary">Enregistrer les réglages</button></div>
      </form>
      <p class="note">Sans compte, chaque visiteur a ${ANON_DAILY_TRIALS} essai par outil et par jour (réglable dans <code>shared/config.js</code>, ANON_DAILY_TRIALS).</p>
    </section>`;

  const draw = () => {
    const q = $('#uq').value.trim().toLowerCase();
    const flt = $('#uf').value;
    const rows = users.filter((u) => {
      if (q && !`${u.email} ${u.company || ''} ${u.phone || ''}`.toLowerCase().includes(q)) return false;
      const k = planOf(u).key;
      return !flt || (flt === 'pro' && k === 'paye') || (flt === 'gratuit' && k === 'brouillon') || (flt === 'expire' && k === 'retard') || (flt === 'suspendu' && k === 'annule');
    });
    $('#ut').innerHTML = rows.length ? rows.map((u) => `
      <tr>
        <td><b>${esc(u.company || '—')}</b><br><span class="small muted">${esc(u.email)}${u.phone ? `<br>${esc(u.phone)}` : ''}</span></td>
        <td>${fmtDate(u.created_at)}</td>
        <td>${u.last_sign_in_at ? fmtDate(u.last_sign_in_at) : '—'}</td>
        <td class="num">${u.docs_month} / ${u.docs_total}</td>
        <td class="num">${fmt(u.billed_total)}</td>
        <td>${badge(planOf(u))}</td>
        <td class="row">
          <button class="btn sm" data-u="${u.user_id}" data-act="pro1">+1 mois Pro</button>
          <button class="btn sm" data-u="${u.user_id}" data-act="pro12">+12 mois</button>
          ${u.plan === 'pro' ? `<button class="btn sm" data-u="${u.user_id}" data-act="free">Gratuit</button>` : ''}
          <button class="btn sm ${u.suspended ? '' : 'danger'}" data-u="${u.user_id}" data-act="${u.suspended ? 'unsuspend' : 'suspend'}">${u.suspended ? 'Réactiver' : 'Suspendre'}</button>
          ${u.phone ? `<a class="btn sm wa" target="_blank" rel="noopener" href="${whatsappLink(u.phone.replace(/\D/g, '').length === 8 ? `227${u.phone}` : u.phone, `Bonjour ${u.company || ''},\n\n`)}">WhatsApp</a>` : ''}
        </td>
      </tr>`).join('') : '<tr><td colspan="7" class="muted">Aucun utilisateur.</td></tr>';
  };
  $('#uq').addEventListener('input', draw);
  $('#uf').addEventListener('change', draw);
  draw();

  $('#ut').addEventListener('click', safe(async (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const u = users.find((x) => x.user_id === b.dataset.u);
    const act = b.dataset.act;
    const activeUntil = u.plan === 'pro' && u.plan_until && u.plan_until >= t ? u.plan_until : t;
    const next = { plan: u.plan, until: u.plan_until, suspended: u.suspended };
    if (act === 'pro1') Object.assign(next, { plan: 'pro', until: addDays(activeUntil, 30) });
    if (act === 'pro12') Object.assign(next, { plan: 'pro', until: addDays(activeUntil, 365) });
    if (act === 'free') Object.assign(next, { plan: 'gratuit', until: null });
    if (act === 'suspend') {
      if (!confirm(`Suspendre ${u.email} ? Il perdra l’accès Pro et ne pourra plus créer de documents.`)) return;
      next.suspended = true;
    }
    if (act === 'unsuspend') next.suspended = false;
    must(await sb.rpc('admin_set_account', { p_user: u.user_id, p_plan: next.plan, p_until: next.until, p_suspended: next.suspended }));
    Object.assign(u, { plan: next.plan, plan_until: next.until, suspended: next.suspended });
    toast(`${u.email} : ${planOf(u).label}`);
    draw();
  }));

  const af = $('#af');
  af.addEventListener('submit', safe(async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(af));
    must(await sb.from('app_settings').update({
      free_monthly_docs: Number(v.free_monthly_docs) || 0,
      free_daily_tool_uses: Math.max(0, Number(v.free_daily_tool_uses) || 0),
      pro_monthly_price: Math.round(Number(v.pro_monthly_price) || 0),
      payment_instructions: v.payment_instructions.trim() || null,
      support_whatsapp: v.support_whatsapp.replace(/\D/g, '') || null,
    }).eq('id', 1));
    toast('Réglages enregistrés.');
  }));
}

main().catch((e) => {
  console.error(e);
  app.innerHTML = `<div class="card">Erreur : ${esc(e.message || String(e))}</div>`;
});
