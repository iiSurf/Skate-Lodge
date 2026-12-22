/* Nothing waits on the phone longer than it must (the owner, 2026-12-03). Saves and deletions that haven't reached the
   account wait on the phone, go out at every chance, and a deletion made with no signal is never undone by the next
   sync. On a shared phone, one person's deletions never reach another person's account. */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/* A pretend browser storage, for this page and this tab. */
class Store {
  constructor() {
    this.m = new Map();
  }
  getItem(k) {
    return this.m.has(k) ? this.m.get(k) : null;
  }
  setItem(k, v) {
    this.m.set(k, String(v));
  }
  removeItem(k) {
    this.m.delete(k);
  }
  key(i) {
    return [...this.m.keys()][i] ?? null;
  }
  get length() {
    return this.m.size;
  }
}
/* Object.keys(localStorage) lists stored names in a browser; the pretend one lists them the same way. */
const storage = () => new Proxy(new Store(), { ownKeys: (t) => [...t.m.keys()], getOwnPropertyDescriptor: (t, k) => (t.m.has(k) ? { enumerable: true, configurable: true, value: t.m.get(k) } : undefined) });

globalThis.localStorage = storage();
globalThis.sessionStorage = storage();
beforeEach(() => {
  globalThis.localStorage = storage();
  globalThis.sessionStorage = storage();
});

const W = await import("../public/js/account/waiting.js");
const { syncNow, sessionRow } = await import("../public/js/account/sync.js");
const auto = await import("../public/js/account/auto.js");

const read = () => W.readWaiting();

/* ---------- what waits ---------- */

test("a save marks something waiting, and nothing else", () => {
  W.noteChange({ now: "2026-12-03T10:00:00.000Z" });
  assert.deepEqual(read(), { at: "2026-12-03T10:00:00.000Z", user: null, sessions: [], jumps: [], programs: [], pages: [], plan: false, why: null });
  assert.equal(W.somethingWaiting(), true);
});

test("a deletion is noted for the account this phone last synced with; with none, nothing of it is in an account", () => {
  W.noteChange({ session: "s1", user: "u1", now: "2026-12-03T10:00:00.000Z" });
  W.noteChange({ jump: "j1", user: "u1", now: "2026-12-03T10:01:00.000Z" });
  W.noteChange({ plan: true, user: "u1", now: "2026-12-03T10:02:00.000Z" });
  assert.deepEqual(read(), { at: "2026-12-03T10:02:00.000Z", user: "u1", sessions: ["s1"], jumps: ["j1"], programs: [], pages: [], plan: true, why: null });

  globalThis.localStorage = storage();
  W.noteChange({ session: "s1", user: null });
  assert.deepEqual(read().sessions, []);
  assert.ok(read().at);
});

test("a deletion for a different account replaces the ones noted for the first", () => {
  W.noteChange({ session: "s1", user: "u1" });
  W.noteChange({ session: "s2", user: "u2" });
  assert.deepEqual([read().user, read().sessions], ["u2", ["s2"]]);
});

test("after a sync: what it sent is forgotten, and what changed while it ran keeps waiting", () => {
  W.noteChange({ session: "s1", user: "u1", now: "2026-12-03T10:00:00.000Z" });
  const sent = read();
  W.noteChange({ session: "s2", user: "u1", now: "2026-12-03T10:05:00.000Z" });
  W.settle({ sent, startedAt: "2026-12-03T10:03:00.000Z", user: "u1" });
  assert.deepEqual(read(), { at: "2026-12-03T10:05:00.000Z", user: "u1", sessions: ["s2"], jumps: [], programs: [], pages: [], plan: false, why: null });
  W.settle({ sent: read(), startedAt: "2026-12-03T10:06:00.000Z", user: "u1" });
  assert.equal(localStorage.getItem(W.WAITING_KEY), null, "nothing left, so nothing stored");
});

