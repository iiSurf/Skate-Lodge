/* The night of 2026-12-26: Undo in Programs, the music room, and the counts, dates and words found wrong. The real page code
   on the made-up browser of tests/sweep2-23-harness.mjs; each test fails without its fix. Every name is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { readFileSync } from "node:fs";
import { Readable } from "node:stream";
import { HOOKS, STUBS, PUBLIC, tick, until, El, Video, makeDocument, makeWindow, makeServer, madeUpPose, savedJump, buttonNamed, dialogs } from "./sweep2-23-harness.mjs";

const once = (s, a, b) => (assert.ok(s.includes(a), a), s.replace(a, b));
register("data:text/javascript," + encodeURIComponent(HOOKS), import.meta.url, { data: {
  ...STUBS,
  auto: STUBS.auto + `
    export const forgetProgram = () => {};
    export const forgetPage = (id) => (globalThis.__forgotPages ||= []).push(id);`,
  /* The tracker as in the harness, but it can be held half-way, and each step says which frame the clip was on. */
  tracker: once(STUBS.tracker, "const frames = [];", "T().tracks = (T().tracks || 0) + 1; if (T().gate) await T().gate; const frames = [];"),
} });
register("data:text/javascript," + encodeURIComponent(`
  const as = (s) => ({ url: "data:text/javascript," + encodeURIComponent(s), shortCircuit: true });
  export async function resolve(specifier, context, next) {
    if (specifier.includes("?real")) return { url: specifier, format: "module", shortCircuit: true };
    if (specifier === "/vendor/mediapipe-1.2.3/vision_bundle.mjs") return as(\`
      export const FilesetResolver = { forVisionTasks: async () => ({}) };
      export class PoseLandmarker { static POSE_CONNECTIONS = []; static createFromOptions(...a) { return globalThis.__create(...a); } }\`);
    const r = await next(specifier, context);
    if (r.url.endsWith("/js/jump/integrity.js") && (context.parentURL || "").includes("tracker.js?real")) return as("export const checkedModel = async (b) => new Uint8Array(b);");
    return r;
  }`), import.meta.url);

let loads = 0;
El.prototype.querySelectorAll ||= () => [];
const fresh = (path) => import(new URL(`${path}?s3=${++loads}`, PUBLIC).href);

/* ---------- a made-up IndexedDB: keys as in a browser, and a write that is refused undoes its whole step ---------- */

