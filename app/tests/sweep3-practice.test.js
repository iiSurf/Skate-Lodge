/* Practice, Sessions, My skates, Warm-up, the week sheet and the skill page: fixes from the third sweep (2026-12-23). Each
   test is for one finding in SWEEP.md and fails without its fix. The pages' own code runs on a small fake page below,
   since it needs a browser. A page kept for Back is played by changing the store with no "storage" event, as a browser
   that doesn't send one leaves it, and then firing pageshow. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import "./ask-answer.mjs"; // the pages' questions
import * as S from "../public/js/skates/model.js";
import * as W from "../public/js/warmup/model.js";
import { cleanAches, addAche, ACHES_KEY } from "../public/js/practice/aches.js";
import { PUNCH_KEY, cleanPunch, punch } from "../public/js/practice/punch.js";
import { weekFacts, weekLine, headline, LOOKS } from "../public/js/game/weeksheet.js";

const PUB = new URL("../public/", import.meta.url);
const KEY = "skatelodge.practice.v1", DRAFT = "skatelodge.practice.v1.draft";
const MOVE = "pre-free-skate.mazurka", SKILL_2 = "free-skate-1.toe-loop";
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const noop = () => {};

/* The skill page: three.js's renderer is swapped for one that keeps the sizes it was given (Node has no WebGL), and
   account/auto.js answers as the owner, who sees unchecked cards. */
const three = new URL("vendor/three-0.160.0/three.module.min.js", PUB).href;
const url = (code) => `data:text/javascript,${encodeURIComponent(code)}`;
const SHIM = url(`export * from ${JSON.stringify(three)};
export class WebGLRenderer { constructor(o = {}) { this.canvas = o.canvas; } setPixelRatio() {} render() {}
  setSize(w) { (this.canvas.sizes ||= []).push(w); } }`);
const OWNER = url("export const gameCall = async (name) => name === 'am_i_owner' || (name === 'my_students' ? [] : null); export const autoSync = async () => null; export const syncSoon = async () => false;");
register(url(`export async function resolve(spec, ctx, next) {
  if (spec === "/vendor/three-0.160.0/three.module.min.js") return { url: ${JSON.stringify(SHIM)}, shortCircuit: true };
  if (spec === "./account/auto.js" && String(ctx.parentURL).includes("/js/skill.js")) return { url: ${JSON.stringify(OWNER)}, shortCircuit: true };
  if (spec.startsWith("/js/") || spec.startsWith("/vendor/")) return next(${JSON.stringify(PUB.href)} + spec.slice(1), ctx);
  return next(spec, ctx);
}`));

/* ---------- a small fake page ---------- */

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
  get firstChild() {
    return this.children[0] ?? null;
  }
  get lastChild() {
    return this.children.at(-1) ?? null;
  }
  scrollIntoView() {}
  get offsetWidth() {
    return 0;
  }
  set innerHTML(v) {
    this._text = String(v);
  }
}

