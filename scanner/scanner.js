import {
  mountHeader, getAccount, consumeUse, proModal, toast, downloadBlob, formatBytes, canShareFile, shareFile, icon,
} from '../shared/account.js';
import { BRAND } from '../shared/config.js';
import { defaultCorners, fullCorners, detectDocument, warpPerspective, applyFilter, rotate90 } from './imaging.js';

const PDFLIB_URL = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm';
const MAX_SRC = 2400;      // côté max de la photo conservée
const FREE_PAGES = 5;      // pages par PDF en version gratuite
const TOOL = 'scanner';

mountHeader({ title: 'Scanner PDF', tool: TOOL });

const $ = (s) => document.querySelector(s);
export const pages = []; // { src: ImageData-like, corners, filter, out: canvas }
let lastFile = null;

// ---------- Chargement des images ----------
async function fileToImage(file) {
  let source;
  try {
    source = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    source = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error(`« ${file.name} » ne peut pas être lu. Format HEIC ? Essayez une photo JPG ou PNG.`));
      im.src = URL.createObjectURL(file);
    });
  }
  const w0 = source.width, h0 = source.height;
  const s = Math.min(1, MAX_SRC / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.round(w0 * s);
  c.height = Math.round(h0 * s);
  c.getContext('2d').drawImage(source, 0, 0, c.width, c.height);
  source.close?.();
  const id = c.getContext('2d').getImageData(0, 0, c.width, c.height);
  return { data: id.data, width: id.width, height: id.height };
}

function toCanvas(img) {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  c.getContext('2d').putImageData(new ImageData(img.data, img.width, img.height), 0, 0);
  return c;
}

function processPage(p) {
  const warped = warpPerspective(p.src, p.corners);
  applyFilter(warped, p.filter);
  p.out = toCanvas(warped);
}

async function addFiles(files, openEditorForSingle) {
  const list = [...files].filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic)$/i.test(f.name));
  if (!list.length) return;
  toast(list.length > 1 ? `Traitement de ${list.length} images…` : 'Traitement de l’image…');
  for (const f of list) {
    try {
      const src = await fileToImage(f);
      const page = { src, corners: detectDocument(src) || defaultCorners(src.width, src.height), filter: 'document' };
      await new Promise((r) => setTimeout(r)); // laisse respirer l'interface
      processPage(page);
      pages.push(page);
    } catch (e) {
      toast(e.message, true);
    }
  }
  renderPages();
  if (openEditorForSingle && list.length === 1 && pages.length) openEditor(pages.length - 1);
}

// ---------- Liste des pages ----------
function renderPages() {
  $('#pages-sec').hidden = !pages.length;
  $('#count').textContent = pages.length;
  const box = $('#pages');
  box.innerHTML = '';
  pages.forEach((p, i) => {
    const card = document.createElement('div');
    card.className = 'page';
    const thumb = document.createElement('canvas');
    const k = Math.min(1, 300 / Math.max(p.out.width, p.out.height));
    thumb.width = Math.max(1, Math.round(p.out.width * k));
    thumb.height = Math.max(1, Math.round(p.out.height * k));
    thumb.getContext('2d').drawImage(p.out, 0, 0, thumb.width, thumb.height);
    thumb.title = 'Ajuster cette page';
    thumb.addEventListener('click', () => openEditor(i));
    card.innerHTML = `<span class="num">${i + 1}</span>`;
    card.prepend(thumb);
    const acts = document.createElement('div');
    acts.className = 'acts';
    acts.innerHTML = `
      <button type="button" data-a="up" title="Monter" aria-label="Monter la page" ${i === 0 ? 'disabled' : ''}>${icon('arrowUp')}</button>
      <button type="button" data-a="down" title="Descendre" aria-label="Descendre la page" ${i === pages.length - 1 ? 'disabled' : ''}>${icon('arrowDown')}</button>
      <button type="button" data-a="edit" title="Ajuster" aria-label="Ajuster la page">${icon('pencil')}</button>
      <button type="button" data-a="del" title="Supprimer" aria-label="Supprimer la page">${icon('trash')}</button>`;
    acts.addEventListener('click', (e) => {
      const a = e.target.closest('button')?.dataset.a;
      if (a === 'up' && i > 0) [pages[i - 1], pages[i]] = [pages[i], pages[i - 1]];
      else if (a === 'down' && i < pages.length - 1) [pages[i + 1], pages[i]] = [pages[i], pages[i + 1]];
      else if (a === 'del') pages.splice(i, 1);
      else if (a === 'edit') return openEditor(i);
      else return;
      lastFile = null;
      $('#share').hidden = true;
      renderPages();
    });
    card.append(acts);
    box.append(card);
  });
}

