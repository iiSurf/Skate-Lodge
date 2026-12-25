/* Sweep 3 (SWEEP.md, 2026-12-23), the server, the service worker and the tools: one test or more per fix, each failing
   without it. A made-up store, network and clock; nothing outside is asked. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, rmSync, chmodSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, delimiter, dirname } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import vm from "node:vm";
import { runSpikes, THRESHOLDS, LOOKED } from "../server/spikes.js";
import { runRefresh, AT_ONCE, START_WITHIN_MS, READ_WITHIN_MS } from "../server/refresh.js";
import { saveCalendarPost, readPageSource, KRAKEN_SOURCES } from "../server/kraken.js";
import { findRange } from "../server/pagereader.js";
import { fileStore, supabaseStore, DB_TIMEOUT_MS } from "../server/store.js";
import { BUDGET_MS } from "../server/housekeeping.js";
import { act } from "../server/clips.js";
import { flush } from "../api/push.js";
import weekHandler from "../api/week.js";
import { newVapidKeys } from "../server/webpush.js";
import { swList, withList, sumOf } from "../tools/sw-files.mjs";

const HOUR = 3600000;
const T = (s) => new Date(s).getTime();

/* ---------- A9: every report of an account under 13 reaches the owner ---------- */

/* Runs the alerts at these times over reports at those, as the database counts them. Returns each alert sent. */
async function alertsOver(times, reports, { kind = "under13", send } = {}) {
  let now = 0;
  const runs = new Map(), sent = [];
  const store = {
    switchOn: async () => true,
    ownerPhones: async () => [{ endpoint: "made-up" }],
    lastRun: async (n) => runs.get(n) || null,
    setLastRun: async (n, when) => void runs.set(n, when),
    claimRun: async (n, gap) => (runs.has(n) && now - T(runs.get(n)) < gap ? false : (runs.set(n, new Date(now).toISOString()), true)),
    spikeCounts: async (since) => ({ [kind]: reports.filter((r) => r >= T(since) && r <= now).length }),
  };
  for (const t of times) {
    now = t;
    await runSpikes({ store, keys: {}, now: () => new Date(now), send: async (p, k, { message }) => {
      const got = send ? await send(now) : "sent";
      if (got === "sent") sent.push({ at: now, n: JSON.parse(message).n });
      return got;
    } });
  }
  return { sent, runs };
}
const total = (sent) => sent.reduce((a, x) => a + x.n, 0);
const DAY = ["13:40", "19:20", "00:50", "05:10"];
const runsFrom = (late = () => 0) => Array.from({ length: 16 }, (_, i) => T(`2026-12-${String(20 + Math.floor((i + 2) / 4)).padStart(2, "0")}T${DAY[i % 4]}Z`) + late(i));

test("A9: a report just after an alert is alerted at a later run, whatever its minute, and none twice", async () => {
  const times = runsFrom();
  const first = times[0] - HOUR;
  for (let m = 10; m < 24 * 60; m += 10) {
    const { sent } = await alertsOver(times, [first, times[0] + m * 60000]);
    /* One landing in a run's own last 5 seconds may be in the next alert too: that beats missing one still being saved. */
    const during = times.includes(times[0] + m * 60000);
    assert.ok(during ? total(sent) >= 2 : total(sent) === 2, `a report ${m} minutes after the first alert: ${JSON.stringify(sent)}`);
  }
});

test("A9: nothing is missed when GitHub starts late or leaves a run out", async () => {
  const late = runsFrom((i) => (i * 37 % 100) * 60000);
  const gaps = [runsFrom()[0], runsFrom()[0] + 15 * HOUR, runsFrom()[0] + 40 * HOUR, runsFrom()[0] + 47 * HOUR];
  for (const times of [late, gaps]) {
    const reports = [];
    for (let t = times[0] - 8 * HOUR; t < times.at(-1) - 16 * HOUR; t += 97 * 60000) reports.push(t);
    const { sent } = await alertsOver([...times, times.at(-1) + 7 * HOUR], reports);
    assert.equal(total(sent), reports.length);
    for (let i = 1; i < sent.length; i++) assert.ok(sent[i].at - sent[i - 1].at >= 6 * HOUR - 10000, "still once per 6 hours");
  }
});

