// Génération de code à partir du document : HTML + CSS, Bootstrap 5 ou Tailwind CSS.
import { iconSvg } from '../shared/icons.js';
import { gradOf, rgba } from './engine.js';
import { childrenOf } from './layout.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const px = (n) => `${Math.round(n * 100) / 100}px`;
const num = (n) => String(Math.round(n * 100) / 100);

function gradCss(g) {
  const stops = [...g.stops].sort((a, b) => a.p - b.p).map((s) => `${rgba(s.c, s.a ?? 1)} ${Math.round(s.p * 100)}%`).join(', ');
  return g.type === 'radial' ? `radial-gradient(circle, ${stops})` : `linear-gradient(${(g.angle + 90) % 360}deg, ${stops})`;
}
const flexAlign = { start: 'flex-start', center: 'center', end: 'flex-end', stretch: 'stretch' };
const flexJust = { start: 'flex-start', center: 'center', end: 'flex-end', between: 'space-between' };

/** Propriétés CSS d'un calque (objet ordonné). */
function cssOf(L, par, doc) {
  const s = {};
  const inFlex = par && par.layout;
  if (inFlex) s.flex = 'none';
  else { s.position = 'absolute'; s.left = px(L.x - (par ? par.x : 0)); s.top = px(L.y - (par ? par.y : 0)); }
  const hugFrame = L.frame && L.layout && L.layout.fit !== 'fixed';
  if (L.type === 'text') {
    if (!L.autoW) s.width = px(L.w);
    else s['white-space'] = 'nowrap';
  } else if (!hugFrame) { s.width = px(L.w); s.height = px(L.h); }
  if (L.rot) s.transform = `rotate(${num(L.rot)}deg)`;
  if (L.opacity < 1) s.opacity = num(L.opacity);
  if (L.blend && L.blend !== 'source-over') s['mix-blend-mode'] = L.blend;
  if (L.type === 'shape') {
    const g = gradOf(L), fa = L.fillA ?? 1;
    if (L.kind !== 'line') {
      if (g) s.background = gradCss(g); else if (L.fill) s['background-color'] = fa < 1 ? rgba(L.fill, fa) : L.fill;
    } else s['background-color'] = L.stroke || '#111827';
    if (L.kind === 'ellipse') s['border-radius'] = '50%';
    else if (L.kind === 'rounded') s['border-radius'] = px(Math.min(L.w, L.h) * 0.22);
    else if (L.kind === 'line') s['border-radius'] = px(L.h / 2);
    else if (L.radius) s['border-radius'] = px(L.radius);
    if (L.kind !== 'line' && L.strokeW > 0 && L.stroke) s.border = `${px(L.strokeW)} solid ${L.stroke}`;
    if (L.sh) s['box-shadow'] = `0 ${px(L.sh / 3)} ${px(L.sh)} rgba(9,45,34,.22)`;
    s['box-sizing'] = 'border-box';
    if (L.frame && L.layout) {
      const l = L.layout;
      s.display = 'flex'; s['flex-direction'] = l.dir === 'row' ? 'row' : 'column'; s.gap = px(l.gap || 0); s.padding = px(l.pad || 0);
      s['align-items'] = flexAlign[l.align] || 'flex-start'; s['justify-content'] = flexJust[l.justify] || 'flex-start';
      if (l.fit !== 'fixed') { delete s.width; delete s.height; }
    }
  } else if (L.type === 'text') {
    s['font-family'] = `"${L.font}", sans-serif`; s['font-size'] = px(L.size); s['font-weight'] = String(L.weight);
    if (L.italic) s['font-style'] = 'italic';
    s['line-height'] = num(L.lh); s['text-align'] = L.align; s.margin = '0';
    if (!L.autoW) s['white-space'] = 'pre-wrap';
    if (L.grad) { s.background = gradCss(L.grad); s['-webkit-background-clip'] = 'text'; s['background-clip'] = 'text'; s.color = 'transparent'; } else s.color = L.color;
    if (L.bg) s['background-color'] = L.bg;
    if (L.shadow) s['text-shadow'] = `0 ${px(L.size * 0.06)} ${px(L.size * 0.18)} rgba(0,0,0,.35)`;
    if (L.strokeW > 0 && L.stroke) s['-webkit-text-stroke'] = `${px(L.strokeW)} ${L.stroke}`;
  } else if (L.type === 'image') {
    s['object-fit'] = 'cover';
    if (L.radius) s['border-radius'] = px(L.radius);
    if (L.clip === 'ellipse') s['border-radius'] = '50%';
    const a = L.adj || {}, f = [];
    if (a.brightness) f.push(`brightness(${num(1 + a.brightness / 100)})`);
    if (a.contrast) f.push(`contrast(${num(1 + a.contrast / 100)})`);
    if (a.saturation) f.push(`saturate(${num(1 + a.saturation / 100)})`);
    if (a.gray) f.push(`grayscale(${num(a.gray / 100)})`);
    if (a.sepia) f.push(`sepia(${num(a.sepia / 100)})`);
    if (f.length) s.filter = f.join(' ');
  }
  return s;
}