test("a sync for another account sends none of these deletions, and keeps them for theirs", () => {
  W.noteChange({ session: "s1", user: "u1", now: "2026-12-03T10:00:00.000Z" });
  W.settle({ sent: { sessions: [], jumps: [], plan: false }, startedAt: "2026-12-03T10:03:00.000Z", user: "u2" });
  assert.deepEqual(read(), { at: null, user: "u1", sessions: ["s1"], jumps: [], programs: [], pages: [], plan: false, why: null });
});

test("a change dated ahead of this phone's clock (moved back since) counts as sent once a sync succeeds", () => {
  const ahead = new Date(Date.now() + 3 * 86400000).toISOString();
  W.noteChange({ now: ahead });
  W.settle({ sent: { sessions: [], jumps: [], plan: false }, startedAt: new Date(Date.now() - 1000).toISOString(), user: null });
  assert.equal(W.somethingWaiting(), false, "or every page would try again until the clock caught up");
});

test("a sync the account refused part of keeps waiting, and says the account didn't take it", () => {
  W.noteChange({ session: "s1", user: "u1", now: "2026-12-03T10:00:00.000Z" });
  W.noteTry("signal");
  W.settle({ sent: { sessions: [], jumps: [], plan: false }, startedAt: "2026-12-03T10:03:00.000Z", user: "u1", refused: true });
  assert.deepEqual(read(), { at: "2026-12-03T10:00:00.000Z", user: "u1", sessions: ["s1"], jumps: [], programs: [], pages: [], plan: false, why: "account" });
  W.settle({ sent: { sessions: ["s1"], jumps: [], plan: false }, startedAt: "2026-12-03T10:04:00.000Z", user: "u1" });
  assert.equal(localStorage.getItem(W.WAITING_KEY), null, "taken the next time: nothing left");
});

test("why a try failed is noted only while something waits, and cleared when pages stop trying", () => {
  W.noteTry("account");
  assert.equal(localStorage.getItem(W.WAITING_KEY), null, "nothing waiting: nothing to note");
  W.noteChange({ session: "s1", user: "u1", now: "2026-12-03T10:00:00.000Z" });
  W.noteTry("account");
  assert.equal(read().why, "account");
  W.stopTrying();
  assert.deepEqual([read().sessions, read().why], [["s1"], null], "the deletion stays for its account; the reason doesn't");
  W.noteTry("signal");
  assert.equal(read().why, null, "not trying: nothing to note");
});

test("with no account here, pages stop trying, and deletions stay for their account", () => {
  W.noteChange({ session: "s1", user: "u1" });
  W.stopTrying();
  assert.equal(W.somethingWaiting(), false);
  assert.deepEqual(read().sessions, ["s1"]);
});

test("a damaged or edited list reads as a clean one: ids only, short, and at most 500", () => {
  localStorage.setItem(W.WAITING_KEY, JSON.stringify({ at: 5, user: {}, sessions: ["ok", 3, "x".repeat(81), "ok"], jumps: "no", plan: "yes", why: "made up", extra: "dropped" }));
  assert.deepEqual(read(), { at: null, user: null, sessions: ["ok"], jumps: [], programs: [], pages: [], plan: false, why: null });
  localStorage.setItem(W.WAITING_KEY, "{not json");
  assert.deepEqual(read(), W.clean(null));
  for (let i = 0; i < 600; i++) W.noteChange({ session: `s${i}`, user: "u1" });
  assert.equal(read().sessions.length, 500);
  assert.equal(read().sessions.at(-1), "s599", "the newest are kept");
});

/* ---------- the sync, against a pretend account ---------- */

