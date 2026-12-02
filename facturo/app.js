import { sb, isConfigured } from './db.js';
import { DEFAULT_COUNTRY_CODE } from './config.js';
import { proModal } from '../shared/account.js';
import('../shared/services.js').then((m) => m.applyGate()).catch(() => {});
import { esc, fmt, money, fmtDate, today, addDays, computeTotals, statusOf, renderInvoice } from './render.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const app = $('#app');
const state = { user: null, company: null, account: null, isAdmin: false, settings: null };

const METHODS = ['Espèces', 'Airtel Money', 'Moov Money', 'Autre mobile money', 'Virement bancaire', 'Chèque', 'Autre'];

// ---------- Utilitaires ----------
function must({ data, error }) {
  if (error) throw error;
  return data;
}

function toast(msg, isError = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = `toast show${isError ? ' error' : ''}`;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.className = 'toast'), 4000);
}

function friendlyError(e) {
  const m = e?.message || String(e);
  if (e?.code === '23503') return 'Impossible : cet élément est utilisé par des documents.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Connexion impossible. Vérifiez votre réseau.';
  if (/Invalid login credentials/i.test(m)) return 'E-mail ou mot de passe incorrect.';
  if (/Email not confirmed/i.test(m)) return 'Confirmez d’abord votre e-mail (lien reçu par mail).';
  return m;
}

const safe = (fn) => async (...args) => {
  try {
    await fn(...args);
  } catch (e) {
    console.error(e);
    toast(friendlyError(e), true);
  }
};

const loader = () => '<div class="loader">Chargement…</div>';
const sumPaid = (d) => (d.payments || []).reduce((s, p) => s + Number(p.amount || 0), 0);
const badge = (st) => `<span class="badge b-${st.key}">${st.label}</span>`;
const stat = (label, value, cls = '') => `<div class="stat ${cls}"><div class="stat-label">${label}</div><div class="stat-value">${value}</div></div>`;

function isPro() {
  return !!state.account?.is_pro && !state.account?.suspended;
}

// ---------- WhatsApp ----------
function waPhone(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 8) d = DEFAULT_COUNTRY_CODE + d;
  return d;
}
function openWhatsApp(phone, text) {
  window.open(`https://wa.me/${waPhone(phone)}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}
const shareLink = (d) => new URL(`view.html?t=${d.share_token}`, location.href.split('#')[0]).href;

function sendMessage(d, client) {
  const what = d.kind === 'facture' ? 'la facture' : 'le devis';
  return `Bonjour ${client?.name || ''},\n\nVeuillez trouver ${what} N° ${d.number} d'un montant de ${money(d.total)}.\n\nConsulter et télécharger : ${shareLink(d)}\n\nCordialement,\n${state.company?.name || ''}`;
}
function reminderMessage(d, client, rest) {
  return `Bonjour ${client?.name || ''},\n\nPetit rappel : la facture N° ${d.number} du ${fmtDate(d.issue_date)}${d.due_date ? `, échue le ${fmtDate(d.due_date)},` : ''} reste due pour un montant de ${money(rest)}.\n\nDétail : ${shareLink(d)}\n\nMerci de votre confiance,\n${state.company?.name || ''}`;
}
function receiptMessage(d, client, paid) {
  return `Bonjour ${client?.name || ''},\n\nNous confirmons la réception de votre paiement de ${money(paid)} pour la facture N° ${d.number}. La facture est soldée.\n\nReçu : ${shareLink(d)}\n\nMerci,\n${state.company?.name || ''}`;
}

async function remind(d, client, rest) {
  openWhatsApp(client?.phone, reminderMessage(d, client, rest));
  must(await sb.from('documents').update({ last_reminder_at: new Date().toISOString() }).eq('id', d.id));
  toast('Relance préparée dans WhatsApp.');
}

// ---------- Démarrage & routage ----------
async function init() {
  $('#logout').addEventListener('click', safe(async () => { must(await sb.auth.signOut()); }));
  app.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-href]');
    if (tr && !e.target.closest('a,button')) location.hash = tr.dataset.href;
  });
  window.addEventListener('hashchange', route);

  if (!isConfigured) {
    app.innerHTML = `<div class="card auth"><h1>Configuration requise</h1>
      <p>Renseignez <code>SUPABASE_URL</code> et <code>SUPABASE_ANON_KEY</code> dans <code>config.js</code>, puis rechargez la page. Les étapes sont dans le README.</p></div>`;
    return;
  }

  const { data } = await sb.auth.getSession();
  state.user = data.session?.user ?? null;
  sb.auth.onAuthStateChange((_event, session) => {
    const before = state.user?.id;
    state.user = session?.user ?? null;
    if (before !== state.user?.id) {
      state.company = null;
      state.account = null;
      state.isAdmin = false;
      state.settings = null;
      setTimeout(route, 0); // ne pas appeler Supabase directement dans ce callback
    }
  });
  route();
}

