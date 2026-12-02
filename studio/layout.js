// Cadres, mise en page automatique et composants (façon Figma).
// Un cadre est une forme avec frame:true. Ses enfants portent parent:<id du cadre>.
// Les positions restent absolues dans la page ; le cadre ne fait que les organiser.
import { newId, layoutText, measureTextW, aabb, center } from './engine.js';

export const childrenOf = (doc, id) => doc.layers.filter((l) => l.parent === id);
export function descendants(doc, id) {
  const out = [], walk = (i) => { for (const c of childrenOf(doc, i)) { out.push(c); walk(c.id); } };
  walk(id); return out;
}
/** Les calques donnés + tous leurs descendants (sans doublon). */
export function withDesc(doc, ls) {
  const seen = new Set(ls.map((l) => l.id)), out = [...ls];
  for (const l of ls) for (const d of descendants(doc, l.id)) if (!seen.has(d.id)) { seen.add(d.id); out.push(d); }
  return out;
}
export const depthOf = (doc, L) => { let d = 0, p = L.parent; while (p && d < 50) { const f = doc.layers.find((l) => l.id === p); if (!f) break; d++; p = f.parent; } return d; };
export const rootOf = (doc, L) => { let c = L, n = 0; while (c.parent && n++ < 50) { const f = doc.layers.find((l) => l.id === c.parent); if (!f) break; c = f; } return c; };

function moveWithDesc(doc, L, dx, dy) { if (!dx && !dy) return; L.x += dx; L.y += dy; for (const d of descendants(doc, L.id)) { d.x += dx; d.y += dy; } }

export const defaultLayout = () => ({ dir: 'col', gap: 16, pad: 24, align: 'start', justify: 'start', fit: 'hug' });

/** Replace les enfants d'un cadre à mise en page automatique. */
export function reflowFrame(doc, f) {
  const lay = f.layout; if (!lay) return;
  const kids = childrenOf(doc, f.id).filter((k) => !k.hidden);
  if (!kids.length) return;
  const row = lay.dir === 'row', pad = lay.pad ?? 0, gap = lay.gap ?? 0, hug = lay.fit !== 'fixed';
  for (const k of kids) if (k.type === 'text') { if (k.autoW) k.w = measureTextW(k); layoutText(k); }
  kids.sort(row ? (a, b) => a.x - b.x : (a, b) => a.y - b.y);
  const main = row ? 'w' : 'h', cross = row ? 'h' : 'w';
  const innerCross = Math.max(1, f[cross] - pad * 2);
  if (lay.align === 'stretch' && !hug) for (const k of kids) { k[cross] = innerCross; if (k.type === 'text' && cross === 'w') layoutText(k); }
  const total = kids.reduce((a, k) => a + k[main], 0) + gap * (kids.length - 1);
  const maxCross = Math.max(...kids.map((k) => k[cross]));
  if (hug) { f[main] = total + pad * 2; f[cross] = maxCross + pad * 2; if (lay.align === 'stretch') for (const k of kids) { k[cross] = maxCross; if (k.type === 'text' && cross === 'w') layoutText(k); } }
  const innerMain = f[main] - pad * 2, innerC = f[cross] - pad * 2;
  let gapUse = gap, start = 0;
  if (!hug) {
    if (lay.justify === 'center') start = (innerMain - total) / 2;
    else if (lay.justify === 'end') start = innerMain - total;
    else if (lay.justify === 'between' && kids.length > 1) gapUse = (innerMain - kids.reduce((a, k) => a + k[main], 0)) / (kids.length - 1);
  }
  let pos = (row ? f.x : f.y) + pad + start;
  for (const k of kids) {
    const co = lay.align === 'center' ? (innerC - k[cross]) / 2 : lay.align === 'end' ? innerC - k[cross] : 0;
    const nx = row ? pos : f.x + pad + co, ny = row ? f.y + pad + co : pos;
    moveWithDesc(doc, k, nx - k.x, ny - k.y);
    pos += k[main] + gapUse;
  }
}
/** Replace tous les cadres à mise en page, du plus profond au plus haut. */
export function reflow(doc) {
  const fs = doc.layers.filter((l) => l.frame && l.layout);
  if (!fs.length) return;
  fs.sort((a, b) => depthOf(doc, b) - depthOf(doc, a));
  for (const f of fs) reflowFrame(doc, f);
}

