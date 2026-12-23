/* Jump Lab's history, kept in this phone's browser only (IndexedDB). Nothing here is ever sent anywhere.
   "jumps" holds each saved jump: what it was, how it went, and the numbers and body points. "clips" holds a clip only when
   the skater chose to keep it.
   A jump's body points are most of its size, and reading every jump's points froze the page (sweep 3, 2026-12-23). So each
   jump's "head", the jump without its points, is kept too, in "clips" under ["head", id]. There it needs no new version of
   the database: a tab still open on older code, or an older copy of the site, can go on reading and saving. A head is only
   a copy, made again from "jumps" whenever it is missing, and written in the same step as its jump. */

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
    /* While a request's own error is being told, tx.error is still empty: a full device was refused with no reason, and
       the page then showed nothing (sweep 3, 2026-12-23). */
    tx.onerror = tx.onabort = (e) => (db.close(), reject(tx.error || e?.target?.error || new Error("this browser wouldn't keep it.")));
  });
}

const ask = (req) => new Promise((resolve, reject) => ((req.onsuccess = () => resolve(req.result)), (req.onerror = () => reject(req.error))));

/* bodyFrames: in how many frames a body was found, which is all a list needs to know of the points. */
const headKey = (id) => ["head", id];
const headOf = ({ points, ...rest }) => ({ ...rest, bodyFrames: points?.frames?.filter((f) => f?.length).length || 0 });
const putHead = (tx, jump) => tx.objectStore("clips").put(headOf(jump), headKey(jump.id));
const newestFirst = (list) => list.sort((a, b) => (a.savedAt < b.savedAt ? 1 : -1));

/* Saves a jump, and the clip too if one is given. Resolves to the jump's id. */
export function saveJump(record, clip) {
  return run(["jumps", "clips"], "readwrite", async (tx) => {
    const jump = { ...record, hasClip: !!clip }, id = await ask(tx.objectStore("jumps").add(jump));
    if (clip) tx.objectStore("clips").put(clip, id);
    putHead(tx, { ...jump, id });
    return id;
  });
}

/* Every saved jump with all its body points, newest first. Slow with many jumps: listJumpHeads() does for most things. */
export async function listJumps() {
  return newestFirst(await run(["jumps"], "readonly", (tx) => ask(tx.objectStore("jumps").getAll())));
}

/* One saved jump, with its body points, or null when it is gone. */
export const getJump = async (id) => (await run(["jumps"], "readonly", (tx) => ask(tx.objectStore("jumps").get(id)))) || null;

/* Every saved jump without its body points, newest first: for lists, counts and the sync. */
export async function listJumpHeads() {
  let ids, heads;
  try {
    [ids, heads] = await run(["jumps", "clips"], "readonly", (tx) => Promise.all([
      ask(tx.objectStore("jumps").getAllKeys()), ask(tx.objectStore("clips").getAll(IDBKeyRange.bound(["head"], ["head", []]))),
    ]));
  } catch {
    return (await listJumps()).map(headOf);
  }
  /* A head with no sync id is read again: older code in another tab may have given the jump one. */
  const kept = new Map(heads.filter((h) => h.syncId).map((h) => [h.id, h])), out = [];
  for (const id of ids) {
    const h = kept.get(id) || (await makeHead(id)); // one at a time, so the page never freezes
    if (h) out.push(h);
  }
  /* Heads of jumps that older code deleted. */
  const here = new Set(ids), old = heads.filter((h) => !here.has(h.id));
  if (old.length) await run(["clips"], "readwrite", (tx) => old.forEach((h) => tx.objectStore("clips").delete(headKey(h.id)))).catch(() => {});
  return newestFirst(out);
}
async function makeHead(id) {
  try {
    return await run(["jumps", "clips"], "readwrite", async (tx) => {
      const jump = await ask(tx.objectStore("jumps").get(id));
      if (!jump) return null;
      putHead(tx, jump);
      return headOf(jump);
    });
  } catch {
    const jump = await getJump(id); // no room for the copy
    return jump && headOf(jump);
  }
}

/* How many jumps this phone keeps, without reading them. */
export const countJumps = () => run(["jumps"], "readonly", (tx) => ask(tx.objectStore("jumps").count()));

/* Updates a jump that is still on this phone, and resolves to whether it was. A jump deleted meanwhile (a sync can take
   a moment) is never put back (the separate review, 2026-12-03). The look and the write are one transaction. Given a head,
   it keeps the points the jump has. */
export function putJump({ bodyFrames, ...record }) {
  return run(["jumps", "clips"], "readwrite", (tx) => new Promise((resolve, reject) => {
    const store = tx.objectStore("jumps");
    const look = store.get(record.id);
    look.onerror = () => reject(look.error);
    look.onsuccess = () => {
      if (!look.result) return resolve(false);
      const jump = "points" in record || !("points" in look.result) ? record : { ...record, points: look.result.points };
      const put = store.put(jump);
      putHead(tx, jump);
      put.onsuccess = () => resolve(true);
      put.onerror = () => reject(put.error);
    };
  }));
}

/* A jump's sync id, given now if it has none yet (one saved before sync ids, or never synced). Read and written in one
   step, so a sync giving it one at the same moment can't end with two. Resolves to the id, or null if the jump is gone. */
export function syncIdOf(id) {
  return run(["jumps", "clips"], "readwrite", async (tx) => {
    const store = tx.objectStore("jumps"), kept = await ask(store.get(id));
    if (!kept) return null;
    if (!kept.syncId) {
      store.put(Object.assign(kept, { syncId: crypto.randomUUID() }));
      putHead(tx, kept);
    }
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
    tx.objectStore("clips").delete(headKey(id));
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