function madeUpIndexedDB() {
  const dbs = new Map(), log = [];
  const kids = (k) => JSON.stringify(k), copy = (v) => (v instanceof Blob || v === undefined ? v : structuredClone(v));
  const idb = {
    log, refuse: null,
    stores: (name) => dbs.get(name),
    open(name) {
      const req = {};
      setTimeout(() => {
        const isNew = !dbs.has(name);
        if (isNew) dbs.set(name, new Map());
        const stores = dbs.get(name);
        req.result = {
          objectStoreNames: { contains: (n) => stores.has(n) },
          createObjectStore: (n, o = {}) => void stores.set(n, { rows: new Map(), next: 1, ...o }),
          close() {},
          transaction(names) {
            const list = [names].flat(), before = new Map(list.map((n) => [n, new Map(stores.get(n).rows)])), tx = { error: null };
            let open = 0, over = false;
            const settle = () => setTimeout(() => !over && !open && ((over = true), tx.oncomplete?.()), 0);
            const ask = (work) => {
              const r = {};
              open++;
              setTimeout(() => {
                open--;
                try {
                  r.result = work();
                } catch (err) {
                  r.error = err;
                  over = true;
                  for (const [n, rows] of before) stores.get(n).rows = rows;
                  r.onerror?.({ target: r });
                  tx.onerror?.({ target: r }); // tx.error is still null here, as in Chromium
                  tx.error = err;
                  return tx.onabort?.({ target: tx });
                }
                r.onsuccess?.({ target: r });
                settle();
              }, 0);
              return r;
            };
            tx.objectStore = (n) => {
              assert.ok(list.includes(n), `${n} is part of the step`);
              const s = stores.get(n);
              const put = (v, k) => {
                if (idb.refuse) throw idb.refuse;
                const id = k ?? (s.keyPath ? v[s.keyPath] : undefined) ?? s.next++;
                s.rows.set(kids(id), { k: id, v: copy(s.keyPath ? { ...v, [s.keyPath]: id } : v) });
                return id;
              };
              const within = (range) => [...s.rows.values()].filter((x) => !range || (Array.isArray(x.k) && x.k[0] === range.head));
              return {
                add: (v, k) => ask(() => put(v, k)), put: (v, k) => ask(() => put(v, k)),
                get: (k) => ask(() => (log.push(`get ${n}`), copy(s.rows.get(kids(k))?.v))),
                getAll: (range) => ask(() => (log.push(`getAll ${n}`), within(range).map((x) => copy(x.v)))),
                getAllKeys: () => ask(() => [...s.rows.values()].map((x) => x.k)),
                delete: (k) => ask(() => void s.rows.delete(kids(k))), clear: () => ask(() => void s.rows.clear()), count: () => ask(() => s.rows.size),
                openCursor: () => ask(() => null),
              };
            };
            settle();
            return tx;
          },
        };
        if (isNew) req.onupgradeneeded?.();
        req.onsuccess?.();
      }, 0);
      return req;
    },
  };
  globalThis.IDBKeyRange = { bound: (a) => ({ head: a[0] }) };
  return (globalThis.indexedDB = idb);
}
const KEY = "skatelodge.programs.v1";
const prog = (id, name, more = {}) => ({ id, name, kind: "free", lengthSec: 100, path: [[20, 20], [100, 50]], elements: [{ id: "e1", name: "Loop", type: "jump", codes: [], x: 100, y: 50, at: null, dur: 3 }], moments: [], updated: "2026-12-01T00:00:00.000Z", ...more });
/* A page with its own history: pushState, and back() as a browser does it. */
async function page(path, { programs, hash = "", keep = false } = {}) {
  makeDocument();
  const kept = keep && globalThis.localStorage, idb = keep && globalThis.indexedDB;
  makeWindow({ pathname: "/" + path });
  if (kept) (globalThis.localStorage = kept), (globalThis.indexedDB = idb);
  else madeUpIndexedDB(), localStorage.setItem(KEY, JSON.stringify({ schema: 1, programs }));
  const on = {}, past = [];
  globalThis.addEventListener = (t, f) => (on[t] ||= []).push(f);
  document.addEventListener = () => {};
  document.title = "";
  globalThis.scrollTo = () => {};
  location.hash = hash;
  globalThis.history = { pushState: (_a, _b, h) => (past.push(location.hash), (location.hash = String(h).startsWith("#") ? h : "")), replaceState: (_a, _b, h) => (location.hash = h) };
  globalThis.Audio = class extends El {
    paused = true;
    load() {}
    pause() { this.paused = true; }
    play() { return (this.paused = false), Promise.resolve(); }
    set src(v) { this.duration = globalThis.__songLength ?? 90; setTimeout(() => this.onloadedmetadata?.(), 1); }
  };
  await fresh(`js/${path}.js`);
  await tick(60);
  const fire = async (type, ev = {}) => { for (const f of on[type] || []) await f(ev); await tick(60); };
  const main = document.getElementById("main");
  return {
    fire, main,
    act: async (act, data = {}) => {
      const b = { dataset: { act, ...data }, disabled: false, parentElement: new El(), closest: () => null };
      await main.dispatch("click", { target: { closest: (q) => (q === "[data-act]" ? b : null) } });
      await tick(30);
    },
    back: async () => ((location.hash = past.pop()), fire("popstate")),
    stored: () => JSON.parse(localStorage.getItem(KEY)).programs,
  };
}


const file = (n) => Object.assign(new Blob(["abc"], { type: "audio/mpeg" }), { name: n });
const audio = (wait) => {
  globalThis.__songLength = 90;
  globalThis.AudioContext = class {
    async decodeAudioData() {
      await tick(wait);
      return { duration: 90, getChannelData: () => new Float32Array(1000).fill(0.5) };
    }
    async close() {}
  };
};
const chosen = (target, name) => ({ target: { dataset: { file: target }, files: [file(name)] } });

test("Undo takes back its own step", async () => {
  const p = await page("programs", { programs: [prog("prog-a", "Alpha")], hash: "#p=prog-a" });
  await p.act("clear-path");
  assert.equal(p.stored()[0].path.length, 0);
  await p.act("undo");
  assert.equal(p.stored()[0].path.length, 2);
});

test("Undo never wipes what another phone or the music room changed since", async () => {
  for (const how of ["storage", "pageshow"]) {
    const p = await page("programs", { programs: [prog("prog-a", "Alpha")], hash: "#p=prog-a" });
    await p.act("clear-path");
    const now = p.stored();
    now[0].elements.push({ id: "e2", name: "Axel from the tablet", type: "jump", codes: [], x: 50, y: 50, at: 20, dur: 3 });
    now[0].updated = new Date(Date.now() + 1000).toISOString();
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, programs: now }));
    await p.fire(how, how === "storage" ? { key: KEY } : { persisted: true });
    await p.act("undo");
    assert.deepEqual(p.stored()[0].elements.map((e) => e.name), ["Loop", "Axel from the tablet"], how);
  }
});