test("A9: an alert no phone got is tried again, and a burst in the quiet time still counts for the other kinds", async () => {
  const times = runsFrom();
  let tries = 0;
  const lost = await alertsOver(times, [times[0] - HOUR], { send: async () => (++tries === 1 ? "failed" : "sent") });
  assert.deepEqual(lost.sent.map((x) => x.n), [1]);
  assert.equal(lost.sent[0].at, times[1]);
  const burst = [...Array(THRESHOLDS.signups).fill(times[0] - HOUR), ...Array(THRESHOLDS.signups).fill(times[0] + 20 * 60000)];
  assert.deepEqual((await alertsOver(times, burst, { kind: "signups" })).sent.map((x) => x.n), [10, 10]);
  assert.ok(lost.runs.has(LOOKED));
});

/* ---------- B15: an empty Kraken week ---------- */

const CAL = "kraken-freestyle-calendar", PAGE = "kraken-freestyle-week";
const krakenRow = (id) => ({ id, rinkId: "kraken", kind: "mixed", via: KRAKEN_SOURCES[id].via, url: KRAKEN_SOURCES[id].url, approved: true, termsChecked: "2026-12-13" });
const FREESTYLE = readFileSync(new URL("./fixtures/pages/kraken-freestyle.html", import.meta.url), "utf8");

function krakenStore() {
  const dir = mkdtempSync(join(tmpdir(), "sweep3-"));
  const file = join(dir, "store.json");
  writeFileSync(file, JSON.stringify({ sessions: [], checks: {}, runs: {}, switches: { schedule_job: true, page_reader: true } }));
  const store = fileStore(pathToFileURL(file));
  store.sources = async () => [krakenRow(CAL), krakenRow(PAGE)];
  store.claimRun = async () => true;
  return { store, done: () => rmSync(dir, { recursive: true, force: true }) };
}
/* Four weeks from Sunday January 3, one session in each of the weeks named (0 to 3). */
const NOW = () => new Date("2027-01-03T20:00:00Z");
const SUN = ["2027-01-03", "2027-01-10", "2027-01-17", "2027-01-24"];
const post = (weeks) => ({ calendars: [{ name: "freestyle", from: SUN[0], weeks: 4, rows: weeks.map((w) => ({ date: SUN[w], time: "6:00am - 7:00am", title: "Open Freestyle" })) }] });
const dates = async (store, id) => [...new Set((await store.sessionsOf(id, SUN[0])).map((r) => r.date))].sort();
const readThePage = (store) => readPageSource(krakenRow(PAGE), { store, today: SUN[0], now: NOW(), fetch: async () => ({ text: FREESTYLE }) });

/* Each run a little over four hours after the last: one that comes sooner leaves a calendar just read alone (FRESH_MS). */
const spaced = () => {
  let n = 0;
  return () => {
    const when = Date.parse("2027-01-03T08:30:00Z") + n++ * 241 * 60000; // from half past midnight that Sunday
    return () => new Date(when);
  };
};

test("B15: a week that had sessions and comes back empty keeps them, and goes when the next run agrees", async () => {
  const { store, done } = krakenStore();
  const next = spaced();
  try {
    const save = (weeks) => saveCalendarPost({ store, body: post(weeks), now: next() });
    await save([0, 1, 2, 3]);
    assert.equal((await save([0, 2, 3])).results[0].ok, true);
    assert.deepEqual(await dates(store, CAL), SUN, "the empty week's sessions are kept");
    /* The page doesn't show that week a second time while its own sessions stand. */
    assert.ok((await readThePage(store)).rows.every((r) => r.date > "2027-01-30"));
    /* A run that couldn't read in between is neither agreement nor forgetting. */
    await saveCalendarPost({ store, body: { calendars: [{ name: "freestyle", problem: "blocked" }] }, now: next() });
    assert.deepEqual(await dates(store, CAL), SUN);
    await save([0, 2, 3]);
    assert.deepEqual(await dates(store, CAL), [SUN[0], SUN[2], SUN[3]], "empty twice: taken as empty");
    /* Filled in again after one empty run: the doubt is over, so the next empty run is a first one again. */
    await save([0, 1, 2, 3]);
    await save([0, 1, 2]);
    await save([0, 1, 2, 3]);
    await save([0, 1, 2]);
    assert.deepEqual(await dates(store, CAL), SUN.slice(1), "all but the first Sunday, which is over by now");
  } finally {
    done();
  }
});