/* What setInterval was given, so a test can let a minute pass; and the clock, moved on by `ahead`. */
let everyMinute = [], ahead = 0;
const RealDate = Date;
globalThis.Date = class extends RealDate {
  constructor(...a) {
    super(...(a.length ? a : [RealDate.now() + ahead]));
  }
  static now() {
    return RealDate.now() + ahead;
  }
};
const iso = (days = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

let opened = 0;
/* Opens a page's real script on a fake page with the ids its HTML has. */
async function open(name, { store = new Map(), hash = "" } = {}) {
  ahead = 0;
  everyMinute = [];
  const ids = new Set([...readFileSync(new URL(`${name}.html`, PUB), "utf8").matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const byId = new Map(), win = {}, doc = {}, body = new El("body");
  const search = (n, id) => {
    for (const c of n.children) if (c && typeof c === "object") {
      if (c.id === id) return c;
      const f = search(c, id);
      if (f) return f;
    }
    return null;
  };
  const document = {
    getElementById: (id) => {
      if (byId.has(id)) return byId.get(id);
      if (ids.has(id)) return byId.set(id, new El(id === "stage" || id === "rink" ? "canvas" : "div", id)).get(id);
      for (const n of [...byId.values(), body]) {
        const f = search(n, id);
        if (f) return f;
      }
      return null;
    },
    createElement: (t) => new El(t),
    createElementNS: (_, t) => new El(t),
    body,
    documentElement: new El("html"),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: (t, f) => (doc[t] ||= []).push(f),
    visibilityState: "visible",
  };
  Object.assign(globalThis, {
    document,
    window: globalThis,
    localStorage: {
      getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k),
      key: (i) => [...store.keys()][i] ?? null, get length() { return store.size; },
    },
    sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    Option: class extends El {
      constructor(text = "", value = "") {
        super("option");
        this.textContent = text;
        this.value = value;
      }
    },
    matchMedia: () => ({ matches: false, addEventListener: noop }),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: noop,
    setInterval: (f) => (everyMinute.push(f), 0),
    clearInterval: noop,
    alert: noop,
    scrollTo: noop,
    innerWidth: 390,
    innerHeight: 844,
    devicePixelRatio: 2,
    location: { pathname: `/${name}`, hash, search: "", origin: "http://127.0.0.1", reload: () => assert.fail("the page is never loaded again") },
    history: { replaceState: noop },
    addEventListener: (t, f) => (win[t] ||= []).push(f),
    removeEventListener: noop,
    dispatchEvent: noop,
    fetch: async (u) => {
      if (String(u).startsWith("/data/")) return { ok: true, json: async () => JSON.parse(readFileSync(new URL("." + u, PUB), "utf8")) };
      throw new TypeError("Failed to fetch");
    },
  });
  Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true, writable: true });
  delete globalThis.indexedDB;
  await import(new URL(`js/${name}.js?sweep3=${++opened}`, PUB));
  await wait(20);
  const fire = (list, t, e) => (list[t] || []).forEach((f) => f({ type: t, ...e }));
  return {
    store, body, win, $: document.getElementById,
    json: (k) => JSON.parse(store.get(k) ?? "null"),
    back: async () => (fire(win, "pageshow", { persisted: true }), wait(10)),
    seen: () => fire(doc, "visibilitychange"),
    fireWindow: (t, e) => fire(win, t, e),
  };
}
const findAll = (node, ok, out = []) => {
  if (!node || typeof node !== "object") return out;
  if (ok(node)) out.push(node);
  for (const c of node.children) findAll(c, ok, out);
  return out;
};
const buttons = (node, text) => findAll(node, (n) => n.tagName === "BUTTON" && (text === undefined || n.textContent === text));
const sheetOf = (p) => p.body.children.filter((c) => c.tagName === "DIALOG" && c.open).at(-1);
/* The star buttons of the first line in Log today, and in nothing else. */
const stars = (p) => findAll(p.$("log-list").children[0], (n) => n.attrs?.role === "radiogroup").flatMap((g) => buttons(g));

const session = (id, date, o = {}) => ({ id, date, savedAt: `${date}T20:00:00.000Z`, minutes: 60, note: "", rink: null, skates: "", timed: false, entries: [{ skillId: MOVE, tries: null, stars: 3, target: null, note: "" }], ...o });
const logOf = (sessions, items = [{ skillId: MOVE, target: null }]) => JSON.stringify({ schema: 1, plan: { bookedMin: 60, items }, sessions });
const times = (minutes) => ({ startedAt: new Date(Date.now() - minutes * 60000).toISOString(), endedAt: new Date().toISOString() });

/* ---------- B2: a deleted timed session ---------- */

test("B2: deleting a timed session takes Log today's half-written copy of it along", async () => {
  const s = session("t1", iso(), { minutes: 75, timed: true, ...times(75) });
  const store = new Map([[KEY, logOf([s])], [DRAFT, JSON.stringify(s)]]);
  const p = await open("sessions", { store, hash: "#s=t1" });
  await buttons(p.$("main")).find((b) => /^Delete/.test(b.textContent)).click();
  await wait(20);
  assert.deepEqual(p.json(KEY).sessions, []);
  assert.equal(store.get(DRAFT), undefined);
});

