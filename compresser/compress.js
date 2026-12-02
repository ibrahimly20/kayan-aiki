import {
  mountHeader, setHeaderTool, getAccount, consumeUse, proModal, toast, downloadBlob, formatBytes, canShareFile, shareFile, icon,
} from '../shared/account.js';
import { BRAND } from '../shared/config.js';
import { pdfLevels, videoBitrate, evenSize } from './compress-core.js';

const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.min.mjs';
const PDFJS_WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.worker.min.mjs';
const PDFLIB = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm';
const FREE_PDF_MB = 20;
const FREE_VIDEO_MB = 100;
const MB = 1024 * 1024;

mountHeader({ title: 'Compresser', tool: 'pdf' });
const $ = (s) => document.querySelector(s);

// ---------- Onglets ----------
document.querySelectorAll('.tabs button[data-tab]').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.tabs button[data-tab]').forEach((x) => x.classList.toggle('active', x === b));
  $('#tab-pdf').hidden = b.dataset.tab !== 'pdf';
  $('#tab-img').hidden = b.dataset.tab !== 'img';
  $('#tab-form').hidden = b.dataset.tab !== 'form';
  $('#tab-video').hidden = b.dataset.tab !== 'video';
  setHeaderTool(b.dataset.tab === 'img' || b.dataset.tab === 'form' ? 'pdf' : b.dataset.tab);
}));

function bindDrop(zone, onFile) {
  ['dragenter', 'dragover'].forEach((t) => zone.addEventListener(t, (e) => { e.preventDefault(); zone.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((t) => zone.addEventListener(t, (e) => { e.preventDefault(); zone.classList.remove('over'); }));
  zone.addEventListener('drop', (e) => e.dataTransfer.files[0] && onFile(e.dataTransfer.files[0]));
}
const setProgress = (el, ratio) => { el.hidden = false; el.firstElementChild.style.width = `${Math.round(ratio * 100)}%`; };
const baseName = (f) => f.name.replace(/\.[^.]+$/, '');

// =====================================================================
// PDF
// =====================================================================
let pdfFile = null, pdfOut = null;

async function pickPdf(file) {
  if (!file) return;
  if (!/pdf$/i.test(file.type) && !/\.pdf$/i.test(file.name)) return toast('Choisissez un fichier PDF.', true);
  pdfFile = file;
  pdfOut = null;
  $('#pdf-panel').hidden = false;
  $('#pdf-result').hidden = true;
  $('#pdf-share').hidden = true;
  $('#pdf-info').innerHTML = `<b>${file.name}</b> <span class="muted">(${formatBytes(file.size)})</span>`;
}
$('#pdf-file').addEventListener('change', (e) => { pickPdf(e.target.files[0]); e.target.value = ''; });
bindDrop($('#pdf-drop'), pickPdf);

let pdfjsPromise;
async function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import(PDFJS).then((m) => { m.GlobalWorkerOptions.workerSrc = PDFJS_WORKER; return m; });
  }
  return pdfjsPromise;
}

function toGrayscale(ctx, w, h) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
  ctx.putImageData(img, 0, 0);
}

/** Rend toutes les pages à une résolution donnée et reconstruit un PDF d'images JPEG. */
async function rebuildPdf(doc, level, gray, onProgress) {
  const { PDFDocument } = await import(PDFLIB);
  const out = await PDFDocument.create();
  out.setProducer(BRAND);
  out.setCreator(BRAND);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: gray });
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const base = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: level.dpi / 72 });
    canvas.width = Math.max(1, Math.floor(vp.width));
    canvas.height = Math.max(1, Math.floor(vp.height));
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    if (gray) toGrayscale(ctx, canvas.width, canvas.height);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', level.quality));
    const img = await out.embedJpg(await blob.arrayBuffer());
    out.addPage([base.width, base.height]).drawImage(img, { x: 0, y: 0, width: base.width, height: base.height });
    page.cleanup();
    onProgress(i / doc.numPages);
  }
  return out.save();
}