async function loadAccount() {
  const [company, account, settings] = await Promise.all([
    sb.from('companies').select('*').maybeSingle().then(must),
    sb.rpc('my_account').then(must),
    sb.from('app_settings').select('*').eq('id', 1).maybeSingle().then(must),
  ]);
  state.company = company;
  state.account = account;
  state.isAdmin = !!account?.is_admin;
  state.settings = settings || { free_monthly_docs: 10, pro_monthly_price: 0 };
}

async function route() {
  const nav = $('#nav');
  if (!state.user) {
    nav.hidden = true;
    return renderLogin();
  }
  nav.hidden = false;
  try {
    if (!state.company && !state.loading) {
      state.loading = true;
      app.innerHTML = loader();
      try { await loadAccount(); } finally { state.loading = false; }
    }
    $('#nav-admin').hidden = !state.isAdmin;

    const [path, qs] = (location.hash.slice(1) || '/').split('?');
    const params = new URLSearchParams(qs || '');
    const parts = path.split('/').filter(Boolean);
    const key = parts[0] === 'documents' ? params.get('kind') : parts[0] || 'home';
    $$('#nav [data-r]').forEach((a) => a.classList.toggle('active', a.dataset.r === key));

    renderBanner();

    if (!state.company?.name && !['parametres', 'admin'].includes(parts[0])) {
      location.hash = '#/parametres?first=1';
      return;
    }
    switch (parts[0]) {
      case undefined: return await renderDashboard();
      case 'documents': return await renderList(params.get('kind') === 'devis' ? 'devis' : 'facture');
      case 'nouveau': return await renderEditor(null, params.get('kind') === 'devis' ? 'devis' : 'facture', params);
      case 'doc': return parts[2] === 'modifier' ? await renderEditor(parts[1]) : await renderDoc(parts[1]);
      case 'clients': return await renderClients();
      case 'parametres': return renderSettings(params.get('first'));
      case 'abonnement': return await renderSubscription();
      case 'admin': location.href = '../admin/'; return;
      default: location.hash = '#/';
    }
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="card error-box">Erreur : ${esc(friendlyError(e))}</div>`;
  }
}

function renderBanner() {
  const b = $('#banner');
  const c = state.account;
  let html = '';
  if (c?.suspended) {
    html = 'Votre compte est suspendu : vous ne pouvez plus créer de documents. Contactez le support.';
  } else if (c?.plan === 'pro' && c.plan_until && c.plan_until < today()) {
    html = `Votre abonnement Pro a expiré le ${fmtDate(c.plan_until)}. <a href="../paiement/">Renouveler</a>`;
  } else if (c?.plan === 'pro' && c.plan_until && c.plan_until <= addDays(today(), 5)) {
    html = `Votre abonnement Pro expire le ${fmtDate(c.plan_until)}. <a href="../paiement/">Renouveler</a>`;
  }
  b.innerHTML = html;
  b.hidden = !html;
}

// ---------- Connexion ----------
function renderLogin() {
  app.innerHTML = `
  <div class="auth">
    <div class="brand big">Facturo</div>
    <p class="muted">Devis et factures en FCFA, envoyés sur WhatsApp en quelques secondes.</p>
    <form id="auth-form" class="card stack">
      <label>E-mail<input type="email" name="email" required autocomplete="email"></label>
      <label>Mot de passe<input type="password" name="password" required minlength="6" autocomplete="current-password"></label>
      <button class="btn primary" type="submit" value="login">Se connecter</button>
      <button class="btn" type="submit" value="signup">Créer un compte</button>
      <button class="link small" type="button" id="forgot">Mot de passe oublié ?</button>
    </form>
  </div>`;
  const form = $('#auth-form');
  form.addEventListener('submit', safe(async (e) => {
    e.preventDefault();
    const action = e.submitter?.value || 'login';
    const email = form.elements.email.value.trim();
    const password = form.elements.password.value;
    $$('button', form).forEach((b) => (b.disabled = true));
    try {
      if (action === 'signup') {
        const data = must(await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.href.split('#')[0] } }));
        if (!data.session) toast('Compte créé. Confirmez-le via le lien reçu par e-mail.');
      } else {
        must(await sb.auth.signInWithPassword({ email, password }));
      }
    } finally {
      $$('button', form).forEach((b) => (b.disabled = false));
    }
  }));
  $('#forgot').addEventListener('click', safe(async () => {
    const email = form.elements.email.value.trim();
    if (!email) throw new Error('Saisissez d’abord votre e-mail.');
    must(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split('#')[0] }));
    toast('E-mail de réinitialisation envoyé.');
  }));
}

// ---------- Tableau de bord ----------
async function renderDashboard() {
  app.innerHTML = loader();
  const docs = must(await sb.from('documents')
    .select('id,kind,number,status,issue_date,due_date,total,share_token,created_at,clients(name,phone),payments(amount,paid_on)')
    .order('issue_date', { ascending: false }).order('created_at', { ascending: false }));

  const t = today();
  const month = t.slice(0, 7);
  let billed = 0, cashed = 0, outstanding = 0, pendingQuotes = 0, createdThisMonth = 0;
  const late = [];
  for (const d of docs) {
    if (d.created_at?.slice(0, 7) === month) createdThisMonth++;
    if (d.kind === 'facture' && !['annule', 'brouillon'].includes(d.status)) {
      const paid = sumPaid(d);
      if (d.issue_date?.startsWith(month)) billed += Number(d.total);
      for (const p of d.payments || []) if (p.paid_on?.startsWith(month)) cashed += Number(p.amount);
      const rest = Number(d.total) - paid;
      if (rest > 0) {
        outstanding += rest;
        if (d.due_date && d.due_date < t) late.push({ d, rest });
      }
    }
    if (d.kind === 'devis' && d.status === 'envoye') pendingQuotes++;
  }

  const limit = state.settings?.free_monthly_docs ?? 10;
  const quota = isPro() ? '' : `
    <div class="card quota">
      <div>Plan gratuit : <b>${createdThisMonth} / ${limit}</b> documents ce mois-ci.</div>
      <div class="bar"><span style="width:${Math.min(100, (createdThisMonth / Math.max(limit, 1)) * 100)}%"></span></div>
      <a href="#/abonnement" class="small">Passer en Pro pour un usage illimité</a>
    </div>`;

  app.innerHTML = `
    <div class="page-head">
      <h1>Tableau de bord</h1>
      <div class="row"><a class="btn" href="#/nouveau?kind=devis">+ Devis</a><a class="btn primary" href="#/nouveau?kind=facture">+ Facture</a></div>
    </div>
    ${quota}
    <div class="stats">
      ${stat('Facturé ce mois', money(billed))}
      ${stat('Encaissé ce mois', money(cashed), 'good')}
      ${stat('Reste à encaisser', money(outstanding), outstanding > 0 ? 'warn' : '')}
      ${stat('Devis en attente', pendingQuotes)}
    </div>
    <section class="card">
      <h2>À relancer ${late.length ? `<span class="count">${late.length}</span>` : ''}</h2>
      ${late.length ? `<ul class="list">${late.map(({ d, rest }, i) => `
        <li>
          <a href="#/doc/${d.id}"><b>${esc(d.number)}</b> · ${esc(d.clients?.name || 'Sans client')}<br>
          <span class="muted small">Échue le ${fmtDate(d.due_date)} · reste ${money(rest)}</span></a>
          <button class="btn wa sm" data-late="${i}">Relancer</button>
        </li>`).join('')}</ul>` : '<p class="muted">Aucune facture en retard.</p>'}
    </section>
    <section class="card">
      <h2>Derniers documents</h2>
      ${docTable(docs.slice(0, 8))}
    </section>`;

  $$('[data-late]').forEach((b) => b.addEventListener('click', safe(async () => {
    const { d, rest } = late[Number(b.dataset.late)];
    await remind(d, d.clients, rest);
    b.textContent = 'Relance envoyée';
  })));
}

function docTable(docs) {
  if (!docs.length) return '<p class="muted">Aucun document pour le moment.</p>';
  return `<div class="table-wrap"><table class="data">
    <thead><tr><th>N°</th><th>Client</th><th>Date</th><th class="num">Montant</th><th>Statut</th></tr></thead>
    <tbody>${docs.map((d) => `
      <tr data-href="#/doc/${d.id}">
        <td><a href="#/doc/${d.id}">${esc(d.number)}</a></td>
        <td>${esc(d.clients?.name || '—')}</td>
        <td>${fmtDate(d.issue_date)}</td>
        <td class="num">${fmt(d.total)}</td>
        <td>${badge(statusOf(d, sumPaid(d)))}</td>
      </tr>`).join('')}</tbody></table></div>`;
}

// ---------- Liste ----------
async function renderList(kind) {
  app.innerHTML = loader();
  const docs = must(await sb.from('documents')
    .select('id,kind,number,status,issue_date,due_date,total,clients(name),payments(amount)')
    .eq('kind', kind).order('issue_date', { ascending: false }).order('created_at', { ascending: false }));
  const isF = kind === 'facture';
  app.innerHTML = `
    <div class="page-head">
      <h1>${isF ? 'Factures' : 'Devis'}</h1>
      <div class="row"><button class="btn" id="csv-btn" type="button">Exporter en CSV</button><a class="btn primary" href="#/nouveau?kind=${kind}">+ ${isF ? 'Nouvelle facture' : 'Nouveau devis'}</a></div>
    </div>
    <div class="card">
      <input id="q" type="search" placeholder="Rechercher un numéro ou un client…">
      <div id="tbl"></div>
    </div>`;
  const draw = () => {
    const q = $('#q').value.trim().toLowerCase();
    $('#tbl').innerHTML = docTable(docs.filter((d) =>
      !q || d.number.toLowerCase().includes(q) || (d.clients?.name || '').toLowerCase().includes(q)));
  };
  $('#q').addEventListener('input', draw);
  draw();
  $('#csv-btn').addEventListener('click', () => exportCsv(docs, isF ? 'factures' : 'devis'));
}

/** Exporte la liste en CSV (séparateur point-virgule, lisible dans Excel en français). */
function exportCsv(docs, name) {
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['Numéro', 'Client', 'Date', 'Échéance', 'Montant (FCFA)', 'Payé (FCFA)', 'Reste (FCFA)', 'Statut']];
  for (const d of docs) {
    const paid = sumPaid(d), st = statusOf(d, paid);
    rows.push([d.number, d.clients?.name || '', d.issue_date || '', d.due_date || '', Number(d.total) || 0, paid, Math.max(0, (Number(d.total) || 0) - paid), st.label]);
  }
  const csv = `\ufeff${rows.map((r) => r.map(cell).join(';')).join('\r\n')}`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `${name}-${today()}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---------- Éditeur ----------
async function renderEditor(id, kind, params) {
  app.innerHTML = loader();
  const clients = must(await sb.from('clients').select('id,name').order('name'));
  let doc, lines;
  if (id) {
    doc = must(await sb.from('documents').select('*').eq('id', id).single());
    lines = must(await sb.from('document_lines').select('description,quantity,unit_price').eq('document_id', id).order('position'));
    kind = doc.kind;
  } else {
    const days = state.company?.default_due_days ?? 30;
    doc = {
      kind, client_id: params?.get('client') || '', issue_date: today(), due_date: addDays(today(), days),
      tax_rate: state.company?.default_tax_rate ?? 0, discount: 0, notes: '',
    };
    lines = [];
  }
  lines = lines.map((l) => ({ description: l.description, quantity: Number(l.quantity), unit_price: Number(l.unit_price) }));
  if (!lines.length) lines.push({ description: '', quantity: 1, unit_price: 0 });
  const isF = kind === 'facture';

  app.innerHTML = `
    <div class="page-head"><h1>${id ? `Modifier ${esc(doc.number)}` : isF ? 'Nouvelle facture' : 'Nouveau devis'}</h1></div>
    <form id="ed" class="stack">
      <div class="card grid2">
        <label class="span2">Client
          <select name="client_id">
            <option value="">— Choisir un client —</option>
            ${clients.map((c) => `<option value="${c.id}" ${c.id === doc.client_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
            <option value="__new">+ Nouveau client…</option>
          </select>
        </label>
        <div id="newc" class="grid2 span2" hidden>
          <label>Nom du client<input name="nc_name"></label>
          <label>Téléphone WhatsApp<input name="nc_phone" type="tel" placeholder="ex. 90 12 34 56"></label>
        </div>
        <label>Date<input type="date" name="issue_date" value="${doc.issue_date || ''}" required></label>
        <label>${isF ? 'Échéance' : 'Valable jusqu’au'}<input type="date" name="due_date" value="${doc.due_date || ''}"></label>
      </div>
      <div class="card">
        <h2>Lignes</h2>
        <div class="line head"><span>Désignation</span><span>Qté</span><span>Prix unitaire</span><span class="num">Montant</span><span></span></div>
        <div id="lines"></div>
        <button type="button" class="btn" id="add-line">+ Ajouter une ligne</button>
      </div>
      <div class="card grid2">
        <label>Remise (FCFA)<input type="number" name="discount" min="0" step="1" value="${Number(doc.discount) || 0}"></label>
        <label>TVA (%)<input type="number" name="tax_rate" min="0" max="100" step="0.01" value="${Number(doc.tax_rate) || 0}"></label>
        <label class="span2">Notes (visibles sur le document)<textarea name="notes" rows="2">${esc(doc.notes || '')}</textarea></label>
        <div id="totals" class="span2 totals-box"></div>
      </div>
      <div class="row end">
        <a class="btn" href="${id ? `#/doc/${id}` : `#/documents?kind=${kind}`}">Annuler</a>
        <button class="btn primary" type="submit" id="save-btn">Enregistrer</button>
      </div>
    </form>`;

  const form = $('#ed');
  const f = form.elements;
  const lineAmount = (l) => (Number(l.quantity) || 0) * (Number(l.unit_price) || 0);

  function drawTotals() {
    const t = computeTotals(lines, f.tax_rate.value, f.discount.value);
    $('#totals').innerHTML = `
      <div>Sous-total <b>${money(t.subtotal)}</b></div>
      ${t.discount ? `<div>Remise <b>- ${money(t.discount)}</b></div>` : ''}
      ${t.tax ? `<div>TVA <b>${money(t.tax)}</b></div>` : ''}
      <div class="grand">Total <b>${money(t.total)}</b></div>`;
  }
  function drawLines() {
    $('#lines').innerHTML = lines.map((l, i) => `
      <div class="line">
        <input class="desc" data-i="${i}" data-f="description" placeholder="Désignation" value="${esc(l.description)}">
        <input data-i="${i}" data-f="quantity" type="number" step="any" min="0" value="${l.quantity}" aria-label="Quantité">
        <input data-i="${i}" data-f="unit_price" type="number" step="1" min="0" value="${l.unit_price}" aria-label="Prix unitaire">
        <span class="amt num">${fmt(lineAmount(l))}</span>
        <button type="button" class="icon" data-del="${i}" title="Supprimer la ligne">×</button>
      </div>`).join('');
    drawTotals();
  }

  $('#lines').addEventListener('input', (e) => {
    const el = e.target;
    if (!el.dataset.f) return;
    const l = lines[Number(el.dataset.i)];
    l[el.dataset.f] = el.value;
    el.closest('.line').querySelector('.amt').textContent = fmt(lineAmount(l));
    drawTotals();
  });
  $('#lines').addEventListener('click', (e) => {
    const i = e.target.dataset?.del;
    if (i === undefined) return;
    lines.splice(Number(i), 1);
    if (!lines.length) lines.push({ description: '', quantity: 1, unit_price: 0 });
    drawLines();
  });
  $('#add-line').addEventListener('click', () => {
    lines.push({ description: '', quantity: 1, unit_price: 0 });
    drawLines();
    $$('#lines .desc').at(-1).focus();
  });
  f.discount.addEventListener('input', drawTotals);
  f.tax_rate.addEventListener('input', drawTotals);
  f.client_id.addEventListener('change', () => {
    $('#newc').hidden = f.client_id.value !== '__new';
    if (!$('#newc').hidden) f.nc_name.focus();
  });
  drawLines();

  form.addEventListener('submit', safe(async (e) => {
    e.preventDefault();
    const valid = lines
      .filter((l) => String(l.description).trim())
      .map((l) => ({ description: String(l.description).trim(), quantity: Number(l.quantity) || 0, unit_price: Math.round(Number(l.unit_price) || 0) }));
    if (!valid.length) throw new Error('Ajoutez au moins une ligne avec une désignation.');

    const btn = $('#save-btn');
    btn.disabled = true;
    try {
      let clientId = f.client_id.value;
      if (clientId === '__new') {
        const name = f.nc_name.value.trim();
        if (!name) throw new Error('Indiquez le nom du nouveau client.');
        clientId = must(await sb.from('clients').insert({ name, phone: f.nc_phone.value.trim() || null }).select('id').single()).id;
      }
      if (!clientId) throw new Error('Choisissez un client.');

      const t = computeTotals(valid, f.tax_rate.value, f.discount.value);
      const payload = {
        client_id: clientId, issue_date: f.issue_date.value, due_date: f.due_date.value || null,
        tax_rate: Number(f.tax_rate.value) || 0, discount: t.discount, notes: f.notes.value.trim() || null,
        subtotal: t.subtotal, total: t.total,
      };
      let docId = id;
      if (id) {
        must(await sb.from('documents').update(payload).eq('id', id));
        must(await sb.from('document_lines').delete().eq('document_id', id));
      } else {
        const number = must(await sb.rpc('next_doc_number', { p_kind: kind }));
        docId = must(await sb.from('documents').insert({ ...payload, kind, number }).select('id').single()).id;
      }
      must(await sb.from('document_lines').insert(valid.map((l, i) => ({ ...l, document_id: docId, position: i }))));
      toast('Enregistré.');
      location.hash = `#/doc/${docId}`;
    } finally {
      btn.disabled = false;
    }
  }));
}

