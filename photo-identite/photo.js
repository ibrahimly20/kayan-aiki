import { mountHeader, checkQuota, recordUse, toast, downloadBlob, canShareFile, shareFile } from '../shared/account.js';
import { PRESETS, mmToPx, sheetLayout, setJpegDpi, guideLines } from './photo-core.js';

const TOOL = 'photo';
const MP_VERSION = '0.10.14';
const MP_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`;
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
const MAX_SRC = 1800;

mountHeader({ title: 'Photo d’identité', tool: TOOL });

const $ = (s) => document.querySelector(s);
const frame = $('#frame');
const fctx = frame.getContext('2d');

const st = {
  preset: PRESETS.passeport,
  src: null,      // canvas original
  adj: null,      // canvas avec luminosité
  mask: null,     // canvas alpha (personne)
  cut: null,      // canvas détouré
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
  $('#preset-note').textContent = `${p.w} × ${p.h} mm · tête (menton → sommet du crâne) entre ${p.head[0]} et ${p.head[1]} mm. ${p.note || ''} Vérifiez toujours les exigences de l’administration concernée.`;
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
  Object.assign(st, { src: c, mask: null, cut: null, zoom: 1, angle: 0, ox: 0, oy: 0, bright: 0, charged: false, lastFile: null });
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

function rebuildCut() {
  if (!st.mask) { st.cut = null; return; }
  const c = document.createElement('canvas');
  c.width = st.adj.width; c.height = st.adj.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(st.adj, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(st.mask, 0, 0, c.width, c.height);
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

let maskBusy = false;
async function ensureMask() {
  if (st.mask || maskBusy || !st.src) return;
  maskBusy = true;
  const status = $('#bg-status');
  status.textContent = 'Détourage en cours… (téléchargement de l’outil au premier usage)';
  try {
    const seg = await getSegmenter();
    const res = seg.segment(st.src);
    const m = res.confidenceMasks[0];
    const w = m.width, h = m.height, conf = m.getAsFloat32Array();
    const mc = document.createElement('canvas');
    mc.width = w; mc.height = h;
    const mctx = mc.getContext('2d');
    const img = mctx.createImageData(w, h);
    for (let i = 0; i < conf.length; i++) {
      const a = Math.min(1, Math.max(0, (conf[i] - 0.3) / 0.4));
      img.data[i * 4 + 3] = a * 255;
    }
    mctx.putImageData(img, 0, 0);
    res.close?.();
    st.mask = mc;
    rebuildCut();
    status.textContent = 'Fond remplacé. Vérifiez les contours (cheveux, épaules).';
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
  else $('#bg-status').textContent = '';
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
  ctx.fillStyle = showCut ? st.bg : '#ffffff';
  ctx.fillRect(0, 0, W, H);
  ctx.translate(W / 2 + st.ox * k, H / 2 + st.oy * k);
  ctx.rotate((st.angle * Math.PI) / 180);
  const s = baseScale(W, H) * st.zoom;
  ctx.scale(s, s);
  ctx.imageSmoothingQuality = 'high';
  const img = showCut ? st.cut : st.adj;
  ctx.drawImage(img, -img.width / 2, -img.height / 2);
  ctx.restore();
  if (withGuides) drawGuides(ctx, W, H);
}

function drawGuides(ctx, W, H) {
  const g = guideLines(st.preset, H);
  ctx.save();
  ctx.strokeStyle = 'rgba(224,120,42,.95)';
  ctx.fillStyle = 'rgba(224,120,42,.95)';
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
const up = (e) => { pointers.delete(e.pointerId); if (pointers.size < 2) pinch = null; };
frame.addEventListener('pointerup', up);
frame.addEventListener('pointercancel', up);
frame.addEventListener('wheel', (e) => {
  e.preventDefault();
  st.zoom = Math.min(4, Math.max(0.5, st.zoom * (e.deltaY < 0 ? 1.05 : 0.95)));
  $('#zoom').value = st.zoom;
  draw();
}, { passive: false });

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
  if (!(await checkQuota(TOOL))) return false;
  recordUse(TOOL);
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
