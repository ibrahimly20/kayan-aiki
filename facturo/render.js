// Fonctions d'affichage partagées (application + page publique). Aucune dépendance.

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const nl2br = (s) => esc(s).replace(/\n/g, '<br>');

/** 1250000 -> "1 250 000" */
export function fmt(n) {
  const v = Math.round(Number(n) || 0);
  const s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return (v < 0 ? '-' : '') + s;
}
export const money = (n) => `${fmt(n)} FCFA`;

const fmtQty = (q) => String(Number(q) || 0).replace('.', ',');

/** "2026-12-01" -> "01/12/2026" */
export function fmtDate(d) {
  if (!d) return '';
  const [y, m, day] = String(d).slice(0, 10).split('-');
  return `${day}/${m}/${y}`;
}

/** Date du jour (fuseau local) au format AAAA-MM-JJ */
export function today() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

export function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + Number(n || 0));
  return d.toISOString().slice(0, 10);
}

export function computeTotals(lines, taxRate, discount) {
  const subtotal = Math.round(
    (lines || []).reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unit_price) || 0), 0)
  );
  const disc = Math.min(Math.max(Math.round(Number(discount) || 0), 0), subtotal);
  const base = subtotal - disc;
  const tax = Math.round((base * (Number(taxRate) || 0)) / 100);
  return { subtotal, discount: disc, base, tax, total: base + tax };
}

/** Statut affiché d'un document, selon son type, ses paiements et son échéance. */
export function statusOf(d, paid = 0, now = today()) {
  if (d.kind === 'devis') {
    return (
      {
        brouillon: { key: 'brouillon', label: 'Brouillon' },
        envoye: { key: 'envoye', label: 'Envoyé' },
        accepte: { key: 'accepte', label: 'Accepté' },
        refuse: { key: 'refuse', label: 'Refusé' },
      }[d.status] || { key: 'brouillon', label: 'Brouillon' }
    );
  }
  const total = Number(d.total) || 0;
  if (d.status === 'annule') return { key: 'annule', label: 'Annulée' };
  if (total > 0 && paid >= total) return { key: 'paye', label: 'Payée' };
  if (d.status === 'brouillon') return { key: 'brouillon', label: 'Brouillon' };
  if (d.due_date && d.due_date < now) return { key: 'retard', label: 'En retard' };
  if (paid > 0) return { key: 'partiel', label: 'Partiellement payée' };
  return { key: 'envoye', label: 'Envoyée' };
}

// ---------- Montant en lettres (français) ----------
const UNITS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix',
  'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize'];
const TENS = { 2: 'vingt', 3: 'trente', 4: 'quarante', 5: 'cinquante', 6: 'soixante' };

function below100(n) {
  if (n < 17) return UNITS[n];
  if (n < 20) return `dix-${UNITS[n - 10]}`;
  const t = Math.floor(n / 10);
  const u = n % 10;
  if (t === 7) return n === 71 ? 'soixante et onze' : `soixante-${below100(n - 60)}`;
  if (t === 8) return u === 0 ? 'quatre-vingts' : `quatre-vingt-${UNITS[u]}`;
  if (t === 9) return `quatre-vingt-${below100(n - 80)}`;
  if (u === 0) return TENS[t];
  if (u === 1) return `${TENS[t]} et un`;
  return `${TENS[t]}-${UNITS[u]}`;
}

function below1000(n, final) {
  const h = Math.floor(n / 100);
  const r = n % 100;
  let out;
  if (h === 0) out = below100(r);
  else if (h === 1) out = r ? `cent ${below100(r)}` : 'cent';
  else out = r ? `${UNITS[h]} cent ${below100(r)}` : `${UNITS[h]} cent${final ? 's' : ''}`;
  if (!final) out = out.replace(/quatre-vingts$/, 'quatre-vingt');
  return out;
}

