/* Sweep 3 (2026-12-23): Ice, Home, the map, the passport, shops and the frame. Each test fails without its fix. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { myRinks } from "../public/js/shops/logic.js";
import { whenWord } from "../public/js/home/logic.js";
import { leftCard, readFirstDay, stepsDone, shouldStart } from "../public/js/firstday/model.js";
import { storedSession } from "../public/js/frame/cloud.js";
import * as Side from "../public/js/frame/side.js";
import * as S from "../public/js/skates/model.js";
import { cleanLog, OUTCOMES } from "../public/js/practice/log.js";

const { askOnce, keptSide, SIDE_KEY } = Side;
const read = (f) => readFileSync(new URL("../public/" + f, import.meta.url), "utf8");
const store = (o) => {
  const m = new Map(Object.entries(o).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]));
  const s = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  for (const k of m.keys()) Object.defineProperty(s, k, { value: m.get(k), enumerable: true });
  return s;
};

/* ---------- A6: the styles of a wide window ---------- */

/* Classes styled on their own (".x", with nothing before or after it). */
const alone = (css) => new Set([...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{/g)].flatMap((m) => m[1].split(",")).map((x) => x.trim()).filter((x) => /^\.[\w-]+$/.test(x)));

test("A6: desktop.css never styles a class that a sheet opened over other pages uses for itself", () => {
  const desktop = alone(read("css/desktop.css"));
  /* Fetched by the page code when its sheet opens, so it meets desktop.css on pages that never named it. */
  const later = [...new Set(readdirSync(new URL("../public/js", import.meta.url), { recursive: true }).filter((f) => f.endsWith(".js")).flatMap((f) => [...read("js/" + f).matchAll(/href: "\/css\/([\w-]+\.css)"/g)].map((m) => m[1])))];
  assert.ok(later.includes("game.css"), "the celebrations' styles are among them");
  for (const f of later) assert.deepEqual([...alone(read("css/" + f))].filter((c) => desktop.has(c)), [], `desktop.css and ${f}`);
  assert.doesNotMatch(read("css/desktop.css"), /\.pt\b/, "the celebrations' names are their own");
  assert.match(read("js/ice/weekview.js"), /class="iw"/);
});

/* ---------- Ice, run with a small page ---------- */

