/* The service worker keeps the app's own files on the phone (the owner, 2026-12-03). These tests run the real sw.js
   against a pretend phone and a pretend server, and check it keeps only our own published files, never anything from
   /api, Supabase or another site, never a redirect, an error or part of a file, that a new version replaces the old
   one whole, and that the off switch works. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import vm from "node:vm";
import { swList, withList, sumOf, PUBLIC } from "../tools/sw-files.mjs";

const CODE = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const LIST = swList();

const ok = (body) => ({ status: 200, type: "basic", redirected: false, body, clone() { return this; }, arrayBuffer: async () => new Uint8Array(Buffer.from(body)).buffer });
/* The pretend server's files hold only their own address, so the pretend list's fingerprints are of those. */
const PLAIN = { ...LIST, sums: Object.fromEntries(Object.keys(LIST.sums).map((p) => [p, sumOf(p)])) };

function fakeCaches(origin) {
  const store = new Map();
  const keyOf = (k) => (typeof k === "string" ? k : new URL(k.url).pathname);
  const open = async (name) => {
    if (!store.has(name)) store.set(name, new Map());
    const m = store.get(name);
    return {
      put: async (k, r) => void m.set(keyOf(k), r),
      match: async (k) => m.get(keyOf(k)),
      keys: async () => [...m.keys()].map((p) => ({ url: origin + p })),
      delete: async (k) => m.delete(keyOf(k)),
    };
  };
  return { store, api: { open, keys: async () => [...store.keys()], delete: async (n) => store.delete(n) } };
}

/* Load sw.js as the phone would, with a pretend server answering `answer(path, options)`. */
function load({ host = "skate-lodge.vercel.app", answer = (p) => ok(p), code = withList(CODE, PLAIN), wait = (f) => setImmediate(f) } = {}) {
  const origin = `https://${host}`;
  const handlers = {};
  const calls = { fetch: [], skip: 0, claim: 0 };
  const caches = fakeCaches(origin);
  const self = {
    location: new URL(`${origin}/sw.js`),
    addEventListener: (type, fn) => (handlers[type] = fn),
    skipWaiting: async () => void calls.skip++,
    clients: { claim: async () => void calls.claim++, matchAll: async () => [], openWindow: async () => {} },
    registration: { showNotification: async (title, opts) => (calls.shown = { title, opts }) },
  };
  const fetch = async (what, opts) => {
    const path = typeof what === "string" ? what : new URL(what.url).pathname;
    calls.fetch.push({ path, opts });
    const res = answer(path, opts);
    if (res instanceof Error) throw res;
    return res;
  };
  vm.runInNewContext(code, { crypto, Uint8Array, Object, setTimeout: (f, ms) => ((calls.waits ||= []).push(ms), wait(f, ms)), self, caches: caches.api, fetch, URL, Set, Map, Promise, Error, Boolean, JSON, Array });
  return { origin, handlers, calls, caches, self };
}

/* The event is passed as it is, so a trap on what a push carries is never set off by the test itself. */
const until = async (sw, type, event = {}) => {
  let p;
  event.waitUntil = (x) => (p = x);
  sw.handlers[type](event);
  return p;
};

function ask(sw, path, { method = "GET", mode = "cors", headers = {}, origin = sw.origin } = {}) {
  let responded = null;
  const waits = [];
  const request = { url: origin + path, method, mode, headers: new Headers(headers) };
  sw.handlers.fetch({ request, respondWith: (p) => (responded = p), waitUntil: (p) => waits.push(p) });
  return { responded, waits };
}

const APP = `skate-lodge-${LIST.version}`;
const LIBS = `skate-lodge-libs-${LIST.libsVersion}`;
const OFF = CODE.replace("const KEEP_FILES = true;", "const KEEP_FILES = false;");

test("the list in sw.js is up to date with the files in public/ (run `npm run sw` if not)", () => {
  assert.equal(withList(CODE, LIST), CODE);
});

