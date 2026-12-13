/* The gate's two code items (BUILD.md phase 6): spike alerts to the owner (server/spikes.js) and the clean-up's call
   (server/housekeeping.js, migration 0043). The SQL itself is tried in supabase/tests/tidy.sql. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { THRESHOLDS, WINDOW_MS, COOLDOWN_MS, overThreshold, spikeMessage, runSpikes } from "../server/spikes.js";
import { runHousekeeping } from "../server/housekeeping.js";
import { newVapidKeys, vapidKeys } from "../server/webpush.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const KEYS = { publicKey: "k", key: {} };
const PHONE = { endpoint: "https://web.push.apple.com/owner-phone-made-up-0000000000", p256dh: "p", auth: "a" };

/* A store with only what the housekeeping uses. With claimRun: the database's one-step claim; without: lastRun/setLastRun. */
function fakeStore({ counts = {}, phones = [PHONE], switches = {}, oneStep = true, tidy = async () => ({}) } = {}) {
  const runs = new Map();
  const s = {
    runs,
    tidied: 0,
    forgotten: [],
    asked: [],
    async switchOn(name) {
      return switches[name] !== false;
    },
    async ownerPhones() {
      return phones;
    },
    async spikeCounts(since) {
      s.asked.push(since);
      return counts;
    },
    async tidyLogs() {
      s.tidied++;
      return tidy();
    },
    async forgetDeadPhone(endpoint) {
      s.forgotten.push(endpoint);
    },
    async lastRun(name) {
      return runs.get(name) || null;
    },
    async setLastRun(name, when) {
      runs.set(name, when);
    },
  };
  if (oneStep) s.claimRun = async (name, gapMs) => {
    const last = runs.get(name);
    if (last && Date.now() - new Date(last) < gapMs) return false;
    runs.set(name, new Date().toISOString());
    return true;
  };
  return s;
}

/* A clock the test moves, used both by the code and by the fake's one-step claim. */
function clock(start = "2026-12-13T12:00:00Z") {
  let t = new Date(start).getTime();
  return { now: () => new Date(t), add: (ms) => (t += ms) };
}
function withClock(store, c) {
  if (store.claimRun) store.claimRun = async (name, gapMs) => {
    const last = store.runs.get(name);
    if (last && c.now() - new Date(last) < gapMs) return false;
    store.runs.set(name, c.now().toISOString());
    return true;
  };
  return store;
}
function sender() {
  const sent = [];
  const send = async (phone, keys, { message }) => {
    sent.push({ endpoint: phone.endpoint, message: JSON.parse(message) });
    return "sent";
  };
  return { sent, send };
}

test("thresholds: a count reaching its number alerts, one under it doesn't", () => {
  for (const [kind, limit] of Object.entries(THRESHOLDS)) {
    assert.deepEqual(overThreshold({ [kind]: limit }), [{ kind, n: limit }], kind);
    assert.deepEqual(overThreshold({ [kind]: limit - 1 }), [], kind);
  }
  assert.equal(THRESHOLDS.under13, 1, "every under-13 report is worth an alert");
  assert.ok(Object.isFrozen(THRESHOLDS));
});

test("thresholds: unknown kinds and anything not a whole number are ignored", () => {
  assert.deepEqual(overThreshold({ who: 1000, signups: "100", reports: 5.5, blocks: NaN, asks: Infinity }), []);
  assert.deepEqual(overThreshold(null), []);
  assert.deepEqual(overThreshold({ __proto__: { signups: 99 } }), []);
  assert.deepEqual(overThreshold({ signups: 12, under13: 1 }).map((x) => x.kind), ["signups", "under13"]);
});

test("the alert carries only its kind and a whole number", () => {
  assert.deepEqual(JSON.parse(spikeMessage("signups", 12.4)), { kind: "spike", what: "signups", n: 12 });
  assert.deepEqual(JSON.parse(spikeMessage("blocks", -3)), { kind: "spike", what: "blocks", n: 0 });
  assert.deepEqual(JSON.parse(spikeMessage("asks", 1e12)), { kind: "spike", what: "asks", n: 1000000 });
});