const DAY = "2026-12-01";
const session = (id, savedAt = "2026-12-01T20:00:00.000Z") => ({ id, date: DAY, savedAt, minutes: 60, entries: [], note: "", rink: null });
const putLog = (sessions, plan = []) => localStorage.setItem("skatelodge.practice.v1", JSON.stringify({ schema: 1, plan: { bookedMin: 60, items: plan }, sessions }));
const getLog = () => JSON.parse(localStorage.getItem("skatelodge.practice.v1"));
const synced = (user = "u1") => localStorage.setItem("skatelodge.sync.v1", JSON.stringify({ user, at: "2026-12-02T00:00:00.000Z", from: "2026-12-02T00:00:00.000Z" }));

/* Enough of Supabase's client for the sync: tables of rows, filters, upserts and deletes, for one signed-in user, who
   sees only their own rows. */
function account({ user = "u1", tables = {}, onQuery = () => {}, keepDeleted = false, failDeletes = [] } = {}) {
  const deletes = [];
  const from = (t) => {
    const q = { op: "select", filters: [], range: null, one: false, payload: null, opts: null };
    const rows = () => (tables[t] ||= []);
    /* As the database's own rules do: a skater only ever reads or changes their own rows. */
    const match = (r) => (r.user_id === undefined || r.user_id === user) && q.filters.every((f) => f(r));
    const run = () => {
      onQuery(t, q.op);
      if (q.op === "delete") {
        deletes.push(t);
        if (failDeletes.includes(t)) return { data: null, error: { message: "refused" } };
        if (!keepDeleted) tables[t] = rows().filter((r) => !match(r));
        return { data: null, error: null };
      }
      if (q.op === "upsert") {
        const keys = (q.opts?.onConflict || "user_id").split(",");
        for (const row of [].concat(q.payload)) {
          const i = rows().findIndex((r) => keys.every((k) => r[k] === row[k]));
          if (i >= 0) rows()[i] = { ...rows()[i], ...row };
          else rows().push({ ...row });
        }
        return { data: null, error: null };
      }
      let out = rows().filter(match);
      if (q.range) out = out.slice(q.range[0], q.range[1] + 1);
      return { data: q.one ? out[0] ?? null : out, error: null };
    };
    const b = {
      select: () => b,
      order: () => b,
      range: (a, z) => ((q.range = [a, z]), b),
      eq: (c, v) => (q.filters.push((r) => r[c] === v), b),
      in: (c, list) => (q.filters.push((r) => list.includes(r[c])), b),
      gte: (c, v) => (q.filters.push((r) => r[c] >= v), b),
      maybeSingle: () => ((q.one = true), b),
      single: () => ((q.one = true), b),
      delete: () => ((q.op = "delete"), b),
      upsert: (p, o) => ((q.op = "upsert"), (q.payload = p), (q.opts = o), b),
      then: (res, rej) => Promise.resolve().then(run).then(res, rej),
    };
    return b;
  };
  return { from, tables, deletes, auth: { getUser: async () => ({ data: { user: { id: user, created_at: "2026-01-01T00:00:00Z" } } }) } };
}

const remoteSession = (id, user = "u1") => ({ user_id: user, ...sessionRow(session(id), "2026-01-01T00:00:00Z") });
function jumpsStore(list = []) {
  return { list, listJumps: async () => list, saveJump: async (r) => list.push(r), putJump: async () => {} };
}

test("a session deleted with no signal is deleted in the account at the next sync, and never comes back", async () => {
  synced();
  putLog([session("keep")]);
  W.noteChange({ session: "gone", user: "u1" });
  const sb = account({ tables: { profiles: [{ id: "u1", created_at: "2026-01-01T00:00:00Z" }], practice_sessions: [remoteSession("keep"), remoteSession("gone"), remoteSession("theirs", "u2")] } });
  await syncNow(sb, { jumpsStore: jumpsStore() });
  assert.deepEqual(sb.tables.practice_sessions.map((r) => r.id).sort(), ["keep", "theirs"], "only this account's row, only the deleted one");
  assert.deepEqual(getLog().sessions.map((s) => s.id), ["keep"]);
  assert.equal(localStorage.getItem(W.WAITING_KEY), null, "the account has it: nothing waits");
});

