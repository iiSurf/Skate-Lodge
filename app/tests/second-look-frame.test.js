/* The second look (2026-12-05): the frame's cloud, Home's note of the day, the practice log's dates, the calendar file
   for an every-2-weeks session, lock-screen alerts after the phone renews its push address, and who sees a skill card
   not checked yet. Each test fails without its fix. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { register } from "node:module";
import vm from "node:vm";
import { pageForPath, isYouPage } from "../public/js/frame/pages.js";
import { cleanLog } from "../public/js/practice/log.js";
import { buildIcs, occurrencesInWeek } from "../public/js/ice.js";

const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

class Store {
  constructor() { this.m = new Map(); }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
}
const storage = () => new Proxy(new Store(), { ownKeys: (t) => [...t.m.keys()], getOwnPropertyDescriptor: (t, k) => (t.m.has(k) ? { enumerable: true, configurable: true, value: t.m.get(k) } : undefined) });
globalThis.localStorage = storage();
const C = await import("../public/js/frame/cloud.js");
const W = await import("../public/js/account/waiting.js");
const part = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const signIn = (s, id) => s.setItem("sb-abcdefghij-auth-token", JSON.stringify({ access_token: `${part({ alg: "none" })}.${part({ sub: id, aal: "aal2" })}.x`, user: { id } }));

/* ---------- the cloud ---------- */

test("the asking cloud hides only on the You page itself; Profile and Reports still light You", () => {
  const asks = (path) => C.decide({ user: "u1", lastUser: null, at: null, hasLog: true, onYouPage: isYouPage(path) }).cloud;
  for (const path of ["/account", "/account.html", "/account/", "/account?x=1"]) assert.equal(asks(path), null, path);
  for (const path of ["/profile", "/profile.html", "/review", "/review/", "/home", "/"]) assert.equal(asks(path), "ask", path);
  for (const path of ["/profile", "/review"]) assert.equal(pageForPath(path), "account", `${path} still lights You`);
  assert.match(src("../public/js/frame.js"), /const onYouPage = isYouPage\(location\.pathname\);/);
});

test("an odd stored waiting value shows no cloud and sends nothing, as waiting.js reads it", () => {
  const frame = src("../public/js/frame.js");
  const body = /function waiting\(\) \{([\s\S]*?)\n\}/.exec(frame)[1];
  for (const raw of ["[]", "[1,2]", '"x"', '{"at":12345}', "5", "true"]) {
    const s = storage();
    signIn(s, "u1");
    s.setItem(C.SYNC_KEY, JSON.stringify({ user: "u1" }));
    s.setItem(C.WAITING_KEY, raw);
    assert.equal(W.somethingWaiting(s), false, raw);
    assert.equal(C.decide(C.phoneFacts(s, Date.parse("2026-12-05T12:00:00Z"))).cloud, null, `${raw}: the cloud`);
    const frameWaiting = new Function("localStorage", "WAITING_KEY", body);
    assert.equal(frameWaiting(s, C.WAITING_KEY), false, `${raw}: the frame would try to send`);
  }
  const s = storage();
  signIn(s, "u1");
  s.setItem(C.SYNC_KEY, JSON.stringify({ user: "u1" }));
  s.setItem(C.WAITING_KEY, JSON.stringify({ at: "2026-12-05T11:00:00Z" }));
  assert.equal(C.decide(C.phoneFacts(s, Date.parse("2026-12-05T12:00:00Z"))).cloud, "waiting", "a real save still shows");
  assert.equal(new Function("localStorage", "WAITING_KEY", body)(s, C.WAITING_KEY), true);
});

/* ---------- the note of the day ---------- */