// ---------- Éditeur (coins, rotation, filtre) ----------
const ed = { index: -1, src: null, corners: null, filter: 'document', view: null, scale: 1, drag: -1, pointer: null };
const edCanvas = $('#ed-canvas');
const edCtx = edCanvas.getContext('2d');

function openEditor(i) {
  const p = pages[i];
  Object.assign(ed, { index: i, src: p.src, corners: p.corners.map((c) => ({ ...c })), filter: p.filter, drag: -1 });
  ed.view = toCanvas(p.src);
  $('#ed-filter').value = p.filter;
  $('#editor').hidden = false;
  document.body.style.overflow = 'hidden';
  layoutEditor();
}

function closeEditor() {
  $('#editor').hidden = true;
  document.body.style.overflow = '';
  ed.view = null;
}

function layoutEditor() {
  const stage = $('#ed-stage');
  const availW = stage.clientWidth - 28, availH = stage.clientHeight - 28;
  ed.scale = Math.min(availW / ed.src.width, availH / ed.src.height, 1);
  edCanvas.width = Math.round(ed.src.width * ed.scale);
  edCanvas.height = Math.round(ed.src.height * ed.scale);
  drawEditor();
}

function drawEditor() {
  const k = ed.scale;
  const ctx = edCtx;
  ctx.clearRect(0, 0, edCanvas.width, edCanvas.height);
  ctx.drawImage(ed.view, 0, 0, edCanvas.width, edCanvas.height);
  const pts = ed.corners.map((c) => ({ x: c.x * k, y: c.y * k }));
  // Assombrir l'extérieur du document
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.beginPath();
  ctx.rect(0, 0, edCanvas.width, edCanvas.height);
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 3; i >= 0; i--) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fill('evenodd');
  ctx.restore();
  ctx.strokeStyle = '#087443';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.stroke();
  pts.forEach((p, i) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, i === ed.drag ? 14 : 11, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(37,211,102,.35)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.stroke();
  });
  // Loupe pendant le déplacement d'un coin
  if (ed.drag >= 0) {
    const c = ed.corners[ed.drag];
    const R = 60, zoom = 2.5;
    const lx = c.x * k < edCanvas.width / 2 ? edCanvas.width - R - 10 : R + 10;
    const ly = R + 10;
    ctx.save();
    ctx.beginPath();
    ctx.arc(lx, ly, R, 0, Math.PI * 2);
    ctx.clip();
    const sz = (R * 2) / (zoom * k);
    ctx.drawImage(ed.view, c.x - sz / 2, c.y - sz / 2, sz, sz, lx - R, ly - R, R * 2, R * 2);
    ctx.strokeStyle = '#ff3b30';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(lx - 12, ly); ctx.lineTo(lx + 12, ly); ctx.moveTo(lx, ly - 12); ctx.lineTo(lx, ly + 12);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(lx, ly, R, 0, Math.PI * 2);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function canvasPoint(e) {
  const r = edCanvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) * edCanvas.width) / r.width, y: ((e.clientY - r.top) * edCanvas.height) / r.height };
}

edCanvas.addEventListener('pointerdown', (e) => {
  const p = canvasPoint(e);
  let best = -1, bd = 48;
  ed.corners.forEach((c, i) => {
    const d = Math.hypot(c.x * ed.scale - p.x, c.y * ed.scale - p.y);
    if (d < bd) { bd = d; best = i; }
  });
  if (best < 0) return;
  ed.drag = best;
  edCanvas.setPointerCapture(e.pointerId);
  drawEditor();
});
edCanvas.addEventListener('pointermove', (e) => {
  if (ed.drag < 0) return;
  const p = canvasPoint(e);
  ed.corners[ed.drag] = {
    x: Math.min(Math.max(p.x / ed.scale, 0), ed.src.width),
    y: Math.min(Math.max(p.y / ed.scale, 0), ed.src.height),
  };
  drawEditor();
});
const endDrag = () => { if (ed.drag >= 0) { ed.drag = -1; drawEditor(); } };
edCanvas.addEventListener('pointerup', endDrag);
edCanvas.addEventListener('pointercancel', endDrag);
window.addEventListener('resize', () => { if (!$('#editor').hidden) layoutEditor(); });

