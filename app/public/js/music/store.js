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

/* Music whose program isn't on this phone anymore (deleted on another phone and removed here by a sync, or one that
   couldn't be saved) is removed, as deleting a program removes its music (the separate review, 2026-12-12). keep: the
   ids of the programs on this phone. A file saved in the last ten minutes stays, in case its program is still being
   saved in another tab. Resolves to how many were removed. */
export async function pruneMusic(keep, now = Date.now()) {
  if (!globalThis.indexedDB) return 0;
  let n = 0;
  await run("readwrite", (s) => {
    const req = s.openCursor();
    req.onsuccess = () => {
      const c = req.result;
      if (!c) return;
      const t = Date.parse(c.value?.saved);
      if (!keep.has(String(c.key)) && !(t > now - 600000)) c.delete(), n++;
      c.continue();
    };
  });
  return n;
}

/* Every program's music on this phone, for "Sign out and clear this phone" (account/clear.js). */
export async function dropAllMusic() {
  if (!globalThis.indexedDB) return;
  await run("readwrite", (s) => s.clear());
}

/* The music's length, read by the browser itself from the file's header: 0 when it isn't music it can play, and null when
   it doesn't say in time. */
export function lengthOf(blob, ms = 10000) {
  return new Promise((resolve) => {
    const a = new Audio();
    const url = URL.createObjectURL(blob);
    const done = (v) => {
      clearTimeout(timer);
      a.onloadedmetadata = a.ondurationchange = a.onerror = null;
      URL.revokeObjectURL(url);
      resolve(v);
    };
    const timer = setTimeout(done, ms, null);
    const known = () => Number.isFinite(a.duration) && a.duration > 0 && done(a.duration);
    a.preload = "metadata";
    a.onloadedmetadata = () => {
      if (known()) return;
      /* A recording may not say its length: going past its end finds it. */
      a.ondurationchange = known;
      a.currentTime = 1e7;
    };
    a.onerror = () => done(0);
    a.src = url;
    a.load?.();
  });
}