test("without that, the next sync would bring a deleted session back (why the list exists)", async () => {
  synced();
  putLog([session("keep")]);
  const sb = account({ tables: { practice_sessions: [remoteSession("keep"), remoteSession("gone")] } });
  await syncNow(sb, { jumpsStore: jumpsStore() });
  assert.deepEqual(getLog().sessions.map((s) => s.id).sort(), ["gone", "keep"]);
});

test("a deletion noted for another account is never sent to the one signed in now", async () => {
  synced("u2");
  putLog([]);
  W.noteChange({ session: "shared-id", user: "u1" });
  const sb = account({ user: "u2", tables: { practice_sessions: [remoteSession("shared-id", "u2")] } });
  await syncNow(sb, { jumpsStore: jumpsStore() });
  assert.deepEqual(sb.deletes.filter((t) => t === "practice_sessions"), [], "no delete was asked for");
  assert.deepEqual(read().sessions, ["shared-id"], "kept for its own account");
});

test("even if the account still had a deleted session or jump, the phone wouldn't bring it back", async () => {
  synced();
  putLog([]);
  W.noteChange({ session: "gone", user: "u1" });
  W.noteChange({ jump: "22222222-2222-4222-8222-222222222222", user: "u1" });
  const store = jumpsStore();
  const sb = account({
    keepDeleted: true,
    tables: { practice_sessions: [remoteSession("gone")], jump_results: [{ user_id: "u1", id: "22222222-2222-4222-8222-222222222222", jump: "Waltz", saved_at: "2026-12-01T20:00:00.000Z" }] },
  });
  await syncNow(sb, { jumpsStore: store });
  assert.deepEqual(getLog().sessions, []);
  assert.equal(store.list.length, 0);
});

test("a cleared plan is cleared in the account, and isn't brought back down", async () => {
  synced();
  putLog([]);
  W.noteChange({ plan: true, user: "u1" });
  const sb = account({ tables: { practice_plans: [{ user_id: "u1", booked_min: 60, items: [{ skillId: "waltz-jump", target: null }] }] } });
  await syncNow(sb, { jumpsStore: jumpsStore() });
  assert.deepEqual(sb.tables.practice_plans, []);
  assert.deepEqual(getLog().plan.items, []);
  assert.equal(read().plan, false);
});

test("a plan cleared and then a new one made before the sync: the new one is sent, and nothing is left waiting", async () => {
  synced();
  putLog([]);
  W.noteChange({ plan: true, user: "u1" });
  putLog([], [{ skillId: "waltz-jump", target: null }]);
  W.noteChange({});
  const sb = account({ tables: { practice_plans: [{ user_id: "u1", booked_min: 60, items: [{ skillId: "salchow", target: null }] }] } });
  await syncNow(sb, { jumpsStore: jumpsStore() });
  assert.deepEqual(sb.tables.practice_plans.map((p) => p.items.map((i) => i.skillId)), [["waltz-jump"]]);
  assert.equal(read().plan, false);
  assert.equal(read().why, null);
  assert.equal(W.somethingWaiting(), false, "a refused clearing would keep every page trying every 20 seconds");
});

test("a phone with no plan, that didn't clear one, still takes the account's (a new phone never wipes it)", async () => {
  synced();
  putLog([]);
  const sb = account({ tables: { practice_plans: [{ user_id: "u1", booked_min: 45, items: [{ skillId: "waltz-jump", target: null }] }] } });
  await syncNow(sb, { jumpsStore: jumpsStore() });
  assert.deepEqual(getLog().plan.items.map((i) => i.skillId), ["waltz-jump"]);
});

