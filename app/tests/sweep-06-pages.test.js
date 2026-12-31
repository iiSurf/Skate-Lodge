/* Sweep 06: the program planner's and the music room's page code, run on a small fake page. */
import { test } from "node:test";
import assert from "node:assert/strict";
import "./ask-answer.mjs"; // the pages' questions

const noop = () => {};
const wait = (ms = 5) => new Promise((r) => setTimeout(r, ms));

function fakeIDB() {
  const dbs = new Map();
  return {
    open(name) {
      const req = {};
      setTimeout(() => {
        const fresh = !dbs.has(name);
        if (fresh) dbs.set(name, new Map());
        const data = dbs.get(name);
        const mk = (result) => { const r = { result }; setTimeout(() => r.onsuccess?.(), 0); return r; };
        const db = {
          objectStoreNames: { contains: () => !fresh },
          createObjectStore: noop,
          close: noop,
          transaction() {
            const tx = {};
            setTimeout(() => tx.oncomplete?.(), 20);
            tx.objectStore = () => ({
              get: (k) => mk(data.get(k)),
              put: (v, k) => (data.set(k, v), mk(k)),
              delete: (k) => (data.delete(k), mk()),
              getAll: () => mk([...data.values()]),
              getAllKeys: () => mk([...data.keys()]),
              clear: () => (data.clear(), mk()),
              count: () => mk(data.size),
              openCursor: () => { const r = {}; r.result = null; setTimeout(() => r.onsuccess?.(), 0); return r; },
            });
            return tx;
          },
        };
        req.result = db;
        if (fresh) req.onupgradeneeded?.();
        req.onsuccess?.();
      }, 0);
      return req;
    },
    data: dbs,
  };
}

class El {
  constructor(id = "") { this.id = id; this.dataset = {}; this.style = {}; this.listeners = {}; this.children = []; this.hidden = false; this.value = ""; this.textContent = ""; this.innerHTML = ""; this.className = ""; }
  addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }
  fire(t, ev) { for (const f of this.listeners[t] || []) f(ev); }
  setAttribute() {} removeAttribute() {} append() {} remove() {} focus() {} showModal() {} close() {}
  querySelector() { return null; }
  querySelectorAll() { return []; }
  closest() { return null; }
}
const target = (dataset, extra = {}) => ({ closest: (sel) => (sel === "[data-act]" ? { dataset, disabled: false } : null), ...extra });

let seq = 0;
function setup({ programs, hash = "" }) {
  const store = new Map([["skatelodge.programs.v1", JSON.stringify({ schema: 1, programs })]]);
  const els = new Map();
  const get = (id) => (els.has(id) ? els.get(id) : (els.set(id, new El(id)), els.get(id)));
  const win = {};
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), key: () => null, length: 0 };
  globalThis.sessionStorage = { getItem: () => null, setItem: noop, removeItem: noop };
  globalThis.indexedDB = fakeIDB();
  globalThis.location = { hash, pathname: "/x", href: "" };
  globalThis.history = { pushState: (_a, _b, h) => (globalThis.location.hash = String(h).startsWith("#") ? h : ""), replaceState: noop };
  globalThis.document = { getElementById: get, querySelectorAll: () => [], querySelector: () => null, createElement: () => new El(), body: new El("body"), documentElement: { style: {} }, addEventListener: noop, activeElement: null, hidden: false };
  globalThis.addEventListener = noop;
  globalThis.scrollTo = noop;
  globalThis.matchMedia = () => ({ matches: false });
  globalThis.window = globalThis;
  globalThis.Audio = class { constructor() { this.paused = true; } addEventListener() {} pause() {} load() {} removeAttribute() {} play() { return Promise.resolve(); } set src(v) { this.duration = 90; setTimeout(() => this.onloadedmetadata?.()); } };
  globalThis.URL.createObjectURL = () => "blob:x";
  globalThis.URL.revokeObjectURL = noop;
  return { store, get };
}
const prog = (id, name) => ({ id, name, kind: "free", lengthSec: 100, path: [], elements: [], moments: [], updated: "2026-12-01T00:00:00.000Z" });
const audioFile = (name = "a.mp3") => ({ name, type: "audio/mpeg", size: 1000, arrayBuffer: async () => new ArrayBuffer(8) });

test("BUG: music chosen in the planner, then another program opened before it is read, replaces that other program", async () => {
  const { store, get } = setup({ programs: [prog("prog-a", "Alpha"), prog("prog-b", "Bravo")], hash: "#p=prog-a&v=timeline" });
  let finish;
  globalThis.AudioContext = class {
    decodeAudioData() { return new Promise((r) => (finish = r)); }
    close() {}
  };
  await import(`../public/js/programs.js?s=${++seq}`);
  const main = get("main");
  const t = new El("pg-music");
  t.files = [audioFile()];
  main.fire("change", { target: t });
  await wait();
  /* Meanwhile the skater goes back and opens Bravo. */
  globalThis.location.hash = "";
  main.fire("click", { target: target({ act: "home" }) });
  main.fire("click", { target: target({ act: "open", id: "prog-b" }) });
  assert.equal(globalThis.location.hash.includes("prog-b"), true, "Bravo is open");
  finish({ duration: 100, getChannelData: () => new Float32Array(1000).fill(0.5) });
  await wait(100);
  const saved = JSON.parse(store.get("skatelodge.programs.v1")).programs;
  assert.deepEqual(saved.map((p) => p.name).sort(), ["Alpha", "Bravo"], "both programs are still kept");
});

test("BUG: 'Start with just the music' makes a 41st program that the phone does not keep", async () => {
  const programs = Array.from({ length: 40 }, (_, i) => prog(`prog-${i}`, `Program ${i}`));
  const { store, get } = setup({ programs });
  globalThis.AudioContext = class {
    decodeAudioData() { return Promise.resolve({ duration: 90, getChannelData: () => new Float32Array(1000).fill(0.5) }); }
    close() {}
  };
  await import(`../public/js/music.js?s=${++seq}`);
  const main = get("main");
  const t = new El("x");
  t.dataset.file = "new";
  t.files = [audioFile("Mine.mp3")];
  main.fire("change", { target: t });
  await wait(60);
  get("fresh-name").value = "Forty-first";
  get("fresh-kind").value = "free";
  main.fire("click", { target: target({ act: "fresh" }) });
  await wait(100);
  const { cleanPrograms } = await import("../public/js/program/plan.js");
  const kept = cleanPrograms(JSON.parse(store.get("skatelodge.programs.v1")).programs);
  assert.equal(kept.length, 40, "the planner's limit is 40");
  assert.ok(kept.some((p) => p.name === "Forty-first") || !JSON.parse(store.get("skatelodge.programs.v1")).programs.some((p) => p.name === "Forty-first"),
    "a program is either refused up front or kept; it must not be written and then dropped on the next read");
});