// ---------- Fiche document ----------
async function renderDoc(id) {
  app.innerHTML = loader();
  const d = must(await sb.from('documents').select('*, clients(*), payments(*)').eq('id', id).single());
  const lines = must(await sb.from('document_lines').select('*').eq('document_id', id).order('position'));
  const linked = d.kind === 'devis'
    ? must(await sb.from('documents').select('id,number').eq('source_id', id).limit(1).maybeSingle())
    : d.source_id ? must(await sb.from('documents').select('id,number').eq('id', d.source_id).maybeSingle()) : null;

  const isF = d.kind === 'facture';
  const client = d.clients;
  const paid = sumPaid(d);
  const rest = Math.max(0, Number(d.total) - paid);
  const st = statusOf(d, paid);

  const acts = [`<button class="btn wa" data-a="send">Envoyer sur WhatsApp</button>`,
    `<button class="btn" data-a="print">Imprimer / PDF</button>`,
    `<button class="btn" data-a="copy">Copier le lien</button>`];
  if (d.status !== 'annule') acts.push(`<a class="btn" href="#/doc/${d.id}/modifier">Modifier</a>`);
  if (!isF && !linked && d.status !== 'refuse') acts.push(`<button class="btn primary" data-a="convert">Transformer en facture</button>`);
  if (!isF && ['brouillon', 'envoye'].includes(d.status)) {
    acts.push(`<button class="btn" data-a="accept">Marquer accepté</button>`, `<button class="btn" data-a="refuse">Marquer refusé</button>`);
  }
  if (isF && rest > 0 && !['brouillon', 'annule'].includes(d.status)) acts.push(`<button class="btn wa-outline" data-a="remind">Relancer</button>`);
  if (isF && rest === 0 && paid > 0) acts.push(`<button class="btn wa-outline" data-a="receipt">Envoyer le reçu</button>`);
  if (isF && !['brouillon', 'annule'].includes(d.status) && paid === 0) acts.push(`<button class="btn danger-outline" data-a="cancel">Annuler la facture</button>`);
  if (d.status === 'brouillon') acts.push(`<button class="btn danger-outline" data-a="delete">Supprimer</button>`);

  const payments = [...(d.payments || [])].sort((a, b) => a.paid_on.localeCompare(b.paid_on));
  const paySection = isF && d.status !== 'annule' ? `
    <section class="card no-print">
      <h2>Paiements</h2>
      <div class="row wrap gap">
        <div>Total <b>${money(d.total)}</b></div><div>Payé <b class="good">${money(paid)}</b></div><div>Reste <b class="${rest ? 'warn' : ''}">${money(rest)}</b></div>
      </div>
      ${payments.length ? `<ul class="list">${payments.map((p) => `
        <li><span>${fmtDate(p.paid_on)} · ${esc(p.method || '')}${p.reference ? ` · ${esc(p.reference)}` : ''}</span>
        <span><b>${money(p.amount)}</b> <button class="icon" data-delpay="${p.id}" title="Supprimer ce paiement">×</button></span></li>`).join('')}</ul>` : ''}
      ${rest > 0 ? `
      <form id="payf" class="grid4">
        <label>Montant<input type="number" name="amount" min="1" step="1" value="${rest}" required></label>
        <label>Date<input type="date" name="paid_on" value="${today()}" required></label>
        <label>Mode<select name="method">${METHODS.map((m) => `<option>${m}</option>`).join('')}</select></label>
        <label>Référence<input name="reference" placeholder="ID de transaction…"></label>
        <button class="btn primary">Enregistrer le paiement</button>
      </form>` : '<p class="good">Facture soldée.</p>'}
    </section>` : '';

  const linkInfo = linked
    ? `<p class="muted no-print">${isF ? 'Issue du devis' : 'Facture créée'} : <a href="#/doc/${linked.id}">${esc(linked.number)}</a></p>` : '';

  app.innerHTML = `
    <div class="page-head no-print">
      <div><a href="#/documents?kind=${d.kind}" class="muted small">Retour aux ${isF ? 'factures' : 'devis'}</a>
      <h1>${esc(d.number)} ${badge(st)}</h1></div>
    </div>
    <div class="actions no-print">${acts.join('')}</div>
    ${linkInfo}
    <div class="sheet-wrap">${renderInvoice({ document: d, lines, client, company: state.company, paid })}</div>
    ${paySection}`;

  const setStatus = async (status) => must(await sb.from('documents').update({ status }).eq('id', d.id));
  const handlers = {
    send: async () => {
      openWhatsApp(client?.phone, sendMessage(d, client));
      if (d.status === 'brouillon') { await setStatus('envoye'); renderDoc(id); }
    },
    print: () => window.print(),
    copy: async () => { await navigator.clipboard.writeText(shareLink(d)); toast('Lien copié.'); },
    remind: () => remind(d, client, rest),
    receipt: () => openWhatsApp(client?.phone, receiptMessage(d, client, paid)),
    accept: async () => { await setStatus('accepte'); renderDoc(id); },
    refuse: async () => { await setStatus('refuse'); renderDoc(id); },
    cancel: async () => {
      if (!confirm('Annuler cette facture ? Elle restera dans l’historique avec la mention « Annulée ».')) return;
      await setStatus('annule'); renderDoc(id);
    },
    delete: async () => {
      if (!confirm('Supprimer définitivement ce brouillon ?')) return;
      must(await sb.from('documents').delete().eq('id', d.id));
      toast('Brouillon supprimé.');
      location.hash = `#/documents?kind=${d.kind}`;
    },
    convert: async () => {
      const days = state.company?.default_due_days ?? 30;
      const number = must(await sb.rpc('next_doc_number', { p_kind: 'facture' }));
      const nf = must(await sb.from('documents').insert({
        kind: 'facture', number, client_id: d.client_id, issue_date: today(), due_date: addDays(today(), days),
        tax_rate: d.tax_rate, discount: d.discount, notes: d.notes, subtotal: d.subtotal, total: d.total, source_id: d.id,
      }).select('id').single());
      must(await sb.from('document_lines').insert(lines.map((l) => ({
        document_id: nf.id, position: l.position, description: l.description, quantity: l.quantity, unit_price: l.unit_price,
      }))));
      if (d.status !== 'accepte') await setStatus('accepte');
      toast(`Facture ${number} créée.`);
      location.hash = `#/doc/${nf.id}`;
    },
  };
  $$('[data-a]').forEach((b) => b.addEventListener('click', safe(handlers[b.dataset.a])));

  $('#payf')?.addEventListener('submit', safe(async (e) => {
    e.preventDefault();
    const pf = e.target.elements;
    const amount = Math.round(Number(pf.amount.value));
    if (!(amount > 0)) throw new Error('Montant invalide.');
    must(await sb.from('payments').insert({
      document_id: d.id, amount, paid_on: pf.paid_on.value, method: pf.method.value, reference: pf.reference.value.trim() || null,
    }));
    if (d.status === 'brouillon') await setStatus('envoye');
    toast('Paiement enregistré.');
    renderDoc(id);
  }));
  $$('[data-delpay]').forEach((b) => b.addEventListener('click', safe(async () => {
    if (!confirm('Supprimer ce paiement ?')) return;
    must(await sb.from('payments').delete().eq('id', b.dataset.delpay));
    renderDoc(id);
  })));
}