$('#pdf-go').addEventListener('click', async () => {
  if (!pdfFile) return;
  const acc = await getAccount();
  if (!acc.pro && pdfFile.size > FREE_PDF_MB * MB) {
    return proModal(`La version gratuite accepte les PDF jusqu’à ${FREE_PDF_MB} Mo. Ce fichier fait ${formatBytes(pdfFile.size)}.`);
  }
  if (!(await consumeUse('pdf'))) return;

  const btn = $('#pdf-go'), status = $('#pdf-status'), prog = $('#pdf-progress');
  btn.disabled = true;
  $('#pdf-result').hidden = true;
  try {
    status.textContent = 'Chargement de l’outil PDF…';
    const pdfjs = await loadPdfjs();
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await pdfFile.arrayBuffer()) }).promise;
    const target = $('#pdf-target').value;
    const gray = $('#pdf-gray').checked;
    const levels = pdfLevels(target);
    const targetBytes = Number(target) > 0 ? Number(target) * MB : 0;

    let best = null;
    for (let li = 0; li < levels.length; li++) {
      const level = levels[li];
      status.textContent = `Compression (${level.label}) — ${doc.numPages} page${doc.numPages > 1 ? 's' : ''}…`;
      const bytes = await rebuildPdf(doc, level, gray, (r) => setProgress(prog, (li + r) / levels.length));
      if (!best || bytes.length < best.length) best = bytes;
      if (!targetBytes || bytes.length <= targetBytes) break;
    }
    setProgress(prog, 1);
    doc.destroy();

    const res = $('#pdf-result');
    res.hidden = false;
    if (best.length >= pdfFile.size) {
      pdfOut = null;
      status.textContent = '';
      res.classList.add('neutral');
      res.innerHTML = `${icon('info')}<span>Ce PDF est déjà très optimisé : la version compressée serait plus lourde (${formatBytes(best.length)}). Gardez l’original.</span>`;
      return;
    }
    pdfOut = new File([best], `${baseName(pdfFile)}-compresse.pdf`, { type: 'application/pdf' });
    downloadBlob(pdfOut, pdfOut.name);
    const gain = Math.round((1 - pdfOut.size / pdfFile.size) * 100);
    const miss = targetBytes && pdfOut.size > targetBytes
      ? `<br><span class="warn small">Objectif non atteint : essayez « noir et blanc » ou un objectif moins strict.</span>` : '';
    res.classList.remove('neutral');
    res.innerHTML = `${icon('checkCircle')}<span><b>${formatBytes(pdfOut.size)}</b> au lieu de ${formatBytes(pdfFile.size)}, soit ${gain} % de moins.<br><span class="small muted">${pdfOut.name} a été téléchargé.</span>${miss}</span>`;
    status.textContent = '';
    $('#pdf-share').hidden = !canShareFile(pdfOut);
  } catch (e) {
    console.error(e);
    status.textContent = '';
    toast(/password/i.test(e.message) ? 'Ce PDF est protégé par un mot de passe.' : `Erreur : ${e.message}`, true);
  } finally {
    btn.disabled = false;
  }
});
$('#pdf-share').addEventListener('click', () => pdfOut && shareFile(pdfOut, pdfOut.name));

// =====================================================================
// Vidéo (réencodage en temps réel avec MediaRecorder)
// =====================================================================
const video = $('#vid');
let vidFile = null, vidOut = null, job = null;

function pickVideo(file) {
  if (!file) return;
  if (!file.type.startsWith('video/') && !/\.(mp4|mov|webm|mkv|3gp|avi)$/i.test(file.name)) return toast('Choisissez un fichier vidéo.', true);
  if (job) return toast('Une compression est déjà en cours.', true);
  vidFile = file;
  vidOut = null;
  if (video.src) URL.revokeObjectURL(video.src);
  video.src = URL.createObjectURL(file);
  $('#vid-panel').hidden = false;
  $('#vid-result').hidden = true;
  $('#vid-share').hidden = true;
  $('#vid-info').innerHTML = `<b>${file.name}</b> <span class="muted">(${formatBytes(file.size)})</span>`;
  video.onloadedmetadata = () => {
    const d = video.duration;
    $('#vid-info').innerHTML = `<b>${file.name}</b> <span class="muted">(${formatBytes(file.size)}, ${video.videoWidth} × ${video.videoHeight}, ${Number.isFinite(d) ? `${Math.floor(d / 60)} min ${String(Math.round(d % 60)).padStart(2, '0')} s` : 'durée inconnue'})</span>`;
  };
  video.onerror = () => toast('Cette vidéo ne peut pas être lue par votre navigateur.', true);
}
$('#vid-file').addEventListener('change', (e) => { pickVideo(e.target.files[0]); e.target.value = ''; });
bindDrop($('#vid-drop'), pickVideo);

function pickMime() {
  const types = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  return types.find((t) => window.MediaRecorder?.isTypeSupported?.(t)) || '';
}

