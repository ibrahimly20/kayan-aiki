import { mountHeader, consumeUse, toast, downloadBlob, formatBytes, canShareFile, shareFile, icon, esc } from '../shared/account.js';

const TOOL = 'pdftools';
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.min.mjs';
const PDFJS_WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.worker.min.mjs';
const PDFLIB = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm';
const A4 = [595.28, 841.89];

mountHeader({ title: 'Outils PDF', tool: TOOL });
const $ = (s) => document.querySelector(s);

document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('active', x === b));
  document.querySelectorAll('main > section[id^="tab-"]').forEach((sec) => { sec.hidden = sec.id !== `tab-${b.dataset.tab}`; });
}));
function bindDrop(zone, onFiles) {
  ['dragenter', 'dragover'].forEach((t) => zone.addEventListener(t, (e) => { e.preventDefault(); zone.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((t) => zone.addEventListener(t, (e) => { e.preventDefault(); zone.classList.remove('over'); }));
  zone.addEventListener('drop', (e) => e.dataTransfer.files.length && onFiles([...e.dataTransfer.files]));
}
const isPdf = (f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name);
const isImg = (f) => f.type.startsWith('image/');
const baseName = (f) => f.name.replace(/\.[^.]+$/, '');
const safeName = (s, d) => (s || '').trim().replace(/[\\/:*?"<>|]+/g, '').slice(0, 80) || d;
let libP = null, jsP = null;
const pdfLib = () => (libP ||= import(PDFLIB));
async function pdfjs() {
  if (!jsP) jsP = import(PDFJS).then((m) => { m.GlobalWorkerOptions.workerSrc = PDFJS_WORKER; return m; });
  return jsP;
}
const toBytes = async (f) => new Uint8Array(await f.arrayBuffer());

function showResult(box, blob, name, share) {
  box.hidden = false;
  box.innerHTML = `${icon('checkCircle')}<div><b>${esc(name)}</b><br><span class="small">${formatBytes(blob.size)}</span></div>`;
  if (share) { share.hidden = !canShareFile(new File([blob], name, { type: blob.type })); share.onclick = () => shareFile(new File([blob], name, { type: blob.type }), name); }
}

// =====================================================================
// Fusionner
// =====================================================================
const merge = []; // { id, file, kind, pages }
let mergeId = 0;
async function addMerge(files) {
  for (const f of files) {
    if (!isPdf(f) && !isImg(f)) { toast(`${f.name} : format non pris en charge.`, true); continue; }
    const item = { id: ++mergeId, file: f, kind: isPdf(f) ? 'pdf' : 'img', pages: 1 };
    if (item.kind === 'pdf') {
      try { const { PDFDocument } = await pdfLib(); item.pages = (await PDFDocument.load(await toBytes(f), { ignoreEncryption: true })).getPageCount(); } catch { toast(`${f.name} n’a pas pu être lu.`, true); continue; }
    }
    merge.push(item);
  }
  renderMerge();
}
function renderMerge() {
  $('#merge-panel').hidden = !merge.length;
  $('#merge-count').textContent = merge.length;
  $('#merge-result').hidden = true;
  $('#merge-list').innerHTML = merge.map((m, i) => `
    <li data-id="${m.id}">
      <span class="ic-box">${icon(m.kind === 'pdf' ? 'file' : 'image')}</span>
      <span><span class="nm">${esc(m.file.name)}</span><small>${m.kind === 'pdf' ? `${m.pages} page${m.pages > 1 ? 's' : ''}` : 'Image'}, ${formatBytes(m.file.size)}</small></span>
      <span class="acts">
        <button class="btn sm icon-only" data-a="up" ${i === 0 ? 'disabled' : ''} aria-label="Monter">${icon('arrowUp')}</button>
        <button class="btn sm icon-only" data-a="down" ${i === merge.length - 1 ? 'disabled' : ''} aria-label="Descendre">${icon('arrowDown')}</button>
        <button class="btn sm icon-only danger" data-a="del" aria-label="Retirer">${icon('trash')}</button>
      </span>
    </li>`).join('');
}
$('#merge-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const id = Number(b.closest('li').dataset.id), i = merge.findIndex((m) => m.id === id);
  if (b.dataset.a === 'del') merge.splice(i, 1);
  else { const j = i + (b.dataset.a === 'up' ? -1 : 1); if (j >= 0 && j < merge.length) [merge[i], merge[j]] = [merge[j], merge[i]]; }
  renderMerge();
});
$('#merge-files').addEventListener('change', (e) => { addMerge([...e.target.files]); e.target.value = ''; });
bindDrop($('#merge-drop'), addMerge);

async function imageToJpeg(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0);
  return new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92))).arrayBuffer());
}

