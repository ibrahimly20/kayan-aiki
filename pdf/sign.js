// Signer et remplir un PDF, et convertir un PDF en images.
import { consumeUse, toast, downloadBlob, formatBytes, icon, esc } from '../shared/account.js';
import { makeZip } from './pdf.js';

const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.min.mjs';
const PDFJS_WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.worker.min.mjs';
const PDFLIB = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm';
const TOOL = 'pdftools';
const $ = (s) => document.querySelector(s);
let jsP = null;
const pdfjs = () => (jsP ||= import(PDFJS).then((m) => { m.GlobalWorkerOptions.workerSrc = PDFJS_WORKER; return m; }));
const isPdf = (f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name);
const baseName = (f) => f.name.replace(/\.[^.]+$/, '');
const safe = (s, d) => (s || '').trim().replace(/[\\/:*?"<>|]+/g, '').slice(0, 80) || d;
const bind = (zone, fn) => {
  ['dragenter', 'dragover'].forEach((t) => zone.addEventListener(t, (e) => { e.preventDefault(); zone.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((t) => zone.addEventListener(t, (e) => { e.preventDefault(); zone.classList.remove('over'); }));
  zone.addEventListener('drop', (e) => e.dataTransfer.files[0] && fn(e.dataTransfer.files[0]));
};

// =====================================================================
// Signer et remplir
// =====================================================================
const G = { bytes: null, doc: null, sizes: [], cur: 0, items: [], tool: null, sel: null, disp: 1, id: 0, sig: null };
const today = () => new Date().toLocaleDateString('fr-FR');
try { G.sig = localStorage.getItem('ka-signature'); } catch { /* ignoré */ }

async function loadSign(f) {
  if (!f || !isPdf(f)) return toast('Choisissez un fichier PDF.', true);
  try {
    G.bytes = new Uint8Array(await f.arrayBuffer()); const js = await pdfjs();
    G.doc = await js.getDocument({ data: G.bytes.slice() }).promise;
    G.sizes = []; for (let i = 1; i <= G.doc.numPages; i++) { const v = (await G.doc.getPage(i)).getViewport({ scale: 1 }); G.sizes.push([v.width, v.height]); }
    G.items = []; G.cur = 0; G.sel = null; $('#sign-name').value = `${baseName(f)}-signe`;
    $('#sign-panel').hidden = false; $('#sign-result').hidden = true; await showPage();
  } catch (e) { console.error(e); toast('Ce PDF n’a pas pu être ouvert (protégé par mot de passe ?).', true); }
}
$('#sign-file').addEventListener('change', (e) => { loadSign(e.target.files[0]); e.target.value = ''; });
bind($('#sign-drop'), loadSign);

async function showPage() {
  const page = await G.doc.getPage(G.cur + 1), stage = $('#sg-stage');
  const w = Math.min(Math.max(stage.clientWidth - 24, 280), 820), vp1 = page.getViewport({ scale: 1 }), ratio = window.devicePixelRatio || 1;
  const vp = page.getViewport({ scale: (w / vp1.width) * ratio }), cv = $('#sg-cv');
  cv.width = Math.round(vp.width); cv.height = Math.round(vp.height); cv.style.width = `${w}px`; cv.style.height = `${(w / vp1.width) * vp1.height}px`;
  await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
  G.disp = w / vp1.width; $('#sg-pg').textContent = `Page ${G.cur + 1} / ${G.doc.numPages}`;
  $('#sg-prev').disabled = G.cur === 0; $('#sg-next').disabled = G.cur >= G.doc.numPages - 1; drawItems();
}
$('#sg-prev').onclick = () => { if (G.cur > 0) { G.cur--; G.sel = null; showPage(); } };
$('#sg-next').onclick = () => { if (G.cur < G.doc.numPages - 1) { G.cur++; G.sel = null; showPage(); } };

function drawItems() {
  const host = $('#sg-page'); host.querySelectorAll('.sg-item').forEach((n) => n.remove());
  const [pw, ph] = G.sizes[G.cur], W = pw * G.disp, H = ph * G.disp;
  for (const it of G.items.filter((i) => i.page === G.cur)) {
    const d = document.createElement('div'); d.className = `sg-item ${G.sel === it.id ? 'on' : ''}`; d.dataset.id = it.id;
    d.style.left = `${it.x * W}px`; d.style.top = `${it.y * H}px`;
    if (it.type === 'text' || it.type === 'date') d.innerHTML = `<input value="${esc(it.text)}" style="font-size:${it.size * G.disp}px" aria-label="Texte">`;
    else if (it.type === 'check') { d.style.width = `${it.w * W}px`; d.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5 5L20 6.5"/></svg>'; }
    else { d.style.width = `${it.w * W}px`; d.innerHTML = `<img src="${it.src}" alt="Signature">`; }
    d.insertAdjacentHTML('beforeend', `<button class="del" type="button" aria-label="Supprimer">${icon('close')}</button>${it.type === 'text' || it.type === 'date' ? '' : '<span class="rs"></span>'}`);
    host.append(d);
  }
}
$('#sg-tools').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tool]'); if (!b) return;
  const t = b.dataset.tool;
  if (t === 'sig' && !G.sig) { padModal((png) => { G.sig = png; try { localStorage.setItem('ka-signature', png); } catch { /* ignoré */ } setTool('sig'); }); return; }
  setTool(G.tool === t ? null : t);
});
function setTool(t) {
  G.tool = t; $('#sg-tools').querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
  $('#sg-hint').textContent = t ? 'Touchez la page à l’endroit voulu.' : 'Choisissez un outil, puis touchez la page pour le placer. Glissez pour déplacer.';
  if (t === 'sig' && G.sig) $('#sg-hint').innerHTML = 'Touchez la page pour placer votre signature. <a href="#" id="sg-newsig">La refaire</a>';
}
document.addEventListener('click', (e) => { if (e.target.id === 'sg-newsig') { e.preventDefault(); G.sig = null; padModal((png) => { G.sig = png; try { localStorage.setItem('ka-signature', png); } catch { /* ignoré */ } setTool('sig'); }); } });

$('#sg-page').addEventListener('pointerdown', (e) => {
  const host = $('#sg-page'), r = host.getBoundingClientRect(), [pw, ph] = G.sizes[G.cur], W = pw * G.disp, H = ph * G.disp;
  const itemEl = e.target.closest('.sg-item');
  if (itemEl) {
    const it = G.items.find((i) => i.id === Number(itemEl.dataset.id));
    if (e.target.closest('.del')) { G.items = G.items.filter((i) => i !== it); G.sel = null; drawItems(); return; }
    G.sel = it.id; host.querySelectorAll('.sg-item').forEach((n) => n.classList.toggle('on', n === itemEl));
    const resize = e.target.closest('.rs');
    if (!resize && e.target.tagName === 'INPUT') return; // édition du texte
    e.preventDefault(); host.setPointerCapture(e.pointerId);
    const sx = e.clientX, sy = e.clientY, ox = it.x, oy = it.y, ow = it.w;
    const mv = (ev) => {
      if (resize) { it.w = Math.min(0.9, Math.max(0.03, ow + (ev.clientX - sx) / W)); itemEl.style.width = `${it.w * W}px`; }
      else { it.x = Math.min(0.98, Math.max(0, ox + (ev.clientX - sx) / W)); it.y = Math.min(0.98, Math.max(0, oy + (ev.clientY - sy) / H)); itemEl.style.left = `${it.x * W}px`; itemEl.style.top = `${it.y * H}px`; }
    };
    const up = () => { host.removeEventListener('pointermove', mv); host.removeEventListener('pointerup', up); };
    host.addEventListener('pointermove', mv); host.addEventListener('pointerup', up); return;
  }
  if (!G.tool) { G.sel = null; drawItems(); return; }
  const x = (e.clientX - r.left) / W, y = (e.clientY - r.top) / H, id = ++G.id;
  const base = { id, page: G.cur, x: Math.max(0, x - 0.02), y: Math.max(0, y - 0.015) };
  if (G.tool === 'text') G.items.push({ ...base, type: 'text', text: 'Texte', size: 12 });
  else if (G.tool === 'date') G.items.push({ ...base, type: 'date', text: today(), size: 12 });
  else if (G.tool === 'check') G.items.push({ ...base, type: 'check', w: 0.03 });
  else if (G.tool === 'sig') G.items.push({ ...base, type: 'sig', src: G.sig, w: 0.25 });
  G.sel = id; setTool(null); drawItems();
  const inp = $('#sg-page .sg-item.on input'); if (inp) { inp.focus(); inp.select(); }
});
$('#sg-page').addEventListener('input', (e) => { const el = e.target.closest('.sg-item'); if (!el || e.target.tagName !== 'INPUT') return; const it = G.items.find((i) => i.id === Number(el.dataset.id)); if (it) it.text = e.target.value; });

function padModal(done) {
  const m = document.createElement('div'); m.className = 'ka-modal';
  m.innerHTML = `<div class="ka-modal-box" role="dialog" aria-modal="true"><button class="ka-close" aria-label="Fermer">${icon('close')}</button>
    <h2>Votre signature</h2><p class="ka-small">Dessinez-la avec le doigt ou la souris, ou importez une photo de votre signature sur papier blanc. Elle reste sur cet appareil.</p>
    <canvas class="sig-pad" id="sp" width="900" height="400"></canvas>
    <div class="row" style="margin-top:.8rem"><button class="btn" id="sp-clear" type="button">Effacer</button><label class="btn">Importer une image<input id="sp-file" type="file" accept="image/*" hidden></label><span style="flex:1"></span><button class="btn primary" id="sp-ok" type="button">Utiliser</button></div></div>`;
  document.body.append(m);
  const close = () => m.remove(); m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('.ka-close')) close(); });
  const cv = m.querySelector('#sp'), x = cv.getContext('2d'); let drawing = false, last = null, dirty = false;
  x.lineWidth = 7; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#0b2e5e';
  const pt = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; };
  cv.addEventListener('pointerdown', (e) => { drawing = true; last = pt(e); cv.setPointerCapture(e.pointerId); x.beginPath(); x.arc(last.x, last.y, 3.5, 0, 7); x.fillStyle = '#0b2e5e'; x.fill(); dirty = true; });
  cv.addEventListener('pointermove', (e) => { if (!drawing) return; const p = pt(e); x.beginPath(); x.moveTo(last.x, last.y); x.lineTo(p.x, p.y); x.stroke(); last = p; });
  ['pointerup', 'pointercancel'].forEach((t) => cv.addEventListener(t, () => { drawing = false; }));
  m.querySelector('#sp-clear').onclick = () => { x.clearRect(0, 0, cv.width, cv.height); dirty = false; };
  m.querySelector('#sp-file').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return; const bmp = await createImageBitmap(f), k = Math.min(cv.width / bmp.width, cv.height / bmp.height);
    x.clearRect(0, 0, cv.width, cv.height); const t = document.createElement('canvas'); t.width = bmp.width; t.height = bmp.height; const tx = t.getContext('2d'); tx.drawImage(bmp, 0, 0);
    const img = tx.getImageData(0, 0, t.width, t.height), d = img.data; // le blanc devient transparent
    for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; if (l > 200) d[i + 3] = 0; else if (l > 140) d[i + 3] = (200 - l) * 4; }
    tx.putImageData(img, 0, 0); x.drawImage(t, (cv.width - bmp.width * k) / 2, (cv.height - bmp.height * k) / 2, bmp.width * k, bmp.height * k); dirty = true;
  };
  m.querySelector('#sp-ok').onclick = () => {
    if (!dirty) return toast('Dessinez d’abord votre signature.', true);
    const d = x.getImageData(0, 0, cv.width, cv.height).data; let x0 = cv.width, y0 = cv.height, x1 = 0, y1 = 0;
    for (let y = 0; y < cv.height; y++) for (let k = 0; k < cv.width; k++) if (d[(y * cv.width + k) * 4 + 3] > 10) { if (k < x0) x0 = k; if (k > x1) x1 = k; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const pad = 8, c = document.createElement('canvas'); c.width = x1 - x0 + pad * 2; c.height = y1 - y0 + pad * 2; c.getContext('2d').drawImage(cv, -x0 + pad, -y0 + pad);
    close(); done(c.toDataURL('image/png'));
  };
}