test("B2: another half-written log is left alone when a session is deleted", async () => {
  const store = new Map([[KEY, logOf([session("a1", iso(-1))])], [DRAFT, JSON.stringify(session("d1", iso()))]]);
  const p = await open("sessions", { store, hash: "#s=a1" });
  await buttons(p.$("main")).find((b) => /^Delete/.test(b.textContent)).click();
  await wait(20);
  assert.equal(p.json(DRAFT)?.id, "d1");
});

test("B2: a copy of a deleted timed session already left behind doesn't lock Practice to its day or come back", async () => {
  const old = session("t1", iso(-5), { minutes: 75, timed: true, ...times(75) });
  const p = await open("practice", { store: new Map([[KEY, logOf([])], [DRAFT, JSON.stringify(old)]]) });
  assert.equal(p.$("log-date").value, iso());
  assert.equal(p.$("log-date").disabled, false);
  await stars(p)[3].click();
  p.$("log-save").click();
  await wait(30);
  const [saved, ...more] = p.json(KEY).sessions;
  assert.equal(more.length, 0);
  assert.notEqual(saved.id, "t1");
  assert.deepEqual([saved.date, saved.timed], [iso(), false]);
});

test("B2: the next End session doesn't take the deleted session's id either", async () => {
  const p = await open("practice", { store: new Map([[KEY, logOf([])]]) });
  p.store.set(DRAFT, JSON.stringify(session("t1", iso(), { timed: true, ...times(75) })));
  const { saveTimed } = await import("../public/js/skates/store.js");
  const { session: s } = saveTimed({ day: iso(), minutes: 30, times: times(30) });
  assert.notEqual(s.id, "t1");
});

/* ---------- B3: open past midnight ---------- */

const DAY = 25 * 3600000; // a day, and an hour for the night the clocks go back
for (const [how, wake] of [["comes back into view", (p) => p.seen()], ["stays on screen", () => everyMinute.forEach((f) => f())]]) {
  test(`B3: an untouched log moves to the new day when the page ${how}, and so does the "Today" rest day`, async () => {
    const p = await open("practice", { store: new Map([[KEY, logOf([])]]) });
    const was = iso();
    ahead = DAY;
    wake(p);
    assert.notEqual(iso(), was);
    assert.equal(p.$("log-date").value, iso());
    await buttons(p.$("rest-days"))[0].click();
    assert.deepEqual(p.json(ACHES_KEY).rest, [iso()]);
    await stars(p)[3].click();
    p.$("log-save").click();
    await wait(30);
    assert.equal(p.json(KEY).sessions[0].date, iso());
  });
}

test("B3: a log with something in it keeps its day, and so does a day the skater picked", async () => {
  const p = await open("practice", { store: new Map([[KEY, logOf([])]]) });
  const was = iso();
  await stars(p)[3].click();
  ahead = DAY;
  p.seen();
  assert.equal(p.json(DRAFT).date, was, "something logged");
  const q = await open("practice", { store: new Map([[KEY, logOf([])]]) });
  q.$("log-date").value = was;
  await q.$("log-date").fire("change");
  ahead = DAY;
  q.seen();
  assert.equal(q.json(DRAFT).date, was, "picked");
  assert.equal(q.$("log-date").value, was);
});

test("B3: a timed session keeps its day", async () => {
  const s = session("t1", iso(), { entries: [], timed: true, ...times(60) });
  const p = await open("practice", { store: new Map([[KEY, logOf([s])], [DRAFT, JSON.stringify(s)]]) });
  ahead = DAY;
  p.seen();
  assert.equal(p.json(DRAFT).date, s.date);
});

/* ---------- B5: Back, and two tabs ---------- */

test("B5: Back to Practice after End session on Home keeps the counted minutes", async () => {
  const p = await open("practice", { store: new Map([[KEY, logOf([])]]) });
  await stars(p)[1].click();
  const { saveTimed } = await import("../public/js/skates/store.js");
  assert.ok(saveTimed({ day: iso(), minutes: 87, times: times(87) }).session);
  await p.back();
  await stars(p)[3].click();
  p.$("log-save").click();
  await wait(30);
  const all = p.json(KEY).sessions;
  assert.deepEqual(all.map((s) => [s.minutes, s.timed, Boolean(s.startedAt), s.entries[0].stars]), [[87, true, true, 4]]);
});