const noop = () => {};
class El {
  constructor(tag) { Object.assign(this, { tagName: tag, dataset: {}, style: { setProperty: noop }, innerHTML: "", textContent: "", className: "", kids: [], on: {}, open: false, hidden: false }); }
  classList = { add: noop, remove: noop, toggle: noop, contains: () => false };
  setAttribute(k, v) { this[k] = v; } getAttribute(k) { return this[k] ?? null; } append(...n) { this.kids.push(...n); } prepend(...n) { this.kids.push(...n); } appendChild(n) { this.kids.push(n); if (n.id) El.ids.set(n.id, n); return n; }
  remove() { if (this.id) El.ids.delete(this.id); } addEventListener(t, f) { (this.on[t] ||= []).push(f); } querySelector(q) { return this.kids.find((k) => q.startsWith(".") && k.className?.split(" ").includes(q.slice(1))) || null; } querySelectorAll() { return []; }
  closest() { return null; } focus() {} contains() { return false; } showModal() { this.open = true; } close() { this.open = false; }
}
let turn = 0;
/* Opens Ice at a time, with what the network gives; answers = { week(start), rpc(name) }. Gives the page and its hands. */
async function ice({ at, wide = false, kept = {}, week }) {
  const ids = (El.ids = new Map()), acts = new El("div"), heard = {}, asked = [], every = [];
  const s = store(kept), clock = { now: Date.parse(at) }, was = {};
  const set = (k, v) => { was[k] = Object.getOwnPropertyDescriptor(globalThis, k); Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }); };
  const Real = Date;
  set("document", { hidden: false, visibilityState: "visible", activeElement: null, getElementById: (id) => { if (ids.has(id) || ["myice", "ice-card", "suggest"].includes(id)) return ids.get(id) || null; const n = new El("div"); n.id = id; ids.set(id, n); return n; },
    createElement: (t) => new El(t), body: new El("body"), documentElement: new El("html"), head: new El("head"), styleSheets: [], querySelector: (q) => (q === ".top-acts" ? acts : null), querySelectorAll: () => [], addEventListener: (t, f) => (heard[t] ||= []).push(f) });
  set("localStorage", s); set("sessionStorage", store({ "skatelodge.welcomed": "1" })); set("window", globalThis); set("addEventListener", noop); set("scrollTo", noop); set("location", { hash: "", search: "", replace: noop, pathname: "/" });
  set("matchMedia", () => ({ matches: wide, addEventListener: noop })); set("navigator", { onLine: true });
  set("setInterval", (f) => (every.push(f), { unref: noop }));
  set("Date", class extends Real { constructor(...a) { a.length ? super(...a) : super(clock.now); } static now() { return clock.now; } });
  set("fetch", async (u) => {
    asked.push(String(u));
    if (!String(u).includes("/api/week")) return { ok: false, status: 404, json: async () => ({}) };
    const a = await week(new URL(String(u), "http://x").searchParams.get("start"));
    return { ok: Boolean(a), status: a ? 200 : 503, json: async () => a };
  });
  set("CSS", { escape: String });
  await import(`../public/js/week.js?sweep3-${++turn}`);
  const settle = () => new Promise((r) => setTimeout(r, 60));
  await settle();
  const tap = async (act, id) => {
    const b = new El("button");
    Object.assign(b.dataset, { act, ...(id ? { id, key: id } : {}) });
    const inside = act.startsWith("mi-") ? "#myice [data-act]" : "[data-act]";
    for (const f of heard.click) f({ target: { closest: (q) => (q === inside ? b : null) } });
    await settle();
    return b;
  };
  return { ids, acts, asked, heard, every, clock, s, tap, settle, main: () => ids.get("main").innerHTML, done: () => { for (const [k, d] of Object.entries(was)) d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k]; } };
}
const RINKS = [{ id: "r1", name: "Rink One", city: "X", schedule_page: "https://r1.example/s" }, { id: "r2", name: "Rink Two", city: "Y" }];
const answer = (today, sessions) => (start) => ({ start, today, rinks: RINKS, sources: [{ id: "s1", rinkId: "r1", label: "R1" }], sessions: sessions.filter((x) => x.date >= start && x.date <= new Date(Date.parse(start + "T12:00:00Z") + 6 * 864e5).toISOString().slice(0, 10)), checks: {}, reports: [] });
const sess = (date, start, end, title = "") => ({ sourceId: "s1", rinkId: "r1", date, start, end, kind: "freestyle", title });
const NOON = "2026-12-23T20:00:00Z"; // noon at the rinks, a Wednesday

test("A7: Choose my ice from All ice starts from the choices kept, and a tap adds to them", async () => {
  const p = await ice({ at: NOON, wide: true, kept: { "skatelodge.iceview.v1": "all", "skatelodge.myice.v1": ["r1|freestyle", "r2|public"] }, week: answer("2026-12-23", [sess("2026-12-23", "18:00", "19:00")]) });
  try {
    await p.tap("choose");
    assert.match(p.ids.get("myice").innerHTML, /data-id="r1\|freestyle" aria-pressed="true"/, "a choice kept is shown as chosen");
    await p.tap("mi-kind", "r1|public");
    assert.deepEqual(JSON.parse(p.s.getItem("skatelodge.myice.v1")).sort(), ["r1|freestyle", "r1|public", "r2|public"]);
  } finally { p.done(); }
});

