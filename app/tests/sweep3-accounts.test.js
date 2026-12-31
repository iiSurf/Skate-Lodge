/* Accounts and sync, from the third sweep (SWEEP.md, 2026-12-23): A3, A4, A11 to A14, B19, C3, C6 and D4 to D9. The real
   modules, on a pretend browser and with a pretend Supabase account (as in hunt-accounts.test.js). */

import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "./ask-answer.mjs"; // the pages' questions

/* ---------- a pretend browser ---------- */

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

/* Jump Lab's store (jump/history.js), as much of IndexedDB as it uses. */
function fakeIndexedDB() {
  const stores = { jumps: new Map(), clips: new Map(), pages: new Map() };
  let next = 1;
  const req = (work) => {
    const r = {};
    queueMicrotask(() => {
      try {
        r.result = work();
        r.onsuccess?.();
      } catch (e) {
        r.error = e;
        r.onerror?.();
      }
    });
    return r;
  };
  const store = (n) => ({
    get: (k) => req(() => (stores[n].has(k) ? structuredClone(stores[n].get(k)) : undefined)),
    getAll: () => req(() => [...stores[n].values()].map((v) => structuredClone(v))),
    count: () => req(() => stores[n].size),
    add: (v) => req(() => {
      const id = next++;
      stores[n].set(id, structuredClone({ ...v, id }));
      return id;
    }),
    put: (v, k) => req(() => stores[n].set(k ?? v.id, structuredClone(v))),
    delete: (k) => req(() => stores[n].delete(k)),
    clear: () => req(() => stores[n].clear()),
  });
  const db = {
    objectStoreNames: { contains: (n) => n in stores },
    createObjectStore() {},
    close() {},
    transaction() {
      const tx = { objectStore: store };
      setTimeout(() => tx.oncomplete?.(), 5);
      return tx;
    },
  };
  return { stores, open: () => req(() => db) };
}

const net = { online: true };
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const TOKEN = "sb-abcdefghij-auth-token";
const SYNC = "skatelodge.sync.v1";
const PRACTICE = "skatelodge.practice.v1";

/* The session the Supabase library keeps on the phone; its access token's middle part says "aal2" once the code was
   given (frame/cloud.js reads it without the network). */
const jwt = (aal) => `x.${Buffer.from(JSON.stringify({ aal })).toString("base64url")}.y`;
const keepSignIn = (id, aal = "aal2") => localStorage.setItem(TOKEN, JSON.stringify({ access_token: jwt(aal), user: { id } }));

function freshPhone() {
  globalThis.localStorage = storage();
  globalThis.sessionStorage = storage();
  globalThis.indexedDB = fakeIndexedDB();
}
freshPhone();

/* The client every module gets from account/client.js: it hands each call to the pretend account of the moment. */
let current = null;
const client = {
  get auth() {
    return current.auth;
  },
  from: (t) => current.from(t),
  rpc: (name, args) => current.rpc(name, args),
};
globalThis.window = globalThis;
globalThis.supabase = { createClient: () => client };
globalThis.location = { href: "https://skate.example/account", pathname: "/account", origin: "https://skate.example", search: "", hash: "", replace() {}, reload() {} };
globalThis.history = { state: null, replaceState() {} };
Object.defineProperty(globalThis, "navigator", {
  value: {
    get onLine() {
      return net.online;
    },
    userAgent: "test",
    standalone: false,
    get locks() {
      return net.locks;
    },
  },
  configurable: true,
});
globalThis.matchMedia = () => ({ matches: false });
globalThis.addEventListener ??= () => {};
globalThis.scrollTo ??= () => {};
globalThis.scrollY ??= 0;
globalThis.dispatchEvent = () => true;
globalThis.alert = () => {};
const asked = [];
let yes = () => true;
globalThis.__answer = (words) => (asked.push(words), yes(words));
globalThis.fetch = async (url) => {
  if (!net.online) throw new TypeError("Failed to fetch");
  if (url === "/api/messages") return { ok: true, json: async () => ({ ok: true, messages: [] }) };
  if (url === "/api/config") return { ok: true, json: async () => ({ accounts: true, supabaseUrl: "https://abcdefghij.supabase.co", publishableKey: "sb_publishable_x" }) };
  return { ok: false, json: async () => ({}), text: async () => "" };
};

/* ---------- a pretend Supabase account ---------- */

/* Tables of rows for one signed-in user, who sees only their own rows. onQuery(table, op, q) runs before each query (a
   test can hold one there); refuse(table, row) says when a row breaks one of the table's rules, as Postgres would. */
