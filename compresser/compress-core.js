// Calculs purs de l'outil de compression (testables sans navigateur).

/** Niveaux de compression PDF essayés dans l'ordre, du plus fidèle au plus léger. */
export function pdfLevels(target) {
  const all = [
    { label: 'haute qualité', dpi: 150, quality: 0.8 },
    { label: 'qualité standard', dpi: 120, quality: 0.68 },
    { label: 'compression forte', dpi: 100, quality: 0.55 },
    { label: 'compression maximale', dpi: 80, quality: 0.45 },
    { label: 'compression extrême', dpi: 65, quality: 0.38 },
  ];
  if (target === 'quality') return [all[0]];
  if (target === 'max') return [all[4]];
  const mb = Number(target);
  // Pour un objectif strict, inutile de commencer par la meilleure qualité
  if (mb > 0 && mb <= 0.5) return all.slice(2);
  if (mb > 0 && mb <= 1) return all.slice(1);
  return all;
}

/** Dimensions paires (exigées par les encodeurs) avec une hauteur maximale. Jamais d'agrandissement. */
export function evenSize(w, h, maxH) {
  // maxH s'applique au petit côté (480p = 480 px sur le petit côté, comme les téléphones)
  const short = Math.min(w, h);
  const s = Math.min(1, maxH / short);
  const even = (n) => Math.max(2, Math.round((n * s) / 2) * 2);
  return { width: even(w), height: even(h) };
}

/** Débit vidéo (bit/s) selon la résolution, plafonné pour tenir sous une taille cible. */
export function videoBitrate({ height, duration, targetMB }) {
  const short = height;
  const byRes = short <= 360 ? 600_000 : short <= 480 ? 1_000_000 : 2_200_000;
  if (!targetMB || !duration) return byRes;
  const audio = 64_000;
  const budget = ((targetMB * 1024 * 1024 * 8 * 0.9) / duration) - audio; // 10 % de marge
  return Math.max(150_000, Math.min(byRes, Math.floor(budget)));
}
