// Studio : éditeur de visuels et de photos (calques, texte, formes, filtres, modèles).
// Tout se passe sur l'appareil. Les fichiers ne sont jamais envoyés.
import { mountHeader, consumeUse, toast, downloadBlob, canShareFile, shareFile, esc } from '../shared/account.js';
import { icon, hydrateIcons, ICON_NAMES } from '../shared/icons.js';
import * as E from './engine.js';
import { TEMPLATES, CATEGORIES } from './templates.js';
import * as store from './store.js';
import * as LY from './layout.js';
import { KIT, kitItem } from './uikit.js';
import { generate, cssFor } from './codegen.js';
import { KINDS } from './docfields.js';

const TOOL = 'studio';
const PDFLIB_URL = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm';
const MP_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
const PALETTE = ['#111827', '#ffffff', '#087443', '#092d22', '#f5a900', '#e11d48', '#16a34a', '#facc15', '#7c3aed', '#9ca3af'];
const MIN = 24;
const OVP = 44; // marge du calque de poignées autour de la page (px)

mountHeader({ title: 'Studio', tool: TOOL });
const fl = document.createElement('link'); fl.rel = 'stylesheet'; fl.href = E.FONTS_CSS; document.head.append(fl);

const $ = (s, r = document) => r.querySelector(s);
const stage = $('#stage'), paper = $('#paper'), cv = $('#cv'), ov = $('#ov'), panel = $('#panel'), hint = $('#hint');
const cctx = cv.getContext('2d'), octx = ov.getContext('2d');

