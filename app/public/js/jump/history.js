/* Jump Lab's history, kept in this phone's browser only (IndexedDB). Nothing here is ever sent anywhere.
   "jumps" holds each saved jump: what it was, how it went, and the numbers and body points. "clips" holds a clip only when
   the skater chose to keep it. */

const NAME = "skate-lodge-jumplab";

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("jumps")) db.createObjectStore("jumps", { keyPath: "id", autoIncrement: true });
      if (!db.objectStoreNames.contains("clips")) db.createObjectStore("clips");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(stores, mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    let result;
    Promise.resolve(work(tx)).then((r) => (result = r), reject);
    tx.oncomplete = () => (db.close(), resolve(result));
    tx.onerror = tx.onabort = () => (db.close(), reject(tx.error));
  });
}

const ask = (req) => new Promise((resolve, reject) => ((req.onsuccess = () => resolve(req.result)), (req.onerror = () => reject(req.error))));

/* Saves a jump, and the clip too if one is given. Resolves to the jump's id. */
export function saveJump(record, clip) {
  return run(["jumps", "clips"], "readwrite", async (tx) => {
    const id = await ask(tx.objectStore("jumps").add({ ...record, hasClip: !!clip }));
    if (clip) tx.objectStore("clips").put(clip, id);
    return id;
  });
}

/* Every saved jump, newest first. */
export async function listJumps() {
  const all = await run(["jumps"], "readonly", (tx) => ask(tx.objectStore("jumps").getAll()));
  return all.sort((a, b) => (a.savedAt < b.savedAt ? 1 : -1));
}

/* Updates a saved jump in place (it keeps its id). */
/* How many jumps this phone keeps, without reading them. */
export const countJumps = () => run(["jumps"], "readonly", (tx) => ask(tx.objectStore("jumps").count()));

/* Updates a jump that is still on this phone, and resolves to whether it was. A jump deleted meanwhile (a sync can take
   a moment) is never put back (the separate review, 2026-12-03). The look and the write are one transaction. */
export function putJump(record) {
  return run(["jumps"], "readwrite", (tx) => new Promise((resolve, reject) => {
    const store = tx.objectStore("jumps");
    const look = store.get(record.id);
    look.onerror = () => reject(look.error);
    look.onsuccess = () => {
      if (!look.result) return resolve(false);
      const put = store.put(record);
      put.onsuccess = () => resolve(true);
      put.onerror = () => reject(put.error);
    };
  }));
}

/* A jump's sync id, given now if it has none yet (one saved before sync ids, or never synced). Read and written in one
   step, so a sync giving it one at the same moment can't end with two. Resolves to the id, or null if the jump is gone. */
export function syncIdOf(id) {
  return run(["jumps"], "readwrite", async (tx) => {
    const store = tx.objectStore("jumps"), kept = await ask(store.get(id));
    if (!kept) return null;
    if (!kept.syncId) store.put(Object.assign(kept, { syncId: crypto.randomUUID() }));
    return kept.syncId;
  });
}

export const getClip = (id) => run(["clips"], "readonly", (tx) => ask(tx.objectStore("clips").get(id)));

/* Deletes a jump and its clip, and resolves to the jump as it was kept (or null). Read in the same step as the delete,
   since a sync may have given an older jump its sync id after the page listed it: the page needs that id to delete it from
   the account too (bug hunt, 2026-12-04). */
export function deleteJump(id) {
  return run(["jumps", "clips"], "readwrite", async (tx) => {
    const jumps = tx.objectStore("jumps"), kept = await ask(jumps.get(id));
    jumps.delete(id);
    tx.objectStore("clips").delete(id);
    return kept || null;
  });
}

export function deleteAll() {
  return run(["jumps", "clips"], "readwrite", (tx) => {
    tx.objectStore("jumps").clear();
    tx.objectStore("clips").clear();
  });
}

/* Asks the browser not to clear this site's storage (Jump Lab's jumps and the practice log alike) when space runs low or
   the site goes unused for a while. Resolves to true if it agreed. Jump Lab and Practice ask after a save. */
export async function keepStorage() {
  try {
    return navigator.storage?.persist ? await navigator.storage.persist() : false;
  } catch {
    return false;
  }
}