test("B15: an empty week the rink's own page has sessions for stays with the page until the next run agrees", async () => {
  const { store, done } = krakenStore();
  const next = spaced();
  try {
    await store.replaceSessions(PAGE, SUN[0], (await readThePage(store)).rows);
    const inWeek = async () => (await dates(store, PAGE)).filter((d) => d >= SUN[1] && d < SUN[2]);
    const had = await inWeek();
    assert.ok(had.length > 0);
    await saveCalendarPost({ store, body: post([0, 2, 3]), now: next() });
    assert.deepEqual(await inWeek(), had);
    assert.deepEqual((await dates(store, PAGE)).filter((d) => d < SUN[1]), [], "a week the calendar showed is the calendar's");
    const again = [...new Set((await readThePage(store)).rows.map((r) => r.date))].filter((d) => d < "2027-01-31");
    assert.deepEqual(again, had, "the calendar job fills that week and no other");
    await saveCalendarPost({ store, body: post([0, 2, 3]), now: next() });
    assert.deepEqual(await inWeek(), []);
  } finally {
    done();
  }
});

/* ---------- B16 and the same catch in kraken.js; C9 ---------- */

const ICS = "BEGIN:VCALENDAR\r\nEND:VCALENDAR";
const src = (id, host) => ({ id, rinkId: "kent", via: "ics", kind: "public", url: `https://${host}/${id}`, approved: true, termsChecked: "2026-12-13" });
const jobStore = (sources, over = {}) => ({ claimRun: async () => true, switchOn: async () => true, rinks: async () => [{ id: "kent" }], sources: async () => sources, replaceSessions: async () => {}, recordCheck: async () => {}, ...over });

test("B16: a database that fails for one rink doesn't stop the others", async () => {
  const saved = [];
  const store = jobStore([src("a", "one.example"), src("b", "one.example"), src("c", "two.example")], {
    replaceSessions: async (id) => {
      if (id === "a") throw new Error("The database answered 503.");
      saved.push(id);
    },
    recordCheck: async (id) => {
      if (id === "a") throw new Error("The database answered 503.");
    },
  });
  const r = await runRefresh({ store, fetch: async () => ({ text: ICS }) });
  assert.deepEqual(r.results.map((x) => [x.source, x.ok]), [["a", false], ["b", true], ["c", true]]);
  assert.deepEqual(saved.sort(), ["b", "c"]);
});

test("the Kraken post: a failure that can't be noted doesn't stop the other calendar", async () => {
  const sources = ["kraken-public-calendar", CAL].map(krakenRow);
  const store = jobStore(sources, { recordCheck: async (id) => {
    if (id === "kraken-public-calendar") throw new Error("The database answered 503.");
  } });
  const r = await saveCalendarPost({ store, body: { calendars: [{ name: "public", problem: "blocked" }, ...post([0]).calendars] }, now: NOW });
  assert.deepEqual(r.results.map((x) => x.ok), [false, true]);
});