function rotateEditor(dir) {
  const r = rotate90(ed.src, ed.corners, dir);
  ed.src = r.img;
  ed.corners = r.corners;
  ed.view = toCanvas(ed.src);
  layoutEditor();
}
$('#ed-rotl').addEventListener('click', () => rotateEditor(-1));
$('#ed-rotr').addEventListener('click', () => rotateEditor(1));
$('#ed-full').addEventListener('click', () => { ed.corners = fullCorners(ed.src.width, ed.src.height); drawEditor(); });
$('#ed-auto').addEventListener('click', () => {
  const c = detectDocument(ed.src);
  if (c) { ed.corners = c; drawEditor(); } else toast('Document non détecté : placez les coins à la main.', true);
});
$('#ed-cancel').addEventListener('click', closeEditor);
$('#ed-ok').addEventListener('click', () => {
  const p = pages[ed.index];
  Object.assign(p, { src: ed.src, corners: ed.corners, filter: $('#ed-filter').value });
  processPage(p);
  closeEditor();
  lastFile = null;
  $('#share').hidden = true;
  renderPages();
});

// ---------- Création du PDF ----------
const toBlob = (canvas, type, q) => new Promise((res) => canvas.toBlob(res, type, q));

async function exportPdf() {
  if (!pages.length) return;
  const acc = await getAccount();
  if (!acc.pro && pages.length > FREE_PAGES) {
    proModal(`La version gratuite crée des PDF de ${FREE_PAGES} pages maximum. Ce document en compte ${pages.length}.`);
    return;
  }
  if (!(await consumeUse(TOOL))) return;

  const btn = $('#export');
  btn.disabled = true;
  btn.textContent = 'Création…';
  try {
    const { PDFDocument } = await import(PDFLIB_URL);
    const pdf = await PDFDocument.create();
    const name = ($('#fname').value.trim() || 'document-scanne').replace(/[\\/:*?"<>|]+/g, '-').replace(/\.pdf$/i, '');
    pdf.setTitle(name);
    pdf.setCreator(BRAND);
    pdf.setProducer(BRAND);
    const q = Number($('#quality').value);
    const a4 = $('#fmt').value === 'a4';
    for (const p of pages) {
      const blob = await toBlob(p.out, 'image/jpeg', q);
      const img = await pdf.embedJpg(await blob.arrayBuffer());
      const iw = p.out.width, ih = p.out.height;
      if (a4) {
        const [pw, ph] = iw > ih ? [841.89, 595.28] : [595.28, 841.89];
        const m = 14;
        const s = Math.min((pw - 2 * m) / iw, (ph - 2 * m) / ih);
        pdf.addPage([pw, ph]).drawImage(img, { x: (pw - iw * s) / 2, y: (ph - ih * s) / 2, width: iw * s, height: ih * s });
      } else {
        const s = 72 / 200; // 200 ppp
        pdf.addPage([iw * s, ih * s]).drawImage(img, { x: 0, y: 0, width: iw * s, height: ih * s });
      }
    }
    const bytes = await pdf.save();
    lastFile = new File([bytes], `${name}.pdf`, { type: 'application/pdf' });
    downloadBlob(lastFile, lastFile.name);
    const res = $('#result');
    res.hidden = false;
    res.innerHTML = `${icon('checkCircle')}<span><b>${lastFile.name}</b><br><span class="small muted">${pages.length} page${pages.length > 1 ? 's' : ''}, ${formatBytes(lastFile.size)}. Le fichier a été téléchargé.</span></span>`;
    $('#share').hidden = !canShareFile(lastFile);
  } catch (e) {
    console.error(e);
    toast(/fetch|import/i.test(e.message) ? 'Connexion nécessaire au premier usage pour charger l’outil PDF.' : `Erreur : ${e.message}`, true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Créer le PDF';
  }
}

$('#export').addEventListener('click', exportPdf);
$('#share').addEventListener('click', () => lastFile && shareFile(lastFile, lastFile.name));
$('#clear').addEventListener('click', () => {
  if (!confirm('Effacer toutes les pages ?')) return;
  pages.length = 0;
  lastFile = null;
  $('#share').hidden = true;
  $('#result').hidden = true;
  renderPages();
});

// ---------- Entrées ----------
$('#cam').addEventListener('change', (e) => { addFiles(e.target.files, true); e.target.value = ''; });
$('#files').addEventListener('change', (e) => { addFiles(e.target.files, false); e.target.value = ''; });
const drop = $('#drop');
['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => addFiles(e.dataTransfer.files, false));