test("a jump deleted with no signal is deleted in the account, and never comes back", async () => {
  synced();
  putLog([]);
  W.noteChange({ jump: "11111111-1111-4111-8111-111111111111", user: "u1" });
  const store = jumpsStore();
  const sb = account({ tables: { jump_results: [{ user_id: "u1", id: "11111111-1111-4111-8111-111111111111", jump: "Waltz", saved_at: "2026-12-01T20:00:00.000Z" }] } });
  await syncNow(sb, { jumpsStore: store });
  assert.deepEqual(sb.tables.jump_results, []);
  assert.equal(store.list.length, 0);
});

test("a session saved while a sync is bringing others down is kept", async () => {
  synced();
  putLog([session("a")]);
  let once = true;
  const sb = account({
    tables: { practice_sessions: [remoteSession("a"), remoteSession("from-ipad")] },
    onQuery: (t, op) => {
      if (once && t === "practice_entries" && op === "select") {
        once = false;
        putLog([session("a"), session("saved-meanwhile", "2026-12-03T21:00:00.000Z")]);
      }
    },
  });
  await syncNow(sb, { jumpsStore: jumpsStore() });
  assert.deepEqual(getLog().sessions.map((s) => s.id).sort(), ["a", "from-ipad", "saved-meanwhile"]);
});

test("a session deleted while a sync is bringing it down stays deleted", async () => {
  synced();
  putLog([]);
  let once = true;
  const sb = account({
    tables: { practice_sessions: [remoteSession("x")] },
    onQuery: (t, op) => {
      if (once && t === "practice_entries" && op === "select") {
        once = false;
        W.noteChange({ session: "x", user: "u1" });
      }
    },
  });
  await syncNow(sb, { jumpsStore: jumpsStore() });
  assert.deepEqual(getLog().sessions, []);
  assert.deepEqual(read().sessions, ["x"], "and it waits to be deleted at the next sync");
});

const JUMP = "33333333-3333-4333-8333-333333333333";
const jumpRow = (id = JUMP) => ({ user_id: "u1", id, jump: "Waltz", saved_at: "2026-12-01T20:00:00.000Z" });

test("a jump deleted while a sync is on the practice log isn't brought back down", async () => {
  synced();
  putLog([]);
  let once = true;
  const store = jumpsStore();
  const sb = account({
    tables: { jump_results: [jumpRow()] },
    onQuery: (t, op) => {
      if (once && t === "practice_sessions" && op === "select") {
        once = false;
        W.noteChange({ jump: JUMP, user: "u1" });
      }
    },
  });
  await syncNow(sb, { jumpsStore: store });
  assert.equal(store.list.length, 0);
  assert.deepEqual(read().jumps, [JUMP], "and it waits to be deleted at the next sync");
});

test("a plan cleared while a sync is bringing the account's down stays cleared", async () => {
  synced();
  putLog([]);
  let once = true;
  const sb = account({
    tables: { practice_plans: [{ user_id: "u1", booked_min: 45, items: [{ skillId: "waltz-jump", target: null }] }] },
    onQuery: (t, op) => {
      if (once && t === "practice_sessions" && op === "select") {
        once = false;
        W.noteChange({ plan: true, user: "u1" });
      }
    },
  });
  await syncNow(sb, { jumpsStore: jumpsStore() });
  assert.deepEqual(getLog().plan.items, []);
  assert.equal(read().plan, true, "and it waits to be cleared at the next sync");
});

test("a deletion the account refuses waits for the next sync, and doesn't stop this one", async () => {
  synced();
  putLog([session("new", "2026-12-03T20:00:00.000Z")]);
  W.noteChange({ session: "gone", user: "u1", now: "2026-12-03T10:00:00.000Z" });
  const sb = account({ failDeletes: ["practice_sessions"], tables: { practice_sessions: [remoteSession("gone")] } });
  const r = await syncNow(sb, { jumpsStore: jumpsStore() });
  assert.equal(r.up, 1, "the new session still went up");
  assert.deepEqual(getLog().sessions.map((s) => s.id), ["new"], "and the deleted one wasn't brought back");
  assert.deepEqual(read().sessions, ["gone"]);
  assert.equal(W.somethingWaiting(), true, "every page tries the deletion again at its next chance");
  assert.equal(read().why, "account", "and the cloud says the account didn't take it, not that there's no signal");
});

