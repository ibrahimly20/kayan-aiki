// Jeu d'icônes du site : SVG au trait (24 × 24, contour 1,75), couleur héritée du texte.
// Usage en JS : icon('camera')   ·   en HTML : <span data-icon="camera"></span> puis hydrateIcons()

const P = {
  receipt: '<path d="M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4L6 21z"/><path d="M9.5 8h5M9.5 11.5h5M9.5 15h3"/>',
  frame: '<path d="M7 3v18M17 3v18M3 7h18M3 17h18"/>',
  code: '<path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>',
  component: '<path d="M12 3l3 3-3 3-3-3zM6 9l3 3-3 3-3-3zM18 9l3 3-3 3-3-3zM12 15l3 3-3 3-3-3z"/>',
  pen: '<path d="M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10zM13.5 7.5l3 3"/>',
  scan: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><path d="M7.5 12h9"/>',
  idcard: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16.2c.6-1.4 1.8-2.1 3.2-2.1s2.6.7 3.2 2.1M14.5 10h4M14.5 13.5h3"/>',
  compress: '<path d="M4 14h6v6M20 10h-6V4M14 10l6.5-6.5M3.5 20.5 10 14"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 16.5h4"/>',
  video: '<rect x="2.5" y="6" width="13.5" height="12" rx="2"/><path d="m16 10.2 5.5-3v9.6l-5.5-3"/>',
  camera: '<path d="M4.5 8H7l1.8-2.6h6.4L17 8h2.5A1.5 1.5 0 0 1 21 9.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5v-9A1.5 1.5 0 0 1 4.5 8z"/><circle cx="12" cy="13.5" r="3.4"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9.5" r="1.6"/><path d="m21 15.5-4.8-4.8L5.5 20"/>',
  upload: '<path d="M12 15.5V4M7.5 8.5 12 4l4.5 4.5M4.5 15v3.5A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5V15"/>',
  download: '<path d="M12 4v11.5M7.5 11 12 15.5l4.5-4.5M4.5 15v3.5A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5V15"/>',
  share: '<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="m8.2 10.8 7.6-4.1M8.2 13.2l7.6 4.1"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8.3 12.3 2.6 2.6 4.8-5.2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.8v.1"/>',
  alert: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17v.1"/>',
  chevronRight: '<path d="m9.5 6 6 6-6 6"/>',
  chevronLeft: '<path d="m14.5 6-6 6 6 6"/>',
  arrowUp: '<path d="M12 19V5.5M6.5 11 12 5.5l5.5 5.5"/>',
  arrowDown: '<path d="M12 5v13.5M6.5 13l5.5 5.5 5.5-5.5"/>',
  pencil: '<path d="M4 20h4L19.3 8.7a2.1 2.1 0 0 0-3-3L5 17z"/><path d="m14.5 7.5 3 3"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12.5A1.5 1.5 0 0 0 8.5 21h7a1.5 1.5 0 0 0 1.5-1.5L18 7M9 7V4.5h6V7"/>',
  rotateLeft: '<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.6"/><path d="M4 4v4.6h4.6"/>',
  rotateRight: '<path d="M20 12a8 8 0 1 1-2.4-5.7L20 8.6"/><path d="M20 4v4.6h-4.6"/>',
  maximize: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  wand: '<path d="m4 20 11-11M14 4v2M18.5 5.5 17 7M20 10h-2M12.5 7.5l4 4"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  message: '<path d="M20.5 11.6a8.4 8.4 0 0 1-12.4 7.4L3.5 20.5 5 16.1a8.4 8.4 0 1 1 15.5-4.5z"/>',
  signal: '<path d="M4 20v-3M9 20v-6.5M14 20V10M19 20V5.5"/>',
  pin: '<path d="M12 21s6.5-5.6 6.5-11a6.5 6.5 0 0 0-13 0c0 5.4 6.5 11 6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.2-3.5 4-5.2 7.5-5.2s6.3 1.7 7.5 5.2"/>',
  card: '<rect x="2.5" y="5.5" width="19" height="13" rx="2"/><path d="M2.5 10h19M6.5 15h3"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
  studio: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 15.5l4.5-4.5 4 4 3-3 6.5 6.5"/><circle cx="15.5" cy="8.5" r="1.6"/>',
  type: '<path d="M5 6.5V5h14v1.5M12 5v14M9 19h6"/>',
  square: '<rect x="4.5" y="4.5" width="15" height="15" rx="2"/>',
  circle: '<circle cx="12" cy="12" r="8"/>',
  triangle: '<path d="M12 4.5l8.5 15h-17z"/>',
  star: '<path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  undo: '<path d="M9 8L4.5 12.5 9 17"/><path d="M5 12.5h9.5a5 5 0 0 1 0 10H12" transform="translate(0 -5)"/>',
  redo: '<path d="M15 8l4.5 4.5L15 17"/><path d="M19 12.5H9.5a5 5 0 0 0 0 10H12" transform="translate(0 -5)"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  eyeOff: '<path d="M4 4l16 16M9.9 6A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.9 3.6M6.3 7.8A16 16 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 3.8-.9"/><path d="M10 10.2a2.8 2.8 0 0 0 3.8 3.8"/>',
  unlock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8.5 11V8a3.5 3.5 0 0 1 6.8-1.2"/>',
  layers: '<path d="M12 4l9 5-9 5-9-5z"/><path d="M3 13.5l9 5 9-5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  crop: '<path d="M7 3v14h14M3 7h14v14"/>',
  flip: '<path d="M12 3v18"/><path d="M8 7L3.5 17H8zM16 7l4.5 10H16z"/>',
  alignL: '<path d="M4 4v16"/><rect x="7" y="6.5" width="12" height="4" rx="1"/><rect x="7" y="13.5" width="7" height="4" rx="1"/>',
  alignC: '<path d="M12 3v18"/><rect x="5" y="6.5" width="14" height="4" rx="1"/><rect x="8" y="13.5" width="8" height="4" rx="1"/>',
  alignR: '<path d="M20 4v16"/><rect x="5" y="6.5" width="12" height="4" rx="1"/><rect x="10" y="13.5" width="7" height="4" rx="1"/>',
  alignT: '<path d="M4 4h16"/><rect x="6.5" y="7" width="4" height="12" rx="1"/><rect x="13.5" y="7" width="4" height="7" rx="1"/>',
  alignM: '<path d="M3 12h18"/><rect x="6.5" y="5" width="4" height="14" rx="1"/><rect x="13.5" y="8" width="4" height="8" rx="1"/>',
  alignB: '<path d="M4 20h16"/><rect x="6.5" y="5" width="4" height="12" rx="1"/><rect x="13.5" y="10" width="4" height="7" rx="1"/>',
  textL: '<path d="M4 6.5h16M4 11h10M4 15.5h16M4 20h10"/>',
  textC: '<path d="M4 6.5h16M7 11h10M4 15.5h16M7 20h10"/>',
  textR: '<path d="M4 6.5h16M10 11h10M4 15.5h16M10 20h10"/>',
  front: '<rect x="3.5" y="3.5" width="11" height="11" rx="1.5"/><rect x="9.5" y="9.5" width="11" height="11" rx="1.5" fill="currentColor"/>',
  back: '<rect x="3.5" y="3.5" width="11" height="11" rx="1.5" fill="currentColor"/><rect x="9.5" y="9.5" width="11" height="11" rx="1.5"/>',
  bucket: '<path d="M6 12.5l6.5-7 7 7-6.5 6.5a2 2 0 0 1-2.8 0L6 15.3a2 2 0 0 1 0-2.8z"/><path d="M12.5 5.5L10 3M4.5 14h14.5"/><path d="M20 15.5c1.2 1.6 1.7 2.7 1.7 3.5a1.7 1.7 0 0 1-3.4 0c0-.8.5-1.9 1.7-3.5z"/>',
  gradient: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M7 17L17 7M7 12.5l5-5M12 17.5l5-5"/>',
  marquee: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M12 4h4M20 8V5.5M20 12v4M20 18.5A1.5 1.5 0 0 1 18.5 20H16M12 20H8M4 16v-4M4 18.5V16" stroke-dasharray="2 2.6"/>',
  lasso: '<path d="M12 4C7 4 3.5 6.5 3.5 10s3.5 6 8.5 6 8.5-2.5 8.5-6S17 4 12 4z"/><path d="M9 16c-1 1.8-1.5 3-3 3.5"/>',
  mask: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><circle cx="12" cy="12" r="4.5"/>',
  cursor: '<path d="M6 3.5l12 7.2-5.2 1.3L10.5 17.5z"/>',
  brush: '<path d="M4 20c3.5 0 4.5-1.8 4.5-3.3a2.6 2.6 0 0 1 2.6-2.6 2.6 2.6 0 0 1 2.6 2.6C13.7 18.4 12 20 4 20z"/><path d="M13.5 13.5L20 5l-1-1-8.5 6.5"/>',
  grid: '<path d="M4 4h16v16H4zM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16"/>',
  sliders: '<path d="M5 4v16M12 4v16M19 4v16"/><circle cx="5" cy="9" r="2" fill="var(--paper,#fff)"/><circle cx="12" cy="15" r="2" fill="var(--paper,#fff)"/><circle cx="19" cy="8" r="2" fill="var(--paper,#fff)"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5z"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
  bag: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
  tag: '<path d="M3.5 12.5V4.5h8l9 9-8 8z"/><circle cx="8" cy="9" r="1.4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
};

export function icon(name, cls = '') {
  const body = P[name];
  if (!body) return '';
  return `<svg class="ic${cls ? ` ${cls}` : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}

/** Remplace chaque <span data-icon="nom"> par l'icône correspondante. */
export function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => {
    if (el.dataset.hydrated) return;
    el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon, el.dataset.iconClass || ''));
    el.dataset.hydrated = '1';
  });
}

export const ICON_NAMES = Object.keys(P);
/** SVG autonome (utilisé par l'éditeur pour dessiner une icône colorée sur un canevas). */
export function iconSvg(name, color = '#000', sw = 1.75) {
  const body = P[name] || '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}