test("A7: when the schedules can't load there's no Choose my ice, and no empty sheet", async () => {
  const p = await ice({ at: NOON, wide: true, week: () => null });
  try {
    assert.match(p.main(), /Schedules couldn&#39;t be loaded/);
    assert.equal(p.acts.querySelector(".iw-choose"), null);
    await p.tap("choose");
    assert.equal(p.ids.get("myice"), undefined);
  } finally { p.done(); }
});

test("B4: open past midnight, Ice asks again and yesterday isn't Today, even while the answer kept by the network is old", async () => {
  const both = [sess("2026-12-23", "18:00", "19:00"), sess("2026-12-24", "09:00", "10:00")];
  const p = await ice({ at: NOON, kept: { "skatelodge.iceview.v1": "all" }, week: answer("2026-12-23", both) });
  try {
    const days = () => p.ids.get("ice-days").innerHTML;
    assert.match(p.main(), /<h2 id="ir-h">Tonight<\/h2>/);
    assert.match(days(), /data-id="2026-12-23" aria-pressed="true"/);
    const n = p.asked.length;
    p.clock.now = Date.parse("2026-12-24T16:00:00Z");
    for (const f of p.every) f();
    await p.settle();
    assert.ok(p.asked.length > n, "the week is asked for again");
    assert.match(p.main(), /<h2 id="ir-h">Today<\/h2>/);
    assert.match(p.main(), /9:00<small>am/);
    assert.match(days(), /data-id="2026-12-24" aria-pressed="true"/);
    assert.doesNotMatch(days(), /2026-12-23/);
  } finally { p.done(); }
});

test("B4: a new day with no signal keeps the page rather than losing it", async () => {
  let on = true;
  const give = answer("2026-12-23", [sess("2026-12-24", "09:00", "10:00")]);
  const p = await ice({ at: NOON, kept: { "skatelodge.iceview.v1": "all" }, week: (s) => (on ? give(s) : null) });
  try {
    on = false;
    p.clock.now = Date.parse("2026-12-24T16:00:00Z");
    for (const f of p.every) f();
    await p.settle();
    assert.match(p.main(), /<h2 id="ir-h">Today<\/h2>/);
    assert.match(p.main(), /9:00<small>am/);
    assert.doesNotMatch(p.main(), /Schedules couldn&#39;t be loaded/);
  } finally { p.done(); }
});

test("D1: two sessions of one rink, time and kind share a pick and don't overlap each other; a real overlap still says so", async () => {
  const pick = "r1|2026-12-23|18:00|19:00|freestyle", other = "r1|2026-12-23|18:30|19:30|freestyle";
  const open = async (kept, more = []) => {
    const p = await ice({ at: NOON, kept: { "skatelodge.iceview.v1": "all", "skatelodge.picks.v1": kept }, week: answer("2026-12-23", [sess("2026-12-23", "18:00", "19:00", "Open ice"), sess("2026-12-23", "18:00", "19:00", "Competitive ice"), ...more]) });
    try { return p.main(); } finally { p.done(); }
  };
  assert.doesNotMatch(await open([pick]), /Overlaps/);
  assert.match(await open([pick, other], [sess("2026-12-23", "18:30", "19:30", "Late ice")]), /Overlaps your 6:30 pm/);
});

test("C4: Ice draws the rinks' schedule before the account's part has answered, and Home does the same", () => {
  const w = read("js/week.js"), load = w.slice(w.indexOf("async function load()"), w.indexOf("/* \"In 40 min\""));
  assert.ok(load.indexOf("render();") < load.indexOf("await extra;"), "drawn first, then with the rest");
  const h = read("js/home.js");
  assert.ok(h.indexOf("const kept = loadKept(") < h.indexOf("await loadWeeks("), "asked for together");
  assert.ok(h.indexOf("drawNext({ part: true })") < h.indexOf("await kept"));
  assert.match(h, /week\(starts\[1\]\)\.catch\(\(\) => null\)/, "next week failing leaves this one");
});

/* ---------- Home ---------- */

/* room.js, run as the page runs it. */
const roomOf = (o, tab = {}) => {
  let said = null;
  runInNewContext(read("js/home/room.js"), { localStorage: store(o), sessionStorage: store(tab), atob, document: { documentElement: { setAttribute: (k, v) => (said = [k, v]) } }, JSON, Object, Array, Boolean, String, Math });
  assert.equal(said[0], "data-room");
  return said[1].split(" ").filter(Boolean);
};
const token = (aal) => ({ user: { id: "u1" }, access_token: `a.${btoa(JSON.stringify({ aal }))}.c` });

test("C1: the room held on Home agrees with the rules the page itself follows", () => {
  const day = "2026-12-20", at = "2026-12-20T20:00:00.000Z";
  const pair = { id: "p1", kind: "classic", limitMin: 600, startMin: 590, since: { at, day } };
  const logs = [null, { schema: 1, plan: { bookedMin: 60, items: [{ skillId: "a.b", target: null }] }, sessions: [] }, { schema: 1, plan: { bookedMin: 60, items: [] }, sessions: [{ id: "s1", date: "2026-12-22", minutes: 30, skates: "p1", entries: [], savedAt: "2026-12-22T20:00:00.000Z" }] }];
  for (const first of [null, { seen: true }, { seen: true, notNow: true }]) for (const mine of [null, ["r1|public"]]) for (const skates of [null, { schema: 1, current: "p1", pairs: [pair] }]) for (const log of logs) for (const who of [null, "aal1", "aal2"]) {
    const o = Object.fromEntries(Object.entries({ "skatelodge.firstday.v1": first, "skatelodge.myice.v1": mine, "skatelodge.skates.v1": skates, "skatelodge.practice.v1": log, "sb-abc-auth-token": who && token(who) }).filter(([, v]) => v));
    const room = roomOf(o), s = store(o), kept = S.cleanSkates(skates), clean = cleanLog(log), done = stepsDone({ choices: mine || [], skates: kept, log: clean }), signed = Boolean(storedSession(s)?.ready), why = JSON.stringify(o);
    assert.equal(room.includes("in"), signed, why);
    assert.equal(room.includes("left"), Boolean(leftCard(readFirstDay(s), done)), why);
    assert.equal(room.includes("join"), !signed && !shouldStart(readFirstDay(s), done), why);
    assert.equal(room.includes("first"), !signed && shouldStart(readFirstDay(s), done), why);
    assert.equal(room.includes("phone"), !signed && Object.values(done).some(Boolean), why);
    assert.equal(room.includes("plan"), clean.plan.items.length > 0 || !leftCard(readFirstDay(s), done), why);
  }
  assert.deepEqual(roomOf({}), ["first", "plan"], "nothing set up: the welcome page is coming; then tonight's skills, or the line to Practice");
  const tab = (friends) => ({ "skatelodge.side.v2": { user: "u1", friends } });
  assert.ok(roomOf({ "sb-abc-auth-token": token("aal2") }).includes("friends"));
  assert.ok(!roomOf({ "sb-abc-auth-token": token("aal2") }, tab(false)).includes("friends"), "no friends: no room kept for them");
});

test("C1, C2: Home and Ice say what's coming before the first drawing, and every name room.js gives is taken off or only read", () => {
  for (const f of ["home.html", "index.html"]) {
    const html = read(f), at = html.indexOf('<script src="/js/home/room.js"></script>');
    assert.ok(at > 0 && at < html.indexOf('type="module"') && at < html.indexOf('rel="stylesheet"'), f);
  }
  const code = ["js/home.js", "js/home/firstday.js", "js/home/pond.js", "js/home/club.js"].map(read).join("\n");
  for (const part of ["join", "left", "phone", "plan", "club", "msgs", "friends"]) assert.match(code, new RegExp(`placed\\((?:"[a-z]+", )*"${part}"`), part);
  assert.match(read("index.html"), /<main id="main" class="is-waiting"/);
  assert.match(read("css/app.css"), /#main\.is-waiting \{ min-height: 100vh;/);
  assert.match(read("js/week.js"), /classList\?\.remove\("is-waiting"\)/);
});

test("B14: Your next ice follows a pick made in another tab or brought down from the account", () => {
  const h = read("js/home.js");
  assert.match(h, /\(skates\|clock\|practice\|myice\|firstday\|picks|outfit|wearing\)\\\.v1(\\\.draft)?\$\/\.test\(e\.key\)\) follow\(false\)/);
  assert.match(h, /autoSync\(\{ onChanged: \(\) => follow\(true\) \}\)/);
  const follow = h.slice(h.indexOf("function follow("), h.indexOf("/* Your skates, sessions and picks"));
  assert.match(follow, /drawNext\(\);/);
});

test("D11: a friend can't be dressed on a pond drawn for one", () => {
  assert.match(read("js/pond/figures.js"), /const p = on\[i\];\s+if \(!p\) return;/);
});

test("D12: the minutes to your ice are said again as they pass", async () => {
  const next = { date: "2026-12-23", start: "18:00", end: "19:00" }, at = (min, today = "2026-12-23") => whenWord(next, today, min);
  assert.equal(at(17 * 60 + 20), "In 40 minutes");
  assert.equal(at(17 * 60 + 59), "In 1 minute");
  assert.equal(at(18 * 60 + 5), "On now");
  assert.equal(at(9 * 60), "Tonight");
  assert.equal(at(9 * 60, "2026-12-22"), "Tomorrow");
  assert.equal(at(9 * 60, "2026-12-20"), "Wednesday");
  assert.equal(whenWord({ ...next, start: "12:00", end: "13:00" }, "2026-12-23", 9 * 60), "Today");
  const h = read("js/home.js");
  assert.match(h, /setInterval\(tick, 60000\)/);
  assert.match(h, /addEventListener\("visibilitychange", tick\)/);
  assert.match(h, /lastNext\.nowMin = nowMin;\s+drawHero\(\);/);
});

test("D12: the side menu's picture is drawn again after a change of outfit", () => {
  const side = read("js/frame/side.js");
  assert.match(side, /kept\.worn === wornNow\(\)/);
  assert.match(side, /kept\?\.fresh && same && !kept\.part \? null : ask/);
  assert.match(side, /facts\.worn = wornNow\(\);/);
  const tab = store({ [SIDE_KEY]: { user: "u1", name: "mossy", at: 1, worn: "x|y", friends: false } });
  assert.deepEqual([keptSide("u1", { storage: tab, now: 2 }).worn, keptSide("u1", { storage: tab, now: 2 }).friends], ["x|y", false]);
});

test("one question to the account is asked once a minute for the whole page; no answer is never kept", async () => {
  let n = 0;
  const ask = async () => ({ n: ++n });
  const a = await Promise.all([askOnce("t1", ask, { now: 1000 }), askOnce("t1", ask, { now: 1000 })]);
  assert.deepEqual(a, [{ n: 1 }, { n: 1 }]);
  assert.deepEqual(await askOnce("t1", ask, { now: 30000 }), { n: 1 });
  assert.deepEqual(await askOnce("t1", ask, { now: 30000, ms: 0 }), { n: 2 }, "after a sync it's asked for again");
  assert.deepEqual(await askOnce("t1", ask, { now: 95000 }), { n: 3 });
  let fails = 0;
  const bad = async () => (++fails, { error: true });
  await askOnce("t2", bad, { now: 1 });
  await new Promise((r) => setTimeout(r));
  await askOnce("t2", bad, { now: 2 });
  assert.equal(fails, 2);
  for (const f of ["js/home/club.js", "js/frame/side.js"]) assert.equal(read(f).match(/askOnce\("(chats|progress)"/g).length, 2, f);
  assert.match(read("js/home/pond.js"), /Date\.now\(\) - askedAt >= 60000 && friends\(\)/);
});

/* practice/room.js with just enough of a page: what it puts in each box, and the watcher's hands. */
function practiceRoom(log) {
  const made = (tag) => ({ tag, className: "", textContent: "", kids: [], set: {}, classList: { add(c) { this.has = c; } }, appendChild(n) { this.kids.push(n); this.firstChild = this.kids[0]; }, setAttribute(k, v) { this.set[k] = v; } });
  const boxes = Object.fromEntries(["plan-list", "log-list", "skills", "progress"].map((id) => [id, made("div")])), watchers = [], later = [];
  const root = { room: "in bell plan", getAttribute() { return this.room; }, setAttribute(k, v) { this.room = v; } };
  class MutationObserver { constructor(f) { this.f = f; watchers.push(this); } observe(on) { this.on = on; } disconnect() { this.off = true; } }
  const reads = [];
  runInNewContext(read("js/practice/room.js"), { localStorage: { getItem: (k) => (reads.push(k), log) }, document: { documentElement: root, getElementById: (id) => boxes[id], createElement: made, addEventListener: noop }, MutationObserver, setTimeout: (f, ms) => later.push([f, ms]) });
  watchers[0].f([], watchers[0]);
  return { boxes, root, watchers, later, all: (n, tag) => [n, ...n.kids.flatMap(function deep(k) { return [k, ...k.kids.flatMap(deep)]; })].filter((x) => x.tag === tag) };
}

test("C2: Practice's stand-ins are the rows it is about to draw: as many, unseen and out of a screen reader's way", () => {
  const skills = ["basic", "adult", "freeskate"].flatMap((f) => JSON.parse(read(`data/skills/lts-${f}.json`)).levels.flatMap((l) => l.skills));
  const p = practiceRoom(JSON.stringify({ plan: { items: skills.map((s) => ({ skillId: s.id, target: null })) }, sessions: [] })), rows = p.boxes["plan-list"].kids;
  assert.equal(rows.length, skills.length);
  for (const n of rows) assert.deepEqual([n.className, n.classList.has, n.set["aria-hidden"]], ["lk-ln pl-ln", "pr-room", "true"]);
  assert.match(read("js/practice/list.js"), /el\("a", "lk-ln pl-ln"\)/, "the real row's own classes");
  assert.match(read("css/app.css"), /\.pr-room \{ visibility: hidden; \}/);
});

test("C2: an empty or damaged log holds the one box that says so, in list.js's own words", () => {
  for (const log of [null, "{", "7", '{"plan":{"items":[null,{"skillId":4}]},"sessions":{}}']) {
    const [box, ...more] = practiceRoom(log).boxes["plan-list"].kids;
    assert.deepEqual([box.className, more.length], ["pl-none", 0], String(log));
    assert.ok(read("js/practice/list.js").includes(`"${box.kids[1].textContent}"`));
  }
});

test("C2: the room held for your level goes the moment practice.js shows it or hides it, and by itself with no answer", () => {
  const p = practiceRoom(null), level = p.watchers.find((w) => w.on === p.boxes.progress);
  level.f([], level);
  assert.equal(p.root.room, "bell plan");
  assert.ok(level.off);
  const [f, ms] = p.later[0];
  assert.equal(ms, 10000);
  f();
  assert.equal(p.root.room, "plan");
  assert.match(read("css/app.css"), /:is\(#progress, #office\)\[hidden\] \{ display: grid !important; visibility: hidden; \}/);
  /* The page says it one way or the other, so the watcher hears it. */
  assert.match(read("js/practice.js"), /return \(\$\("progress"\)\.hidden = true\)/);
});

test("C2: Practice and Messages load the early scripts before their styles and modules", () => {
  for (const [f, srcs] of [["practice.html", ["home/room", "practice/room"]], ["messages.html", ["home/room"]]]) for (const src of srcs) {
    const html = read(f), at = html.indexOf(`<script src="/js/${src}.js"></script>`);
    assert.ok(at > 0 && at < html.indexOf('type="module"') && at < html.indexOf('rel="stylesheet"'), `${f} ${src}`);
  }
  assert.match(read("css/messages.css"), /:root\[data-room~="in"\] #main:has\(> #loading:not\(\[hidden\]\)\) ~ #ms-foot \{ display: none; \}/);
});

/* ---------- shops, the map and the passport ---------- */

test("B12: the rinks chosen in Ice are your rinks in Shops", () => {
  const rinks = new Map([["kent", {}], ["kraken", {}]]);
  assert.deepEqual(myRinks({ myIce: ["kent|freestyle", "kent|public", "gone|public", 7] }, rinks), ["kent"]);
});

test("D10: Shops asks for the rinks' own week, whatever day it is here", () => {
  const s = read("js/shops.js");
  assert.match(s, /fetch\("\/api\/week",/);
  assert.doesNotMatch(s, /getDay\(\)/);
});

test("B13: one look at the map that fails keeps the map and Stop, and the next good one clears what was said", () => {
  const m = read("js/map.js"), load = m.slice(m.indexOf("async function load()"), m.indexOf("function draw()"));
  const keep = load.indexOf("if (map && m && Date.now() - goodAt < 5 * EVERY)");
  assert.ok(keep > 0 && keep < load.indexOf("showNone();\n    over = !m;"));
  assert.ok(load.indexOf('$("need").hidden = true;') < load.indexOf("  draw();\n") && load.includes('$("need").hidden = true;'));
});

test("C13: the map, the passport and Shops ask for what they need together", () => {
  assert.match(read("js/map.js"), /gameCall\("my_rink_sharing"\), [^\n]*facts\(\)\]\)/);
  const p = read("js/passport.js"), start = p.slice(p.indexOf("async function start()"), p.indexOf("function need("));
  assert.ok(start.indexOf("places = rinkPlaces(), kept = askStamps()") < start.indexOf('sb.from("profiles")') && start.includes("askStamps()"));
  const s = read("js/shops.js");
  assert.ok(s.indexOf("Promise.all([loadLive(), loadWaiting()") > 0 && s.indexOf("Promise.all([loadLive()") < s.indexOf("await loadRinks();"));
});

test("a star or a choice made in another tab stays when one more is tapped here", async () => {
  const p = await ice({ at: NOON, kept: { "skatelodge.iceview.v1": "all" }, week: answer("2026-12-23", [sess("2026-12-23", "18:00", "19:00"), sess("2026-12-24", "09:00", "10:00")]) });
  const A = "r1|2026-12-23|18:00|19:00|freestyle", B = "r1|2026-12-24|09:00|10:00|freestyle", read = (k) => JSON.parse(p.s.getItem(k)).sort();
  try {
    await p.tap("choose");
    p.s.setItem("skatelodge.myice.v1", JSON.stringify(["r2|public"]));
    await p.tap("mi-kind", "r1|public");
    assert.deepEqual(read("skatelodge.myice.v1"), ["r1|public", "r2|public"]);
    await p.tap("mi-kind", "r1|public");
    assert.deepEqual(read("skatelodge.myice.v1"), ["r2|public"], "and the same one again takes only that one off");
    p.s.setItem("skatelodge.picks.v1", JSON.stringify([B]));
    await p.tap("pick", A);
    assert.deepEqual(read("skatelodge.picks.v1"), [A, B]);
  } finally { p.done(); }
});
