/* Program music on this phone (the owner, 2026-11-20: the file "is never uploaded to our server, never passed to
   another skater, and never hosted by us"). One file per program, in the browser's own database on this phone
   (IndexedDB), with the browser asked to keep it: Safari can clear a site's files after seven days without a visit, so
   the music room checks the file is here every time it opens and asks for it again by name when it isn't. */

const DB = "skatelodge-music", STORE = "files", VERSION = 1;

function open() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) return reject(new Error("no storage"));
    const req = indexedDB.open(DB, VERSION);
    req.onupgradeneeded = () => req.result.objectStoreNames.contains(STORE) || req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("storage refused"));
    req.onblocked = () => reject(new Error("storage busy"));
  });
}

async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      let out;
      const req = fn(tx.objectStore(STORE));
      if (req) req.onsuccess = () => (out = req.result);
      tx.oncomplete = () => resolve(out);
      tx.onerror = () => reject(tx.error || new Error("storage error"));
      tx.onabort = () => reject(tx.error || new Error("storage full"));
    });
  } finally {
    db.close();
  }
}

/* { blob, name, sec, size, saved } or null. */
export async function getMusic(id) {
  const v = await run("readonly", (s) => s.get(String(id)));
  return v && v.blob instanceof Blob ? v : null;
}

/* Keeps a copy of the file's bytes (not a link to it, which iPhone forgets), and asks the browser to keep them. */
export async function putMusic(id, file, sec) {
  const blob = new Blob([await file.arrayBuffer()], { type: file.type || "audio/mp4" });
  await run("readwrite", (s) => s.put({ blob, name: String(file.name || "music"), sec: Math.round(sec) || 0, size: blob.size, saved: new Date().toISOString() }, String(id)));
  try {
    await navigator.storage?.persist?.();
  } catch {
    /* asking is all we can do */
  }
}

export const dropMusic = (id) => run("readwrite", (s) => s.delete(String(id)));

/* Which programs have music on this phone. */
export async function musicIds() {
  try {
    return new Set((await run("readonly", (s) => s.getAllKeys())) || []);
  } catch {
    return new Set();
  }
}

/* Every program's music on this phone, for "Sign out and clear this phone" (account/clear.js). */
export async function dropAllMusic() {
  if (!globalThis.indexedDB) return;
  await run("readwrite", (s) => s.clear());
}

/* The music's length, read by the browser itself. */
export function lengthOf(blob) {
  return new Promise((resolve) => {
    const a = new Audio();
    const url = URL.createObjectURL(blob);
    const done = (v) => (URL.revokeObjectURL(url), resolve(v));
    a.preload = "metadata";
    a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? a.duration : 0);
    a.onerror = () => done(0);
    a.src = url;
  });
}