test("C9: up to 3 sites are read at once, never one site twice at once, and none is begun after 40 seconds", async () => {
  const sources = [src("a1", "a.example"), src("a2", "a.example"), src("b1", "b.example"), src("c1", "c.example"), src("d1", "d.example")];
  const busy = new Map();
  let running = 0, most = 0;
  const fetch = async (url) => {
    const host = new URL(url).hostname;
    busy.set(host, (busy.get(host) || 0) + 1);
    assert.equal(busy.get(host), 1, `${host} asked twice at once`);
    most = Math.max(most, ++running);
    await new Promise((r) => setTimeout(r, 5));
    running--;
    busy.set(host, busy.get(host) - 1);
    return { text: ICS };
  };
  const r = await runRefresh({ store: jobStore(sources), fetch });
  assert.equal(most, AT_ONCE);
  assert.deepEqual(r.results.map((x) => [x.source, x.ok]), sources.map((s) => [s.id, true]), "every one read, in the sources' order");

  let t = 0;
  const begun = [];
  const slow = await runRefresh({ store: jobStore(sources), clock: () => t, fetch: async (url) => {
    begun.push(new URL(url).pathname.slice(1));
    await null;
    t = START_WITHIN_MS;
    return { text: ICS };
  } });
  assert.deepEqual(begun, ["a1", "b1", "c1"]);
  assert.deepEqual(slow.results.filter((x) => x.skipped).map((x) => x.source), ["a2", "d1"]);
  assert.ok(START_WITHIN_MS <= 40000);
});

test("C9: a read begun late is stopped in time for the writes and the housekeeping, and the old sessions stay", async () => {
  /* Google answers slowly, always with one more page: every fetch takes all the time it's given. */
  const google = { ...src("g", "g.example"), via: "google", calendarId: "made-up@group.calendar.google.com" };
  let t = 0;
  const asked = [], checks = [];
  const store = jobStore([google], {
    replaceSessions: async (id) => assert.notEqual(id, "g", "a read cut short saves nothing"),
    recordCheck: async (id, c) => void checks.push([id, c.ok]),
  });
  /* The database holds the start back to just under 40 seconds. */
  store.sources = async () => ((t = START_WITHIN_MS - 1000), [google]);
  const r = await runRefresh({ store, clock: () => t, env: { GOOGLE_API_KEY: "made-up" }, fetch: async (url, { timeoutMs }) => {
    asked.push(timeoutMs);
    t += timeoutMs;
    return { text: JSON.stringify({ items: [], nextPageToken: "more" }) };
  } });
  assert.deepEqual(asked, [20000, 20000, 6000], "the last page gets only the time left, and there is no fourth");
  assert.equal(t, READ_WITHIN_MS);
  assert.deepEqual([r.results[0].ok, checks], [false, [["g", false]]]);
  const max = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")).functions["api/refresh.js"].maxDuration * 1000;
  assert.ok(3000 + READ_WITHIN_MS + 2 * DB_TIMEOUT_MS + BUDGET_MS <= max, "the ticket, the writes and the housekeeping still fit");
});

test("C9: the source tried longest ago goes first, so none is left out run after run", async () => {
  const sources = ["a", "b", "c", "d", "e"].map((id) => src(id, `${id}.example`));
  const last = { a: "2026-12-20T13:40:00Z", b: "2026-12-20T13:40:00Z", c: "2026-12-20T13:40:00Z", d: "2026-12-20T05:10:00Z" }; // e never
  const store = jobStore(sources, { lastTries: async () => last, recordCheck: async (id, c) => void (last[id] = c.lastTried) });
  let hour = 0;
  const run = async () => {
    let t = 0;
    const begun = [];
    hour++;
    const r = await runRefresh({ store, clock: () => t, now: () => new Date(T("2026-12-21T00:00Z") + hour * HOUR), fetch: async (url) => {
      begun.push(new URL(url).pathname.slice(1));
      await null;
      t = START_WITHIN_MS;
      return { text: ICS };
    } });
    assert.deepEqual(r.results.map((x) => x.source), ["a", "b", "c", "d", "e"], "the answer keeps the sources' order");
    return begun;
  };
  assert.deepEqual(await run(), ["e", "d", "a"]);
  assert.deepEqual(await run(), ["b", "c", "a"]);
  store.lastTries = async () => { throw new Error("The database answered 503."); };
  assert.deepEqual(await run(), ["a", "b", "c"], "not knowing doesn't stop the job");
});

