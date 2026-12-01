import { mountHeader, getAccount, getSettings, subscribeLink, whatsappLink, toast, fmt, ROOT } from '../shared/account.js';
import { sb } from '../shared/supabase.js';
import {
  BRAND, IPAY_PUBLIC_KEY, IPAY_ENV, PAY_FUNCTION_URL, SUPPORT_WHATSAPP_DISPLAY, DIRECT_PAYMENT_METHODS,
} from '../shared/config.js';
import { pollPayment } from '../shared/pay.js';

mountHeader({ title: 'Abonnement Pro' });
const $ = (s) => document.querySelector(s);

$('#direct-number').textContent = SUPPORT_WHATSAPP_DISPLAY;
$('#direct-methods').textContent = DIRECT_PAYMENT_METHODS.join(', ');
subscribeLink().then((href) => { $('#direct-wa').href = href; });

const DURATIONS = [
  { months: 1, label: '1 mois' },
  { months: 3, label: '3 mois' },
  { months: 6, label: '6 mois' },
  { months: 12, label: '12 mois', tag: '2 mois offerts' },
];
const priceFor = (monthly, m) => (m === 12 ? monthly * 10 : monthly * m);

async function init() {
  const [acc, settings] = await Promise.all([getAccount(), getSettings()]);
  if (!acc.user) {
    $('#need-login').hidden = false;
    $('#login-link').href = `${ROOT}compte/?next=${encodeURIComponent(location.href)}`;
    return;
  }

  const pending = window.KA_PENDING;
  if (pending) {
    $('#pay').hidden = false;
    $('#pay-summary').innerHTML = `${pending.months} mois de ${BRAND} Pro · <b>${fmt(pending.amount)} FCFA</b><br><span class="small muted">Référence : ${pending.reference}</span>`;
    watch(pending);
  } else {
    showChoice(settings.pro_monthly_price);
  }
}

function showChoice(monthly) {
  $('#choose').hidden = false;
  $('#plans').innerHTML = DURATIONS.map((d, i) => `
    <label class="plan">
      <input type="radio" name="months" value="${d.months}" ${i === 0 ? 'checked' : ''}>
      <b>${d.label}${d.tag ? `<span class="tag">${d.tag}</span>` : ''}</b>
      <span class="amt">${fmt(priceFor(monthly, d.months))} FCFA</span>
    </label>`).join('');
}

$('#continue').addEventListener('click', async () => {
  const btn = $('#continue');
  btn.disabled = true;
  try {
    const months = Number(document.querySelector('input[name=months]:checked').value);
    const { data, error } = await sb.rpc('start_pro_payment', { p_months: months });
    if (error) throw error;
    const back = `${ROOT}compte/?paiement=retour&ref=${data.reference}`;
    sessionStorage.setItem('ka-pay', JSON.stringify({
      ...data,
      key: IPAY_PUBLIC_KEY,
      env: IPAY_ENV,
      redirect: back,
      callback: PAY_FUNCTION_URL,
    }));
    // Recharge la page : le bouton iMoney est créé avant le chargement du SDK
    location.href = `${location.pathname}?ref=${data.reference}`;
  } catch (e) {
    toast(e.message || String(e), true);
    btn.disabled = false;
  }
});

$('#change').addEventListener('click', () => {
  sessionStorage.removeItem('ka-pay');
  location.href = location.pathname;
});

async function watch(pending) {
  const status = $('#pay-status');
  const result = await pollPayment(pending.reference, {
    every: 6000,
    tries: 100, // ~10 minutes tant que la page reste ouverte
    onTick: (r) => {
      if (r?.status === 'pending') status.textContent = 'Paiement en cours de validation…';
      if (r?.status === 'failed') status.textContent = 'Le paiement a échoué. Vous pouvez réessayer.';
    },
  });
  if (result?.applied) {
    sessionStorage.removeItem('ka-pay');
    $('#pay').hidden = true;
    $('#done').hidden = false;
    const acc = await getAccount(true);
    $('#done-text').innerHTML = `Votre abonnement Pro est actif${acc.plan_until ? ` jusqu’au <b>${new Date(acc.plan_until).toLocaleDateString('fr-FR')}</b>` : ''}. Merci !`;
    const s = await getSettings();
    $('#receipt').href = whatsappLink(s.support_whatsapp, `Bonjour, j’ai payé ${BRAND} Pro en ligne (${pending.months} mois, ${fmt(pending.amount)} FCFA).\nRéférence : ${pending.reference}\nCompte : ${acc.user?.email || ''}\nVoici mon reçu :`);
  }
}

init();
