// Studio : éditeur de visuels et de photos (calques, texte, formes, filtres, modèles).
// Tout se passe sur l'appareil. Les fichiers ne sont jamais envoyés.
import { mountHeader, consumeUse, toast, downloadBlob, canShareFile, shareFile, esc } from '../shared/account.js';
import { icon, hydrateIcons, ICON_NAMES } from '../shared/icons.js';
import * as E from './engine.js';
import { TEMPLATES, CATEGORIES } from './templates.js';
import * as store from './store.js';

const TOOL = 'studio';
const PDFLIB_URL = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm';
const MP_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
const PALETTE = ['#111827', '#ffffff', '#1a56ff', '#06164d', '#ff8a1f', '#e11d48', '#16a34a', '#facc15', '#7c3aed', '#9ca3af'];
const MIN = 24;
const OVP = 44; // marge du calque de poignées autour de la page (px)

mountHeader({ title: 'Studio', tool: TOOL });
const fl = document.createElement('link'); fl.rel = 'stylesheet'; fl.href = E.FONTS_CSS; document.head.append(fl);

const $ = (s, r = document) => r.querySelector(s);
const stage = $('#stage'), paper = $('#paper'), cv = $('#cv'), ov = $('#ov'), panel = $('#panel'), hint = $('#hint');
const cctx = cv.getContext('2d'), octx = ov.getContext('2d');

// ---------- État ----------
const S = {
  doc: E.newDoc(1080, 1080), assets: {}, sel: null, ids: [], tool: 'select', zoom: 1, tab: 'props',
  hist: [], hi: -1, pid: null, name: 'Sans titre', crop: false, shapeKind: 'rect',
  pencil: { color: '#111827', width: 10 }, guides: [], cs: 1, drag: null, focusText: false, saved: new Set(),
};
const byId = (id) => S.doc.layers.find((l) => l.id === id) || null;
const layer = () => (S.ids.length === 1 ? byId(S.ids[0]) : null);
const sels = () => S.ids.map(byId).filter(Boolean);
function setSel(ids) { S.ids = [...new Set(ids)].filter((id) => byId(id)); S.sel = S.ids.length === 1 ? S.ids[0] : null; S.crop = false; }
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
    octx.lineWidth = 1.5 * u; octx.strokeStyle = '#1a56ff';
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
      octx.beginPath(); octx.arc(0, ry, 7 * u, 0, Math.PI * 2); octx.fillStyle = '#1a56ff'; octx.fill();
    }
    octx.restore();
  }
  const ml = sels();
  if (ml.length > 1) {
    octx.lineWidth = 1.2 * u; octx.strokeStyle = '#1a56ff';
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
  if (S.drag && S.drag.type === 'band' && S.drag.box) {
    const r = S.drag.box; octx.fillStyle = 'rgba(26,86,255,.12)'; octx.fillRect(r.x, r.y, r.w, r.h);
    octx.strokeStyle = '#1a56ff'; octx.lineWidth = 1 * u; octx.strokeRect(r.x, r.y, r.w, r.h);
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
    const b = S.drag.box; octx.strokeStyle = '#1a56ff'; octx.lineWidth = 1.5 * u; octx.strokeRect(b.x, b.y, b.w, b.h);
  }
}

