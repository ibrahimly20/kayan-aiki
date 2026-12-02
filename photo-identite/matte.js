// Détourage : affinage du masque de segmentation (calculs purs, testables sans navigateur).
// Principe : le modèle donne un masque grossier (256 px). On l'agrandit, puis un filtre guidé
// couleur (He et al.) le recale sur les vrais contours de la photo (cheveux, épaules, oreilles).
// On supprime ensuite les taches isolées, on bouche les petits trous et on retire la couleur
// de l'ancien fond sur les bords.

/** Moyenne glissante (carré de rayon r) d'un canal, bords répliqués. */
export function boxMean(src, w, h, r) {
  const out = new Float32Array(w * h), tmp = new Float32Array(w * h), n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const row = y * w; let s = 0;
    for (let i = -r; i <= r; i++) s += src[row + Math.min(w - 1, Math.max(0, i))];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = s / n;
      s += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let i = -r; i <= r; i++) s += tmp[Math.min(h - 1, Math.max(0, i)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = s / n;
      s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}

/** Interpolation bilinéaire d'un canal (sw×sh) vers (dw×dh). */
export function resizeBilinear(src, sw, sh, dw, dh) {
  const out = new Float32Array(dw * dh), fx = sw / dw, fy = sh / dh;
  for (let y = 0; y < dh; y++) {
    const sy = Math.min(sh - 1, Math.max(0, (y + 0.5) * fy - 0.5)), y0 = Math.floor(sy), y1 = Math.min(sh - 1, y0 + 1), wy = sy - y0;
    for (let x = 0; x < dw; x++) {
      const sx = Math.min(sw - 1, Math.max(0, (x + 0.5) * fx - 0.5)), x0 = Math.floor(sx), x1 = Math.min(sw - 1, x0 + 1), wx = sx - x0;
      const a = src[y0 * sw + x0], b = src[y0 * sw + x1], c = src[y1 * sw + x0], d = src[y1 * sw + x1];
      out[y * dw + x] = (a * (1 - wx) + b * wx) * (1 - wy) + (c * (1 - wx) + d * wx) * wy;
    }
  }
  return out;
}

/** Filtre guidé couleur. I = [R,G,B] (0..1), p = masque (0..1). Renvoie les coefficients a (3 canaux) et b. */
export function guidedCoeffs(I, p, w, h, r, eps) {
  const [R, G, B] = I, N = w * h;
  const mR = boxMean(R, w, h, r), mG = boxMean(G, w, h, r), mB = boxMean(B, w, h, r), mP = boxMean(p, w, h, r);
  const tmp = new Float32Array(N), prod = (x, y) => { for (let i = 0; i < N; i++) tmp[i] = x[i] * y[i]; return boxMean(tmp, w, h, r); };
  const cRP = prod(R, p), cGP = prod(G, p), cBP = prod(B, p);
  const vRR = prod(R, R), vRG = prod(R, G), vRB = prod(R, B), vGG = prod(G, G), vGB = prod(G, B), vBB = prod(B, B);
  const aR = new Float32Array(N), aG = new Float32Array(N), aB = new Float32Array(N), b = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const rr = vRR[i] - mR[i] * mR[i] + eps, rg = vRG[i] - mR[i] * mG[i], rb = vRB[i] - mR[i] * mB[i];
    const gg = vGG[i] - mG[i] * mG[i] + eps, gb = vGB[i] - mG[i] * mB[i], bb = vBB[i] - mB[i] * mB[i] + eps;
    const det = rr * (gg * bb - gb * gb) - rg * (rg * bb - gb * rb) + rb * (rg * gb - gg * rb);
    const i00 = (gg * bb - gb * gb) / det, i01 = (rb * gb - rg * bb) / det, i02 = (rg * gb - rb * gg) / det;
    const i11 = (rr * bb - rb * rb) / det, i12 = (rb * rg - rr * gb) / det, i22 = (rr * gg - rg * rg) / det;
    const cr = cRP[i] - mR[i] * mP[i], cg = cGP[i] - mG[i] * mP[i], cb = cBP[i] - mB[i] * mP[i];
    const ar = i00 * cr + i01 * cg + i02 * cb, ag = i01 * cr + i11 * cg + i12 * cb, ab = i02 * cr + i12 * cg + i22 * cb;
    aR[i] = ar; aG[i] = ag; aB[i] = ab; b[i] = mP[i] - ar * mR[i] - ag * mG[i] - ab * mB[i];
  }
  return { a: [boxMean(aR, w, h, r), boxMean(aG, w, h, r), boxMean(aB, w, h, r)], b: boxMean(b, w, h, r) };
}