function notesIn(tz, days) {
  const code = `import { noteOfDay } from ${JSON.stringify(new URL("../public/js/home/logic.js", import.meta.url).href)};
    const L = Array.from({ length: 13 }, (_, i) => "line " + i);
    console.log(JSON.stringify(${JSON.stringify(days)}.map((d) => noteOfDay(d, L))));`;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", code], { env: { ...process.env, TZ: tz }, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

test("the note of the day moves on by one each day across clock changes, wherever the phone is", () => {
  const days = ["2026-09-25", "2026-09-26", "2026-09-27", "2026-09-28", "2026-09-29", "2027-04-03", "2027-04-04", "2027-04-05"];
  const want = notesIn("UTC", days);
  for (const tz of ["Pacific/Auckland", "America/Los_Angeles", "Asia/Kolkata", "Pacific/Kiritimati"]) assert.deepEqual(notesIn(tz, days), want, tz);
  for (let i = 1; i < 5; i++) assert.notEqual(want[i], want[i - 1]);
});

/* ---------- the practice log ---------- */

test("a stored session on a day that doesn't exist is dropped; real days, leap days included, are kept", () => {
  const log = (date) => cleanLog({ schema: 1, sessions: [{ id: "a", date, entries: [{ skillId: "x", stars: 3 }] }] }).sessions.length;
  for (const bad of ["2026-02-31", "2026-02-29", "2026-04-31", "2026-13-01", "2026-00-10"]) assert.equal(log(bad), 0, bad);
  for (const good of ["2026-02-28", "2028-02-29", "2026-12-31"]) assert.equal(log(good), 1, good);
});

/* ---------- the calendar file ---------- */

test("an every-2-weeks session's calendar file starts on a day it happens", () => {
  const s = { id: "x", rinkId: "r", kind: "freestyle", days: [1], date: null, start: "18:00", end: "19:00", price: null, note: "", from: "2026-11-30", to: null, skip: [], every: 2 };
  assert.equal(occurrencesInWeek([s], "2026-12-07").length, 0);
  assert.equal(occurrencesInWeek([s], "2026-12-14").length, 1);
  const first = (now, over = {}) => /DTSTART:(\d{8})/.exec(buildIcs([{ ...s, ...over }], [{ id: "r", name: "Rink", city: "" }], { now }))[1];
  assert.equal(first(new Date(2026, 11, 7, 9)), "20261214", "in an off week: the next on week");
  assert.equal(first(new Date(2026, 11, 1, 9)), "20261214", "after this week's day: two weeks on");
  assert.equal(first(new Date(2026, 10, 30, 9)), "20261130", "on its own day");
  assert.equal(first(new Date(2026, 11, 7, 9), { every: 1 }), "20261207", "every week is unchanged");
});

/* ---------- lock-screen alerts after the phone renews its push address ---------- */

function fakeCaches() {
  const store = new Map();
  const open = async (name) => {
    if (!store.has(name)) store.set(name, new Map());
    const m = store.get(name);
    return { put: async (k, r) => void m.set(k, r), match: async (k) => m.get(k) };
  };
  return { store, api: { open, has: async (n) => store.has(n), delete: async (n) => store.delete(n), keys: async () => [...store.keys()] } };
}

function loadWorker({ current = null, made = [] } = {}) {
  const handlers = {};
  const told = [];
  const caches = fakeCaches();
  const self = {
    location: new URL("https://skate-lodge.vercel.app/sw.js"),
    addEventListener: (type, fn) => (handlers[type] = fn),
    clients: { matchAll: async () => [{ postMessage: (m) => told.push(m) }] },
    registration: { pushManager: { getSubscription: async () => current, subscribe: async (o) => (made.push(o), { endpoint: "https://push.example/new" }) } },
  };
  const sent = [];
  const fetch = async (...a) => (sent.push(a), { status: 200 });
  class Response {
    constructor(body) { this.body = body; }
    async json() { return JSON.parse(this.body); }
  }
  vm.runInNewContext(src("../public/sw.js"), { self, caches: caches.api, fetch, URL, Set, Map, Promise, Error, Boolean, JSON, Date, Response });
  return { handlers, told, caches, sent, made };
}
const fire = async (sw, type, event) => {
  let p;
  sw.handlers[type]({ ...event, waitUntil: (x) => (p = x) });
  await p;
};

test("the worker notes a renewed push address on the phone and tells open pages, and never sends it anywhere itself", async () => {
  const sw = loadWorker();
  assert.equal(typeof sw.handlers.pushsubscriptionchange, "function", "sw.js has a pushsubscriptionchange handler");
  const options = { userVisibleOnly: true, applicationServerKey: "k" };
  await fire(sw, "pushsubscriptionchange", { oldSubscription: { endpoint: "https://push.example/old", options }, newSubscription: null });
  assert.deepEqual(sw.made, [options], "with no new address from the browser, it makes one on the phone with the old key");
  assert.equal(sw.sent.length, 0, "nothing goes to the server from the worker");
  const note = await (await (await sw.caches.api.open("push-renewed-v1")).match("/push-renewed")).json();
  assert.equal(note.old, "https://push.example/old");
  assert.equal(JSON.stringify(sw.told), '[{"type":"push-renewed"}]', "open pages are told");
  /* Renewed again before any page opened: the first old address, the one the server knows, is kept. */
  await fire(sw, "pushsubscriptionchange", { oldSubscription: { endpoint: "https://push.example/new" }, newSubscription: { endpoint: "https://push.example/newer" } });
  const again = await (await (await sw.caches.api.open("push-renewed-v1")).match("/push-renewed")).json();
  assert.equal(again.old, "https://push.example/old");
  /* A new version of the files never deletes the note. */
  let p;
  sw.handlers.activate({ waitUntil: (x) => (p = x) });
  await p.catch(() => {});
  assert.ok(sw.caches.store.has("push-renewed-v1"));
  for (const f of ["../public/js/push.js", "../public/js/frame.js"]) assert.match(src(f), /"push-renewed-v1"/, f);
});

test("a signed-in page saves the renewed address only when the old one was this account's, and forgets the old", async () => {
  const { renewAlerts } = await import("../public/js/push.js");
  const sub = { endpoint: "https://push.example/new", toJSON: () => ({ keys: { p256dh: "p", auth: "a" } }) };
  const run = async ({ note, savedOld = true, signedIn = true, saveOk = true, current = sub }) => {
    const calls = [];
    let cleared = false;
    const client = async () => ({
      auth: { getSession: async () => ({ data: { session: signedIn ? { access_token: "t" } : null } }) },
      rpc: async (name, args) => {
        calls.push([name, args.p_endpoint]);
        if (name === "phone_saved") return { data: { on: true, saved: savedOld }, error: null };
        if (name === "save_phone") return { data: saveOk ? { ok: true } : { ok: false, why: "off" }, error: null };
        return { data: { ok: true }, error: null };
      },
    });
    const r = await renewAlerts({ client, note: async () => note, done: async () => void (cleared = true), current: async () => current });
    return { r, calls, cleared };
  };
  const old = { old: "https://push.example/old" };
  let x = await run({ note: null });
  assert.deepEqual([x.r, x.calls], ["none", []]);
  x = await run({ note: old });
  assert.equal(x.r, "renewed");
  assert.deepEqual(x.calls, [["phone_saved", "https://push.example/old"], ["save_phone", "https://push.example/new"], ["forget_phone", "https://push.example/old"]]);
  assert.ok(x.cleared);
  x = await run({ note: old, signedIn: false });
  assert.deepEqual([x.r, x.calls, x.cleared], ["later", [], false], "not signed in: the note waits");
  x = await run({ note: old, savedOld: false });
  assert.deepEqual([x.r, x.calls], ["dropped", [["phone_saved", "https://push.example/old"]]], "not this account's: nothing saved");
  x = await run({ note: { old: null } });
  assert.deepEqual([x.r, x.calls], ["ask", []], "no old address: nothing saved, the You page asks");
  x = await run({ note: old, current: null });
  assert.equal(x.r, "ask");
  assert.equal(x.cleared, false);
  assert.match(src("../public/js/account.js"), /await renewAlerts\(\)/, "the You page saves a renewed address before drawing the switch");
});

/* ---------- a skill card not checked yet ---------- */

const PUB = new URL("../public/", import.meta.url).href;
const THREE_FILE = `${PUB}vendor/three-0.160.0/three.module.min.js`;
const url = (s) => `data:text/javascript,${encodeURIComponent(s)}`;
const SHIM = `export * from ${JSON.stringify(THREE_FILE)};
export class WebGLRenderer { setPixelRatio() {} setSize() {} render() {} }`;
const AUTO = "export async function gameCall(name) { const g = globalThis.__secondLookGame || {}; return name in g ? g[name] : null; } export async function autoSync() { return null; } export async function syncSoon() { return false; }";
register(url(`
const SHIM = ${JSON.stringify(url(SHIM))}, AUTO = ${JSON.stringify(url(AUTO))}, PUB = ${JSON.stringify(PUB)};
export async function resolve(spec, ctx, next) {
  const mine = String(ctx.parentURL).includes("second-look=");
  if (mine && spec === "/vendor/three-0.160.0/three.module.min.js") return { url: SHIM, shortCircuit: true };
  if (mine && spec === "./account/auto.js") return { url: AUTO, shortCircuit: true };
  if (spec === "/vendor/three-0.160.0/three.module.min.js") return next(${JSON.stringify(THREE_FILE)}, ctx);
  return next(spec, ctx);
}`));

class El {
  constructor() {
    Object.assign(this, { hidden: false, attrs: {}, dataset: {}, style: {}, value: "0", textContent: "", width: 300, height: 300, clientWidth: 360 });
    this.classList = { toggle() {}, add() {}, contains: () => false };
  }
  get parentElement() { return (this.parent ||= new El()); }
  get children() { return []; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  addEventListener() {}
  append() {}
  replaceChildren() {}
  setPointerCapture() {}
  focus() {}
  getContext() { return new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === "measureText" ? () => ({ width: 10 }) : () => {}), set: (o, k, v) => ((o[k] = v), true) }); }
}
let opened = 0;
async function openCard(game) {
  const els = {};
  const byId = (i) => (els[i] ||= new El());
  for (const i of ["none", "waiting", "page", "unchecked"]) byId(i).hidden = true;
  globalThis.__secondLookGame = { my_outfit: null, ...game };
  Object.assign(globalThis, {
    document: { getElementById: byId, createElement: () => new El(), title: "" },
    location: { hash: "#id=pre-free-skate.waltz-jump", reload() {} },
    matchMedia: () => ({ matches: false }),
    devicePixelRatio: 2,
    addEventListener: () => {},
    requestAnimationFrame: () => 0,
  });
  const caught = () => {};
  process.on("unhandledRejection", caught);
  await import(`../public/js/skill.js?second-look=${++opened}`);
  await new Promise((r) => setTimeout(r, 30));
  process.off("unhandledRejection", caught);
  return { waiting: !byId("waiting").hidden, unchecked: !byId("unchecked").hidden };
}

