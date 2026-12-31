/* Sweep 05: practice, sessions history, After skating sheet. Tests named "BUG:" fail against the current code. */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "./ask-answer.mjs"; // the pages' questions
import { cleanLog, OUTCOMES, toCSV, safeCell } from "../public/js/practice/log.js";
import * as M from "../public/js/sessions/model.js";

const PUB = new URL("../public/", import.meta.url);
const HTML = readFileSync(new URL("practice.html", PUB), "utf8");
const IDS = new Set([...HTML.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
const KEY = "skatelodge.practice.v1", DRAFT = "skatelodge.practice.v1.draft";
const noop = () => {};
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
let ended = false;
after(() => { ended = true; });
class El {
  constructor(tag = "div", id = "") {
    this.tagName = tag.toUpperCase();
    this.id = id;
    this.children = [];
    this.attrs = {};
    this.listeners = {};
    this.hidden = false;
    this.value = "";
    this._text = "";
    this.disabled = false;
    this.dataset = {};
    this.style = { setProperty: noop };
    const cls = new Set();
    this.classList = { add: (...c) => c.forEach((x) => cls.add(x)), remove: (...c) => c.forEach((x) => cls.delete(x)), contains: (c) => cls.has(c), toggle: noop };
    this.parent = null;
    this.open = false;
  }
  get textContent() {
    return this._text + this.children.map((c) => (typeof c === "string" ? c : c.textContent)).join("");
  }
  set textContent(v) {
    this._text = String(v);
    this.children = [];
  }
  append(...n) {
    for (const c of n) {
      if (c && typeof c === "object") c.parent = this;
      this.children.push(c);
    }
  }
  prepend(...n) {
    this.children.unshift(...n);
  }
  replaceChildren(...n) {
    this._text = "";
    this.children = [];
    this.append(...n);
  }
  replaceWith(n) {
    if (!this.parent) return;
    const i = this.parent.children.indexOf(this);
    if (i >= 0) this.parent.children[i] = n;
  }
  addEventListener(t, f) {
    (this.listeners[t] ||= []).push(f);
  }
  removeEventListener() {}
  setAttribute(k, v) {
    this.attrs[k] = String(v);
  }
  getAttribute(k) {
    return this.attrs[k] ?? null;
  }
  removeAttribute(k) {
    delete this.attrs[k];
  }
  querySelectorAll() {
    return [];
  }
  querySelector() {
    return null;
  }
  closest() {
    return new El("label");
  }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this);
  }
  fire(type, ev = {}) {
    return Promise.all((this.listeners[type] || []).map((f) => f({ target: this, preventDefault: noop, ...ev })));
  }
  /* As in a browser, a disabled button can't be tapped. */
  click() {
    return this.disabled ? Promise.resolve() : this.fire("click");
  }
  focus() {}
  showModal() {
    this.open = true;
  }
  close() {
    this.open = false;
    this.fire("close");
  }
  getContext() {
    return new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === "measureText" ? () => ({ width: 10 }) : typeof k === "string" && k.startsWith("create") ? () => ({ addColorStop: noop }) : noop), set: (t, k, v) => ((t[k] = v), true) });
  }
  toBlob(cb) {
    cb(null);
  }
  get selectedOptions() {
    const o = this.children.find((c) => c && c.value === this.value);
    return o ? [o] : [];
  }
  get nextElementSibling() {
    return new El("span");
  }
  get offsetWidth() {
    return 0;
  }
  set innerHTML(v) {
    this._text = String(v);
  }
}

/* A fresh page. `store` is the phone's localStorage (a Map, so two tabs can share one). */
function page({ store = new Map(), lists = true, idb = null } = {}) {
  const byId = new Map(), body = new El("body"), win = {};
  const document = {
    getElementById: (id) => {
      if (!IDS.has(id)) return null;
      if (!byId.has(id)) byId.set(id, new El("div", id));
      return byId.get(id);
    },
    createElement: (t) => new El(t),
    createElementNS: (_, t) => new El(t),
    body,
    documentElement: new El("html"),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: noop,
    visibilityState: "visible",
  };
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    key: (i) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
  };
  Object.assign(globalThis, {
    document,
    window: globalThis,
    localStorage,
    sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    Option: class extends El {
      constructor(text = "", value = "") {
        super("option");
        this.textContent = text;
        this.value = value;
      }
    },
    matchMedia: () => ({ matches: false, addEventListener: noop }),
    /* Each frame is far in the future, so an animation (or the making of a video) is over in one frame. */
    requestAnimationFrame: (f) => (ended ? 0 : setTimeout(() => f(performance.now() + 1e7), 4)),
    cancelAnimationFrame: (id) => clearTimeout(id),
    alert: noop,
    innerWidth: 390,
    innerHeight: 844,
    devicePixelRatio: 2,
    location: { pathname: "/practice", hash: "", search: "", origin: "http://127.0.0.1" },
    addEventListener: (t, f) => (win[t] ||= []).push(f),
    removeEventListener: noop,
    dispatchEvent: noop,
    print: noop,
    fetch: async (url) => {
      const u = String(url);
      if (lists && u.startsWith("/data/")) return { ok: true, json: async () => JSON.parse(readFileSync(new URL("." + u, PUB), "utf8")) };
      throw new TypeError("Failed to fetch");
    },
  });
  Object.defineProperty(globalThis, "navigator", { value: { storage: { persist: async () => false }, onLine: true }, configurable: true, writable: true });
  delete globalThis.supabase;
  if (idb) globalThis.indexedDB = idb;
  else delete globalThis.indexedDB;
  const $ = (id) => document.getElementById(id);
  return { document, store, body, win, $, fireWindow: (type, ev) => (win[type] || []).forEach((f) => f({ type, ...ev })) };
}

