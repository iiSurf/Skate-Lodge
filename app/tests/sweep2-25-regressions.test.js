/* Sweep 2, slice 25 (regressions from the screen-reader/focus/tap-area pass, group A, re-checked at 3bdc2c3). Tests named
   "BUG:" fail against the current code. The pretend Practice page is copied from tests/sweep-05-sessions.test.js. */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as M from "../public/js/sessions/model.js";
import { clearOnChange } from "../public/js/formmsg.js";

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
    confirm: () => true,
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

const src = (p) => readFileSync(new URL(p, PUB), "utf8");
const css = (p) => src(`css/${p}`).replace(/\/\*[\s\S]*?\*\//g, "");
const LIST = "skatelodge.rinks.v1", LAST = "skatelodge.lastRink.v1";
const RINKS = [{ id: "a", name: "Rink A" }, { id: "b", name: "Rink B" }];

async function saveOnPractice(store) {
  const p = await openPractice(page({ store }));
  await wait(20);
  p.$("log-save").click();
  await wait(100);
  for (let i = 0; i < 5; i++) {
    for (const d of p.body.children.filter((c) => c && c.tagName === "DIALOG" && c.open)) d.close();
    await wait(10);
  }
  return JSON.parse(store.get(KEY)).sessions.find((s) => s.id === "t1");
}

/* ---------- 25-a: the 05-a fix carries minutes, note and pair, but not the rink ---------- */

test("BUG: a rink changed on the Sessions page is undone when Practice then saves the carried-on timed draft (05-a fix leaves the rink out)", async () => {
  const day = dayOf(new Date());
  const base = { id: "t1", date: day, minutes: 60, note: "", skates: "", timed: true, entries: [], startedAt: new Date(Date.now() - 3600e3).toISOString(), endedAt: new Date().toISOString() };
  const store = new Map([
    [LIST, JSON.stringify(RINKS)],
    [LAST, JSON.stringify(RINKS[1])],
    /* Sessions, Edit: "Where" changed from Rink B to Rink A, saved a moment ago (only the log is written). */
    [KEY, JSON.stringify({ schema: 1, plan: { bookedMin: 60, items: [] }, sessions: [{ ...base, rink: RINKS[0], savedAt: new Date().toISOString() }] })],
    [DRAFT, JSON.stringify({ ...base, rink: RINKS[1], savedAt: new Date(Date.now() - 60e3).toISOString() })],
  ]);
  const kept = await saveOnPractice(store);
  assert.equal(kept.rink?.id, "a", `the edited rink survives a save on Practice; it came back as ${JSON.stringify(kept.rink)}`);
});

test("BUG: the rink chosen in Home's After skating sheet is replaced by the last remembered rink when Log today saves the same session", async () => {
  const day = dayOf(new Date());
  const saved = { id: "t1", date: day, minutes: 60, note: "", skates: "", timed: true, entries: [], rink: RINKS[0], savedAt: new Date().toISOString(), startedAt: new Date(Date.now() - 3600e3).toISOString(), endedAt: new Date().toISOString() };
  /* End session: the sheet saved Rink A (placeIn never writes the remembered rink); last week's log remembered Rink B. */
  const store = new Map([
    [LIST, JSON.stringify(RINKS)],
    [LAST, JSON.stringify(RINKS[1])],
    [KEY, JSON.stringify({ schema: 1, plan: { bookedMin: 60, items: [] }, sessions: [saved] })],
    [DRAFT, JSON.stringify(saved)],
  ]);
  const kept = await saveOnPractice(store);
  assert.equal(kept.rink?.id, "a", `the session stays at the rink End session saved; it came back as ${JSON.stringify(kept.rink)}`);
});

/* ---------- 25-b: the shop link's bigger tap area covers the vote buttons on a waiting shop ---------- */

test("BUG: a waiting shop's site link, given 13px of invisible tap area, sits 6px under This is wrong / That's right and takes the bottom of both", () => {
  const app = css("app.css"), sk = css("skates.css"), shops = src("js/shops.js");
  const inset = /:where\([^)]*\.sh-site[^)]*\)::after\s*\{[^}]*inset:\s*-(\d+)px/.exec(app);
  assert.ok(inset, "the hit area rule is there");
  const reach = Number(inset[1]);
  /* drawWaiting(): the vote row, then the site link straight under it, in the card's grid. */
  const wait_ = shops.slice(shops.indexOf("function drawWaiting"), shops.indexOf("async function answer"));
  assert.match(wait_, /card\.append\(acts\);\s*if \(w\.site\) card\.append\(siteLink\(w\)\);/);
  const gap = Number(/\.sh-card\s*\{[^}]*gap:\s*(\d+)px/.exec(sk)[1]);
  /* A grid item stretches to the card's width unless told not to, so the area spans both buttons. */
  const narrowed = /\.sh-site\s*\{[^}]*justify-self/.test(sk) || /\.sh-wait[^{]*\.sh-site/.test(sk + app);
  assert.ok(reach <= gap || narrowed, `the link's tap area reaches ${reach}px up, the gap above it is ${gap}px: ${reach - gap}px of each vote button opens the shop's site instead`);
});

/* ---------- 25-c: the kiss and cry's personal best ---------- */

test("BUG: the personal best's '3 stars' label is put on a plain span, which VoiceOver ignores (it reads 'black star' three times)", () => {
  const k = src("js/game/kisscry.js");
  const fn = k.slice(k.indexOf("function row("), k.indexOf("export function showKissAndCry"));
  assert.match(fn, /v\.setAttribute\("aria-label", said\)/);
  assert.match(fn, /v\.setAttribute\("role", "(img|text)"\)/, "an aria-label on a span with no role is not read (Sessions gives its stars role=img for this)");
});