// ---------- État ----------
const S = {
  doc: E.newDoc(1080, 1080), assets: {}, sel: null, ids: [], selection: null, selMode: 'rect', wandContig: true, tool: 'select', zoom: 1, tab: 'props',
  hist: [], hi: -1, pid: null, tpl: null, name: 'Sans titre', crop: false, shapeKind: 'rect',
  pencil: { color: '#111827', width: 10 }, alignRel: 'page', paint: { color: '#087443', useGrad: false, tol: 32 },
  gradTool: E.newGrad('#087443', '#092d22'), brush: { hide: true, size: 80, hard: 0.5, flow: 1 }, maskPaint: false, guides: [], cs: 1, drag: null, focusText: false, saved: new Set(),
};
const byId = (id) => S.doc.layers.find((l) => l.id === id) || null;
const layer = () => (S.ids.length === 1 ? byId(S.ids[0]) : null);
const sels = () => S.ids.map(byId).filter(Boolean);
const wd = (ls) => LY.withDesc(S.doc, ls);
function setSel(ids) { const before = S.sel; S.ids = [...new Set(ids)].filter((id) => byId(id)); S.sel = S.ids.length === 1 ? S.ids[0] : null; S.crop = false; if (S.sel !== before) S.maskPaint = false; }
/** Ajoute à la liste les autres calques des groupes touchés. */
function expandGroups(ids) {
  const g = new Set(ids.map(byId).filter((l) => l && l.group).map((l) => l.group));
  return [...new Set([...ids, ...S.doc.layers.filter((l) => l.group && g.has(l.group)).map((l) => l.id)])];
}
function unionBox(ls) {
  const bs = ls.map(E.aabb);
  const x0 = Math.min(...bs.map((b) => b.x0)), y0 = Math.min(...bs.map((b) => b.y0)), x1 = Math.max(...bs.map((b) => b.x1)), y1 = Math.max(...bs.map((b) => b.y1));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
const groupColor = (g) => { let h = 0; for (const c of String(g)) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 70% 50%)`; };
const snap = () => JSON.stringify(S.doc);
let raf = 0;
const invalidate = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); };
const hex = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : '#000000');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- Affichage ----------
function fit() {
  const pad = 96;
  const fs = Math.min((stage.clientWidth - pad) / S.doc.w, (stage.clientHeight - pad) / S.doc.h);
  S.fs = Math.max(0.05, fs);
  S.cs = S.fs * S.zoom;
  const cw = Math.round(S.doc.w * S.cs), ch = Math.round(S.doc.h * S.cs);
  paper.style.width = `${cw}px`; paper.style.height = `${ch}px`;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const f = Math.min(dpr, 4096 / Math.max(cw, ch));
  cv.width = Math.max(1, Math.round(cw * f)); cv.height = Math.max(1, Math.round(ch * f));
  S.f = cv.width / cw; ov.width = Math.round((cw + 2 * OVP) * S.f); ov.height = Math.round((ch + 2 * OVP) * S.f);
  S.px = cv.width / S.doc.w;
  $('#z-fit').textContent = `${Math.round(S.cs * 100)} %`;
  invalidate();
}
new ResizeObserver(() => fit()).observe(stage);

function draw() {
  cctx.setTransform(1, 0, 0, 1, 0, 0);
  cctx.clearRect(0, 0, cv.width, cv.height);
  E.renderDoc(cctx, S.doc, { px: S.px, assets: S.assets, onAsset: invalidate });
  drawOverlay();
}

const HANDLES = { nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0] };
function handlesFor(L) {
  if (L.type === 'text') return ['nw', 'ne', 'se', 'sw', 'e', 'w'];
  if (L.type === 'shape' && L.kind === 'line') return ['e', 'w'];
  return Object.keys(HANDLES);
}

function drawOverlay() {
  octx.setTransform(1, 0, 0, 1, 0, 0);
  octx.clearRect(0, 0, ov.width, ov.height);
  octx.setTransform(S.px, 0, 0, S.px, OVP * S.f, OVP * S.f);
  const u = 1 / S.cs;
  const L = layer();
  if (L && !L.hidden) {
    E.layoutText && L.type === 'text' && E.layoutText(L);
    octx.save();
    octx.translate(L.x + L.w / 2, L.y + L.h / 2); octx.rotate(E.toRad(L.rot));
    octx.lineWidth = 1.5 * u; octx.strokeStyle = '#087443';
    if (S.crop && L.type === 'image') octx.setLineDash([6 * u, 4 * u]);
    octx.strokeRect(-L.w / 2, -L.h / 2, L.w, L.h);
    octx.setLineDash([]);
    if (!L.locked) {
      const hs = 6 * u;
      for (const h of handlesFor(L)) {
        const [hx, hy] = HANDLES[h];
        octx.beginPath(); octx.rect(hx * L.w / 2 - hs, hy * L.h / 2 - hs, hs * 2, hs * 2);
        octx.fillStyle = '#fff'; octx.fill(); octx.stroke();
      }
      const ry = -L.h / 2 - 30 * u;
      octx.beginPath(); octx.moveTo(0, -L.h / 2); octx.lineTo(0, ry); octx.stroke();
      octx.beginPath(); octx.arc(0, ry, 7 * u, 0, Math.PI * 2); octx.fillStyle = '#087443'; octx.fill();
    }
    octx.restore();
  }
  const ml = sels();
  if (ml.length > 1) {
    octx.lineWidth = 1.2 * u; octx.strokeStyle = '#087443';
    for (const T of ml) {
      octx.save(); octx.translate(T.x + T.w / 2, T.y + T.h / 2); octx.rotate(E.toRad(T.rot));
      octx.strokeRect(-T.w / 2, -T.h / 2, T.w, T.h); octx.restore();
    }
    const b = unionBox(ml);
    octx.setLineDash([6 * u, 4 * u]); octx.lineWidth = 1.5 * u; octx.strokeRect(b.x, b.y, b.w, b.h); octx.setLineDash([]);
    if (!ml.some((T) => T.locked)) {
      const hs = 6 * u;
      for (const [hx, hy] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        octx.beginPath(); octx.rect(b.x + hx * b.w - hs, b.y + hy * b.h - hs, hs * 2, hs * 2); octx.fillStyle = '#fff'; octx.fill(); octx.stroke();
      }
    }
  }
  if (S.selection) {
    octx.imageSmoothingEnabled = true; octx.drawImage(S.selection.tint, 0, 0, S.doc.w, S.doc.h);
  }
  { const d = S.drag;
    if (d && d.type === 'sel') {
      octx.strokeStyle = '#087443'; octx.fillStyle = 'rgba(8,116,67,.15)'; octx.lineWidth = 1.5 * u; octx.setLineDash([6 * u, 4 * u]); octx.beginPath();
      const x = Math.min(d.start.x, d.end.x), y = Math.min(d.start.y, d.end.y), w = Math.abs(d.end.x - d.start.x), h = Math.abs(d.end.y - d.start.y);
      if (S.selMode === 'lasso') { d.pts.forEach((q, i) => (i ? octx.lineTo(q.x, q.y) : octx.moveTo(q.x, q.y))); octx.closePath(); }
      else if (S.selMode === 'ellipse') octx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); else octx.rect(x, y, w, h);
      octx.fill(); octx.stroke(); octx.setLineDash([]);
    }
    if (d && d.type === 'grad') {
      octx.strokeStyle = '#f5a900'; octx.fillStyle = '#fff'; octx.lineWidth = 2 * u; octx.beginPath(); octx.moveTo(d.start.x, d.start.y); octx.lineTo(d.end.x, d.end.y); octx.stroke();
      for (const q of [d.start, d.end]) { octx.beginPath(); octx.arc(q.x, q.y, 6 * u, 0, Math.PI * 2); octx.fill(); octx.stroke(); }
    }
    if (S.maskPaint && S.hover && !d) { octx.strokeStyle = '#f5a900'; octx.lineWidth = 1.5 * u; octx.beginPath(); octx.arc(S.hover.x, S.hover.y, S.brush.size / 2, 0, Math.PI * 2); octx.stroke(); }
  }
  if (S.drag && S.drag.type === 'band' && S.drag.box) {
    const r = S.drag.box; octx.fillStyle = 'rgba(8,116,67,.12)'; octx.fillRect(r.x, r.y, r.w, r.h);
    octx.strokeStyle = '#087443'; octx.lineWidth = 1 * u; octx.strokeRect(r.x, r.y, r.w, r.h);
  }
  if (S.guides.length) {
    octx.strokeStyle = '#ff3b8d'; octx.lineWidth = 1 * u; octx.setLineDash([5 * u, 4 * u]);
    for (const g of S.guides) {
      octx.beginPath();
      if (g.x !== undefined) { octx.moveTo(g.x, 0); octx.lineTo(g.x, S.doc.h); } else { octx.moveTo(0, g.y); octx.lineTo(S.doc.w, g.y); }
      octx.stroke();
    }
    octx.setLineDash([]);
  }
  if (S.drag && S.drag.type === 'create' && S.drag.box) {
    const b = S.drag.box; octx.strokeStyle = '#087443'; octx.lineWidth = 1.5 * u; octx.strokeRect(b.x, b.y, b.w, b.h);
  }
}

// ---------- Historique ----------
function updateHistButtons() { $('#b-undo').disabled = S.hi <= 0; $('#b-redo').disabled = S.hi >= S.hist.length - 1; }
function resetHistory() { S.hist = [snap()]; S.hi = 0; updateHistButtons(); }
function commit() {
  LY.reflow(S.doc);
  const s = snap();
  if (s === S.hist[S.hi]) return;
  S.hist = S.hist.slice(0, S.hi + 1); S.hist.push(s);
  if (S.hist.length > 80) S.hist.shift();
  S.hi = S.hist.length - 1;
  updateHistButtons(); scheduleSave();
}
function restore(json) {
  const prev = `${S.doc.w}x${S.doc.h}`;
  S.doc = JSON.parse(json);
  setSel(S.ids);
  if (`${S.doc.w}x${S.doc.h}` !== prev) fit();
  E.prepare(S.doc, invalidate).then(invalidate);
  renderPanel(); invalidate(); updateHistButtons(); scheduleSave();
}
const undo = () => { if (S.hi > 0) { S.hi--; restore(S.hist[S.hi]); } };
const redo = () => { if (S.hi < S.hist.length - 1) { S.hi++; restore(S.hist[S.hi]); } };

// ---------- Calques : actions ----------
function select(id, additive = false) {
  const ids = expandGroups([id]);
  if (additive) { const has = ids.every((i) => S.ids.includes(i)); setSel(has ? S.ids.filter((i) => !ids.includes(i)) : [...S.ids, ...ids]); } else setSel(ids);
  renderPanel(); invalidate();
}
function addLayer(L, { selectIt = true } = {}) {
  const fr = LY.frameAt(S.doc, L); if (fr && fr.id !== L.id) L.parent = fr.id;
  S.doc.layers.push(L);
  if (selectIt) setSel([L.id]);
  E.prepare(S.doc, invalidate).then(invalidate);
  commit(); renderPanel(); invalidate();
}
function dupLayer() {
  const base = S.doc.layers.filter((l) => wd(sels()).includes(l)); if (!base.length) return;
  const gmap = {}, idmap = {}, tops = new Set(S.ids), ids = [];
  const copies = base.map((L) => { const c = JSON.parse(JSON.stringify(L)); c.id = E.newId(); idmap[L.id] = c.id; c.x += 30; c.y += 30; if (c.group) c.group = gmap[c.group] || (gmap[c.group] = E.newId()); if (tops.has(L.id)) ids.push(c.id); return c; });
  copies.forEach((c) => { if (c.parent && idmap[c.parent]) c.parent = idmap[c.parent]; });
  S.doc.layers.push(...copies);
  setSel(ids); commit(); renderPanel(); invalidate();
}
function delLayer() {
  if (!S.ids.length) return;
  const gone = new Set(wd(sels()).map((l) => l.id)); S.doc.layers = S.doc.layers.filter((l) => !gone.has(l.id)); setSel([]);
  commit(); renderPanel(); invalidate();
}
function moveOrder(dir) {
  const a = S.doc.layers, chosen = a.filter((l) => S.ids.includes(l.id)); if (!chosen.length) return;
  if (dir === 'front' || dir === 'back' || chosen.length > 1) {
    const rest = a.filter((l) => !S.ids.includes(l.id));
    S.doc.layers = dir === 'back' ? [...chosen, ...rest] : [...rest, ...chosen];
  } else {
    const L = chosen[0], i = a.indexOf(L); a.splice(i, 1); a.splice(clamp(i + (dir === 'up' ? 1 : -1), 0, a.length), 0, L);
  }
  commit(); renderPanel(); invalidate();
}
/** Déplace un calque dans la pile (id, +1 vers l'avant, -1 vers l'arrière) ou à une position précise. */
function reorderTo(id, targetId, after) {
  const a = S.doc.layers, L = byId(id), T = byId(targetId); if (!L || !T || L === T) return;
  a.splice(a.indexOf(L), 1); a.splice(a.indexOf(T) + (after ? 1 : 0), 0, L);
  commit(); renderPanel(); invalidate();
}
/** Blocs qui se déplacent ensemble : un groupe = un bloc, un calque seul = un bloc. */
function unitsOf(ls) {
  const m = new Map(), out = [];
  for (const L of ls) {
    if (L.group) { if (!m.has(L.group)) { const u = { layers: [] }; m.set(L.group, u); out.push(u); } m.get(L.group).layers.push(L); } else out.push({ layers: [L] });
  }
  return out.map((u) => ({ ...u, box: unionBox(u.layers) }));
}
/** Cadre du calque « parent » : le calque juste en dessous qui contient le bloc. */
function parentBoxOf(u) {
  const pr = u.layers[0].parent && byId(u.layers[0].parent);
  if (pr) { const b = E.aabb(pr); return { x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 }; }
  const arr = S.doc.layers, low = Math.min(...u.layers.map((l) => arr.indexOf(l))), cx = u.box.x + u.box.w / 2, cy = u.box.y + u.box.h / 2;
  for (let i = low - 1; i >= 0; i--) {
    const T = arr[i]; if (T.hidden || S.ids.includes(T.id)) continue;
    const b = E.aabb(T); if (cx >= b.x0 && cx <= b.x1 && cy >= b.y0 && cy <= b.y1) return { x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 };
  }
  return null;
}
function alignLayer(how) {
  const ls = sels().filter((l) => !l.locked); if (!ls.length) return;
  const units = unitsOf(ls), U = unionBox(ls), page = { x: 0, y: 0, w: S.doc.w, h: S.doc.h };
  for (const u of units) {
    let ref = page;
    if (S.alignRel === 'selection' && units.length > 1) ref = U;
    else if (S.alignRel === 'parent') ref = parentBoxOf(u) || page;
    else if (S.alignRel === 'group' && u.layers.length > 1) ref = u.box;
    const b = u.box; let dx = 0, dy = 0;
    if (how === 'l') dx = ref.x - b.x;
    if (how === 'c') dx = ref.x + ref.w / 2 - (b.x + b.w / 2);
    if (how === 'r') dx = ref.x + ref.w - (b.x + b.w);
    if (how === 't') dy = ref.y - b.y;
    if (how === 'm') dy = ref.y + ref.h / 2 - (b.y + b.h / 2);
    if (how === 'b') dy = ref.y + ref.h - (b.y + b.h);
    wd(u.layers).forEach((L) => { L.x += dx; L.y += dy; });
  }
  commit(); invalidate();
}
function distribute(axis) {
  const units = unitsOf(sels().filter((l) => !l.locked)); if (units.length < 3) return;
  const h = axis === 'h', key = h ? 'x' : 'y', size = h ? 'w' : 'h';
  units.sort((a, b) => a.box[key] - b.box[key]);
  const first = units[0].box, last = units[units.length - 1].box;
  const span = last[key] + last[size] - first[key], total = units.reduce((a, u) => a + u.box[size], 0), gap = (span - total) / (units.length - 1);
  let pos = first[key];
  for (const u of units) { const d = pos - u.box[key]; wd(u.layers).forEach((L) => { L[key] += d; }); pos += u.box[size] + gap; }
  commit(); invalidate();
}
function groupSel(on) {
  const ls = sels(); if (ls.length < (on ? 2 : 1)) return;
  const g = E.newId();
  ls.forEach((L) => { if (on) L.group = g; else delete L.group; });
  commit(); renderPanel(); invalidate();
}

// ---------- Masques de calque ----------
let maskN = 0;
const newAssetId = (p = 'm') => `${p}${Date.now().toString(36)}${maskN++}`;
function putAsset(canvas, mime = 'image/png', prefix = 'm') {
  const id = newAssetId(prefix); S.assets[id] = { canvas, w: canvas.width, h: canvas.height, mime }; return id;
}
function newMaskCanvas(L) {
  const k = 1024 / Math.max(L.w, L.h), c = document.createElement('canvas'); c.width = Math.max(8, Math.round(L.w * k)); c.height = Math.max(8, Math.round(L.h * k));
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); return c;
}
const cloneCanvas = (src) => { const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); return c; };
function ensureMask(L) { // renvoie une copie modifiable du masque (ou un nouveau masque opaque)
  const c = L.mask && S.assets[L.mask] ? cloneCanvas(S.assets[L.mask].canvas) : newMaskCanvas(L);
  L.mask = putAsset(c); return c;
}
function maskAdd() { const L = layer(); if (!L) return; ensureMask(L); S.maskPaint = true; commit(); renderPanel(); invalidate(); }
function maskInvert() { const L = layer(); if (!L || !L.mask) return; const c = ensureMask(L), x = c.getContext('2d'); x.globalCompositeOperation = 'xor'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); commit(); invalidate(); }
function maskDel() { const L = layer(); if (!L) return; delete L.mask; S.maskPaint = false; commit(); renderPanel(); invalidate(); }
function stamp(x, y, r, hide, ctx) {
  const b = S.brush, g = ctx.createRadialGradient(x, y, r * b.hard, x, y, r), col = hide ? '0,0,0' : '255,255,255';
  g.addColorStop(0, `rgba(${col},${b.flow})`); g.addColorStop(1, `rgba(${col},0)`);
  ctx.globalCompositeOperation = hide ? 'destination-out' : 'source-over'; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}
function maskStroke(d, pt) {
  const L = byId(d.id); if (!L) return;
  const c = S.assets[L.mask].canvas, x = c.getContext('2d'), sx = c.width / L.w, sy = c.height / L.h, r = S.brush.size / 2 * sx;
  const p = E.toLocal(L, pt), q = { x: (p.x + L.w / 2) * sx, y: (p.y + L.h / 2) * sy };
  const last = d.last || q, dist = Math.hypot(q.x - last.x, q.y - last.y), step = Math.max(1, r * 0.25), n = Math.max(1, Math.ceil(dist / step));
  for (let i = 1; i <= n; i++) stamp(last.x + (q.x - last.x) * i / n, last.y + (q.y - last.y) * i / n, r, S.brush.hide, x);
  d.last = q;
}
/** Applique la sélection au masque du calque : hide = cache l'intérieur, keep = cache l'extérieur. */
function maskFromSelection(how) {
  const L = layer(); if (!L || !S.selection) return toast('Sélectionnez un calque et une zone.', true);
  const c = ensureMask(L), x = c.getContext('2d'), sel = S.selection;
  x.save(); x.scale(c.width / L.w, c.height / L.h); x.translate(L.w / 2, L.h / 2); x.rotate(-E.toRad(L.rot)); x.translate(-(L.x + L.w / 2), -(L.y + L.h / 2));
  if (how === 'hide') { x.globalCompositeOperation = 'destination-out'; x.drawImage(sel.c, 0, 0, S.doc.w, S.doc.h); }
  else { // garder l'intérieur : on efface tout ce qui est hors de la sélection
    const t = document.createElement('canvas'); t.width = sel.c.width; t.height = sel.c.height; const tx = t.getContext('2d');
    tx.fillStyle = '#fff'; tx.fillRect(0, 0, t.width, t.height); tx.globalCompositeOperation = 'destination-out'; tx.drawImage(sel.c, 0, 0);
    x.globalCompositeOperation = 'destination-out'; x.drawImage(t, 0, 0, S.doc.w, S.doc.h);
  }
  x.restore(); commit(); renderPanel(); invalidate();
}

// ---------- Sélection (rectangle, ellipse, lasso, baguette magique) ----------
const selScale = () => Math.min(1, 1200 / Math.max(S.doc.w, S.doc.h));
function blankSel() { const k = selScale(), c = document.createElement('canvas'); c.width = Math.round(S.doc.w * k); c.height = Math.round(S.doc.h * k); return c; }
function tintSel() {
  if (!S.selection) return;
  const t = cloneCanvas(S.selection.c), x = t.getContext('2d'); x.globalCompositeOperation = 'source-in'; x.fillStyle = 'rgba(8,116,67,.38)'; x.fillRect(0, 0, t.width, t.height); S.selection.tint = t;
}
function combineSel(shapeCanvas, op) {
  if (!S.selection || op === 'replace') S.selection = { c: shapeCanvas };
  else {
    const x = S.selection.c.getContext('2d'); x.globalCompositeOperation = op === 'add' ? 'source-over' : 'destination-out'; x.drawImage(shapeCanvas, 0, 0);
    x.globalCompositeOperation = 'source-over';
  }
  S.selection.c.getContext('2d', { willReadFrequently: true });
  tintSel(); renderPanel(); invalidate();
}
function shapeSel(draw) { const c = blankSel(), x = c.getContext('2d'), k = c.width / S.doc.w; x.scale(k, k); x.fillStyle = '#fff'; draw(x); return c; }
const selOp = (e) => (e.shiftKey ? 'add' : e.altKey ? 'sub' : 'replace');
function clearSel() { S.selection = null; renderPanel(); invalidate(); }
function invertSel() {
  if (!S.selection) return; const c = blankSel(), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = 'destination-out'; x.drawImage(S.selection.c, 0, 0); S.selection = { c }; tintSel(); renderPanel(); invalidate();
}
function featherSel(px) {
  if (!S.selection || px <= 0) return; const src = S.selection.c, f = 1 + px * 0.5, t = document.createElement('canvas');
  t.width = Math.max(1, Math.round(src.width / f)); t.height = Math.max(1, Math.round(src.height / f));
  t.getContext('2d').drawImage(src, 0, 0, t.width, t.height);
  const o = blankSel(), ox = o.getContext('2d'); ox.imageSmoothingQuality = 'high'; ox.drawImage(t, 0, 0, o.width, o.height); S.selection = { c: o }; tintSel(); invalidate();
}
function compositeCanvas() {
  const c = blankSel(), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  E.renderDoc(x, S.doc, { px: c.width / S.doc.w, assets: S.assets, onAsset: () => {} }); return c;
}
/** Zone de couleur proche autour d'un point (baguette magique). */
function wandMask(pt, tol, contiguous) {
  const comp = compositeCanvas(), W = comp.width, H = comp.height, k = W / S.doc.w;
  const sx = clamp(Math.round(pt.x * k), 0, W - 1), sy = clamp(Math.round(pt.y * k), 0, H - 1);
  const img = comp.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H), d = img.data, o = (sy * W + sx) * 4;
  const r0 = d[o], g0 = d[o + 1], b0 = d[o + 2], T = tol * 3, match = (i) => Math.abs(d[i] - r0) + Math.abs(d[i + 1] - g0) + Math.abs(d[i + 2] - b0) <= T;
  const out = new Uint8ClampedArray(W * H * 4), seen = new Uint8Array(W * H);
  const mark = (p) => { out[p * 4] = out[p * 4 + 1] = out[p * 4 + 2] = 255; out[p * 4 + 3] = 255; };
  if (!contiguous) { for (let p = 0; p < W * H; p++) if (match(p * 4)) mark(p); }
  else {
    const stack = [sy * W + sx]; seen[stack[0]] = 1;
    while (stack.length) {
      const p = stack.pop(); if (!match(p * 4)) continue; mark(p);
      const x = p % W, y = (p / W) | 0;
      if (x > 0 && !seen[p - 1]) { seen[p - 1] = 1; stack.push(p - 1); }
      if (x < W - 1 && !seen[p + 1]) { seen[p + 1] = 1; stack.push(p + 1); }
      if (y > 0 && !seen[p - W]) { seen[p - W] = 1; stack.push(p - W); }
      if (y < H - 1 && !seen[p + W]) { seen[p + W] = 1; stack.push(p + W); }
    }
  }
  const c = blankSel(); c.getContext('2d').putImageData(new ImageData(out, W, H), 0, 0); return c;
}
/** Ajoute au document un calque image couvrant la page, fait à partir d'un canevas à l'échelle de la sélection. */
function addCanvasLayer(canvas) {
  const W = canvas.width, H = canvas.height, k = W / S.doc.w, d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return toast('La zone est vide.', true);
  const c = document.createElement('canvas'); c.width = x1 - x0 + 1; c.height = y1 - y0 + 1; c.getContext('2d').drawImage(canvas, -x0, -y0);
  addLayer(E.makeLayer('image', { src: putAsset(c), x: x0 / k, y: y0 / k, w: c.width / k, h: c.height / k }));
}
function fillSelection(useGrad, dragLine) {
  if (!S.selection) return toast('Faites d’abord une sélection.', true);
  const c = cloneCanvas(S.selection.c), x = c.getContext('2d'), k = c.width / S.doc.w; x.globalCompositeOperation = 'source-in';
  if (useGrad) {
    x.save(); x.scale(k, k); const g = S.gradTool;
    if (dragLine) {
      const [a, b] = dragLine;
      const gr = g.type === 'radial' ? x.createRadialGradient(a.x, a.y, 0, a.x, a.y, Math.max(1, Math.hypot(b.x - a.x, b.y - a.y))) : x.createLinearGradient(a.x, a.y, b.x, b.y);
      [...g.stops].sort((p, q) => p.p - q.p).forEach((st) => gr.addColorStop(clamp(st.p, 0, 1), E.rgba(st.c, st.a ?? 1))); x.fillStyle = gr;
    } else { x.translate(S.doc.w / 2, S.doc.h / 2); x.fillStyle = E.makeGradient(x, g, S.doc.w, S.doc.h); x.translate(-S.doc.w / 2, -S.doc.h / 2); }
    x.fillRect(0, 0, S.doc.w, S.doc.h); x.restore();
  } else { x.fillStyle = S.paint.color; x.fillRect(0, 0, c.width, c.height); }
  addCanvasLayer(c);
}
function copySelectionToLayer(cut) {
  if (!S.selection) return toast('Faites d’abord une sélection.', true);
  const target = layer(), c = compositeCanvas(), x = c.getContext('2d'); x.globalCompositeOperation = 'destination-in'; x.drawImage(S.selection.c, 0, 0);
  if (cut && target) maskFromSelection('hide');
  addCanvasLayer(c);
}
function selectionPanel() {
  const modes = [['rect', 'marquee', 'Rectangle'], ['ellipse', 'circle', 'Ellipse'], ['lasso', 'lasso', 'Lasso'], ['wand', 'wand', 'Baguette']];
  const has = !!S.selection, L = layer();
  return `${sectionTitle('Outil de sélection')}
    <div class="st-grid c4">${modes.map(([m, i, t]) => `<button class="st-btn ${S.selMode === m ? 'on' : ''}" data-act="selmode" data-v="${m}" style="flex-direction:column;gap:.2rem">${icon(i)}<span style="font-size:.7rem">${t}</span></button>`).join('')}</div>
    ${S.selMode === 'wand' ? `${slider('Tolérance', 'tol', 0, 120, 1, S.paint.tol, { pt: true })}<label class="inline"><input type="checkbox" data-act="wandcontig" ${S.wandContig ? 'checked' : ''}>Zones voisines seulement</label>` : ''}
    <p class="small muted" style="margin:.6rem 0">Maj : ajouter à la sélection. Alt : retirer de la sélection.</p>
    ${has ? `${sectionTitle('Sélection')}
    <div class="st-grid c2"><button class="st-btn" data-act="selinv">Inverser</button><button class="st-btn" data-act="selclear">Désélectionner</button></div>
    ${slider('Adoucir', 'feather', 0, 40, 1, 0, { pt: true })}
    ${sectionTitle('Appliquer')}
    <div class="st-grid c2">
      <button class="st-btn" data-act="selhide" ${L ? '' : 'disabled'}>Masquer l’intérieur</button>
      <button class="st-btn" data-act="selkeep" ${L ? '' : 'disabled'}>Garder l’intérieur</button>
      <button class="st-btn" data-act="selfill">Remplir de couleur</button>
      <button class="st-btn" data-act="selgrad">Remplir en dégradé</button>
      <button class="st-btn" data-act="selcopy">Copier en calque</button>
      <button class="st-btn" data-act="selcut" ${L ? '' : 'disabled'}>Couper en calque</button>
    </div>
    <div style="margin-top:.8rem">${swatches('pt', S.paint.color, { data: 'pt' })}</div>
    ${!L ? '<p class="small muted" style="margin-top:.6rem">Pour masquer une partie d’une photo, sélectionnez d’abord son calque dans la liste ou sur la page, puis revenez ici.</p>' : ''}` : '<p class="st-empty">Dessinez une zone sur la page : elle apparaît en bleu.</p>'}`;
}

// ---------- Images ----------
let assetN = 0;
async function loadAsset(file) {
  let bmp = null;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* repli ci-dessous */ }
  if (!bmp) {
    bmp = await new Promise((res, rej) => {
      const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(file);
    });
  }
  const w0 = bmp.width || bmp.naturalWidth, h0 = bmp.height || bmp.naturalHeight;
  const k = Math.min(1, 2400 / Math.max(w0, h0));
  const c = document.createElement('canvas'); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const id = `a${Date.now().toString(36)}${assetN++}`;
  S.assets[id] = { canvas: c, w: c.width, h: c.height, mime: file.type === 'image/png' ? 'image/png' : 'image/jpeg' };
  return id;
}

async function addImages(files) {
  const list = [...files].filter((f) => f.type.startsWith('image/'));
  if (!list.length) { toast('Choisissez une image (JPG, PNG, WebP).', true); return; }
  for (const f of list) {
    try {
      const id = await loadAsset(f), a = S.assets[id];
      const empty = !S.doc.layers.length;
      if (empty) { // une photo sur une page vide : la page prend la taille de la photo
        const k = Math.min(1, 1800 / Math.max(a.w, a.h));
        S.doc.w = Math.round(a.w * k); S.doc.h = Math.round(a.h * k); S.doc.bg = '#ffffff'; fit();
        addLayer(E.makeLayer('image', { src: id, x: 0, y: 0, w: S.doc.w, h: S.doc.h }));
      } else {
        const k = Math.min(S.doc.w * 0.8 / a.w, S.doc.h * 0.8 / a.h);
        const w = a.w * k, h = a.h * k;
        addLayer(E.makeLayer('image', { src: id, x: (S.doc.w - w) / 2, y: (S.doc.h - h) / 2, w, h }));
      }
    } catch (e) { console.error(e); toast('Cette image n’a pas pu être ouverte.', true); }
  }
  setTool('select');
}

let segP = null;
function getSegmenter() {
  if (!segP) {
    segP = (async () => {
      const vision = await import(`${MP_BASE}/vision_bundle.mjs`);
      const fs = await vision.FilesetResolver.forVisionTasks(`${MP_BASE}/wasm`);
      return vision.ImageSegmenter.createFromOptions(fs, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false,
      });
    })().catch((e) => { segP = null; throw e; });
  }
  return segP;
}
async function removeBackground() {
  const L = layer(); if (!L || L.type !== 'image') return;
  const btn = $('[data-act="removebg"]'); if (btn) { btn.disabled = true; btn.textContent = 'Détourage en cours...'; }
  try {
    const a = S.assets[L.src], seg = await getSegmenter();
    const res = seg.segment(a.canvas), m = res.confidenceMasks[0];
    const mc = document.createElement('canvas'); mc.width = m.width; mc.height = m.height;
    const mx = mc.getContext('2d'), im = mx.createImageData(m.width, m.height), conf = m.getAsFloat32Array();
    for (let i = 0; i < conf.length; i++) im.data[i * 4 + 3] = clamp((conf[i] - 0.3) / 0.4, 0, 1) * 255;
    mx.putImageData(im, 0, 0); res.close?.();
    const c = document.createElement('canvas'); c.width = a.w; c.height = a.h;
    const cx = c.getContext('2d'); cx.drawImage(a.canvas, 0, 0);
    cx.globalCompositeOperation = 'destination-in'; cx.imageSmoothingQuality = 'high'; cx.drawImage(mc, 0, 0, a.w, a.h);
    const id = `a${Date.now().toString(36)}${assetN++}`;
    S.assets[id] = { canvas: c, w: a.w, h: a.h, mime: 'image/png' };
    L.origSrc = L.origSrc || L.src; L.src = id;
    commit(); toast('Fond supprimé. Fonctionne surtout sur les portraits.');
  } catch (e) {
    console.error(e); toast('La suppression du fond n’a pas pu se charger (connexion ?).', true);
  }
  renderPanel(); invalidate();
}

// ---------- Panneaux ----------
const swatches = (key, cur, { none = false, data = 'k' } = {}) => `
  <div class="st-colors">
    ${none ? `<button class="sw none ${!cur ? 'on' : ''}" data-act="setc" data-k="${key}" data-v="" aria-label="Aucune"></button>` : ''}
    ${PALETTE.map((c) => `<button class="sw ${cur && cur.toLowerCase() === c ? 'on' : ''}" style="background:${c}" data-act="setc" data-k="${key}" data-v="${c}" aria-label="${c}"></button>`).join('')}
    <input type="color" data-${data}="${key}" data-t="str" value="${hex(cur)}" aria-label="Autre couleur">
  </div>`;
const slider = (label, key, min, max, step, val, o = {}) => {
  const sc = o.scale || 1, shown = Math.round(val * sc * 100) / 100;
  return `<label class="st-slider"><span>${label}</span><input type="range" data-${o.pt ? 'pt' : o.adj ? 'adj' : 'k'}="${key}" data-sc="${sc}" min="${min}" max="${max}" step="${step}" value="${shown}"><output>${shown}</output></label>`;
};
const btn = (act, label, ic, o = '') => `<button class="st-btn ${o}" data-act="${act}">${ic ? icon(ic) : ''}${label}</button>`;
const sectionTitle = (t) => `<h3>${t}</h3>`;

function alignBlock() {
  const opts = [['page', 'La page'], ['selection', 'La sélection'], ['parent', 'Le calque parent (dessous)'], ['group', 'Le groupe']];
  const many = unitsOf(sels()).length >= 3;
  return `${sectionTitle('Aligner par rapport à')}
    <label><select id="align-rel">${opts.map(([v, t]) => `<option value="${v}" ${S.alignRel === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <div class="st-grid c6">${['l|alignL', 'c|alignC', 'r|alignR', 't|alignT', 'm|alignM', 'b|alignB'].map((x) => { const [h, i] = x.split('|'); return `<button class="st-btn" data-act="align" data-v="${h}" aria-label="Aligner" title="${{ l: 'À gauche', c: 'Centrer horizontalement', r: 'À droite', t: 'En haut', m: 'Centrer verticalement', b: 'En bas' }[h]}">${icon(i)}</button>`; }).join('')}</div>
    ${many ? `<div class="st-grid c2" style="margin-top:.4rem"><button class="st-btn" data-act="dist" data-v="h">Répartir en largeur</button><button class="st-btn" data-act="dist" data-v="v">Répartir en hauteur</button></div>` : ''}`;
}
/** Éditeur de dégradé. target : fill, text, bg, veil ou tool. */
function gradHolder(target) {
  const L = layer();
  if (target === 'bg') return [S.doc, 'bgGrad'];
  if (target === 'tool') return [S, 'gradTool'];
  if (target === 'veil') return [L, 'veil'];
  return [L, 'grad'];
}
const getGrad = (t) => { const [o, k] = gradHolder(t); return o && (k === 'grad' && o.type === 'shape' ? E.gradOf(o) : o[k]); };
function gradBlock(target, label = 'Dégradé') {
  const g = getGrad(target);
  const head = target === 'tool' ? '' : `<label class="inline" style="margin-bottom:.5rem"><input type="checkbox" data-act="gradtoggle" data-t="${target}" ${g ? 'checked' : ''}>${label}</label>`;
  if (!g) return head;
  const stops = g.stops.map((st, i) => `<div class="st-stop"><input type="color" data-gs="c" data-i="${i}" data-t="${target}" value="${hex(st.c)}" aria-label="Couleur ${i + 1}">
      <input type="range" data-gs="a" data-i="${i}" data-t="${target}" min="0" max="100" value="${Math.round((st.a ?? 1) * 100)}" title="Opacité"><input type="range" data-gs="p" data-i="${i}" data-t="${target}" min="0" max="100" value="${Math.round(st.p * 100)}" title="Position">
      ${g.stops.length > 2 ? `<button class="st-btn" data-act="stopdel" data-i="${i}" data-t="${target}" aria-label="Retirer">${icon('close')}</button>` : '<span></span>'}</div>`).join('');
  const css = `linear-gradient(90deg, ${[...g.stops].sort((a, b) => a.p - b.p).map((st) => `${E.rgba(st.c, st.a ?? 1)} ${Math.round(st.p * 100)}%`).join(',')})`;
  return `${head}<div class="st-gradbar" style="background:${css}"></div>
    <label>Type<select data-g="type" data-t="${target}"><option value="linear" ${g.type === 'linear' ? 'selected' : ''}>Linéaire</option><option value="radial" ${g.type === 'radial' ? 'selected' : ''}>Radial</option></select></label>
    ${g.type === 'linear' ? `<label class="st-slider"><span>Angle</span><input type="range" data-g="angle" data-t="${target}" min="0" max="360" step="1" value="${g.angle}"><output>${g.angle}</output></label>` : ''}
    <div class="st-small-h"><span>Couleur</span><span>Opacité</span><span>Position</span><span></span></div>${stops}
    <div class="st-grid c2" style="margin:.4rem 0 .6rem"><button class="st-btn" data-act="stopadd" data-t="${target}">${icon('plus')}Ajouter une couleur</button><button class="st-btn" data-act="stopfade" data-t="${target}">Vers transparent</button></div>
    <div class="st-presets">${E.GRADIENT_PRESETS.map(([a, b], i) => `<button data-act="gradpreset" data-v="${i}" data-t="${target}" style="background:linear-gradient(135deg,${a},${b})" aria-label="Préréglage ${i + 1}"></button>`).join('')}</div>`;
}
function maskBlock(L) {
  const clips = E.CLIPS.map(([v, t]) => `<option value="${v}" ${(L.clip || '') === v ? 'selected' : ''}>${t}</option>`).join('');
  const b = S.brush;
  return `${sectionTitle('Forme de découpe')}<label><select data-k="clip" data-t="str">${clips}</select></label>
    ${sectionTitle('Masque de calque')}
    ${L.mask ? `<div class="st-grid c2"><button class="st-btn ${S.maskPaint ? 'on' : ''}" data-act="maskpaint">${icon('brush')}${S.maskPaint ? 'Terminer' : 'Peindre le masque'}</button><button class="st-btn" data-act="maskinv">Inverser</button><button class="st-btn danger" data-act="maskdel" style="grid-column:1/-1">Supprimer le masque</button></div>`
    : `<button class="st-btn" data-act="maskadd" style="width:100%">${icon('mask')}Ajouter un masque</button><p class="small muted" style="margin-top:.4rem">Un masque permet de cacher ou révéler des zones du calque avec un pinceau, sans rien effacer.</p>`}
    ${S.maskPaint && L.mask ? `<div class="st-grid c2" style="margin:.7rem 0 .4rem"><button class="st-btn ${b.hide ? 'on' : ''}" data-act="brushmode" data-v="hide">Masquer</button><button class="st-btn ${!b.hide ? 'on' : ''}" data-act="brushmode" data-v="show">Révéler</button></div>
      <label class="st-slider"><span>Taille</span><input type="range" data-br="size" min="5" max="400" value="${b.size}"><output>${b.size}</output></label>
      <label class="st-slider"><span>Dureté</span><input type="range" data-br="hard" min="0" max="100" value="${Math.round(b.hard * 100)}"><output>${Math.round(b.hard * 100)}</output></label>
      <label class="st-slider"><span>Opacité</span><input type="range" data-br="flow" min="5" max="100" value="${Math.round(b.flow * 100)}"><output>${Math.round(b.flow * 100)}</output></label>` : ''}`;
}

function commonBlock(L) {
  return `
    ${alignBlock()}
    ${sectionTitle('Aspect')}
    ${slider('Opacité', 'opacity', 0, 100, 1, L.opacity, { scale: 100 })}
    ${L.type === 'shape' && L.kind !== 'line' ? slider('Opacité du fond', 'fillA', 0, 100, 1, L.fillA ?? 1, { scale: 100 }) : ''}
    ${slider('Rotation', 'rot', -180, 180, 1, L.rot)}
    <label>Mode de fusion<select data-k="blend" data-t="str">${E.BLENDS.map(([v, t]) => `<option value="${v}" ${(L.blend || 'source-over') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    ${maskBlock(L)}
    ${sectionTitle('Organisation')}
    <div class="st-grid c4">
      <button class="st-btn" data-act="order" data-v="front" title="Premier plan" aria-label="Premier plan">${icon('front')}</button>
      <button class="st-btn" data-act="order" data-v="back" title="Arrière-plan" aria-label="Arrière-plan">${icon('back')}</button>
      <button class="st-btn" data-act="dup" title="Dupliquer" aria-label="Dupliquer">${icon('copy')}</button>
      <button class="st-btn danger" data-act="del" title="Supprimer" aria-label="Supprimer">${icon('trash')}</button>
    </div>`;
}

function textBlock(L) {
  const fonts = E.FONTS.map((f) => `<option ${f.name === L.font ? 'selected' : ''}>${f.name}</option>`).join('');
  return `
    ${sectionTitle('Texte')}
    <label><textarea id="txt" data-k="text" data-t="str">${esc(L.text)}</textarea></label>
    <label>Police<select data-k="font" data-t="str">${fonts}</select></label>
    <div class="st-grid c4" style="margin-bottom:.6rem">
      <button class="st-btn ${L.weight >= 700 ? 'on' : ''}" data-act="bold"><b>G</b></button>
      <button class="st-btn ${L.italic ? 'on' : ''}" data-act="italic"><i>I</i></button>
      <button class="st-btn ${L.align === 'left' ? 'on' : ''}" data-act="align-t" data-v="left" aria-label="À gauche">${icon('textL')}</button>
      <button class="st-btn ${L.align === 'center' ? 'on' : ''}" data-act="align-t" data-v="center" aria-label="Centré">${icon('textC')}</button>
    </div>
    <div class="st-grid c4" style="margin-bottom:.6rem"><button class="st-btn ${L.align === 'right' ? 'on' : ''}" data-act="align-t" data-v="right" aria-label="À droite">${icon('textR')}</button></div>
    ${slider('Taille', 'size', 12, 400, 1, L.size)}
    ${slider('Interligne', 'lh', 0.8, 2, 0.05, L.lh)}
    ${sectionTitle('Couleur du texte')}${swatches('color', L.color)}
    ${gradBlock('text', 'Texte en dégradé')}
    ${sectionTitle('Fond du texte')}${swatches('bg', L.bg, { none: true })}
    ${sectionTitle('Contour')}${swatches('stroke', L.stroke, { none: true })}
    ${L.stroke ? slider('Épaisseur', 'strokeW', 0, 30, 1, L.strokeW) : ''}
    <label class="inline" style="margin-top:.6rem"><input type="checkbox" data-k="shadow" data-t="bool" ${L.shadow ? 'checked' : ''}>Ombre portée</label>`;
}

function shapeBlock(L) {
  const line = L.kind === 'line';
  return `
    ${line ? '' : `${sectionTitle('Remplissage')}${swatches('fill', L.fill, { none: true })}
    ${gradBlock('fill', 'Remplir avec un dégradé')}`}
    ${sectionTitle(line ? 'Couleur' : 'Contour')}${swatches('stroke', L.stroke, { none: !line })}
    ${slider('Épaisseur', 'strokeW', line ? 1 : 0, 60, 1, L.strokeW || (line ? 6 : 0))}
    ${L.kind === 'rect' ? slider('Arrondi', 'radius', 0, 300, 1, L.radius) : ''}`;
}

function imageBlock(L) {
  const f = (k) => L.adj[k] || 0;
  const filters = Object.entries(E.FILTERS).map(([id, p]) => `<button class="${(L.filter || 'none') === id ? 'on' : ''}" data-act="filter" data-v="${id}"><canvas width="96" height="96" data-fp="${id}"></canvas>${p.label}</button>`).join('');
  return `
    ${sectionTitle('Cadrage')}
    ${slider('Zoom', 'zoom', 1, 4, 0.01, L.zoom)}
    <div class="st-grid c2" style="margin-bottom:.4rem">
      <button class="st-btn ${S.crop ? 'on' : ''}" data-act="crop">${icon('crop')}${S.crop ? 'Terminer' : 'Recadrer'}</button>
      <button class="st-btn ${L.flip ? 'on' : ''}" data-act="flip">${icon('flip')}Miroir</button>
    </div>
    ${S.crop ? '<p class="small muted">Faites glisser l’image dans son cadre pour la repositionner.</p>' : ''}
    ${slider('Arrondi', 'radius', 0, 500, 1, L.radius)}
    ${sectionTitle('Filtres')}<div class="st-filters">${filters}</div>
    ${sectionTitle('Réglages')}
    ${slider('Luminosité', 'brightness', -60, 60, 1, f('brightness'), { adj: true })}
    ${slider('Contraste', 'contrast', -60, 60, 1, f('contrast'), { adj: true })}
    ${slider('Saturation', 'saturation', -100, 100, 1, f('saturation'), { adj: true })}
    ${slider('Chaleur', 'temperature', -60, 60, 1, f('temperature'), { adj: true })}
    ${slider('Flou', 'blur', 0, 10, 0.5, f('blur'), { adj: true })}
    ${slider('Vignette', 'vignette', 0, 100, 1, f('vignette'), { adj: true })}
    ${sectionTitle('Voile de couleur')}${gradBlock('veil', 'Ajouter un voile en dégradé')}
    ${sectionTitle('Outils')}
    <div class="st-grid c2">
      <button class="st-btn" data-act="removebg">${icon('wand')}Supprimer le fond</button>
      ${L.origSrc ? btn('restorebg', 'Remettre le fond', 'rotateLeft') : ''}
      <button class="st-btn" data-act="replace">${icon('image')}Remplacer</button>
    </div>`;
}

function propsPanel() {
  if (S.tool === 'frame') return `${sectionTitle('Cadre')}
    <p class="small muted" style="margin-bottom:.6rem">Dessinez un cadre sur la page. Les éléments qu’il contient lui sont rattachés et se déplacent avec lui.</p>
    <div class="st-grid c1">${[['mobile', 'Mobile', 390, 844], ['tablet', 'Tablette', 768, 1024], ['web', 'Bureau', 1440, 900]].map(([i, t, w, h]) => `<button class="st-btn" data-act="framepreset" data-v="${i}" style="justify-content:space-between">${t}<small style="opacity:.7">${w} × ${h}</small></button>`).join('')}</div>`;
  if (S.tool === 'shape') return `${sectionTitle('Choisir une forme')}
    <div class="st-grid c3">${[['rect', 'square', 'Rectangle'], ['rounded', 'square', 'Arrondi'], ['ellipse', 'circle', 'Ellipse'], ['triangle', 'triangle', 'Triangle'], ['star', 'star', 'Étoile'], ['diamond', 'square', 'Losange'], ['heart', 'heart', 'Cœur'], ['line', 'minus', 'Ligne']].map(([k, i, t]) => `<button class="st-btn ${S.shapeKind === k ? 'on' : ''}" data-act="kind" data-v="${k}">${icon(i)}${t}</button>`).join('')}</div>
    <p class="st-empty" style="margin-top:1rem">Faites glisser sur la page pour dessiner, ou touchez pour une taille par défaut.</p>`;
  if (S.tool === 'pencil') return `${sectionTitle('Crayon')}${swatches('pc', S.pencil.color, { data: 'pc' })}
    <label class="st-slider" style="margin-top:.8rem"><span>Épaisseur</span><input type="range" data-pw min="2" max="60" step="1" value="${S.pencil.width}"><output>${S.pencil.width}</output></label>
    <p class="st-empty">Dessinez à main levée sur la page. Chaque trait devient un calque que vous pouvez déplacer.</p>`;
  if (S.tool === 'bucket') return `${sectionTitle('Pot de peinture')}${swatches('pt', S.paint.color, { data: 'pt' })}
    <label class="inline" style="margin:.7rem 0"><input type="checkbox" data-act="paintgrad" ${S.paint.useGrad ? 'checked' : ''}>Peindre avec le dégradé</label>
    ${S.paint.useGrad ? gradBlock('tool') : ''}
    ${slider('Tolérance', 'tol', 0, 120, 1, S.paint.tol, { pt: true })}
    <p class="st-empty">Touchez une forme, un texte, une icône ou la page pour la remplir. Sur une photo, touchez une zone de couleur proche pour la repeindre.</p>`;
  if (S.tool === 'gradient') return `${sectionTitle('Dégradé')}${gradBlock('tool')}
    <p class="st-empty" style="margin-top:.8rem">Faites glisser sur une forme, un texte, une photo ou la page pour y appliquer ce dégradé dans la direction du glissement. S'il y a une sélection, elle est remplie.</p>`;
  if (S.tool === 'selection') return selectionPanel();
  if (S.tool === 'text') return `<div class="st-empty"><b>Ajouter du texte</b>Touchez la page à l’endroit où placer le texte.</div>`;
  if (S.ids.length > 1) return multiBlock();
  const L = layer();
  if (!L) return `<div class="st-empty"><b>Aucun élément sélectionné</b>Touchez un élément de la page pour le modifier, ou ajoutez-en un avec les outils à gauche.</div>`;
  const body = { text: textBlock, shape: shapeBlock, image: imageBlock, icon: iconBlock, path: pathBlock }[L.type](L);
  return `${body}${frameBlock(L)}${commonBlock(L)}`;
}
function multiBlock() {
  const ls = sels(), grouped = ls.every((l) => l.group && l.group === ls[0].group);
  return `<button class="st-btn" data-act="wrapframe" style="width:100%;margin-bottom:.8rem">${icon('frame')}Mettre dans un cadre</button>
    <div class="st-empty" style="margin-bottom:1rem"><b>${ls.length} éléments sélectionnés</b>Faites-les glisser ensemble, ou regroupez-les pour qu'ils restent liés.</div>
    <div class="st-grid c2">
      ${grouped ? `<button class="st-btn on" data-act="ungroup">${icon('layers')}Dissocier</button>` : `<button class="st-btn" data-act="group">${icon('layers')}Grouper</button>`}
      <button class="st-btn" data-act="dup">${icon('copy')}Dupliquer</button>
    </div>
    ${alignBlock()}
    ${sectionTitle('Organisation')}
    <div class="st-grid c3">
      <button class="st-btn" data-act="order" data-v="front">${icon('front')}</button>
      <button class="st-btn" data-act="order" data-v="back">${icon('back')}</button>
      <button class="st-btn danger" data-act="del" aria-label="Supprimer">${icon('trash')}</button>
    </div>`;
}
const iconBlock = (L) => `${sectionTitle('Couleur')}${swatches('color', L.color)}${slider('Épaisseur du trait', 'sw', 0.75, 3, 0.05, L.sw)}`;
const pathBlock = (L) => `${sectionTitle('Couleur')}${swatches('color', L.color)}${slider('Épaisseur', 'width', 2, 80, 1, L.width)}`;

function layersPanel() {
  const rows = [...S.doc.layers].reverse().map((L) => {
    const ic = { text: 'type', shape: 'square', image: 'image', icon: 'star', path: 'brush' }[L.type];
    const dep = LY.depthOf(S.doc, L), sty = [L.group ? `border-left:5px solid ${groupColor(L.group)}` : '', dep ? `margin-left:${dep * 14}px` : ''].filter(Boolean).join(';');
    return `<div class="st-layer ${S.ids.includes(L.id) ? 'on' : ''} ${L.hidden ? 'off' : ''}" data-id="${L.id}" draggable="true" ${sty ? `style="${sty}"` : ''}>
      ${icon(L.frame ? (L.comp ? 'component' : 'frame') : ic)}<span class="nm">${esc(E.layerName(L))}${L.group ? ' <small class="muted">(groupe)</small>' : ''}</span>
      <span class="acts">
        <button data-act="lup" data-id="${L.id}" aria-label="Avancer">${icon('arrowUp')}</button>
        <button data-act="ldown" data-id="${L.id}" aria-label="Reculer">${icon('arrowDown')}</button>
        <button data-act="lhide" data-id="${L.id}" aria-label="Afficher ou masquer">${icon(L.hidden ? 'eyeOff' : 'eye')}</button>
        <button data-act="llock" data-id="${L.id}" aria-label="Verrouiller">${icon(L.locked ? 'lock' : 'unlock')}</button>
      </span></div>`;
  }).join('');
  const tip = S.doc.layers.length > 1 ? '<p class="small muted" style="margin-top:.6rem">Glissez un calque pour changer son ordre. Touchez avec Maj ou Ctrl pour en sélectionner plusieurs.</p>' : '';
  return (rows || '<div class="st-empty"><b>Page vide</b>Ajoutez du texte, des formes ou une image.</div>') + tip;
}

function pagePanel() {
  const d = S.doc, cols = docColors();
  return `${sectionTitle('Couleurs du document')}<p class="small muted" style="margin-bottom:.5rem">Changez une couleur ici : elle est remplacée partout.</p>
    <div class="st-colors">${cols.map((c) => `<input type="color" data-recolor="${c}" value="${c}" aria-label="Couleur ${c}">`).join('') || '<span class="muted small">Aucune couleur.</span>'}</div>
    ${tplBlock()}
    ${sectionTitle('Fond de la page')}${swatches('bg', d.bg, { none: true, data: 'doc' })}
    ${gradBlock('bg', 'Fond en dégradé')}
    ${sectionTitle('Taille de la page')}
    <div class="st-grid c2">${E.PAGE_SIZES.map((p) => `<button class="st-btn ${p.w === d.w && p.h === d.h ? 'on' : ''}" data-act="size" data-v="${p.id}" style="flex-direction:column;gap:0">${p.label}<small style="font-weight:500;opacity:.75">${p.w} × ${p.h}</small></button>`).join('')}</div>
    <div class="st-grid c3" style="margin-top:.8rem;align-items:end">
      <label>Largeur<input type="number" id="cw" min="100" max="4000" value="${d.w}"></label>
      <label>Hauteur<input type="number" id="ch" min="100" max="4000" value="${d.h}"></label>
      <button class="st-btn" data-act="customsize" style="margin-bottom:.6rem">Appliquer</button>
    </div>`;
}

let panelScroll = 0;
function renderPanel() {
  const keep = panel.scrollTop;
  panel.innerHTML = S.tab === 'layers' ? layersPanel() : S.tab === 'page' ? pagePanel() : S.tab === 'kit' ? kitPanel() : propsPanel();
  panel.scrollTop = keep;
  let dragLayer = null;
panel.addEventListener('dragstart', (e) => { const r = e.target.closest('.st-layer'); if (r) { dragLayer = r.dataset.id; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', dragLayer); } catch { /* ignoré */ } } });
panel.addEventListener('dragover', (e) => { if (dragLayer && e.target.closest('.st-layer')) e.preventDefault(); });
panel.addEventListener('drop', (e) => {
  const r = e.target.closest('.st-layer'); if (!dragLayer || !r) return;
  e.preventDefault(); const rect = r.getBoundingClientRect(), upper = e.clientY < rect.top + rect.height / 2;
  reorderTo(dragLayer, r.dataset.id, upper); dragLayer = null; // la liste est affichée de haut en bas = de l'avant vers l'arrière
});
document.querySelectorAll('.st-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.tab));
  // aperçus des filtres
  const L = layer();
  if (S.tab === 'props' && L && L.type === 'image') {
    panel.querySelectorAll('canvas[data-fp]').forEach((c) => {
      const p = E.FILTERS[c.dataset.fp], t = { ...L, x: 0, y: 0, w: 96, h: 96, rot: 0, radius: 0, opacity: 1, adj: p.adj, zoom: 1, ox: 0, oy: 0 };
      E.drawLayer(c.getContext('2d'), t, { assets: S.assets, px: 1 });
    });
  }
  if (S.focusText) { S.focusText = false; setTimeout(() => { const t = $('#txt'); if (t) { t.focus(); t.select(); } }, 60); }
}

// ---------- Cadres, composants, code ----------
const TAGS_FRAME = [['', 'div'], ['section', 'section'], ['nav', 'nav'], ['header', 'header'], ['footer', 'footer'], ['button', 'button'], ['a', 'lien'], ['input', 'champ de saisie']];
const TAGS_TEXT = [['', 'p'], ['h1', 'h1'], ['h2', 'h2'], ['h3', 'h3'], ['span', 'span']];
const opt = (list, cur) => list.map(([v, t]) => `<option value="${v}" ${(cur || '') === v ? 'selected' : ''}>${t}</option>`).join('');
const sel = (key, list, cur, label) => `<label>${label}<select data-lay="${key}">${list.map(([v, t]) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
function frameBlock(L) {
  const lay = L.layout, inComp = LY.rootOf(S.doc, L), isInst = inComp && inComp.comp && !inComp.master;
  let h = `${sectionTitle('Cadre et structure')}<label>Nom<input type="text" data-k="name" data-t="str" value="${esc(L.name || '')}" placeholder="${esc(E.layerName(L))}"></label>`;
  if (L.type === 'text') h += `<label>Balise HTML<select data-k="tag" data-t="str">${opt(TAGS_TEXT, L.tag)}</select></label><label class="inline"><input type="checkbox" data-k="autoW" data-t="bool" ${L.autoW ? 'checked' : ''}>Largeur automatique</label>`;
  if (L.frame) {
    h += `<label>Balise HTML<select data-k="tag" data-t="str">${opt(TAGS_FRAME, L.tag)}</select></label>
      ${slider('Ombre', 'sh', 0, 60, 1, L.sh || 0)}
      <label class="inline" style="margin:.6rem 0"><input type="checkbox" data-act="laytoggle" ${lay ? 'checked' : ''}>Mise en page automatique</label>`;
    if (lay) h += `<div class="st-grid c2" style="margin-bottom:.4rem"><button class="st-btn ${lay.dir === 'col' ? 'on' : ''}" data-act="laydir" data-v="col">Vertical</button><button class="st-btn ${lay.dir === 'row' ? 'on' : ''}" data-act="laydir" data-v="row">Horizontal</button></div>
      <label class="st-slider"><span>Espace</span><input type="range" data-lay="gap" min="0" max="120" value="${lay.gap}"><output>${lay.gap}</output></label>
      <label class="st-slider"><span>Marge</span><input type="range" data-lay="pad" min="0" max="120" value="${lay.pad}"><output>${lay.pad}</output></label>
      ${sel('align', [['start', 'Début'], ['center', 'Centre'], ['end', 'Fin'], ['stretch', 'Étirer']], lay.align, 'Alignement')}
      ${sel('justify', [['start', 'Début'], ['center', 'Centre'], ['end', 'Fin'], ['between', 'Espacé']], lay.justify, 'Répartition')}
      ${sel('fit', [['hug', 'Ajusté au contenu'], ['fixed', 'Taille fixe']], lay.fit, 'Taille du cadre')}`;
    h += `<div class="st-grid c2" style="margin-top:.7rem"><button class="st-btn" data-act="unframe">Défaire le cadre</button>${L.comp && L.master ? `<button class="st-btn" data-act="updcomp" data-v="${L.comp}">Mettre à jour (${LY.instancesOf(S.doc, L.comp).length})</button>` : L.comp ? '<button class="st-btn" data-act="detach">Détacher</button>' : '<button class="st-btn" data-act="mkcomp">Créer un composant</button>'}</div>`;
  } else h += `<div class="st-grid c2" style="margin-top:.7rem"><button class="st-btn" data-act="wrapframe">${icon('frame')}Dans un cadre</button>${L.parent ? '<button class="st-btn" data-act="unparent">Sortir du cadre</button>' : '<span></span>'}</div>`;
  if (isInst && !L.frame) h += '<p class="small muted" style="margin-top:.5rem">Ce calque fait partie d’une instance : modifiez le composant d’origine puis mettez à jour pour répercuter les changements.</p>';
  if (S.tpl) h += `<label class="inline" style="margin-top:.6rem"><input type="checkbox" data-k="every" data-t="bool" ${L.every ? 'checked' : ''}>Répéter sur chaque page</label>`;
  h += `<button class="st-btn" data-act="exportsel" style="width:100%;margin-top:.7rem">${icon('download')}Exporter cet élément en PNG</button>`;
  h += `${sectionTitle('Code CSS de cet élément')}<textarea readonly rows="6" class="st-code" id="css-out">${esc(cssFor(S.doc, L))}</textarea><button class="st-btn" data-act="copycss" style="margin-top:.4rem">Copier le CSS</button>`;
  return h;
}
function kitPanel() {
  const comps = Object.entries(S.doc.components || {}).filter(([cid]) => LY.masterOf(S.doc, cid));
  const mine = comps.length ? comps.map(([cid, c]) => `<div class="st-comp"><b>${esc(c.name)}</b><small>${LY.instancesOf(S.doc, cid).length} instance(s)</small>
      <div class="st-grid c3"><button class="st-btn" data-act="compadd" data-v="${cid}">Insérer</button><button class="st-btn" data-act="updcomp" data-v="${cid}">Mettre à jour</button><button class="st-btn" data-act="compgo" data-v="${cid}">Modifier</button></div></div>`).join('')
    : '<p class="small muted">Sélectionnez un cadre puis « Créer un composant » dans les réglages. Vous pourrez l’insérer plusieurs fois et tout mettre à jour d’un coup.</p>';
  return `${sectionTitle('Mes composants')}${mine}
    ${KIT.map((c) => `${sectionTitle(c.cat)}<div class="st-grid c2">${c.items.map((i) => `<button class="st-btn" data-act="kitadd" data-v="${i.id}">${i.label}</button>`).join('')}</div>`).join('')}`;
}
function placeTree(tree) {
  S.doc.layers.push(...tree); LY.reflow(S.doc);
  const r = tree[0], dx = Math.max(10, (S.doc.w - r.w) / 2) - r.x, dy = Math.max(10, (S.doc.h - r.h) / 2) - r.y;
  for (const l of tree) { l.x += dx; l.y += dy; }
  const others = S.doc.layers.filter((l) => !tree.includes(l) && !l.parent && !l.hidden).map(E.aabb);
  const hit = () => others.some((o) => r.x < o.x1 && r.x + r.w > o.x0 && r.y < o.y1 && r.y + r.h > o.y0);
  for (let i = 0; i < 12 && hit(); i++) { const mx = r.w + 40; const nx = r.x + mx; const mv = nx + r.w > S.doc.w ? [-(r.x - 20), r.h + 40] : [mx, 0]; for (const l of tree) { l.x += mv[0]; l.y += mv[1]; } }
  setSel([r.id]); S.tab = 'props'; commit(); renderPanel(); invalidate();
  E.prepare(S.doc, invalidate).then(() => { LY.reflow(S.doc); if (S.hi === S.hist.length - 1) S.hist[S.hi] = snap(); invalidate(); });
}
async function exportSelection() {
  const ls = wd(sels()); if (!ls.length) return;
  const b = unionBox(ls), d = { w: Math.ceil(b.w), h: Math.ceil(b.h), bg: '', layers: ls.map((l) => ({ ...JSON.parse(JSON.stringify(l)), x: l.x - b.x, y: l.y - b.y })) };
  const k = Math.min(2, Math.sqrt(16e6 / (d.w * d.h))), c = document.createElement('canvas'); c.width = Math.round(d.w * k); c.height = Math.round(d.h * k);
  await E.prepare(d, () => {}); E.renderDoc(c.getContext('2d'), d, { px: k, assets: S.assets, onAsset: () => {} });
  if (!(await consumeUse(TOOL))) return;
  downloadBlob(await toBlob(c, 'image/png'), `${(E.layerName(sels()[0]) || 'element').replace(/[^\w-]+/g, '-')}.png`);
}
function codeModal() {
  const d = S.doc; let mode = 'css', embed = true, view = 'code';
  const m = modal(`<h2>Code de la maquette</h2>
    <p class="ka-small">HTML et CSS prêts à copier. Les cadres à mise en page automatique deviennent des blocs flex, les autres éléments sont positionnés précisément.</p>
    <div class="tpl-cats" id="cm-mode"><button class="on" data-m="css">HTML + CSS</button><button data-m="bootstrap">Bootstrap 5</button><button data-m="tailwind">Tailwind CSS</button></div>
    <div class="row" style="margin:.4rem 0"><label class="inline"><input type="checkbox" id="cm-embed" checked>Intégrer les images dans le fichier</label>
      <span style="flex:1"></span><span id="cm-dev" class="row" style="gap:.3rem"><button class="st-btn" data-w="390px">Mobile</button><button class="st-btn" data-w="768px">Tablette</button><button class="st-btn" data-w="100%">Bureau</button></span><button class="st-btn" id="cm-view">Voir l’aperçu</button></div>
    <textarea readonly id="cm-code" class="st-code" rows="16" style="width:100%"></textarea>
    <iframe id="cm-prev" title="Aperçu" hidden style="width:100%;height:420px;border:1px solid var(--rule);border-radius:12px;background:#fff"></iframe>
    <div class="row" style="margin-top:.8rem"><button class="btn primary" id="cm-copy">Copier le code</button><button class="btn" id="cm-dl">Télécharger le fichier .html</button></div>
    <p class="ka-small" id="cm-msg"></p>`, 'wide');
  let out = null;
  const run = () => {
    out = generate(d, S.assets, mode, { embed, title: S.name });
    $('#cm-code', m.el).value = out.html.replace(/(data:image\/jpeg;base64,)[A-Za-z0-9+/=]{40,}/g, '$1…');
    $('#cm-prev', m.el).srcdoc = out.html;
    const note = out.images.length ? `${out.images.length} image(s) à placer dans un dossier « images ».` : '';
    $('#cm-msg', m.el).textContent = note;
  };
  $('#cm-mode', m.el).addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (!b) return; mode = b.dataset.m; $('#cm-mode', m.el).querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); run(); });
  $('#cm-dev', m.el).addEventListener('click', (e) => { const b = e.target.closest('[data-w]'); if (!b) return; const f = $('#cm-prev', m.el); f.style.width = b.dataset.w; if (view === 'code') $('#cm-view', m.el).click(); });
  $('#cm-embed', m.el).onchange = (e) => { embed = e.target.checked; run(); };
  $('#cm-view', m.el).onclick = () => { view = view === 'code' ? 'prev' : 'code'; $('#cm-code', m.el).hidden = view !== 'code'; $('#cm-prev', m.el).hidden = view === 'code'; $('#cm-view', m.el).textContent = view === 'code' ? 'Voir l’aperçu' : 'Voir le code'; };
  $('#cm-copy', m.el).onclick = async () => { if (!(await consumeUse(TOOL))) return; try { await navigator.clipboard.writeText(out.html); toast('Code copié.'); } catch { const t = $('#cm-code', m.el); t.hidden = false; t.select(); toast('Sélectionnez puis copiez le code.', true); } };
  $('#cm-dl', m.el).onclick = async () => {
    if (!(await consumeUse(TOOL))) return;
    downloadBlob(new Blob([out.html], { type: 'text/html' }), `${(S.name || 'maquette').replace(/[^\w-]+/g, '-')}.html`);
    for (const im of out.images) { const b = await toBlob(im.asset.canvas, 'image/jpeg', 0.9); downloadBlob(b, im.name.split('/').pop()); }
  };
  run();
}
$('#b-code').onclick = codeModal;
function recolor(from, to) {
  const re = new RegExp(`"${from.replace('#', '#')}"`, 'gi');
  S.doc = JSON.parse(JSON.stringify(S.doc).replace(re, `"${to}"`)); commit(); renderPanel(); invalidate();
}
function tplBlock() {
  const k = S.tpl && S.tpl.kind;
  const kinds = Object.entries(KINDS).map(([id, v]) => `<option value="${id}" ${k === id ? 'selected' : ''}>${v.label}</option>`).join('');
  const fields = k ? `<p class="small muted" style="margin:.6rem 0 .4rem">Touchez un champ pour l’ajouter sur la page. Il sera remplacé par les informations saisies.</p>
    <div class="st-grid c2">${KINDS[k].fields.map(([key, label]) => `<button class="st-btn" data-act="tplfield" data-v="${key}">{{${key}}}</button>`).join('')}
    ${k === 'carte' ? `<button class="st-btn" data-act="tplqr">QR code</button>` : ''}${k === 'cv' || k === 'lettre' || k === 'texte' ? '<button class="st-btn" data-act="tplfield" data-v="page">{{page}}</button><button class="st-btn" data-act="tplfield" data-v="pages">{{pages}}</button>' : ''}</div>
    <p class="small muted" style="margin-top:.6rem">${k === 'lettre' ? 'Le champ {{corps}} reçoit le texte de la lettre.' : k === 'texte' ? 'Le champ {{contenu}} se répartit sur plusieurs pages si besoin.' : ''}</p>
    <div class="st-grid c2" style="margin-top:.6rem"><a class="st-btn" href="../documents/?type=${k}" style="text-decoration:none">Ouvrir dans Documents</a><button class="st-btn danger" data-act="tploff">Retirer</button></div>` : '';
  return `${sectionTitle('Modèle réutilisable')}<p class="small muted" style="margin-bottom:.5rem">Faites de ce projet un modèle de CV, de lettre, de carte de visite ou de texte. Il apparaîtra dans l’outil Documents.</p>
    <label>Type de modèle<select id="tpl-kind"><option value="">Pas un modèle</option>${kinds}</select></label>${fields}`;
}
function docColors() {
  const set = new Map(); const add = (c) => { if (/^#[0-9a-f]{6}$/i.test(c || '')) set.set(c.toLowerCase(), (set.get(c.toLowerCase()) || 0) + 1); };
  add(S.doc.bg); S.doc.layers.forEach((L) => { add(L.fill); add(L.color); add(L.stroke); add(L.bg); });
  return [...set.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18).map(([c]) => c);
}

// ---------- Dégradés : accès et édition ----------
const cloneG = (g) => JSON.parse(JSON.stringify(g));
function gradRef(t) { // dégradé stocké (matérialise l'ancien fill2 si besoin)
  const [o, k] = gradHolder(t); if (!o) return null;
  if (!o[k]) { const g = getGrad(t); if (g) { o[k] = cloneG(g); if (k === 'grad') delete o.fill2; } }
  return o[k] || null;
}
const gradCss = (g) => `linear-gradient(90deg, ${[...g.stops].sort((a, b) => a.p - b.p).map((st) => `${E.rgba(st.c, st.a ?? 1)} ${Math.round(st.p * 100)}%`).join(',')})`;
function gradToggle(t, on) {
  const L = layer(), [o, k] = gradHolder(t); if (!o) return;
  if (!on) { delete o[k]; if (k === 'grad') delete o.fill2; return; }
  if (t === 'bg') o[k] = E.newGrad(S.doc.bg || '#ffffff', '#087443');
  else if (t === 'veil') o[k] = { type: 'linear', angle: 90, stops: [{ c: '#000000', a: 0, p: 0 }, { c: '#000000', a: 0.7, p: 1 }] };
  else if (L && L.type === 'text') o[k] = E.newGrad(L.color || '#111827', '#087443');
  else o[k] = E.newGrad((L && L.fill) || '#087443', '#092d22');
}
function angleOf(a, b, rot = 0) { let d = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI - rot; return Math.round(((d % 360) + 360) % 360); }
function applyPaint(T) {
  const g = S.paint.useGrad ? cloneG(S.gradTool) : null, c = S.paint.color;
  if (T.type === 'shape') { if (g) { T.grad = g; delete T.fill2; if (T.kind === 'line') T.stroke = c; } else { delete T.grad; delete T.fill2; if (T.kind === 'line') T.stroke = c; else T.fill = c; } }
  else if (T.type === 'text') { if (g) T.grad = g; else { delete T.grad; T.color = c; } }
  else if (T.type === 'icon' || T.type === 'path') T.color = c;
}
function bucketAt(pt) {
  if (S.selection) {
    const k = S.selection.c.width / S.doc.w, d = S.selection.c.getContext('2d', { willReadFrequently: true }).getImageData(Math.round(pt.x * k), Math.round(pt.y * k), 1, 1).data;
    if (d[3] > 20) { fillSelection(S.paint.useGrad); return; }
  }
  const hit = E.hitTest(S.doc, pt, 2 / S.cs);
  if (hit && hit.type === 'image') {
    const prev = S.selection; S.selection = { c: wandMask(pt, S.paint.tol, true) }; fillSelection(S.paint.useGrad); S.selection = prev; return;
  }
  if (hit) { applyPaint(hit); setSel([hit.id]); }
  else if (S.paint.useGrad) S.doc.bgGrad = cloneG(S.gradTool);
  else { S.doc.bg = S.paint.color; delete S.doc.bgGrad; }
  commit(); renderPanel(); invalidate();
}
function gradientDrag(a, b) {
  if (Math.hypot(b.x - a.x, b.y - a.y) < 6 / S.cs) return;
  if (S.selection) { fillSelection(true, [a, b]); return; }
  const hit = E.hitTest(S.doc, a, 2 / S.cs), g = cloneG(S.gradTool);
  if (hit) {
    g.angle = angleOf(a, b, hit.rot || 0);
    if (hit.type === 'shape' || hit.type === 'text') { hit.grad = g; delete hit.fill2; setSel([hit.id]); }
    else if (hit.type === 'image') { hit.veil = g; setSel([hit.id]); }
    else return toast('Ce type d’élément n’accepte pas de dégradé.', true);
  } else { g.angle = angleOf(a, b); S.doc.bgGrad = g; }
  commit(); renderPanel(); invalidate();
}
/** Supprime les masques et images qui ne servent plus ni à l'historique ni au document. */
function gcAssets() {
  const ids = Object.keys(S.assets); if (ids.length < 8) return;
  const used = new Set(), re = /"(?:src|origSrc|mask)":"([^"]+)"/g;
  for (const j of [...S.hist, snap()]) { let m; while ((m = re.exec(j))) used.add(m[1]); }
  for (const id of ids) if (!used.has(id)) { delete S.assets[id]; S.saved.delete(id); }
}

// ---------- Réglages : événements ----------
const setProp = (L, k, v) => { L[k] = v; };
panel.addEventListener('input', (e) => {
  const el = e.target, L = layer();
  if (el.dataset.pw !== undefined) { S.pencil.width = Number(el.value); el.nextElementSibling.textContent = el.value; return; }
  if (el.dataset.pc !== undefined) { S.pencil.color = el.value; return; }
  if (el.dataset.doc !== undefined) { S.doc.bg = el.value; invalidate(); return; }
  if (el.dataset.lay) {
    const F = layer(); if (!F || !F.layout) return; const k = el.dataset.lay;
    F.layout[k] = el.type === 'range' ? Number(el.value) : el.value;
    if (el.type === 'range') el.nextElementSibling.textContent = el.value;
    LY.reflow(S.doc); invalidate(); if (el.type !== 'range') { commit(); renderPanel(); } return;
  }
  if (el.dataset.br) { const k = el.dataset.br, v = Number(el.value); S.brush[k] = k === 'size' ? v : v / 100; el.nextElementSibling.textContent = el.value; return; }
  if (el.dataset.pt !== undefined) {
    if (el.type === 'color') S.paint.color = el.value; else if (el.dataset.pt === 'tol') S.paint.tol = Number(el.value);
    if (el.nextElementSibling && el.nextElementSibling.tagName === 'OUTPUT') el.nextElementSibling.textContent = el.value; return;
  }
  if (el.dataset.g || el.dataset.gs) {
    const g = gradRef(el.dataset.t); if (!g) return;
    if (el.dataset.g === 'type') g.type = el.value;
    else if (el.dataset.g === 'angle') { g.angle = Number(el.value); el.nextElementSibling.textContent = el.value; }
    else { const st = g.stops[Number(el.dataset.i)]; if (st) { if (el.dataset.gs === 'c') st.c = el.value; else if (el.dataset.gs === 'a') st.a = Number(el.value) / 100; else st.p = Number(el.value) / 100; } }
    const bar = panel.querySelector('.st-gradbar'); if (bar) bar.style.background = gradCss(g);
    invalidate(); return;
  }
  if (!L) return;
  if (el.dataset.k) {
    const sc = Number(el.dataset.sc || 1), k = el.dataset.k;
    let v = el.type === 'checkbox' ? el.checked : el.dataset.t === 'str' ? el.value : Number(el.value) / sc;
    setProp(L, k, v);
    if (k === 'text') L.ov = true;
    if (k === 'autoW' && v) { L.w = E.measureTextW(L); E.layoutText(L); }
    if (k === 'tag' && v === '') delete L.tag;
    if (el.type === 'range') el.nextElementSibling.textContent = Math.round(Number(el.value) * 100) / 100;
    if (k === 'font') E.prepare(S.doc, invalidate).then(invalidate);
    invalidate();
  } else if (el.dataset.adj) {
    const v = Number(el.value); if (v) L.adj[el.dataset.adj] = v; else delete L.adj[el.dataset.adj];
    L.filter = 'custom';
    el.nextElementSibling.textContent = el.value; invalidate();
  }
});
panel.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 'align-rel') { S.alignRel = el.value; return; }
  if (el.id === 'tpl-kind') { S.tpl = el.value ? { kind: el.value } : null; scheduleSave(true); renderPanel(); toast(el.value ? 'Ce projet est maintenant un modèle.' : 'Ce projet n’est plus un modèle.'); return; }
  if (el.dataset.recolor) { recolor(el.dataset.recolor, el.value); return; }
  if (el.dataset.lay) { commit(); return; }
  if (el.dataset.k === 'autoW' || el.dataset.k === 'tag') { commit(); renderPanel(); invalidate(); return; }
  if (el.dataset.g || el.dataset.gs) { if (el.dataset.t !== 'tool') commit(); renderPanel(); return; }
  if (el.dataset.pt === 'feather') { featherSel(Number(el.value)); renderPanel(); return; }
  if (el.dataset.k === 'shadow' || el.dataset.k === 'font' || el.dataset.k === 'clip' || el.dataset.k === 'blend') { commit(); renderPanel(); invalidate(); return; }
  if (el.dataset.k || el.dataset.adj || el.dataset.doc !== undefined) { commit(); if (el.dataset.adj) renderPanel(); }
});

panel.addEventListener('click', (e) => {
  const lay = e.target.closest('.st-layer');
  const a = e.target.closest('[data-act]');
  if (a) {
    const act = a.dataset.act, L = layer(), v = a.dataset.v;
    if (act === 'lup' || act === 'ldown') {
      const T = byId(a.dataset.id), arr = S.doc.layers, i = arr.indexOf(T), j = clamp(i + (act === 'lup' ? 1 : -1), 0, arr.length - 1);
      if (T && j !== i) { arr.splice(i, 1); arr.splice(j, 0, T); commit(); renderPanel(); invalidate(); }
      e.stopPropagation(); return;
    }
    if (act === 'lhide' || act === 'llock') {
      const T = S.doc.layers.find((l) => l.id === a.dataset.id);
      if (T) { if (act === 'lhide') T.hidden = !T.hidden; else T.locked = !T.locked; commit(); renderPanel(); invalidate(); }
      e.stopPropagation(); return;
    }
    const T = a.dataset.t;
    if (act === 'kitadd') { const it = kitItem(v); if (it) placeTree(it.build(0, 0)); return; }
    if (act === 'compadd') { const r = LY.insertInstance(S.doc, v, 0, 0); if (r) { const t = [r, ...LY.descendants(S.doc, r.id)]; S.doc.layers = S.doc.layers.filter((l) => !t.includes(l)); placeTree(t); } return; }
    if (act === 'compgo') { const m = LY.masterOf(S.doc, v); if (m) { S.tab = 'props'; setSel([m.id]); renderPanel(); invalidate(); } return; }
    if (act === 'updcomp') { const n = LY.updateInstances(S.doc, v); commit(); renderPanel(); invalidate(); toast(n ? `${n} instance(s) mise(s) à jour.` : 'Aucune instance à mettre à jour.'); return; }
    if (act === 'framepreset') { const sz = E.PAGE_SIZES.find((x) => x.id === v); const F = E.makeLayer('shape', { kind: 'rect', fill: '#ffffff', stroke: '#dde3dc', strokeW: 1, frame: true, x: 40, y: 40, w: sz.w, h: sz.h, name: sz.label }); S.doc.layers.push(F); setTool('select'); setSel([F.id]); commit(); renderPanel(); invalidate(); return; }
    if (act === 'wrapframe' && S.ids.length) { const f = LY.wrapInFrame(S.doc, sels()); setSel([f.id]); commit(); renderPanel(); invalidate(); return; }
    if (act === 'tpl' + 'off') { S.tpl = null; scheduleSave(true); renderPanel(); return; }
    if (act === 'tplfield') { const w = Math.min(S.doc.w * 0.6, 700), T = E.makeLayer('text', { text: `{{${v}}}`, x: 60, y: 60 + (S.doc.layers.length % 12) * 50, w, size: Math.round(S.doc.w / 40) + 8, weight: 700, color: '#123c2d', name: v }); S.tab = 'props'; addLayer(T); return; }
    if (act === 'tplqr') { const sz = Math.round(Math.min(S.doc.w, S.doc.h) * 0.3), Q = E.makeLayer('shape', { kind: 'rect', fill: '#e6f3ec', stroke: '#087443', strokeW: 3, x: S.doc.w - sz - 60, y: 60, w: sz, h: sz, qr: true, name: 'QR code' }); S.tab = 'props'; addLayer(Q); return; }
    if (act === 'exportsel') { exportSelection(); return; }
    if (act === 'copycss') { const t = $('#css-out'); if (t) { t.select(); try { navigator.clipboard.writeText(t.value); toast('CSS copié.'); } catch { /* sélection faite */ } } return; }
    if (act === 'selmode') { S.selMode = v; renderPanel(); return; }
    if (act === 'wandcontig') { S.wandContig = a.checked; return; }
    if (act === 'selinv') { invertSel(); return; }
    if (act === 'selclear') { clearSel(); return; }
    if (act === 'selhide') { maskFromSelection('hide'); return; }
    if (act === 'selkeep') { maskFromSelection('keep'); return; }
    if (act === 'selfill') { fillSelection(false); return; }
    if (act === 'selgrad') { fillSelection(true); return; }
    if (act === 'selcopy') { copySelectionToLayer(false); return; }
    if (act === 'selcut') { copySelectionToLayer(true); return; }
    if (act === 'paintgrad') { S.paint.useGrad = a.checked; renderPanel(); return; }
    if (act === 'dist') { distribute(v); return; }
    if (act === 'gradtoggle') { gradToggle(T, a.checked); commit(); renderPanel(); invalidate(); return; }
    if (['stopadd', 'stopdel', 'stopfade', 'gradpreset'].includes(act)) {
      const g = gradRef(T); if (!g) return;
      if (act === 'stopadd') { const last = [...g.stops].sort((x, y) => x.p - y.p); g.stops.push({ c: last[last.length - 1].c, a: 1, p: 0.5 }); }
      else if (act === 'stopdel') g.stops.splice(Number(a.dataset.i), 1);
      else if (act === 'stopfade') { const sorted = [...g.stops].sort((x, y) => x.p - y.p); sorted[sorted.length - 1].a = 0; }
      else { const [c1, c2] = E.GRADIENT_PRESETS[Number(v)]; g.stops = [{ c: c1, a: 1, p: 0 }, { c: c2, a: 1, p: 1 }]; }
      if (T !== 'tool') commit(); renderPanel(); invalidate(); return;
    }
    if (act === 'maskadd') { maskAdd(); return; }
    if (act === 'maskpaint') { S.maskPaint = !S.maskPaint; renderPanel(); invalidate(); return; }
    if (act === 'maskinv') { maskInvert(); return; }
    if (act === 'maskdel') { maskDel(); return; }
    if (act === 'brushmode') { S.brush.hide = v === 'hide'; renderPanel(); return; }
    if (act === 'setc') {
      if (a.dataset.k === 'pc') { S.pencil.color = v; renderPanel(); return; }
      if (a.dataset.k === 'pt') { S.paint.color = v; renderPanel(); return; }
      if (S.tab === 'page') S.doc.bg = v;
      else if (L) { L[a.dataset.k] = v; if (a.dataset.k === 'stroke' && v && !L.strokeW) L.strokeW = 4; }
      else return;
      commit(); renderPanel(); invalidate(); return;
    }
    if (act === 'kind') { S.shapeKind = v; renderPanel(); return; }
    if (act === 'size') { const p = E.PAGE_SIZES.find((x) => x.id === v); resizeDoc(p.w, p.h); return; }
    if (act === 'customsize') { resizeDoc(clamp(Number($('#cw').value) || 1080, 100, 4000), clamp(Number($('#ch').value) || 1080, 100, 4000)); return; }
    if (['align', 'order', 'dup', 'del', 'group', 'ungroup'].includes(act) && S.ids.length) {
      if (act === 'align') alignLayer(v); else if (act === 'order') moveOrder(v); else if (act === 'dup') dupLayer();
      else if (act === 'del') delLayer(); else groupSel(act === 'group');
      return;
    }
    if (L && act === 'laytoggle') { if (a.checked) L.layout = LY.defaultLayout(); else delete L.layout; commit(); renderPanel(); invalidate(); return; }
    if (L && act === 'laydir') { L.layout.dir = v; commit(); renderPanel(); invalidate(); return; }
    if (L && act === 'unframe') { LY.unwrapFrame(S.doc, L); setSel([]); commit(); renderPanel(); invalidate(); return; }
    if (L && act === 'mkcomp') { LY.makeComponent(S.doc, L, L.name || 'Composant'); commit(); renderPanel(); return; }
    if (L && act === 'detach') { LY.detachInstance(S.doc, L); commit(); renderPanel(); return; }
    if (L && act === 'unparent') { delete L.parent; commit(); renderPanel(); return; }
    if (!L) return;
    if (act === 'align') alignLayer(v);
    else if (act === 'order') moveOrder(v);
    else if (act === 'dup') dupLayer();
    else if (act === 'del') delLayer();
    else if (act === 'bold') { L.weight = L.weight >= 700 ? 400 : 700; E.prepare(S.doc, invalidate).then(invalidate); commit(); renderPanel(); invalidate(); }
    else if (act === 'italic') { L.italic = !L.italic; E.prepare(S.doc, invalidate).then(invalidate); commit(); renderPanel(); invalidate(); }
    else if (act === 'align-t') { L.align = v; commit(); renderPanel(); invalidate(); }
    else if (act === 'filter') { L.filter = v; L.adj = { ...E.FILTERS[v].adj }; commit(); renderPanel(); invalidate(); }
    else if (act === 'crop') { S.crop = !S.crop; renderPanel(); invalidate(); }
    else if (act === 'flip') { L.flip = !L.flip; commit(); renderPanel(); invalidate(); }
    else if (act === 'removebg') removeBackground();
    else if (act === 'restorebg') { L.src = L.origSrc; delete L.origSrc; commit(); renderPanel(); invalidate(); }
    else if (act === 'replace') $('#f-replace').click();
    return;
  }
  if (lay) { select(lay.dataset.id, e.shiftKey || e.ctrlKey || e.metaKey); }
});
function shade(c) {
  const h = hex(c), n = parseInt(h.slice(1), 16);
  const f = (v) => clamp(Math.round(v * 0.55), 0, 255);
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, '0')).join('')}`;
}

document.querySelectorAll('.st-tabs button').forEach((b) => b.addEventListener('click', () => { S.tab = b.dataset.tab; renderPanel(); }));

function resizeDoc(w, h) {
  const d = S.doc, f = Math.min(w / d.w, h / d.h), ox = (w - d.w * f) / 2, oy = (h - d.h * f) / 2;
  for (const L of d.layers) {
    L.x = L.x * f + ox; L.y = L.y * f + oy; L.w *= f; L.h *= f;
    if (L.type === 'text') L.size *= f;
    if (L.type === 'image') { L.ox *= f; L.oy *= f; L.radius *= f; }
  }
  d.w = w; d.h = h; commit(); fit(); renderPanel();
}

// ---------- Outils ----------
document.querySelectorAll('.st-rail button').forEach((b) => b.addEventListener('click', () => {
  const t = b.dataset.tool;
  if (t === 'image') { $('#f-image').click(); return; }
  if (t === 'icons') { iconPicker(); return; }
  if (t === 'templates') { startModal(); return; }
  setTool(t);
}));
function setTool(t) {
  S.tool = t; S.tab = 'props';
  if (t !== 'select' && t !== 'selection') setSel([]);
  document.querySelectorAll('.st-rail button').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
  ov.style.cursor = t === 'select' ? 'default' : 'crosshair';
  S.maskPaint = false; hint.hidden = true;
  renderPanel(); invalidate();
}
$('#f-image').addEventListener('change', (e) => { addImages(e.target.files); e.target.value = ''; });
$('#f-replace').addEventListener('change', async (e) => {
  const f = e.target.files[0], L = layer(); e.target.value = '';
  if (!f || !L) return;
  try { L.src = await loadAsset(f); delete L.origSrc; commit(); renderPanel(); invalidate(); } catch { toast('Cette image n’a pas pu être ouverte.', true); }
});
stage.addEventListener('dragover', (e) => e.preventDefault());
stage.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer.files.length) addImages(e.dataTransfer.files); });

// ---------- Souris et doigt ----------
const ptDoc = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * S.doc.w, y: (e.clientY - r.top) / r.height * S.doc.h }; };

function hitHandle(L, pt) {
  const tol = 17 / S.cs;
  const rp = E.fromLocal(L, { x: 0, y: -L.h / 2 - 30 / S.cs });
  if (Math.hypot(pt.x - rp.x, pt.y - rp.y) < tol) return { kind: 'rotate' };
  for (const h of handlesFor(L)) {
    const [hx, hy] = HANDLES[h], p = E.fromLocal(L, { x: hx * L.w / 2, y: hy * L.h / 2 });
    if (Math.hypot(pt.x - p.x, pt.y - p.y) < tol) return { kind: 'resize', dir: [hx, hy] };
  }
  return null;
}

function hitMultiHandle(pt) {
  const ml = sels(); if (ml.length < 2 || ml.some((T) => T.locked)) return null;
  const b = unionBox(ml), tol = 17 / S.cs;
  for (const [hx, hy] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    if (Math.hypot(pt.x - (b.x + hx * b.w), pt.y - (b.y + hy * b.h)) < tol) return { dir: [hx ? 1 : -1, hy ? 1 : -1], box: b };
  }
  return null;
}
const snapshotOf = (ls) => ls.map((T) => JSON.parse(JSON.stringify(T)));

ov.addEventListener('pointerdown', (e) => {
  if (e.button > 0) return;
  ov.setPointerCapture(e.pointerId);
  const pt = ptDoc(e), L = layer(), multi = e.shiftKey || e.ctrlKey || e.metaKey;
  if (S.tool === 'text') {
    const w = Math.min(S.doc.w * 0.7, 900), size = Math.round(S.doc.w / 12);
    e.preventDefault();
    let col = '#111827';
    try { // texte clair sur fond sombre, sombre sur fond clair
      const d = cctx.getImageData(Math.round(pt.x * S.px), Math.round(pt.y * S.px), 1, 1).data;
      if (d[3] && 0.299 * d[0] + 0.587 * d[1] + 0.114 * d[2] < 140) col = '#ffffff';
    } catch { /* lecture impossible */ }
    const T = E.makeLayer('text', { x: clamp(pt.x - 20, 0, S.doc.w - w), y: Math.max(0, pt.y - size / 2), w, size, text: 'Votre texte', color: col });
    S.tool = 'select'; document.querySelectorAll('.st-rail button').forEach((b) => b.classList.toggle('on', b.dataset.tool === 'select'));
    S.focusText = true; addLayer(T); return;
  }
  if (S.tool === 'bucket') { bucketAt(pt); return; }
  if (S.tool === 'gradient') { S.drag = { type: 'grad', start: pt, end: pt }; return; }
  if (S.tool === 'selection') {
    if (S.selMode === 'wand') { combineSel(wandMask(pt, S.paint.tol, S.wandContig), selOp(e)); return; }
    S.drag = { type: 'sel', start: pt, end: pt, pts: [pt], op: selOp(e) }; return;
  }
  if (S.maskPaint && L && L.mask && S.tool === 'select') {
    L.mask = putAsset(cloneCanvas(S.assets[L.mask].canvas)); const d = { type: 'maskbrush', id: L.id, last: null }; S.drag = d; maskStroke(d, pt); invalidate(); return;
  }
  if (S.tool === 'shape' || S.tool === 'frame') { S.drag = { type: 'create', start: pt, box: null }; return; }
  if (S.tool === 'pencil') { S.drag = { type: 'draw', pts: [pt] }; return; }
  const mh = hitMultiHandle(pt);
  if (mh) { S.drag = { type: 'resizeM', dir: mh.dir, box: mh.box, origs: snapshotOf(sels()) }; return; }
  if (L && !L.locked) {
    const h = hitHandle(L, pt);
    if (h) { S.drag = { type: h.kind, dir: h.dir, orig: JSON.parse(JSON.stringify(L)), start: pt }; return; }
  }
  const hit = E.hitTest(S.doc, pt, 2 / S.cs);
  if (hit) {
    if (multi) { select(hit.id, true); S.drag = null; return; }
    if (!S.ids.includes(hit.id)) { setSel(expandGroups([hit.id])); renderPanel(); }
    const cur = layer();
    if (e.detail >= 2 && cur) {
      if (cur.type === 'text') { S.tab = 'props'; S.focusText = true; renderPanel(); } else if (cur.type === 'image') { S.crop = !S.crop; renderPanel(); }
    }
    if (S.crop && cur && cur.type === 'image') S.drag = { type: 'pan', orig: JSON.parse(JSON.stringify(cur)), start: pt };
    else { const ls = sels().filter((T) => !T.locked); S.drag = { type: 'move', origs: snapshotOf(wd(ls)), start: pt, box: ls.length ? unionBox(ls) : null, moved: false }; }
  } else if (S.tool === 'select') {
    if (!multi) { setSel([]); renderPanel(); }
    S.drag = { type: 'band', start: pt, box: null, base: multi ? [...S.ids] : [] };
  }
  invalidate();
});

function snapMove(L, nx, ny) {
  const thr = 7 / S.cs, o = JSON.parse(JSON.stringify(L)); o.x = nx; o.y = ny;
  const b = E.aabb(o), xs = [0, S.doc.w / 2, S.doc.w], ys = [0, S.doc.h / 2, S.doc.h];
  const mv = S.drag && S.drag.origs ? S.drag.origs : []; for (const T of S.doc.layers) { if (T === L || S.ids.includes(T.id) || T.hidden || mv.some((o) => o.id === T.id)) continue; const t = E.aabb(T); xs.push(t.x0, t.cx, t.x1); ys.push(t.y0, t.cy, t.y1); }
  let dx = 0, dy = 0, gx = null, gy = null, bx = thr, by = thr;
  for (const m of [b.x0, b.cx, b.x1]) for (const c of xs) { const d = c - m; if (Math.abs(d) < bx) { bx = Math.abs(d); dx = d; gx = c; } }
  for (const m of [b.y0, b.cy, b.y1]) for (const c of ys) { const d = c - m; if (Math.abs(d) < by) { by = Math.abs(d); dy = d; gy = c; } }
  S.guides = [];
  if (gx !== null) S.guides.push({ x: gx });
  if (gy !== null) S.guides.push({ y: gy });
  return { x: nx + dx, y: ny + dy };
}

function doResize(d, pt, shift) {
  const O = d.orig, L = layer(); if (!L) return;
  const p = E.toLocal(O, pt), [hx, hy] = d.dir;
  const ax = hx ? -hx * O.w / 2 : 0, ay = hy ? -hy * O.h / 2 : 0;
  let nw = O.w, nh = O.h;
  if (hx) nw = Math.max(MIN, (p.x - ax) * hx);
  if (hy) nh = Math.max(MIN, (p.y - ay) * hy);
  const text = O.type === 'text', corner = hx && hy;
  if (corner) {
    const k = text ? nw / O.w : Math.max(nw / O.w, nh / O.h);
    nw = O.w * k; nh = O.h * k;
    if (text) L.size = Math.max(8, O.size * k);
  }
  if (O.type === 'icon' && !corner) { /* proportions libres autorisées */ }
  const lo = (h, a, n, s) => (h === 1 ? a : h === -1 ? a - n : -s / 2);
  const x0 = lo(hx, ax, nw, O.w), y0 = lo(hy, ay, nh, O.h);
  L.w = nw;
  if (text) {
    E.layoutText(L);
    const cy = hy === -1 ? O.h / 2 - L.h / 2 : -O.h / 2 + L.h / 2;
    const c = E.fromLocal(O, { x: x0 + nw / 2, y: cy });
    L.x = c.x - L.w / 2; L.y = c.y - L.h / 2;
  } else {
    L.h = nh;
    const c = E.fromLocal(O, { x: x0 + nw / 2, y: y0 + nh / 2 });
    L.x = c.x - nw / 2; L.y = c.y - nh / 2;
  }
}

ov.addEventListener('pointermove', (e) => {
  const d = S.drag, pt = ptDoc(e);
  if (!d) {
    if (S.maskPaint) { S.hover = pt; invalidate(); }
    if (S.tool === 'select') {
      const L = layer(); let cur = 'default';
      if (L && !L.locked) { const h = hitHandle(L, pt); if (h) cur = h.kind === 'rotate' ? 'grab' : 'nwse-resize'; else if (E.hitTest(S.doc, pt)) cur = 'move'; } else if (E.hitTest(S.doc, pt)) cur = 'move';
      ov.style.cursor = cur;
    }
    return;
  }
  const L = layer();
  if (d.type === 'maskbrush') { maskStroke(d, pt); d.at = pt; }
  else if (d.type === 'grad') d.end = pt;
  else if (d.type === 'sel') { d.end = pt; if (S.selMode === 'lasso') d.pts.push(pt); }
  else if (d.type === 'move' && d.box) {
    const nx = d.box.x + pt.x - d.start.x, ny = d.box.y + pt.y - d.start.y;
    const s = e.altKey ? { x: nx, y: ny } : snapMove({ x: nx, y: ny, w: d.box.w, h: d.box.h, rot: 0 }, nx, ny);
    d.moved = d.moved || Math.hypot(pt.x - d.start.x, pt.y - d.start.y) > 4 / S.cs;
    for (const o of d.origs) { const T = byId(o.id); if (T) { T.x = o.x + (s.x - d.box.x); T.y = o.y + (s.y - d.box.y); } }
  } else if (d.type === 'resizeM') {
    const b = d.box, [hx, hy] = d.dir, ax = hx > 0 ? b.x : b.x + b.w, ay = hy > 0 ? b.y : b.y + b.h;
    const k = Math.max(0.05, Math.max((pt.x - ax) * hx / b.w, (pt.y - ay) * hy / b.h));
    for (const O of d.origs) {
      const T = byId(O.id); if (!T) continue;
      const cx = ax + (O.x + O.w / 2 - ax) * k, cy = ay + (O.y + O.h / 2 - ay) * k;
      T.w = O.w * k; T.h = O.h * k;
      if (O.type === 'text') { T.size = O.size * k; E.layoutText(T); }
      if (O.type === 'image') { T.ox = O.ox * k; T.oy = O.oy * k; T.radius = O.radius * k; }
      T.x = cx - T.w / 2; T.y = cy - T.h / 2;
    }
  } else if (d.type === 'band') {
    const s0 = d.start, r = { x: Math.min(s0.x, pt.x), y: Math.min(s0.y, pt.y), w: Math.abs(pt.x - s0.x), h: Math.abs(pt.y - s0.y) };
    d.box = r;
    const inside = S.doc.layers.filter((T) => { if (T.hidden || T.locked) return false; const bb = E.aabb(T); return bb.x1 >= r.x && bb.x0 <= r.x + r.w && bb.y1 >= r.y && bb.y0 <= r.y + r.h; }).map((T) => T.id);
    setSel(expandGroups([...d.base, ...inside]));
  } else if (d.type === 'resize') doResize(d, pt, e.shiftKey);
  else if (d.type === 'rotate' && L) {
    const c = E.center(d.orig);
    let a = Math.atan2(pt.y - c.y, pt.x - c.x) * 180 / Math.PI + 90;
    a = ((a + 540) % 360) - 180;
    const r = Math.round(a / 15) * 15;
    if (e.shiftKey || Math.abs(a - r) < 3.5) a = r;
    L.rot = Math.round(a * 10) / 10;
  } else if (d.type === 'pan' && L) {
    const a = E.toLocal(d.orig, d.start), b = E.toLocal(d.orig, pt);
    L.ox = d.orig.ox + (b.x - a.x); L.oy = d.orig.oy + (b.y - a.y);
  } else if (d.type === 'create') {
    const s = d.start;
    d.box = { x: Math.min(s.x, pt.x), y: Math.min(s.y, pt.y), w: Math.abs(pt.x - s.x), h: S.shapeKind === 'line' ? 0.01 : Math.abs(pt.y - s.y) };
  } else if (d.type === 'draw') {
    const last = d.pts[d.pts.length - 1];
    if (Math.hypot(pt.x - last.x, pt.y - last.y) > 2 / S.cs) d.pts.push(pt);
    drawStroke(d);
  }
  invalidate();
});

function drawStroke(d) {
  // aperçu du trait en cours sur le calque de superposition
  octx.setTransform(S.px, 0, 0, S.px, OVP * S.f, OVP * S.f);
  octx.strokeStyle = S.pencil.color; octx.lineWidth = S.pencil.width; octx.lineCap = 'round'; octx.lineJoin = 'round';
  octx.beginPath(); d.pts.forEach((p, i) => (i ? octx.lineTo(p.x, p.y) : octx.moveTo(p.x, p.y))); octx.stroke();
}

function endDrag() {
  const d = S.drag; S.drag = null; S.guides = [];
  if (!d) return;
  if (d.type === 'create' && S.tool === 'frame') {
    const b = d.box && (d.box.w > 12 || d.box.h > 12) ? d.box : { x: d.start.x - 200, y: d.start.y - 150, w: 400, h: 300 };
    const F = E.makeLayer('shape', { kind: 'rect', fill: '#ffffff', stroke: '#dde3dc', strokeW: 1, frame: true, x: b.x, y: b.y, w: b.w, h: b.h });
    const inside = S.doc.layers.filter((T) => { if (T.hidden || T.locked || T.parent) return false; const c = E.center(T); return c.x > b.x && c.x < b.x + b.w && c.y > b.y && c.y < b.y + b.h; });
    if (inside.length) { const at = Math.min(...inside.map((T) => S.doc.layers.indexOf(T))); inside.forEach((T) => { T.parent = F.id; }); S.doc.layers.splice(at, 0, F); }
    else S.doc.layers.push(F);
    setTool('select'); setSel([F.id]); commit(); renderPanel(); invalidate(); return;
  }
  if (d.type === 'create') {
    const k = S.shapeKind, b = d.box;
    let box = b && (b.w > 12 || b.h > 12) ? b : null;
    const base = { kind: k, fill: k === 'line' ? '' : '#087443', stroke: k === 'line' ? '#111827' : '', strokeW: k === 'line' ? 8 : 0 };
    let L;
    if (box) L = E.makeLayer('shape', { ...base, x: box.x, y: box.y, w: Math.max(box.w, 12), h: k === 'line' ? 12 : Math.max(box.h, 12) });
    else {
      const s = k === 'line' ? 400 : 320, p = d.start;
      L = E.makeLayer('shape', { ...base, x: p.x - s / 2, y: p.y - (k === 'line' ? 6 : s / 2), w: s, h: k === 'line' ? 12 : s });
    }
    setTool('select'); addLayer(L); return;
  }
  if (d.type === 'draw') {
    const pts = d.pts; if (pts.length < 1) return;
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y), pad = S.pencil.width / 2;
    const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad, w = Math.max(...xs) - Math.min(...xs) + pad * 2, h = Math.max(...ys) - Math.min(...ys) + pad * 2;
    const P = E.makeLayer('path', { x: x0, y: y0, w: Math.max(w, 1), h: Math.max(h, 1), ow: Math.max(w, 1), oh: Math.max(h, 1), pts: pts.map((p) => [p.x - x0, p.y - y0]), color: S.pencil.color, width: S.pencil.width });
    S.doc.layers.push(P); commit(); invalidate(); return;
  }
  if (d.type === 'maskbrush') { commit(); gcAssets(); invalidate(); return; }
  if (d.type === 'grad') { gradientDrag(d.start, d.end); gcAssets(); return; }
  if (d.type === 'sel') {
    const a = d.start, b = d.end, x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
    if (S.selMode === 'lasso') { if (d.pts.length > 2) combineSel(shapeSel((c) => { c.beginPath(); d.pts.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); c.closePath(); c.fill(); }), d.op); else if (S.selection && d.op === 'replace') clearSel(); }
    else if (w < 3 && h < 3) { if (d.op === 'replace') clearSel(); }
    else combineSel(shapeSel((c) => { if (S.selMode === 'ellipse') { c.beginPath(); c.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); c.fill(); } else c.fillRect(x, y, w, h); }), d.op);
    invalidate(); return;
  }
  if (d.type === 'band') { renderPanel(); invalidate(); return; }
  if (d.type === 'move' && d.moved) sels().forEach((T) => LY.reparent(S.doc, T));
  if (d.type === 'resize') { const T = layer(); if (T && T.frame && T.layout) T.layout.fit = 'fixed'; }
  if (d.type === 'move' || d.type === 'resize' || d.type === 'resizeM' || d.type === 'rotate' || d.type === 'pan') { commit(); renderPanel(); }
  invalidate();
}
ov.addEventListener('pointerup', endDrag);
ov.addEventListener('pointercancel', endDrag);