test("two syncs at once bring a jump down only once", async () => {
  synced();
  putLog([]);
  const store = jumpsStore();
  const sb = account({ tables: { jump_results: [jumpRow()] } });
  await Promise.all([syncNow(sb, { jumpsStore: store }), syncNow(sb, { jumpsStore: store })]);
  assert.equal(store.list.length, 1);
});

/* ---------- sending at every chance ---------- */

function stub({ ready = true, here = true, result = { up: 1, down: 0 } } = {}) {
  const calls = { ready: 0, sync: 0 };
  auto.reach.readyClient = async () => (calls.ready++, ready ? {} : null);
  auto.reach.signedInHere = () => here;
  auto.reach.syncNow = async () => (calls.sync++, typeof result === "function" ? result() : result);
  return calls;
}

test("with nothing waiting, a page doesn't even reach for the account", async () => {
  const calls = stub();
  assert.equal(await auto.sendWaiting({ force: true }), null);
  assert.equal(calls.ready, 0);
});

test("something waiting is sent, not more than every 20 seconds, except when the signal has just come back", async () => {
  const calls = stub();
  W.noteChange();
  await auto.sendWaiting({ now: Date.now() });
  assert.equal(calls.sync, 1);
  await auto.sendWaiting({ now: Date.now() + 5000 });
  assert.equal(calls.sync, 1, "5 seconds later: not yet");
  await auto.sendWaiting({ force: true });
  assert.equal(calls.sync, 2, "the signal came back");
  await auto.sendWaiting({ now: Date.now() + 25000 });
  assert.equal(calls.sync, 3, "25 seconds later");
});

test("no account on this phone: pages stop trying, so they pay nothing more", async () => {
  stub({ ready: false, here: false });
  W.noteChange({ session: "s1", user: "u1" });
  await auto.sendWaiting({ force: true });
  assert.equal(W.somethingWaiting(), false);
  assert.deepEqual(read().sessions, ["s1"], "the deletion stays for its account");
});

test("signed in with no signal: it keeps waiting for the next chance", async () => {
  stub({ ready: false, here: true });
  W.noteChange();
  await auto.sendWaiting({ force: true });
  assert.equal(W.somethingWaiting(), true);
});

test("a failed send keeps waiting; the skater not yet asked about moving data in stops it", async () => {
  stub({ result: () => Promise.reject(new Error("offline")) });
  W.noteChange();
  await auto.sendWaiting({ force: true });
  assert.equal(W.somethingWaiting(), true);
  stub({ result: { ask: true, up: 0, down: 0 } });
  await auto.sendWaiting({ force: true });
  assert.equal(W.somethingWaiting(), false);
});

test("a sync started from another page part still updates the page when something came down", async () => {
  stub({ result: { up: 0, down: 2 } });
  let told = 0;
  await auto.autoSync({ onChanged: () => told++ });
  W.noteChange();
  await auto.sendWaiting({ force: true });
  assert.equal(told, 2);
});

/* The Supabase library keeps the session, with its user, under this name. */
const signIn = (id) => localStorage.setItem("sb-abcdefghij-auth-token", JSON.stringify({ access_token: "x", user: { id } }));

test("a deletion on the phone is noted for the account signed in when it was made, and a sync follows", () => {
  synced("u9");
  signIn("u9");
  auto.forgetSession("s1");
  auto.forgetJump("j1");
  auto.forgetPlan();
  assert.deepEqual(read(), { ...read(), user: "u9", sessions: ["s1"], jumps: ["j1"], programs: [], pages: [], plan: true, why: null });
  assert.ok(read().at);
});