$('#merge-go').addEventListener('click', async () => {
  if (merge.length < 1) return;
  const go = $('#merge-go'), st = $('#merge-status');
  go.disabled = true; st.textContent = 'Fusion en cours...';
  try {
    if (!(await consumeUse(TOOL))) { go.disabled = false; st.textContent = ''; return; }
    const { PDFDocument } = await pdfLib(), out = await PDFDocument.create();
    for (const m of merge) {
      if (m.kind === 'pdf') {
        const src = await PDFDocument.load(await toBytes(m.file), { ignoreEncryption: true });
        (await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p));
      } else {
        const bytes = await toBytes(m.file);
        let img;
        try { img = /png$/i.test(m.file.type) ? await out.embedPng(bytes) : /jpe?g$/i.test(m.file.type) ? await out.embedJpg(bytes) : await out.embedJpg(await imageToJpeg(m.file)); } catch { img = await out.embedJpg(await imageToJpeg(m.file)); }
        const land = img.width > img.height, [pw, ph] = land ? [A4[1], A4[0]] : A4, k = Math.min((pw - 40) / img.width, (ph - 40) / img.height, 1);
        const page = out.addPage([pw, ph]), w = img.width * k, h = img.height * k;
        page.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
      }
    }
    const blob = new Blob([await out.save()], { type: 'application/pdf' }), name = `${safeName($('#merge-name').value, 'documents-fusionnes')}.pdf`;
    downloadBlob(blob, name); showResult($('#merge-result'), blob, name, $('#merge-share')); st.textContent = '';
  } catch (e) { console.error(e); st.textContent = 'La fusion a échoué. Vérifiez que les PDF ne sont pas protégés par un mot de passe.'; }
  go.disabled = false;
});

// =====================================================================
// Découper et réorganiser
// =====================================================================
let src = null, doc = null, order = []; // order : { n (1..N), on, rot }
async function pickPdf(files) {
  const f = files.find(isPdf); if (!f) return toast('Choisissez un fichier PDF.', true);
  $('#pages-info').textContent = 'Lecture du fichier...'; $('#pages-panel').hidden = false;
  try {
    const bytes = await toBytes(f), js = await pdfjs();
    doc = await js.getDocument({ data: bytes.slice() }).promise;
    src = { file: f, bytes };
    order = Array.from({ length: doc.numPages }, (_, i) => ({ n: i + 1, on: true, rot: 0 }));
    $('#pages-name').value = baseName(f); $('#pages-info').innerHTML = `<b>${esc(f.name)}</b>, ${doc.numPages} page${doc.numPages > 1 ? 's' : ''}, ${formatBytes(f.size)}`;
    $('#pages-result').hidden = true; renderPages();
  } catch (e) { console.error(e); $('#pages-panel').hidden = true; toast('Ce PDF n’a pas pu être ouvert (protégé par mot de passe ?).', true); }
}
$('#pages-file').addEventListener('change', (e) => { pickPdf([...e.target.files]); e.target.value = ''; });
bindDrop($('#pages-drop'), pickPdf);

const thumbs = new Map();
async function thumb(n, canvas) {
  if (!thumbs.has(n)) {
    const page = await doc.getPage(n), vp0 = page.getViewport({ scale: 1 }), s = 220 / Math.max(vp0.width, vp0.height), vp = page.getViewport({ scale: s });
    const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    thumbs.set(n, c);
  }
  const t = thumbs.get(n); canvas.width = t.width; canvas.height = t.height; canvas.getContext('2d').drawImage(t, 0, 0);
}
let io = null;
function renderPages() {
  thumbs.clear(); io && io.disconnect();
  const box = $('#pgs'); box.innerHTML = '';
  io = new IntersectionObserver((ents) => ents.forEach((en) => { if (en.isIntersecting) { io.unobserve(en.target); thumb(en.target._n, en.target.querySelector('canvas')).then(() => applyRot(en.target)); } }), { rootMargin: '300px' });
  order.forEach((o, idx) => {
    const d = document.createElement('div'); d.className = `pg ${o.on ? 'on' : ''}`; d._n = o.n; d._o = o;
    d.innerHTML = `<span class="tick">${icon('check')}</span><button class="rot" type="button" aria-label="Pivoter">${icon('rotateRight')}</button><canvas width="110" height="150"></canvas><small>Page ${o.n}</small>`;
    d.addEventListener('click', (e) => {
      if (e.target.closest('.rot')) { o.rot = (o.rot + 90) % 360; applyRot(d); return; }
      o.on = !o.on; d.classList.toggle('on', o.on); updateCount();
    });
    box.append(d); io.observe(d);
  });
  updateCount();
}
function applyRot(d) { d.querySelector('canvas').style.transform = `rotate(${d._o.rot}deg) ${d._o.rot % 180 ? 'scale(.72)' : ''}`; }
function updateCount() { const n = order.filter((o) => o.on).length; $('#pages-status').textContent = `${n} page${n > 1 ? 's' : ''} gardée${n > 1 ? 's' : ''} sur ${order.length}.`; $('#pages-go').disabled = !n; }
$('#sel-all').onclick = () => { order.forEach((o) => { o.on = true; }); renderPages(); };
$('#sel-none').onclick = () => { order.forEach((o) => { o.on = false; }); renderPages(); };
$('#sel-rev').onclick = () => { order.reverse(); renderPages(); };

