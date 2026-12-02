// Moteur du Studio : modèle de calques, mise en page du texte, rendu sur canevas,
// réglages d'image et détection de clic. Aucune dépendance à l'interface.
import { iconSvg } from '../shared/icons.js';

export const FONTS = [
  { name: 'Plus Jakarta Sans', weights: [400, 700, 800] },
  { name: 'Poppins', weights: [400, 700] },
  { name: 'Montserrat', weights: [400, 700] },
  { name: 'Oswald', weights: [400, 700] },
  { name: 'Bebas Neue', weights: [400] },
  { name: 'Playfair Display', weights: [400, 700] },
  { name: 'Roboto Slab', weights: [400, 700] },
  { name: 'Lobster', weights: [400] },
  { name: 'Pacifico', weights: [400] },
  { name: 'Caveat', weights: [400, 700] },
];
export const FONTS_CSS = 'https://fonts.googleapis.com/css2?'
  + 'family=Plus+Jakarta+Sans:wght@400;700;800&family=Poppins:wght@400;700&family=Montserrat:wght@400;700'
  + '&family=Oswald:wght@400;700&family=Bebas+Neue&family=Playfair+Display:wght@400;700'
  + '&family=Roboto+Slab:wght@400;700&family=Lobster&family=Pacifico&family=Caveat:wght@400;700&display=swap';

export const PAGE_SIZES = [
  { id: 'a4', label: 'Affiche A4', w: 1240, h: 1754 },
  { id: 'a5', label: 'Flyer A5', w: 874, h: 1240 },
  { id: 'square', label: 'Publication carrée', w: 1080, h: 1080 },
  { id: 'portrait', label: 'Publication portrait', w: 1080, h: 1350 },
  { id: 'story', label: 'Statut ou story', w: 1080, h: 1920 },
  { id: 'banner', label: 'Bannière de partage', w: 1200, h: 630 },
  { id: 'card', label: 'Carte de visite', w: 1050, h: 600 },
  { id: 'thumb', label: 'Miniature vidéo', w: 1280, h: 720 },
  { id: 'web', label: 'Page web (bureau)', w: 1440, h: 900 },
  { id: 'tablet', label: 'Tablette', w: 768, h: 1024 },
  { id: 'mobile', label: 'Écran mobile', w: 390, h: 844 },
];

export const FILTERS = {
  none: { label: 'Original', adj: {} },
  bw: { label: 'Noir et blanc', adj: { gray: 100, contrast: 10 } },
  sepia: { label: 'Sépia', adj: { sepia: 85, contrast: 5 } },
  vivid: { label: 'Éclatant', adj: { saturation: 40, contrast: 12 } },
  soft: { label: 'Doux', adj: { contrast: -12, brightness: 8, saturation: -8 } },
  warm: { label: 'Chaud', adj: { temperature: 28, saturation: 10 } },
  cool: { label: 'Froid', adj: { temperature: -28 } },
  fade: { label: 'Délavé', adj: { contrast: -22, brightness: 14, saturation: -25 } },
};

let uid = 0;
export const newId = () => `l${Date.now().toString(36)}${(uid++).toString(36)}`;

// ---------- Création de calques ----------
export function makeLayer(type, props = {}) {
  const base = { id: newId(), type, x: 0, y: 0, w: 200, h: 200, rot: 0, opacity: 1, locked: false, hidden: false };
  const defaults = {
    text: { text: 'Votre texte', font: 'Plus Jakarta Sans', size: 90, weight: 700, italic: false, align: 'left', color: '#111827', lh: 1.15, bg: '', stroke: '', strokeW: 0, shadow: false, w: 600, h: 100 },
    shape: { kind: 'rect', fill: '#087443', fill2: '', stroke: '', strokeW: 0, radius: 0 },
    image: { src: '', zoom: 1, ox: 0, oy: 0, flip: false, radius: 0, adj: {}, filter: 'none' },
    icon: { name: 'star', color: '#087443', sw: 1.75 },
    path: { pts: [], ow: 1, oh: 1, color: '#111827', width: 8 },
  };
  return Object.assign(base, defaults[type], props);
}

export function newDoc(w = 1080, h = 1080, bg = '#ffffff') {
  return { w, h, bg, layers: [] };
}

// ---------- Texte ----------
const meas = document.createElement('canvas').getContext('2d');
const fontStr = (L, size = L.size) => `${L.italic ? 'italic ' : ''}${L.weight} ${size}px "${L.font}", system-ui, sans-serif`;