document.addEventListener('keydown', (e) => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (['input', 'textarea', 'select'].includes(tag) || document.querySelector('.ka-modal')) return;
  const mod = e.ctrlKey || e.metaKey, L = layer();
  if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
  if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); dupLayer(); return; }
  if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); setSel(S.doc.layers.filter((T) => !T.hidden && !T.locked).map((T) => T.id)); renderPanel(); invalidate(); return; }
  if (mod && e.key.toLowerCase() === 'g') { e.preventDefault(); groupSel(!e.shiftKey); return; }
  if (e.key === 'Escape') { if (S.selection) clearSel(); setSel([]); setTool('select'); return; }
  if (!S.ids.length) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); delLayer(); return; }
  const step = e.shiftKey ? 10 : 1, mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
  if (mv) { e.preventDefault(); wd(sels()).forEach((T) => { if (!T.locked) { T.x += mv[0]; T.y += mv[1]; } }); invalidate(); clearTimeout(S.nudge); S.nudge = setTimeout(commit, 400); }
});

// ---------- Barre du haut ----------
$('#b-undo').onclick = undo; $('#b-redo').onclick = redo;
$('#z-in').onclick = () => { S.zoom = Math.min(4, S.zoom * 1.25); fit(); };
$('#z-out').onclick = () => { S.zoom = Math.max(0.25, S.zoom / 1.25); fit(); };
$('#z-fit').onclick = () => { S.zoom = 1; fit(); stage.scrollTo(0, 0); };
$('#b-new').onclick = () => startModal();
$('#b-projects').onclick = () => projectsModal();
$('#b-export').onclick = () => exportModal();
$('#p-name').addEventListener('change', (e) => { S.name = e.target.value.trim() || 'Sans titre'; scheduleSave(true); });