for (const oneStep of [true, false]) {
  test(`once per kind per window (${oneStep ? "claimed in the database" : "the fallback claim"})`, async () => {
    const c = clock();
    const store = withClock(fakeStore({ counts: { signups: 20, blocks: 1 }, oneStep }), c);
    const { sent, send } = sender();
    assert.deepEqual(await runSpikes({ store, keys: KEYS, send, now: c.now }), { alerts: 1 });
    assert.deepEqual(sent.map((x) => x.message), [{ kind: "spike", what: "signups", n: 20 }]);
    assert.equal(store.asked[0], new Date(c.now() - WINDOW_MS).toISOString(), "counts the last 6 hours");

    c.add(COOLDOWN_MS - 60 * 1000);
    assert.deepEqual(await runSpikes({ store, keys: KEYS, send, now: c.now }), { alerts: 0 }, "still in the window: nothing");
    assert.equal(sent.length, 1);

    // A different kind spiking inside the first kind's window still alerts, once.
    const store2 = withClock(fakeStore({ counts: { signups: 20, reports: 9 }, oneStep }), c);
    store2.runs.set("spike:signups", store.runs.get("spike:signups"));
    assert.deepEqual(await runSpikes({ store: store2, keys: KEYS, send, now: c.now }), { alerts: 1 });
    assert.equal(sent.at(-1).message.what, "reports");

    c.add(2 * 60 * 1000);
    assert.deepEqual(await runSpikes({ store, keys: KEYS, send, now: c.now }), { alerts: 1 }, "after the window: once more");
    assert.equal(sent.length, 3);
  });
}

test("every owner phone gets it; a gone phone is forgotten", async () => {
  const other = { ...PHONE, endpoint: "https://fcm.googleapis.com/fcm/send/owner-second-made-up-000" };
  const store = fakeStore({ counts: { under13: 1 }, phones: [PHONE, other] });
  const sent = [];
  const send = async (phone) => (sent.push(phone.endpoint), phone === other ? "gone" : "sent");
  await runSpikes({ store, keys: KEYS, send });
  assert.deepEqual(sent, [PHONE.endpoint, other.endpoint]);
  assert.deepEqual(store.forgotten, [other.endpoint]);
});

test("switches, keys and phones: any missing sends nothing and claims nothing", async () => {
  const { sent, send } = sender();
  for (const opts of [{ switches: { spike_alerts: false } }, { switches: { push: false } }, { phones: [] }]) {
    const store = fakeStore({ counts: { signups: 99 }, ...opts });
    assert.equal((await runSpikes({ store, keys: KEYS, send })).alerts, 0);
    assert.equal(store.runs.size, 0, "no claim, so the alert can go once things are back on");
    assert.equal(store.asked.length, 0, "not even counted");
  }
  const store = fakeStore({ counts: { signups: 99 } });
  assert.equal((await runSpikes({ store, keys: null, send })).alerts, 0);
  assert.equal(sent.length, 0);
});

test("housekeeping: tidies and alerts, at most once an hour, each part even if the other fails", async () => {
  const c = clock();
  const k = newVapidKeys();
  const env = { VAPID_PUBLIC_KEY: k.publicKey, VAPID_PRIVATE_KEY: k.privateKey };
  assert.ok(vapidKeys(env));
  const store = withClock(fakeStore({ counts: { blocks: 50 } }), c);
  const { sent, send } = sender();
  assert.deepEqual(await runHousekeeping({ store, env, send, now: c.now }), { ran: true, tidied: true, alerts: 1 });
  assert.equal(store.tidied, 1);
  c.add(30 * 60 * 1000);
  assert.deepEqual(await runHousekeeping({ store, env, send, now: c.now }), { ran: false });
  assert.equal(store.tidied, 1);
  c.add(31 * 60 * 1000);

  const broken = withClock(fakeStore({ counts: { under13: 2 }, tidy: async () => { throw new Error("tidy_logs answered 404"); } }), c);
  assert.deepEqual(await runHousekeeping({ store: broken, env, send, now: c.now }), { ran: true, tidied: false, alerts: 1 });

  const noKeys = withClock(fakeStore({ counts: { under13: 2 } }), c);
  assert.deepEqual(await runHousekeeping({ store: noKeys, env: {}, send, now: c.now }), { ran: true, tidied: true, alerts: 0 });
});

test("the job's answer carries no counts, and its public log prints only ran and each calendar's ok", () => {
  const api = read("api/refresh.js");
  assert.match(api, /housekeeping = \{ ran: h\.ran === true, tidied: h\.tidied === true \}/);
  assert.doesNotMatch(api, /\balerts\b(?! to the owner)/, "the number of alerts isn't in the answer");
  const wf = read("../.github/workflows/refresh.yml");
  assert.match(wf, /jq -c '\{ran, read: \[\.results\[\]\? \| \{source, ok\}\]\}'/);
});

