import { mountHeader, consumeUse, toast, downloadBlob, esc, hydrateIcons } from '../shared/account.js';
import * as store from '../studio/store.js';
import * as E from '../studio/engine.js';
import { KINDS, today, derive, ADMIN_KINDS } from '../studio/docfields.js';
import { MODELS } from './models.js';
import { buildPages, renderPage, cardSheet } from './docgen.js';

const TOOL = 'documents';
const PDFLIB = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm';
mountHeader({ title: 'Documents', tool: TOOL });
const $ = (s) => document.querySelector(s);

const S = { kind: 'cv', model: null, values: {}, assets: {}, pages: [], cur: 0, canvases: [], mine: [], seq: 0 };
const defaults = (kind) => Object.fromEntries(KINDS[kind].fields.map(([k, , , d]) => [k, k === 'date' ? today() : d]));
const loadValues = (kind) => { try { const v = JSON.parse(localStorage.getItem(`ka-doc-${kind}`)); if (v) return { ...defaults(kind), ...v }; } catch { /* ignoré */ } return defaults(kind); };
const saveValues = () => { try { localStorage.setItem(`ka-doc-${S.kind}`, JSON.stringify(S.values)); } catch { /* ignoré */ } };

async function myModels(kind) {
  if (!store.available()) return [];
  try { return (await store.listProjects()).filter((p) => p.template && p.template.kind === kind); } catch { return []; }
}
async function loadUserDoc(p) {
  const rec = await store.loadProject(p.id), ids = new Set();
  rec.doc.layers.forEach((L) => { [L.src, L.origSrc, L.mask].forEach((i) => i && ids.add(i)); });
  for (const iid of ids) {
    if (S.assets[iid]) continue;
    const blob = await store.loadImage(p.id, iid); if (!blob) continue;
    const bmp = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; c.getContext('2d').drawImage(bmp, 0, 0);
    S.assets[iid] = { canvas: c, w: c.width, h: c.height, mime: blob.type || 'image/png' };
  }
  return rec.doc;
}
const templatesOf = async (m) => (m.user ? [await loadUserDoc(m.rec)] : m.build());

// ---------- Modèles ----------
async function drawModels() {
  const box = $('#models'); box.innerHTML = '';
  const list = [...MODELS[S.kind], ...S.mine.map((p) => ({ id: `u:${p.id}`, label: p.name, user: true, rec: p }))];
  if (!S.model || !list.some((m) => m.id === S.model.id)) S.model = list[0];
  for (const m of list) {
    const b = document.createElement('button'); b.type = 'button'; b.className = `${m.id === S.model.id ? 'on' : ''} ${m.user ? 'mine' : ''}`;
    b.innerHTML = `<span class="th"></span>${esc(m.label)}`;
    b.onclick = () => { S.model = m; drawModels(); refresh(); };
    box.append(b);
    const slot = b.querySelector('.th');
    if (m.user) { const im = new Image(); im.src = m.rec.thumb || ''; slot.replaceWith(im); }
    else thumb(m).then((c) => { if (c) slot.replaceWith(c); });
  }
  $('#mine-note').textContent = S.mine.length ? 'Les modèles en pointillés sont les vôtres, créés dans le Studio.' : 'Astuce : « Personnaliser dans le Studio » copie le modèle choisi, vous le modifiez, l’enregistrez comme modèle, et il apparaît ici.';
}
const thumbCache = {};
async function thumb(m) {
  const key = `${S.kind}:${m.id}`;
  if (!thumbCache[key]) {
    try {
      const pages = await buildPages(m.build(), derive(S.kind, defaults(S.kind)), S.assets);
      const full = renderPage(pages[0], S.assets, 0.2), c = document.createElement('canvas'); c.width = full.width; c.height = full.height; c.getContext('2d').drawImage(full, 0, 0);
      thumbCache[key] = c;
    } catch { return null; }
  }
  const c = document.createElement('canvas'), src = thumbCache[key]; c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); return c;
}

// ---------- Formulaire ----------
function drawFields() {
  $('#fields').innerHTML = `<h2>Vos informations</h2>${KINDS[S.kind].fields.map(([k, label, type]) => `<label>${esc(label)}${type === 'area'
    ? `<textarea data-k="${k}" class="${k === 'contenu' ? 'big' : ''}">${esc(S.values[k] || '')}</textarea>` : `<input type="text" data-k="${k}" value="${esc(S.values[k] || '')}">`}</label>`).join('')}`;
}
$('#fields').addEventListener('input', (e) => { const k = e.target.dataset.k; if (!k) return; S.values[k] = e.target.value; saveValues(); schedule(); });
$('#clear').onclick = () => { S.values = Object.fromEntries(KINDS[S.kind].fields.map(([k]) => [k, k === 'date' ? today() : ''])); saveValues(); drawFields(); refresh(); };