// ---------- Clients ----------
async function renderClients() {
  app.innerHTML = loader();
  const [clients, invoices] = await Promise.all([
    sb.from('clients').select('*').order('name').then(must),
    sb.from('documents').select('client_id,status,total,payments(amount)').eq('kind', 'facture').then(must),
  ]);
  const due = {};
  for (const d of invoices) {
    if (['brouillon', 'annule'].includes(d.status)) continue;
    due[d.client_id] = (due[d.client_id] || 0) + Math.max(0, Number(d.total) - sumPaid(d));
  }

  app.innerHTML = `
    <div class="page-head"><h1>Clients</h1></div>
    <form id="cf" class="card grid2">
      <input type="hidden" name="id">
      <label>Nom / Raison sociale<input name="name" required></label>
      <label>Téléphone WhatsApp<input name="phone" type="tel" placeholder="ex. 90 12 34 56"></label>
      <label>E-mail<input name="email" type="email"></label>
      <label>NIF<input name="nif"></label>
      <label class="span2">Adresse<input name="address"></label>
      <div class="row end span2"><button type="reset" class="btn">Effacer</button><button class="btn primary" id="cf-btn">Ajouter le client</button></div>
    </form>
    <div class="card">
      <input id="q" type="search" placeholder="Rechercher un client…">
      <ul class="list" id="cl"></ul>
    </div>`;

  const form = $('#cf');
  const draw = () => {
    const q = $('#q').value.trim().toLowerCase();
    const list = clients.filter((c) => !q || c.name.toLowerCase().includes(q) || (c.phone || '').includes(q));
    $('#cl').innerHTML = list.length ? list.map((c) => `
      <li>
        <div><b>${esc(c.name)}</b><br><span class="muted small">${esc([c.phone, c.email].filter(Boolean).join(' · '))}</span>
        ${due[c.id] > 0 ? `<br><span class="warn small">Doit ${money(due[c.id])}</span>` : ''}</div>
        <div class="row">
          <a class="btn sm" href="#/nouveau?kind=facture&client=${c.id}">Facturer</a>
          <button class="btn sm" data-edit="${c.id}">Modifier</button>
          <button class="btn sm danger-outline" data-del="${c.id}" title="Supprimer">×</button>
        </div>
      </li>`).join('') : '<li class="muted">Aucun client.</li>';
  };
  $('#q').addEventListener('input', draw);
  draw();

  form.addEventListener('reset', () => setTimeout(() => {
    form.elements.id.value = '';
    $('#cf-btn').textContent = 'Ajouter le client';
  }));
  form.addEventListener('submit', safe(async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(form));
    const row = { name: v.name.trim(), phone: v.phone.trim() || null, email: v.email.trim() || null, nif: v.nif.trim() || null, address: v.address.trim() || null };
    if (v.id) must(await sb.from('clients').update(row).eq('id', v.id));
    else must(await sb.from('clients').insert(row));
    toast(v.id ? 'Client modifié.' : 'Client ajouté.');
    renderClients();
  }));
  $('#cl').addEventListener('click', safe(async (e) => {
    const editId = e.target.dataset.edit;
    const delId = e.target.dataset.del;
    if (editId) {
      const c = clients.find((x) => x.id === editId);
      for (const k of ['id', 'name', 'phone', 'email', 'nif', 'address']) form.elements[k].value = c[k] || '';
      $('#cf-btn').textContent = 'Enregistrer les modifications';
      form.scrollIntoView({ behavior: 'smooth' });
      form.elements.name.focus();
    } else if (delId) {
      if (!confirm('Supprimer ce client ?')) return;
      must(await sb.from('clients').delete().eq('id', delId));
      toast('Client supprimé.');
      renderClients();
    }
  }));
}

