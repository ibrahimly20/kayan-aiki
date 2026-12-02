import { mountHeader, consumeUse, toast, downloadBlob, canShareFile, shareFile, getAccount, requirePro } from '../shared/account.js';
import { PRESETS, mmToPx, sheetLayout, setJpegDpi, guideLines } from './photo-core.js';
import { refine, resizeBilinear, foregroundColors, compose, morph, feather, proParams } from './matte.js';

const TOOL = 'photo';
const MP_VERSION = '0.10.14';
const MP_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`;
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
const MAX_SRC = 1800;
const MASK_SIZE = 1000; // côté long du masque affiné (gratuit)
const MASK_SIZE_PRO = 1600; // mode haute précision (Pro)

mountHeader({ title: 'Photo d’identité', tool: TOOL });

const $ = (s) => document.querySelector(s);
const frame = $('#frame');
const fctx = frame.getContext('2d');

const st = {
  preset: PRESETS.passeport,
  src: null,      // canvas original
  adj: null,      // canvas avec luminosité
  mask: null,     // canvas alpha (personne)
  cut: null,      // canvas détouré (à la taille du masque)
  guide: null,    // {data,width,height} image source à la taille du masque
  fg: null,       // couleurs de bord corrigées
  undo: [],       // retouches du masque
  brush: { on: false, mode: 'erase', size: 28, x: -1, y: -1 },
  check: false,   // contrôle sur fond vif
  pro: false,     // abonné Pro : détourage détaillé et réglages
  prior: null,    // confiance du modèle à la taille du masque
  opts: { precise: false, detail: 50, shift: 0, soft: 0, spill: 100 },
  bg: 'original',
  zoom: 1, angle: 0, ox: 0, oy: 0, bright: 0,
  charged: false,
  lastFile: null,
};

// ---------- Formats ----------
const sel = $('#preset');
for (const [key, p] of Object.entries(PRESETS)) sel.add(new Option(p.label, key));
sel.addEventListener('change', () => { st.preset = PRESETS[sel.value]; updateNote(); layout(); });
function updateNote() {
  const p = st.preset;
  $('#preset-note').textContent = `${p.w} × ${p.h} mm. Hauteur de la tête, du menton au sommet du crâne : entre ${p.head[0]} et ${p.head[1]} mm. ${p.note || ''} Vérifiez toujours les exigences de l’administration concernée.`;
}
updateNote();

// ---------- Chargement ----------
async function loadFile(file) {
  if (!file) return;
  let source;
  try {
    source = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    source = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error('Photo illisible. Essayez une photo JPG ou PNG.'));
      im.src = URL.createObjectURL(file);
    }).catch((e) => { toast(e.message, true); return null; });
    if (!source) return;
  }
  const s = Math.min(1, MAX_SRC / Math.max(source.width, source.height));
  const c = document.createElement('canvas');
  c.width = Math.round(source.width * s);
  c.height = Math.round(source.height * s);
  c.getContext('2d').drawImage(source, 0, 0, c.width, c.height);
  source.close?.();
  Object.assign(st, { src: c, mask: null, cut: null, guide: null, fg: null, prior: null, undo: [], zoom: 1, angle: 0, ox: 0, oy: 0, bright: 0, charged: false, lastFile: null });
  $('#zoom').value = 1; $('#angle').value = 0; $('#bright').value = 0;
  $('#share').hidden = true;
  rebuildAdjusted();
  $('#studio').hidden = false;
  $('#drop').hidden = true;
  layout();
  if (st.bg !== 'original') ensureMask();
  $('#studio').scrollIntoView({ behavior: 'smooth' });
}
$('#cam').addEventListener('change', (e) => { loadFile(e.target.files[0]); e.target.value = ''; });
$('#file').addEventListener('change', (e) => { loadFile(e.target.files[0]); e.target.value = ''; });
const drop = $('#drop');
['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => loadFile(e.dataTransfer.files[0]));
$('#restart').addEventListener('click', () => { $('#studio').hidden = true; $('#drop').hidden = false; });

// ---------- Luminosité et détourage ----------
function rebuildAdjusted() {
  const { src } = st;
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(src, 0, 0);
  if (st.bright) {
    const img = ctx.getImageData(0, 0, c.width, c.height);
    const d = img.data, b = st.bright * 1.6;
    for (let i = 0; i < d.length; i += 4) { d[i] += b; d[i + 1] += b; d[i + 2] += b; }
    ctx.putImageData(img, 0, 0);
  }
  st.adj = c;
  rebuildCut();
}

function readAlpha() {
  const m = st.mask, d = m.getContext('2d').getImageData(0, 0, m.width, m.height).data, a = new Float32Array(m.width * m.height);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255;
  return a;
}
function rebuildCut(refit = false) {
  if (!st.mask || !st.guide) { st.cut = null; return; }
  const { width: w, height: h } = st.guide;
  const alpha = readAlpha();
  if (refit || !st.fg) st.fg = foregroundColors(st.guide, alpha);
  const c = st.cut && st.cut.width === w ? st.cut : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = c.getContext('2d'), img = ctx.createImageData(w, h);
  compose(st.guide, alpha, st.fg, img.data, st.bright * 1.6, st.opts.spill / 100);
  ctx.putImageData(img, 0, 0);
  st.cut = c;
}

let segmenterPromise = null;
function getSegmenter() {
  if (!segmenterPromise) {
    segmenterPromise = (async () => {
      const vision = await import(`${MP_BASE}/vision_bundle.mjs`);
      const fileset = await vision.FilesetResolver.forVisionTasks(`${MP_BASE}/wasm`);
      return vision.ImageSegmenter.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
        runningMode: 'IMAGE',
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      });
    })().catch((e) => { segmenterPromise = null; throw e; });
  }
  return segmenterPromise;
}

const canvasOf = (src, sx, sy, sw, sh, flip) => {
  const c = document.createElement('canvas'); c.width = Math.max(8, Math.round(sw)); c.height = Math.max(8, Math.round(sh));
  const x = c.getContext('2d'); if (flip) { x.translate(c.width, 0); x.scale(-1, 1); }
  x.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height); return c;
};
/** Segmente une image (et son miroir) et renvoie la moyenne des deux confiances. */
function segment(seg, img) {
  const run = (cv, flip) => {
    const res = seg.segment(cv), m = res.confidenceMasks[0], w = m.width, h = m.height, conf = m.getAsFloat32Array().slice();
    res.close?.();
    if (flip) for (let y = 0; y < h; y++) conf.subarray(y * w, (y + 1) * w).reverse();
    return { w, h, conf };
  };
  const a = run(canvasOf(img, 0, 0, img.width, img.height, false), false), b = run(canvasOf(img, 0, 0, img.width, img.height, true), true);
  for (let i = 0; i < a.conf.length; i++) a.conf[i] = (a.conf[i] + b.conf[i]) / 2;
  return a;
}

/** Calcule le masque à partir de la confiance du modèle et des réglages (Pro). */
function buildMask() {
  const { width: W, height: H } = st.guide, o = st.opts;
  let alpha = refine(st.guide, st.prior, { ...proParams(o), lo: 0.22 - o.shift * 0.01, hi: 0.72 - o.shift * 0.01 });
  alpha = feather(morph(alpha, W, H, Math.round(o.shift / 2)), W, H, o.soft);
  const mc = st.mask && st.mask.width === W ? st.mask : Object.assign(document.createElement('canvas'), { width: W, height: H });
  const mctx = mc.getContext('2d'), img = mctx.createImageData(W, H);
  for (let i = 0; i < alpha.length; i++) img.data[i * 4 + 3] = Math.round(alpha[i] * 255);
  mctx.putImageData(img, 0, 0);
  st.mask = mc;
}

let maskBusy = false;
async function ensureMask() {
  if (st.mask || maskBusy || !st.src) return;
  maskBusy = true;
  const status = $('#bg-status');
  status.textContent = 'Détourage en cours… (téléchargement de l’outil au premier usage)';
  try {
    const seg = await getSegmenter(), src = st.src;
    const k = Math.min(1, (st.opts.precise ? MASK_SIZE_PRO : MASK_SIZE) / Math.max(src.width, src.height)), W = Math.round(src.width * k), H = Math.round(src.height * k);
    // 1re passe : toute l'image
    const p1 = segment(seg, src);
    let prior = resizeBilinear(p1.conf, p1.w, p1.h, W, H);
    // 2e passe : on recadre sur la personne pour que le modèle voie plus de détails
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (prior[y * W + x] > 0.5) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 > x0 && y1 > y0 && (x1 - x0) * (y1 - y0) < 0.8 * W * H) {
      const mx = (x1 - x0) * 0.15, my = (y1 - y0) * 0.15;
      const cx0 = Math.max(0, Math.floor(x0 - mx)), cy0 = Math.max(0, Math.floor(y0 - my)), cx1 = Math.min(W, Math.ceil(x1 + mx)), cy1 = Math.min(H, Math.ceil(y1 + my));
      const crop = canvasOf(src, cx0 / k, cy0 / k, (cx1 - cx0) / k, (cy1 - cy0) / k, false), p2 = segment(seg, crop);
      const part = resizeBilinear(p2.conf, p2.w, p2.h, cx1 - cx0, cy1 - cy0);
      for (let y = cy0; y < cy1; y++) for (let x = cx0; x < cx1; x++) prior[y * W + x] = part[(y - cy0) * (cx1 - cx0) + (x - cx0)];
    }
    if (st.opts.precise && x1 > x0 && y1 > y0) {
      // Haute précision : 3e passe sur la tête seule, pour les cheveux et les oreilles
      const hx0 = Math.max(0, Math.floor(x0 - (x1 - x0) * 0.1)), hx1 = Math.min(W, Math.ceil(x1 + (x1 - x0) * 0.1)), hy0 = Math.max(0, Math.floor(y0 - (y1 - y0) * 0.08)), hy1 = Math.min(H, Math.ceil(y0 + (y1 - y0) * 0.5));
      if (hx1 - hx0 > 16 && hy1 - hy0 > 16) {
        const head = canvasOf(src, hx0 / k, hy0 / k, (hx1 - hx0) / k, (hy1 - hy0) / k, false), p3 = segment(seg, head), part = resizeBilinear(p3.conf, p3.w, p3.h, hx1 - hx0, hy1 - hy0);
        for (let y = hy0; y < hy1; y++) for (let x = hx0; x < hx1; x++) { const i = y * W + x, v = part[(y - hy0) * (hx1 - hx0) + (x - hx0)]; prior[i] = prior[i] * 0.35 + v * 0.65; }
      }
    }
    const gc = document.createElement('canvas');
    gc.width = W; gc.height = H; gc.getContext('2d').drawImage(src, 0, 0, W, H);
    st.guide = gc.getContext('2d').getImageData(0, 0, W, H);
    st.prior = prior;
    buildMask();
    st.fg = null; st.undo = [];
    rebuildCut(true);
    status.textContent = 'Fond remplacé. Vérifiez les contours, puis retouchez-les si besoin.';
    $('#touch').hidden = false;
    draw();
  } catch (e) {
    console.error(e);
    status.textContent = 'Le détourage n’a pas pu se charger (connexion ?). Le fond d’origine est conservé.';
    setBg('original');
  } finally {
    maskBusy = false;
  }
}

function setBg(bg) {
  st.bg = bg;
  document.querySelectorAll('#bg button').forEach((b) => b.classList.toggle('active', b.dataset.bg === bg));
  if (bg !== 'original') ensureMask();
  else { $('#bg-status').textContent = ''; setBrush(false); }
  $('#touch').hidden = bg === 'original' || !st.mask;
  draw();
}
$('#bg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setBg(b.dataset.bg); });

// ---------- Rendu ----------
function layout() {
  if (!st.src) return;
  const p = st.preset;
  const maxW = Math.min(360, frame.parentElement.parentElement.clientWidth - 40);
  const maxH = 460;
  const k = Math.min(maxW / p.w, maxH / p.h);
  frame.width = Math.round(p.w * k);
  frame.height = Math.round(p.h * k);
  draw();
}
window.addEventListener('resize', layout);

function baseScale(W, H) {
  return Math.max(W / st.src.width, H / st.src.height);
}

/** Dessine la photo dans un contexte de taille W×H. k = rapport taille sortie / taille affichée. */
function render(ctx, W, H, k, withGuides) {
  const showCut = st.bg !== 'original' && st.cut;
  ctx.save();
  ctx.fillStyle = showCut ? (st.check && withGuides ? '#ff2d95' : st.bg) : '#ffffff';
  ctx.fillRect(0, 0, W, H);
  ctx.translate(W / 2 + st.ox * k, H / 2 + st.oy * k);
  ctx.rotate((st.angle * Math.PI) / 180);
  const s = baseScale(W, H) * st.zoom;
  ctx.scale(s, s);
  ctx.imageSmoothingQuality = 'high';
  const img = showCut ? st.cut : st.adj;
  ctx.drawImage(img, -st.src.width / 2, -st.src.height / 2, st.src.width, st.src.height);
  ctx.restore();
  if (withGuides) drawGuides(ctx, W, H);
  if (withGuides && st.brush.on && st.brush.x >= 0) {
    ctx.save(); ctx.lineWidth = 1.5; ctx.strokeStyle = st.brush.mode === 'erase' ? '#ff2d95' : '#1d9b5c'; ctx.beginPath(); ctx.arc(st.brush.x, st.brush.y, st.brush.size / 2, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
}

function drawGuides(ctx, W, H) {
  const g = guideLines(st.preset, H);
  ctx.save();
  ctx.strokeStyle = 'rgba(29,59,139,.95)';
  ctx.fillStyle = 'rgba(29,59,139,.95)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 5]);
  for (const [y, label] of [[g.top, 'sommet du crâne'], [g.chin, 'menton']]) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(label, 6, y - 4);
  }
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(255,255,255,.85)';
  ctx.beginPath();
  ctx.ellipse(W / 2, (g.top + g.chin) / 2, ((g.chin - g.top) / 2) * 0.74, (g.chin - g.top) / 2, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.5)';
  ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke();
  ctx.restore();
}

function draw() {
  if (!st.src) return;
  render(fctx, frame.width, frame.height, 1, $('#guides').checked);
}
$('#guides').addEventListener('change', draw);
$('#zoom').addEventListener('input', (e) => { st.zoom = Number(e.target.value); draw(); });
$('#angle').addEventListener('input', (e) => { st.angle = Number(e.target.value); draw(); });
let brightTimer;
$('#bright').addEventListener('input', (e) => {
  st.bright = Number(e.target.value);
  clearTimeout(brightTimer);
  brightTimer = setTimeout(() => { rebuildAdjusted(); draw(); }, 60);
});

// ---------- Déplacement et zoom tactile ----------
const pointers = new Map();
let pinch = null;
frame.addEventListener('pointerdown', (e) => {
  frame.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (st.brush.on && pointers.size === 1) { beginStroke(e); return; }
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: st.zoom };
  }
});
frame.addEventListener('pointermove', (e) => {
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
  const cur = { x: e.clientX, y: e.clientY };
  pointers.set(e.pointerId, cur);
  if (st.brush.on) { const r0 = frame.getBoundingClientRect(), kk = frame.width / r0.width; st.brush.x = (e.clientX - r0.left) * kk; st.brush.y = (e.clientY - r0.top) * kk; if (stroke && pointers.size === 1) { continueStroke(); return; } if (!stroke && pointers.size === 1) { draw(); return; } }
  if (pointers.size === 2 && pinch) {
    const [a, b] = [...pointers.values()];
    st.zoom = Math.min(4, Math.max(0.5, (pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.d));
    $('#zoom').value = st.zoom;
  } else if (pointers.size === 1) {
    const r = frame.getBoundingClientRect();
    const k = frame.width / r.width;
    st.ox += (cur.x - prev.x) * k;
    st.oy += (cur.y - prev.y) * k;
  }
  draw();
});
const up = (e) => { pointers.delete(e.pointerId); if (pointers.size < 2) pinch = null; if (stroke) endStroke(); };
frame.addEventListener('pointerup', up);
frame.addEventListener('pointercancel', up);
frame.addEventListener('wheel', (e) => {
  e.preventDefault();
  st.zoom = Math.min(4, Math.max(0.5, st.zoom * (e.deltaY < 0 ? 1.05 : 0.95)));
  $('#zoom').value = st.zoom;
  draw();
}, { passive: false });


// ---------- Retouche du contour ----------
let stroke = null, strokeRaf = 0;
function frameToMask(fx, fy) {
  const W = frame.width, H = frame.height, s = baseScale(W, H) * st.zoom, th = (-st.angle * Math.PI) / 180;
  const dx = fx - W / 2 - st.ox, dy = fy - H / 2 - st.oy;
  const rx = dx * Math.cos(th) - dy * Math.sin(th), ry = dx * Math.sin(th) + dy * Math.cos(th), f = st.mask.width / st.src.width;
  return { x: (rx / s + st.src.width / 2) * f, y: (ry / s + st.src.height / 2) * f, r: (st.brush.size / 2 / s) * f };
}
function dab(p) {
  const ctx = st.mask.getContext('2d'), g = ctx.createRadialGradient(p.x, p.y, p.r * 0.55, p.x, p.y, p.r);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = st.brush.mode === 'erase' ? 'destination-out' : 'source-over';
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}
function beginStroke(e) {
  if (!st.mask) return;
  const r = frame.getBoundingClientRect(), k = frame.width / r.width;
  st.brush.x = (e.clientX - r.left) * k; st.brush.y = (e.clientY - r.top) * k;
  const m = st.mask; st.undo.push(m.getContext('2d').getImageData(0, 0, m.width, m.height)); if (st.undo.length > 8) st.undo.shift();
  $('#touch-undo').disabled = false;
  stroke = { last: frameToMask(st.brush.x, st.brush.y) }; dab(stroke.last); refreshCut();
}
function continueStroke() {
  const p = frameToMask(st.brush.x, st.brush.y), l = stroke.last, d = Math.hypot(p.x - l.x, p.y - l.y), n = Math.max(1, Math.ceil(d / (p.r * 0.35)));
  for (let i = 1; i <= n; i++) dab({ x: l.x + ((p.x - l.x) * i) / n, y: l.y + ((p.y - l.y) * i) / n, r: p.r });
  stroke.last = p; refreshCut();
}
function refreshCut() { if (strokeRaf) return; strokeRaf = requestAnimationFrame(() => { strokeRaf = 0; rebuildCut(); draw(); }); }
function endStroke() { stroke = null; cancelAnimationFrame(strokeRaf); strokeRaf = 0; rebuildCut(true); draw(); }
function setBrush(on) {
  st.brush.on = on && !!st.mask; st.brush.x = -1;
  $('#touch-panel').hidden = !st.brush.on; $('#touch-btn').classList.toggle('active', st.brush.on);
  frame.style.cursor = st.brush.on ? 'crosshair' : ''; frame.style.touchAction = 'none';
  draw();
}
$('#touch-btn').addEventListener('click', () => setBrush(!st.brush.on));
$('#touch-mode').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; st.brush.mode = b.dataset.mode; document.querySelectorAll('#touch-mode button').forEach((x) => x.classList.toggle('active', x === b)); });
$('#touch-size').addEventListener('input', (e) => { st.brush.size = Number(e.target.value); });
$('#touch-undo').addEventListener('click', () => { const u = st.undo.pop(); if (!u) return; st.mask.getContext('2d').putImageData(u, 0, 0); $('#touch-undo').disabled = !st.undo.length; rebuildCut(true); draw(); });
$('#touch-check').addEventListener('change', (e) => { st.check = e.target.checked; draw(); });

// ---------- Détourage détaillé (Pro) ----------
function setPro(p) { st.pro = p; $('#pm-locked').hidden = p; $('#pm-panel').hidden = !p; }
getAccount().then((a) => setPro(!!a.pro)).catch(() => {});
$('#pm-unlock').addEventListener('click', async () => { if (await requirePro('Le détourage détaillé (haute précision, réglage des cheveux et du contour, couleur de fond au choix) est réservé à l’abonnement Pro.')) setPro(true); });
let pmTimer;
function applyOpts(refit = true) {
  clearTimeout(pmTimer);
  pmTimer = setTimeout(() => {
    if (!st.mask || !st.prior) return;
    if (refit) { buildMask(); st.undo = []; $('#touch-undo').disabled = true; }
    rebuildCut(refit); draw();
  }, 120);
}
for (const [id, key, refit] of [['pm-detail', 'detail', true], ['pm-shift', 'shift', true], ['pm-soft', 'soft', true], ['pm-spill', 'spill', false]]) {
  $(`#${id}`).addEventListener('input', (e) => { if (!st.pro) return; st.opts[key] = Number(e.target.value); applyOpts(refit); });
}
$('#pm-precise').addEventListener('change', (e) => {
  if (!st.pro) return;
  st.opts.precise = e.target.checked; st.mask = null; st.prior = null; st.cut = null; st.fg = null; st.undo = [];
  ensureMask();
});
const PRESETS_MATTE = { net: { detail: 80, soft: 0, shift: 0, spill: 100 }, naturel: { detail: 50, soft: 0, shift: 0, spill: 100 }, doux: { detail: 35, soft: 2, shift: 0, spill: 100 } };
$('#pm-presets').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || !st.pro) return;
  Object.assign(st.opts, PRESETS_MATTE[b.dataset.p]);
  for (const [id, key] of [['pm-detail', 'detail'], ['pm-shift', 'shift'], ['pm-soft', 'soft'], ['pm-spill', 'spill']]) $(`#${id}`).value = st.opts[key];
  document.querySelectorAll('#pm-presets button').forEach((x) => x.classList.toggle('active', x === b));
  applyOpts(true);
});
$('#pm-color').addEventListener('input', (e) => { if (st.pro) setBg(e.target.value); });

