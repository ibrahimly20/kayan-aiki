import { mountHeader, getAccount, toast, whatsappLink, ROOT, hydrateIcons } from '../shared/account.js';
import { sb, isConfigured } from '../shared/supabase.js';
import { esc, fmt, money, fmtDate, today, addDays } from '../facturo/render.js';
import { ANON_DAILY_TRIALS } from '../shared/config.js';
import { SERVICES } from '../shared/services.js';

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
  mountSidebar(acc.user.email);
  await render();
  hydrateIcons(document);
}

const TOOL_LABEL = { scanner: 'Scanner PDF', photo: 'Photo d’identité', pdf: 'Compression PDF et photo', video: 'Compression vidéo', studio: 'Studio', pdftools: 'Outils PDF', documents: 'Documents', portfolio: 'Portfolio' };
const METHODS = ['Nita', 'Amana', 'MyNita', 'AmanaTa', 'iMoney Finance', 'Airtel Money', 'Espèces', 'Offert'];
const monthLabel = (m) => new Date(`${m}-01T12:00:00`).toLocaleDateString('fr-FR', { month: 'short' });
const csvDownload = (name, head, rows) => {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const blob = new Blob(['﻿' + [head, ...rows].map((r) => r.map(q).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${name}-${today()}.csv` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
const logEvent = (action, target, detail) => sb.rpc('admin_log_event', { p_action: action, p_target: target, p_detail: detail }).then(() => {}, () => {});

function bars(data, { w = 560, h = 150, fmtV = (v) => v, color = '#087443' } = {}) {
  const max = Math.max(1, ...data.map((d) => d.v)), bw = w / data.length;
  return `<svg viewBox="0 0 ${w} ${h + 22}" style="width:100%;height:auto" role="img">${data.map((d, i) => {
    const bh = Math.round((d.v / max) * (h - 18));
    return `<rect x="${i * bw + bw * 0.15}" y="${h - bh}" width="${bw * 0.7}" height="${bh}" rx="3" fill="${color}"><title>${esc(d.l)} : ${fmtV(d.v)}</title></rect>${d.show === false ? '' : `<text x="${i * bw + bw / 2}" y="${h + 15}" text-anchor="middle" font-size="10" fill="#5b616d">${esc(d.l)}</text>`}`;
  }).join('')}</svg>`;
}

const TABS = [
  ['over', 'Vue d’ensemble', 'grid'], ['users', 'Utilisateurs', 'user'], ['pay', 'Paiements', 'card'], ['caisse', 'Caisse', 'bag'],
  ['serv', 'Services', 'sliders'], ['set', 'Réglages', 'pencil'], ['log', 'Journal', 'clock'], ['adm', 'Administrateurs', 'lock'],
];
let activeTab = 'over';
let goTab = () => {};

function mountSidebar(email) {
  document.body.classList.add('adm');
  const nav = document.createElement('aside');
  nav.className = 'adm-side';
  nav.innerHTML = `<div class="adm-brand"><img src="${ROOT}icon.svg" alt="" width="30" height="30"><div><b>Kayan Aiki</b><small>Administration</small></div></div>
    <nav class="adm-nav" aria-label="Administration">${TABS.map(([k, l, ic]) => `<button type="button" data-tab="${k}" class="${k === activeTab ? 'active' : ''}"><span data-icon="${ic}"></span><span>${l}</span><span class="adm-count" data-count="${k}" hidden></span></button>`).join('')}</nav>
    <div class="adm-foot"><a href="${ROOT}"><span data-icon="chevronLeft"></span>Voir le site</a><small>${esc(email || '')}</small></div>`;
  const menu = document.createElement('button');
  menu.className = 'adm-burger no-print'; menu.type = 'button'; menu.setAttribute('aria-label', 'Menu');
  menu.innerHTML = '<span data-icon="grid"></span>';
  const scrim = document.createElement('div'); scrim.className = 'adm-scrim';
  document.body.append(nav, menu, scrim);
  hydrateIcons(document);
  const toggle = (on) => document.body.classList.toggle('adm-open', on);
  menu.addEventListener('click', () => toggle(!document.body.classList.contains('adm-open')));
  scrim.addEventListener('click', () => toggle(false));
  nav.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) { goTab(b.dataset.tab); toggle(false); } });
}

async function render() {
  const [stats, users, settings, payments, toolStats, ov] = await Promise.all([
    sb.rpc('admin_stats').then(must),
    sb.rpc('admin_users').then(must),
    sb.from('app_settings').select('*').eq('id', 1).single().then(must),
    sb.rpc('admin_pro_payments').then(must),
    sb.rpc('admin_tool_stats').then(must),
    sb.rpc('admin_overview').then(must),
  ]);
  const t = today();
  const planOf = (u) => {
    if (u.suspended) return { key: 'annule', label: 'Suspendu' };
    if (u.plan === 'pro' && (!u.plan_until || u.plan_until >= t)) return { key: 'paye', label: `Pro${u.plan_until ? ` jusqu’au ${fmtDate(u.plan_until)}` : ''}` };
    if (u.plan === 'pro') return { key: 'retard', label: `Pro expiré (${fmtDate(u.plan_until)})` };
    return { key: 'brouillon', label: 'Gratuit' };
  };
  const delta = ov.revenue_prev ? Math.round(((ov.revenue_month - ov.revenue_prev) / ov.revenue_prev) * 100) : null;
  const disabled = new Set(settings.disabled_services || []);
  const dayDiff = (d) => Math.round((new Date(`${d}T12:00:00`) - new Date(`${t}T12:00:00`)) / 864e5);
  const relance = users.filter((u) => !u.suspended && u.plan === 'pro' && u.plan_until && dayDiff(u.plan_until) <= 7 && dayDiff(u.plan_until) >= -14)
    .sort((a, b) => a.plan_until.localeCompare(b.plan_until));
  const relanceMsg = (u) => {
    const d = dayDiff(u.plan_until);
    const when = d < 0 ? `a expiré le ${fmtDate(u.plan_until)}` : d === 0 ? 'expire aujourd’hui' : `expire le ${fmtDate(u.plan_until)}`;
    return `Bonjour ${u.company || ''},\n\nVotre abonnement Pro Kayan Aiki ${when}. Pour continuer sans limite, le renouvellement coûte ${fmt(settings.pro_monthly_price)} FCFA par mois (12 mois pour le prix de 10) : ${ROOT}paiement/\n\nMerci de votre confiance.`;
  };
  const waTo = (u) => whatsappLink(u.phone.replace(/\D/g, '').length === 8 ? `227${u.phone}` : u.phone, relanceMsg(u));

  app.innerHTML = `
    <div class="page-head"><h1>Administration</h1></div>
    ${settings.maintenance ? '<div class="card" style="border-color:#e0a030;background:#fff8e8"><b>Mode maintenance actif.</b> Les utilisateurs ne peuvent pas utiliser le site. <a href="#" id="go-serv">Gérer</a></div>' : ''}

    <div id="p-over">
      <div class="stats">
        ${stat('Revenus ce mois', money(ov.revenue_month), 'good')}
        ${stat('Mois précédent', `${money(ov.revenue_prev)}${delta === null ? '' : ` (${delta > 0 ? '+' : ''}${delta} %)`}`)}
        ${stat('Revenus totaux', money(ov.revenue_total))}
        ${stat('Revenu mensuel récurrent estimé', money(ov.mrr))}
        ${stat('Utilisateurs', stats.users)}
        ${stat('Nouveaux (30 j)', stats.new_users_30d)}
        ${stat('Abonnés Pro', stats.pro, 'good')}
        ${stat('Conversion en Pro', `${ov.conversion} %`)}
        ${stat('Commerçants actifs (Caisse, 30 j)', ov.caisse_merchants ?? 0)}
        ${stat('Parrainages (abonnés)', `${ov.referrals ?? 0} (${ov.referrals_rewarded ?? 0})`)}
        ${stat('Pro expirant sous 7 j', stats.pro_expiring, stats.pro_expiring ? 'warn' : '')}
        ${stat('Comptes suspendus', stats.suspended ?? 0)}
        ${stat('Utilisations aujourd’hui', `${ov.uses_today} (${ov.active_today} pers.)`)}
        ${stat('Paiements en attente / échoués', `${ov.payments_open} / ${ov.payments_failed}`, ov.payments_failed ? 'warn' : '')}
      </div>
      <section class="card"><h2>Parcours des nouveaux inscrits (30 jours)</h2>${(() => {
        const o = ov.onboarding || { new30: 0, completed: 0, skipped: 0, tours: {} }, pct = (n) => (o.new30 ? Math.round((n * 100) / o.new30) : 0);
        const names = { facturo: 'Facturo', scanner: 'Scanner', 'photo-identite': 'Photo d’identité', documents: 'Documents', studio: 'Studio', pdf: 'Outils PDF', compresser: 'Compression', portfolio: 'Portfolio', caisse: 'Caisse' };
        const tours = Object.entries(o.tours || {}).sort((x, y) => y[1] - x[1]);
        return `<div class="stats">${stat('Nouveaux inscrits', o.new30)}${stat('Visite d’accueil terminée', `${o.completed} (${pct(o.completed)} %)`, 'good')}${stat('Visite passée', `${o.skipped} (${pct(o.skipped)} %)`)}${stat('Pas encore vue', Math.max(0, o.new30 - o.completed - o.skipped))}</div>
        ${tours.length ? `<p class="small muted" style="margin:.2rem 0 .4rem">Visites d’outils vues (terminées ou passées) :</p><div class="table-wrap"><table class="data"><tbody>${tours.map(([k, n]) => `<tr><td>${names[k] || esc(k)}</td><td class="num">${n}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Aucune visite d’outil enregistrée pour le moment.</p>'}`;
      })()}</section>
      <section class="card"><h2>À relancer (${relance.length})</h2>${relance.length ? `<div class="table-wrap"><table class="data"><tbody>${relance.map((u) => { const d = dayDiff(u.plan_until); return `<tr><td><b>${esc(u.company || u.email)}</b><br><span class="small muted">${esc(u.email)}</span></td><td>${d < 0 ? `<span class="badge b-retard">Expiré depuis ${-d} j</span>` : `<span class="badge b-partiel">${d === 0 ? 'Expire aujourd’hui' : `Expire dans ${d} j`}</span>`}</td><td class="num">${u.phone ? `<a class="btn sm wa" target="_blank" rel="noopener" href="${waTo(u)}">Relancer sur WhatsApp</a>` : '<span class="small muted">Pas de numéro</span>'} <button class="btn sm" data-u="${u.user_id}" data-act="pay">Renouveler</button></td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted">Aucun abonnement à relancer pour le moment.</p>'}</section>
      <section class="card"><h2>Revenus des 12 derniers mois (FCFA)</h2>${bars(ov.months.map((m) => ({ l: monthLabel(m.m), v: Number(m.revenue) })), { fmtV: fmt })}</section>
      <div class="grid2">
        <section class="card"><h2>Inscriptions par mois</h2>${bars(ov.months.map((m) => ({ l: monthLabel(m.m), v: Number(m.signups) })), { color: '#2563a8' })}</section>
        <section class="card"><h2>Utilisations des outils (30 jours)</h2>${bars(ov.uses.map((d, i) => ({ l: d.d.slice(8), v: Number(d.n), show: i % 5 === 0 })), { color: '#b8741a' })}</section>
      </div>
      <section class="card"><h2>Inscriptions (30 jours)</h2>${bars(ov.signups.map((d, i) => ({ l: d.d.slice(8), v: Number(d.n), show: i % 5 === 0 })), { color: '#2563a8', h: 90 })}</section>
      <section class="card"><h2>Utilisation des outils (comptes connectés)</h2>
        <div class="table-wrap"><table class="data">
          <thead><tr><th>Outil</th><th class="num">Aujourd’hui</th><th class="num">7 jours</th><th class="num">30 jours</th><th class="num">Utilisateurs (30 j)</th></tr></thead>
          <tbody>${toolStats.map((r) => `<tr><td>${TOOL_LABEL[r.tool] || esc(r.tool)}</td><td class="num">${r.today}</td><td class="num">${r.days7}</td><td class="num">${r.days30}</td><td class="num">${r.users30}</td></tr>`).join('')}</tbody>
        </table></div>
        <p class="note">Les essais sans compte ne sont pas comptés ici. La Caisse a son propre onglet.</p>
      </section>
    </div>

    <div id="p-users" hidden>
      <section class="card">
        <h2>Utilisateurs (<span id="ucount">${users.length}</span>)</h2>
        <div class="row" style="margin-bottom:.6rem">
          <input id="uq" type="search" placeholder="Rechercher un e-mail, une entreprise, un téléphone…" style="flex:1;min-width:220px;margin:0">
          <select id="uf" style="width:auto"><option value="">Tous</option><option value="pro">Pro actifs</option><option value="gratuit">Gratuits</option><option value="expire">Pro expirés</option><option value="suspendu">Suspendus</option><option value="expire7">Pro expirant sous 7 j</option></select>
          <button class="btn" id="u-csv" type="button">Exporter CSV</button>
        </div>
        <div class="table-wrap"><table class="data">
          <thead><tr><th>Compte</th><th>Inscrit</th><th>Dernière connexion</th><th class="num">Docs (mois / total)</th><th class="num">Facturé</th><th>Abonnement</th><th>Actions</th></tr></thead>
          <tbody id="ut"></tbody>
        </table></div>
      </section>
    </div>

    <div id="p-pay" hidden>
      <section class="card">
        <h2>Paiements</h2>
        <div class="row" style="margin-bottom:.6rem"><button class="btn" id="p-csv" type="button">Exporter CSV</button></div>
        ${payments.length ? `<div class="table-wrap"><table class="data">
          <thead><tr><th>Date</th><th>Compte</th><th>Référence</th><th>Durée</th><th class="num">Montant</th><th>Moyen</th><th>Statut</th></tr></thead>
          <tbody>${payments.map((p) => `<tr>
            <td>${fmtDate(p.created_at)}</td><td>${esc(p.email)}</td><td class="small">${esc(p.reference)}</td><td>${p.months} mois</td>
            <td class="num">${fmt(p.paid_amount ?? p.amount)}</td>
            <td class="small">${esc(p.payment_method || '—')}${p.msisdn ? `<br>${esc(p.msisdn)}` : ''}</td>
            <td>${badge(PAY_STATUS[p.status] || { key: 'brouillon', label: p.status })}${p.applied ? ' (activé)' : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Aucun paiement pour le moment.</p>'}
        <p class="note">Les paiements directs reçus sur WhatsApp s’enregistrent avec « Activer Pro » dans l’onglet Utilisateurs : ils apparaissent ici et comptent dans les revenus.</p>
      </section>
    </div>

    <div id="p-caisse" hidden><section class="card"><h2>Caisse et stock</h2><div id="caissebox" class="muted">Chargement…</div></section></div>

    <div id="p-serv" hidden>
      <section class="card">
        <h2>Services</h2>
        <p class="note" style="margin-top:0">Un service désactivé disparaît pour les utilisateurs (page fermée, carte grisée sur l’accueil) et le serveur refuse aussi les nouvelles utilisations. Vous, administrateur, y avez toujours accès.</p>
        <div class="table-wrap"><table class="data"><tbody>${SERVICES.map((sv) => `<tr><td><b>${esc(sv.label)}</b></td><td class="num"><label class="inline" style="justify-content:flex-end"><input type="checkbox" data-svc="${sv.key}" ${disabled.has(sv.key) ? '' : 'checked'}> ${disabled.has(sv.key) ? 'Désactivé' : 'Actif'}</label></td></tr>`).join('')}</tbody></table></div>
      </section>
      <section class="card">
        <h2>Maintenance et annonce</h2>
        <form id="mf" class="grid2">
          <label class="inline span2"><input type="checkbox" name="maintenance" ${settings.maintenance ? 'checked' : ''}> Mode maintenance (ferme tous les outils aux utilisateurs)</label>
          <label class="span2">Message de maintenance<textarea name="maintenance_message" rows="2" placeholder="Nous revenons dans une heure.">${esc(settings.maintenance_message || '')}</textarea></label>
          <label class="span2">Annonce affichée en haut de toutes les pages (laisser vide pour la retirer)<input name="announcement" maxlength="200" value="${esc(settings.announcement || '')}" placeholder="Promo : 2 mois offerts pour un abonnement de 12 mois"></label>
          <div class="row end span2"><button class="btn primary">Enregistrer</button></div>
        </form>
      </section>
    </div>

    <div id="p-set" hidden>
      <section class="card">
        <h2>Réglages de la plateforme</h2>
        <form id="af" class="grid2">
          <label>Documents Facturo gratuits par mois<input type="number" name="free_monthly_docs" min="0" value="${settings.free_monthly_docs}"></label>
          <label>Utilisations gratuites par outil et par jour (compte gratuit)<input type="number" name="free_daily_tool_uses" min="0" value="${settings.free_daily_tool_uses ?? 3}"></label>
          <label>Prix Pro mensuel (FCFA)<input type="number" name="pro_monthly_price" min="0" step="1" value="${settings.pro_monthly_price}"></label>
          <label>Parrainage : jours offerts à l’invité<input type="number" name="referral_invitee_days" min="0" value="${settings.referral_invitee_days ?? 3}"></label>
          <label>Parrainage : jours gagnés par le parrain (au 1er paiement de l’invité)<input type="number" name="referral_referrer_days" min="0" value="${settings.referral_referrer_days ?? 30}"></label>
          <label>WhatsApp du support<input name="support_whatsapp" type="tel" value="${esc(settings.support_whatsapp || '')}" placeholder="22799735615"></label>
          <label class="span2">Instructions de paiement (affichées aux utilisateurs)<textarea name="payment_instructions" rows="3">${esc(settings.payment_instructions || '')}</textarea></label>
          <div class="row end span2"><button class="btn primary">Enregistrer les réglages</button></div>
        </form>
        <h3 style="margin:1.4rem 0 .5rem">Connexion avec Google et Apple</h3>
        <form id="sf" class="grid2">
          <label class="inline"><input type="checkbox" name="auth_google" ${settings.auth_google ? 'checked' : ''}> Afficher « Continuer avec Google »</label>
          <label class="inline"><input type="checkbox" name="auth_apple" ${settings.auth_apple ? 'checked' : ''}> Afficher « Continuer avec Apple »</label>
          <p class="note span2" style="margin:0">À activer seulement après avoir configuré le fournisseur dans Supabase (Authentication, Providers). Sinon le bouton affichera une erreur aux utilisateurs.</p>
          <div class="row end span2"><button class="btn primary">Enregistrer</button></div>
        </form>
        <p class="note">Sans compte, chaque visiteur a ${ANON_DAILY_TRIALS} essai par outil et par jour (réglable dans <code>shared/config.js</code>).</p>
      </section>
    </div>

    <div id="p-log" hidden><section class="card"><h2>Journal des actions</h2><div id="logbox" class="muted">Chargement…</div></section></div>
    <div id="p-adm" hidden><section class="card"><h2>Administrateurs</h2><div id="admbox" class="muted">Chargement…</div></section></div>

    <dialog id="dlg" style="border:1px solid var(--rule,#ddd);border-radius:14px;padding:1.2rem;max-width:min(640px,94vw);width:100%"></dialog>`;

  // ----- onglets -----
  const loaded = {};
  const showTab = (k) => {
    activeTab = k;
    document.querySelectorAll('.adm-nav [data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === k));
    for (const [id] of TABS) { const el = $(`#p-${id}`); if (el) el.hidden = id !== k; }
    if (k === 'caisse' && !loaded.caisse) { loaded.caisse = 1; loadCaisse(); }
    if (k === 'log' && !loaded.log) { loaded.log = 1; loadLog(); }
    if (k === 'adm' && !loaded.adm) { loaded.adm = 1; loadAdmins(); }
  };
  goTab = showTab;
  showTab(activeTab);
  const setCount = (k, n) => { const c = document.querySelector(`[data-count="${k}"]`); if (c) { c.textContent = n; c.hidden = !n; } };
  setCount('users', relance.length);
  $('#go-serv')?.addEventListener('click', (e) => { e.preventDefault(); showTab('serv'); });

  // ----- utilisateurs -----
  const filtered = () => {
    const q = $('#uq').value.trim().toLowerCase(), flt = $('#uf').value;
    return users.filter((u) => {
      if (q && !`${u.email} ${u.company || ''} ${u.phone || ''}`.toLowerCase().includes(q)) return false;
      const k = planOf(u).key;
      if (flt === 'expire7') return u.plan === 'pro' && u.plan_until && u.plan_until >= t && u.plan_until <= addDays(t, 7);
      return !flt || (flt === 'pro' && k === 'paye') || (flt === 'gratuit' && k === 'brouillon') || (flt === 'expire' && k === 'retard') || (flt === 'suspendu' && k === 'annule');
    });
  };
  const draw = () => {
    const rows = filtered();
    $('#ucount').textContent = rows.length;
    $('#ut').innerHTML = rows.length ? rows.map((u) => `
      <tr>
        <td><a href="#" data-detail="${u.user_id}"><b>${esc(u.company || '—')}</b></a><br><span class="small muted">${esc(u.email)}${u.phone ? `<br>${esc(u.phone)}` : ''}</span></td>
        <td>${fmtDate(u.created_at)}</td>
        <td>${u.last_sign_in_at ? fmtDate(u.last_sign_in_at) : '—'}</td>
        <td class="num">${u.docs_month} / ${u.docs_total}</td>
        <td class="num">${fmt(u.billed_total)}</td>
        <td>${badge(planOf(u))}</td>
        <td class="row">
          <button class="btn sm primary" data-u="${u.user_id}" data-act="pay">Activer Pro</button>
          <button class="btn sm" data-u="${u.user_id}" data-act="detail">Fiche</button>
          ${u.plan === 'pro' ? `<button class="btn sm" data-u="${u.user_id}" data-act="free">Gratuit</button>` : ''}
          <button class="btn sm ${u.suspended ? '' : 'danger'}" data-u="${u.user_id}" data-act="${u.suspended ? 'unsuspend' : 'suspend'}">${u.suspended ? 'Réactiver' : 'Suspendre'}</button>
          ${u.phone ? `<a class="btn sm wa" target="_blank" rel="noopener" href="${whatsappLink(u.phone.replace(/\D/g, '').length === 8 ? `227${u.phone}` : u.phone, `Bonjour ${u.company || ''},\n\n`)}">WhatsApp</a>` : ''}
        </td>
      </tr>`).join('') : '<tr><td colspan="7" class="muted">Aucun utilisateur.</td></tr>';
  };
  $('#uq').addEventListener('input', draw);
  $('#uf').addEventListener('change', draw);
  draw();
  $('#u-csv').addEventListener('click', () => csvDownload('utilisateurs', ['E-mail', 'Entreprise', 'Téléphone', 'Inscrit', 'Dernière connexion', 'Abonnement', 'Docs mois', 'Docs total', 'Facturé'],
    filtered().map((u) => [u.email, u.company, u.phone, fmtDate(u.created_at), u.last_sign_in_at ? fmtDate(u.last_sign_in_at) : '', planOf(u).label, u.docs_month, u.docs_total, u.billed_total])));
  $('#p-csv')?.addEventListener('click', () => csvDownload('paiements', ['Date', 'Compte', 'Référence', 'Mois', 'Montant', 'Moyen', 'Statut', 'Activé'],
    payments.map((p) => [fmtDate(p.created_at), p.email, p.reference, p.months, p.paid_amount ?? p.amount, p.payment_method, (PAY_STATUS[p.status] || { label: p.status }).label, p.applied ? 'oui' : 'non'])));

  const dlg = $('#dlg');
  const reload = async () => { await render(); };

  $('#p-users').addEventListener('click', onUserClick);
  $('#p-over').addEventListener('click', onUserClick);
  async function onUserClick(e) { return safe(userClick)(e); }
  async function userClick(e) {
    const link = e.target.closest('[data-detail]');
    if (link) { e.preventDefault(); return openDetail(link.dataset.detail); }
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const u = users.find((x) => x.user_id === b.dataset.u);
    const act = b.dataset.act;
    if (act === 'detail') return openDetail(u.user_id);
    if (act === 'pay') return openPay(u);
    const next = { plan: u.plan, until: u.plan_until, suspended: u.suspended };
    if (act === 'free') { if (!confirm(`Repasser ${u.email} en gratuit ?`)) return; Object.assign(next, { plan: 'gratuit', until: null }); }
    if (act === 'suspend') { if (!confirm(`Suspendre ${u.email} ? Il perdra l’accès Pro et ne pourra plus utiliser les outils.`)) return; next.suspended = true; }
    if (act === 'unsuspend') next.suspended = false;
    must(await sb.rpc('admin_set_account', { p_user: u.user_id, p_plan: next.plan, p_until: next.until, p_suspended: next.suspended }));
    Object.assign(u, { plan: next.plan, plan_until: next.until, suspended: next.suspended });
    toast(`${u.email} : ${planOf(u).label}`);
    draw();
  }

  function openPay(u) {
    dlg.innerHTML = `<form method="dialog" id="payf" class="grid2"><h2 class="span2" style="margin:0">Activer Pro pour ${esc(u.email)}</h2>
      <label>Durée<select name="months"><option value="1">1 mois</option><option value="3">3 mois</option><option value="6">6 mois</option><option value="12">12 mois (2 offerts)</option></select></label>
      <label>Montant reçu (FCFA)<input name="amount" type="number" min="0" value="${settings.pro_monthly_price}"></label>
      <label>Moyen de paiement<select name="method">${METHODS.map((m) => `<option>${m}</option>`).join('')}</select></label>
      <label>Note ou référence (facultatif)<input name="note" maxlength="80"></label>
      <div class="row end span2"><button class="btn" type="button" id="pay-x">Annuler</button><button class="btn primary" value="ok">Enregistrer et activer</button></div></form>`;
    const f = $('#payf'), setAmount = () => { const m = Number(f.months.value); f.amount.value = settings.pro_monthly_price * (m === 12 ? 10 : m); };
    f.months.addEventListener('change', setAmount); setAmount();
    $('#pay-x').onclick = () => dlg.close();
    f.addEventListener('submit', safe(async (ev) => {
      ev.preventDefault();
      const v = Object.fromEntries(new FormData(f));
      const until = must(await sb.rpc('admin_manual_payment', { p_user: u.user_id, p_months: Number(v.months), p_amount: Math.round(Number(v.amount) || 0), p_method: v.method, p_note: v.note }));
      dlg.close(); toast(`Pro activé${until ? ` jusqu’au ${fmtDate(until)}` : ''}.`); await reload();
    }));
    dlg.showModal();
  }

  async function openDetail(id) {
    const d = must(await sb.rpc('admin_user_detail', { p_user: id }));
    const kinds = Object.entries(d.docs || {});
    dlg.innerHTML = `<h2 style="margin-top:0">${esc(d.company || d.email)}</h2>
      <p class="muted" style="margin-top:-.4rem">${esc(d.email)}${d.phone ? ` · ${esc(d.phone)}` : ''}<br>Inscrit le ${fmtDate(d.created_at)} · dernière connexion ${d.last_sign_in_at ? fmtDate(d.last_sign_in_at) : '—'}</p>
      <p>${badge(planOf(d))}</p>
      <h3>Documents Facturo</h3>${kinds.length ? `<p>${kinds.map(([k, n]) => `${esc(k)} : <b>${n}</b>`).join(' · ')}</p>` : '<p class="muted">Aucun.</p>'}
      <h3>Outils (30 jours)</h3>${d.tools.length ? `<table class="data"><tbody>${d.tools.map((x) => `<tr><td>${TOOL_LABEL[x.tool] || esc(x.tool)}</td><td class="num">${x.n30 || 0}</td><td class="small muted">dernier : ${fmtDate(x.last)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Aucune utilisation.</p>'}
      <h3>Paiements</h3>${d.payments.length ? `<table class="data"><tbody>${d.payments.map((p) => `<tr><td>${fmtDate(p.created_at)}</td><td>${p.months} mois</td><td class="num">${fmt(p.amount)}</td><td class="small">${esc(p.method || '—')}</td><td>${badge(PAY_STATUS[p.status] || { key: 'brouillon', label: p.status })}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Aucun.</p>'}
      <h3>Actions de l’administration</h3>${d.log.length ? `<ul class="small">${d.log.map((l) => `<li>${fmtDate(l.created_at)} : ${esc(l.action)}${l.detail ? ` (${esc(l.detail)})` : ''} par ${esc(l.admin || '—')}</li>`).join('')}</ul>` : '<p class="muted">Aucune.</p>'}
      <div class="row end"><button class="btn primary" id="d-x" type="button">Fermer</button></div>`;
    $('#d-x').onclick = () => dlg.close();
    dlg.showModal();
  }

  // ----- services, maintenance, réglages -----
  $('#p-serv').addEventListener('change', safe(async (e) => {
    const c = e.target.closest('[data-svc]'); if (!c) return;
    const set = new Set(settings.disabled_services || []);
    if (c.checked) set.delete(c.dataset.svc); else set.add(c.dataset.svc);
    must(await sb.from('app_settings').update({ disabled_services: [...set] }).eq('id', 1));
    settings.disabled_services = [...set];
    await logEvent(c.checked ? 'service activé' : 'service désactivé', c.dataset.svc, null);
    c.parentElement.lastChild.textContent = c.checked ? ' Actif' : ' Désactivé';
    toast(`${SERVICES.find((x) => x.key === c.dataset.svc).label} : ${c.checked ? 'activé' : 'désactivé'}`);
  }));
  $('#mf').addEventListener('submit', safe(async (e) => {
    e.preventDefault();
    const f = e.target, patch = { maintenance: f.maintenance.checked, maintenance_message: f.maintenance_message.value.trim() || null, announcement: f.announcement.value.trim() || null };
    if (patch.maintenance && !confirm('Activer la maintenance fermera tous les outils aux utilisateurs. Continuer ?')) return;
    must(await sb.from('app_settings').update(patch).eq('id', 1));
    await logEvent('maintenance/annonce', null, `maintenance=${patch.maintenance}; annonce=${patch.announcement || '-'}`);
    toast('Enregistré.'); await reload();
  }));
  $('#sf').addEventListener('submit', safe(async (e) => {
    e.preventDefault();
    const patch = { auth_google: e.target.auth_google.checked, auth_apple: e.target.auth_apple.checked };
    must(await sb.from('app_settings').update(patch).eq('id', 1));
    await logEvent('connexion sociale', null, `google=${patch.auth_google}; apple=${patch.auth_apple}`);
    toast('Enregistré.');
  }));
  $('#af').addEventListener('submit', safe(async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    const patch = {
      free_monthly_docs: Number(v.free_monthly_docs) || 0,
      free_daily_tool_uses: Math.max(0, Number(v.free_daily_tool_uses) || 0),
      pro_monthly_price: Math.round(Number(v.pro_monthly_price) || 0),
      payment_instructions: v.payment_instructions.trim() || null,
      support_whatsapp: v.support_whatsapp.replace(/\D/g, '') || null,
      referral_invitee_days: Math.max(0, Math.round(Number(v.referral_invitee_days) || 0)),
      referral_referrer_days: Math.max(0, Math.round(Number(v.referral_referrer_days) || 0)),
    };
    must(await sb.from('app_settings').update(patch).eq('id', 1));
    await logEvent('réglages', null, `prix=${patch.pro_monthly_price}; docs/mois=${patch.free_monthly_docs}; outils/jour=${patch.free_daily_tool_uses}`);
    toast('Réglages enregistrés.');
  }));

  // ----- caisse -----
  let caisseRows = [];
  async function loadCaisse() {
    const c = must(await sb.rpc('admin_caisse_overview'));
    caisseRows = c.rows;
    $('#caissebox').innerHTML = `<div class="stats">${stat('Commerçants', c.merchants)}${stat('Actifs (30 j)', c.active30)}${stat('Ventes (30 j)', c.sales30)}${stat('Volume encaissé (30 j)', money(c.volume30))}${stat('Produits enregistrés', c.products)}</div>
      <div class="row" style="margin-bottom:.6rem"><input id="cq" type="search" placeholder="Rechercher un e-mail ou une boutique…" style="flex:1;min-width:220px;margin:0"><button class="btn" id="c-csv" type="button">Exporter CSV</button></div>
      <div class="table-wrap"><table class="data"><thead><tr><th>Commerçant</th><th class="num">Produits</th><th class="num">Ventes 30 j</th><th class="num">Encaissé 30 j</th><th class="num">Dépenses 30 j</th><th class="num">Crédits ouverts</th><th>Dernière vente</th><th></th></tr></thead><tbody id="ctb"></tbody></table></div>
      <p class="note">Vous voyez des totaux par commerçant, pas le détail des tickets ni les noms de leurs clients. Pour couper la Caisse à tout le monde, utilisez l’onglet Services.</p>`;
    const draw2 = () => {
      const q = $('#cq').value.trim().toLowerCase();
      const rows = caisseRows.filter((r) => !q || `${r.email} ${r.shop}`.toLowerCase().includes(q));
      $('#ctb').innerHTML = rows.length ? rows.map((r) => `<tr><td><b>${esc(r.shop || '—')}</b><br><span class="small muted">${esc(r.email)}</span></td><td class="num">${r.products}</td><td class="num">${r.sales30}</td><td class="num">${fmt(r.revenue30)}</td><td class="num">${fmt(r.expenses30)}</td><td class="num">${fmt(r.credit_open)}</td><td class="small">${r.last_sale ? fmtDate(r.last_sale) : '—'}</td><td class="num"><button class="btn sm danger" data-purge="${r.user_id}" data-mail="${esc(r.email)}" type="button">Effacer</button></td></tr>`).join('') : '<tr><td colspan="8" class="muted">Aucun commerçant.</td></tr>';
    };
    $('#cq').addEventListener('input', draw2); draw2();
    $('#c-csv').addEventListener('click', () => csvDownload('caisse', ['E-mail', 'Boutique', 'Produits', 'Ventes 30 j', 'Encaissé 30 j', 'Dépenses 30 j', 'Crédits ouverts', 'Dernière vente', 'Ventes totales'],
      caisseRows.map((r) => [r.email, r.shop, r.products, r.sales30, r.revenue30, r.expenses30, r.credit_open, r.last_sale ? fmtDate(r.last_sale) : '', r.sales_total])));
  }
  $('#p-caisse').addEventListener('click', safe(async (e) => {
    const b = e.target.closest('[data-purge]'); if (!b) return;
    if (!confirm(`Effacer définitivement toutes les données de caisse de ${b.dataset.mail} (produits, ventes, dépenses) ? Cette action est irréversible.`)) return;
    must(await sb.rpc('admin_caisse_purge', { p_user: b.dataset.purge })); toast('Données effacées.'); loadCaisse();
  }));

  // ----- journal et administrateurs -----
  async function loadLog() {
    const rows = must(await sb.rpc('admin_audit'));
    $('#logbox').innerHTML = rows.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Date</th><th>Admin</th><th>Action</th><th>Cible</th><th>Détail</th></tr></thead><tbody>${rows.map((r) => `<tr><td class="small">${new Date(r.created_at).toLocaleString('fr-FR')}</td><td class="small">${esc(r.admin_email || '—')}</td><td>${esc(r.action)}</td><td class="small">${esc(r.target || '')}</td><td class="small">${esc(r.detail || '')}</td></tr>`).join('')}</tbody></table></div>` : 'Aucune action enregistrée.';
  }
  async function loadAdmins() {
    const rows = must(await sb.rpc('admin_admins'));
    $('#admbox').innerHTML = `<table class="data"><tbody>${rows.map((r) => `<tr><td>${esc(r.email)}</td><td class="small">depuis le ${fmtDate(r.created_at)}</td><td class="num"><button class="btn sm danger" data-rm="${r.user_id}" data-mail="${esc(r.email)}">Retirer</button></td></tr>`).join('')}</tbody></table>
      <form id="addadm" class="row" style="margin-top:.8rem"><input type="email" name="email" required placeholder="E-mail d’un compte existant" style="flex:1;margin:0"><button class="btn primary">Ajouter un administrateur</button></form>
      <p class="note">La personne doit déjà avoir un compte. Elle aura un accès complet à cette page.</p>`;
  }
  $('#p-adm').addEventListener('click', safe(async (e) => {
    const b = e.target.closest('[data-rm]'); if (!b) return;
    if (!confirm(`Retirer les droits d’administrateur à ${b.dataset.mail} ?`)) return;
    must(await sb.rpc('admin_remove_admin', { p_user: b.dataset.rm })); toast('Administrateur retiré.'); loadAdmins();
  }));
  $('#p-adm').addEventListener('submit', safe(async (e) => {
    if (e.target.id !== 'addadm') return; e.preventDefault();
    must(await sb.rpc('admin_add_admin', { p_email: e.target.email.value })); toast('Administrateur ajouté.'); loadAdmins();
  }));
}

main().catch((e) => {
  console.error(e);
  app.innerHTML = `<div class="card">Erreur : ${esc(e.message || String(e))}</div>`;
});