// ---------- Paramètres de l'entreprise ----------
function renderSettings(first) {
  const c = state.company || {};
  const v = (k) => esc(c[k] ?? '');
  app.innerHTML = `
    <div class="page-head"><h1>${first ? 'Bienvenue ! Présentez votre entreprise' : 'Paramètres de l’entreprise'}</h1></div>
    ${first ? '<p class="muted">Ces informations apparaîtront sur vos devis et factures. Vous pourrez les modifier plus tard.</p>' : ''}
    <form id="sf" class="card grid2">
      <label class="span2">Nom de l’entreprise *<input name="name" required value="${v('name')}"></label>
      <label>Téléphone<input name="phone" type="tel" value="${v('phone')}"></label>
      <label>E-mail<input name="email" type="email" value="${v('email')}"></label>
      <label class="span2">Adresse<input name="address" value="${v('address')}" placeholder="Quartier, ville"></label>
      <label>NIF<input name="nif" value="${v('nif')}"></label>
      <label>RCCM<input name="rccm" value="${v('rccm')}"></label>
      <label>TVA par défaut (%)<input type="number" name="default_tax_rate" min="0" max="100" step="0.01" value="${c.default_tax_rate ?? 0}"></label>
      <label>Délai de paiement par défaut (jours)<input type="number" name="default_due_days" min="0" value="${c.default_due_days ?? 30}"></label>
      <label>Préfixe des factures<input name="invoice_prefix" maxlength="10" value="${esc(c.invoice_prefix || 'FAC')}"></label>
      <label>Préfixe des devis<input name="quote_prefix" maxlength="10" value="${esc(c.quote_prefix || 'DEV')}"></label>
      <label class="span2">Modalités de paiement
        <textarea name="payment_terms" rows="2" placeholder="Ex. Paiement par Airtel Money au 9X XX XX XX ou par virement bancaire.">${v('payment_terms')}</textarea></label>
      <label class="span2">Pied de page
        <textarea name="footer_note" rows="2" placeholder="Ex. Merci pour votre confiance.">${v('footer_note')}</textarea></label>
      <div class="row end span2"><button class="btn primary">Enregistrer</button></div>
    </form>`;

  const form = $('#sf');
  form.addEventListener('submit', safe(async (e) => {
    e.preventDefault();
    const raw = Object.fromEntries(new FormData(form));
    const row = { user_id: state.user.id };
    for (const [k, val] of Object.entries(raw)) row[k] = String(val).trim() || null;
    row.name = raw.name.trim();
    row.default_tax_rate = Number(raw.default_tax_rate) || 0;
    row.default_due_days = Number(raw.default_due_days) || 0;
    row.invoice_prefix = row.invoice_prefix || 'FAC';
    row.quote_prefix = row.quote_prefix || 'DEV';
    state.company = must(await sb.from('companies').upsert(row).select().single());
    toast('Paramètres enregistrés.');
    if (first) location.hash = '#/';
  }));
}

