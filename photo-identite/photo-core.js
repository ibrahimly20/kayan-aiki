// Calculs purs de l'outil photo d'identité (testables sans navigateur).

export const DPI = 300;

export const PRESETS = {
  passeport: { label: 'Passeport / visa Schengen — 35 × 45 mm', w: 35, h: 45, head: [32, 36] },
  carre4: { label: 'Dossier, concours, carte — 4 × 4 cm', w: 40, h: 40, head: [25, 31] },
  f3x4: { label: 'Format 3 × 4 cm', w: 30, h: 40, head: [24, 30] },
  usa: { label: 'Visa États-Unis — 5 × 5 cm (2 × 2 po)', w: 51, h: 51, head: [25, 35], note: 'Fond blanc obligatoire.' },
  canada: { label: 'Canada — 5 × 7 cm', w: 50, h: 70, head: [31, 36] },
};

export const mmToPx = (mm, dpi = DPI) => Math.round((mm / 25.4) * dpi);

/** Position des repères (sommet du crâne, menton) pour une hauteur d'image H. */
export function guideLines(preset, H) {
  const pxPerMm = H / preset.h;
  const head = ((preset.head[0] + preset.head[1]) / 2) * pxPerMm;
  const free = H - head;
  const top = free * 0.42;
  return { top, chin: top + head };
}

/**
 * Disposition d'une planche 10 × 15 cm (1800 × 1200 px à 300 ppp) :
 * essaie paysage et portrait, garde celle qui contient le plus de photos.
 */
export function sheetLayout(pw, ph, { gap = 24, margin = 36 } = {}) {
  const options = [[1800, 1200], [1200, 1800]].map(([W, H]) => {
    const usableH = H - margin * 2 - 30; // place pour la légende
    const cols = Math.max(0, Math.floor((W - margin * 2 + gap) / (pw + gap)));
    const rows = Math.max(0, Math.floor((usableH + gap) / (ph + gap)));
    return { W, H, cols, rows, n: cols * rows };
  });
  const best = options[0].n >= options[1].n ? options[0] : options[1];
  const gridW = best.cols * pw + (best.cols - 1) * gap;
  const gridH = best.rows * ph + (best.rows - 1) * gap;
  const x0 = Math.round((best.W - gridW) / 2);
  const y0 = Math.round((best.H - 30 - gridH) / 2);
  const positions = [];
  for (let r = 0; r < best.rows; r++) {
    for (let c = 0; c < best.cols; c++) positions.push({ x: x0 + c * (pw + gap), y: y0 + r * (ph + gap) });
  }
  return { width: best.W, height: best.H, positions };
}

/** Écrit la résolution (ppp) dans l'en-tête JFIF d'un JPEG, pour une impression à la bonne taille. */
export async function setJpegDpi(blob, dpi = DPI) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  patchJfifDpi(buf, dpi);
  return new Blob([buf], { type: 'image/jpeg' });
}

export function patchJfifDpi(buf, dpi) {
  // FF D8 FF E0 [len] 'J' 'F' 'I' 'F' 00 [ver 2o] [unités] [Xdensité 2o] [Ydensité 2o]
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff && buf[3] === 0xe0 &&
      buf[6] === 0x4a && buf[7] === 0x46 && buf[8] === 0x49 && buf[9] === 0x46 && buf[10] === 0) {
    buf[13] = 1; // pouces
    buf[14] = dpi >> 8; buf[15] = dpi & 0xff;
    buf[16] = dpi >> 8; buf[17] = dpi & 0xff;
    return true;
  }
  return false;
}