$('#vid-go').addEventListener('click', async () => {
  if (!vidFile || job) return;
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
    return toast('Votre navigateur ne permet pas la compression vidéo. Essayez Chrome à jour.', true);
  }
  // Démarrage immédiat (dans le geste de l'utilisateur) pour autoriser la lecture du son
  const ac = new (window.AudioContext || window.webkitAudioContext)();
  const acc = await getAccount();
  if (!acc.pro && vidFile.size > FREE_VIDEO_MB * MB) {
    ac.close();
    return proModal(`La version gratuite accepte les vidéos jusqu’à ${FREE_VIDEO_MB} Mo. Celle-ci fait ${formatBytes(vidFile.size)}.`);
  }
  if (!(await consumeUse('video'))) { ac.close(); return; }
  // Lecteur caché dédié à cette compression (un élément ne peut être branché qu'une fois sur l'audio)
  const v = document.createElement('video');
  v.playsInline = true;
  v.preload = 'auto';
  v.src = URL.createObjectURL(vidFile);
  await new Promise((resolve, reject) => {
    v.addEventListener('loadedmetadata', resolve, { once: true });
    v.addEventListener('error', () => reject(new Error('vidéo illisible')), { once: true });
  }).catch((e) => { toast(`Erreur : ${e.message}`, true); });
  if (!v.videoWidth) { ac.close(); return; }

  const status = $('#vid-status'), prog = $('#vid-progress');
  const mime = pickMime();
  const { width, height } = evenSize(v.videoWidth, v.videoHeight, Number($('#vid-res').value));
  const duration = Number.isFinite(v.duration) ? v.duration : 0;
  const vbps = videoBitrate({ height: Math.min(width, height), duration, targetMB: Number($('#vid-target').value) });

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const stream = canvas.captureStream(30);
  try {
    const srcNode = ac.createMediaElementSource(v);
    const dest = ac.createMediaStreamDestination();
    srcNode.connect(dest);
    dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  } catch (e) {
    console.warn('Audio indisponible', e);
  }

  const chunks = [];
  const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: vbps, audioBitsPerSecond: 64000 });
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  job = { rec, stopped: false, v };

  const finish = () => new Promise((resolve) => { rec.onstop = resolve; if (rec.state !== 'inactive') rec.stop(); else resolve(); });
  const drawFrame = () => {
    if (!job || job.stopped) return;
    ctx.drawImage(v, 0, 0, width, height);
    if (duration) setProgress(prog, Math.min(1, v.currentTime / duration));
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(drawFrame);
    else requestAnimationFrame(drawFrame);
  };

  $('#vid-go').disabled = true;
  $('#vid-stop').hidden = false;
  $('#vid-result').hidden = true;
  status.textContent = `Compression en ${Math.min(width, height)}p… gardez cette page ouverte.`;
  try {
    await ac.resume();
    rec.start(1000);
    await v.play();
    drawFrame();
    await new Promise((resolve) => {
      v.onended = resolve;
      job.cancel = resolve;
    });
    job.stopped = true;
    await finish();
    v.pause();
    setProgress(prog, 1);
    if (job.cancelled) { status.textContent = 'Compression arrêtée.'; return; }

    const type = (mime || 'video/webm').split(';')[0];
    const ext = type.includes('mp4') ? 'mp4' : 'webm';
    const blob = new Blob(chunks, { type });
    vidOut = new File([blob], `${baseName(vidFile)}-compresse.${ext}`, { type });
    downloadBlob(vidOut, vidOut.name);
    const gain = Math.round((1 - vidOut.size / vidFile.size) * 100);
    const res = $('#vid-result');
    res.hidden = false;
    res.innerHTML = `${icon('checkCircle')}<span><b>${formatBytes(vidOut.size)}</b> au lieu de ${formatBytes(vidFile.size)}${gain > 0 ? `, soit ${gain} % de moins` : ''}.<br><span class="small muted">${vidOut.name} (${width} × ${height}) a été téléchargé.</span>
      ${ext === 'webm' ? '<br><span class="small warn">Format WebM : votre navigateur ne sait pas produire de MP4. Chrome récent ou Safari donnent du MP4.</span>' : ''}</span>`;
    status.textContent = '';
    $('#vid-share').hidden = !canShareFile(vidOut);
  } catch (e) {
    console.error(e);
    status.textContent = '';
    toast(`Erreur : ${e.message}`, true);
  } finally {
    job = null;
    v.pause();
    URL.revokeObjectURL(v.src);
    ac.close().catch(() => {});
    $('#vid-go').disabled = false;
    $('#vid-stop').hidden = true;
  }
});