test("B5: Back to Practice keeps a deletion, an edit and the report card's picks made since", async () => {
  const p = await open("practice", { store: new Map([[KEY, logOf([session("a1", iso(-2)), session("a2", iso(-1))])]]) });
  p.store.set(KEY, logOf([session("a2", iso(-1), { minutes: 95 })], [{ skillId: MOVE, target: null }, { skillId: SKILL_2, target: null }]));
  await p.back();
  await stars(p)[3].click();
  const log = p.json(KEY);
  assert.deepEqual(log.sessions.map((s) => [s.id, s.minutes]), [["a2", 95]]);
  assert.deepEqual(log.plan.items.map((i) => i.skillId), [MOVE, SKILL_2]);
});

test("B5: Back to Practice takes the later draft of another Practice page, and keeps what was typed when nothing changed", async () => {
  const p = await open("practice", { store: new Map([[KEY, logOf([])]]) });
  p.$("log-note").value = "Edges felt good";
  await p.$("log-note").fire("input");
  p.$("log-minutes").value = "4"; // half typed: no change event yet
  await p.back();
  assert.equal(p.$("log-note").value, "Edges felt good");
  assert.equal(p.$("log-minutes").value, "4", "the log isn't drawn again when nothing changed");
  p.store.set(DRAFT, JSON.stringify({ ...p.json(DRAFT), note: "Edges felt good, spins too" }));
  await p.back();
  assert.equal(p.$("log-note").value, "Edges felt good, spins too");
  await stars(p)[3].click();
  assert.equal(p.json(DRAFT).note, "Edges felt good, spins too");
});

const ache = (o = {}) => ({ date: iso(), spot: "ankle", side: "left", session: null, ...o });
test("B5: a sore spot noted elsewhere stays when Practice changes a rest day or removes another, with or without Back", async () => {
  const mine = ache({ spot: "knee" });
  const p = await open("practice", { store: new Map([[KEY, logOf([])], [ACHES_KEY, JSON.stringify(addAche(cleanAches(null), mine))]]) });
  p.store.set(ACHES_KEY, JSON.stringify(cleanAches({ aches: [ache(), mine], rest: [] })));
  await buttons(p.$("rest-days"))[1].click();
  assert.equal(p.json(ACHES_KEY).aches.length, 2);
  p.store.set(ACHES_KEY, JSON.stringify(cleanAches({ aches: [ache({ spot: "hip" }), ache(), mine], rest: [] })));
  await buttons(p.$("aches-list"), "Remove").at(0).click();
  assert.deepEqual(p.json(ACHES_KEY).aches.map((a) => a.spot).sort().length, 2, "one removed, and only one");
  p.store.set(ACHES_KEY, JSON.stringify(cleanAches({ aches: [ache({ spot: "hip" })], rest: [] })));
  await p.back();
  assert.match(p.$("aches-list").textContent, /hip/i);
});

const card = (o = {}) => ({ id: "c1", rink: "some-rink", kind: "punch", punches: 10, used: 2, until: "", bought: iso(-3), price: null, ...o });
test("B5: a punch used in another tab isn't given back by this one", async () => {
  const cards = cleanPunch({ cards: [card()] });
  assert.equal(cards.cards.length, 1);
  const p = await open("practice", { store: new Map([[KEY, logOf([])], [PUNCH_KEY, JSON.stringify(cards)]]) });
  p.store.set(PUNCH_KEY, JSON.stringify(punch(cards, "c1", 3)));
  await buttons(p.$("punch-list"), "Used one punch")[0].click();
  assert.equal(p.json(PUNCH_KEY).cards[0].used, 6);
  p.store.set(PUNCH_KEY, JSON.stringify(cleanPunch({ cards: [card({ used: 9 })] })));
  await p.back();
  assert.match(p.$("punch-list").textContent, /1 /, "drawn again after Back");
  assert.doesNotMatch(p.$("punch-list").textContent, /4 punches/);
});

