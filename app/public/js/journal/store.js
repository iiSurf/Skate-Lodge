/* Journal pages on this phone, in the browser's own database (IndexedDB), like the music file. Not in the small store
   the programs use: a journal grows for years, and Safari gives each site only a few megabytes of that one. Signed in,
   every page is in the account too (journal/sync.js), so a phone that loses them loses nothing; signed out, they stay
   here only. "Sign out and clear this phone" removes them (account/clear.js). Everything read is cleaned
   (journal/model.js), as everything brought down from the account is. */

import { cleanPage } from "./model.js";

const DB = "skatelodge-journal", STORE = "pages", VERSION = 1;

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
      const req = fn(tx.objectStore(STORE), (v) => (out = v));
      if (req) req.onsuccess = () => (out = req.result);
      tx.oncomplete = () => resolve(out);
      tx.onerror = () => reject(tx.error || new Error("storage error"));
      tx.onabort = () => reject(tx.error || new Error("storage full"));
    });
  } finally {
    db.close();
  }
}

/* The same few calls the sync and the pages use; tests stand in for them with a plain list. */
export const journalStore = {
  /* Every page on this phone, cleaned. */
  async all() {
    const list = (await run("readonly", (s) => s.getAll())) || [];
    return list.map(cleanPage).filter(Boolean);
  },
  async get(id) {
    return cleanPage(await run("readonly", (s) => s.get(String(id))));
  },
  async put(page) {
    const p = cleanPage(page);
    if (!p) throw new Error("not a page");
    await run("readwrite", (s) => s.put(p, p.id));
    return p;
  },
  remove: (id) => run("readwrite", (s) => s.delete(String(id))),
  /* Read, decide and write one page in one step, so nothing written in between is lost: fn(the page or null) answers
     the page to keep, null to delete it, or undefined to leave it. Resolves to what was decided. */
  update(id, fn) {
    return run("readwrite", (s, done) => {
      const req = s.get(String(id));
      req.onsuccess = () => {
        const next = fn(cleanPage(req.result));
        done(next);
        if (next === null) s.delete(String(id));
        else if (next !== undefined) {
          const p = cleanPage(next);
          if (p && p.id === String(id)) s.put(p, p.id);
        }
      };
    });
  },
  /* Every page of programs not in keep (a set of program ids): a program deleted here or on another phone takes its
     journal with it. Resolves to how many were removed. */
  prune: (keep) => removeWhere((p) => !keep.has(p.program)),
  /* One program's pages, when the program is deleted. */
  removeProgram: (program) => removeWhere((p) => p.program === program),
  async count() {
    return (await run("readonly", (s) => s.count())) || 0;
  },
};

/* Removes, in one step, every page for which gone(page) is true. Each page is kept under its own id. */
function removeWhere(gone) {
  return run("readwrite", (s, done) => {
    const req = s.getAll();
    req.onsuccess = () => {
      let n = 0;
      for (const v of req.result || []) {
        const p = cleanPage(v);
        if (p && gone(p)) s.delete(p.id), n++;
      }
      done(n);
    };
  });
}

/* Every page on this phone, for "Sign out and clear this phone" (account/clear.js). */
export async function dropAllPages() {
  if (!globalThis.indexedDB) return;
  await run("readwrite", (s) => s.clear());
}
