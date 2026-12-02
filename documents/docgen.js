// Remplit un modèle du Studio avec des valeurs, le met en page, le découpe en pages et le rend.
import * as E from '../studio/engine.js';
import { reflow } from '../studio/layout.js';

const QRLIB = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/+esm';
let qrP = null;
export async function makeQr(text, size = 600) {
  qrP ||= import(QRLIB).then((m) => m.default || m);
  const qrcode = await qrP;
  const q = qrcode(0, 'M'); q.addData(String(text || ' ')); q.make();
  const n = q.getModuleCount(), cell = Math.floor(size / (n + 8)), px = cell * (n + 8);
  const c = document.createElement('canvas'); c.width = c.height = px;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, px, px); x.fillStyle = '#123c2d';
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect((k + 4) * cell, (r + 4) * cell, cell, cell);
  return c;
}

const clone = (o) => JSON.parse(JSON.stringify(o));
const fill = (s, v) => String(s).replace(/\{\{(\w+)\}\}/g, (m, k) => (k === 'page' || k === 'pages' ? m : (v[k] ?? '')));
const BODY_RE = /\{\{(corps|contenu)\}\}/;

/** Remplace les champs, masque les blocs vides, met en place les QR codes. */
async function fillDoc(tpl, v, assets, onAsset) {
  const d = clone(tpl);
  for (const L of d.layers) {
    if (L.qr) {
      const key = `qr${Math.random().toString(36).slice(2, 8)}`;
      try { const c = await makeQr(v.qr, 700); assets[key] = { canvas: c, w: c.width, h: c.height, mime: 'image/png' }; Object.assign(L, { type: 'image', src: key, zoom: 1, ox: 0, oy: 0, flip: false, radius: 0, adj: {}, filter: 'none' }); delete L.fill; }
      catch { L.hidden = true; }
      continue;
    }
    if (L.type !== 'text') continue;
    if (BODY_RE.test(L.text)) L.body = true;
    const only = /^\{\{(\w+)\}\}$/.exec(L.text.trim());
    if ((L.needs && !String(v[L.needs] || '').trim()) || (only && !String(v[only[1]] || '').trim() && only[1] !== 'page' && only[1] !== 'pages')) { L.hidden = true; continue; }
    L.text = fill(L.text, v).replace(/^[\s·,—-]+$/, '').replace(/(\s*·\s*){2,}/g, '   ·   ');
    if (!L.text.trim() && L.text !== ' ') L.hidden = true;
  }
  await E.prepare(d, onAsset);
  reflow(d);
  return d;
}

/** Retourne la liste des pages (documents du Studio remplis) pour un modèle. */
export async function buildPages(templates, values, assets, onAsset = () => {}) {
  const pages = [];
  for (const tpl of templates) {
    const d = await fillDoc(tpl, values, assets, onAsset), body = d.layers.find((L) => L.body && !L.hidden);
    if (!body) { pages.push(d); continue; }
    const bottom = d.h - 130, lh = body.size * body.lh, top2 = 120;
    const lines = E.layoutText(body);
    const cap1 = Math.max(1, Math.floor((bottom - body.y) / lh)), cap2 = Math.max(1, Math.floor((bottom - top2) / lh));
    if (lines.length <= cap1) { pages.push(d); continue; }
    const chunks = [lines.slice(0, cap1)];
    for (let i = cap1; i < lines.length; i += cap2) chunks.push(lines.slice(i, i + cap2));
    chunks.forEach((ls, i) => {
      if (i === 0) { const p = clone(d); const b = p.layers.find((L) => L.body); b.text = ls.join('\n'); pages.push(p); return; }
      const p = clone(d);
      p.layers = p.layers.filter((L) => L.body || L.every || (L.type === 'shape' && !L.frame && L.w >= d.w * 0.9 && L.h >= d.h * 0.9));
      const b = p.layers.find((L) => L.body); b.text = ls.join('\n'); b.y = top2; delete b.parent; b.x = d.layers.find((L) => L.body).x;
      pages.push(p);
    });
  }
  const total = pages.length;
  pages.forEach((p, i) => { for (const L of p.layers) if (L.type === 'text') L.text = L.text.replace(/\{\{page\}\}/g, String(i + 1)).replace(/\{\{pages\}\}/g, String(total)); });
  return pages;
}

export function renderPage(page, assets, scale = 1) {
  const c = document.createElement('canvas'); c.width = Math.round(page.w * scale); c.height = Math.round(page.h * scale);
  E.renderDoc(c.getContext('2d'), page, { px: scale, assets, onAsset: () => {} });
  return c;
}

/** Planche A4 de 10 cartes (2 × 5) à 300 ppp, avec repères de coupe. */
export function cardSheet(cardCanvas) {
  const W = 2480, H = 3508, cw = 1050, ch = 600, x0 = (W - 2 * cw) / 2, y0 = (H - 5 * ch) / 2;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  for (let r = 0; r < 5; r++) for (let k = 0; k < 2; k++) x.drawImage(cardCanvas, x0 + k * cw, y0 + r * ch, cw, ch);
  x.strokeStyle = '#9ca3af'; x.lineWidth = 2; x.beginPath();
  for (let k = 0; k <= 2; k++) { const px = x0 + k * cw; x.moveTo(px, y0 - 40); x.lineTo(px, y0 - 10); x.moveTo(px, y0 + 5 * ch + 10); x.lineTo(px, y0 + 5 * ch + 40); }
  for (let r = 0; r <= 5; r++) { const py = y0 + r * ch; x.moveTo(x0 - 40, py); x.lineTo(x0 - 10, py); x.moveTo(x0 + 2 * cw + 10, py); x.lineTo(x0 + 2 * cw + 40, py); }
  x.stroke(); return c;
}