let opened = 0;
async function openPractice(p) {
  await import(new URL(`js/practice.js?sweep=${++opened}`, PUB));
  return p;
}
const dayOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

test("BUG: a Sessions-page edit of a timed session is undone when Practice then saves its carried-on draft", async () => {
  const day = dayOf(new Date());
  const base = { id: "t1", date: day, note: "", rink: null, skates: "", timed: true, entries: [], startedAt: new Date(Date.now() - 3600e3).toISOString(), endedAt: new Date().toISOString() };
  /* The skater fixed the minutes to 70 on the Sessions page: only the log is written, the carried-on draft still says 65, saved a minute before (dated in the same instant, a slow computer made it the newer one). */
  const store = new Map([
    [KEY, JSON.stringify({ schema: 1, plan: { bookedMin: 60, items: [] }, sessions: [{ ...base, minutes: 70, savedAt: new Date().toISOString() }] })],
    [DRAFT, JSON.stringify({ ...base, minutes: 65, savedAt: new Date(Date.now() - 60e3).toISOString() })],
  ]);
  const p = await openPractice(page({ store }));
  p.$("log-save").click();
  await wait(100);
  for (let i = 0; i < 5; i++) { for (const d of p.body.children.filter((c) => c.tagName === "DIALOG" && c.open)) d.close(); await wait(10); }
  const kept = JSON.parse(store.get(KEY)).sessions.find((s) => s.id === "t1");
  assert.equal(kept.minutes, 70, "the edited minutes survive");
});

test("BUG: the Today option of Off the ice goes stale after midnight (built once at load)", async () => {
  const RealDate = Date;
  const start = new RealDate(2026, 11, 13, 23, 59, 0).getTime();
  let skew = 0;
  globalThis.Date = class extends RealDate {
    constructor(...a) { a.length ? super(...a) : super(RealDate.now() + skew + (start - RealDate.now())); }
    static now() { return RealDate.now() + skew + (start - RealDate.now()); }
  };
  try {
    const p = await openPractice(page({ store: new Map() }));
    const first = p.$("of-day").children[0].value;
    assert.equal(first, "2026-12-13");
    skew = 10 * 60e3; /* 00:09 on the 14th */
    assert.equal(new Date().getDate(), 14);
    /* A page can't see the clock change by itself: the list is drawn again when the skater opens it (focus, pointerdown) or
       the page comes back into view. Opening the list is what a skater does, so the test fires it, then reads (the owner,
       2026-12-13: "Yes, correct them"; before, it read in the same instant, which no page could pass). */
    await p.$("of-day").fire("focus");
    assert.equal(p.$("of-day").children[0].value, "2026-12-14", "Today is now the 14th");
  } finally {
    globalThis.Date = RealDate;
  }
});

test("BUG: a jump's tries bar never has a negative part", () => {
  const bar = M.triesBar({ landed: 1, "two-footed": 199, "stepped-out": 0, "under-rotated": 0, popped: 0, fell: 0 });
  assert.ok(bar.not >= 0 && bar.landed + bar.nearly + bar.not === 100, JSON.stringify(bar));
});

test("BUG: cutting a long note never leaves half of an emoji", () => {
  const note = "a".repeat(999) + "😀";
  const s = cleanLog({ schema: 1, sessions: [{ id: "x", date: "2026-12-12", minutes: 5, note, entries: [] }] }).sessions[0];
  assert.ok(s.note.isWellFormed(), "a lone surrogate would make the account refuse the row");
});

test("CSV: formula starts, quotes and newlines are made safe", () => {
  for (const c of ["=1+1", "+1", "-1", "@a", "\t=1", "  =1", "\n=1"]) assert.match(safeCell(c), /^"?'/, c);
  assert.equal(safeCell('a"b'), '"a""b"');
  const log = cleanLog({ schema: 1, sessions: [{ id: "x", date: "2026-12-12", minutes: 5, note: "=cmd", entries: [{ skillId: "s", stars: 2, note: "@x\nline" }] }] });
  const csv = toCSV(log, () => null);
  assert.ok(csv.includes("'=cmd") && csv.includes('"\'@x\nline"'));
});

test("sessions model: crossing midnight reads as two clock times; ended-before-started has none", () => {
  const s = { startedAt: new Date(2026, 11, 12, 23, 30).toISOString(), endedAt: new Date(2026, 11, 13, 0, 15).toISOString() };
  assert.match(M.timeRange(s), /^11:30 pm to 12:15 am$/);
  assert.deepEqual(cleanLog({ schema: 1, sessions: [{ id: "x", date: "2026-12-12", minutes: 5, entries: [], startedAt: s.endedAt, endedAt: s.startedAt }] }).sessions[0].startedAt, undefined);
});