const POLY = {
  triangle: () => '50,0 100,100 0,100',
  diamond: () => '50,0 100,50 50,100 0,50',
  star: () => Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.42 : 1; return `${num(50 + Math.cos(a) * r * 50)},${num(50 + Math.sin(a) * r * 50)}`; }).join(' '),
};

/** Construit l'arbre d'éléments. */
function build(doc, assets, opts) {
  const used = new Set(), images = [];
  const visible = (L) => !L.hidden;
  function node(L, par) {
    const css = cssOf(L, par, doc), n = { css, tag: 'div', attrs: {}, html: '', kids: [], layer: L };
    if (L.name && !L.frame) n.attrs['aria-label'] = L.name;
    if (L.type === 'text') {
      n.tag = L.tag || 'p'; n.html = esc(L.text).replace(/\n/g, '<br>'); used.add(L.font);
    } else if (L.type === 'image') {
      n.tag = 'img'; const a = assets[L.src];
      let src = `images/image-${images.length + 1}.jpg`;
      if (a && opts.embed) { try { src = a.canvas.toDataURL('image/jpeg', 0.85); } catch { /* image protégée */ } }
      else if (a) images.push({ name: src, asset: a });
      n.attrs.src = src; n.attrs.alt = L.name || '';
    } else if (L.type === 'icon') {
      n.tag = 'span'; n.html = iconSvg(L.name, L.color, L.sw).replace(/width="240" height="240"/, 'width="100%" height="100%"'); n.css.display = 'block';
    } else if (L.type === 'path') {
      n.tag = 'span'; n.css.display = 'block';
      n.html = `<svg viewBox="0 0 ${num(L.ow)} ${num(L.oh)}" width="100%" height="100%" preserveAspectRatio="none" fill="none"><polyline points="${L.pts.map((p) => `${num(p[0])},${num(p[1])}`).join(' ')}" stroke="${L.color}" stroke-width="${num(L.width)}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    } else if (L.type === 'shape') {
      if (POLY[L.kind]) { n.html = `<svg viewBox="0 0 100 100" width="100%" height="100%" preserveAspectRatio="none"><polygon points="${POLY[L.kind]()}" fill="${L.fill || 'none'}"/></svg>`; delete n.css['background-color']; delete n.css.background; }
      else if (L.kind === 'heart') { n.html = `<svg viewBox="0 0 100 100" width="100%" height="100%" preserveAspectRatio="none"><path d="M50 95C5 62 -5 28 25 14c14-6 25 2 25 16 0-14 11-22 25-16 30 14 20 48-25 81Z" fill="${L.fill || 'none'}"/></svg>`; delete n.css['background-color']; delete n.css.background; }
      if (L.frame) {
        if (L.tag) n.tag = L.tag;
        if (L.tag === 'input') {
          const t = childrenOf(doc, L.id).find((c) => c.type === 'text');
          n.tag = 'input'; n.attrs.type = 'text'; if (t) { n.attrs.placeholder = t.text; n.css.color = t.color; n.css['font-family'] = `"${t.font}", sans-serif`; n.css['font-size'] = px(t.size); used.add(t.font); }
          n.css['padding-left'] = px(t ? t.x - L.x : 12); n.css.outline = 'none';
          return n;
        }
        if (L.tag === 'button' || L.tag === 'a') { n.css.cursor = 'pointer'; if (L.tag === 'button') n.css.border = n.css.border || '0'; else n.css['text-decoration'] = 'none'; if (L.tag === 'a') n.attrs.href = '#'; }
        const frameForKids = L;
        for (const c of childrenOf(doc, L.id).filter(visible)) n.kids.push(node(c, frameForKids));
      }
    }
    return n;
  }
  const ids = new Set(doc.layers.map((l) => l.id));
  const roots = doc.layers.filter((l) => visible(l) && (!l.parent || !ids.has(l.parent)));
  const bg = doc.bgGrad ? { background: gradCss(doc.bgGrad) } : doc.bg ? { 'background-color': doc.bg } : {};
  const page = { css: { position: 'relative', width: px(doc.w), 'max-width': '100%', 'min-height': px(doc.h), margin: '0 auto', overflow: 'hidden', ...bg }, tag: 'main', attrs: {}, html: '', kids: roots.map((r) => node(r, null)), page: true };
  return { page, used, images };
}

// ---------- Rendu pour chaque cadre technique ----------
const BS_SP = { 4: 1, 8: 2, 16: 3, 24: 4, 48: 5 };
function bootstrap(css) {
  const cls = [], style = {};
  for (const [k, v] of Object.entries(css)) {
    const p = parseFloat(v);
    if (k === 'position') cls.push(v === 'absolute' ? 'position-absolute' : 'position-relative');
    else if (k === 'display' && v === 'flex') cls.push('d-flex');
    else if (k === 'display' && v === 'block') cls.push('d-block');
    else if (k === 'flex-direction') cls.push(v === 'row' ? 'flex-row' : 'flex-column');
    else if (k === 'flex' && v === 'none') cls.push('flex-shrink-0', 'flex-grow-0');
    else if (k === 'gap' && BS_SP[p]) cls.push(`gap-${BS_SP[p]}`);
    else if (k === 'padding' && BS_SP[p]) cls.push(`p-${BS_SP[p]}`);
    else if (k === 'padding' && p === 0) cls.push('p-0');
    else if (k === 'margin' && p === 0) cls.push('m-0');
    else if (k === 'align-items') cls.push({ 'flex-start': 'align-items-start', center: 'align-items-center', 'flex-end': 'align-items-end', stretch: 'align-items-stretch' }[v]);
    else if (k === 'justify-content') cls.push({ 'flex-start': 'justify-content-start', center: 'justify-content-center', 'flex-end': 'justify-content-end', 'space-between': 'justify-content-between' }[v]);
    else if (k === 'text-align') cls.push({ left: 'text-start', center: 'text-center', right: 'text-end' }[v]);
    else if (k === 'font-weight' && v === '700') cls.push('fw-bold');
    else if (k === 'font-weight' && v === '400') cls.push('fw-normal');
    else if (k === 'font-style' && v === 'italic') cls.push('fst-italic');
    else if (k === 'border-radius' && v === '50%') cls.push('rounded-circle');
    else if (k === 'overflow' && v === 'hidden') cls.push('overflow-hidden');
    else if (k === 'white-space' && v === 'nowrap') cls.push('text-nowrap');
    else if (k === 'max-width' && v === '100%') cls.push('mw-100');
    else style[k] = v;
  }
  return { cls: cls.filter(Boolean), style };
}
const tw = (s) => String(s).replace(/\s+/g, '_');
function tailwind(css) {
  const cls = [];
  for (const [k, v] of Object.entries(css)) {
    const px_ = /^-?[\d.]+px$/.test(v);
    if (k === 'position') cls.push(v);
    else if (k === 'display' && v === 'flex') cls.push('flex');
    else if (k === 'display' && v === 'block') cls.push('block');
    else if (k === 'flex-direction') cls.push(v === 'row' ? 'flex-row' : 'flex-col');
    else if (k === 'flex' && v === 'none') cls.push('flex-none');
    else if (k === 'left' || k === 'top') cls.push(`${k}-[${v}]`);
    else if (k === 'width') cls.push(`w-[${v}]`);
    else if (k === 'height') cls.push(`h-[${v}]`);
    else if (k === 'min-height') cls.push(`min-h-[${v}]`);
    else if (k === 'max-width' && v === '100%') cls.push('max-w-full');
    else if (k === 'gap') cls.push(`gap-[${v}]`);
    else if (k === 'padding' && px_) cls.push(`p-[${v}]`);
    else if (k === 'margin' && v === '0') cls.push('m-0');
    else if (k === 'margin' && v === '0 auto') cls.push('mx-auto');
    else if (k === 'align-items') cls.push({ 'flex-start': 'items-start', center: 'items-center', 'flex-end': 'items-end', stretch: 'items-stretch' }[v]);
    else if (k === 'justify-content') cls.push({ 'flex-start': 'justify-start', center: 'justify-center', 'flex-end': 'justify-end', 'space-between': 'justify-between' }[v]);
    else if (k === 'background-color') cls.push(`bg-[${tw(v)}]`);
    else if (k === 'color' && v !== 'transparent') cls.push(`text-[${tw(v)}]`);
    else if (k === 'font-size') cls.push(`text-[${v}]`);
    else if (k === 'font-weight') cls.push(`font-[${v}]`);
    else if (k === 'font-style' && v === 'italic') cls.push('italic');
    else if (k === 'text-align') cls.push(`text-${v}`);
    else if (k === 'line-height') cls.push(`leading-[${v}]`);
    else if (k === 'border-radius') cls.push(v === '50%' ? 'rounded-full' : `rounded-[${v}]`);
    else if (k === 'opacity') cls.push(`opacity-[${v}]`);
    else if (k === 'overflow' && v === 'hidden') cls.push('overflow-hidden');
    else if (k === 'white-space') cls.push(v === 'nowrap' ? 'whitespace-nowrap' : 'whitespace-pre-wrap');
    else if (k === 'object-fit') cls.push('object-cover');
    else if (k === 'box-sizing') cls.push('box-border');
    else if (k === 'cursor' && v === 'pointer') cls.push('cursor-pointer');
    else if (k === 'font-family') cls.push(`font-[${tw(v.replace(/"/g, "'"))}]`);
    else cls.push(`[${k}:${tw(v)}]`);
  }
  return cls;
}

const indent = (n) => '  '.repeat(n);
const VOID = new Set(['img', 'input']);
function attrStr(a) { return Object.entries(a).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => ` ${k}="${esc(v)}"`).join(''); }

export function generate(doc, assets, mode = 'css', opts = {}) {
  const { page, used, images } = build(doc, assets, opts);
  const rules = []; let n = 0;
  const open = (el, depth) => {
    const a = { ...el.attrs }; let style = '';
    const cssText = (o) => Object.entries(o).map(([k, v]) => `${k}: ${v}`).join('; ');
    if (mode === 'css') {
      const name = el.page ? 'page' : `${(el.layer && el.layer.name ? el.layer.name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : el.tag)}-${++n}`;
      a.class = name; rules.push(`.${name} {\n${Object.entries(el.css).map(([k, v]) => `  ${k}: ${v};`).join('\n')}\n}`);
    } else if (mode === 'bootstrap') {
      const b = bootstrap(el.css); const c = [...b.cls]; if (el.tag === 'button') c.unshift('btn'); a.class = c.join(' ') || undefined; style = cssText(b.style);
      if (el.tag === 'p') c.push('m-0');
      a.class = [...new Set(c)].join(' ') || undefined;
    } else { a.class = tailwind(el.css).join(' '); }
    if (style) a.style = style;
    return `${indent(depth)}<${el.tag}${attrStr(a)}>`;
  };
  const render = (el, depth) => {
    const o = open(el, depth);
    if (VOID.has(el.tag)) return o.replace(/>$/, ' />');
    if (!el.kids.length) return `${o}${el.html}</${el.tag}>`;
    return `${o}\n${el.kids.map((k) => render(k, depth + 1)).join('\n')}\n${indent(depth)}</${el.tag}>`;
  };
  const body = render(page, 2);
  const fams = [...used].filter(Boolean).map((f) => `family=${f.replace(/ /g, '+')}:wght@400;700;800`).join('&');
  const fontLink = fams ? `  <link rel="preconnect" href="https://fonts.googleapis.com">\n  <link href="https://fonts.googleapis.com/css2?${fams}&display=swap" rel="stylesheet">\n` : '';
  let head = '', foot = '';
  if (mode === 'css') head = `  <style>\n    *, *::before, *::after { box-sizing: border-box; }\n    body { margin: 0; }\n${rules.map((r) => r.split('\n').map((l) => `    ${l}`).join('\n')).join('\n')}\n  </style>\n`;
  else if (mode === 'bootstrap') {
    head = '  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">\n';
    foot = '  <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>\n';
  } else head = '  <script src="https://cdn.tailwindcss.com"></script>\n';
  const title = esc(opts.title || 'Maquette');
  const html = `<!doctype html>\n<html lang="fr">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>${title}</title>\n${fontLink}${head}</head>\n<body>\n${body}\n${foot}</body>\n</html>\n`;
  return { html, images };
}

/** CSS d'un seul calque, pour le panneau d'inspection. */
export function cssFor(doc, L) {
  const par = L.parent ? doc.layers.find((l) => l.id === L.parent) : null;
  const s = cssOf(L, par, doc);
  return Object.entries(s).map(([k, v]) => `${k}: ${v};`).join('\n');
}