test("0043: the functions are the job's only, the switch is on, ready.sql and CI know them", () => {
  const sql = read("supabase/migrations/0043_tidy.sql");
  for (const f of ["tidy_logs()", "spike_counts(timestamptz)", "owner_phones()"]) assert.ok(sql.includes(`public.${f}`), f);
  assert.match(sql, /revoke execute on function public\.tidy_logs\(\), public\.spike_counts\(timestamptz\), public\.owner_phones\(\) from public, anon, authenticated;/);
  assert.match(sql, /grant execute on function public\.tidy_logs\(\), public\.spike_counts\(timestamptz\), public\.owner_phones\(\) to service_role;/);
  assert.equal((sql.match(/security definer\s+set search_path = ''/g) || []).length, 3);
  assert.match(sql, /\('spike_alerts', true,/);
  assert.match(read("supabase/checks/ready.sql"), /\(45, 'The gate: old logs cleared and spike alerts to the owner/);
  assert.ok(read("../.github/workflows/ci.yml").includes("supabase/tests/tidy.sql"));
  // Every kind the server alerts on is a kind the database counts, and the phone has words for.
  const sw = read("public/sw.js");
  for (const kind of Object.keys(THRESHOLDS)) {
    assert.ok(sql.includes(`'${kind}',`), `spike_counts gives ${kind}`);
    assert.ok(new RegExp(`\\b${kind}: "`).test(sw), `sw.js has words for ${kind}`);
  }
});

/* The review of `gate` (2026-12-13): time limits, so /api/refresh never passes its maxDuration because of these. */
test("every database call carries a time limit", async () => {
  const { supabaseStore, DB_TIMEOUT_MS } = await import("../server/store.js");
  assert.ok(DB_TIMEOUT_MS > 0 && DB_TIMEOUT_MS <= 10000);
  const real = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url, opts) => (seen.push(opts.signal), { ok: true, text: async () => "{}" });
  try {
    const store = supabaseStore({ SUPABASE_URL: "https://made-up.supabase.co", SUPABASE_SECRET_KEY: "sb_secret_x", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x" });
    await store.tidyLogs();
    await store.spikeCounts(new Date().toISOString());
  } finally {
    globalThis.fetch = real;
  }
  assert.equal(seen.length, 2);
  for (const s of seen) assert.ok(s instanceof AbortSignal);
});

test("the owner's phones are sent to at once, and a failing one doesn't stop the others", async () => {
  const phones = [PHONE, { ...PHONE, endpoint: PHONE.endpoint + "b" }, { ...PHONE, endpoint: PHONE.endpoint + "c" }];
  const store = fakeStore({ counts: { under13: 1 }, phones });
  let running = 0, most = 0;
  const send = async (phone) => {
    running++;
    most = Math.max(most, running);
    await new Promise((r) => setTimeout(r, 10));
    running--;
    if (phone === phones[1]) throw new Error("push service down");
    return phone === phones[2] ? "gone" : "sent";
  };
  assert.deepEqual(await runSpikes({ store, keys: KEYS, send }), { alerts: 1 });
  assert.equal(most, 3, "all three at once");
  assert.deepEqual(store.forgotten, [phones[2].endpoint]);
});

test("housekeeping keeps to its time budget when the database or a push service hangs", async () => {
  const k = newVapidKeys();
  const env = { VAPID_PUBLIC_KEY: k.publicKey, VAPID_PRIVATE_KEY: k.privateKey };
  const hang = () => new Promise(() => {});
  const store = fakeStore({ counts: { under13: 1 }, tidy: hang });
  const t0 = Date.now();
  const got = await runHousekeeping({ store, env, send: hang, budgetMs: 80 });
  assert.ok(Date.now() - t0 < 1000, "returned within the budget");
  assert.deepEqual(got, { ran: true, tidied: false, alerts: 0 });
});

test("past the budget no new kind is claimed, so it is sent next run", async () => {
  const store = fakeStore({ counts: { under13: 1, signups: 50 } });
  const { sent, send } = sender();
  assert.deepEqual(await runSpikes({ store, keys: KEYS, send, deadline: 0, clock: () => 1 }), { alerts: 0 });
  assert.equal(store.runs.size, 0);
  assert.equal(sent.length, 0);
});

test("0043 skips check-ins a check-in is busy with, and keeps a running map-look window", () => {
  const sql = read("supabase/migrations/0043_tidy.sql");
  assert.match(sql, /select o\.ctid from public\.checkins o where o\.at < now\(\) - interval '4 hours' for update skip locked/);
  assert.match(sql, /l\.day < today and l\.window_start < now\(\) - interval '10 minutes'/);
  assert.match(read("supabase/checks/ready.sql"), /p\.prosecdef and p\.proconfig @> array\['search_path=""'\]/);
});
