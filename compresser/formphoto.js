// Photo pour formulaire : dimensions exactes et poids maximal.
import { consumeUse, toast, downloadBlob, formatBytes } from '../shared/account.js';

const $ = (s) => document.querySelector(s);
const F = { bmp: null, name: 'photo', mode: 'crop', zoom: 1, ox: 0, oy: 0 };
const dims = () => {
  const v = $('#form-preset').value;
  if (v === 'custom') return [Math.min(4000, Math.max(20, Number($('#form-w').value) || 300)), Math.min(4000, Math.max(20, Number($('#form-h').value) || 400))];
  return v.split('x').map(Number);
};

async function load(file) {
  if (!file || !file.type.startsWith('image/')) return toast('Choisissez une image (JPG, PNG ou WebP).', true);
  try { F.bmp?.close?.(); F.bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { return toast('Cette image n’a pas pu être lue.', true); }
  Object.assign(F, { name: file.name.replace(/\.[^.]+$/, ''), zoom: 1, ox: 0, oy: 0 }); $('#form-zoom').value = 1;
  $('#form-panel').hidden = false; draw();
}
function paint(c, w, h) {
  c.width = w; c.height = h;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high';
  const b = F.bmp, base = F.mode === 'crop' ? Math.max(w / b.width, h / b.height) : Math.min(w / b.width, h / b.height), s = base * F.zoom;
  const dw = b.width * s, dh = b.height * s, maxX = Math.max(0, (dw - w) / 2), maxY = Math.max(0, (dh - h) / 2);
  F.ox = Math.min(maxX, Math.max(-maxX, F.ox)); F.oy = Math.min(maxY, Math.max(-maxY, F.oy));
  x.drawImage(b, (w - dw) / 2 + F.ox, (h - dh) / 2 + F.oy, dw, dh);
  return c;
}
function draw() {
  if (!F.bmp) return;
  const [w, h] = dims(), cv = $('#form-cv'), k = Math.min(1, 360 / Math.max(w, h));
  paint(Object.assign(document.createElement('canvas')), w, h); // borne ox/oy
  const full = paint(document.createElement('canvas'), w, h);
  cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
  cv.getContext('2d').drawImage(full, 0, 0, cv.width, cv.height);
  $('#form-info').textContent = `Résultat : ${w} × ${h} px, JPG, moins de ${$('#form-kb').selectedOptions[0].textContent}.`;
}
$('#form-file').addEventListener('change', (e) => { load(e.target.files[0]); e.target.value = ''; });
const drop = $('#form-drop');
['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => load(e.dataTransfer.files[0]));
$('#form-preset').addEventListener('change', () => { $('#form-custom').hidden = $('#form-preset').value !== 'custom'; F.ox = F.oy = 0; draw(); });
['#form-w', '#form-h'].forEach((s) => $(s).addEventListener('input', () => { F.ox = F.oy = 0; draw(); }));
$('#form-kb').addEventListener('change', draw);
$('#form-zoom').addEventListener('input', (e) => { F.zoom = Number(e.target.value); draw(); });
$('#form-mode').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; F.mode = b.dataset.m; F.ox = F.oy = 0; document.querySelectorAll('#form-mode button').forEach((x) => x.classList.toggle('active', x === b)); draw(); });
let drag = null;
const cv = $('#form-cv');
cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY }; cv.style.cursor = 'grabbing'; });
cv.addEventListener('pointermove', (e) => { if (!drag) return; const [w] = dims(), k = w / cv.getBoundingClientRect().width; F.ox += (e.clientX - drag.x) * k; F.oy += (e.clientY - drag.y) * k; drag = { x: e.clientX, y: e.clientY }; draw(); });
['pointerup', 'pointercancel'].forEach((t) => cv.addEventListener(t, () => { drag = null; cv.style.cursor = 'grab'; }));

const toBlob = (c, q) => new Promise((r) => c.toBlob(r, 'image/jpeg', q));
$('#form-go').addEventListener('click', async () => {
  if (!F.bmp) return;
  if (!(await consumeUse('pdf'))) return;
  const [w, h] = dims(), max = Number($('#form-kb').value) * 1024, c = paint(document.createElement('canvas'), w, h);
  let lo = 0.05, hi = 0.95, best = await toBlob(c, lo);
  if (best.size > max) { $('#form-info').textContent = `Impossible de descendre sous ${formatBytes(max)} avec ces dimensions (minimum atteint : ${formatBytes(best.size)}). Choisissez un poids plus élevé ou une image plus simple.`; return; }
  for (let i = 0; i < 8; i++) { const q = (lo + hi) / 2, b = await toBlob(c, q); if (b.size <= max) { best = b; lo = q; } else hi = q; }
  downloadBlob(best, `${F.name}-${w}x${h}.jpg`);
  $('#form-info').textContent = `Téléchargé : ${w} × ${h} px, ${formatBytes(best.size)}.`;
});
