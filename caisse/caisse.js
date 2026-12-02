import { mountHeader, getAccount, toast, downloadBlob, esc, icon, hydrateIcons, whatsappLink, ROOT } from '../shared/account.js';
import { sb, isConfigured } from '../shared/supabase.js';

mountHeader({ title: 'Caisse', tool: '' });
const $ = (s) => document.querySelector(s);
const KEY = 'ka-caisse';
const fmt = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const num = (v) => Math.max(0, Math.round(Number(String(v).replace(/[^\d.-]/g, '')) || 0));
const dayKey = (t) => new Date(t).toLocaleDateString('sv-SE'); // AAAA-MM-JJ en heure locale
const MODES = [['cash', 'Espèces'], ['mobile', 'Mobile money'], ['credit', 'À crédit']];
const modeLabel = (m) => (MODES.find((x) => x[0] === m) || [, m])[1];

// ---------- données (enregistrées sur le compte) ----------
let D = { shop: '', products: [], sales: [], expenses: [] };
const must = ({ data, error }) => { if (error) throw error; return data; };
const run = (fn) => async (...a) => { try { await fn(...a); } catch (e) { console.error(e); toast(e.message || 'Une erreur est survenue. Vérifiez votre connexion.', true); } };
const toProduct = (r) => ({ id: r.id, name: r.name, price: r.price, cost: r.cost, stock: r.stock, min: r.min_stock, track: r.track });
const toRow = (p, uid) => ({ id: p.id, user_id: uid, name: p.name, price: p.price, cost: p.cost, stock: p.stock, min_stock: p.min, track: p.track });
const toSale = (r) => ({ id: r.id, t: Date.parse(r.created_at), total: r.total, mode: r.mode, client: r.client, paid: r.paid, paidAt: r.paid_at ? Date.parse(r.paid_at) : null, lines: r.lines });
async function fetchAll(table, order) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const rows = must(await sb.from(table).select('*').order(order, { ascending: false }).range(from, from + 999));
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}
let UID = null;
async function load() {
  const [shop, prods, sales, exps] = await Promise.all([
    sb.from('caisse_shops').select('name').maybeSingle().then(must),
    sb.from('caisse_products').select('*').order('name').then(must),
    fetchAll('caisse_sales', 'created_at'),
    fetchAll('caisse_expenses', 'spent_at'),
  ]);
  D = { shop: shop?.name || '', products: prods.map(toProduct), sales: sales.map(toSale).sort((a, b) => a.t - b.t), expenses: exps.map((x) => ({ id: x.id, t: Date.parse(x.spent_at), label: x.label, amount: x.amount })) };
}
/** Envoie un jeu de données complet (migration depuis l'appareil ou restauration d'une sauvegarde). */
async function importAll(src) {
  const uuid = (v) => (/^[0-9a-f-]{36}$/i.test(String(v)) ? v : crypto.randomUUID());
  const map = new Map();
  const prods = (src.products || []).map((p) => { const id = uuid(p.id); map.set(p.id, id); return toRow({ id, name: String(p.name).slice(0, 120), price: num(p.price), cost: num(p.cost), stock: num(p.stock), min: num(p.min), track: p.track !== false }, UID); });
  const sales = (src.sales || []).map((x) => ({ id: uuid(x.id), user_id: UID, created_at: new Date(x.t).toISOString(), total: num(x.total), mode: ['cash', 'mobile', 'credit'].includes(x.mode) ? x.mode : 'cash', client: String(x.client || '').slice(0, 120), paid: x.paid !== false, paid_at: x.paid !== false ? new Date(x.paidAt || x.t).toISOString() : null, lines: (x.lines || []).map((l) => ({ ...l, pid: map.get(l.pid) || null })) }));
  const exps = (src.expenses || []).filter((x) => num(x.amount) > 0).map((x) => ({ id: uuid(x.id), user_id: UID, spent_at: new Date(x.t).toISOString(), label: String(x.label || 'Dépense').slice(0, 160), amount: num(x.amount) }));
  const chunk = async (table, rows) => { for (let i = 0; i < rows.length; i += 400) must(await sb.from(table).insert(rows.slice(i, i + 400))); };
  await chunk('caisse_products', prods); await chunk('caisse_sales', sales); await chunk('caisse_expenses', exps);
  if (src.shop) must(await sb.from('caisse_shops').upsert({ user_id: UID, name: String(src.shop).slice(0, 120), updated_at: new Date().toISOString() }));
}