const smooth = (t, e0, e1) => { const x = Math.min(1, Math.max(0, (t - e0) / (e1 - e0))); return x * x * (3 - 2 * x); };

/** Étiquette les composantes connexes de (alpha > thr). Renvoie {label, sizes}. */
function components(alpha, w, h, thr) {
  const label = new Int32Array(w * h), sizes = [0], stack = new Int32Array(w * h);
  let id = 0;
  for (let s = 0; s < w * h; s++) {
    if (label[s] || alpha[s] <= thr) continue;
    id++; let sp = 0, size = 0; stack[sp++] = s; label[s] = id;
    while (sp) {
      const p = stack[--sp]; size++; const x = p % w, y = (p / w) | 0;
      if (x > 0 && !label[p - 1] && alpha[p - 1] > thr) { label[p - 1] = id; stack[sp++] = p - 1; }
      if (x < w - 1 && !label[p + 1] && alpha[p + 1] > thr) { label[p + 1] = id; stack[sp++] = p + 1; }
      if (y > 0 && !label[p - w] && alpha[p - w] > thr) { label[p - w] = id; stack[sp++] = p - w; }
      if (y < h - 1 && !label[p + w] && alpha[p + w] > thr) { label[p + w] = id; stack[sp++] = p + w; }
    }
    sizes[id] = size;
  }
  return { label, sizes, count: id };
}

/** Supprime les taches isolées (garde les composantes ≥ keep × la plus grande) et bouche les petits trous. */
export function cleanup(alpha, w, h, { keep = 0.08, hole = 0.004 } = {}) {
  const { label, sizes, count } = components(alpha, w, h, 0.5);
  if (!count) return alpha;
  const big = Math.max(...sizes.slice(1)), ok = sizes.map((s) => s >= big * keep);
  for (let i = 0; i < alpha.length; i++) if (alpha[i] > 0.02 && (!label[i] || !ok[label[i]])) {
    // pixel de bord d'une composante gardée ? on le laisse ; sinon on l'efface
    const l = label[i]; if (l && ok[l]) continue;
    let near = false; const x = i % w, y = (i / w) | 0;
    for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) { const l2 = label[yy * w + xx]; if (l2 && ok[l2]) { near = true; break; } } }
    if (!near) alpha[i] = 0;
  }
  // trous : zones de fond (alpha ≤ 0.5) non reliées au bord de l'image, de petite taille
  const inv = new Float32Array(alpha.length); for (let i = 0; i < inv.length; i++) inv[i] = alpha[i] <= 0.5 ? 1 : 0;
  const bg = components(inv, w, h, 0.5), edge = new Set();
  for (let x = 0; x < w; x++) { edge.add(bg.label[x]); edge.add(bg.label[(h - 1) * w + x]); }
  for (let y = 0; y < h; y++) { edge.add(bg.label[y * w]); edge.add(bg.label[y * w + w - 1]); }
  const limit = hole * w * h;
  for (let i = 0; i < alpha.length; i++) { const l = bg.label[i]; if (l && !edge.has(l) && bg.sizes[l] < limit) alpha[i] = 1; }
  return alpha;
}

/**
 * Affine un masque grossier.
 * guide : {data: Uint8ClampedArray RGBA, width, height} (image à la taille de sortie)
 * prior : Float32Array de confiance 0..1 à la taille de sortie
 * Renvoie un Float32Array alpha 0..1 (taille de sortie).
 */
export function refine(guide, prior, { low = 480, radius = 0.012, eps = 6e-4, lo = 0.22, hi = 0.72 } = {}) {
  const { width: W, height: H, data } = guide, N = W * H;
  const sc = Math.min(1, low / Math.max(W, H)), lw = Math.max(8, Math.round(W * sc)), lh = Math.max(8, Math.round(H * sc));
  const full = [new Float32Array(N), new Float32Array(N), new Float32Array(N)];
  for (let i = 0; i < N; i++) { full[0][i] = data[i * 4] / 255; full[1][i] = data[i * 4 + 1] / 255; full[2][i] = data[i * 4 + 2] / 255; }
  const lowI = full.map((c) => resizeBilinear(c, W, H, lw, lh)), lowP = resizeBilinear(prior, W, H, lw, lh);
  const { a, b } = guidedCoeffs(lowI, lowP, lw, lh, Math.max(2, Math.round(radius * Math.max(lw, lh))), eps);
  const aF = a.map((c) => resizeBilinear(c, lw, lh, W, H)), bF = resizeBilinear(b, lw, lh, W, H), out = new Float32Array(N);
  for (let i = 0; i < N; i++) out[i] = smooth(aF[0][i] * full[0][i] + aF[1][i] * full[1][i] + aF[2][i] * full[2][i] + bF[i], lo, hi);
  return cleanup(out, W, H);
}