const pair = (id, blades) => ({ id, bootId: `b-${id}`, kind: "classic", blades, boots: "", color: "white", bladeMin: 0, bootMin: 0, limitHours: 25 });
test("B5: My skates changes what is kept now, not the copy it drew, and Back shows it", async () => {
  const two = S.addPair(S.addPair(S.cleanSkates(null), pair("p1", "Glacier")), pair("p2", "Comet"));
  const other = two.pairs.find((x) => x.id !== two.current).id;
  const p = await open("skates", { store: new Map([[S.SKATES_KEY, JSON.stringify(two)]]) });
  /* Sharpened in another tab. */
  p.store.set(S.SKATES_KEY, JSON.stringify(S.sharpen(two, "p1", { id: "s1", min: 600, shop: "Edge shop" })));
  await buttons(p.$("pairs"), "I skate in these")[0].click();
  assert.equal(p.json(S.SKATES_KEY).sharpenings.length, 1);
  assert.equal(p.json(S.SKATES_KEY).current, other);
  /* A note being written stays open and as typed over Back. */
  await p.$("add-note").click();
  const box = findAll(sheetOf(p), (n) => n.tagName === "TEXTAREA")[0];
  box.value = "Rubs at the left ankle";
  p.$("su-blades").value = "Half ty";
  p.store.set(S.SKATES_KEY, JSON.stringify(S.sharpen(S.cleanSkates(p.json(S.SKATES_KEY)), "p2", { id: "s2", min: 300, shop: "Second shop" })));
  await p.back();
  assert.match(p.$("sharps").textContent, /Second shop/);
  assert.equal(p.$("su-blades").value, "Half ty");
  await buttons(sheetOf(p), "Save")[0].click();
  const kept = p.json(S.SKATES_KEY);
  assert.deepEqual([kept.notes.map((n) => n.text), kept.sharpenings.length], [["Rubs at the left ankle"], 2]);
});

test("B5: Warm-up changes what is kept now, not the copy it read, and Back keeps the routine being made", async () => {
  const mine = { id: "r1", name: "Mine", kind: "warm", steps: [{ move: W.MOVES[0][0], sec: 30 }] };
  const theirs = { ...mine, id: "r2", name: "From the other tab" };
  const p = await open("warmup", { store: new Map([[W.WARMUP_KEY, JSON.stringify(W.saveRoutine(W.emptyWarmup(), mine))]]) });
  p.store.set(W.WARMUP_KEY, JSON.stringify(W.saveRoutine(W.saveRoutine(W.emptyWarmup(), mine), theirs)));
  await buttons(p.$("others")).find((b) => /Mine/.test(b.textContent)).click(); // on top now, with its own Change and Delete
  await buttons(p.$("wu-own"), "Delete")[0].click();
  assert.deepEqual(p.json(W.WARMUP_KEY).routines.map((r) => r.id), ["r2"]);
  p.$("mk-name").value = "Half typed";
  await p.$("mk-name").fire("input");
  p.store.set(W.WARMUP_KEY, JSON.stringify(W.saveRoutine(W.cleanWarmup(p.json(W.WARMUP_KEY)), { ...mine, id: "r3", name: "Third one" })));
  await p.back();
  assert.match(p.$("others").textContent, /Third one/);
  assert.equal(p.$("mk-name").value, "Half typed");
  p.$("mk-move").value = W.MOVES[0][0];
  p.$("mk-sec").value = "30";
  await p.$("mk-add").click();
  await p.$("mk-save").click();
  assert.deepEqual(p.json(W.WARMUP_KEY).routines.map((r) => r.name).sort(), ["From the other tab", "Half typed", "Third one"]);
});

test("B5: Back to Sessions shows what changed since", async () => {
  const p = await open("sessions", { store: new Map([[KEY, logOf([session("a1", iso(), { note: "Before" })])]]), hash: "#s=a1" });
  assert.match(p.$("main").textContent, /Before/);
  p.store.set(KEY, logOf([session("a1", iso(), { note: "After" })]));
  await p.back();
  assert.match(p.$("main").textContent, /After/);
});

/* ---------- D2: one closed ring in a row ---------- */