export function wrapText(ctx, text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    if (!para) { out.push(''); continue; }
    let line = '';
    for (const word of para.split(/(\s+)/)) {
      const test = line + word;
      if (line && ctx.measureText(test).width > maxW && word.trim()) { out.push(line.trimEnd()); line = word.trimStart(); } else line = test;
    }
    out.push(line.trimEnd());
  }
  return out;
}

/** Largeur d'une ligne de texte sans retour automatique. */
export function measureTextW(L) {
  meas.font = fontStr(L);
  return Math.ceil(Math.max(...String(L.text).split('\n').map((t) => meas.measureText(t).width), 1)) + 2;
}

/** Calcule la hauteur du texte selon sa largeur ; met à jour L.h. */
export function layoutText(L) {
  meas.font = fontStr(L);
  const lines = wrapText(meas, L.text, L.w);
  L.h = Math.max(L.size * L.lh, lines.length * L.size * L.lh);
  return lines;
}

// ---------- Icônes (SVG → image, avec cache) ----------
const iconCache = new Map();
export function iconImage(name, color, sw, onReady) {
  const key = `${name}|${color}|${sw}`;
  let im = iconCache.get(key);
  if (!im) {
    im = new Image();
    im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(iconSvg(name, color, sw))}`;
    im.onload = () => onReady && onReady();
    iconCache.set(key, im);
  }
  return im;
}

// ---------- Dégradés ----------
export const GRADIENT_PRESETS = [
  ['#087443', '#092d22'], ['#f5a900', '#e11d48'], ['#7c3aed', '#087443'], ['#facc15', '#f5a900'],
  ['#111827', '#4b5563'], ['#ffffff', '#9bd3b5'], ['#0ea5e9', '#087443'], ['#e11d48', '#7c3aed'],
];
export const BLENDS = [['source-over', 'Normal'], ['multiply', 'Produit (assombrit)'], ['screen', 'Écran (éclaircit)'], ['overlay', 'Incrustation'], ['darken', 'Plus sombre'], ['lighten', 'Plus clair'], ['color-dodge', 'Densité couleur -'], ['soft-light', 'Lumière douce'], ['difference', 'Différence']];
export const CLIPS = [['', 'Aucun'], ['ellipse', 'Cercle ou ellipse'], ['rounded', 'Coins arrondis'], ['triangle', 'Triangle'], ['star', 'Étoile'], ['diamond', 'Losange'], ['heart', 'Cœur']];
export function rgba(hex, a = 1) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return hex || 'transparent';
  const n = parseInt(m[1], 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
export const newGrad = (c1 = '#087443', c2 = '#092d22') => ({ type: 'linear', angle: 45, stops: [{ c: c1, a: 1, p: 0 }, { c: c2, a: 1, p: 1 }] });
/** Dégradé d'un calque (compatible avec l'ancien champ fill2). */
export const gradOf = (L) => L.grad || (L.fill2 && L.fill ? newGrad(L.fill, L.fill2) : null);
/** Crée un dégradé dans le repère centré d'une boîte w x h. */
export function makeGradient(ctx, g, w, h) {
  let gr;
  if (g.type === 'radial') gr = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(w, h) / 2);
  else {
    const a = (g.angle * Math.PI) / 180, dx = Math.cos(a), dy = Math.sin(a), len = Math.abs(w * dx) + Math.abs(h * dy);
    gr = ctx.createLinearGradient(-dx * len / 2, -dy * len / 2, dx * len / 2, dy * len / 2);
  }
  [...g.stops].sort((x, y) => x.p - y.p).forEach((st) => gr.addColorStop(Math.min(1, Math.max(0, st.p)), rgba(st.c, st.a ?? 1)));
  return gr;
}

// ---------- Formes ----------
function shapePath(ctx, kind, w, h, radius) {
  const x = -w / 2, y = -h / 2;
  ctx.beginPath();
  if (kind === 'ellipse') ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
  else if (kind === 'triangle') { ctx.moveTo(0, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath(); }
  else if (kind === 'star') {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.42 : 1;
      const px = Math.cos(a) * r * (w / 2), py = Math.sin(a) * r * (h / 2);
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
  } else if (kind === 'diamond') { ctx.moveTo(0, y); ctx.lineTo(x + w, 0); ctx.lineTo(0, y + h); ctx.lineTo(x, 0); ctx.closePath(); }
  else if (kind === 'heart') {
    ctx.moveTo(0, y + h * 0.95);
    ctx.bezierCurveTo(x - w * 0.15, y + h * 0.55, x + w * 0.02, y - h * 0.05, 0, y + h * 0.3);
    ctx.bezierCurveTo(x + w * 0.98, y - h * 0.05, x + w * 1.15, y + h * 0.55, 0, y + h * 0.95); ctx.closePath();
  } else if (kind === 'rounded') roundRect(ctx, x, y, w, h, Math.min(w, h) * 0.22);
  else if (kind === 'line') { ctx.moveTo(x, 0); ctx.lineTo(x + w, 0); }
  else roundRect(ctx, x, y, w, h, Math.min(radius, w / 2, h / 2));
}
function roundRect(ctx, x, y, w, h, r) {
  if (r <= 0) { ctx.rect(x, y, w, h); return; }
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// ---------- Réglages d'image ----------
export const hasAdjust = (a = {}) => ['brightness', 'contrast', 'saturation', 'temperature', 'gray', 'sepia', 'blur', 'vignette'].some((k) => a[k]);

function adjustCanvas(src, a) {
  let c = src;
  if (a.blur > 0) { // flou rapide : réduction puis agrandissement lissé
    const f = 1 + a.blur * 0.6, t = document.createElement('canvas');
    t.width = Math.max(1, Math.round(src.width / f)); t.height = Math.max(1, Math.round(src.height / f));
    const tc = t.getContext('2d'); tc.imageSmoothingQuality = 'high'; tc.drawImage(src, 0, 0, t.width, t.height);
    const o = document.createElement('canvas'); o.width = src.width; o.height = src.height;
    const oc = o.getContext('2d'); oc.imageSmoothingQuality = 'high'; oc.drawImage(t, 0, 0, o.width, o.height);
    c = o;
  }
  const needPix = a.brightness || a.contrast || a.saturation || a.temperature || a.gray || a.sepia || a.vignette;
  if (!needPix) return c;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, c.width, c.height), d = img.data;
  const br = 1 + (a.brightness || 0) / 100, ct = 1 + (a.contrast || 0) / 100, sa = 1 + (a.saturation || 0) / 100;
  const tmp = (a.temperature || 0) * 0.6, gy = (a.gray || 0) / 100, sp = (a.sepia || 0) / 100, vg = (a.vignette || 0) / 100;
  const W = c.width, H = c.height, cx = W / 2, cy = H / 2, maxd = Math.hypot(cx, cy);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    let r = d[i] + tmp, g = d[i + 1], b = d[i + 2] - tmp;
    r *= br; g *= br; b *= br;
    r = (r - 128) * ct + 128; g = (g - 128) * ct + 128; b = (b - 128) * ct + 128;
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    r = l + (r - l) * sa; g = l + (g - l) * sa; b = l + (b - l) * sa;
    if (gy) { r += (l - r) * gy; g += (l - g) * gy; b += (l - b) * gy; }
    if (sp) {
      const sr = 0.393 * r + 0.769 * g + 0.189 * b, sg = 0.349 * r + 0.686 * g + 0.168 * b, sb = 0.272 * r + 0.534 * g + 0.131 * b;
      r += (sr - r) * sp; g += (sg - g) * sp; b += (sb - b) * sp;
    }
    if (vg) {
      const x = p % W, y = (p / W) | 0, k = 1 - vg * Math.pow(Math.hypot(x - cx, y - cy) / maxd, 2.2) * 1.15;
      r *= k; g *= k; b *= k;
    }
    d[i] = r < 0 ? 0 : r > 255 ? 255 : r; d[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g; d[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// ---------- Rendu ----------
const frameCache = new Map();
function imageFrame(L, asset, px) {
  const fw = Math.max(1, Math.round(L.w * px)), fh = Math.max(1, Math.round(L.h * px));
  const key = `${L.src}|${fw}x${fh}|${L.zoom}|${L.ox}|${L.oy}|${L.flip}|${JSON.stringify(L.adj)}`;
  let c = frameCache.get(key);
  if (c) return c;
  c = document.createElement('canvas'); c.width = fw; c.height = fh;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  const s = Math.max(fw / asset.w, fh / asset.h) * L.zoom;
  const dw = asset.w * s, dh = asset.h * s;
  const mx = Math.max(0, (dw - fw) / 2), my = Math.max(0, (dh - fh) / 2);
  const ox = Math.max(-mx, Math.min(mx, L.ox * px)), oy = Math.max(-my, Math.min(my, L.oy * px));
  ctx.translate(fw / 2 + ox, fh / 2 + oy);
  if (L.flip) ctx.scale(-1, 1);
  ctx.drawImage(asset.canvas, -dw / 2, -dh / 2, dw, dh);
  const out = hasAdjust(L.adj) ? adjustCanvas(c, L.adj) : c;
  if (frameCache.size > 24) frameCache.delete(frameCache.keys().next().value);
  frameCache.set(key, out);
  return out;
}

export function drawLayer(ctx, L, env) {
  if (L.hidden) return;
  if (L.type === 'text') layoutText(L); // met à jour la hauteur avant de positionner
  ctx.save();
  ctx.translate(L.x + L.w / 2, L.y + L.h / 2);
  ctx.rotate((L.rot * Math.PI) / 180);
  ctx.globalAlpha = L.opacity;
  if (L.blend && L.blend !== 'source-over') ctx.globalCompositeOperation = L.blend;
  const mask = L.mask && env.assets[L.mask];
  if (mask) { // masque de calque : zones masquées = transparentes
    const k = Math.min(env.px, 4096 / Math.max(L.w, L.h)), ow = Math.max(1, Math.ceil(L.w * k)), oh = Math.max(1, Math.ceil(L.h * k));
    const off = document.createElement('canvas'); off.width = ow; off.height = oh;
    const oc = off.getContext('2d'); oc.scale(ow / L.w, oh / L.h); oc.translate(L.w / 2, L.h / 2);
    drawBody(oc, L, env);
    oc.setTransform(1, 0, 0, 1, 0, 0); oc.globalCompositeOperation = 'destination-in'; oc.drawImage(mask.canvas, 0, 0, ow, oh);
    ctx.drawImage(off, -L.w / 2, -L.h / 2, L.w, L.h);
  } else drawBody(ctx, L, env);
  ctx.restore();
}

/** Dessine le contenu d'un calque, centré sur l'origine, sans rotation. */
function drawBody(ctx, L, env) {
  if (L.clip) { shapePath(ctx, L.clip, L.w, L.h, 0); ctx.clip(); }
  const lines = L.type === 'text' ? layoutText(L) : null;
  if (L.type === 'text') {
    if (L.bg) { ctx.fillStyle = L.bg; ctx.fillRect(-L.w / 2, -L.h / 2, L.w, L.h); }
    ctx.font = fontStr(L); ctx.textBaseline = 'top'; ctx.fillStyle = L.grad ? makeGradient(ctx, L.grad, L.w, L.h) : L.color; ctx.textAlign = L.align;
    if (L.shadow) { ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = L.size * 0.18; ctx.shadowOffsetY = L.size * 0.06; }
    const tx = L.align === 'left' ? -L.w / 2 : L.align === 'right' ? L.w / 2 : 0;
    lines.forEach((ln, i) => {
      const ty = -L.h / 2 + i * L.size * L.lh + (L.size * L.lh - L.size) / 2;
      if (L.strokeW > 0 && L.stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = L.strokeW; ctx.strokeStyle = L.stroke; ctx.strokeText(ln, tx, ty); }
      ctx.fillText(ln, tx, ty);
    });
  } else if (L.type === 'shape') {
    shapePath(ctx, L.kind, L.w, L.h, L.radius);
    if (L.kind !== 'line') {
      const g = gradOf(L);
      ctx.fillStyle = g ? makeGradient(ctx, g, L.w, L.h) : L.fill || 'transparent';
      if (L.fill || g) {
        const ga = ctx.globalAlpha; ctx.globalAlpha = ga * (L.fillA ?? 1);
        if (L.sh) { ctx.shadowColor = 'rgba(9,45,34,.22)'; ctx.shadowBlur = L.sh; ctx.shadowOffsetY = L.sh / 3; }
        ctx.fill(); ctx.shadowColor = 'transparent'; ctx.globalAlpha = ga;
      }
    }
    if (L.strokeW > 0 && L.stroke) { ctx.lineWidth = L.strokeW; ctx.strokeStyle = L.stroke; ctx.lineCap = 'round'; ctx.stroke(); }
  } else if (L.type === 'image') {
    const asset = env.assets[L.src];
    if (asset) {
      const frame = imageFrame(L, asset, env.px);
      if (L.radius > 0) { ctx.beginPath(); roundRect(ctx, -L.w / 2, -L.h / 2, L.w, L.h, Math.min(L.radius, L.w / 2, L.h / 2)); ctx.clip(); }
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(frame, -L.w / 2, -L.h / 2, L.w, L.h);
      if (L.veil) { ctx.fillStyle = makeGradient(ctx, L.veil, L.w, L.h); ctx.fillRect(-L.w / 2, -L.h / 2, L.w, L.h); }
    }
  } else if (L.type === 'icon') {
    const im = iconImage(L.name, L.color, L.sw, env.onAsset);
    if (im.complete && im.naturalWidth) ctx.drawImage(im, -L.w / 2, -L.h / 2, L.w, L.h);
  } else if (L.type === 'path') {
    const sx = L.w / L.ow, sy = L.h / L.oh;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = L.color; ctx.lineWidth = L.width;
    ctx.beginPath();
    L.pts.forEach(([x, y], i) => {
      const px = -L.w / 2 + x * sx, py = -L.h / 2 + y * sy;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    });
    if (L.pts.length === 1) ctx.lineTo(-L.w / 2 + L.pts[0][0] * sx + 0.01, -L.h / 2 + L.pts[0][1] * sy);
    ctx.stroke();
  }
}

/** Dessine le document. px = pixels par unité du document. */
export function renderDoc(ctx, doc, env) {
  ctx.save();
  ctx.scale(env.px, env.px);
  if (doc.bgGrad) { ctx.save(); ctx.translate(doc.w / 2, doc.h / 2); ctx.fillStyle = makeGradient(ctx, doc.bgGrad, doc.w, doc.h); ctx.fillRect(-doc.w / 2, -doc.h / 2, doc.w, doc.h); ctx.restore(); }
  else if (doc.bg && !env.transparent) { ctx.fillStyle = doc.bg; ctx.fillRect(0, 0, doc.w, doc.h); }
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, doc.w, doc.h); ctx.clip();
  for (const L of doc.layers) drawLayer(ctx, L, env);
  ctx.restore();
  ctx.restore();
}

/** Charge les polices et les icônes utilisées avant un rendu final. */
export async function prepare(doc, onAsset) {
  const jobs = [];
  for (const L of doc.layers) {
    if (L.type === 'text' && document.fonts) jobs.push(document.fonts.load(fontStr(L, 32), L.text).catch(() => {}));
    if (L.type === 'icon') {
      const im = iconImage(L.name, L.color, L.sw, onAsset);
      if (!im.complete) jobs.push(new Promise((r) => { im.addEventListener('load', r, { once: true }); im.addEventListener('error', r, { once: true }); }));
    }
  }
  await Promise.all(jobs);
}

// ---------- Géométrie ----------
export const toRad = (d) => (d * Math.PI) / 180;
export function center(L) { return { x: L.x + L.w / 2, y: L.y + L.h / 2 }; }
export function toLocal(L, pt) {
  const c = center(L), a = -toRad(L.rot), dx = pt.x - c.x, dy = pt.y - c.y;
  return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) };
}
export function fromLocal(L, p) {
  const c = center(L), a = toRad(L.rot);
  return { x: c.x + p.x * Math.cos(a) - p.y * Math.sin(a), y: c.y + p.x * Math.sin(a) + p.y * Math.cos(a) };
}
export function hitTest(doc, pt, tol = 0) {
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const L = doc.layers[i];
    if (L.hidden || L.locked) continue;
    const p = toLocal(L, pt), pad = L.type === 'shape' && L.kind === 'line' ? Math.max(tol, 14) : tol;
    if (Math.abs(p.x) <= L.w / 2 + pad && Math.abs(p.y) <= L.h / 2 + pad) return L;
  }
  return null;
}
/** Boîte englobante alignée sur les axes d'un calque tourné. */
export function aabb(L) {
  const hw = L.w / 2, hh = L.h / 2, c = center(L);
  const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => fromLocal(L, { x, y }));
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return { x0, x1, y0, y1, cx: c.x, cy: c.y };
}

export const layerName = (L) => (L.name ? L.name : L.frame ? (L.comp ? (L.master ? 'Composant' : 'Instance') : 'Cadre') : ({
  text: () => (L.text.replace(/\s+/g, ' ').trim().slice(0, 22) || 'Texte'),
  shape: () => ({ rect: 'Rectangle', ellipse: 'Ellipse', triangle: 'Triangle', star: 'Étoile', line: 'Ligne', diamond: 'Losange', heart: 'Cœur', rounded: 'Rectangle arrondi' }[L.kind]),
  image: () => 'Image', icon: () => 'Icône', path: () => 'Dessin',
}[L.type]()));