test("C9: both stores say when each source was last tried", async () => {
  const { store, done } = krakenStore();
  const real = globalThis.fetch;
  try {
    await store.recordCheck("x", { lastTried: "2026-12-20T13:40:00Z", ok: false });
    assert.deepEqual(await store.lastTries(), { x: "2026-12-20T13:40:00Z" });
    globalThis.fetch = async () => Response.json([{ source_id: "x", last_tried: "2026-12-20T13:40:00Z" }]);
    assert.deepEqual(await supabaseStore({ SUPABASE_URL: "https://made-up.supabase.co", SUPABASE_SECRET_KEY: "sb_secret_x" }).lastTries(), { x: "2026-12-20T13:40:00Z" });
  } finally {
    globalThis.fetch = real;
    done();
  }
});

/* ---------- B17 ---------- */

test("B17: one alert list that fails doesn't lose the ones already claimed", async () => {
  const k = newVapidKeys(), phone = newVapidKeys();
  const env = { SUPABASE_URL: "https://made-up.supabase.co", SUPABASE_SECRET_KEY: "sb_secret_x", VAPID_PUBLIC_KEY: k.publicKey, VAPID_PRIVATE_KEY: k.privateKey };
  const real = globalThis.fetch;
  for (const bad of ["push_due", "push_due_messages"]) {
    const other = bad === "push_due" ? "push_due_messages" : "push_due";
    globalThis.fetch = async (url) => {
      const name = String(url).split("/rpc/")[1];
      if (name === bad) return new Response("", { status: 500 });
      return Response.json(name === other ? [{ endpoint: "https://web.push.apple.com/made-up-address-0123456789", p256dh: phone.publicKey, auth: "A".repeat(22) }] : []);
    };
    try {
      assert.deepEqual(await flush(env, { transport: async () => ({ status: 201 }) }), { sent: 1 }, bad);
    } finally {
      globalThis.fetch = real;
    }
  }
});

/* ---------- B20 ---------- */

test("B20: a session ending at 12:00am is read as ending at midnight", () => {
  for (const line of ["10:45pm - 12:00am", "10:45 PM to 12 AM", "10:45 - 12:00am"]) {
    const r = findRange(line);
    assert.deepEqual([r?.start, r?.end], ["22:45", "23:59"], line);
  }
  assert.equal(findRange("11:00am - 12:00am"), null, "from the morning it's more likely noon, so it isn't guessed");
  assert.equal(findRange("10:45pm - 12:30am"), null, "past midnight is still not read");
});

/* ---------- B21 ---------- */

test("B21: Storage not answering leaves the clip alone; a bad file is still deleted", async () => {
  const id = "11111111-1111-4111-8111-111111111111", path = `${id}/${id}.mp4`;
  const clipsWith = (read) => {
    const calls = [];
    return { calls, user: () => ({ rpc: async () => ({ ok: true, path }) }), admin: { rpc: async (n) => (calls.push(n), n === "clip_trash_due" ? [path] : null) }, read, remove: async () => (calls.push("remove"), true) };
  };
  const down = async () => { throw new Error("reading the clip answered 503"); };
  const head = Buffer.alloc(16);
  head.writeUInt32BE(16, 0);
  head.write("ftypisom", 4);
  let asked = 0;
  for (const read of [down, async (p, a, b) => (++asked % 2 ? { bytes: new Uint8Array(head), total: 5000 } : down())]) {
    const c = clipsWith(read);
    assert.deepEqual(await act(c, "t", { do: "done", id }), { ok: false, why: "server" });
    assert.deepEqual(c.calls, [], "nothing refused, nothing deleted");
  }
  const bad = clipsWith(async (p, a, b) => ({ bytes: new Uint8Array(b - a), total: 5000 }));
  assert.equal((await act(bad, "t", { do: "done", id })).why, "type");
  assert.ok(bad.calls.includes("clip_refuse") && bad.calls.includes("remove"));
  let n = 0;
  const once = clipsWith(async (p, a, b) => (++n === 1 ? down() : { bytes: new Uint8Array(b - a), total: 5000 }));
  assert.equal((await act(once, "t", { do: "done", id })).why, "type", "one miss is asked again and judged");
});

/* ---------- C5 ---------- */