// ---------- Fenêtres ----------
function modal(html, cls = '') {
  const m = document.createElement('div');
  m.className = 'ka-modal';
  m.innerHTML = `<div class="ka-modal-box st-modal-box ${cls}" role="dialog" aria-modal="true"><button class="ka-close" aria-label="Fermer">${icon('close')}</button>${html}</div>`;
  const close = () => m.remove();
  m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('.ka-close')) close(); });
  document.body.append(m);
  return { el: m, close };
}

function tplThumb(t) {
  const d = t.build(), c = document.createElement('canvas'), k = Math.min(150 / d.w, 170 / d.h);
  c.width = Math.round(d.w * k * 2); c.height = Math.round(d.h * k * 2); c.style.width = `${Math.round(d.w * k)}px`; c.style.height = `${Math.round(d.h * k)}px`;
  const paint = () => { const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); E.renderDoc(x, d, { px: k * 2, assets: {}, onAsset: paint }); };
  paint(); E.prepare(d, paint).then(paint);
  return c;
}

async function startModal() {
  const hasProjects = store.available() && (await store.listProjects().catch(() => [])).length > 0;
  const m = modal(`
    <h2>Que voulez-vous créer ?</h2>
    <p class="ka-small">Choisissez un modèle à personnaliser, ou ouvrez une photo pour la retoucher. Votre projet actuel reste enregistré dans Projets.</p>
    <div class="row" style="margin-top:.8rem"><button class="btn primary" id="sm-photo">${icon('image')}Retoucher une photo</button>${hasProjects ? `<button class="btn" id="sm-projects">${icon('folder')}Mes projets</button>` : ''}</div>
    <div class="tpl-cats" id="cats">${['Tous', ...CATEGORIES].map((c, i) => `<button class="${i ? '' : 'on'}" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    <div class="tpl-grid" id="tpls"></div>`);
  const grid = $('#tpls', m.el);
  const io = new IntersectionObserver((ents) => {
    for (const en of ents) if (en.isIntersecting) { const b = en.target; io.unobserve(b); b.prepend(tplThumb(b._t)); }
  }, { root: m.el.querySelector('.st-modal-box'), rootMargin: '200px' });
  const show = (cat) => {
    grid.innerHTML = '';
    const list = TEMPLATES.filter((t) => cat === 'Tous' || t.cat === cat);
    for (const t of list) {
      const b = document.createElement('button'); b.className = 'tpl'; b._t = t;
      b.insertAdjacentHTML('beforeend', `${esc(t.label)}<small>${t.w} × ${t.h}</small>`);
      b.onclick = () => { newProject(t.build(), t.label); m.close(); };
      grid.append(b); io.observe(b);
    }
    if (!list.length) grid.innerHTML = '<p class="st-empty">Aucun modèle dans cette catégorie.</p>';
  };
  show('Tous');
  $('#cats', m.el).addEventListener('click', (e) => {
    const c = e.target.closest('[data-c]'); if (!c) return;
    $('#cats', m.el).querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === c));
    show(c.dataset.c);
  });
  $('#sm-photo', m.el).onclick = () => { m.close(); newProject(E.newDoc(1080, 1080), 'Photo retouchée'); $('#f-image').click(); };
  const pj = $('#sm-projects', m.el); if (pj) pj.onclick = () => { m.close(); projectsModal(); };
}

function iconPicker() {
  const skip = new Set(['stop', 'close', 'check', 'chevronRight', 'chevronLeft', 'arrowUp', 'arrowDown', 'undo', 'redo', 'alignL', 'alignC', 'alignR', 'alignT', 'alignM', 'alignB', 'textL', 'textC', 'textR', 'front', 'back', 'cursor', 'grid', 'sliders', 'minus', 'plus', 'unlock', 'eyeOff', 'folder', 'copy', 'flip', 'crop', 'studio', 'type', 'square', 'circle', 'triangle', 'brush']);
  const names = ICON_NAMES.filter((n) => !skip.has(n));
  const m = modal(`<h2>Icônes</h2><p class="ka-small">Touchez une icône pour l’ajouter à la page. Vous pourrez changer sa couleur et sa taille.</p><div class="icon-grid">${names.map((n) => `<button data-n="${n}" aria-label="${n}">${icon(n)}</button>`).join('')}</div>`);
  m.el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-n]'); if (!b) return;
    const s = Math.round(S.doc.w / 5);
    addLayer(E.makeLayer('icon', { name: b.dataset.n, x: (S.doc.w - s) / 2, y: (S.doc.h - s) / 2, w: s, h: s, color: '#087443' }));
    setTool('select'); m.close();
  });
}

async function projectsModal() {
  let list = [];
  try { list = await store.listProjects(); } catch { /* indisponible */ }
  const m = modal(`<h2>Mes projets</h2><p class="ka-small">Enregistrés automatiquement sur cet appareil. Ils ne sont pas envoyés sur Internet.</p><div id="plist">${list.length ? '' : '<p class="st-empty" style="margin-top:1rem">Aucun projet pour le moment.</p>'}</div>`);
  const box = $('#plist', m.el);
  for (const p of list) {
    const r = document.createElement('div'); r.className = 'prj';
    r.innerHTML = `<img alt="" src="${p.thumb || ''}"><div><b>${esc(p.name)}</b><small>${new Date(p.updated).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}</small></div>
      <div class="row"><button class="btn sm primary" data-open>Ouvrir</button><button class="btn sm icon-only danger" data-del aria-label="Supprimer">${icon('trash')}</button></div>`;
    r.querySelector('[data-open]').onclick = async () => { m.close(); await openProject(p.id); };
    r.querySelector('[data-del]').onclick = async () => { await store.deleteProject(p.id); r.remove(); if (p.id === S.pid) S.pid = null; };
    box.append(r);
  }
}

// ---------- Projets : ouverture, création, sauvegarde ----------
function newProject(doc, name) {
  S.doc = doc; S.tpl = null; S.assets = {}; S.saved = new Set(); S.selection = null; setSel([]); S.pid = `p${Date.now().toString(36)}`; S.name = name || 'Sans titre';
  S.zoom = 1; S.crop = false; $('#p-name').value = S.name;
  fit(); resetHistory(); E.prepare(S.doc, invalidate).then(invalidate); setTool('select'); scheduleSave(true);
}

async function openProject(id) {
  const p = await store.loadProject(id); if (!p) return;
  S.assets = {}; S.saved = new Set();
  const ids = new Set(); p.doc.layers.forEach((L) => { if (L.src) ids.add(L.src); if (L.origSrc) ids.add(L.origSrc); if (L.mask) ids.add(L.mask); });
  for (const iid of ids) {
    const blob = await store.loadImage(id, iid); if (!blob) continue;
    const bmp = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; c.getContext('2d').drawImage(bmp, 0, 0);
    S.assets[iid] = { canvas: c, w: c.width, h: c.height, mime: blob.type || 'image/jpeg' }; S.saved.add(iid);
  }
  S.doc = p.doc; S.pid = id; S.name = p.name; S.tpl = p.template || null; setSel([]); S.zoom = 1; $('#p-name').value = S.name;
  fit(); resetHistory(); E.prepare(S.doc, invalidate).then(invalidate); setTool('select');
  try { localStorage.setItem('ka-studio-last', id); } catch { /* stockage indisponible */ }
}

let saveT = 0;
function scheduleSave(now = false) { clearTimeout(saveT); saveT = setTimeout(saveNow, now ? 100 : 1500); }
const toBlob = (c, mime, q) => new Promise((r) => c.toBlob(r, mime, q));
async function saveNow() {
  if (!store.available() || !S.pid) return;
  try {
    const blobs = {};
    for (const L of S.doc.layers) for (const iid of [L.src, L.origSrc, L.mask]) {
      if (iid && S.assets[iid] && !S.saved.has(iid)) { blobs[iid] = await toBlob(S.assets[iid].canvas, S.assets[iid].mime, 0.92); S.saved.add(iid); }
    }
    const k = 200 / Math.max(S.doc.w, S.doc.h), t = document.createElement('canvas'); t.width = Math.round(S.doc.w * k); t.height = Math.round(S.doc.h * k);
    E.renderDoc(t.getContext('2d'), S.doc, { px: k, assets: S.assets, onAsset: () => {} });
    await store.saveProject({ id: S.pid, name: S.name, updated: Date.now(), doc: JSON.parse(snap()), thumb: t.toDataURL('image/jpeg', 0.7), template: S.tpl || undefined }, blobs);
    localStorage.setItem('ka-studio-last', S.pid);
  } catch (e) { console.warn('Enregistrement impossible', e); }
}

// ---------- Export ----------
function exportModal() {
  const d = S.doc, transparent = !d.bg;
  const maxScale = Math.max(1, Math.min(3, Math.sqrt(16e6 / (d.w * d.h))));
  const m = modal(`
    <h2>Exporter</h2>
    <label>Format
      <select id="ex-fmt"><option value="png">PNG (netteté maximale${transparent ? ', fond transparent' : ''})</option><option value="jpg">JPG (fichier léger)</option><option value="pdf">PDF (impression)</option></select></label>
    <label>Qualité de l’image
      <select id="ex-scale"><option value="1">Normale, ${d.w} × ${d.h} px</option><option value="${Math.min(2, maxScale)}" selected>Haute, ${Math.round(d.w * Math.min(2, maxScale))} × ${Math.round(d.h * Math.min(2, maxScale))} px</option></select></label>
    <label id="ex-q-wrap" hidden>Compression JPG<input type="range" id="ex-q" min="60" max="100" value="92"></label>
    <label>Nom du fichier<input id="ex-name" value="${esc(S.name.replace(/[^\w\- ]+/g, '').trim() || 'visuel')}"></label>
    <div class="row" style="margin-top:.5rem"><button class="btn primary big" id="ex-go">${icon('download')}Télécharger</button><button class="btn big" id="ex-share" hidden>${icon('share')}Partager</button></div>
    <p class="ka-small" id="ex-msg" style="margin-top:.7rem"></p>`, 'narrow');
  const fmt = $('#ex-fmt', m.el);
  fmt.onchange = () => { $('#ex-q-wrap', m.el).hidden = fmt.value !== 'jpg'; };
  const run = async (share) => {
    const msg = $('#ex-msg', m.el), go = $('#ex-go', m.el);
    go.disabled = true; msg.textContent = 'Préparation...';
    try {
      if (!(await consumeUse(TOOL))) { go.disabled = false; msg.textContent = ''; return; }
      const f = fmt.value, scale = Number($('#ex-scale', m.el).value);
      await E.prepare(S.doc, invalidate);
      const c = document.createElement('canvas'); c.width = Math.round(d.w * scale); c.height = Math.round(d.h * scale);
      const cx = c.getContext('2d');
      if (f === 'jpg' || (f === 'pdf' && transparent)) { cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height); }
      E.renderDoc(cx, S.doc, { px: scale, assets: S.assets, onAsset: () => {}, transparent: false });
      let blob, ext = f;
      if (f === 'png') blob = await toBlob(c, 'image/png');
      else if (f === 'jpg') blob = await toBlob(c, 'image/jpeg', Number($('#ex-q', m.el).value) / 100);
      else {
        const { PDFDocument } = await import(PDFLIB_URL);
        const pdf = await PDFDocument.create(), jpg = await toBlob(c, 'image/jpeg', 0.95);
        const img = await pdf.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
        const k = 0.48, pg = pdf.addPage([d.w * k, d.h * k]); pg.drawImage(img, { x: 0, y: 0, width: d.w * k, height: d.h * k });
        blob = new Blob([await pdf.save()], { type: 'application/pdf' });
      }
      const name = `${$('#ex-name', m.el).value.trim() || 'visuel'}.${ext}`;
      if (share) { const file = new File([blob], name, { type: blob.type }); await shareFile(file, name); } else downloadBlob(blob, name);
      msg.textContent = `Fichier prêt : ${(blob.size / 1024 / 1024).toFixed(2)} Mo.`;
    } catch (e) { console.error(e); msg.textContent = 'L’export a échoué. Essayez avec la qualité normale.'; }
    go.disabled = false;
  };
  $('#ex-go', m.el).onclick = () => run(false);
  const sh = $('#ex-share', m.el);
  try { if (canShareFile(new File([''], 'a.png', { type: 'image/png' }))) { sh.hidden = false; sh.onclick = () => run(true); } } catch { /* partage indisponible */ }
}

// ---------- Démarrage ----------
(async function init() {
  fit(); resetHistory(); renderPanel();
  let last = null; try { last = localStorage.getItem('ka-studio-last'); } catch { /* ignoré */ }
  const asked = new URLSearchParams(location.search).get('open'); if (asked) last = asked;
  if (last && store.available()) {
    try { const p = await store.loadProject(last); if (p) { await openProject(last); return; } } catch { /* ignoré */ }
  }
  newProject(E.newDoc(1080, 1080), 'Sans titre');
  startModal();
})();
