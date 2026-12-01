// Traitement d'image pur (sans DOM) : détection du document, redressement, filtres.
// Les images sont des objets { data: Uint8ClampedArray (RGBA), width, height }.

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Coins par défaut : léger retrait sur les bords. Ordre : haut-gauche, haut-droit, bas-droit, bas-gauche. */
export function defaultCorners(w, h, inset = 0.03) {
  const dx = w * inset, dy = h * inset;
  return [{ x: dx, y: dy }, { x: w - dx, y: dy }, { x: w - dx, y: h - dy }, { x: dx, y: h - dy }];
}
export const fullCorners = (w, h) => defaultCorners(w, h, 0);

export function toGray({ data, width, height }) {
  const g = new Uint8ClampedArray(width * height);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (data[j] * 77 + data[j + 1] * 150 + data[j + 2] * 29) >> 8;
  return g;
}

function otsu(gray) {
  const hist = new Array(256).fill(0);
  for (const v of gray) hist[v]++;
  const total = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, thr = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) { best = between; thr = t; }
  }
  return thr;
}

/**
 * Détection simple d'une feuille claire sur un fond plus sombre.
 * Travaille sur une version réduite ; renvoie 4 coins dans les coordonnées d'origine, ou null.
 */
export function detectDocument(img) {
  const { width: W, height: H } = img;
  const scale = Math.min(1, 220 / Math.max(W, H));
  const w = Math.max(8, Math.round(W * scale)), h = Math.max(8, Math.round(H * scale));
  // Réduction par moyenne de blocs
  const full = toGray(img);
  const g = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor((y * H) / h), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * H) / h));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor((x * W) / w), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * W) / w));
      let s = 0, n = 0;
      for (let yy = y0; yy < y1; yy += 2) for (let xx = x0; xx < x1; xx += 2) { s += full[yy * W + xx]; n++; }
      g[y * w + x] = s / n;
    }
  }
  const thr = otsu(g);
  // Plus grande zone claire connexe (4-voisinage)
  const label = new Int32Array(w * h).fill(-1);
  let bestId = -1, bestSize = 0, id = 0;
  const stack = new Int32Array(w * h);
  for (let start = 0; start < w * h; start++) {
    if (g[start] <= thr || label[start] !== -1) continue;
    let sp = 0, size = 0;
    stack[sp++] = start;
    label[start] = id;
    while (sp) {
      const p = stack[--sp];
      size++;
      const x = p % w, y = (p - x) / w;
      const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
      for (const q of nb) {
        if (q >= 0 && label[q] === -1 && g[q] > thr) { label[q] = id; stack[sp++] = q; }
      }
    }
    if (size > bestSize) { bestSize = size; bestId = id; }
    id++;
  }
  const ratio = bestSize / (w * h);
  if (bestId < 0 || ratio < 0.12 || ratio > 0.97) return null;
  // Coins = points extrêmes selon x+y et x-y
  let tl, tr, br, bl;
  let mnS = Infinity, mxS = -Infinity, mnD = Infinity, mxD = -Infinity;
  for (let p = 0; p < w * h; p++) {
    if (label[p] !== bestId) continue;
    const x = p % w, y = (p - x) / w;
    const s = x + y, d = x - y;
    if (s < mnS) { mnS = s; tl = { x, y }; }
    if (s > mxS) { mxS = s; br = { x, y }; }
    if (d > mxD) { mxD = d; tr = { x, y }; }
    if (d < mnD) { mnD = d; bl = { x, y }; }
  }
  const k = W / w, kk = H / h;
  const corners = [tl, tr, br, bl].map((c) => ({ x: clamp((c.x + 0.5) * k, 0, W), y: clamp((c.y + 0.5) * kk, 0, H) }));
  // Rejet si le quadrilatère est dégénéré
  const minSide = Math.min(dist(corners[0], corners[1]), dist(corners[1], corners[2]), dist(corners[2], corners[3]), dist(corners[3], corners[0]));
  if (minSide < Math.min(W, H) * 0.15) return null;
  return corners;
}

/** Taille de sortie du document redressé, plafonnée à maxSide pixels. */
export function outputSize(c, maxSide = 2200) {
  let w = Math.max(dist(c[0], c[1]), dist(c[3], c[2]));
  let h = Math.max(dist(c[0], c[3]), dist(c[1], c[2]));
  const s = Math.min(1, maxSide / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)) };
}

/** Résout l'homographie qui envoie le rectangle de sortie (w×h) vers le quadrilatère source. */
export function homography(w, h, quad) {
  const from = [[0, 0], [w, 0], [w, h], [0, h]];
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [u, v] = from[i];
    const { x, y } = quad[i];
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]); b.push(x);
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y]); b.push(y);
  }
  // Élimination de Gauss avec pivot partiel
  const n = 8;
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
    [A[col], A[piv]] = [A[piv], A[col]];
    [b[col], b[piv]] = [b[piv], b[col]];
    const d = A[col][col] || 1e-12;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = A[r][col] / d;
      if (!f) continue;
      for (let c = col; c < n; c++) A[r][c] -= f * A[col][c];
      b[r] -= f * b[col];
    }
  }
  return b.map((v, i) => v / A[i][i]);
}