test("D2: a ring closed after a missed week never says it is the first", () => {
  const f = weekFacts({ sessions: 3, inARow: 1, thisWeek: false }, { count: 3, goal: 3, met: true, streak: 1, freezes: 0, offIce: 0 });
  for (const look of LOOKS) {
    assert.equal(weekLine(f, look), "Ring closed. This is how streaks start.");
    assert.doesNotMatch(headline(look, f.kind), /first/i, look);
  }
  assert.doesNotMatch(readFileSync(new URL("js/game/weeksheet.js", PUB), "utf8"), /Your first/);
});

/* ---------- D14: no minutes ---------- */

test("D14: Edit with the minutes cleared asks for them, and 0 typed is still 0", async () => {
  const p = await open("sessions", { store: new Map([[KEY, logOf([session("a1", iso())])]]), hash: "#s=a1" });
  await buttons(p.$("main")).find((b) => /^Edit/.test(b.textContent)).click();
  const d = sheetOf(p), min = findAll(d, (n) => n.tagName === "INPUT" && n.type === "number")[0];
  min.value = "";
  await buttons(d, "Save")[0].click();
  assert.equal(p.json(KEY).sessions[0].minutes, 60);
  assert.match(d.textContent, /Enter 0 to 600 minutes\./);
  min.value = "0";
  await buttons(d, "Save")[0].click();
  assert.equal(p.json(KEY).sessions[0].minutes, 0);
});

/* ---------- D22: the 3-D card, turned while hidden ---------- */

test("D22: a phone turned while the skater is hidden leaves the picture sharp, and sized again when it shows", async () => {
  El.prototype.clientWidth = 600;
  try {
    const p = await open("skill", { hash: "#id=pre-free-skate.waltz-jump" });
    const c = p.$("stage");
    assert.deepEqual(c.sizes, [600]);
    c.clientWidth = 0;
    p.fireWindow("resize");
    assert.deepEqual(c.sizes, [600], "hidden, it keeps its size");
    c.clientWidth = 340;
    p.fireWindow("resize");
    assert.equal(c.sizes.at(-1), 340);
  } finally {
    delete El.prototype.clientWidth;
  }
});

/* ---------- sweep 4 (SWEEP4.md, 2026-12-25) ---------- */

test("sweep 4: a timed session's skills and minutes stay when the plan is cleared or changed since", async () => {
  const { saveTimed } = await import("../public/js/skates/store.js");
  const [A, B] = ["pre-free-skate.mazurka", "free-skate-1.toe-loop"], plan = [A, B].map((skillId) => ({ skillId, target: null }));
  const end = new Date(Date.now() - 60000), times = { startedAt: new Date(end - 75 * 60000).toISOString(), endedAt: end.toISOString() };
  const tries = { landed: 7, "two-footed": 0, "stepped-out": 0, "under-rotated": 0, popped: 0, fell: 0 };
  for (const change of ["clear", "remove", "minutes"]) {
    const first = await open("practice", { store: new Map([[KEY, logOf([], plan)]]) });
    const { session: s } = saveTimed({ day: iso(), minutes: 75, times, entries: [{ skillId: A, tries: null, stars: 4, target: null, note: "" }, { skillId: B, tries, stars: 0, target: null, note: "" }] });
    const p = await open("practice", { store: first.store });
    p.$("log-note").value = "Felt good";
    await p.$("log-note").fire("input");
    if (change === "clear") await p.$("plan-clear").click();
    else if (change === "remove") {
      await p.$("plan-edit").click();
      await buttons(p.$("plan-list"), "Remove")[1].click();
    } else {
      p.$("booked").value = "45";
      await p.$("booked").fire("change");
    }
    p.$("log-save").click(); // its cheer waits for a tap
    await new Promise((r) => setTimeout(r, 60));
    const [kept, ...more] = p.json(KEY).sessions;
    assert.equal(more.length, 0, change);
    assert.equal(kept.id, s.id, change);
    assert.equal(kept.note, "Felt good", change);
    assert.equal(kept.minutes, 75, change);
    assert.deepEqual(kept.entries.map((e) => [e.skillId, e.stars, e.tries?.landed ?? null]).sort(), [[B, 0, 7], [A, 4, null]].sort(), change);
  }
});