async function buildPdf(list) {
  const { PDFDocument, degrees } = await pdfLib(), s = await PDFDocument.load(src.bytes, { ignoreEncryption: true }), out = await PDFDocument.create();
  const pages = await out.copyPages(s, list.map((o) => o.n - 1));
  pages.forEach((p, i) => { const r = (p.getRotation().angle + list[i].rot) % 360; if (list[i].rot) p.setRotation(degrees(r)); out.addPage(p); });
  return new Uint8Array(await out.save());
}

$('#pages-go').addEventListener('click', async () => {
  const go = $('#pages-go'), keep = order.filter((o) => o.on); if (!keep.length) return;
  go.disabled = true; $('#pages-status').textContent = 'Création du PDF...';
  try {
    if (!(await consumeUse(TOOL))) { go.disabled = false; updateCount(); return; }
    const blob = new Blob([await buildPdf(keep)], { type: 'application/pdf' }), name = `${safeName($('#pages-name').value, 'document')}-pages.pdf`;
    downloadBlob(blob, name); showResult($('#pages-result'), blob, name);
  } catch (e) { console.error(e); toast('La création du PDF a échoué.', true); }
  go.disabled = false; updateCount();
});

function parseRanges(text, max) {
  const out = [];
  for (const part of text.split(/[;,]/).map((p) => p.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)\s*(?:-\s*(\d+))?$/); if (!m) return null;
    const a = Number(m[1]), b = Number(m[2] || m[1]);
    if (a < 1 || b < a || b > max) return null;
    out.push([a, b]);
  }
  return out.length ? out : null;
}
$('#pages-split').addEventListener('click', async () => {
  const btn = $('#pages-split'), txt = $('#ranges').value.trim();
  let groups;
  if (txt) {
    const r = parseRanges(txt, doc.numPages);
    if (!r) return toast(`Plages invalides. Exemple : 1-3, 4-6, 7 (le PDF a ${doc.numPages} pages).`, true);
    groups = r.map(([a, b]) => ({ label: a === b ? `page-${a}` : `pages-${a}-${b}`, list: Array.from({ length: b - a + 1 }, (_, i) => ({ n: a + i, rot: (order.find((o) => o.n === a + i) || {}).rot || 0 })) }));
  } else groups = order.filter((o) => o.on).map((o) => ({ label: `page-${o.n}`, list: [o] }));
  if (!groups.length) return toast('Aucune page à séparer.', true);
  btn.disabled = true; $('#pages-status').textContent = 'Séparation en cours...';
  try {
    if (!(await consumeUse(TOOL))) { btn.disabled = false; updateCount(); return; }
    const base = safeName($('#pages-name').value, 'document'), files = [];
    for (const g of groups) files.push({ name: `${base}-${g.label}.pdf`, data: await buildPdf(g.list) });
    const blob = makeZip(files), name = `${base}-separe.zip`;
    downloadBlob(blob, name); showResult($('#pages-result'), blob, `${name} (${files.length} fichiers)`);
  } catch (e) { console.error(e); toast('La séparation a échoué.', true); }
  btn.disabled = false; updateCount();
});

// ---------- ZIP (sans compression) ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (d) => { let c = ~0; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
export function makeZip(files) {
  const enc = new TextEncoder(), parts = [], central = []; let offset = 0;
  const u16 = (v) => new Uint8Array([v & 255, (v >> 8) & 255]), u32 = (v) => new Uint8Array([v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255]);
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.data);
    const local = [u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(f.data.length), u32(f.data.length), u16(name.length), u16(0), name, f.data];
    const size = local.reduce((a, p) => a + p.length, 0); parts.push(...local);
    central.push([u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(f.data.length), u32(f.data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), name]);
    offset += size;
  }
  const cdSize = central.flat().reduce((a, p) => a + p.length, 0);
  const end = [u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(cdSize), u32(offset), u16(0)];
  return new Blob([...parts, ...central.flat(), ...end], { type: 'application/zip' });
}
