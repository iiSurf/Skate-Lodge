/* The practice log and what follows a saved session: fixes from the bug hunt (2026-12-04). Each test is for one finding
   of that hunt (PR-n) and fails without its fix. The page's own code (practice.js, celebrate.js) runs on a small fake
   page below, since it needs a browser; the log's rules run as they are. */

import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "./ask-answer.mjs"; // the pages' questions
import { cleanLog, skillStats, STAR_NAMES, OUTCOMES, MAX_SESSIONS, FIRST_DAY } from "../public/js/practice/log.js";
import { sessionNumbers } from "../public/js/game/xp.js";

const PUB = new URL("../public/", import.meta.url);
const HTML = readFileSync(new URL("practice.html", PUB), "utf8");
const IDS = new Set([...HTML.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
const KEY = "skatelodge.practice.v1", DRAFT = "skatelodge.practice.v1.draft";
const JUMP = "free-skate-1.toe-loop", MOVE = "pre-free-skate.mazurka";
const tries = (o = {}) => Object.fromEntries(OUTCOMES.map((k) => [k, o[k] || 0]));
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const noop = () => {};
/* Once the tests are done, no more frames: an animation left open by a failed test can't keep the run going. */
let ended = false;
after(() => {
  ended = true;
});

/* ---------- a small fake page: only what the practice page, the kiss and cry and the celebration touch ---------- */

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
/* Runs the real practice.js on the page (a new copy of the module each time, as a new tab would). */
async function openPractice(p) {
  await import(new URL(`js/practice.js?tab=${++opened}`, PUB));
  return p;
}

const find = (node, ok) => {
  if (!node || typeof node !== "object") return null;
  if (ok(node)) return node;
  for (const c of node.children) {
    const f = find(c, ok);
    if (f) return f;
  }
  return null;
};
const findAll = (node, ok, out = []) => {
  if (!node || typeof node !== "object") return out;
  if (ok(node)) out.push(node);
  for (const c of node.children) findAll(c, ok, out);
  return out;
};
const stored = (store) => JSON.parse(store.get(KEY));
const dialogs = (p) => p.body.children.filter((c) => c.tagName === "DIALOG" && c.open);
/* Closes the kiss and cry, and any celebration that opens after it, so nothing is left running. */
async function closeAll(p) {
  for (let i = 0; i < 5; i++) {
    for (const d of dialogs(p)) d.close();
    await wait(10);
  }
}
/* The star buttons on the n-th line of tonight's log. */
const starsOn = (p, n = 0) => p.$("log-list").children[n].children.find((c) => c.attrs && c.attrs.role === "radiogroup");
const session = (id, date, savedAt, stars = 3, skillId = MOVE) => ({ id, date, savedAt, minutes: 60, note: "", rink: null, entries: [{ skillId, tries: null, stars, target: null, note: "" }] });
const logWith = (sessions, items = [{ skillId: MOVE, target: null }]) => JSON.stringify({ schema: 1, plan: { bookedMin: 60, items }, sessions });

/* ---------- PR-6 and PR-15: the celebration's video ---------- */

/* The celebration with a phone that can record: every canvas remembers the words on the last frame drawn on it. */
async function celebration() {
  const p = page();
  const drawn = new Map();
  const make = p.document.createElement;
  p.document.createElement = (tag) => {
    const e = make(tag);
    if (tag === "canvas") {
      e.captureStream = () => ({});
      drawn.set(e, []);
      Object.defineProperty(e, "width", { set: () => drawn.set(e, []), get: () => 1080 });
      e.getContext = () => new Proxy({}, { get: (t, k) => (k === "fillText" ? (s) => drawn.get(e).push(String(s)) : k === "measureText" ? () => ({ width: 10 }) : typeof k === "string" && k.startsWith("create") ? () => ({ addColorStop: noop }) : k in t ? t[k] : noop), set: (t, k, v) => ((t[k] = v), true) });
    }
    return e;
  };
  globalThis.MediaRecorder = class {
    static isTypeSupported(t) {
      return t === "video/mp4";
    }
    start() {}
    stop() {
      setTimeout(() => this.onstop?.(), 0);
    }
  };
  const { celebrate } = await import(new URL("js/celebrate/celebrate.js", PUB));
  celebrate({ heading: "First landed waltz jump!", name: "x", card: { label: "FIRST LANDED", title: "Waltz jump", when: "Friday, December 4, 2026 · 7:40 PM", rink: "North Star Ice", since: "", stamps: [{ big: "1st", small: "landed" }], measure: null, moment: null, emblem: "jump" } });
  const dialog = p.body.children.find((c) => c.tagName === "DIALOG");
  const button = (text) => find(dialog, (n) => n.tagName === "BUTTON" && n.textContent === text);
  /* The words on the last frame of the newest video made. */
  const video = () => drawn.get([...drawn.keys()].filter((c) => c.className === "offstage").at(-1)) || [];
  return { p, dialog, button, video, saveVid: button("Save the animation"), rink: button("Rink") };
}

test("PR-6: what goes on the card can't change while its video is being made, so the video matches the chips", async () => {
  const c = await celebration();
  const making = c.saveVid.click();
  assert.equal(c.rink.disabled, true, "the chips wait while the video is made");
  await c.rink.click();
  assert.equal(c.rink.getAttribute("aria-pressed"), "true", "a tap on Rink while the video is made changes nothing");
  await making;
  assert.equal(c.saveVid.textContent, "Save the video");
  assert.equal(c.rink.disabled, false, "the chips work again once the video is ready");
  assert.ok(c.video().includes("at North Star Ice"), "the video shows the rink, as the chip says");
  /* Leaving the rink off now throws the video away; the next one is made without it. */
  await c.rink.click();
  assert.equal(c.rink.getAttribute("aria-pressed"), "false");
  assert.equal(c.saveVid.textContent, "Save the animation");
  await c.saveVid.click();
  assert.ok(!c.video().includes("at North Star Ice"), "a rink left off is not on the video");
  c.dialog.close();
});

test("PR-15: after the phone turns, the button goes back to \"Save the animation\" (the video made at the old shape is gone)", async () => {
  const c = await celebration();
  await c.saveVid.click();
  assert.equal(c.saveVid.textContent, "Save the video");
  c.p.fireWindow("resize");
  assert.equal(c.saveVid.textContent, "Save the animation");
  assert.equal(c.saveVid.className, "btn btn--glass");
  c.dialog.close();
});

/* ---------- PR-7: the skill lists can't load ---------- */

test("PR-7: when the skill lists can't load, the log still works: sessions counted, Save says so, and tonight's tries are kept", async () => {
  const store = new Map([
    [KEY, logWith([{ ...session("a1", "2026-12-01", "2026-12-01T20:00:00.000Z"), note: "Good night" }], [{ skillId: JUMP, target: null }])],
    [DRAFT, JSON.stringify({ id: "d1", date: "2026-12-01", savedAt: "2026-12-01T20:00:00.000Z", minutes: 60, note: "", entries: [{ skillId: JUMP, tries: tries({ landed: 2, fell: 1 }), stars: 0, target: null, note: "" }] })],
  ]);
  const p = page({ store, lists: false });
  await openPractice(p);
  assert.match(p.$("add-list").textContent, /couldn't be loaded/);
  /* The list of sessions is on the Sessions page now (2026-12-13); Your skills still counts the stored one. */
  assert.match(p.$("skills").textContent, /1 session/, "the stored session is counted");
  assert.deepEqual(JSON.parse(store.get(DRAFT)).entries[0].tries, tries({ landed: 2, fell: 1 }), "tonight's tries on a jump are not wiped");
  p.$("log-save").click();
  await wait(20);
  assert.match(p.$("log-msg").textContent, /^Saved\./);
  assert.equal(dialogs(p).length, 1, "the kiss and cry opens");
  assert.equal(stored(store).sessions.length, 2);
  await closeAll(p);
});

/* ---------- PR-8: a full log ---------- */

test("PR-8: with 2,000 sessions kept, Save says the log is full and keeps every session and tonight's log", async () => {
  const many = [];
  for (let i = 0; i < MAX_SESSIONS; i++) {
    const d = new Date(Date.UTC(2021, 0, 1) + i * 86400000).toISOString();
    many.push(session("s" + i, d.slice(0, 10), d));
  }
  const store = new Map([[KEY, logWith(many)]]);
  const p = page({ store });
  await openPractice(p);
  await starsOn(p).children[2].click();
  const draftId = JSON.parse(store.get(DRAFT)).id;
  p.$("log-save").click();
  await wait(20);
  assert.match(p.$("log-msg").textContent, /Your log is full: it keeps 2,000 sessions\. Delete an old session/);
  assert.equal(dialogs(p).length, 0, "no kiss and cry for a session that wasn't kept");
  const kept = stored(store).sessions.map((s) => s.id);
  assert.equal(kept.length, MAX_SESSIONS);
  assert.deepEqual(new Set(kept), new Set(many.map((s) => s.id)), "every session kept before is still kept");
  const draft = JSON.parse(store.get(DRAFT));
  assert.equal(draft.id, draftId, "tonight's log waits, to be saved once there's room");
  assert.equal(draft.entries[0].stars, 3);
});

/* ---------- minutes or a note alone (the outside check, 2026-12-27) ---------- */

test("a night with only its minutes or a note saves, with or without a plan; an untouched log never saves the plan's hour", async () => {
  for (const items of [[{ skillId: MOVE, target: null }], []]) {
    const store = new Map([[KEY, logWith([], items)]]), save = async (p) => { p.$("log-save").click(); await wait(20); };
    let p = page({ store });
    await openPractice(p);
    assert.notEqual(p.$("log-save").disabled, true, "never a button that does nothing");
    await save(p);
    assert.equal(p.$("log-msg").textContent, "Log a skill, change the minutes or write a note first.");
    assert.equal(stored(store).sessions.length, 0);
    p.$("log-minutes").value = "45";
    await p.$("log-minutes").fire("change");
    p = page({ store });
    await openPractice(p); // the page left and opened again: still changed here
    await save(p);
    assert.deepEqual(stored(store).sessions.map((x) => [x.minutes, x.entries.length, "minutesHere" in x]), [[45, 0, false]]);
    await closeAll(p);
    await save(p);
    assert.equal(stored(store).sessions.length, 1, "the next log starts untouched");
    p.$("log-note").value = "Good edges";
    await p.$("log-note").fire("input");
    await save(p);
    assert.deepEqual(stored(store).sessions.map((x) => x.note).sort(), ["", "Good edges"]);
    await closeAll(p);
  }
});

test("the planned minutes typed again count as the skater's own, and last night's minutes keep last night's date", async () => {
  const store = new Map([[KEY, logWith([], [])]]);
  let p = page({ store });
  await openPractice(p);
  await p.$("log-minutes").fire("input"); // 60 over 60: no change event comes
  p.$("log-save").click();
  await wait(20);
  assert.deepEqual(stored(store).sessions.map((x) => x.minutes), [60]);
  await closeAll(p);
  /* Typed, not left yet, when another tab or a sync draws the log again: what was typed stays, and is what Save keeps. */
  const two = new Map([[KEY, logWith([], [])]]);
  p = page({ store: two });
  await openPractice(p);
  p.$("log-minutes").value = "45";
  await p.$("log-minutes").fire("input");
  two.set(KEY, logWith([session("other", "2026-12-01", "2026-12-01T20:00:00.000Z")], []));
  p.fireWindow("storage", { key: KEY });
  await wait(20);
  assert.equal(String(p.$("log-minutes").value), "45");
  p.$("log-save").click();
  await wait(20);
  assert.deepEqual(stored(two).sessions.map((x) => x.minutes).sort(), [45, 60]);
  await closeAll(p);
  const old = new Map([[KEY, logWith([], [])], [DRAFT, JSON.stringify({ id: "d9", date: "2026-12-01", savedAt: "2026-12-02T07:40:00.000Z", minutes: 45, minutesHere: true, note: "", entries: [] })]]);
  p = page({ store: old });
  await openPractice(p);
  p.$("log-save").click();
  await wait(20);
  assert.deepEqual(stored(old).sessions.map((x) => [x.date, x.minutes]), [["2026-12-01", 45]]);
  await closeAll(p);
});

/* ---------- PR-9: a date before 2000 ---------- */

test("PR-9: a date on or before 1 January 2000 is refused when saving, and the date field starts at 2 January 2000", async () => {
  assert.equal(FIRST_DAY, "2000-01-02", "the account keeps dates after 2000-01-01");
  assert.match(HTML, new RegExp(`<input type="date" id="log-date" min="${FIRST_DAY}">`));
  for (const day of ["1999-12-31", "2000-01-01"]) {
    const store = new Map([[KEY, logWith([])]]);
    const p = page({ store });
    await openPractice(p);
    await starsOn(p).children[2].click();
    p.$("log-date").value = day;
    await p.$("log-date").fire("change");
    p.$("log-save").click();
    await wait(20);
    assert.equal(p.$("log-msg").textContent, "The date is before 2000. Check the year.", day);
    assert.equal(stored(store).sessions.length, 0, `${day} isn't kept`);
    assert.equal(dialogs(p).length, 0);
  }
  /* 2 January 2000 is fine. */
  const store = new Map([[KEY, logWith([])]]);
  const p = page({ store });
  await openPractice(p);
  await starsOn(p).children[2].click();
  p.$("log-date").value = FIRST_DAY;
  await p.$("log-date").fire("change");
  p.$("log-save").click();
  await wait(20);
  assert.deepEqual(stored(store).sessions.map((s) => s.date), [FIRST_DAY]);
  await closeAll(p);
});

/* ---------- PR-10: Practice open in two tabs ---------- */

/* Tab B opened first, then tab A; one storage for both, holding Monday's session. Tab A saves tonight's. */
async function twoTabs() {
  const store = new Map([[KEY, logWith([session("mon", "2026-12-01", "2026-12-01T20:00:00.000Z", 2)])]]);
  const b = await openPractice(page({ store }));
  const a = await openPractice(page({ store }));
  globalThis.document = a.document;
  await starsOn(a).children[2].click();
  a.$("log-save").click();
  await wait(20);
  await closeAll(a);
  const saved = stored(store).sessions.filter((s) => s.id !== "mon");
  assert.equal(saved.length, 1, "tab A saved it");
  globalThis.document = b.document;
  return { store, a, b, saved: saved[0] };
}

test("PR-10: a tap in the older tab never wipes a session saved in the other, even before it hears of it", async () => {
  const { store, b, saved } = await twoTabs();
  await starsOn(b).children[1].click();
  assert.deepEqual(stored(store).sessions.map((s) => s.id).sort(), ["mon", saved.id].sort(), "the session saved in tab A is still kept");
  /* Monday's session, deleted on the Sessions page (where sessions are deleted now, 2026-12-13), stays deleted once
     tab B hears of it; tab A's stays. */
  const log = stored(store);
  store.set(KEY, JSON.stringify({ ...log, sessions: log.sessions.filter((s) => s.id !== "mon") }));
  b.fireWindow("storage", { key: KEY, newValue: store.get(KEY) });
  await starsOn(b).children[2].click();
  assert.deepEqual(stored(store).sessions.map((s) => s.id), [saved.id]);
});

test("PR-10: the other tab shows the saved session at once, and its log starts fresh rather than offer it again", async () => {
  const { store, b, saved } = await twoTabs();
  b.fireWindow("storage", { key: KEY, newValue: store.get(KEY) });
  assert.match(b.$("skills").textContent, /2 sessions · last: getting there/, "tab B counts the session saved in tab A");
  await starsOn(b).children[3].click();
  const draft = JSON.parse(store.get(DRAFT));
  assert.notEqual(draft.id, saved.id, "tab B's log is a new session, not the one already saved");
  assert.deepEqual(stored(store).sessions.map((s) => s.id), ["mon", saved.id]);
});

/* ---------- PR-11: a double tap on Save ---------- */

test("PR-11: a quick second tap on Save opens no second kiss and cry", async () => {
  /* Jump Lab's store (IndexedDB) takes 60 ms to open, as on a phone. */
  const idb = {
    open() {
      const req = {};
      setTimeout(() => {
        req.result = {
          objectStoreNames: { contains: () => true },
          close() {},
          transaction() {
            const tx = { objectStore: () => ({ getAll() { const r = {}; setTimeout(() => { r.result = []; r.onsuccess?.(); setTimeout(() => tx.oncomplete?.(), 0); }, 0); return r; } }) };
            return tx;
          },
        };
        req.onsuccess?.();
      }, 60);
      return req;
    },
  };
  const store = new Map([[KEY, logWith([])]]);
  const p = await openPractice(page({ store, idb }));
  await starsOn(p).children[2].click();
  p.$("log-save").click();
  await wait(30);
  p.$("log-save").click();
  await wait(200);
  assert.equal(dialogs(p).length, 1, "one kiss and cry");
  assert.equal(stored(store).sessions.length, 1);
  await closeAll(p);
});

/* ---------- PR-12: the order skated ---------- */

test("PR-12: sessions are in the order skated: the list, the last rating, and the personal best, as in the database", async () => {
  /* Mon 2 stars, Wed 4 stars, then on Thursday the skater logs Tuesday's session, 3 stars. */
  const log = cleanLog({ schema: 1, plan: { bookedMin: 60, items: [] }, sessions: [
    session("mon", "2026-12-01", "2026-12-01T20:00:00Z", 2),
    session("wed", "2026-12-03", "2026-12-03T20:00:00Z", 4),
    session("tue", "2026-12-02", "2026-12-04T18:00:00Z", 3),
  ] });
  assert.deepEqual(log.sessions.map((s) => s.id), ["mon", "tue", "wed"]);
  assert.equal(STAR_NAMES[skillStats(log.sessions)[0].lastStars], "Solid", "the last rating is Wednesday's");
  const tue = log.sessions.find((s) => s.id === "tue");
  assert.deepEqual(sessionNumbers(tue, log.sessions.filter((s) => s.id !== "tue")).pb, { skillId: MOVE, stars: 3 }, "3 stars beats Monday's 2; Wednesday came after");
  const wed = log.sessions.find((s) => s.id === "wed");
  assert.equal(sessionNumbers(wed, log.sessions.filter((s) => s.id !== "wed")).pb?.stars, 4);
  /* Two sessions on one day: the one saved first comes first. */
  const day = cleanLog({ schema: 1, sessions: [session("late", "2026-12-02", "2026-12-02T21:00:00Z"), session("early", "2026-12-02", "2026-12-02T09:00:00Z")] });
  assert.deepEqual(day.sessions.map((s) => s.id), ["early", "late"]);
  /* Sorting never changes which sessions are kept. */
  assert.equal(cleanLog({ schema: 1, sessions: [...log.sessions].reverse() }).sessions.length, 3);
  /* The page's last rating is Wednesday's too (the list, newest first, is on the Sessions page now: sessions.test.js). */
  const store = new Map([[KEY, JSON.stringify(log)]]);
  const p = await openPractice(page({ store }));
  assert.match(p.$("skills").textContent, /3 sessions · last: solid/);
});

/* ---------- PR-14: more than 60 sessions ---------- */

/* The list moved from Practice to the Sessions page (the owner, 2026-12-13, design/layout-before-after.html). The fix
   holds there: the newest are listed, "Show older sessions" adds more, and each session has its own Delete. */
test("PR-14: every session can be seen and deleted on its own, on the Sessions page; Practice no longer lists them", async () => {
  assert.ok(!IDS.has("sessions") && !IDS.has("h-sessions"), "no list on Practice");
  const js = readFileSync(new URL("js/sessions.js", PUB), "utf8");
  assert.match(js, /btn\("Show older sessions", "ss-older"/);
  assert.match(js, /btn\("Delete", "btn btn--plain ss-btn", \(e\) => removeSession\(s, e\.currentTarget\)\)/);
  /* Practice still opens with a log of 61 sessions and counts them all. */
  const many = [];
  for (let i = 0; i < 61; i++) {
    const d = new Date(Date.UTC(2026, 0, 1) + i * 86400000).toISOString();
    many.push({ ...session("s" + i, d.slice(0, 10), d), note: `session ${i}` });
  }
  const p = await openPractice(page({ store: new Map([[KEY, logWith(many)]]) }));
  assert.match(p.$("skills").textContent, /61 sessions/);
});
