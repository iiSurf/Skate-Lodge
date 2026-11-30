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
export function putJump(record) {
  return run(["jumps"], "readwrite", (tx) => ask(tx.objectStore("jumps").put(record)));
}

export const getClip = (id) => run(["clips"], "readonly", (tx) => ask(tx.objectStore("clips").get(id)));

export function deleteJump(id) {
  return run(["jumps", "clips"], "readwrite", (tx) => {
    tx.objectStore("jumps").delete(id);
    tx.objectStore("clips").delete(id);
  });
}

export function deleteAll() {
  return run(["jumps", "clips"], "readwrite", (tx) => {
    tx.objectStore("jumps").clear();
    tx.objectStore("clips").clear();
  });
}

/* Asks the browser not to clear Jump Lab's storage when space runs low. Resolves to true if it agreed. */
export async function keepStorage() {
  try {
    return navigator.storage?.persist ? await navigator.storage.persist() : false;
  } catch {
    return false;
  }
}