/** Met dans un cadre les calques donnés. */
export function wrapInFrame(doc, layers, pad = 0) {
  const bs = layers.map(aabb);
  const x0 = Math.min(...bs.map((b) => b.x0)) - pad, y0 = Math.min(...bs.map((b) => b.y0)) - pad;
  const x1 = Math.max(...bs.map((b) => b.x1)) + pad, y1 = Math.max(...bs.map((b) => b.y1)) + pad;
  const f = { id: newId(), type: 'shape', kind: 'rect', fill: '', fill2: '', stroke: '', strokeW: 0, radius: 0, x: x0, y: y0, w: x1 - x0, h: y1 - y0, rot: 0, opacity: 1, locked: false, hidden: false, frame: true };
  const first = Math.min(...layers.map((l) => doc.layers.indexOf(l)));
  const par = layers[0].parent && layers.every((l) => l.parent === layers[0].parent) ? layers[0].parent : undefined;
  if (par) f.parent = par;
  doc.layers.splice(first, 0, f);
  for (const l of layers) l.parent = f.id;
  return f;
}
export function unwrapFrame(doc, f) {
  for (const c of childrenOf(doc, f.id)) { if (f.parent) c.parent = f.parent; else delete c.parent; }
  doc.layers.splice(doc.layers.indexOf(f), 1);
}

/** Cherche le cadre le plus haut qui contient le centre du calque (hors lui-même et ses descendants). */
export function frameAt(doc, L) {
  const skip = new Set([L.id, ...descendants(doc, L.id).map((d) => d.id)]), c = center(L);
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const f = doc.layers[i]; if (!f.frame || f.hidden || skip.has(f.id)) continue;
    const b = aabb(f); if (c.x >= b.x0 && c.x <= b.x1 && c.y >= b.y0 && c.y <= b.y1) return f;
  }
  return null;
}
/** Rattache ou détache un calque selon l'endroit où il a été déposé. */
export function reparent(doc, L) {
  const f = frameAt(doc, L);
  if (f) {
    if (L.parent === f.id) return;
    L.parent = f.id;
    const idx = doc.layers.indexOf(f);
    const group = withDesc(doc, [L]);
    if (doc.layers.indexOf(L) < idx) { doc.layers = doc.layers.filter((l) => !group.includes(l)); doc.layers.push(...group); }
  } else delete L.parent;
}

// ---------- Composants ----------
const clone = (o) => JSON.parse(JSON.stringify(o));
function cloneTree(doc, root, dx, dy, keepOv) {
  const src = [root, ...descendants(doc, root.id)], map = {};
  for (const l of src) map[l.id] = newId();
  return src.map((l) => {
    const c = clone(l); c.id = map[l.id]; c.x += dx; c.y += dy;
    if (c.parent && map[c.parent]) c.parent = map[c.parent]; else if (l !== root) delete c.parent;
    if (!keepOv) delete c.ov;
    if (c.group) delete c.group;
    return c;
  });
}
export function makeComponent(doc, frame, name = 'Composant') {
  const id = newId();
  frame.comp = id; frame.master = true; frame.name = name;
  (doc.components ||= {})[id] = { name };
  return id;
}
export const masterOf = (doc, cid) => doc.layers.find((l) => l.comp === cid && l.master);
export function insertInstance(doc, cid, x, y) {
  const m = masterOf(doc, cid); if (!m) return null;
  const tree = cloneTree(doc, m, x - m.x, y - m.y, false);
  delete tree[0].master; tree[0].comp = cid; delete tree[0].parent;
  tree[0].name = doc.components[cid].name;
  doc.layers.push(...tree);
  return tree[0];
}
export function updateInstances(doc, cid) {
  const m = masterOf(doc, cid); if (!m) return 0;
  const insts = doc.layers.filter((l) => l.comp === cid && !l.master);
  for (const inst of insts) {
    const kept = descendants(doc, inst.id).filter((l) => l.type === 'text').map((l) => (l.ov ? l.text : null));
    const old = new Set(descendants(doc, inst.id).map((l) => l.id));
    const at = doc.layers.indexOf(inst);
    doc.layers = doc.layers.filter((l) => !old.has(l.id));
    const tree = cloneTree(doc, m, inst.x - m.x, inst.y - m.y, false);
    const root = tree[0], keep = { id: inst.id, parent: inst.parent, comp: cid, name: inst.name, x: inst.x, y: inst.y };
    Object.keys(inst).forEach((k) => delete inst[k]); Object.assign(inst, root, keep); delete inst.master;
    const rest = tree.slice(1).map((c) => { if (c.parent === root.id) c.parent = inst.id; return c; });
    let ti = 0; for (const c of rest) if (c.type === 'text') { const t = kept[ti++]; if (t != null) { c.text = t; c.ov = true; } }
    doc.layers.splice(doc.layers.indexOf(inst) + 1, 0, ...rest);
    void at;
  }
  return insts.length;
}
export function detachInstance(doc, inst) { delete inst.comp; delete inst.master; }
export const instancesOf = (doc, cid) => doc.layers.filter((l) => l.comp === cid && !l.master);