test("BUG: the kiss and cry tells a screen reader '1 minutes on the ice'", () => {
  const k = src("js/game/kisscry.js");
  const line = /const boardWords = \[`\$\{numbers\.minutes\} ([^`]*)`/.exec(k);
  assert.ok(line, "the spoken scoreboard is built from the minutes");
  assert.doesNotMatch(line[1], /^minutes on the ice$/, "one minute is said as 'minutes' (the line beside it says '1 skill', and the week sheet says '1 minute')");
});

/* ---------- 25-d: 02-a fixed on the Ice page, not on Home ---------- */

test("BUG: Home's 'Your next ice' still reads the day and the time from the phone's clock, while the Ice page now uses Pacific time", () => {
  const h = src("js/home.js"), w = src("js/week.js");
  assert.match(w, /minutesIn\(ZONE, now\)/, "the Ice page counts minutes in Pacific time (round-1 fix)");
  const start = h.slice(h.indexOf("async function start"), h.indexOf("/* A new skater with nothing set up"));
  assert.doesNotMatch(start, /nextPicked\([^)]*now\.getHours\(\)/, "Home passes the phone's hours to nextPicked: a New York phone at 1 am drops a 10 pm Pacific session the Ice page still shows");
  assert.doesNotMatch(start, /const today = todayISO\(now\)/, "Home's today (and so its two weeks of /api/week) is the phone's date, not the rinks'");
});

/* ---------- what holds (passing) ---------- */

test("Sessions' 'Logged' fix: a row says its times, or why there are none, and never 'Logged, no times' for a timed session", () => {
  const at = (h, m) => new Date(2026, 11, 12, h, m).toISOString();
  assert.match(M.whenLine({ timed: true, minutes: 60, startedAt: at(19, 15), endedAt: at(20, 15) }), /7:15 – 8:15 pm/);
  assert.equal(M.whenLine({ timed: false, minutes: 45 }), "Logged, no times");
  assert.equal(M.whenLine({ timed: true, minutes: 0 }), "Under a minute on the clock");
  assert.equal(M.whenLine({ timed: true, minutes: 240 }), "Counted by New ice session");
  assert.equal(M.whenLine(null), "Logged, no times");
});

test("formmsg: an old message goes on a change or a button tap, before the button's own handler writes a new one", () => {
  const listeners = {};
  const box = { addEventListener: (t, f, cap) => (listeners[t] ||= []).push([f, cap]) };
  const msg = { textContent: "Choose the rink." };
  clearOnChange(box, msg);
  for (const t of ["input", "change", "click"]) assert.ok(listeners[t]?.every(([, cap]) => cap === true), `${t} listens on the way down`);
  listeners.input[0][0]({});
  assert.equal(msg.textContent, "");
  msg.textContent = "Check the day.";
  listeners.click[0][0]({ target: { closest: () => null } });
  assert.equal(msg.textContent, "Check the day.", "a tap on plain text keeps it");
  listeners.click[0][0]({ target: { closest: (s) => (s.includes("button") ? {} : null) } });
  assert.equal(msg.textContent, "");
  clearOnChange(null, msg);
  clearOnChange(box, null);
});

test("Practice: controls drawn again carry data-focus keys that are unique per skill and outcome", () => {
  const p = src("js/practice.js");
  for (const key of ["plan|${it.skillId}|up", "plan|${it.skillId}|down", "plan|${it.skillId}|remove", "add|${id}", "log|${e.skillId}|${k}|-", "log|${e.skillId}|${k}|+"]) {
    assert.ok(p.includes("`" + key + "`"), key);
  }
  assert.match(src("practice.html"), /<summary[^>]*data-focus="adder"/, "Remove of the last skill and Add of the last one send the focus to Add skills");
});

/* ---------- the separate review's findings (2026-12-22) ---------- */

test("\"Not at a rink\" chosen in Log today for a timed session is still there after the page is left and opened again", async () => {
  const base = { id: "t1", date: dayOf(new Date()), minutes: 60, note: "", skates: "", timed: true, entries: [], savedAt: new Date(Date.now() - 60e3).toISOString() };
  const store = new Map([
    [LIST, JSON.stringify(RINKS)],
    [KEY, JSON.stringify({ schema: 1, plan: { bookedMin: 60, items: [] }, sessions: [{ ...base, rink: RINKS[0] }] })],
    [DRAFT, JSON.stringify({ ...base, rink: null, rinkHere: true, savedAt: new Date().toISOString() })],
  ]);
  assert.equal((await saveOnPractice(store)).rink, null);
});
test("an older stored draft with no rink of its own takes the saved session's", async () => {
  const base = { id: "t1", date: dayOf(new Date()), minutes: 60, note: "", skates: "", timed: true, entries: [], savedAt: new Date(Date.now() - 60e3).toISOString() };
  const store = new Map([
    [LIST, JSON.stringify(RINKS)],
    [KEY, JSON.stringify({ schema: 1, plan: { bookedMin: 60, items: [] }, sessions: [{ ...base, rink: RINKS[0] }] })],
    [DRAFT, JSON.stringify({ ...base, savedAt: new Date().toISOString() })],
  ]);
  assert.equal((await saveOnPractice(store)).rink?.id, "a");
});
