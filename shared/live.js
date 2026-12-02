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