/** Redresse le quadrilatère `quad` de l'image source en un rectangle (interpolation bilinéaire). */
export function warpPerspective(src, quad, maxSide = 2200) {
  const { width: ow, height: oh } = outputSize(quad, maxSide);
  const [a, b, c, d, e, f, g, h] = homography(ow, oh, quad);
  const out = new Uint8ClampedArray(ow * oh * 4);
  const S = src.data, SW = src.width, SH = src.height;
  let o = 0;
  for (let v = 0; v < oh; v++) {
    for (let u = 0; u < ow; u++, o += 4) {
      const den = g * u + h * v + 1;
      let x = (a * u + b * v + c) / den;
      let y = (d * u + e * v + f) / den;
      x = clamp(x, 0, SW - 1.001);
      y = clamp(y, 0, SH - 1.001);
      const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0;
      const i00 = (y0 * SW + x0) * 4, i10 = i00 + 4, i01 = i00 + SW * 4, i11 = i01 + 4;
      for (let k = 0; k < 3; k++) {
        const top = S[i00 + k] + (S[i10 + k] - S[i00 + k]) * fx;
        const bot = S[i01 + k] + (S[i11 + k] - S[i01 + k]) * fx;
        out[o + k] = top + (bot - top) * fy;
      }
      out[o + 3] = 255;
    }
  }
  return { data: out, width: ow, height: oh };
}

/** Estimation du fond (papier) : réduction, dilatation (max), puis lecture bilinéaire. */
function paperBackground(gray, w, h) {
  const f = Math.max(8, Math.round(Math.max(w, h) / 60));
  const sw = Math.ceil(w / f), sh = Math.ceil(h / f);
  let small = new Float32Array(sw * sh);
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      let s = 0, n = 0;
      for (let yy = y * f; yy < Math.min(h, (y + 1) * f); yy += 2) {
        for (let xx = x * f; xx < Math.min(w, (x + 1) * f); xx += 2) { s += gray[yy * w + xx]; n++; }
      }
      small[y * sw + x] = n ? s / n : 255;
    }
  }
  for (let pass = 0; pass < 2; pass++) {
    const nxt = new Float32Array(sw * sh);
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        let m = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = clamp(x + dx, 0, sw - 1), yy = clamp(y + dy, 0, sh - 1);
          const v = small[yy * sw + xx];
          if (v > m) m = v;
        }
        nxt[y * sw + x] = m;
      }
    }
    small = nxt;
  }
  return (x, y) => {
    const fx = clamp(x / f - 0.5, 0, sw - 1), fy = clamp(y / f - 0.5, 0, sh - 1);
    const x0 = fx | 0, y0 = fy | 0, x1 = Math.min(x0 + 1, sw - 1), y1 = Math.min(y0 + 1, sh - 1);
    const ax = fx - x0, ay = fy - y0;
    const top = small[y0 * sw + x0] * (1 - ax) + small[y0 * sw + x1] * ax;
    const bot = small[y1 * sw + x0] * (1 - ax) + small[y1 * sw + x1] * ax;
    return top * (1 - ay) + bot * ay;
  };
}

/** Applique un filtre sur place : 'document' | 'nb' | 'couleur' | 'original'. */
export function applyFilter(img, mode) {
  const { data: d, width: w, height: h } = img;
  if (mode === 'original') return img;
  if (mode === 'couleur') {
    const gray = toGray(img);
    const hist = new Array(256).fill(0);
    for (const v of gray) hist[v]++;
    const n = gray.length;
    let lo = 0, hi = 255, acc = 0;
    for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc > n * 0.01) { lo = i; break; } }
    acc = 0;
    for (let i = 255; i >= 0; i--) { acc += hist[i]; if (acc > n * 0.02) { hi = i; break; } }
    const span = Math.max(30, hi - lo);
    for (let j = 0; j < d.length; j += 4) {
      for (let k = 0; k < 3; k++) d[j + k] = ((d[j + k] - lo) * 255) / span;
    }
    return img;
  }
  // 'document' et 'nb' : suppression des ombres puis niveaux
  const gray = toGray(img);
  const bg = paperBackground(gray, w, h);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      const norm = (gray[i] * 255) / Math.max(bg(x, y), 1);
      let v;
      if (mode === 'nb') v = norm < 150 ? 0 : norm > 185 ? 255 : ((norm - 150) * 255) / 35;
      else v = ((norm - 75) * 255) / (235 - 75);
      v = clamp(v, 0, 255);
      const j = i * 4;
      d[j] = d[j + 1] = d[j + 2] = v;
    }
  }
  return img;
}

/** Rotation de 90° d'une image et de ses coins. dir = 1 (horaire) ou -1 (anti-horaire). */
export function rotate90(img, corners, dir) {
  const { data: s, width: W, height: H } = img;
  const out = new Uint8ClampedArray(s.length);
  const nw = H, nh = W;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const [nx, ny] = dir === 1 ? [H - 1 - y, x] : [y, W - 1 - x];
      const si = (y * W + x) * 4, di = (ny * nw + nx) * 4;
      out[di] = s[si]; out[di + 1] = s[si + 1]; out[di + 2] = s[si + 2]; out[di + 3] = s[si + 3];
    }
  }
  const m = dir === 1 ? (p) => ({ x: H - p.y, y: p.x }) : (p) => ({ x: p.y, y: W - p.x });
  const [tl, tr, br, bl] = corners.map(m);
  // Réordonner pour garder haut-gauche, haut-droit, bas-droit, bas-gauche
  const nc = dir === 1 ? [bl, tl, tr, br] : [tr, br, bl, tl];
  return { img: { data: out, width: nw, height: nh }, corners: nc };
}
