// Remplit les textes de pages statiques avec les réglages en ligne (prix Pro, essais gratuits, WhatsApp).
import { getSettings, whatsappLink, fmt } from './account.js';
import { SUPPORT_WHATSAPP_DISPLAY, ANON_DAILY_TRIALS } from './config.js';

const s = await getSettings();
const each = (sel, fn) => document.querySelectorAll(sel).forEach(fn);
each('[data-pro-price]', (n) => { n.textContent = fmt(s.pro_monthly_price); });
each('[data-free-uses]', (n) => { n.textContent = s.free_daily_tool_uses ?? 3; });
each('[data-anon-trials]', (n) => { n.textContent = ANON_DAILY_TRIALS; });
const digits = String(s.support_whatsapp || '').replace(/\D/g, ''), same = digits === SUPPORT_WHATSAPP_DISPLAY.replace(/\D/g, '');
const shown = same ? SUPPORT_WHATSAPP_DISPLAY : `+${digits}`;
each('[data-wa-display]', (n) => { n.textContent = shown; });
each('[data-wa-link]', (n) => { n.href = whatsappLink(digits, ''); n.textContent = shown; });

// Parrainage : visible seulement si au moins une récompense est configurée (les durées viennent des réglages)
const jours = (n) => `${n} jour${n > 1 ? 's' : ''}`;
const inv = Number(s.referral_invitee_days), ref = Number(s.referral_referrer_days);
const on = (Number.isFinite(inv) && inv > 0) || (Number.isFinite(ref) && ref > 0);
if (on) {
  each('[data-ref]', (n) => { n.hidden = false; });
  each('[data-ref-invitee], [data-ref-invitee-t]', (n) => { n.textContent = jours(inv); });
  each('[data-ref-referrer], [data-ref-referrer-t]', (n) => { n.textContent = jours(ref); });
  if (!(inv > 0)) each('[data-ref-invitee-row]', (n) => n.remove());
  if (!(ref > 0)) each('[data-ref-referrer-row]', (n) => n.remove());
}