$('#sign-go').addEventListener('click', async () => {
  if (!G.items.length) return toast('Ajoutez d’abord du texte, une date, une coche ou une signature.', true);
  if (!(await consumeUse(TOOL))) return;
  const btn = $('#sign-go'), st = $('#sign-status'); btn.disabled = true; st.textContent = 'Création du PDF…';
  try {
    const { PDFDocument, StandardFonts, rgb } = await import(PDFLIB), pdf = await PDFDocument.load(G.bytes, { ignoreEncryption: true }), font = await pdf.embedFont(StandardFonts.Helvetica);
    const cache = {};
    for (const it of G.items) {
      const page = pdf.getPage(it.page), { width, height } = page.getSize();
      if (it.type === 'text' || it.type === 'date') {
        const t = String(it.text).replace(/[^ -ÿ’€]/g, (c) => (c === '’' ? "'" : c === '€' ? 'EUR' : '?')).replace(/’/g, "'");
        page.drawText(t, { x: it.x * width, y: height - it.y * height - it.size * 0.95, size: it.size, font, color: rgb(0.07, 0.07, 0.07) });
      } else if (it.type === 'check') {
        const s = it.w * width, x0 = it.x * width, y0 = height - it.y * height - s;
        page.drawLine({ start: { x: x0 + s * 0.15, y: y0 + s * 0.5 }, end: { x: x0 + s * 0.4, y: y0 + s * 0.22 }, thickness: s * 0.13, color: rgb(0.07, 0.07, 0.07) });
        page.drawLine({ start: { x: x0 + s * 0.4, y: y0 + s * 0.22 }, end: { x: x0 + s * 0.88, y: y0 + s * 0.82 }, thickness: s * 0.13, color: rgb(0.07, 0.07, 0.07) });
      } else {
        const img = cache[it.src] ||= await pdf.embedPng(it.src), w = it.w * width, h = w * img.height / img.width;
        page.drawImage(img, { x: it.x * width, y: height - it.y * height - h, width: w, height: h });
      }
    }
    const blob = new Blob([await pdf.save()], { type: 'application/pdf' }), name = `${safe($('#sign-name').value, 'document-signe')}.pdf`;
    downloadBlob(blob, name); const box = $('#sign-result'); box.hidden = false; box.innerHTML = `${icon('checkCircle')}<div><b>${esc(name)}</b><br><span class="small">${formatBytes(blob.size)}</span></div>`; st.textContent = '';
  } catch (e) { console.error(e); st.textContent = 'Le PDF n’a pas pu être créé.'; }
  btn.disabled = false;
});

