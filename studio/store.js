// Enregistrement des projets sur l'appareil (IndexedDB). Rien n'est envoyé sur Internet.
const DB = 'ka-studio';
let dbp = null;

function open() {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const rq = indexedDB.open(DB, 1);
      rq.onupgradeneeded = () => {
        rq.result.createObjectStore('projects', { keyPath: 'id' });
        rq.result.createObjectStore('images');
      };
      rq.onsuccess = () => resolve(rq.result);
      rq.onerror = () => reject(rq.error);
    });
  }
  return dbp;
}
const wrap = (rq) => new Promise((res, rej) => { rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });
async function tx(store, mode, fn) {
  const db = await open();
  const t = db.transaction(store, mode);
  const r = await fn(t.objectStore(store));
  await new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
  return r;
}

export const available = () => typeof indexedDB !== 'undefined';

export async function saveProject(p, imageBlobs = {}) {
  await tx('projects', 'readwrite', (s) => s.put(p));
  const ids = Object.keys(imageBlobs);
  if (ids.length) await tx('images', 'readwrite', (s) => { ids.forEach((id) => s.put(imageBlobs[id], `${p.id}:${id}`)); });
}
export const listProjects = () => tx('projects', 'readonly', (s) => wrap(s.getAll())).then((a) => a.sort((x, y) => y.updated - x.updated));
export const loadProject = (id) => tx('projects', 'readonly', (s) => wrap(s.get(id)));
export const loadImage = (pid, iid) => tx('images', 'readonly', (s) => wrap(s.get(`${pid}:${iid}`)));
export async function deleteProject(id) {
  await tx('projects', 'readwrite', (s) => s.delete(id));
  await tx('images', 'readwrite', (s) => new Promise((res) => {
    const rq = s.openCursor();
    rq.onsuccess = () => { const c = rq.result; if (!c) return res(); if (String(c.key).startsWith(`${id}:`)) c.delete(); c.continue(); };
    rq.onerror = () => res();
  }));
}