$('#vid-stop').addEventListener('click', () => {
  if (!job) return;
  job.cancelled = true;
  job.v.pause();
  job.cancel?.();
});
$('#vid-share').addEventListener('click', () => vidOut && shareFile(vidOut, vidOut.name));


// ---------- Images ----------
let imgFiles = [], imgOut = [];
function setImages(files) {
  imgFiles = [...files].filter((f) => f.type.startsWith('image/')); imgOut = [];
  if (!imgFiles.length) return toast('Choisissez des images (JPG, PNG ou WebP).', true);
  $('#img-panel').hidden = false; $('#img-result').hidden = true; $('#img-all').hidden = true; $('#img-status').textContent = '';
  const total = imgFiles.reduce((a, f) => a + f.size, 0);
  $('#img-info').textContent = `${imgFiles.length} image${imgFiles.length > 1 ? 's' : ''}, ${formatBytes(total)} au total.`;
}
$('#img-file').addEventListener('change', (e) => setImages(e.target.files));
bindDrop($('#img-drop'), () => {});
$('#img-drop').addEventListener('drop', (e) => setImages(e.dataTransfer.files));
const toBlobQ = (c, type, q) => new Promise((r) => c.toBlob(r, type, q));
async function squeeze(file, maxDim, type, targetBytes) {
  const bmp = await createImageBitmap(file);
  const k = maxDim && Math.max(bmp.width, bmp.height) > maxDim ? maxDim / Math.max(bmp.width, bmp.height) : 1;
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  if (!targetBytes) return { blob: await toBlobQ(c, type, 0.8), w: c.width, h: c.height };
  let lo = 0.3, hi = 0.92, best = await toBlobQ(c, type, lo);
  if (best.size > targetBytes) { // trop lourd même à qualité basse : on réduit les dimensions
    let s = 0.85, cur = c;
    while (best.size > targetBytes && s > 0.3) {
      const t = document.createElement('canvas'); t.width = Math.round(c.width * s); t.height = Math.round(c.height * s); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
      best = await toBlobQ(t, type, 0.6); cur = t; s -= 0.15;
    }
    return { blob: best, w: cur.width, h: cur.height };
  }
  for (let i = 0; i < 6; i++) { const q = (lo + hi) / 2, b = await toBlobQ(c, type, q); if (b.size <= targetBytes) { best = b; lo = q; } else hi = q; }
  return { blob: best, w: c.width, h: c.height };
}
const extOf = (type) => (type === 'image/webp' ? 'webp' : 'jpg');
$('#img-go').addEventListener('click', async () => {
  if (!imgFiles.length) return;
  if (!(await consumeUse('pdf'))) return;
  const btn = $('#img-go'), status = $('#img-status'), res = $('#img-result');
  btn.disabled = true; imgOut = [];
  const target = Number($('#img-target').value) * MB, dim = Number($('#img-dim').value), type = $('#img-fmt').value;
  try {
    for (let i = 0; i < imgFiles.length; i++) {
      status.textContent = `Image ${i + 1} sur ${imgFiles.length}…`;
      const f = imgFiles[i], r = await squeeze(f, dim, type, target);
      imgOut.push({ name: `${f.name.replace(/\.[^.]+$/, '')}-leger.${extOf(type)}`, blob: r.blob, before: f.size, w: r.w, h: r.h });
    }
    status.textContent = '';
    res.hidden = false; res.classList.remove('neutral');
    res.innerHTML = imgOut.map((o, i) => `<div class="row" style="justify-content:space-between;gap:.6rem;padding:.35rem 0"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${o.name}</span><span class="small muted">${formatBytes(o.before)} → <b>${formatBytes(o.blob.size)}</b></span><button class="btn sm" data-i="${i}" type="button">${icon('download')}</button></div>`).join('');
    $('#img-all').hidden = imgOut.length < 2;
  } catch (e) { console.error(e); status.textContent = 'Une image n’a pas pu être lue. Essayez avec un autre fichier.'; }
  btn.disabled = false;
});
$('#img-result').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) { const o = imgOut[Number(b.dataset.i)]; downloadBlob(o.blob, o.name); } });
$('#img-all').addEventListener('click', () => imgOut.forEach((o, i) => setTimeout(() => downloadBlob(o.blob, o.name), i * 350)));