// ---------- Abonnement (commun à tout le portail) ----------
async function renderSubscription() {
  app.innerHTML = loader();
  const startOfMonth = new Date(`${today().slice(0, 7)}-01T00:00:00`).toISOString();
  const { count } = await sb.from('documents').select('id', { count: 'exact', head: true }).gte('created_at', startOfMonth);
  const a = state.account || {};
  const s = state.settings || {};
  const pro = isPro();
  const limit = s.free_monthly_docs ?? 10;

  app.innerHTML = `
    <div class="page-head"><h1>Abonnement</h1></div>
    <div class="card">
      <h2>Votre plan : ${pro ? '<span class="badge b-paye">Pro</span>' : '<span class="badge b-brouillon">Gratuit</span>'}</h2>
      ${pro ? `<p>Documents illimités${a.plan_until ? ` jusqu’au <b>${fmtDate(a.plan_until)}</b>` : ''}. L’abonnement Pro couvre aussi tous les outils Kayan Aiki.</p>`
            : `<p><b>${count ?? 0} / ${limit}</b> documents créés ce mois-ci.</p>`}
    </div>
    <div class="card">
      <h2>${pro ? 'Prolonger' : 'Passer en Pro'}</h2>
      <ul class="checks">
        <li>Devis et factures illimités</li>
        <li>Tous les outils Kayan Aiki sans limite (scanner, photo d’identité, compression)</li>
      </ul>
      <p class="price">${money(s.pro_monthly_price || 0)} <span class="muted small">/ mois · 12 mois = 10 payés</span></p>
      <div class="row wrap">
        <a class="btn primary" href="../paiement/">Payer en ligne (activation immédiate)</a>
        <button class="btn wa" id="direct" type="button">Paiement direct + reçu WhatsApp</button>
      </div>
    </div>`;
  $('#direct').addEventListener('click', () => proModal());
}

init();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('../sw.js').catch(() => {}));
}