test("a coach with no students yet sees a skill card not checked yet; a skater doesn't", async () => {
  const { CARDS } = await import("../public/js/skill/cards.js");
  assert.ok(!CARDS["pre-free-skate.waltz-jump"].checked, "the card used here isn't checked yet");
  const coach = await openCard({ am_i_owner: false, my_students: [], my_clubs: { clubs: [{ id: 1, name: "Club", role: "coach" }] } });
  assert.deepEqual(coach, { waiting: false, unchecked: true }, "a club coach with no students");
  const skater = await openCard({ am_i_owner: false, my_students: [], my_clubs: { clubs: [{ id: 1, name: "Club", role: "skater" }] } });
  assert.deepEqual(skater, { waiting: true, unchecked: false }, "a skater in a club");
  const nobody = await openCard({ am_i_owner: false, my_students: null, my_clubs: null });
  assert.deepEqual(nobody, { waiting: true, unchecked: false }, "signed out");
  const owner = await openCard({ am_i_owner: true, my_clubs: null });
  assert.deepEqual(owner, { waiting: false, unchecked: true }, "the owner");
});

test("turning alerts off (as signing out does) also forgets an old address a renewal left kept for this account (the separate review)", async () => {
  const { turnOff } = await import("../public/js/push.js");
  const fc = fakeCaches();
  const realCaches = globalThis.caches;
  globalThis.caches = fc.api;
  try {
    await (await fc.api.open("push-renewed-v1")).put("/push-renewed", { json: async () => ({ old: "https://push.example/old", at: "2026-12-05T10:00:00Z" }) });
    const forgot = [];
    const client = async () => ({ rpc: async (name, args) => (name === "forget_phone" && forgot.push(args.p_endpoint), { data: { ok: true }, error: null }) });
    const sub = { endpoint: "https://push.example/new", unsubscribe: async () => true };
    assert.deepEqual(await turnOff({ client, current: async () => sub }), { ok: true });
    assert.deepEqual(forgot.sort(), ["https://push.example/new", "https://push.example/old"]);
    assert.equal(fc.store.has("push-renewed-v1"), false, "the note goes");
  } finally {
    globalThis.caches = realCaches;
  }
});