// =====================================================================
// PDF en images
// =====================================================================
let TI = null;
async function loadToImg(f) {
  if (!f || !isPdf(f)) return toast('Choisissez un fichier PDF.', true);
  try {
    const js = await pdfjs(); const doc = await js.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
    TI = { doc, name: baseName(f) }; $('#toimg-panel').hidden = false; $('#toimg-result').hidden = true;
    $('#toimg-info').innerHTML = `<b>${esc(f.name)}</b>, ${doc.numPages} page${doc.numPages > 1 ? 's' : ''}, ${formatBytes(f.size)}`; $('#toimg-status').textContent = '';
  } catch { toast('Ce PDF n’a pas pu être ouvert (protégé par mot de passe ?).', true); }
}
$('#toimg-file').addEventListener('change', (e) => { loadToImg(e.target.files[0]); e.target.value = ''; });
bind($('#toimg-drop'), loadToImg);
function pagesOf(txt, max) {
  if (!txt.trim()) return Array.from({ length: max }, (_, i) => i + 1);
  const out = [];
  for (const part of txt.split(/[;,]/).map((p) => p.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)\s*(?:-\s*(\d+))?$/); if (!m) return null; const a = Number(m[1]), b = Number(m[2] || m[1]);
    if (a < 1 || b < a || b > max) return null; for (let i = a; i <= b; i++) out.push(i);
  }
  return out.length ? out : null;
}
$('#toimg-go').addEventListener('click', async () => {
  const list = pagesOf($('#toimg-ranges').value, TI.doc.numPages);
  if (!list) return toast(`Pages invalides. Exemple : 1-3, 5 (le PDF a ${TI.doc.numPages} pages).`, true);
  if (!(await consumeUse(TOOL))) return;
  const btn = $('#toimg-go'), st = $('#toimg-status'), type = $('#toimg-fmt').value, dpi = Number($('#toimg-dpi').value), ext = type === 'image/png' ? 'png' : 'jpg';
  btn.disabled = true; const files = [];
  try {
    for (let i = 0; i < list.length; i++) {
      st.textContent = `Page ${list[i]} (${i + 1} sur ${list.length})…`;
      const page = await TI.doc.getPage(list[i]), vp0 = page.getViewport({ scale: 1 }), k = Math.min(dpi / 72, 4000 / Math.max(vp0.width, vp0.height)), vp = page.getViewport({ scale: k });
      const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); await page.render({ canvasContext: x, viewport: vp }).promise;
      const blob = await new Promise((r) => c.toBlob(r, type, 0.9));
      files.push({ name: `${TI.name}-page-${list[i]}.${ext}`, data: new Uint8Array(await blob.arrayBuffer()), blob });
    }
    const box = $('#toimg-result'); box.hidden = false;
    if (files.length <= 3) { files.forEach((f, i) => setTimeout(() => downloadBlob(f.blob, f.name), i * 350)); box.innerHTML = `${icon('checkCircle')}<div><b>${files.length} image${files.length > 1 ? 's' : ''}</b></div>`; }
    else { const z = makeZip(files.map((f) => ({ name: f.name, data: f.data }))); downloadBlob(z, `${TI.name}-images.zip`); box.innerHTML = `${icon('checkCircle')}<div><b>${TI.name}-images.zip</b><br><span class="small">${files.length} images, ${formatBytes(z.size)}</span></div>`; }
    st.textContent = '';
  } catch (e) { console.error(e); st.textContent = 'La conversion a échoué.'; }
  btn.disabled = false;
});