/**
 * Estime la couleur de la personne près des bords (moyenne des pixels solides voisins) pour
 * remplacer la couleur contaminée par l'ancien fond. Renvoie Uint8ClampedArray RGB (3 octets par pixel)
 * et un poids de fiabilité (0..1).
 */
export function foregroundColors(guide, alpha, r = 5) {
  const { width: W, height: H, data } = guide, N = W * H, R = new Float32Array(N), G = new Float32Array(N), B = new Float32Array(N), M = new Float32Array(N);
  for (let i = 0; i < N; i++) { const s = alpha[i] > 0.96 ? 1 : 0; M[i] = s; R[i] = s * data[i * 4]; G[i] = s * data[i * 4 + 1]; B[i] = s * data[i * 4 + 2]; }
  const mm = boxMean(M, W, H, r), mr = boxMean(R, W, H, r), mg = boxMean(G, W, H, r), mb = boxMean(B, W, H, r), rgb = new Float32Array(N * 3), wt = new Float32Array(N);
  for (let i = 0; i < N; i++) { const k = mm[i]; wt[i] = Math.min(1, k * 4); if (k > 1e-4) { rgb[i * 3] = mr[i] / k; rgb[i * 3 + 1] = mg[i] / k; rgb[i * 3 + 2] = mb[i] / k; } }
  return { rgb, wt };
}

/** Écrit dans dst (RGBA) l'image avec les couleurs de bord corrigées, alpha = masque. offset = luminosité ajoutée. */
export function compose(guide, alpha, fg, dst, offset = 0, spill = 1) {
  const { data } = guide, N = alpha.length;
  for (let i = 0; i < N; i++) {
    const a = alpha[i], edge = a < 0.985 ? (1 - a) * 0.85 + 0.15 : 0, k = edge * fg.wt[i];
    for (let c = 0; c < 3; c++) {
      const v = data[i * 4 + c], f = fg.rgb[i * 3 + c], m = a < 0.985 && fg.wt[i] > 0 ? v + (f - v) * Math.min(1, k * 1.15 * spill) : v;
      dst[i * 4 + c] = Math.max(0, Math.min(255, m + offset));
    }
    dst[i * 4 + 3] = Math.round(a * 255);
  }
  return dst;
}

/** Érosion (n < 0) ou dilatation (n > 0) du masque, en pixels (carré séparable). */
export function morph(alpha, w, h, n) {
  const r = Math.abs(Math.round(n)); if (!r) return alpha;
  const grow = n > 0, pick = grow ? Math.max : Math.min, tmp = new Float32Array(alpha.length), out = new Float32Array(alpha.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = alpha[y * w + x]; for (let d = -r; d <= r; d++) v = pick(v, alpha[y * w + Math.min(w - 1, Math.max(0, x + d))]); tmp[y * w + x] = v; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = tmp[y * w + x]; for (let d = -r; d <= r; d++) v = pick(v, tmp[Math.min(h - 1, Math.max(0, y + d)) * w + x]); out[y * w + x] = v; }
  return out;
}

/** Adoucit les bords (flou léger du masque). */
export function feather(alpha, w, h, r) {
  if (r <= 0) return alpha;
  return boxMean(boxMean(alpha, w, h, Math.max(1, Math.round(r))), w, h, Math.max(1, Math.round(r)));
}

/** Réglages Pro (0..100 pour detail et spill) → paramètres du filtre. */
export function proParams({ detail = 50, shift = 0, soft = 0 } = {}) {
  const d = Math.min(100, Math.max(0, detail)) / 100;
  return { radius: 0.018 - 0.012 * d, eps: Math.max(1e-4, 1.2e-3 * (1 - d)), shift, soft };
}