function account({ user = "u1", tables = {}, onQuery = async () => {}, refuse = () => false, rpc = {}, aal = "aal2" } = {}) {
  const state = { session: { user: { id: user, email: `${user}@example.com`, created_at: "2026-01-01T00:00:00Z" }, access_token: "a.b.c" }, aal, aalError: false, sessionError: false, profileError: false, subs: [], calls: [], signedOutAt: null };
  const emit = (ev) => state.subs.forEach((f) => f(ev, state.session));
  const from = (t) => {
    const q = { op: "select", filters: [], range: null, one: false, payload: null, opts: null, order: [] };
    const rows = () => (tables[t] ||= []);
    const me = () => state.session?.user?.id ?? user;
    const match = (r) => (r.user_id === undefined || r.user_id === me()) && q.filters.every((f) => f(r));
    const run = async () => {
      await onQuery(t, q.op, q);
      if (t === "profiles" && state.profileError) return { data: null, error: { message: "TypeError: Failed to fetch", code: "" } };
      if (q.op === "delete") {
        tables[t] = rows().filter((r) => !match(r));
        return { data: null, error: null };
      }
      if (q.op === "upsert") {
        const all = [].concat(q.payload);
        const why = all.map((row) => refuse(t, row)).find(Boolean);
        if (why) return { data: null, error: { message: "refused", code: why === true ? "23514" : why } };
        const keys = (q.opts?.onConflict || "user_id").split(",");
        for (const row of all) {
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
      order: (c) => (q.order.push(c), b),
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
  return {
    tables, state, emit, from,
    rpc: async (name, args) => {
      state.calls.push([name, args]);
      if (!(name in rpc)) return { data: null, error: { message: "no" } };
      return { data: typeof rpc[name] === "function" ? rpc[name](args) : rpc[name], error: null };
    },
    auth: {
      getUser: async () => (state.away ? { data: { user: null }, error: { name: "AuthRetryableFetchError", message: "Load failed" } } : { data: { user: state.session?.user ?? null } }),
      getSession: async () => (state.sessionError ? { data: { session: null }, error: { message: "Failed to fetch" } } : { data: { session: state.session }, error: null }),
      onAuthStateChange: (f) => (state.subs.push(f), { data: { subscription: { unsubscribe() {} } } }),
      signOut: async (how) => {
        if (state.signOutError) return { error: { message: "Failed to fetch" } };
        if (how?.scope === "others") return { error: null };
        state.session = null;
        state.signedOutAt = state.calls.length;
        localStorage.removeItem(TOKEN);
        setTimeout(() => emit("SIGNED_OUT"), 0);
        return { error: null };
      },
      signInWithPassword: async () => ({ error: null }),
      resetPasswordForEmail: async () => ({ error: null }),
      mfa: {
        getAuthenticatorAssuranceLevel: async () => (state.aalError ? { data: null, error: { message: "Failed to fetch" } } : { data: { currentLevel: state.aal, nextLevel: "aal2" }, error: null }),
        listFactors: async () => ({ data: { all: [{ id: "f1", status: "verified" }], totp: [{ id: "f1" }] } }),
        challengeAndVerify: async () => ({ data: { user: state.session?.user }, error: null }),
        enroll: async () => ({ data: null, error: { message: "no" } }),
        unenroll: async () => ({}),
      },
    },
  };
}

function jumpsStore(list = []) {
  return { list, listJumps: async () => list, saveJump: async (r) => list.push(r), putJump: async () => true };
}

const session = (id, { date = "2026-12-01", savedAt = "2026-12-01T20:00:00.000Z" } = {}) => ({ id, date, savedAt, minutes: 60, entries: [{ skillId: "waltz-jump", tries: null, stars: 3, target: null, note: "a private note" }], note: "", rink: null });
const putLog = (sessions) => localStorage.setItem(PRACTICE, JSON.stringify({ schema: 1, plan: { bookedMin: 60, items: [] }, sessions }));
const logIds = () => JSON.parse(localStorage.getItem(PRACTICE) || "null")?.sessions.map((s) => s.id) ?? null;
const synced = (user = "u1", at = "2026-12-02T00:00:00.000Z") => localStorage.setItem(SYNC, JSON.stringify({ user, at, from: at }));
const profileRow = (id, extra = {}) => ({ id, username: `skater_${id.toLowerCase()}`, age_band: "18+", closed_at: null, created_at: "2026-01-01T00:00:00Z", ...extra });
const jumpRemote = (id, user = "u1") => ({ user_id: user, id, jump: "salchow", level: 1, tried: 1, outcome: "landed", note: "", saved_at: "2026-12-01T20:00:00.000Z", points: null });

/* ---------- the real modules ---------- */

const sync = await import("../public/js/account/sync.js");
const auto = await import("../public/js/account/auto.js");
const W = await import("../public/js/account/waiting.js");
const { signOutAndClear, clearWords, PHONE_KEYS } = await import("../public/js/account/clear.js");
const stamps = await import("../public/js/account/stamps.js");
const records = await import("../public/js/account/records.js");
const { sessionRow } = sync;

/* ---------- the You page (account.js) on a pretend page ---------- */

const HTML = readFileSync(new URL("../public/account.html", import.meta.url), "utf8");
const SCREENS = ["off", "out", "setup", "code", "profile", "reset", "in", "movein", "paused", "leave"];

function node(id = null, hidden = false) {
  const n = {
    id, hidden, textContent: "", value: "", checked: false, disabled: false, required: false, src: "", className: "", type: "", href: "", download: "",
    dataset: {}, style: { setProperty() {} }, children: [], kids: {}, listeners: {},
    addEventListener(t, f) {
      (n.listeners[t] ||= []).push(f);
    },
    async fire(t) {
      for (const f of n.listeners[t] || []) await f({ type: t, target: n, preventDefault() {} });
    },
    setAttribute(k, v) {
      n[k] = v;
    },
    getAttribute: (k) => n[k] ?? null,
    removeAttribute: (k) => void delete n[k],
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    scrollIntoView() {}, closest: () => null, querySelectorAll: () => [],
    focus() {}, click() {}, remove() {}, after() {},
    replaceChildren(...c) {
      n.children = c;
    },
    append(...c) {
      n.children.push(...c);
    },
    prepend(...c) {
      n.children.unshift(...c);
    },
    /* The card's own heading and first paragraph; no link to the account page on these cards. */
    querySelector(sel) {
      return sel.startsWith("a[") ? null : (n.kids[sel] ||= node());
    },
  };
  return n;
}

let pages = 0;
/* Opens the You page for the pretend account `fake`, and resolves to its elements by id once it has drawn. */
async function openYouPage(fake) {
  const els = {};
  for (const m of HTML.matchAll(/<([a-z0-9]+)\b([^>]*)\bid="([^"]+)"([^>]*)>/g)) els[m[3]] = node(m[3], /\shidden(\s|$|=)/.test(` ${m[2]}${m[4]} `));
  globalThis.document = { getElementById: (id) => els[id] || null, createElement: () => node(), createElementNS: () => node(), activeElement: null, body: { ...node(), append() {} }, querySelectorAll: () => [], querySelector: () => null };
  current = fake;
  await import(new URL(`../public/js/account.js?page=${++pages}`, import.meta.url).href);
  await tick(40);
  return els;
}
const shown = (els) => SCREENS.filter((id) => !els[id].hidden);

/* A sync a test holds on its way is always let go after the test, even one that failed, so the next test's sync isn't
   left waiting behind it. */
const holds = [];
afterEach(async () => {
  for (const release of holds.splice(0)) release();
  await sync.syncIdle();
});

/* ---------- the tests ---------- */

const KNOWN = "skatelodge.known.v1";
const OLD = "2026-12-01T20:00:00.000Z", LAST = "2026-12-02T00:00:00.000Z", LATER = "2026-12-05T20:00:00.000Z";
const noPages = { all: async () => [], remove: async () => {}, prune: async () => {}, update: async () => {} };
const go = (fake, store = jumpsStore(), more = {}) => sync.syncNow(fake, { jumpsStore: store, journalStore: noPages, ...more });
const start = (id = "u1") => (freshPhone(), keepSignIn(id), synced(id));
const remoteSession = (s) => ({ user_id: "u1", ...sessionRow(s, "2026-01-01T00:00:00Z") });
const remoteEntry = (id, skill = "waltz-jump", position = 0) => ({ user_id: "u1", session_id: id, position, skill_id: skill, tries: null, landed: null, stars: 3, note: "" });
const log = () => JSON.parse(localStorage.getItem(PRACTICE));
const open = { account_ready: true };
/* Later than any sync that has already run in the test. */
const soon = () => new Date(Date.now() + 1000).toISOString();
const plan = (skill) => ({ bookedMin: 60, items: [{ skillId: skill, target: null }] });
const putPlan = (p) => localStorage.setItem(PRACTICE, JSON.stringify({ ...(log() || { schema: 1, sessions: [] }), plan: p }));
const skills = (p) => p.items.map((i) => i.skillId);
const planRow = (skill, at) => ({ user_id: "u1", booked_min: 60, items: plan(skill).items, updated_at: at });
const stampPlan = (at) => localStorage.setItem("skatelodge.stamps.v1", JSON.stringify({ user: "u1", at: { plan: at } }));

test("A3: the later of two plans wins, whichever device syncs last", async () => {
  start();
  stampPlan(OLD);
  putPlan(plan("salchow"));
  const fake = account({ tables: { profiles: [profileRow("u1")], practice_plans: [planRow("waltz-jump", LATER)] } });
  await go(fake);
  assert.deepEqual(skills(fake.tables.practice_plans[0]), ["waltz-jump"], "the account's newer plan isn't written over");
  assert.deepEqual(skills(log().plan), ["waltz-jump"], "and comes to this device");

  start();
  stampPlan(LATER);
  putPlan(plan("salchow"));
  const other = account({ tables: { profiles: [profileRow("u1")], practice_plans: [planRow("waltz-jump", OLD)] } });
  await go(other);
  assert.deepEqual(skills(other.tables.practice_plans[0]), ["salchow"]);
  assert.equal(other.tables.practice_plans[0].updated_at, LATER, "with the time it was changed, not the time it was sent");
});

test("A3: a plan changed by a page that noted no time still goes up; one cleared elsewhere clears here, but not from a paused account", async () => {
  start();
  putPlan(plan("salchow"));
  stampPlan(LATER);
  const fake = account({ tables: { profiles: [profileRow("u1")] }, rpc: { ...open } });
  await go(fake);
  putPlan(plan("toe-loop"));
  await go(fake);
  assert.deepEqual(skills(fake.tables.practice_plans[0]), ["toe-loop"]);

  fake.tables.practice_plans = [];
  const paused = account({ tables: fake.tables, rpc: { account_ready: false } });
  await go(paused);
  assert.deepEqual(skills(log().plan), ["toe-loop"], "an account that hides its rows didn't clear anything");
  fake.tables.practice_plans = [];
  await go(fake);
  assert.deepEqual(log().plan.items, [], "cleared on another device");
  assert.equal(fake.tables.practice_plans.length, 0, "and never sent back");
});

test("A3: two plans at a first sync, neither known to be later, become one with both", async () => {
  freshPhone();
  keepSignIn("u1");
  putPlan(plan("salchow"));
  const fake = account({ tables: { profiles: [profileRow("u1")], practice_plans: [planRow("waltz-jump", LATER)] } });
  await go(fake, jumpsStore(), { firstTime: true });
  assert.deepEqual(skills(log().plan), ["salchow", "waltz-jump"]);
  assert.deepEqual(skills(fake.tables.practice_plans[0]), ["salchow", "waltz-jump"]);
});

test("A4: the time of the picks for next week is kept", () => {
  freshPhone();
  stamps.stamp("weekpicks", LATER);
  assert.equal(stamps.readStamps().weekpicks, LATER);
});

test("A11: a session changed on another device comes down; an older copy never goes over it, even when everything is sent", async () => {
  for (const moved of [false, true]) {
    start();
    if (moved) localStorage.setItem(SYNC, JSON.stringify({ user: "u1", at: "2099-01-01T00:00:00.000Z", from: "2099-01-01T00:00:00.000Z" }));
    putLog([session("s1", { savedAt: OLD })]);
    const fake = account({ tables: { profiles: [profileRow("u1")], practice_sessions: [{ ...remoteSession(session("s1", { savedAt: LATER })), note: "changed on the iPad" }], practice_entries: [remoteEntry("s1", "salchow")] } });
    await go(fake);
    assert.equal(log().sessions[0].note, "changed on the iPad", `clock moved: ${moved}`);
    assert.equal(log().sessions[0].entries[0].skillId, "salchow");
    assert.equal(fake.tables.practice_sessions[0].note, "changed on the iPad");
  }
});

test("A11: a session deleted on another device goes from this one, but never one changed here, never seen in the account, or hidden by a pause", async () => {
  start();
  putLog([session("gone"), session("edited"), session("kept")]);
  const tables = { profiles: [profileRow("u1")], practice_sessions: ["gone", "edited", "kept"].map((id) => remoteSession(session(id))), practice_entries: ["gone", "edited", "kept"].map((id) => remoteEntry(id)) };
  const fake = account({ tables, rpc: { ...open } });
  await go(fake);
  const all = fake.tables.practice_sessions;
  fake.tables.practice_sessions = [];
  await go(account({ tables: fake.tables, rpc: { account_ready: false } }));
  assert.deepEqual(logIds(), ["gone", "edited", "kept"], "a paused account's empty answer removes nothing");
  fake.tables.practice_sessions = all.filter((r) => r.id === "kept");
  localStorage.setItem(PRACTICE, JSON.stringify({ ...log(), sessions: log().sessions.map((s) => (s.id === "edited" ? { ...s, note: "new words", savedAt: soon() } : s)) }));
  const r = await go(fake);
  assert.deepEqual(logIds().sort(), ["edited", "kept"]);
  assert.equal(r.down, 1, "the open page is told");
  assert.deepEqual(fake.tables.practice_sessions.map((x) => x.id).sort(), ["edited", "kept"], "changed here since: it goes back");
});

test("A11: on the first sync after this change, a session missing from the account stays, isn't sent, and is counted as only here", async () => {
  start();
  putLog([session("mystery")]);
  const fake = account({ tables: { profiles: [profileRow("u1")] }, rpc: { ...open } });
  for (let i = 0; i < 2; i++) {
    await go(fake);
    assert.deepEqual(logIds(), ["mystery"]);
    assert.equal((fake.tables.practice_sessions || []).length, 0);
    assert.equal(sync.lastSync().only, 1);
  }
});

test("A12: a session that came down without its skills gets them, and keeps a change made here meanwhile", async () => {
  start();
  const bare = { ...session("s1"), entries: [] };
  putLog([bare]);
  const fake = account({ tables: { profiles: [profileRow("u1")], practice_sessions: [remoteSession(bare)], practice_entries: [remoteEntry("s1")] } });
  await go(fake);
  assert.equal(log().sessions[0].entries.length, 1);

  start();
  localStorage.removeItem(PRACTICE);
  const late = account({ tables: { profiles: [profileRow("u1")], practice_sessions: [remoteSession(bare)] } });
  await go(late);
  assert.equal(log().sessions[0].entries.length, 0, "the other device lost its signal halfway");
  putLog([{ ...log().sessions[0], note: "added here", savedAt: soon() }]);
  late.tables.practice_entries = [remoteEntry("s1")];
  await go(late);
  assert.equal(late.tables.practice_entries.length, 1, "the skills are never deleted from the account");
  assert.deepEqual([log().sessions[0].note, log().sessions[0].entries.length], ["added here", 1]);
});

test("A12: a session whose skills were refused is sent again at the next sync", async () => {
  start();
  putLog([session("s1", { savedAt: LATER })]);
  let refusing = true;
  const fake = account({ tables: { profiles: [profileRow("u1")] }, refuse: (t) => refusing && t === "practice_entries" });
  assert.equal((await go(fake)).skipped, 1);
  refusing = false;
  assert.equal((await go(fake)).skipped, undefined);
  assert.equal(fake.tables.practice_entries.length, 1);
});

test("A13: an account that holds as many sessions as it can doesn't stop the rest of the sync", async () => {
  start();
  putLog(["a", "b", "c"].map((id) => session(id, { savedAt: LATER })));
  stampPlan(LATER);
  let tries = 0;
  const jumps = [{ id: 1, syncId: "j1", savedAt: LATER, jump: "salchow", level: 1 }];
  const fake = account({ tables: { profiles: [profileRow("u1")], practice_sessions: [remoteSession(session("other"))] }, refuse: (t) => t === "practice_sessions" && (tries++, "54000") });
  const r = await go(fake, jumpsStore(jumps));
  assert.equal(r.skipped, 3);
  assert.equal(tries, 1, "no more are tried once it's full");
  assert.equal(fake.tables.jump_results.length, 1, "the jump still goes");
  assert.ok(logIds().includes("other"), "and what's in the account still comes");
});

test("A14: Sign out and clear says when records are only on this device, and keeps everything if the skater says no", async () => {
  start();
  putLog([session("s1"), session("s2", { savedAt: LATER })]);
  const fake = account({ tables: { profiles: [profileRow("u1")], practice_sessions: [remoteSession(session("s1"))], practice_entries: [remoteEntry("s1")] }, refuse: (t, r) => t === "practice_sessions" && r.id === "s2" });
  const els = await openYouPage(fake);
  await sync.syncIdle();
  await tick(20);
  asked.length = 0;
  yes = () => false;
  await els["signout-clear"].fire("click");
  assert.match(asked[0], /1 record isn't in your account, only on this device/);
  assert.ok(fake.state.session && logIds().length === 2);
  yes = () => true;
});

test("A14: when the sync before clearing is what finds them, it asks again, and no removes nothing", async () => {
  for (const stillClear of [() => false, async () => false]) { // the app's own sheet answers with a promise
    let removed = 0;
    const r = await signOutAndClear({ sendFirst: async () => true, stillClear, signOut: async () => removed++, signedIn: async () => false, storage: { removeItem: () => removed++, getItem: () => null }, deleteJumps: async () => removed++ });
    assert.equal(removed, 0);
    assert.equal(clearWords(r), "You're still signed in, and nothing was removed from this device.");
  }
});

test("C3: what a sync reads is asked for together, at most six at once, and a first move-in goes in batches", async () => {
  freshPhone();
  keepSignIn("u1");
  const many = Array.from({ length: 30 }, (_, i) => session(`s${i}`, { date: "2025-06-01", savedAt: `2025-06-01T20:00:${String(i).padStart(2, "0")}.000Z` }));
  putLog(many);
  let now = 0, most = 0, count = 0;
  const fake = account({
    tables: { profiles: [profileRow("u1")] },
    onQuery: async () => {
      count++;
      most = Math.max(most, ++now);
      await tick(3);
      now--;
    },
  });
  const r = await go(fake, jumpsStore(), { firstTime: true });
  assert.equal(r.up, 30);
  assert.equal(fake.tables.practice_entries.length, 30);
  assert.ok(most > 1 && most <= 6, `${most} at once`);
  assert.ok(count < 30, `${count} requests for 30 sessions; it was over 100`);
});

test("C3: one session the account won't take in a batch doesn't hold back the rest of it", async () => {
  freshPhone();
  keepSignIn("u1");
  putLog(["a", "bad", "c"].map((id) => session(id, { date: "2025-06-01", savedAt: "2025-06-01T20:00:00.000Z" })));
  const fake = account({ tables: { profiles: [profileRow("u1")] }, refuse: (t, r) => t === "practice_sessions" && r.id === "bad" });
  const r = await go(fake, jumpsStore(), { firstTime: true });
  assert.deepEqual([r.up, r.skipped], [2, 1]);
  assert.deepEqual(fake.tables.practice_sessions.map((x) => x.id), ["a", "c"]);
  assert.deepEqual(logIds(), ["a", "bad", "c"], "and it stays on this device");
});

test("C3: together() lets what's on its way finish before it throws, and starts nothing more", async () => {
  const done = [];
  await assert.rejects(records.together([async () => { throw new Error("first"); }, async () => { await tick(5); done.push(1); }, async () => done.push(2)], 2), /first/);
  assert.deepEqual(done, [1]);
});

test("D4: a jump another tab brought down meanwhile isn't kept twice", async () => {
  start();
  const list = [];
  const fake = account({
    tables: { profiles: [profileRow("u1")], jump_results: [jumpRemote("j1"), jumpRemote("j2")] },
    onQuery: async (t, op, q) => {
      if (t === "jump_results" && !q.range && op === "select") list.push({ id: 9, syncId: "j1", savedAt: OLD, sentTo: "u1" });
    },
  });
  await go(fake, jumpsStore(list));
  assert.deepEqual(list.map((j) => j.syncId), ["j1", "j2"]);
});

test("D4: a sync waits for the other tabs' turn when the browser can tell", async () => {
  start();
  const names = [];
  net.locks = { request: async (name, opts, work) => (names.push(name), work()) };
  try {
    await go(account({ tables: { profiles: [profileRow("u1")] } }));
  } finally {
    delete net.locks;
  }
  assert.equal(names.length, 1);
});

test("D5: Sign out on every device says so when it didn't go through", async () => {
  start();
  const fake = account({ tables: { profiles: [profileRow("u1")] } });
  const els = await openYouPage(fake);
  fake.state.signOutError = true;
  await els["signout-all"].fire("click");
  assert.match(els["leave-msg"].textContent, /didn't go through, so you're still signed in/);
});

test("D6: blocked names that arrive after signing out aren't shown", async () => {
  start();
  let release;
  const held = new Promise((r) => holds.push((release = r)));
  const fake = account({ tables: { profiles: [profileRow("u1")] }, rpc: { my_blocks: () => held.then(() => [{ username: "made_up_name" }]) } });
  const base = fake.rpc;
  fake.rpc = async (n, a) => {
    const r = await base(n, a);
    return { ...r, data: await r.data };
  };
  const els = await openYouPage(fake);
  await sync.syncIdle();
  const card = "blocked";
  await fake.auth.signOut();
  await tick(20);
  release();
  await tick(30);
  assert.equal(els[card].hidden, true, card);
  assert.ok(!JSON.stringify(Object.values(els).map((e) => (e.children || []).map((c) => c.textContent))).includes("made_up_name"));
});

test("D7: every table read in pages for the download is read in an order", async () => {
  start();
  const orders = {};
  const fake = account({ tables: { profiles: [profileRow("u1")] }, onQuery: async (t, op, q) => { if (op === "select" && q.range) orders[t] = q.order; } });
  const els = await openYouPage(fake);
  await sync.syncIdle();
  for (const t of Object.keys(orders)) delete orders[t];
  const url = globalThis.URL.createObjectURL;
  globalThis.URL.createObjectURL = () => "blob:x";
  await els.download.fire("click");
  await tick(20);
  globalThis.URL.createObjectURL = url;
  const single = ["profiles", "practice_plans", "ice_picks", "my_ice_choices", "phone_settings", "skates", "aches", "punch_cards", "warmups", "first_day", "fresh_starts", "week_picks", "shop_stars"];
  assert.ok(Object.keys(orders).length > 10);
  assert.deepEqual(Object.keys(orders).filter((t) => !orders[t].length && !single.includes(t)), []);
  assert.deepEqual(orders.practice_entries, ["session_id", "position"]);
});

test("D8: two quick saves on the profile go one at a time, in the order tapped; one that failed goes back", async () => {
  const src = readFileSync(new URL("../public/js/profile.js", import.meta.url), "utf8");
  const from = src.indexOf("const ringNow"), code = src.slice(from, src.indexOf("if (friendName)", from)).replace(/function mark\(\) \{[\s\S]*?\n\}\n/, "");
  const sent = [], msg = {};
  let refuse = false;
  const gameCall = async (name, args) => {
    if (name === "my_look") return { picture: "second", ring: "#1", colour: "#1", title: "Kept" };
    await tick(args.p_picture === "first" ? 20 : 1);
    sent.push([name, args]);
    return refuse ? { ok: false } : { ok: true };
  };
  const look = { picture: null, ring: null, colour: null, title: null, charm: null };
  const { choose, now } = new Function("$", "gameCall", "mark", `let look = ${JSON.stringify(look)}, kept = { ...look }; ${code}; return { choose, now: () => look };`)(() => msg, gameCall, () => {});
  choose("picture", "first");
  assert.equal(now().picture, "first", "a tap shows at once");
  await choose("picture", "second");
  assert.deepEqual(sent.map(([, a]) => a.p_picture), ["second", "second"], "each sends what's chosen by its turn, so the older one can't win");
  assert.equal(msg.textContent, "Saved.");
  /* One color is the ring and the color behind the letter, and never takes the title off. */
  sent.length = 0;
  choose("title", "Kept");
  await choose("ring", "#1");
  assert.deepEqual(sent, [["set_look", { p_colour: "#1", p_title: "Kept" }], ["set_look", { p_colour: "#1", p_title: "Kept" }], ["set_profile", { p_ring: "#1" }]]);
  refuse = true;
  await choose("title", "");
  assert.equal(now().title, "Kept");
  assert.match(msg.textContent, /didn't save/);
});

test("D9: signal lost while syncing is put down to the signal, not the account", async () => {
  start();
  putLog([session("s1", { savedAt: LATER })]);
  W.noteChange({});
  const fake = account({ tables: { profiles: [profileRow("u1")] } });
  current = fake;
  fake.state.away = true;
  await auto.autoSync();
  assert.equal(W.readWaiting().why, "signal");
  await assert.rejects(go(fake), (e) => sync.noSignal(e) && !/Not signed in/.test(e.message));
});

test("B19: rinks that fail to load after the step was skipped leave the next step alone", async () => {
  const src = readFileSync(new URL("../public/js/firstday.js", import.meta.url), "utf8");
  const code = src.slice(src.indexOf("async function drawRinks"), src.indexOf('  if (step !== "rinks") return;\n  const rinks')) + "}";
  let drop;
  const said = [], body = { kids: [], replaceChildren: (...c) => (body.kids = c) };
  const run = new Function("loadWeek", "el", "say", `let step = "rinks"; ${code}; return { drawRinks, skip: () => (step = "skates") };`)(() => new Promise((_, no) => (drop = no)), () => "looking", (b, words) => said.push(words));
  const drawing = run.drawRinks(body);
  run.skip();
  body.replaceChildren("skates");
  drop(new Error("no signal"));
  await drawing;
  assert.deepEqual([body.kids, said], [["skates"], []]);
});

test("C6: a sync compares jumps without their points, and reads the points only of one it sends", async () => {
  start();
  const whole = new Map([[1, { id: 1, syncId: "j1", savedAt: OLD, sentTo: "u1" }], [2, { id: 2, syncId: "j2", savedAt: LATER, jump: "salchow", level: 1, points: { v: 1, frames: [[1, 2]] } }]]);
  const read = [], put = [];
  const store = {
    listJumps: async () => assert.fail("every jump's points were read"),
    listJumpHeads: async () => [...whole.values()].map(({ points, ...h }) => ({ ...h, bodyFrames: points ? 1 : 0 })),
    getJump: async (id) => (read.push(id), whole.get(id)),
    putJump: async (j) => (put.push(j), true),
    saveJump: async () => {},
  };
  const fake = account({ tables: { profiles: [profileRow("u1")], jump_results: [jumpRemote("j1")] } });
  await go(fake, store);
  assert.deepEqual(read, [2]);
  assert.deepEqual(fake.tables.jump_results.map((j) => j.id), ["j1", "j2"]);
  assert.ok(put[0].points, "the jump is put back whole");
});

test("what the account had is removed with the rest when the device is cleared", () => {
  assert.ok(PHONE_KEYS.includes(KNOWN));
});

/* ---------- the separate review of the sync, 2026-12-23 ---------- */

const { cleanLog, keepFilled, totalTries, MAX_SESSIONS } = await import("../public/js/practice/log.js");
const HOUR = 3600e3, from = (ms) => new Date(Date.now() + ms).toISOString();
const code = (file, a, b) => {
  const src = readFileSync(new URL(`../public/js/${file}`, import.meta.url), "utf8"), i = src.indexOf(a);
  assert.ok(i >= 0 && src.indexOf(b, i) > i, `${file} still has this part`);
  return src.slice(i, src.indexOf(b, i));
};
/* Practice's own way of keeping its log, with the store of the moment. */
const practicePage = (drawn = () => {}) => new Function("cleanLog", "KEY", "DRAFT", "wideWeek", "keepFocus", `${code("practice.js", "let known = null;", "let log = load(), skills")}
  let log = load(), draft = { id: "d" };
  return { save, log: () => log, set: (f) => (f(log), save()) };`)(cleanLog, PRACTICE, `${PRACTICE}.draft`, () => {}, drawn);
/* Runs work() once, as the account is asked for a table: in the middle of a sync. */
const during = (fake, table, work) => {
  const base = fake.from;
  let once = true;
  fake.from = (t) => {
    if (once && t === table) (once = false), work();
    return base(t);
  };
};
/* No signal from the first request for a table on, until the answer is called. */
const cutAt = (fake, table) => {
  const base = fake.from;
  let off = false, on = true;
  fake.from = (t) => {
    if (on && (off ||= t === table)) throw new TypeError("Failed to fetch");
    return base(t);
  };
  return () => (on = false);
};

test("review 1: Saved means this record: refused at a limit isn't, a later good one is, and the cloud goes on saying why", async () => {
  start();
  let refusing = "54000";
  const fake = account({ tables: { profiles: [profileRow("u1")] }, refuse: (t, r) => t === "practice_sessions" && r.id === "s1" && refusing });
  current = fake;
  for (refusing of ["54000", "22003", "23514"]) {
    putLog([session("s1", { savedAt: soon() })]);
    assert.equal(await auto.syncSoon(), false, refusing);
    assert.deepEqual([W.readWaiting().why, W.readWaiting().kept, W.somethingWaiting()], ["account", true, false], "the cloud says so, and no page keeps trying");
  }
  /* The kiss and cry syncs too, before the save's own sync: still not saved. */
  putLog([session("s1", { savedAt: from(5000) })]);
  const told = auto.syncSoon();
  await auto.autoSync();
  assert.equal(await told, false);
  localStorage.setItem(PRACTICE, JSON.stringify({ ...log(), sessions: [...log().sessions, session("s2", { savedAt: soon() })] }));
  assert.equal(await auto.syncSoon(), true, "another save, taken, says so");
  assert.equal(W.readWaiting().why, "account");
  refusing = false;
  await auto.sendWaiting({ force: true });
  assert.equal(W.readWaiting().at, null, "Try now sends it once the account takes it");
  assert.equal(fake.tables.practice_sessions.length, 2);
});

test("review 2: an edit is always later than the copy it changes, whatever this device's clock says", async () => {
  const ahead = from(3 * HOUR);
  assert.ok(stamps.later(ahead) > ahead);
  assert.ok(Date.parse(stamps.later(OLD)) >= Date.now() - 1000);
  start();
  putPlan(plan("salchow"));
  stampPlan(ahead);
  const fake = account({ tables: { profiles: [profileRow("u1")], practice_plans: [planRow("salchow", ahead)] }, rpc: { ...open } });
  await go(fake);
  putPlan(plan("axel"));
  stamps.stamp("plan");
  await go(fake);
  assert.deepEqual([skills(log().plan), skills(fake.tables.practice_plans[0])], [["axel"], ["axel"]]);
  assert.match(readFileSync(new URL("../public/js/sessions.js", import.meta.url), "utf8"), /savedAt: later\(was\.savedAt\)/);
  assert.doesNotMatch(code("practice.js", "const touched =", "let saving = false"), /new Date\(\)\.toISOString\(\)/);
  assert.match(code("practice.js", '$("log-save").addEventListener', "saving = true"), /const savedAt = later\(/);
});

test("review 3: Practice saving while a sync runs keeps the plan and sessions it brought down, and its own changes", async () => {
  start();
  putLog([session("kept"), session("gone")]);
  putPlan(plan("salchow"));
  stampPlan(OLD);
  const rows = ["kept", "gone"].map((id) => remoteSession(session(id)));
  const fake = account({ tables: { profiles: [profileRow("u1")], practice_plans: [planRow("salchow", OLD)], practice_sessions: rows, practice_entries: ["kept", "gone"].map((id) => remoteEntry(id)) }, rpc: { ...open } });
  await go(fake);
  const page = practicePage();
  fake.tables.practice_plans = [planRow("waltz-jump", LATER)];
  fake.tables.practice_sessions = [{ ...rows[0], note: "from the iPad", saved_at: LATER }];
  during(fake, "programs", () => page.save());
  await go(fake);
  await go(fake);
  assert.deepEqual([skills(log().plan), skills(fake.tables.practice_plans[0])], [["waltz-jump"], ["waltz-jump"]]);
  assert.deepEqual(log().sessions.map((s) => [s.id, s.note]), [["kept", "from the iPad"]]);
  /* A change the page did make stays, beside one made elsewhere. */
  const other = log();
  localStorage.setItem(PRACTICE, JSON.stringify({ ...other, sessions: [...other.sessions, session("new")] }));
  page.set((l) => (l.plan = plan("axel")));
  assert.deepEqual([skills(log().plan), logIds().sort()], [["axel"], ["kept", "new"]]);
});

test("review 3: a plan brought down before the signal dropped is never sent over a newer one", async () => {
  start();
  putPlan(plan("salchow"));
  stampPlan(OLD);
  const fake = account({ tables: { profiles: [profileRow("u1")], practice_plans: [planRow("salchow", OLD)] }, rpc: { ...open } });
  await go(fake);
  fake.tables.practice_plans = [planRow("waltz-jump", LATER)];
  const back = cutAt(fake, "programs");
  await assert.rejects(go(fake), /Failed to fetch/);
  back();
  assert.deepEqual(skills(log().plan), ["waltz-jump"]);
  assert.equal(stamps.readStamps(localStorage, "u1").plan, LATER, "its time is kept in the same step");
  fake.tables.practice_plans = [planRow("axel", from(-1000))];
  await go(fake);
  assert.deepEqual([skills(log().plan), skills(fake.tables.practice_plans[0])], [["axel"], ["axel"]]);
});

test("review 4: skills that never got to the account stay when another device changed the session without them", async () => {
  start();
  putLog([session("s1", { savedAt: LATER })]);
  let cut = true;
  const fake = account({ tables: { profiles: [profileRow("u1")] }, rpc: { ...open }, onQuery: async (t, op) => {
    if (cut && t === "practice_entries" && op === "upsert") throw new TypeError("Failed to fetch");
  } });
  await assert.rejects(go(fake), /Failed to fetch/);
  cut = false;
  Object.assign(fake.tables.practice_sessions[0], { note: "changed on the iPad", saved_at: from(-1000) });
  await go(fake);
  assert.deepEqual([log().sessions[0].note, log().sessions[0].entries.length], ["changed on the iPad", 1]);
  assert.equal(fake.tables.practice_entries.length, 1, "and they go to the account");
  assert.equal(fake.tables.practice_sessions[0].note, "changed on the iPad");
});

test("review 5: Practice's Clear for tonight's plan notes when, and one made during a sync still goes", async () => {
  assert.match(code("practice.js", '$("plan-clear").addEventListener', "forgetPlan();"), /stamp\("plan"\)/);
  start();
  putPlan(plan("salchow"));
  stampPlan(OLD);
  const fake = account({ tables: { profiles: [profileRow("u1")], practice_plans: [planRow("salchow", OLD)] }, rpc: { ...open } });
  await go(fake);
  const clear = () => {
    putPlan({ bookedMin: 60, items: [] });
    stamps.stamp("plan");
    W.noteChange({ plan: true, user: "u1" });
  };
  clear();
  putPlan(plan("axel"));
  stamps.stamp("plan");
  during(fake, "programs", clear);
  await go(fake);
  await go(fake);
  assert.deepEqual([fake.tables.practice_plans.length, log().plan.items.length], [0, 0]);
});

test("review 6: a session deleted elsewhere stays deleted after a refused deletion and no signal, and one dated ahead too", async () => {
  start();
  const ahead = from(3 * HOUR);
  putLog([session("a"), session("b"), session("c", { savedAt: ahead })]);
  const fake = account({ tables: { profiles: [profileRow("u1")], practice_sessions: [session("a"), session("b"), session("c", { savedAt: ahead })].map(remoteSession), practice_entries: ["a", "b", "c"].map((id) => remoteEntry(id)) }, rpc: { ...open } });
  await go(fake);
  fake.tables.practice_sessions = fake.tables.practice_sessions.filter((r) => r.id === "b");
  W.noteChange({ session: "x", user: "u1", now: from(-60000) });
  W.noteTry("account");
  current = fake;
  const back = cutAt(fake, "practice_plans");
  await auto.autoSync();
  assert.equal(W.readWaiting().why, "signal");
  back();
  await go(fake);
  assert.deepEqual([fake.tables.practice_sessions.map((r) => r.id), logIds()], [["b"], ["b"]]);
});

test("review 7: only sessions from before the account's first Pacific day go in batches; the rest one by one, in the order skated", async () => {
  freshPhone();
  keepSignIn("u1");
  /* The account was made on 31 December, Pacific time. */
  const sent = [], timed = { startedAt: "2025-12-31T19:00:00.000Z", endedAt: "2025-12-31T20:00:00.000Z" };
  putLog([
    { ...session("z", { date: "2025-12-31", savedAt: "2025-12-31T20:00:00.000Z" }), ...timed }, session("y", { date: "2026-01-01", savedAt: "2025-12-31T23:00:00.000Z" }),
    session("old1", { date: "2025-12-30", savedAt: "2025-12-30T20:00:00.000Z" }), session("old2", { date: "2025-12-30", savedAt: "2025-12-31T20:00:00.000Z" }),
  ]);
  const fake = account({ tables: { profiles: [profileRow("u1")] }, onQuery: async (t, op, q) => {
    if (t === "practice_sessions" && op === "upsert") sent.push([].concat(q.payload).map((r) => r.id));
  } });
  await go(fake, jumpsStore(), { firstTime: true });
  assert.deepEqual(sent, [["old1", "old2"], ["z"], ["y"]]);
});

test("review 8: a copy that came down without its skills before the signal dropped, then changed, never removes them", async () => {
  start();
  const bare = { ...session("s1"), entries: [] };
  const fake = account({ tables: { profiles: [profileRow("u1")] }, rpc: { ...open } });
  await go(fake);
  fake.tables.practice_sessions = [remoteSession(bare)];
  const back = cutAt(fake, "programs");
  await assert.rejects(go(fake), /Failed to fetch/);
  back();
  putLog([{ ...log().sessions[0], note: "mine", savedAt: soon() }]);
  fake.tables.practice_entries = [remoteEntry("s1")];
  await go(fake);
  assert.deepEqual([fake.tables.practice_entries.length, log().sessions[0].note, log().sessions[0].entries.length], [1, "mine", 1]);
  /* Skills the skater took off here stay off. */
  putLog([{ ...log().sessions[0], entries: [], savedAt: from(2000) }]);
  await go(fake);
  assert.deepEqual([fake.tables.practice_entries.length, log().sessions[0].entries.length], [0, 0]);
});

test("review 8: a request that never answers is called off, and reads as no signal", async () => {
  let stopped = false;
  const stuck = { select: () => stuck, abortSignal: (s) => (s.addEventListener("abort", () => (stopped = true)), stuck), then: () => {} };
  const sb = sync.limited({ from: () => stuck, rpc: () => stuck, auth: { getUser: () => new Promise(() => {}) } }, 10);
  const r = await sb.from("skates").select("*");
  assert.ok(stopped && r.data === null && sync.noSignal(r.error));
  assert.equal((await sb.auth.getUser()).data.user, null);
  const good = sync.limited(account({ tables: { t: [{ id: 1 }] } }));
  assert.deepEqual((await good.from("t").select("*").eq("id", 1)).data, [{ id: 1 }]);
});

test("review: on Back, the new day looks at the store again before it saves anything", () => {
  const part = code("practice.js", "function newDay() {", "drawOfDays();");
  assert.ok(part.indexOf("if (staleStore()) reloadFromStore();") > 0 && part.indexOf("staleStore()") < part.indexOf("save();"));
});

/* ---------- the re-check of the sync ---------- */

test("re-check 1: jumps come down three at a time, each part kept, and one that times out doesn't stop the rest", async () => {
  start();
  localStorage.setItem("skatelodge.skates.v1", JSON.stringify({ schema: 1, pairs: [{ id: "p1", name: "Edea", hours: 0 }] }));
  const ids = Array.from({ length: 7 }, (_, i) => `j${i + 1}`), sizes = [];
  const slow = new Error("The network request took too long.");
  let good = 1;
  const reached = new Set();
  const fake = account({
    tables: { profiles: [profileRow("u1")], jump_results: ids.map((id) => jumpRemote(id)) },
    onQuery: async (t, op, q) => {
      reached.add(t);
      if (t !== "jump_results" || q.range || op !== "select") return;
      sizes.push(ids.map((id) => ({ id })).filter((r) => q.filters.every((f) => f(r))).length);
      if (good-- <= 0) throw slow;
    },
  });
  const list = [], store = jumpsStore(list);
  await assert.rejects(go(fake, store), (e) => sync.noSignal(e), "not finished, and put down to the signal");
  assert.deepEqual([sizes, list.map((j) => j.syncId)], [[3, 3], ["j1", "j2", "j3"]]);
  assert.ok(reached.has("programs"), "what comes after the jumps was synced too");
  assert.deepEqual([Boolean(W.readWaiting().at), W.readWaiting().why], [true, "signal"], "and it's tried again");
  good = 9;
  await go(fake, store);
  assert.deepEqual([list.map((j) => j.syncId), W.readWaiting().at], [ids, null]);
});

test("re-check 1: a jump that can't go up doesn't stop the rest, and has longer to get there", async () => {
  start();
  const reached = new Set();
  const fake = account({
    tables: { profiles: [profileRow("u1")], jump_results: [jumpRemote("theirs")] },
    onQuery: async (t, op) => {
      reached.add(t);
      if (t === "jump_results" && op === "upsert") throw new Error("The network request took too long.");
    },
  });
  const list = [{ id: 1, syncId: "mine", jump: "salchow", level: 1, tried: 1, outcome: "landed", note: "", savedAt: LATER }];
  await assert.rejects(go(fake, jumpsStore(list)), (e) => sync.noSignal(e));
  assert.deepEqual([list.map((j) => j.syncId), list[0].sentTo, reached.has("programs")], [["mine", "theirs"], undefined, true]);
  /* 100 ms to answer: too long for most requests at a limit of 20 ms, and inside a jump's nine times that. */
  const late = account({ tables: {}, onQuery: () => tick(100) }), sb = sync.limited(late, 20);
  assert.equal((await sb.from("jump_results").upsert({ id: "a" })).error, null);
  assert.ok(sync.noSignal((await sb.from("programs").upsert({ id: "a" })).error));
});

/* Practice's plan and its rows' buttons, by their spoken names. */
function planPage() {
  const taps = new Map(), drawn = [];
  const el = (tag, cls, text) => ({ tag, text, append() {}, setAttribute() {}, addEventListener() {} });
  const list = { replaceChildren: (...rows) => drawn.push(rows.length) }, booked = { setAttribute() {} };
  const page = new Function("env", `const { cleanLog, KEY, DRAFT, wideWeek, keepFocus, $, el, tag, button, cardButton, starRow, say, stamp, forgetPlan, renderAdder } = env;
    let focusNext = null;
    const coachShows = [];
    ${code("practice.js", "let known = null;", "let log = load(), skills")}
    let log = load(), draft = { id: "d" };
    const skill = (id) => ({ name: id, level: "", federation: "" }), isJump = () => false;
    /* Editing: the rows with their buttons. */
    let editing = true;
    const showView = () => {}, renderLast = () => {}, pickBeside = () => {}, pictures = () => {}, noPlan = () => ({ box: {} });
    ${code("practice.js", "function renderPlan() {", '$("plan-edit").addEventListener')}
    ${code("practice.js", "function targetEditor(it) {", '$("booked").addEventListener')}
    const changed = (full = true) => { save(); if (full) renderPlan(); };
    const planChanged = (full = true) => { stamp("plan"); changed(full); };
    renderPlan();
    return { save, log: () => log, set: (f) => (f(log), save()) };`)({
    cleanLog, KEY: PRACTICE, DRAFT: `${PRACTICE}.draft`, wideWeek() {}, keepFocus: (draw) => draw(), $: (id) => (id === "plan-list" ? list : booked), el, tag: (b) => b,
    button: (text, cls, fn, label) => (taps.set(label, fn), el("button")), cardButton: () => el("a"), starRow: (n, set) => (taps.set("stars", set), el("div")), say() {}, stamp() {}, forgetPlan() {},
    renderAdder: () => drawn.push("adder"),
  });
  return { ...page, taps, drawn };
}
const planOfThese = (...ids) => ({ bookedMin: 60, items: ids.map((skillId) => ({ skillId, target: null })) });

test("re-check 2: a plan swapped in meanwhile shows at once, and an old row's buttons act on its own skill or on none", () => {
  start();
  putPlan(planOfThese("mazurka", "toe-loop"));
  const page = planPage(), old = new Map(page.taps);
  putPlan(planOfThese("toe-loop", "mazurka", "salchow"));
  page.drawn.length = 0;
  page.save();
  assert.deepEqual(page.drawn, [3, "adder"], "the plan and its Add list are drawn again");
  old.get("Remove mazurka")();
  assert.deepEqual(skills(log().plan), ["toe-loop", "salchow"]);
  /* Tapped before anything was saved here since the swap: the tap is on the plan as it is now. */
  putPlan(planOfThese("axel", "salchow", "toe-loop"));
  old.get("Move toe-loop up")();
  assert.deepEqual(skills(log().plan), ["axel", "toe-loop", "salchow"]);
  putPlan(planOfThese("axel", "salchow"));
  old.get("Remove toe-loop")();
  old.get("stars")(3);
  assert.deepEqual(log().plan.items, planOfThese("axel", "salchow").items, "its skill is gone: no other row is touched");
});

test("re-check 3: another tab's draft never takes the place of stars and tries given here, unless it's a timed session", () => {
  const entry = (o) => ({ skillId: "waltz-jump", tries: null, stars: 0, target: null, note: "", ...o });
  const draftOf = (o = {}, e = {}) => ({ ...session("d"), entries: [entry(e)], ...o });
  const after = (mine, theirs) => {
    const KEY = `${PRACTICE}.draft`;
    localStorage.setItem(KEY, JSON.stringify(theirs));
    return new Function("env", `const { cleanLog, keepFilled, totalTries, DRAFT } = env; let draft = env.mine, knownDraft = "before", log, aches;
      const draftText = () => localStorage.getItem(DRAFT), read = () => JSON.parse(draftText()), load = () => ({}), changed = () => {}, latestAches = () => [], cleanAches = () => [], ACHES_KEY = "", renderAches = () => {}, punchCard = { reload() {} };
      ${code("practice.js", "function reloadFromStore() {", "autoSync({ onChanged")}
      ${readFileSync(new URL("../public/js/practice.js", import.meta.url), "utf8").match(/function takesDraft[\s\S]*?\n}/)?.[0] ?? ""}
      reloadFromStore(); return draft === null;`)({ cleanLog, keepFilled, totalTries, DRAFT: KEY, mine });
  };
  freshPhone();
  assert.equal(after(draftOf({}, { stars: 4 }), draftOf()), false, "an empty one doesn't");
  const tries = { landed: 3, "two-footed": 0, "stepped-out": 0, "under-rotated": 0, popped: 0, fell: 0 };
  assert.equal(after(draftOf({}, { tries, stars: 4 }), draftOf({}, { stars: 2 })), false, "nor one without the tries");
  assert.equal(after(draftOf(), draftOf({}, { stars: 2 })), true, "nothing filled in here: it does");
  assert.equal(after(draftOf({}, { stars: 4 }), draftOf({}, { stars: 4, note: "more" })), true, "it has all that is here, and more");
  assert.equal(after(draftOf({}, { stars: 4 }), draftOf({ timed: true, startedAt: OLD, endedAt: LATER })), true, "a timed session does");
});

test("re-check 4: the session saved here is never the one left out of a full log", () => {
  start();
  const many = Array.from({ length: MAX_SESSIONS - 1 }, (_, i) => session(`s${i}`));
  putLog(many);
  const page = practicePage();
  putLog([...many, session("elsewhere")]);
  page.set((l) => (l.sessions = [...l.sessions, session("tonight")]));
  assert.ok(logIds().includes("tonight"));
  assert.equal(logIds().length, MAX_SESSIONS);
});

test("re-check 5: a sync still going when the device is cleared writes nothing about the account afterwards", async () => {
  start();
  putLog([session("s1", { savedAt: LATER })]);
  const fake = account({ tables: { profiles: [profileRow("u1")] }, rpc: { ...open } });
  const base = fake.from;
  /* Cleared as the session's skills go up: the sync's last word about it is written after that. */
  fake.from = (t) => {
    if (t === "practice_entries") {
      localStorage.removeItem(TOKEN);
      for (const k of PHONE_KEYS) localStorage.removeItem(k);
    }
    return base(t);
  };
  await assert.rejects(go(fake));
  assert.equal(localStorage.getItem(KNOWN), null);
});

test("re-check 6: a change to a copy ahead of this device's clock moves its time on by a second at most, and typing doesn't", () => {
  const ahead = from(HOUR);
  for (let i = 0; i < 200; i++) {
    const by = Date.parse(stamps.later(ahead)) - Date.parse(ahead);
    assert.ok(by >= 1 && by <= 1000, `${by} ms`);
  }
  const run = (draft, sessions = []) => new Function("draft", "log", "later", `${code("practice.js", "const touched =", "/* The draft whose day")} for (let i = 0; i < 500; i++) touched(); return draft.savedAt;`)(draft, { sessions }, stamps.later);
  assert.equal(run({ id: "a", savedAt: ahead }), ahead);
  const past = run({ id: "a", savedAt: ahead }, [{ id: "a", savedAt: ahead }]);
  assert.ok(past > ahead && Date.parse(past) <= Date.parse(ahead) + 1000, "later than the session it changes, once");
  assert.ok(run({ id: "a", savedAt: OLD }) > LAST);
});

test("re-check 6: two devices that gave the same time to different changes still end up alike", async () => {
  start();
  const ahead = from(HOUR), same = new Date(Date.parse(ahead) + 5).toISOString();
  putLog([session("s1", { savedAt: ahead })]);
  putPlan(plan("salchow"));
  stampPlan(ahead);
  const fake = account({ tables: { profiles: [profileRow("u1")], practice_plans: [planRow("salchow", ahead)], practice_sessions: [remoteSession(session("s1", { savedAt: ahead }))], practice_entries: [remoteEntry("s1")] }, rpc: { ...open } });
  await go(fake);
  fake.tables.practice_plans = [planRow("axel", same)];
  fake.tables.practice_sessions = [{ ...remoteSession(session("s1", { savedAt: same })), note: "theirs" }];
  putLog([{ ...session("s1", { savedAt: same }), note: "mine" }]);
  putPlan(plan("toe-loop"));
  stampPlan(same);
  await go(fake);
  assert.deepEqual([fake.tables.practice_sessions[0].note, log().sessions[0].note], ["mine", "mine"]);
  assert.ok(Date.parse(fake.tables.practice_sessions[0].saved_at) > Date.parse(same), "a later time, so the other device takes it");
  assert.deepEqual([skills(fake.tables.practice_plans[0]), skills(log().plan)], [["toe-loop"], ["toe-loop"]]);
});

test("re-check 7: a timed session deleted elsewhere isn't brought back by saving it, before or during the save", async () => {
  for (const when of ["before", "during"]) {
    start();
    const timed = { ...session("t1", { savedAt: OLD }), timed: true, startedAt: "2026-12-01T19:00:00.000Z", endedAt: OLD };
    putLog([timed]);
    const msg = {};
    let press;
    const env = {
      cleanLog, KEY: PRACTICE, DRAFT: `${PRACTICE}.draft`, wideWeek() {}, showPlan() {}, keepFocus() {}, today: () => "2026-12-23", FIRST_DAY: "2000-01-02", MAX_SESSIONS, later: stamps.later,
      withPair: (s) => s, keepFilled, chosenPlace: () => null, rememberPlace() {}, readSkates: () => ({}), changed() {}, msg,
      $: (id) => (id === "log-save" ? { addEventListener: (_, f) => (press = f) } : msg),
      listJumpHeads: async () => (when === "during" && putLog([]), []),
    };
    const page = new Function("env", `const { ${Object.keys(env).filter((k) => k !== "showPlan").join(", ")} } = env;
      ${code("practice.js", "let known = null;", "let log = load(), skills")}
      let log = load(), draft = { ...log.sessions[0] };
      ${code("practice.js", "let saving = false;", "  const firsts = firstsIn(")}
        log = cleanLog({ ...log, sessions: [...others, session] }); save(); });
      return {};`)(env);
    assert.ok(page);
    if (when === "before") putLog([]);
    await press();
    assert.deepEqual([when, logIds()], [when, []]);
    assert.match(msg.textContent, /was deleted/);
  }
});

/* ---------- one tab at a time, and a tab the phone put to sleep (seen in iPhone Safari, 2026-12-23) ---------- */

/* The browser's locks, as the standard says: one holder, a line behind it, giving up by signal, and taking by force. */
function lockKeeper() {
  let holder = null;
  const line = [];
  const next = () => { if (!holder && line.length) line.shift()(); };
  return {
    request: (name, opts, work) => new Promise((done, failed) => {
      const begin = () => {
        const me = (holder = { lost: () => failed(new DOMException("taken", "AbortError")) });
        Promise.resolve().then(work).then(done, failed).finally(() => { if (holder === me) { holder = null; next(); } });
      };
      if (opts.steal) { holder?.lost(); return begin(); }
      opts.signal?.addEventListener("abort", () => {
        const i = line.indexOf(begin);
        if (i >= 0) { line.splice(i, 1); failed(new DOMException("gave up", "AbortError")); }
      });
      line.push(begin);
      next();
    }),
  };
}

test("a tab asleep in the middle of a sync doesn't hold up a save here: its turn is taken in seconds, not 15", async () => {
  net.locks = lockKeeper();
  try {
    let wake;
    const asleep = net.locks.request("skatelodge-sync", {}, () => new Promise((r) => (wake = r)));
    const gone = asleep.catch((e) => e.name);
    const from = Date.now();
    assert.equal(await sync.whenIdle(async () => "saved"), "saved");
    assert.ok(Date.now() - from < 4000, `${Date.now() - from} ms`);
    assert.equal(await gone, "AbortError");
    wake();
    const again = Date.now();
    await sync.whenIdle(async () => {});
    assert.ok(Date.now() - again < 200, "and the next one doesn't wait at all");
  } finally {
    delete net.locks;
  }
});

test("a tab that is awake and syncing keeps its turn, and one whose turn was taken still gives its own answer", async () => {
  net.locks = lockKeeper();
  const other = await import(new URL("../public/js/account/sync.js?tab=2", import.meta.url).href);
  const order = [];
  try {
    const first = other.whenIdle(async () => { order.push("a"); await tick(2600); order.push("a done"); return "a"; });
    await tick(20);
    const second = sync.whenIdle(async () => { order.push("b"); return "b"; });
    assert.deepEqual([await first, await second], ["a", "b"]);
    assert.deepEqual(order, ["a", "a done", "b"]);
    const slept = other.whenIdle(async () => { await tick(60); return "mine"; });
    await tick(10);
    net.locks.request("skatelodge-sync", { steal: true }, async () => {});
    assert.equal(await slept, "mine");
    await assert.rejects(other.whenIdle(async () => { throw new Error("no signal"); }), /no signal/);
  } finally {
    delete net.locks;
  }
});