test("two taps on Make it make one program", async () => {
  audio(1);
  const m = await page("music", { programs: [] });
  await m.act("new");
  await m.main.dispatch("change", chosen("new", "Waltz.mp3"));
  await tick(80);
  const b = { dataset: { act: "fresh" }, disabled: false, parentElement: new El(), closest: () => null }, ev = { target: { closest: (q) => (q === "[data-act]" ? b : null) } };
  m.main.dispatch("click", ev), m.main.dispatch("click", ev);
  await tick(150);
  assert.equal(m.stored().length, 1);
});

test("New program closed while its music is read stays closed", async () => {
  audio(60);
  const m = await page("music", { programs: [prog("prog-a", "Alpha")] });
  await m.act("new");
  m.main.dispatch("change", chosen("new", "Waltz.mp3"));
  await tick(5);
  await m.act("fresh-no");
  await tick(200);
  const d = [document.getElementById("mr-new"), ...document.body.children].find((c) => /New program/.test(c?.innerHTML || ""));
  assert.ok(!d?.open);
});

test("music read late goes into its program, and the skater stays in the one they opened since", async () => {
  audio(300);
  const m = await page("music", { programs: [prog("prog-a", "Alpha"), prog("prog-b", "Bravo")], hash: "#p=prog-a" });
  m.main.dispatch("change", chosen("prog-a", "Waltz.mp3"));
  await tick(5);
  await m.act("list");
  location.hash = "#p=prog-b";
  await m.fire("popstate");
  await tick(500);
  assert.equal(location.hash, "#p=prog-b");
  assert.equal(m.stored().find((x) => x.id === "prog-a").music.file?.name, "Waltz.mp3");
  assert.doesNotMatch(m.main.innerHTML, /Your music is|Reading your music/, "nothing is said on Bravo's page about Alpha's song");
});

test("Undo still works when the account gives the change its own time back (a device with a fast clock), and not after a real change elsewhere", async () => {
  for (const elsewhere of [false, true]) {
    const p = await page("programs", { programs: [prog("prog-a", "Alpha")], hash: "#p=prog-a" });
    await p.act("clear-path");
    const now = p.stored(), t = new Date(Date.parse(now[0].updated) - 600000).toISOString();
    Object.assign(now[0], { updated: t, synced: t, acct: "u1" }, elsewhere && { name: "Alpha two" });
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, programs: now }));
    await p.fire("pageshow", { persisted: true });
    await p.act("undo");
    assert.equal(p.stored()[0].path.length, elsewhere ? 0 : 2);
  }
});

test("a song still being read when its New program sheet was closed doesn't land in the next one", async () => {
  audio(200);
  const m = await page("music", { programs: [prog("prog-a", "Alpha")], hash: "" });
  await m.act("new");
  const reading = m.main.dispatch("change", chosen("new", "Old song.mp3")) || true;
  await tick(5);
  await m.act("fresh-no");
  await m.act("new");
  await tick(400);
  assert.ok(reading);
  assert.doesNotMatch(document.getElementById("mr-new")?.innerHTML || "", /Old song/);
});

test("the element sheet: a combination keeps what was typed, and a blank name keeps the new time", async () => {
  const own = { id: "e2", name: "My lucky one", type: "jump", codes: ["1T"], x: 1, y: 1, at: null, dur: 3 };
  const p = await page("programs", { programs: [prog("prog-a", "Alpha", { elements: [own, { id: "e3", name: "Loop", type: "jump", codes: [], x: 1, y: 1, at: null, dur: 3 }] })], hash: "#p=prog-a" });
  const v = (id, x) => (document.getElementById(id).value = x);
  await p.act("edit", { id: "e2" });
  v("ed-name", "Opening pass"), v("ed-at", "0:20"), v("ed-dur", "6");
  await p.act("combo", { id: "1Lo" });
  const [a] = p.stored()[0].elements;
  assert.deepEqual([a.name, a.at, a.dur, a.codes], ["Opening pass", 20, 6, ["1T", "1Lo"]]);
  await p.act("edit", { id: "e3" });
  v("ed-name", ""), v("ed-at", "0:45"), v("ed-dur", "5");
  await p.act("ed-save", { id: "e3" });
  const b = p.stored()[0].elements[1];
  assert.deepEqual([b.name, b.at, b.dur], ["Loop", 45, 5]);
});