// ---------- Export ----------
const toBlob = (c, q = 0.95) => new Promise((res) => c.toBlob(res, 'image/jpeg', q));

function renderPhoto() {
  const p = st.preset;
  const W = mmToPx(p.w), H = mmToPx(p.h);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  render(c.getContext('2d'), W, H, W / frame.width, false);
  return c;
}

async function charge() {
  if (st.charged) return true;
  if (!(await consumeUse(TOOL))) return false;
  st.charged = true;
  return true;
}

async function deliver(canvas, name) {
  const blob = await setJpegDpi(await toBlob(canvas), 300);
  const file = new File([blob], name, { type: 'image/jpeg' });
  downloadBlob(file, name);
  st.lastFile = file;
  $('#share').hidden = !canShareFile(file);
  toast('Image téléchargée (300 ppp).');
}

$('#dl-photo').addEventListener('click', async () => {
  if (!st.src || !(await charge())) return;
  const p = st.preset;
  await deliver(renderPhoto(), `photo-identite-${p.w}x${p.h}mm.jpg`);
});

$('#dl-sheet').addEventListener('click', async () => {
  if (!st.src || !(await charge())) return;
  const p = st.preset;
  const photo = renderPhoto();
  const L = sheetLayout(photo.width, photo.height);
  const c = document.createElement('canvas');
  c.width = L.width; c.height = L.height;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#c8c8c8';
  ctx.lineWidth = 1;
  for (const pos of L.positions) {
    ctx.drawImage(photo, pos.x, pos.y);
    ctx.strokeRect(pos.x - 0.5, pos.y - 0.5, photo.width + 1, photo.height + 1);
  }
  ctx.fillStyle = '#9aa5a0';
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillText(`${L.positions.length} photos ${p.w}×${p.h} mm — imprimer en 10×15 cm, sans marge ni ajustement`, 30, c.height - 14);
  await deliver(c, `planche-10x15-${p.w}x${p.h}mm.jpg`);
});

$('#share').addEventListener('click', () => st.lastFile && shareFile(st.lastFile, st.lastFile.name));