// ---------- Aperçu ----------
let timer = 0;
const schedule = () => { clearTimeout(timer); timer = setTimeout(refresh, 350); };
async function refresh() {
  const my = ++S.seq;
  try {
    const pages = await buildPages(await templatesOf(S.model), derive(S.kind, S.values), S.assets, () => {});
    if (my !== S.seq) return;
    S.pages = pages; S.canvases = pages.map((p) => renderPage(p, S.assets, S.kind === 'carte' ? 1 : 1));
    S.cur = Math.min(S.cur, pages.length - 1); show();
  } catch (e) { console.error(e); $('#msg').textContent = 'Impossible d’afficher cet aperçu.'; }
}
function show() {
  const src = S.canvases[S.cur], cv = $('#cv'), k = Math.min(1, 700 / src.width);
  cv.width = Math.round(src.width * k); cv.height = Math.round(src.height * k); cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height);
  const n = S.canvases.length, labels = S.kind === 'carte' ? ['Recto', 'Verso'] : null;
  $('#pgnav').innerHTML = n > 1 ? S.canvases.map((_, i) => `<button class="btn sm ${i === S.cur ? 'on' : ''}" data-i="${i}" type="button">${labels ? labels[i] || i + 1 : `Page ${i + 1}`}</button>`).join('') : '';
  $('#msg').textContent = n > 1 && !labels ? `${n} pages` : '';
}
$('#pgnav').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) { S.cur = Number(b.dataset.i); show(); } });

// ---------- Onglets ----------
async function setKind(kind) {
  S.kind = kind; S.values = loadValues(kind); S.cur = 0; S.model = null;
  const adm = ADMIN_KINDS.includes(kind);
  document.querySelectorAll('#kinds button').forEach((b) => b.classList.toggle('active', b.dataset.group === 'admin' ? adm : b.dataset.kind === kind));
  const sub = $('#admin-types'); sub.hidden = !adm;
  if (adm) sub.innerHTML = ADMIN_KINDS.map((k) => `<button type="button" data-kind="${k}" class="${k === kind ? 'active' : ''}">${KINDS[k].label}</button>`).join('');
  $('#sheet-opt').hidden = kind !== 'carte';
  S.mine = await myModels(kind); drawFields(); await drawModels(); refresh();
}
const pick = (e) => { const b = e.target.closest('[data-kind]'); if (b) setKind(b.dataset.kind === 'recu' && b.dataset.group === 'admin' && ADMIN_KINDS.includes(S.kind) ? S.kind : b.dataset.kind); };
$('#kinds').addEventListener('click', pick); $('#admin-types').addEventListener('click', pick);

// ---------- Export ----------
const pdfLib = () => import(PDFLIB);
const jpeg = (c, q = 0.92) => new Promise((r) => c.toBlob(r, 'image/jpeg', q));
async function buildPdf() {
  const { PDFDocument } = await pdfLib(), pdf = await PDFDocument.create();
  const isCard = S.kind === 'carte', sheet = isCard && $('#sheet').checked;
  let canvases, size;
  if (isCard) {
    const hi = S.pages.map((p) => renderPage(p, S.assets, 2));
    if (sheet) { canvases = hi.map((c) => cardSheet(c)); size = [595.28, 841.89]; } else { canvases = hi; size = [252, 144]; }
  } else { canvases = S.pages.map((p) => renderPage(p, S.assets, 1.5)); size = [595.28, 841.89]; }
  for (const c of canvases) {
    const img = await pdf.embedJpg(new Uint8Array(await (await jpeg(c)).arrayBuffer()));
    pdf.addPage(size).drawImage(img, { x: 0, y: 0, width: size[0], height: size[1] });
  }
  pdf.setTitle(S.values.nom || S.values.titre || KINDS[S.kind].label); pdf.setCreator('Kayan Aiki');
  return new Blob([await pdf.save()], { type: 'application/pdf' });
}
const fname = () => `${KINDS[S.kind].label}-${(S.values.nom || S.values.titre || 'document').replace(/[^\p{L}\p{N}-]+/gu, '-').toLowerCase()}`;
$('#dl-pdf').onclick = async () => {
  if (!(await consumeUse(TOOL))) return;
  const b = $('#dl-pdf'); b.disabled = true; $('#msg').textContent = 'Création du PDF…';
  try { downloadBlob(await buildPdf(), `${fname()}.pdf`); $('#msg').textContent = ''; } catch (e) { console.error(e); $('#msg').textContent = 'Le PDF n’a pas pu être créé (connexion ?).'; }
  b.disabled = false;
};
$('#dl-png').onclick = async () => {
  if (!(await consumeUse(TOOL))) return;
  const c = renderPage(S.pages[S.cur], S.assets, S.kind === 'carte' ? 2 : 1.5);
  downloadBlob(await new Promise((r) => c.toBlob(r, 'image/png')), `${fname()}${S.pages.length > 1 ? `-${S.cur + 1}` : ''}.png`);
};

// ---------- Personnaliser dans le Studio ----------
$('#custom').onclick = async () => {
  if (!store.available()) return toast('Le stockage du navigateur est indisponible.', true);
  const tpl = (await templatesOf(S.model))[0], id = `p${Date.now().toString(36)}`;
  const c = renderPage(JSON.parse(JSON.stringify(tpl)), S.assets, 0.16);
  const blobs = {};
  for (const L of tpl.layers) for (const i of [L.src, L.origSrc, L.mask]) if (i && S.assets[i] && !blobs[i]) blobs[i] = await new Promise((r) => S.assets[i].canvas.toBlob(r, 'image/png'));
  await store.saveProject({ id, name: `Mon modèle ${KINDS[S.kind].label.toLowerCase()}`, updated: Date.now(), doc: tpl, thumb: c.toDataURL('image/jpeg', 0.7), template: { kind: S.kind } }, blobs);
  location.href = `../studio/?open=${id}`;
};

(async function init() {
  const kind = new URLSearchParams(location.search).get('type');
  await setKind(KINDS[kind] ? kind : 'cv');
  hydrateIcons();
})();