test("a deletion made signed out, or by someone else signed in here, never reaches the account last synced", () => {
  synced("u9");
  auto.forgetSession("s1");
  assert.deepEqual([read().user, read().sessions], [null, []], "signed out: nothing of it is sent");
  signIn("u2");
  auto.forgetSession("s2");
  assert.deepEqual([read().user, read().sessions], ["u2", ["s2"]], "only ever for the one signed in");
});

test("\"Delete everything\" signed in with no signal deletes nothing, or the next sync would bring it all back", async () => {
  globalThis.window ??= {};
  signIn("u1");
  assert.equal(await auto.deleteRemoteAll("practice"), false);
  localStorage.removeItem("sb-abcdefghij-auth-token");
  assert.equal(await auto.deleteRemoteAll("practice"), true, "no account here: only the phone has it");
});

/* ---------- the pages ---------- */

const src = (f) => readFileSync(new URL(`../public/js/${f}`, import.meta.url), "utf8");

test("every page sends what's waiting once loaded, when the signal comes back, and when the app is back on screen", () => {
  const frame = src("frame.js");
  assert.match(frame, /import \{[^}]*\bWAITING_KEY\b[^}]*\} from "\.\/frame\/cloud\.js";/, "the same name as waiting.js, from one place");
  assert.match(frame, /if \(waiting\(\)\) import\("\.\/account\/auto\.js"\)\.then\(\(m\) => m\.sendWaiting\(\{ force \}\)\)/);
  assert.match(frame, /addEventListener\("online", \(\) => go\(true\)\)/);
  assert.match(frame, /visibilitychange[\s\S]{0,120}visibilityState === "visible"\) go\(false\)/);
  assert.match(frame, /addEventListener\("load", \(\) => go\(false\), \{ once: true \}\)/);
  assert.ok(!/^import .*account\//m.test(frame), "the sync code loads only when something is waiting");
});

test("with no signal, the client is asked for again later, so a save can still go out on that page", () => {
  assert.match(src("account/client.js"), /catch \{[\s\S]{0,160}made = null;\s*trouble = "signal";\s*return null;/);
});

test("Practice and Jump Lab delete through the waiting list, and Practice asks the browser to keep its data", () => {
  const practice = src("practice.js");
  assert.match(practice, /log\.plan\.items = \[\];\s*changed\(\);[\s\S]{0,120}forgetPlan\(\);/);
  assert.match(practice, /log\.plan\.items\.splice\(k, 1\);\s*planChanged\(\);[\s\S]{0,120}if \(!log\.plan\.items\.length\) forgetPlan\(\);/, "removing the last one clears it too");
  assert.match(practice, /function planChanged\(full = true\) \{\s*stamp\("plan"\);\s*changed\(full\);\s*syncSoon\(\{ onChanged: reloadFromStore \}\);/, "plan edits go up soon after");
  assert.ok(!/\n\s*changed\(false\);/.test(practice), "every target edit goes through planChanged");
  /* A session is deleted on the Sessions page now (the owner, 2026-12-13), through the same waiting list. */
  assert.match(src("sessions.js"), /\.forgetSession\(s\.id\);/);
  assert.ok(!/forgetSession/.test(practice), "Practice no longer lists sessions to delete");
  assert.match(practice, /syncDraft\(\);\s*changed\(\);[\s\S]{0,300}syncSoon\(\{ onChanged: reloadFromStore \}\);[\s\S]*await showKissAndCry/, "a save is marked waiting before the kiss and cry, not after");
  assert.match(practice, /await showKissAndCry[\s\S]{0,300}keepStorage\(\);/);
  assert.match(src("jumplab.js"), /forgetJump\(j\.syncId\);/);
  for (const f of ["practice.js", "jumplab.js"]) assert.ok(!/deleteRemote(Session|Jump)/.test(src(f)), f);
});

test("\"Sign out and clear this phone\" removes the waiting list too", async () => {
  const { PHONE_KEYS } = await import("../public/js/account/clear.js");
  assert.ok(PHONE_KEYS.includes(W.WAITING_KEY));
});