const T = { cart: [], mode: 'cash', client: '', edit: null, period: 'today', last: null };

// ---------- onglets ----------
function go(t) {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.t === t));
  for (const k of ['sale', 'products', 'credit', 'expenses', 'report']) $(`#v-${k}`).hidden = k !== t;
  ({ sale: viewSale, products: viewProducts, credit: viewCredit, expenses: viewExpenses, report: viewReport })[t]();
  hydrateIcons(document);
}
$('#tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) go(b.dataset.t); });

// ---------- vente ----------
const cartTotal = () => T.cart.reduce((a, l) => a + l.qty * l.price, 0);
function viewSale() {
  const tiles = D.products.map((p) => {
    const out = p.track && p.stock <= 0, low = p.track && p.stock > 0 && p.stock <= p.min;
    return `<button class="tile ${low ? 'low' : ''}" data-add="${p.id}" ${out ? 'disabled' : ''}><b>${esc(p.name)}</b><span>${fmt(p.price)} FCFA</span><small>${p.track ? (out ? 'Rupture' : `Stock : ${p.stock}${low ? ' (bas)' : ''}`) : 'Service'}</small></button>`;
  }).join('') || '<p class="muted">Ajoutez vos produits dans l’onglet Produits pour commencer à vendre.</p>';
  $('#v-sale').innerHTML = `<div class="sale"><div><div class="tiles">${tiles}</div></div>
    <div class="card ticket"><h2>Ticket</h2>
      <div id="lines">${T.cart.length ? T.cart.map((l, i) => `<div class="line"><span><b>${esc(l.name)}</b><br><small class="muted">${fmt(l.price)} FCFA</small></span><span class="qty"><button data-q="${i}" data-d="-1" aria-label="Moins">−</button><span>${l.qty}</span><button data-q="${i}" data-d="1" aria-label="Plus">+</button></span><b>${fmt(l.qty * l.price)}</b></div>`).join('') : '<p class="muted">Touchez un produit pour l’ajouter.</p>'}</div>
      <div class="total"><span>Total</span><span>${fmt(cartTotal())} FCFA</span></div>
      <div class="modes" id="modes">${MODES.map(([k, l]) => `<button type="button" data-m="${k}" class="${T.mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <label>Client ${T.mode === 'credit' ? '(obligatoire)' : '(facultatif)'}<input id="client" value="${esc(T.client)}" placeholder="Nom du client"></label>
      <button class="btn primary big block" id="pay" type="button" ${T.cart.length ? '' : 'disabled'}>Encaisser</button>
      ${T.last ? `<div class="result" style="margin-top:.8rem">${icon('checkCircle')}<span>Vente de <b>${fmt(T.last.total)} FCFA</b> enregistrée.<br><a href="#" id="share-last">Envoyer le reçu sur WhatsApp</a></span></div>` : ''}
    </div></div>`;
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-add]');
  if (a) { const p = D.products.find((x) => x.id === a.dataset.add), l = T.cart.find((x) => x.pid === p.id); if (l) { if (!p.track || l.qty < p.stock) l.qty++; else toast('Stock insuffisant.', true); } else T.cart.push({ pid: p.id, name: p.name, price: p.price, cost: p.cost, qty: 1 }); T.last = null; return viewSale(); }
  const q = e.target.closest('[data-q]');
  if (q) { const l = T.cart[Number(q.dataset.q)], p = D.products.find((x) => x.id === l.pid), n = l.qty + Number(q.dataset.d); if (n <= 0) T.cart.splice(Number(q.dataset.q), 1); else if (p && p.track && n > p.stock) toast('Stock insuffisant.', true); else l.qty = n; return viewSale(); }
  const m = e.target.closest('#modes [data-m]'); if (m) { T.mode = m.dataset.m; return viewSale(); }
  if (e.target.id === 'pay') return pay();
  if (e.target.id === 'share-last') { e.preventDefault(); shareReceipt(T.last); }
});
document.addEventListener('input', (e) => { if (e.target.id === 'client') T.client = e.target.value; });
const pay = run(async () => {
  if (!T.cart.length) return;
  if (T.mode === 'credit' && !T.client.trim()) return toast('Indiquez le nom du client pour une vente à crédit.', true);
  const btn = $('#pay'); if (btn) btn.disabled = true;
  try {
    const r = must(await sb.rpc('caisse_record_sale', { p_lines: T.cart.map((l) => ({ pid: l.pid, qty: l.qty })), p_mode: T.mode, p_client: T.client.trim() }));
    for (const [id, st] of Object.entries(r.stock || {})) { const p = D.products.find((x) => x.id === id); if (p) p.stock = st; }
    const sale = { id: r.id, t: Date.parse(r.t), lines: r.lines, total: r.total, mode: T.mode, client: T.client.trim(), paid: T.mode !== 'credit' };
    D.sales.push(sale); T.last = sale; T.cart = []; T.client = '';
  } finally { viewSale(); }
});

function receiptText(s) {
  return `${D.shop ? `*${D.shop}*\n` : ''}Reçu du ${new Date(s.t).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}\n${s.lines.map((l) => `${l.qty} x ${l.name} : ${fmt(l.qty * l.price)} FCFA`).join('\n')}\n*Total : ${fmt(s.total)} FCFA* (${modeLabel(s.mode)}${s.paid ? '' : ', reste à payer'})\nMerci de votre confiance.`;
}
function shareReceipt(s) { window.open(whatsappLink('', receiptText(s)).replace('wa.me//', 'wa.me/'), '_blank', 'noopener'); }

// ---------- produits ----------
function viewProducts() {
  const e = T.edit && D.products.find((p) => p.id === T.edit), v = e || { name: '', price: '', cost: '', stock: '', min: 3, track: true };
  $('#v-products').innerHTML = `<div class="card"><h2>${e ? 'Modifier le produit' : 'Nouveau produit'}</h2>
    <label>Nom de la boutique (pour les reçus)<input id="shop" value="${esc(D.shop)}" placeholder="Boutique Al Kheir"></label>
    <div class="form" id="pform" style="margin-top:.8rem">
      <label>Nom du produit<input id="p-name" value="${esc(v.name)}"></label>
      <label>Prix de vente (FCFA)<input id="p-price" inputmode="numeric" value="${v.price}"></label>
      <label>Prix d’achat (FCFA)<input id="p-cost" inputmode="numeric" value="${v.cost}" placeholder="Pour calculer le bénéfice"></label>
      <label>Stock actuel<input id="p-stock" inputmode="numeric" value="${v.stock}"></label>
      <label>Alerte stock bas à<input id="p-min" inputmode="numeric" value="${v.min}"></label>
      <label class="inline" style="align-self:end"><input type="checkbox" id="p-track" ${v.track ? 'checked' : ''}> Suivre le stock</label>
    </div>
    <div class="row" style="margin-top:.8rem"><button class="btn primary" id="p-save" type="button">${e ? 'Enregistrer' : 'Ajouter le produit'}</button>${e ? '<button class="btn" id="p-cancel" type="button">Annuler</button><button class="btn danger" id="p-del" type="button">Supprimer</button>' : ''}</div></div>
    <div class="card"><h2>Mes produits (${D.products.length})</h2>${D.products.length ? `<div style="overflow-x:auto"><table class="t"><tr><th>Produit</th><th class="n">Prix</th><th class="n">Achat</th><th class="n">Stock</th><th></th></tr>${D.products.map((p) => `<tr><td>${esc(p.name)}</td><td class="n">${fmt(p.price)}</td><td class="n">${p.cost ? fmt(p.cost) : '-'}</td><td class="n ${p.track && p.stock <= p.min ? 'low-badge' : ''}">${p.track ? p.stock : '-'}</td><td class="n"><button class="btn sm" data-edit="${p.id}" type="button">Modifier</button>${p.track ? ` <button class="btn sm" data-restock="${p.id}" type="button">+ Stock</button>` : ''}</td></tr>`).join('')}</table></div>` : '<p class="muted">Aucun produit pour l’instant.</p>'}</div>`;
}
document.addEventListener('click', run(async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'p-save') {
    const name = $('#p-name').value.trim(); if (!name) return toast('Donnez un nom au produit.', true);
    const rec = { name, price: num($('#p-price').value), cost: num($('#p-cost').value), stock: num($('#p-stock').value), min: num($('#p-min').value), track: $('#p-track').checked };
    const cur = T.edit && D.products.find((p) => p.id === T.edit), row = { id: cur ? cur.id : crypto.randomUUID(), ...rec };
    must(await sb.from('caisse_products').upsert(toRow(row, UID)));
    if (cur) Object.assign(cur, rec); else D.products.push(row);
    D.products.sort((a, c) => a.name.localeCompare(c.name, 'fr'));
    T.edit = null; toast('Produit enregistré.'); viewProducts();
  } else if (b.id === 'p-cancel') { T.edit = null; viewProducts(); }
  else if (b.id === 'p-del') { if (confirm('Supprimer ce produit ? Les ventes déjà enregistrées sont conservées.')) { must(await sb.from('caisse_products').delete().eq('id', T.edit)); D.products = D.products.filter((p) => p.id !== T.edit); T.edit = null; viewProducts(); } }
  else if (b.dataset.edit) { T.edit = b.dataset.edit; viewProducts(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  else if (b.dataset.restock) { const p = D.products.find((x) => x.id === b.dataset.restock), n = num(prompt(`Combien de ${p.name} ajoutez-vous au stock ?`, '10')); if (n) { p.stock = must(await sb.rpc('caisse_adjust_stock', { p_id: p.id, p_delta: n })); viewProducts(); } }
}));
let shopTimer;
document.addEventListener('input', (e) => { if (e.target.id !== 'shop') return; D.shop = e.target.value; clearTimeout(shopTimer); shopTimer = setTimeout(run(async () => must(await sb.from('caisse_shops').upsert({ user_id: UID, name: D.shop.slice(0, 120), updated_at: new Date().toISOString() }))), 700); });

// ---------- crédits ----------
function viewCredit() {
  const open = D.sales.filter((s) => !s.paid).sort((a, b) => a.t - b.t), by = {};
  for (const s of open) (by[s.client] ||= []).push(s);
  const total = open.reduce((a, s) => a + s.total, 0);
  $('#v-credit').innerHTML = `<div class="stats"><div class="stat ${total ? 'bad' : ''}"><small>Reste à encaisser</small><b>${fmt(total)} FCFA</b></div><div class="stat"><small>Clients concernés</small><b>${Object.keys(by).length}</b></div></div>
    ${Object.keys(by).length ? Object.entries(by).map(([c, list]) => `<div class="card"><h3 style="margin:0 0 .4rem">${esc(c)} <span class="muted" style="font-weight:600">${fmt(list.reduce((a, s) => a + s.total, 0))} FCFA</span></h3>${list.map((s) => `<div class="line"><span>${new Date(s.t).toLocaleDateString('fr-FR')} : ${s.lines.map((l) => `${l.qty} ${esc(l.name)}`).join(', ')}</span><b>${fmt(s.total)}</b><button class="btn sm" data-paid="${s.id}" type="button">Payé</button></div>`).join('')}</div>`).join('') : '<div class="card"><p class="muted" style="margin:0">Aucun crédit en cours. Les ventes « À crédit » apparaissent ici jusqu’au paiement.</p></div>'}`;
}
document.addEventListener('click', run(async (e) => { const b = e.target.closest('[data-paid]'); if (!b) return; const s = D.sales.find((x) => x.id === b.dataset.paid), at = Date.now(); must(await sb.from('caisse_sales').update({ paid: true, paid_at: new Date(at).toISOString() }).eq('id', s.id)); s.paid = true; s.paidAt = at; toast('Paiement enregistré.'); viewCredit(); }));

// ---------- dépenses ----------
function viewExpenses() {
  const list = [...D.expenses].sort((a, b) => b.t - a.t).slice(0, 60);
  $('#v-expenses').innerHTML = `<div class="card"><h2>Nouvelle dépense</h2><div class="form">
      <label>Libellé<input id="x-label" placeholder="Transport, loyer, électricité…"></label>
      <label>Montant (FCFA)<input id="x-amount" inputmode="numeric"></label>
      <label>Date<input id="x-date" type="date" value="${dayKey(Date.now())}"></label></div>
      <div class="row" style="margin-top:.8rem"><button class="btn primary" id="x-add" type="button">Ajouter la dépense</button></div></div>
    <div class="card"><h2>Dernières dépenses</h2>${list.length ? `<table class="t">${list.map((x) => `<tr><td>${new Date(x.t).toLocaleDateString('fr-FR')}</td><td>${esc(x.label)}</td><td class="n"><b>${fmt(x.amount)}</b></td><td class="n"><button class="btn sm danger" data-xdel="${x.id}" type="button" aria-label="Supprimer">${icon('trash')}</button></td></tr>`).join('')}</table>` : '<p class="muted">Aucune dépense enregistrée.</p>'}</div>`;
}
document.addEventListener('click', run(async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'x-add') {
    const label = $('#x-label').value.trim(), amount = num($('#x-amount').value); if (!label || !amount) return toast('Indiquez un libellé et un montant.', true);
    const x = { id: crypto.randomUUID(), t: new Date(`${$('#x-date').value || dayKey(Date.now())}T12:00:00`).getTime(), label, amount };
    must(await sb.from('caisse_expenses').insert({ id: x.id, user_id: UID, spent_at: new Date(x.t).toISOString(), label, amount }));
    D.expenses.push(x); viewExpenses();
  } else if (b.dataset.xdel) { must(await sb.from('caisse_expenses').delete().eq('id', b.dataset.xdel)); D.expenses = D.expenses.filter((x) => x.id !== b.dataset.xdel); viewExpenses(); }
}));

// ---------- bilan ----------
function range(p) {
  const now = new Date(), s = new Date(now.getFullYear(), now.getMonth(), now.getDate()), e = new Date(s.getTime() + 864e5);
  if (p === 'today') return [s, e, 'Aujourd’hui'];
  if (p === '7') return [new Date(s.getTime() - 6 * 864e5), e, '7 derniers jours'];
  if (p === 'month') return [new Date(now.getFullYear(), now.getMonth(), 1), e, 'Ce mois-ci'];
  if (p === 'last') return [new Date(now.getFullYear(), now.getMonth() - 1, 1), new Date(now.getFullYear(), now.getMonth(), 1), 'Mois dernier'];
  return [new Date(0), e, 'Depuis le début'];
}
export function computeReport(data, from, to) {
  const inR = (t) => t >= from.getTime() && t < to.getTime(), sales = data.sales.filter((s) => inR(s.t)), exp = data.expenses.filter((x) => inR(x.t));
  const revenue = sales.reduce((a, s) => a + s.total, 0), cogs = sales.reduce((a, s) => a + s.lines.reduce((b, l) => b + l.qty * (l.cost || 0), 0), 0), spent = exp.reduce((a, x) => a + x.amount, 0);
  const byMode = {}, top = {};
  for (const s of sales) { byMode[s.mode] = (byMode[s.mode] || 0) + s.total; for (const l of s.lines) { top[l.name] ||= { qty: 0, amount: 0 }; top[l.name].qty += l.qty; top[l.name].amount += l.qty * l.price; } }
  return { sales, exp, revenue, cogs, spent, profit: revenue - cogs - spent, byMode, top: Object.entries(top).sort((a, b) => b[1].amount - a[1].amount).slice(0, 5) };
}
function viewReport() {
  const [from, to, label] = range(T.period), r = computeReport(D, from, to), low = D.products.filter((p) => p.track && p.stock <= p.min), credit = D.sales.filter((s) => !s.paid).reduce((a, s) => a + s.total, 0);
  const days = []; for (let i = 6; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5), k = dayKey(d); days.push([d.toLocaleDateString('fr-FR', { weekday: 'short' }), D.sales.filter((s) => dayKey(s.t) === k).reduce((a, s) => a + s.total, 0)]); }
  const max = Math.max(1, ...days.map((d) => d[1]));
  $('#v-report').innerHTML = `<div class="tabs" id="periods">${[['today', 'Aujourd’hui'], ['7', '7 jours'], ['month', 'Ce mois'], ['last', 'Mois dernier'], ['all', 'Tout']].map(([k, l]) => `<button type="button" data-p="${k}" class="${T.period === k ? 'active' : ''}">${l}</button>`).join('')}</div>
    <p class="muted" style="margin:0">${label}</p>
    <div class="stats"><div class="stat"><small>Ventes (${r.sales.length})</small><b>${fmt(r.revenue)} FCFA</b></div><div class="stat"><small>Coût des produits vendus</small><b>${fmt(r.cogs)} FCFA</b></div><div class="stat"><small>Dépenses</small><b>${fmt(r.spent)} FCFA</b></div><div class="stat ${r.profit >= 0 ? 'good' : 'bad'}"><small>Bénéfice estimé</small><b>${fmt(r.profit)} FCFA</b></div></div>
    <div class="card"><h3 style="margin:0 0 .5rem">Ventes des 7 derniers jours</h3><svg class="chart" viewBox="0 0 350 150" role="img" aria-label="Ventes par jour">${days.map(([l, v], i) => { const h = (v / max) * 100; return `<rect x="${i * 50 + 8}" y="${120 - h}" width="34" height="${h}" rx="5" fill="#087443"></rect><text x="${i * 50 + 25}" y="140" text-anchor="middle" font-size="11" fill="#5b616d">${l}</text>${v ? `<text x="${i * 50 + 25}" y="${114 - h}" text-anchor="middle" font-size="9" fill="#16181d">${fmt(v)}</text>` : ''}`; }).join('')}</svg></div>
    <div class="sale"><div class="card"><h3 style="margin:0 0 .5rem">Produits les plus vendus</h3>${r.top.length ? `<table class="t">${r.top.map(([n, v]) => `<tr><td>${esc(n)}</td><td class="n">${v.qty}</td><td class="n"><b>${fmt(v.amount)}</b></td></tr>`).join('')}</table>` : '<p class="muted">Pas encore de vente.</p>'}
      <h3 style="margin:1rem 0 .5rem">Par mode de paiement</h3>${Object.keys(r.byMode).length ? `<table class="t">${Object.entries(r.byMode).map(([m, v]) => `<tr><td>${modeLabel(m)}</td><td class="n"><b>${fmt(v)}</b></td></tr>`).join('')}</table>` : '<p class="muted">-</p>'}</div>
      <div class="card"><h3 style="margin:0 0 .5rem">À surveiller</h3><p style="margin:0 0 .5rem"><b>Crédits à encaisser :</b> ${fmt(credit)} FCFA</p>${low.length ? `<p style="margin:0 0 .3rem"><b>Stock bas :</b></p><ul style="margin:0;padding-left:1.1rem">${low.map((p) => `<li>${esc(p.name)} (${p.stock})</li>`).join('')}</ul>` : '<p class="muted" style="margin:0">Aucun produit en stock bas.</p>'}</div></div>
    <div class="card"><h3 style="margin:0 0 .5rem">Exporter et sauvegarder</h3><div class="row"><button class="btn" id="csv-sales" type="button"><span data-icon="download"></span>Ventes (CSV)</button><button class="btn" id="csv-exp" type="button"><span data-icon="download"></span>Dépenses (CSV)</button><button class="btn" id="csv-prod" type="button"><span data-icon="download"></span>Produits (CSV)</button><button class="btn" id="bk" type="button"><span data-icon="download"></span>Sauvegarde complète</button><label class="btn"><span data-icon="upload"></span>Restaurer<input id="rs" type="file" accept="application/json" hidden></label></div>
    <p class="small muted">Les exports CSV s’ouvrent dans Excel ou Google Sheets. La sauvegarde protège vos données si vous changez de téléphone.</p></div>`;
}
document.addEventListener('click', (e) => {
  const p = e.target.closest('#periods [data-p]'); if (p) { T.period = p.dataset.p; return viewReport(); }
  const id = e.target.closest('button')?.id;
  if (id === 'csv-sales') csv('ventes', ['Date', 'Client', 'Mode', 'Payé', 'Articles', 'Total'], D.sales.map((s) => [new Date(s.t).toLocaleString('fr-FR'), s.client, modeLabel(s.mode), s.paid ? 'oui' : 'non', s.lines.map((l) => `${l.qty} ${l.name}`).join(' ; '), s.total]));
  else if (id === 'csv-exp') csv('depenses', ['Date', 'Libellé', 'Montant'], D.expenses.map((x) => [new Date(x.t).toLocaleDateString('fr-FR'), x.label, x.amount]));
  else if (id === 'csv-prod') csv('produits', ['Produit', 'Prix de vente', 'Prix d’achat', 'Stock'], D.products.map((p) => [p.name, p.price, p.cost, p.track ? p.stock : '']));
  else if (id === 'bk') downloadBlob(new Blob([JSON.stringify(D)], { type: 'application/json' }), `sauvegarde-caisse-${dayKey(Date.now())}.json`);
});
document.addEventListener('change', run(async (e) => {
  if (e.target.id !== 'rs' || !e.target.files[0]) return;
  const file = e.target.files[0]; e.target.value = '';
  let v; try { v = JSON.parse(await file.text()); if (!Array.isArray(v.products) || !Array.isArray(v.sales)) throw new Error('format'); } catch { return toast('Ce fichier n’est pas une sauvegarde valide.', true); }
  if (!confirm('Remplacer toutes vos données de caisse par cette sauvegarde ?')) return;
  must(await sb.rpc('caisse_wipe')); await importAll(v); await load(); toast('Sauvegarde restaurée.'); viewReport();
}));
function csv(name, head, rows) {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  downloadBlob(new Blob(['﻿' + [head, ...rows].map((r) => r.map(q).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), `${name}-${dayKey(Date.now())}.csv`);
}

async function init() {
  const root = document.querySelector('main');
  const gate = (html) => { root.querySelectorAll('.tabs, section').forEach((e) => e.hidden = true); root.insertAdjacentHTML('beforeend', `<div class="card" id="gate">${html}</div>`); hydrateIcons(document); };
  const acc = isConfigured ? await getAccount() : { user: null };
  if (!acc.user) return gate(acc.offline
    ? '<h2>Connexion impossible</h2><p>La caisse enregistre vos ventes en ligne. Vérifiez votre connexion internet puis rechargez la page.</p><button class="btn primary" onclick="location.reload()">Recharger</button>'
    : `<h2>Connectez-vous pour utiliser la caisse</h2><p>Vos ventes, votre stock et vos dépenses sont enregistrés sur votre compte : vous les retrouvez sur tous vos appareils, même si vous changez de téléphone.</p><a class="btn primary" href="${ROOT}compte/?next=${encodeURIComponent(location.href)}">Se connecter ou créer un compte gratuit</a>`);
  if (acc.suspended) return gate('<h2>Compte suspendu</h2><p>Contactez le support pour retrouver l’accès à vos données.</p>');
  UID = acc.user.id;
  try { await load(); } catch (e) { console.error(e); return gate(`<h2>Chargement impossible</h2><p>${esc(e.message || 'Vérifiez votre connexion.')}</p><button class="btn primary" onclick="location.reload()">Réessayer</button>`); }
  // Données créées avant la sauvegarde en ligne : proposition d'import
  try {
    const old = JSON.parse(localStorage.getItem('ka-caisse') || 'null');
    if (old && !D.products.length && !D.sales.length && ((old.products || []).length || (old.sales || []).length)) {
      root.querySelector('h1').insertAdjacentHTML('afterend', `<div class="card" id="mig"><b>Des données de caisse existent sur cet appareil.</b><p class="small muted" style="margin:.3rem 0 .6rem">${old.products.length} produit(s), ${old.sales.length} vente(s). Importez-les pour les enregistrer sur votre compte.</p><button class="btn primary" id="mig-go" type="button">Importer mes données</button></div>`);
      $('#mig-go').addEventListener('click', run(async () => { await importAll(old); await load(); localStorage.setItem('ka-caisse-importe', localStorage.getItem('ka-caisse')); localStorage.removeItem('ka-caisse'); $('#mig').remove(); toast('Données importées.'); go('sale'); }));
    }
  } catch { /* données locales illisibles : ignorées */ }
  go('sale');
}
init();