export function numToWords(value) {
  let n = Math.round(Math.abs(Number(value) || 0));
  if (n === 0) return 'zéro';
  const parts = [];
  const md = Math.floor(n / 1e9);
  const mi = Math.floor(n / 1e6) % 1000;
  const k = Math.floor(n / 1000) % 1000;
  const r = n % 1000;
  if (md) parts.push(`${below1000(md, true)} milliard${md > 1 ? 's' : ''}`);
  if (mi) parts.push(`${below1000(mi, true)} million${mi > 1 ? 's' : ''}`);
  if (k) parts.push(k === 1 ? 'mille' : `${below1000(k, false)} mille`);
  if (r) parts.push(below1000(r, true));
  return parts.join(' ');
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- Rendu du document (devis / facture) ----------
export function renderInvoice({ document: d, lines = [], client, company, paid = 0 }) {
  company = company || {};
  const isF = d.kind === 'facture';
  const t = computeTotals(lines, d.tax_rate, d.discount);
  paid = Number(paid) || 0;
  const rest = Math.max(0, t.total - paid);

  const coInfo = [
    company.address,
    company.phone && `Tél : ${company.phone}`,
    company.email,
    company.nif && `NIF : ${company.nif}`,
    company.rccm && `RCCM : ${company.rccm}`,
  ].filter(Boolean).map(esc).join('<br>');

  const clInfo = [
    client?.address,
    client?.phone && `Tél : ${client.phone}`,
    client?.email,
    client?.nif && `NIF : ${client.nif}`,
  ].filter(Boolean).map(esc).join('<br>');

  const rows = lines.map((l) => `
    <tr>
      <td>${esc(l.description)}</td>
      <td class="num">${fmtQty(l.quantity)}</td>
      <td class="num">${fmt(l.unit_price)}</td>
      <td class="num">${fmt((Number(l.quantity) || 0) * (Number(l.unit_price) || 0))}</td>
    </tr>`).join('');

  let stamp = '';
  if (isF && d.status === 'annule') stamp = '<div class="stamp cancel">ANNULÉE</div>';
  else if (isF && t.total > 0 && paid >= t.total) stamp = '<div class="stamp paid">PAYÉE</div>';

  return `
  <article class="sheet">
    ${stamp}
    <header class="sheet-head">
      <div>
        <div class="co-name">${esc(company.name)}</div>
        <div class="small muted">${coInfo}</div>
      </div>
      <div class="doc-meta">
        <div class="doc-title">${isF ? 'FACTURE' : 'DEVIS'}</div>
        <div>N° <b>${esc(d.number)}</b></div>
        <div>Date : ${fmtDate(d.issue_date)}</div>
        ${d.due_date ? `<div>${isF ? 'Échéance' : 'Valable jusqu’au'} : ${fmtDate(d.due_date)}</div>` : ''}
      </div>
    </header>

    <section class="bill-to">
      <div class="label">${isF ? 'Facturé à' : 'Devis établi pour'}</div>
      <div><b>${esc(client?.name || '—')}</b></div>
      <div class="small">${clInfo}</div>
    </section>

    <table class="lines">
      <thead><tr><th>Désignation</th><th class="num">Qté</th><th class="num">Prix unitaire</th><th class="num">Montant</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>

    <table class="totals">
      <tr><td>Sous-total</td><td class="num">${money(t.subtotal)}</td></tr>
      ${t.discount ? `<tr><td>Remise</td><td class="num">- ${money(t.discount)}</td></tr>` : ''}
      ${Number(d.tax_rate) ? `<tr><td>TVA (${String(Number(d.tax_rate)).replace('.', ',')} %)</td><td class="num">${money(t.tax)}</td></tr>` : ''}
      <tr class="grand"><td>${Number(d.tax_rate) ? 'Total TTC' : 'Total'}</td><td class="num">${money(t.total)}</td></tr>
      ${isF && paid > 0 ? `<tr><td>Déjà payé</td><td class="num">${money(paid)}</td></tr>
      <tr class="rest"><td>Reste à payer</td><td class="num">${money(rest)}</td></tr>` : ''}
    </table>

    <p class="words">Arrêté${isF ? ' la présente facture' : ' le présent devis'} à la somme de :
      <b>${cap(numToWords(t.total))} francs CFA</b> (${money(t.total)}).</p>

    ${d.notes ? `<div class="block"><div class="label">Notes</div>${nl2br(d.notes)}</div>` : ''}
    ${company.payment_terms ? `<div class="block"><div class="label">Modalités de paiement</div>${nl2br(company.payment_terms)}</div>` : ''}
    ${company.footer_note ? `<footer class="sheet-foot">${nl2br(company.footer_note)}</footer>` : ''}
  </article>`;
}