test("C5: /api/week asks for everything at once, and its cache rule is as it was", async () => {
  const env = { SUPABASE_URL: "https://made-up.supabase.co", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x", SUPABASE_SECRET_KEY: "sb_secret_x" };
  const old = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
  const real = globalThis.fetch;
  let waiting = [];
  const rounds = [];
  Object.assign(process.env, env);
  /* Everything asked before anything is answered is one round. */
  globalThis.fetch = (url) => new Promise((done) => {
    if (!waiting.length) setTimeout(() => {
      const all = waiting;
      waiting = [];
      rounds.push(all.length);
      for (const w of all) w.done(new Response("[]"));
    }, 10);
    waiting.push({ url, done });
  });
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = JSON.parse(b); } };
  try {
    await weekHandler({ method: "GET", url: "/api/week", headers: {} }, res);
  } finally {
    globalThis.fetch = real;
    for (const [k, v] of Object.entries(old)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
  assert.equal(res.statusCode, 200);
  assert.deepEqual(rounds, [7]);
  assert.equal(res.headers["cache-control"], "public, max-age=60, s-maxage=300", "an answer kept longer could say yesterday is today");
});

/* ---------- C12, D15, D21: the service worker ---------- */

const CODE = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const FILES = ["/", "/practice", "/js/a.js", "/js/b.js", "/css/c.css"];
const answer = (body) => ({ status: 200, type: "basic", redirected: false, body, clone() { return this; }, arrayBuffer: async () => new Uint8Array(Buffer.from(body)).buffer });
const codeFor = (version, bodies) => withList(CODE, { version, libsVersion: "l", files: FILES, libDirs: ["/models/"], sums: Object.fromEntries([...FILES, "/models/m.bin"].map((f) => [f, sumOf(bodies(f))])) });

function worker(code, { store = new Map(), site, broken = false }) {
  const on = {}, fetched = [];
  const caches = {
    open: async (n) => {
      if (broken) throw new Error("UnknownError");
      if (!store.has(n)) store.set(n, new Map());
      const m = store.get(n);
      return { put: async (p, r) => void m.set(p, r), match: async (p) => m.get(p) };
    },
    keys: async () => [...store.keys()],
    delete: async (n) => store.delete(n),
  };
  const self = { location: new URL("https://skate-lodge.vercel.app/sw.js"), addEventListener: (t, f) => (on[t] = f), skipWaiting: async () => {}, clients: { claim: async () => {} }, registration: { showNotification: async (title, o) => (self.shown = o.body) } };
  const fetch = async (what) => {
    const p = typeof what === "string" ? what : new URL(what.url).pathname;
    fetched.push(p);
    return site(p);
  };
  vm.runInNewContext(code, { crypto, Uint8Array, setTimeout: (f) => setImmediate(f), self, caches, fetch, URL });
  const wait = (type, e = {}) => { let p; on[type]({ ...e, waitUntil: (x) => (p = x) }); return p; };
  const get = (path, mode = "cors") => { let p; on.fetch({ request: { url: `https://skate-lodge.vercel.app${path}`, method: "GET", mode, headers: new Headers() }, respondWith: (x) => (p = x), waitUntil: () => {} }); return p; };
  return { store, fetched, self, wait, get };
}

test("C12: a download cut off goes on from what's kept, and a new version fetches only what changed", async () => {
  const v1 = (f) => `one ${f}`;
  const cut = worker(codeFor("v1", v1), { site: (p) => { if (p === "/css/c.css") throw new Error("no signal"); return answer(v1(p)); } });
  await assert.rejects(cut.wait("install"));
  await new Promise((r) => setTimeout(r, 20)); // the other downloads end on their own
  const again = worker(codeFor("v1", v1), { store: cut.store, site: (p) => answer(v1(p)) });
  await again.wait("install");
  assert.deepEqual(again.fetched, ["/css/c.css"]);

  /* Version 2 changes one script. The pages are asked for again all the same: a kept page keeps its old headers. */
  const v2 = (f) => (f === "/js/b.js" ? "two" : v1(f));
  const next = worker(codeFor("v2", v2), { store: cut.store, site: (p) => answer(v2(p)) });
  await next.wait("install");
  assert.deepEqual(next.fetched.sort(), ["/", "/js/b.js", "/practice"]);
  const kept = next.store.get("skate-lodge-v2");
  assert.deepEqual(FILES.map((f) => kept.get(f).body), FILES.map(v2));
});

test("C12: a kept copy that isn't the version's own file is never used", async () => {
  const good = (f) => `good ${f}`;
  const store = new Map([["skate-lodge-v1", new Map(FILES.map((f) => [f, answer("damaged")]))], ["skate-lodge-v0", new Map(FILES.map((f) => [f, answer("old")]))]]);
  const sw = worker(codeFor("v1", good), { store, site: (p) => answer(good(p)) });
  await sw.wait("install");
  assert.deepEqual(FILES.map((f) => store.get("skate-lodge-v1").get(f).body), FILES.map(good));
});

test("D15: kept files that can't be read don't stop a page, a script or a big library with signal", async () => {
  const sw = worker(codeFor("v1", (f) => f), { broken: true, site: (p) => answer(p) });
  assert.equal((await sw.get("/practice", "navigate")).body, "/practice");
  assert.equal((await sw.get("/js/a.js")).body, "/js/a.js");
  assert.equal((await sw.get("/models/m.bin")).body, "/models/m.bin");
});

test("D21: the owner's alerts name no number of hours, since the count may reach further back", async () => {
  for (const what of Object.keys(THRESHOLDS)) {
    const sw = worker(CODE, { site: () => answer("") });
    await sw.wait("push", { data: { json: () => ({ kind: "spike", what, n: 7 }) } });
    assert.match(sw.self.shown, /^7 /);
    assert.doesNotMatch(sw.self.shown, /hours/, what);
  }
});

/* ---------- D21: the alert keys ---------- */

test("D21: vapid-keys changes nothing when Doppler doesn't answer or the keys are there", () => {
  const dir = mkdtempSync(join(tmpdir(), "doppler-"));
  try {
    /* A made-up doppler: it notes what it's told to save, and its first answers can fail. */
    const log = join(dir, "saved"), exe = join(dir, "doppler");
    writeFileSync(exe, `#!${process.execPath}
const fs = require("fs"), a = process.argv.slice(2);
if (a[1] === "set") { fs.appendFileSync(${JSON.stringify(log)}, a[2] + "=" + fs.readFileSync(0, "utf8") + "\\n"); process.exit(0); }
if (process.env.MADE_UP === "down") { console.error("no answer"); process.exit(1); }
if (a.includes("--only-names")) console.log(process.env.MADE_UP === "keys" ? '{"VAPID_PUBLIC_KEY":{}}' : "{}");
else { const m = /VAPID_PUBLIC_KEY=(.*)/.exec(fs.existsSync(${JSON.stringify(log)}) ? fs.readFileSync(${JSON.stringify(log)}, "utf8") : ""); if (!m && process.env.MADE_UP !== "keys") process.exit(1); console.log(m ? m[1] : "old"); }
`);
    chmodSync(exe, 0o755);
    const tool = fileURLToPath(new URL("../tools/vapid-keys.mjs", import.meta.url));
    const run = (state) => spawnSync(process.execPath, [tool, "dev"], { encoding: "utf8", env: { PATH: `${dir}${delimiter}${dirname(process.execPath)}`, MADE_UP: state } });
    const down = run("down");
    assert.equal(down.status, 1);
    assert.match(down.stderr, /nothing changed/);
    assert.equal(run("keys").status, 0);
    assert.equal(existsSync(log), false, "no key was written");
    assert.equal(run("none").status, 0);
    assert.match(readFileSync(log, "utf8"), /VAPID_PRIVATE_KEY=.+\nVAPID_PUBLIC_KEY=/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the store hands over a check's note, where the empty weeks are named", async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => (assert.match(String(url), /select=[^&]*\bmessage\b/), Response.json([{ last_ok: null, ok: true, covered_from: null, covered_to: null, message: "note" }]));
  try {
    assert.equal((await supabaseStore({ SUPABASE_URL: "https://made-up.supabase.co", SUPABASE_SECRET_KEY: "sb_secret_x" }).checkOf("x")).message, "note");
  } finally {
    globalThis.fetch = real;
  }
});