// ---------- Historique ----------
function updateHistButtons() { $('#b-undo').disabled = S.hi <= 0; $('#b-redo').disabled = S.hi >= S.hist.length - 1; }
function resetHistory() { S.hist = [snap()]; S.hi = 0; updateHistButtons(); }
function commit() {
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
  S.doc.layers.push(L);
  if (selectIt) setSel([L.id]);
  E.prepare(S.doc, invalidate).then(invalidate);
  commit(); renderPanel(); invalidate();
}
function dupLayer() {
  const ls = sels(); if (!ls.length) return;
  const gmap = {}, ids = [];
  for (const L of S.doc.layers.filter((l) => S.ids.includes(l.id))) {
    const c = JSON.parse(JSON.stringify(L)); c.id = E.newId(); c.x += 30; c.y += 30;
    if (c.group) c.group = gmap[c.group] || (gmap[c.group] = E.newId());
    S.doc.layers.push(c); ids.push(c.id);
  }
  setSel(ids); commit(); renderPanel(); invalidate();
}
function delLayer() {
  if (!S.ids.length) return;
  S.doc.layers = S.doc.layers.filter((l) => !S.ids.includes(l.id)); setSel([]);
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
function alignLayer(how) {
  const ls = sels(); if (!ls.length) return;
  const b = unionBox(ls), cx = b.x + b.w / 2, cy = b.y + b.h / 2; let dx = 0, dy = 0;
  if (how === 'l') dx = -b.x;
  if (how === 'c') dx = S.doc.w / 2 - cx;
  if (how === 'r') dx = S.doc.w - (b.x + b.w);
  if (how === 't') dy = -b.y;
  if (how === 'm') dy = S.doc.h / 2 - cy;
  if (how === 'b') dy = S.doc.h - (b.y + b.h);
  ls.forEach((L) => { if (!L.locked) { L.x += dx; L.y += dy; } });
  commit(); invalidate();
}
function groupSel(on) {
  const ls = sels(); if (ls.length < (on ? 2 : 1)) return;
  const g = E.newId();
  ls.forEach((L) => { if (on) L.group = g; else delete L.group; });
  commit(); renderPanel(); invalidate();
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
  return `<label class="st-slider"><span>${label}</span><input type="range" data-${o.adj ? 'adj' : 'k'}="${key}" data-sc="${sc}" min="${min}" max="${max}" step="${step}" value="${shown}"><output>${shown}</output></label>`;
};
const btn = (act, label, ic, o = '') => `<button class="st-btn ${o}" data-act="${act}">${ic ? icon(ic) : ''}${label}</button>`;
const sectionTitle = (t) => `<h3>${t}</h3>`;

function commonBlock(L) {
  return `
    ${sectionTitle('Position')}
    <div class="st-grid c6">${['l|alignL', 'c|alignC', 'r|alignR', 't|alignT', 'm|alignM', 'b|alignB'].map((x) => { const [h, i] = x.split('|'); return `<button class="st-btn" data-act="align" data-v="${h}" aria-label="Aligner" title="Aligner sur la page">${icon(i)}</button>`; }).join('')}</div>
    ${sectionTitle('Aspect')}
    ${slider('Opacité', 'opacity', 0, 100, 1, L.opacity, { scale: 100 })}
    ${slider('Rotation', 'rot', -180, 180, 1, L.rot)}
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
    ${sectionTitle('Fond du texte')}${swatches('bg', L.bg, { none: true })}
    ${sectionTitle('Contour')}${swatches('stroke', L.stroke, { none: true })}
    ${L.stroke ? slider('Épaisseur', 'strokeW', 0, 30, 1, L.strokeW) : ''}
    <label class="inline" style="margin-top:.6rem"><input type="checkbox" data-k="shadow" data-t="bool" ${L.shadow ? 'checked' : ''}>Ombre portée</label>`;
}

function shapeBlock(L) {
  const line = L.kind === 'line';
  return `
    ${line ? '' : `${sectionTitle('Remplissage')}${swatches('fill', L.fill, { none: true })}
    <label class="inline"><input type="checkbox" data-act="grad" ${L.fill2 ? 'checked' : ''}>Dégradé</label>
    ${L.fill2 ? `${sectionTitle('Deuxième couleur')}${swatches('fill2', L.fill2)}` : ''}`}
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
    ${sectionTitle('Outils')}
    <div class="st-grid c2">
      <button class="st-btn" data-act="removebg">${icon('wand')}Supprimer le fond</button>
      ${L.origSrc ? btn('restorebg', 'Remettre le fond', 'rotateLeft') : ''}
      <button class="st-btn" data-act="replace">${icon('image')}Remplacer</button>
    </div>`;
}

function propsPanel() {
  if (S.tool === 'shape') return `${sectionTitle('Choisir une forme')}
    <div class="st-grid c3">${[['rect', 'square', 'Rectangle'], ['ellipse', 'circle', 'Ellipse'], ['triangle', 'triangle', 'Triangle'], ['star', 'star', 'Étoile'], ['line', 'minus', 'Ligne']].map(([k, i, t]) => `<button class="st-btn ${S.shapeKind === k ? 'on' : ''}" data-act="kind" data-v="${k}">${icon(i)}${t}</button>`).join('')}</div>
    <p class="st-empty" style="margin-top:1rem">Faites glisser sur la page pour dessiner, ou touchez pour une taille par défaut.</p>`;
  if (S.tool === 'pencil') return `${sectionTitle('Crayon')}${swatches('pc', S.pencil.color, { data: 'pc' })}
    <label class="st-slider" style="margin-top:.8rem"><span>Épaisseur</span><input type="range" data-pw min="2" max="60" step="1" value="${S.pencil.width}"><output>${S.pencil.width}</output></label>
    <p class="st-empty">Dessinez à main levée sur la page. Chaque trait devient un calque que vous pouvez déplacer.</p>`;
  if (S.tool === 'text') return `<div class="st-empty"><b>Ajouter du texte</b>Touchez la page à l’endroit où placer le texte.</div>`;
  if (S.ids.length > 1) return multiBlock();
  const L = layer();
  if (!L) return `<div class="st-empty"><b>Aucun élément sélectionné</b>Touchez un élément de la page pour le modifier, ou ajoutez-en un avec les outils à gauche.</div>`;
  const body = { text: textBlock, shape: shapeBlock, image: imageBlock, icon: iconBlock, path: pathBlock }[L.type](L);
  return `${body}${commonBlock(L)}`;
}
function multiBlock() {
  const ls = sels(), grouped = ls.every((l) => l.group && l.group === ls[0].group);
  return `<div class="st-empty" style="margin-bottom:1rem"><b>${ls.length} éléments sélectionnés</b>Faites-les glisser ensemble, ou regroupez-les pour qu'ils restent liés.</div>
    <div class="st-grid c2">
      ${grouped ? `<button class="st-btn on" data-act="ungroup">${icon('layers')}Dissocier</button>` : `<button class="st-btn" data-act="group">${icon('layers')}Grouper</button>`}
      <button class="st-btn" data-act="dup">${icon('copy')}Dupliquer</button>
    </div>
    ${sectionTitle('Position sur la page')}
    <div class="st-grid c6">${['l|alignL', 'c|alignC', 'r|alignR', 't|alignT', 'm|alignM', 'b|alignB'].map((x) => { const [h, i] = x.split('|'); return `<button class="st-btn" data-act="align" data-v="${h}" aria-label="Aligner">${icon(i)}</button>`; }).join('')}</div>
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
    return `<div class="st-layer ${S.ids.includes(L.id) ? 'on' : ''} ${L.hidden ? 'off' : ''}" data-id="${L.id}" draggable="true" ${L.group ? `style="border-left:5px solid ${groupColor(L.group)}"` : ''}>
      ${icon(ic)}<span class="nm">${esc(E.layerName(L))}${L.group ? ' <small class="muted">(groupe)</small>' : ''}</span>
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
  const d = S.doc;
  return `${sectionTitle('Fond de la page')}${swatches('bg', d.bg, { none: true, data: 'doc' })}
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
  panel.innerHTML = S.tab === 'layers' ? layersPanel() : S.tab === 'page' ? pagePanel() : propsPanel();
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

// ---------- Réglages : événements ----------
const setProp = (L, k, v) => { L[k] = v; };
panel.addEventListener('input', (e) => {
  const el = e.target, L = layer();
  if (el.dataset.pw !== undefined) { S.pencil.width = Number(el.value); el.nextElementSibling.textContent = el.value; return; }
  if (el.dataset.pc !== undefined) { S.pencil.color = el.value; return; }
  if (el.dataset.doc !== undefined) { S.doc.bg = el.value; invalidate(); return; }
  if (!L) return;
  if (el.dataset.k) {
    const sc = Number(el.dataset.sc || 1), k = el.dataset.k;
    let v = el.type === 'checkbox' ? el.checked : el.dataset.t === 'str' ? el.value : Number(el.value) / sc;
    setProp(L, k, v);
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
  if (el.dataset.k === 'shadow' || el.dataset.k === 'font') { commit(); renderPanel(); return; }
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
    if (act === 'setc') {
      if (a.dataset.k === 'pc') { S.pencil.color = v; renderPanel(); return; }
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
    if (!L) return;
    if (act === 'align') alignLayer(v);
    else if (act === 'order') moveOrder(v);
    else if (act === 'dup') dupLayer();
    else if (act === 'del') delLayer();
    else if (act === 'bold') { L.weight = L.weight >= 700 ? 400 : 700; E.prepare(S.doc, invalidate).then(invalidate); commit(); renderPanel(); invalidate(); }
    else if (act === 'italic') { L.italic = !L.italic; E.prepare(S.doc, invalidate).then(invalidate); commit(); renderPanel(); invalidate(); }
    else if (act === 'align-t') { L.align = v; commit(); renderPanel(); invalidate(); }
    else if (act === 'grad') { L.fill2 = a.checked ? shade(L.fill || '#1a56ff') : ''; commit(); renderPanel(); invalidate(); }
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
  if (t !== 'select') setSel([]);
  document.querySelectorAll('.st-rail button').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
  ov.style.cursor = t === 'select' ? 'default' : 'crosshair';
  hint.hidden = true;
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
  if (S.tool === 'shape') { S.drag = { type: 'create', start: pt, box: null }; return; }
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
    else { const ls = sels().filter((T) => !T.locked); S.drag = { type: 'move', origs: snapshotOf(ls), start: pt, box: ls.length ? unionBox(ls) : null }; }
  } else if (S.tool === 'select') {
    if (!multi) { setSel([]); renderPanel(); }
    S.drag = { type: 'band', start: pt, box: null, base: multi ? [...S.ids] : [] };
  }
  invalidate();
});

function snapMove(L, nx, ny) {
  const thr = 7 / S.cs, o = JSON.parse(JSON.stringify(L)); o.x = nx; o.y = ny;
  const b = E.aabb(o), xs = [0, S.doc.w / 2, S.doc.w], ys = [0, S.doc.h / 2, S.doc.h];
  for (const T of S.doc.layers) { if (T === L || S.ids.includes(T.id) || T.hidden) continue; const t = E.aabb(T); xs.push(t.x0, t.cx, t.x1); ys.push(t.y0, t.cy, t.y1); }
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
    if (S.tool === 'select') {
      const L = layer(); let cur = 'default';
      if (L && !L.locked) { const h = hitHandle(L, pt); if (h) cur = h.kind === 'rotate' ? 'grab' : 'nwse-resize'; else if (E.hitTest(S.doc, pt)) cur = 'move'; } else if (E.hitTest(S.doc, pt)) cur = 'move';
      ov.style.cursor = cur;
    }
    return;
  }
  const L = layer();
  if (d.type === 'move' && d.box) {
    const nx = d.box.x + pt.x - d.start.x, ny = d.box.y + pt.y - d.start.y;
    const s = e.altKey ? { x: nx, y: ny } : snapMove({ x: nx, y: ny, w: d.box.w, h: d.box.h, rot: 0 }, nx, ny);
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
  if (d.type === 'create') {
    const k = S.shapeKind, b = d.box;
    let box = b && (b.w > 12 || b.h > 12) ? b : null;
    const base = { kind: k, fill: k === 'line' ? '' : '#1a56ff', stroke: k === 'line' ? '#111827' : '', strokeW: k === 'line' ? 8 : 0 };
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
  if (d.type === 'band') { renderPanel(); invalidate(); return; }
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
  if (e.key === 'Escape') { setSel([]); setTool('select'); return; }
  if (!S.ids.length) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); delLayer(); return; }
  const step = e.shiftKey ? 10 : 1, mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
  if (mv) { e.preventDefault(); sels().forEach((T) => { if (!T.locked) { T.x += mv[0]; T.y += mv[1]; } }); invalidate(); clearTimeout(S.nudge); S.nudge = setTimeout(commit, 400); }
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
    addLayer(E.makeLayer('icon', { name: b.dataset.n, x: (S.doc.w - s) / 2, y: (S.doc.h - s) / 2, w: s, h: s, color: '#1a56ff' }));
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
  S.doc = doc; S.assets = {}; S.saved = new Set(); setSel([]); S.pid = `p${Date.now().toString(36)}`; S.name = name || 'Sans titre';
  S.zoom = 1; S.crop = false; $('#p-name').value = S.name;
  fit(); resetHistory(); E.prepare(S.doc, invalidate).then(invalidate); setTool('select'); scheduleSave(true);
}

async function openProject(id) {
  const p = await store.loadProject(id); if (!p) return;
  S.assets = {}; S.saved = new Set();
  const ids = new Set(); p.doc.layers.forEach((L) => { if (L.src) ids.add(L.src); if (L.origSrc) ids.add(L.origSrc); });
  for (const iid of ids) {
    const blob = await store.loadImage(id, iid); if (!blob) continue;
    const bmp = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; c.getContext('2d').drawImage(bmp, 0, 0);
    S.assets[iid] = { canvas: c, w: c.width, h: c.height, mime: blob.type || 'image/jpeg' }; S.saved.add(iid);
  }
  S.doc = p.doc; S.pid = id; S.name = p.name; setSel([]); S.zoom = 1; $('#p-name').value = S.name;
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
    for (const L of S.doc.layers) for (const iid of [L.src, L.origSrc]) {
      if (iid && S.assets[iid] && !S.saved.has(iid)) { blobs[iid] = await toBlob(S.assets[iid].canvas, S.assets[iid].mime, 0.92); S.saved.add(iid); }
    }
    const k = 200 / Math.max(S.doc.w, S.doc.h), t = document.createElement('canvas'); t.width = Math.round(S.doc.w * k); t.height = Math.round(S.doc.h * k);
    E.renderDoc(t.getContext('2d'), S.doc, { px: k, assets: S.assets, onAsset: () => {} });
    await store.saveProject({ id: S.pid, name: S.name, updated: Date.now(), doc: JSON.parse(snap()), thumb: t.toDataURL('image/jpeg', 0.7) }, blobs);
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
  if (last && store.available()) {
    try { const p = await store.loadProject(last); if (p) { await openProject(last); return; } } catch { /* ignoré */ }
  }
  newProject(E.newDoc(1080, 1080), 'Sans titre');
  startModal();
})();