test("the list is our own pages, styles, code, fonts and icons, and nothing else", () => {
  for (const f of ["/", "/home", "/practice", "/css/frame.css", "/js/frame.js", "/js/frame/bar.js", "/fonts/atkinson-next-latin.woff2", "/manifest.webmanifest", "/vendor/supabase-js-2.119.0/supabase.js"]) {
    assert.ok(LIST.files.includes(f), f);
  }
  for (const f of LIST.files) {
    assert.ok(f.startsWith("/") && !f.startsWith("//"), `${f}: our own site only`);
    assert.ok(!f.startsWith("/api/") && f !== "/sw.js" && !/\.(txt|md|map)$/.test(f) && !/\/\./.test(f), f);
    assert.ok(!/^\/vendor\/(mediapipe|three)-/.test(f), `${f}: a big library is kept only when first used`);
    assert.ok(!f.endsWith(".html"), `${f}: pages by their clean address`);
  }
  assert.deepEqual(LIST.libDirs, ["/img/buddies/", "/img/ponds/", "/img/toys/", "/img/trophies/", "/models/", "/vendor/mediapipe-1.2.3/", "/vendor/three-0.160.0/"]);
  assert.ok(!LIST.files.some((f) => f.startsWith("/models/")), "the 3D skater is fetched the first time a card needs it");
  assert.match(LIST.libsVersion, /^[0-9a-f]{12}$/);
});

