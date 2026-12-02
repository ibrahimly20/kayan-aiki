// Reconnaissance de texte (OCR) sur les pages scannées, avec Tesseract.js. Tout se passe dans le navigateur.
import { consumeUse, toast, downloadBlob } from '../shared/account.js';
import { pages } from './scanner.js';

const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
const $ = (s) => document.querySelector(s);
let lib = null;
const load = () => (lib ||= new Promise((res, rej) => {
  if (window.Tesseract) return res(window.Tesseract);
  const s = document.createElement('script'); s.src = TESS; s.onload = () => res(window.Tesseract); s.onerror = () => { lib = null; rej(new Error('chargement')); };
  document.head.append(s);
}));

const scaled = (c, max = 2400) => {
  const k = Math.min(1, max / Math.max(c.width, c.height)); if (k === 1) return c;
  const o = document.createElement('canvas'); o.width = Math.round(c.width * k); o.height = Math.round(c.height * k); o.getContext('2d').drawImage(c, 0, 0, o.width, o.height); return o;
};

$('#ocr').addEventListener('click', async () => {
  const ready = pages.filter((p) => p.out);
  if (!ready.length) return toast('Ajoutez d’abord une page.', true);
  if (!(await consumeUse('scanner'))) return;
  const btn = $('#ocr'), label = btn.innerHTML; btn.disabled = true;
  const say = (t) => { btn.textContent = t; };
  let worker;
  try {
    say('Chargement de l’outil…');
    const T = await load();
    let page = 0;
    worker = await T.createWorker($('#ocr-lang').value, 1, { logger: (m) => { if (m.status === 'recognizing text') say(`Page ${page} sur ${ready.length} : ${Math.round(m.progress * 100)} %`); else if (m.status && m.status.includes('loading')) say('Chargement de la langue…'); } });
    const out = [];
    for (const p of ready) { page++; say(`Page ${page} sur ${ready.length}…`); const { data } = await worker.recognize(scaled(p.out)); out.push(ready.length > 1 ? `--- Page ${page} ---\n${data.text.trim()}` : data.text.trim()); }
    $('#ocr-text').value = out.join('\n\n'); $('#ocr-box').hidden = false; $('#ocr-box').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    if (!out.join('').trim()) toast('Aucun texte reconnu. Essayez avec une photo plus nette et bien éclairée.', true);
  } catch (e) {
    console.error(e); toast('La reconnaissance du texte n’a pas pu se charger (connexion ?).', true);
  } finally { await worker?.terminate?.(); btn.disabled = false; btn.innerHTML = label; }
});
$('#ocr-copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('#ocr-text').value); toast('Texte copié.'); } catch { $('#ocr-text').select(); toast('Sélectionné : copiez-le avec le menu du téléphone.'); } });
$('#ocr-txt').addEventListener('click', () => downloadBlob(new Blob([$('#ocr-text').value], { type: 'text/plain;charset=utf-8' }), `${($('#fname').value || 'document').trim()}.txt`));