test("a change to the site's headers alone (vercel.json) is a new version, so phones don't keep the old headers", () => {
  const dir = mkdtempSync(join(tmpdir(), "sw-"));
  try {
    const other = join(dir, "vercel.json");
    writeFileSync(other, readFileSync(join(PUBLIC, "../vercel.json"), "utf8").replace("frame-ancestors 'none'", "frame-ancestors 'self'"));
    const changed = swList(PUBLIC, other);
    assert.notEqual(changed.version, LIST.version);
    assert.deepEqual(changed.files, LIST.files);
    assert.equal(changed.libsVersion, LIST.libsVersion, "the big libraries aren't fetched again for a header change");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Vercel's build refuses to deploy a list that's out of date", () => {
  const config = JSON.parse(readFileSync(join(PUBLIC, "../vercel.json"), "utf8"));
  assert.equal(config.buildCommand, "node tools/preload.mjs --check && node tools/sw-files.mjs --check");
});

test("installing fetches every file fresh, refuses redirects, and switches over only when all are in", async () => {
  const sw = load();
  await until(sw, "install");
  assert.equal(sw.calls.fetch.length, LIST.files.length);
  assert.ok(sw.calls.fetch.every((c) => c.opts.cache === "reload" && c.opts.redirect === "error"));
  assert.equal(sw.caches.store.get(APP).size, LIST.files.length);
  assert.equal(sw.calls.skip, 1);
});

for (const [why, bad] of [
  ["a redirect", { ...ok("x"), redirected: true }],
  ["an error page", { ...ok("x"), status: 404 }],
  ["a file from somewhere else", { ...ok("x"), type: "opaque" }],
  ["part of a file", { ...ok("x"), status: 206 }],
]) {
  test(`one ${why} while installing drops the new version, and the phone keeps the one it has`, async () => {
    const sw = load({ answer: (p) => (p === "/practice" ? bad : ok(p)) });
    await assert.rejects(until(sw, "install"));
    assert.equal(sw.calls.skip, 0);
  });
}

/* What the site really sends: a page's address is its .html file. */
const real = (p) => readFileSync(join(PUBLIC, p === "/" ? "index.html" : LIST.files.includes(p) && !/\.[a-z0-9]+$/i.test(p) ? `${p}.html` : p));

test("the real files pass the check, every one, and big libraries too", async () => {
  const sw = load({ code: CODE, answer: (p) => ok(real(p)) });
  await until(sw, "install");
  assert.equal(sw.caches.store.get(APP).size, LIST.files.length);
  assert.equal(sw.calls.waits, undefined, "nothing asked for twice");
  const r = ask(sw, "/models/skater-1.bin");
  await r.responded;
  await Promise.all(r.waits);
  assert.equal(sw.caches.store.get(LIBS).size, 1);
});

test("a file from another version, sent while the site changes over, is asked for again until it's right", async () => {
  let asked = 0;
  const sw = load({ answer: (p) => ok(p === "/js/skill/poses.js" && ++asked < 3 ? "old poses" : p) });
  await until(sw, "install");
  assert.equal(asked, 3);
  assert.deepEqual(sw.calls.waits, [4000, 12000]);
  assert.equal(sw.caches.store.get(APP).get("/js/skill/poses.js").body, "/js/skill/poses.js");
  assert.equal(sw.calls.skip, 1);
});

test("one that stays wrong drops the whole new version, and is never kept", async () => {
  const sw = load({ answer: (p) => ok(p === "/js/skill/poses.js" ? "old poses" : p) });
  await assert.rejects(until(sw, "install"), /from another version: \/js\/skill\/poses\.js/);
  assert.equal(sw.calls.skip, 0, "the phone stays on the version it has");
  assert.equal(sw.caches.store.get(APP).has("/js/skill/poses.js"), false);
});

test("a big library from another version is used that once, and not kept", async () => {
  const sw = load({ answer: () => ok("old shapes") });
  const r = ask(sw, "/models/skater-1.bin");
  assert.equal((await r.responded).body, "old shapes");
  await Promise.all(r.waits);
  assert.equal(sw.caches.store.get(LIBS)?.size ?? 0, 0);
});

test("switching to a new version deletes the old set, and big libraries kept from older versions of them", async () => {
  const sw = load();
  const old = await sw.caches.api.open("skate-lodge-0123456789ab");
  await old.put("/practice", ok("old"));
  for (const name of [LIBS, "skate-lodge-libs-0123456789ab", "skate-lodge-libs", "not-ours", APP]) await sw.caches.api.open(name);
  await until(sw, "activate");
  assert.deepEqual([...sw.caches.store.keys()].sort(), [APP, LIBS, "not-ours"].sort());
  assert.equal(sw.calls.claim, 1);
});

test("it never answers for /api, Supabase, another site, a form, part of a file, or a file it doesn't keep", async () => {
  const sw = load();
  await until(sw, "install");
  const none = [
    ask(sw, "/api/week"),
    ask(sw, "/api/push", { method: "POST" }),
    ask(sw, "/practice", { method: "POST", mode: "navigate" }),
    ask(sw, "/js/frame.js", { origin: "https://uxcgjmhikbxxaavltifj.supabase.co" }),
    ask(sw, "/js/frame.js", { origin: "https://elsewhere.example" }),
    ask(sw, "/home", { headers: { range: "bytes=0-10" } }),
    ask(sw, "/js/frame.js?v=2"),
    ask(sw, "/nowhere"),
    ask(sw, "/sw.js"),
    ask(sw, "/vendor/supabase-js-2.119.0/NOTICE.txt"),
    ask(sw, "/vendor/three-0.160.0/three.module.min.js?v=2"),
  ];
  for (const r of none) assert.equal(r.responded, null);
});

test("even if /api somehow got into the list, it would never be answered from the phone", async () => {
  const sw = load({ code: withList(CODE, { ...PLAIN, files: [...LIST.files, "/api/week", "/api/push"], sums: { ...PLAIN.sums, "/api/week": sumOf("/api/week"), "/api/push": sumOf("/api/push") } }) });
  await until(sw, "install");
  assert.equal(ask(sw, "/api/week").responded, null);
  assert.equal(ask(sw, "/api/push", { mode: "navigate" }).responded, null);
});

test("a kept page or file comes straight from the phone, without asking the server", async () => {
  const sw = load();
  await until(sw, "install");
  sw.calls.fetch.length = 0;
  assert.equal((await ask(sw, "/practice?from=bar", { mode: "navigate" }).responded).body, "/practice");
  assert.equal((await ask(sw, "/", { mode: "navigate" }).responded).body, "/");
  assert.equal((await ask(sw, "/css/frame.css").responded).body, "/css/frame.css");
  assert.equal(sw.calls.fetch.length, 0);
});

test("if a kept file has gone missing on the phone, the server answers instead", async () => {
  const sw = load({ answer: (p) => ok(`server ${p}`) });
  const r = await ask(sw, "/css/app.css").responded;
  assert.equal(r.body, "server /css/app.css");
});

test("a big library is kept the first time it's used, and only a whole, plain answer", async () => {
  const sw = load();
  const path = "/vendor/mediapipe-1.2.3/wasm/vision_wasm_internal.wasm";
  const first = ask(sw, path);
  assert.equal((await first.responded).body, path);
  await Promise.all(first.waits);
  sw.calls.fetch.length = 0;
  assert.equal((await ask(sw, path).responded).body, path);
  assert.equal(sw.calls.fetch.length, 0, "the second time comes from the phone");

  assert.equal(sw.caches.store.get(LIBS).size, 1, "kept under this version of the libraries");

  for (const res of [{ redirected: true }, { status: 404 }, { type: "opaque" }, { status: 206 }]) {
    const bad = load({ answer: (p) => ({ ...ok(p), ...res }) });
    const r = ask(bad, "/vendor/three-0.160.0/three.module.min.js");
    await r.responded;
    await Promise.all(r.waits);
    assert.equal(bad.caches.store.get(LIBS)?.size ?? 0, 0, JSON.stringify(res));
  }
});

test("on this computer it asks the server first, and uses the kept copy only with no server", async () => {
  let up = true;
  const sw = load({ host: "localhost:8790", answer: (p) => (up ? ok(`fresh ${p}`) : new Error("offline")) });
  await until(sw, "install");
  assert.equal((await ask(sw, "/home", { mode: "navigate" }).responded).body, "fresh /home");
  up = false;
  assert.equal((await ask(sw, "/home", { mode: "navigate" }).responded).body, "fresh /home", "the copy kept when it installed");
});

test("the off switch: phones stop answering from kept files, delete every kept set, and alerts keep working", async () => {
  assert.notEqual(OFF, CODE, "sw.js has the switch, set to on");
  const sw = load({ code: OFF });
  await until(sw, "install");
  assert.equal(sw.calls.fetch.length, 0, "nothing is fetched to keep");
  assert.equal(sw.calls.skip, 1);
  for (const name of [APP, LIBS, "skate-lodge-0123456789ab", "not-ours"]) await sw.caches.api.open(name);
  await until(sw, "activate");
  assert.deepEqual([...sw.caches.store.keys()], ["not-ours"]);
  for (const [path, mode] of [["/practice", "navigate"], ["/css/frame.css", "cors"], ["/vendor/three-0.160.0/three.module.min.js", "cors"]]) {
    assert.equal(ask(sw, path, { mode }).responded, null, path);
  }
  await until(sw, "push", {});
  assert.equal(sw.calls.shown.opts.body, "A session you picked has changed. Open Skate Lodge to see it.");
});

test("an alert still shows only the fixed words, whatever the push carries", async () => {
  const sw = load();
  const e = {
    get data() {
      throw new Error("read what the push carries");
    },
  };
  await until(sw, "push", e);
  assert.equal(sw.calls.shown.opts.body, "A session you picked has changed. Open Skate Lodge to see it.");
});

test("full blades show their own fixed words and the minutes, and nothing else the push says", async () => {
  const push = (said) => ({ data: { json: () => said } });
  let sw = load();
  await until(sw, "push", push({ kind: "sharpen", minutes: 1510, rink: "Somewhere", at: "7:15 pm" }));
  assert.equal(sw.calls.shown.title, "Time to sharpen your blades");
  assert.equal(sw.calls.shown.opts.body, "You've skated 25 h 10 m on them. Find a skate shop near your rinks?");
  assert.equal(sw.calls.shown.opts.tag, "sharpen");
  assert.ok(!JSON.stringify(sw.calls.shown).includes("Somewhere"));
  for (const said of [{ kind: "sharpen", minutes: "25 h" }, { kind: "sharpen", minutes: 1.5 }, { kind: "sharpen", minutes: -1 }, { kind: "sharpen" }, { kind: "other", minutes: 60 }, null, "sharpen"]) {
    sw = load();
    await until(sw, "push", push(said));
    assert.equal(sw.calls.shown.title, "Skate Lodge", JSON.stringify(said));
    assert.equal(sw.calls.shown.opts.body, "A session you picked has changed. Open Skate Lodge to see it.");
  }
  /* Tapping it opens My skates; any other alert opens the week. */
  for (const [tag, to] of [["sharpen", "/skates"], ["ice", "/"], ["/evil", "/"]]) {
    sw = load();
    let opened = null;
    sw.self.clients.openWindow = async (url) => void (opened = url);
    await until(sw, "notificationclick", { notification: { tag, close() {} } });
    assert.equal(opened, to, tag);
  }
});

test("every page signs up for the worker through the frame, after the page has loaded", () => {
  const js = readFileSync(new URL("../public/js/frame.js", import.meta.url), "utf8");
  assert.match(js, /navigator\.serviceWorker\.register\("\/sw\.js", \{ scope: "\/" \}\)/);
  assert.match(js, /addEventListener\("load", go, \{ once: true \}\)/);
});

test("installing fetches a few files at a time at low priority, so a page open at the same time isn't crowded out", async () => {
  let now = 0, most = 0;
  const answer = (p) => new Promise((r) => {
    now++;
    most = Math.max(most, now);
    setImmediate(() => (now--, r(ok(p))));
  });
  const first = load({ answer });
  await until(first, "install");
  assert.equal(most, 4, "never more than 4 at once");
  assert.equal(first.calls.fetch.length, LIST.files.length, "every file still fetched");
  assert.ok(first.calls.fetch.every((c) => c.opts.priority === "low"));
  assert.equal(first.calls.skip, 1);
});
