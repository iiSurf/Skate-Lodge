/* Accounts and sync, from the bug hunt of 2026-12-04 (AC-1 to AC-12, and the sync parts of PR-1, PR-9, JL-5 and JL-19).
   Each test runs the real modules: the sync, the automatic sync, the age check, and the You page itself (account.js),
   on a pretend page made from account.html, with a pretend Supabase account and a pretend IndexedDB.

   The order matters in one way: the page's Supabase client is made once and kept (account/client.js), so the tests with
   no signal from the start come first. */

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
  },
  configurable: true,
});
globalThis.matchMedia = () => ({ matches: false });
globalThis.addEventListener ??= () => {};
globalThis.scrollTo ??= () => {};
globalThis.scrollY ??= 0;
globalThis.dispatchEvent = () => true;
globalThis.alert = () => {};
globalThis.fetch = async (url) => {
  if (!net.online) throw new TypeError("Failed to fetch");
  if (url === "/api/messages") return { ok: true, json: async () => ({ ok: true, messages: [{ id: "m1", seq: 4, at: "2026-12-22T12:00:00Z", words: "See you there", in: "#general in Rink Club" }] }) };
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
    const q = { op: "select", filters: [], range: null, one: false, payload: null, opts: null };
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
        if (all.some((row) => refuse(t, row))) return { data: null, error: { message: "new row violates check constraint", code: "23514" } };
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
  return {
    tables, state, emit, from,
    rpc: async (name, args) => {
      state.calls.push([name, args]);
      if (!(name in rpc)) return { data: null, error: { message: "no" } };
      return { data: typeof rpc[name] === "function" ? rpc[name](args) : rpc[name], error: null };
    },
    auth: {
      getUser: async () => ({ data: { user: state.session?.user ?? null } }),
      getSession: async () => (state.sessionError ? { data: { session: null }, error: { message: "Failed to fetch" } } : { data: { session: state.session }, error: null }),
      onAuthStateChange: (f) => (state.subs.push(f), { data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => {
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
const { getClient, clientTrouble } = await import("../public/js/account/client.js");
const { AWAY } = await import("../public/js/account/need.js");
const { signOutAndClear } = await import("../public/js/account/clear.js");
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
  /* Delete my data: its open buttons and its two choices (account/wipe.js). */
  els.openWipe = node();
  els.fresh = Object.assign(node(), { value: "fresh" });
  els.everything = Object.assign(node(), { value: "account" });
  const sheet = { "[data-wipe-open]": [els.openWipe], '#wipe [name="wipe-kind"]': [els.fresh, els.everything] };
  els.wipe.showModal = () => {};
  els.wipe.close = () => els.wipe.fire("close");
  globalThis.document = { getElementById: (id) => els[id] || null, createElement: () => node(), createElementNS: () => node(), activeElement: null, body: { ...node(), append() {} }, querySelectorAll: (q) => sheet[q] || [], querySelector: () => null };
  current = fake;
  await import(new URL(`../public/js/account.js?page=${++pages}`, import.meta.url).href);
  await tick(40);
  return els;
}
async function wipeWith(els, choice) {
  await els.openWipe.fire("click");
  if (choice) {
    await els[choice].fire("change");
    await els["wipe-next"].fire("click");
  }
  await tick(20);
  els["wipe-word"].value = "Delete ";
  els["wipe-code"].value = "123 456";
  await els["wipe-go"].fire("click");
  await tick(40);
}
const shown = (els) => SCREENS.filter((id) => !els[id].hidden);

/* A sync a test holds on its way is always let go after the test, even one that failed, so the next test's sync isn't
   left waiting behind it. */
const holds = [];
afterEach(async () => {
  for (const release of holds.splice(0)) release();
  await sync.syncIdle();
});

/* =========================================================================================================
   With no signal from the start (the page's client never made)
   ========================================================================================================= */

test("PR-1: signed in with the code and no signal, the kiss and cry's XP waits for the signal; it says sign in only when nobody is", async () => {
  net.online = false;
  freshPhone();
  keepSignIn("u1");
  assert.deepEqual(await auto.myProgress("s1"), { error: true }, "\"Your XP will show when you're back online.\"");
  assert.equal(clientTrouble(), "signal");
  localStorage.removeItem(TOKEN);
  assert.deepEqual(await auto.myProgress("s1"), { signedIn: false }, "signed out: sign in");
  keepSignIn("u1", "aal1");
  assert.deepEqual(await auto.myProgress(), { signedIn: false }, "the 6-digit code isn't done: sign in");
});

test("AC-5: the You page opened with no signal by a skater signed in with the code says the account can't be reached, not that accounts are off", async () => {
  net.online = false;
  freshPhone();
  keepSignIn("u1");
  const els = await openYouPage(null);
  assert.deepEqual(shown(els), ["off"]);
  assert.equal(els.off.kids.h2?.textContent, AWAY.title);
  assert.equal(els.off.kids.p?.textContent, AWAY.text);
  assert.ok(els.off.children.some((c) => c.textContent === "Try again"), "with Try again");

  freshPhone();
  const nobody = await openYouPage(null);
  assert.deepEqual(shown(nobody), ["off"]);
  assert.equal(nobody.off.dataset.away, undefined, "nobody signed in: the card keeps its own words");
});

/* =========================================================================================================
   With signal (the client is made from here on)
   ========================================================================================================= */

test("AC-4: \"Delete everything\" signed in with the code, when the account can't be reached, deletes nothing", async () => {
  net.online = true;
  freshPhone();
  keepSignIn("u1");
  current = account({ tables: { practice_sessions: [{ user_id: "u1", id: "s1" }] } });
  assert.ok(await getClient(), "the page made its client with signal");
  /* Later: no signal, and the sign-in's access has run out, so the library can't say it's aal2. */
  current.state.aalError = true;
  let removed = 0;
  const local = () => void removed++;
  assert.equal(await auto.deleteRemoteAll("practice", local), false, "the page must not delete the phone's log alone");
  assert.equal(removed, 0, "and the page's own removal isn't run");
  assert.deepEqual(current.tables.practice_sessions.map((r) => r.id), ["s1"]);

  current.state.aalError = false;
  current.state.aal = "aal1";
  keepSignIn("u1", "aal1");
  assert.equal(await auto.deleteRemoteAll("practice"), true, "sign-in not finished, with signal: only the phone has it");
  localStorage.removeItem(TOKEN);
  assert.equal(await auto.deleteRemoteAll("practice"), true, "nobody signed in: only the phone has it");
  /* Only the phone has it: true means the page's own removal has been done, as it does when the account is reached. */
  assert.equal(await auto.deleteRemoteAll("practice", local), true);
  assert.equal(removed, 1, "nobody signed in: the page's own removal is run");
});

test("AC-3: Jump Lab and the practice log hand their own removal to deleteRemoteAll, and don't delete again after it", () => {
  const jl = readFileSync(new URL("../public/js/jumplab.js", import.meta.url), "utf8");
  assert.match(jl, /deleteRemoteAll\("jumps", deleteAll\)/);
  assert.doesNotMatch(jl, /\n\s*await deleteAll\(\);/, "the phone's jumps are deleted inside the same step, not after it");
  const pr = readFileSync(new URL("../public/js/practice.js", import.meta.url), "utf8");
  const call = pr.slice(pr.indexOf('deleteRemoteAll("practice"'));
  assert.match(call.slice(0, call.indexOf("if (!cleared)")), /localStorage\.removeItem\(k\)/, "the log is removed inside deleteRemoteAll's step");
});

test("AC-3: \"Delete everything\" during a sync waits for it, so nothing deleted comes back (A: bringing down, B: sending up)", async () => {
  net.online = true;
  /* A: the wipe while the sync brings down a session saved on another device. */
  freshPhone();
  keepSignIn("u1");
  synced();
  putLog([session("a")]);
  let release;
  const held = new Promise((r) => holds.push((release = r)));
  let holding = false;
  current = account({
    tables: { profiles: [profileRow("u1")], practice_sessions: [{ user_id: "u1", ...sessionRow(session("a"), "x") }, { user_id: "u1", ...sessionRow(session("from-ipad"), "x") }] },
    onQuery: async (t, op) => {
      if (!holding && t === "practice_entries" && op === "select") {
        holding = true;
        await held;
      }
    },
  });
  const syncing = sync.syncNow(current, { jumpsStore: jumpsStore() });
  await tick(10);
  assert.ok(holding, "the sync is on its way");
  /* What Practice does: the account first, then the phone's log as soon as the account's is gone. */
  const wiping = auto.deleteRemoteAll("practice").then((ok) => {
    if (ok) localStorage.removeItem(PRACTICE);
    return ok;
  });
  await tick(10);
  release();
  await syncing;
  assert.equal(await wiping, true);
  assert.equal(logIds(), null, "A: nothing came back to the phone");
  assert.deepEqual(current.tables.practice_sessions, [], "A: nothing left in the account");

  /* B: the wipe while the sync sends two sessions saved since the last one. */
  freshPhone();
  keepSignIn("u1");
  synced();
  putLog([session("new1", { savedAt: "2026-12-03T20:00:00.000Z" }), session("new2", { savedAt: "2026-12-03T21:00:00.000Z" })]);
  let releaseB;
  const heldB = new Promise((r) => holds.push((releaseB = r)));
  let holdingB = false;
  current = account({
    tables: { profiles: [profileRow("u1")], practice_sessions: [] },
    onQuery: async (t, op) => {
      if (!holdingB && t === "practice_sessions" && op === "upsert") {
        holdingB = true;
        await heldB;
      }
    },
  });
  const syncingB = sync.syncNow(current, { jumpsStore: jumpsStore() });
  await tick(10);
  const wipingB = auto.deleteRemoteAll("practice").then((ok) => {
    if (ok) localStorage.removeItem(PRACTICE);
    return ok;
  });
  await tick(10);
  releaseB();
  await syncingB;
  assert.equal(await wipingB, true);
  assert.deepEqual(current.tables.practice_sessions, [], "B: nothing sent again after the wipe");
  await sync.syncNow(current, { jumpsStore: jumpsStore() });
  assert.equal(logIds(), null, "B: the next sync brings nothing back");
});

test("AC-3: the page's own removal, given to deleteRemoteAll, happens before the next sync can start", async () => {
  freshPhone();
  keepSignIn("u1");
  synced();
  putLog([session("a")]);
  const order = [];
  let next = null;
  current = account({
    tables: { profiles: [profileRow("u1")], practice_sessions: [] },
    onQuery: async (t, op) => {
      if (op !== "delete") return;
      order.push(`delete ${t}`);
      /* A save's sync asks to start while the account is being wiped. */
      next ||= sync.syncNow(current, { jumpsStore: jumpsStore() }).then(() => order.push("next sync done"));
    },
  });
  const wiping = auto.deleteRemoteAll("practice", async () => {
    await tick(5);
    localStorage.removeItem(PRACTICE);
    order.push("phone cleared");
  });
  await wiping;
  await next;
  assert.deepEqual(order, ["delete practice_sessions", "delete practice_plans", "phone cleared", "next sync done"]);
  assert.deepEqual(current.tables.practice_sessions, [], "the next sync found nothing to send");
});

test("AC-1: a sync still running when the phone is signed out and cleared writes nothing back onto it", async () => {
  for (const variant of ["jumps", "log"]) {
    freshPhone();
    keepSignIn("u1");
    const store = jumpsStore();
    let release;
    const held = new Promise((r) => holds.push((release = r)));
    let holding = false;
    current = account({
      tables: { profiles: [profileRow("u1")], practice_sessions: [{ user_id: "u1", ...sessionRow(session("s1"), "x") }], practice_entries: [], jump_results: [jumpRemote("11111111-1111-4111-8111-111111111111")] },
      onQuery: async (t, op, q) => {
        const target = variant === "log" ? t === "practice_entries" && op === "select" : t === "jump_results" && op === "select" && !q.range;
        if (target && !holding) {
          holding = true;
          await held;
        }
      },
    });
    /* A borrowed phone: the first sync, bringing the account's log down. */
    const syncing = sync.syncNow(current, { firstTime: true, jumpsStore: store }).then(() => null, (e) => e);
    await tick(10);
    assert.ok(holding, variant);
    /* Signed out and cleared while the answer is on its way (as the page did before it waited). */
    const r = await signOutAndClear({
      sendFirst: async () => true,
      signOut: async () => localStorage.removeItem(TOKEN),
      signedIn: async () => Boolean(localStorage.getItem(TOKEN)),
      storage: localStorage,
      tab: sessionStorage,
      deleteJumps: async () => {
        store.list.length = 0;
      },
    });
    assert.deepEqual(r, { signedOut: true, left: [] });
    release();
    const stopped = await syncing;
    assert.match(String(stopped?.message), /Signed out/, variant);
    assert.deepEqual(store.list, [], `${variant}: no jumps written back`);
    assert.equal(localStorage.getItem(PRACTICE), null, `${variant}: no practice log written back`);
    assert.equal(localStorage.getItem(SYNC), null, `${variant}: the phone doesn't remember the account`);
    assert.equal(localStorage.getItem(W.WAITING_KEY), null, variant);
  }
});

test("AC-1: a sync whose account isn't the one this phone has signed in writes nothing to the phone (the separate review)", async () => {
  freshPhone();
  keepSignIn("u2");
  const store = jumpsStore();
  current = account({ user: "u1", tables: { profiles: [profileRow("u1")], practice_sessions: [{ user_id: "u1", ...sessionRow(session("s1"), "x") }], practice_entries: [], jump_results: [] } });
  await assert.rejects(sync.syncNow(current, { firstTime: true, jumpsStore: store }), /Signed out while syncing/);
  assert.equal(logIds(), null, "nothing of u1's on the phone u2 signed in on");
});

test("AC-1: syncIdle resolves only once the running sync is done", async () => {
  freshPhone();
  synced();
  putLog([]);
  let release;
  const held = new Promise((r) => holds.push((release = r)));
  current = account({ tables: { profiles: [profileRow("u1")] }, onQuery: async (t, op) => (t === "practice_plans" && op === "select" ? held : null) });
  const syncing = sync.syncNow(current, { jumpsStore: jumpsStore() });
  let idle = false;
  const waiting = sync.syncIdle().then(() => (idle = true));
  await tick(10);
  assert.equal(idle, false);
  release();
  await syncing;
  await waiting;
  assert.equal(idle, true);
});

test("AC-1: the You page's \"Sign out and clear this phone\" waits for the sync it started, then clears everything", async () => {
  freshPhone();
  keepSignIn("u1");
  synced();
  let release;
  const held = new Promise((r) => holds.push((release = r)));
  let holding = false, releasedAt = null;
  const fake = account({
    tables: { profiles: [profileRow("u1")], practice_sessions: [{ user_id: "u1", ...sessionRow(session("s1"), "x") }], jump_results: [jumpRemote("22222222-2222-4222-8222-222222222222")] },
    rpc: { am_i_owner: false },
    onQuery: async (t, op) => {
      if (!holding && t === "practice_plans" && op === "select") {
        holding = true;
        await held;
        releasedAt = fake.state.calls.length;
        fake.state.calls.push(["sync went on"]);
      }
    },
  });
  const els = await openYouPage(fake);
  assert.ok(holding, "the page's own sync is on its way");
  const clearing = els["signout-clear"].fire("click");
  await tick(20);
  assert.equal(fake.state.signedOutAt, null, "not signed out while the sync runs");
  release();
  await clearing;
  await tick(40);
  assert.ok(fake.state.signedOutAt > releasedAt, "signed out after the sync finished");
  assert.equal(els["in-msg"].textContent, "Signed out, and this device is cleared.");
  assert.equal(localStorage.getItem(PRACTICE), null);
  assert.equal(localStorage.getItem(SYNC), null);
  assert.equal(globalThis.indexedDB.stores.jumps.size, 0, "no jumps left");
});

/* ---------- AC-2: the phone's clock moved back ---------- */

function withClock(iso, work) {
  const Real = globalThis.Date;
  const at = Real.parse(iso);
  globalThis.Date = class extends Real {
    constructor(...a) {
      if (a.length) super(...a);
      else super(at);
    }
    static now() {
      return at;
    }
  };
  const done = () => (globalThis.Date = Real);
  try {
    const r = work();
    return r && typeof r.then === "function" ? r.finally(done) : (done(), r);
  } catch (e) {
    done();
    throw e;
  }
}

test("AC-2: a session saved after the phone's clock moved back still reaches the account", async () => {
  for (const putRightFirst of [false, true]) {
    freshPhone();
    putLog([]);
    current = account({ tables: { profiles: [profileRow("u1")], practice_sessions: [] } });
    await withClock("2026-12-04T10:00:00.000Z", () => sync.syncNow(current, { firstTime: true, jumpsStore: jumpsStore() }));
    /* The clock goes back two days, and the skater saves a session (practice.js: savedAt now, then syncSoon). */
    withClock("2026-12-02T10:01:00.000Z", () => {
      putLog([session("tonight", { date: "2026-12-02", savedAt: new Date().toISOString() })]);
      W.noteChange();
    });
    /* The sync a moment later, or (putRightFirst) only once the clock is right again. */
    await withClock(putRightFirst ? "2026-12-06T09:00:00.000Z" : "2026-12-02T10:01:02.000Z", () => sync.syncNow(current, { jumpsStore: jumpsStore() }));
    assert.deepEqual(current.tables.practice_sessions.map((r) => r.id), ["tonight"], putRightFirst ? "clock put right before the sync" : "clock still back");
  }
});

test("AC-2: with the clock right, a sync still sends only what's new", async () => {
  freshPhone();
  synced("u1", "2026-12-02T00:00:00.000Z");
  putLog([session("old", { savedAt: "2026-12-01T20:00:00.000Z" }), session("new", { savedAt: "2026-12-03T20:00:00.000Z" })]);
  W.noteChange({ now: "2026-12-03T20:00:00.000Z" });
  const sent = [];
  current = account({ tables: { profiles: [profileRow("u1")], practice_sessions: [] }, onQuery: async (t, op, q) => (t === "practice_sessions" && op === "upsert" ? sent.push(q.payload.id) : null) });
  await sync.syncNow(current, { jumpsStore: jumpsStore() });
  assert.deepEqual(sent, ["new"]);
});

/* ---------- AC-10: a paused account ---------- */

test("AC-10: a deletion made while the account is paused keeps waiting, so it isn't undone when the account is reopened", async () => {
  freshPhone();
  synced();
  putLog([session("keep")]);
  W.noteChange({ session: "gone", user: "u1" });
  const tables = { profiles: [profileRow("u1", { closed_at: "2026-12-03T00:00:00Z" })], practice_sessions: [{ user_id: "u1", ...sessionRow(session("keep"), "x") }, { user_id: "u1", ...sessionRow(session("gone"), "x") }] };
  /* Paused: the account's rules hide every row but its own profile, so a delete reaches nothing, without an error. */
  const paused = account({ user: "nobody", tables });
  paused.auth.getUser = async () => ({ data: { user: { id: "u1", created_at: "2026-01-01T00:00:00Z" } } });
  await assert.rejects(sync.syncNow(paused, { jumpsStore: jumpsStore() }), /paused/);
  assert.deepEqual(W.readWaiting().sessions, ["gone"], "the deletion keeps waiting");

  tables.profiles[0].closed_at = null;
  await sync.syncNow(account({ tables }), { jumpsStore: jumpsStore() });
  assert.deepEqual(tables.practice_sessions.map((r) => r.id), ["keep"], "reopened: the deletion reaches the account");
  assert.deepEqual(logIds(), ["keep"], "and the deleted session doesn't come back");
});

/* ---------- PR-9, JL-5: one row the account won't take ---------- */

/* The account's own rules (0003_accounts.sql, 0004_accounts_review.sql), as far as these rows go. */
function rules(t, row) {
  if (t === "practice_sessions") return !(row.date > "2000-01-01" && row.date < "2100-01-01");
  if (t === "jump_results") return (row.filmed_at && !(row.filmed_at >= "2000-01-01" && row.filmed_at <= "2100-01-01")) || !(row.tried >= 0.5 && row.tried <= 4.5);
  return false;
}

test("PR-9, JL-5: a session dated before 2000, or a jump filmed outside 2000 to 2100, no longer stops every sync", async () => {
  freshPhone();
  synced();
  putLog([
    session("old-date", { date: "1999-12-31", savedAt: "2026-12-03T10:00:00.000Z" }),
    session("y2k", { date: "2000-01-01", savedAt: "2026-12-03T10:30:00.000Z" }),
    session("day-after", { date: "2000-01-02", savedAt: "2026-12-03T10:45:00.000Z" }),
    session("fine", { savedAt: "2026-12-03T11:00:00.000Z" }),
  ]);
  const jumps = [
    { id: 1, jump: "salchow", level: 1, tried: 1, outcome: "landed", when: "1999-06-01T10:00", savedAt: "2026-12-03T12:00:00.000Z", measured: {} },
    { id: 2, jump: "toe-loop", level: 1, tried: 9, outcome: "landed", when: null, savedAt: "2026-12-03T12:01:00.000Z", measured: {} },
    { id: 3, jump: "loop", level: 1, tried: 1, outcome: "fell", when: "0026-01-01T10:00", savedAt: "2026-12-03T12:02:00.000Z", measured: {} },
  ];
  current = account({ tables: { profiles: [profileRow("u1")], practice_sessions: [{ user_id: "u1", ...sessionRow(session("from-ipad"), "x") }] }, refuse: rules });
  const r = await sync.syncNow(current, { jumpsStore: jumpsStore(jumps) });
  assert.deepEqual(current.tables.practice_sessions.map((x) => x.id).sort(), ["day-after", "fine", "from-ipad"], "the rest went; only the days the account refuses (to 1 January 2000) stayed behind");
  assert.ok(logIds().includes("from-ipad"), "and the sync brought down what the account had");
  assert.deepEqual(current.tables.jump_results.map((x) => [x.jump, x.filmed_at]).sort(), [["loop", null], ["salchow", null]], "a When out of range goes as none");
  assert.equal(r.skipped, 3, "the two old days and the jump the account refused");
  assert.deepEqual(logIds().filter((id) => ["old-date", "y2k"].includes(id)), ["old-date", "y2k"], "the ones held back stay on the phone");
  assert.equal(jumps[1].sentTo, undefined, "the refused jump is tried again next time");
  assert.ok(JSON.parse(localStorage.getItem(SYNC)).from > "2026-12-02", "the sync finished");
});

/* ---------- JL-19: more than 480 frames ---------- */

test("JL-19: a track over 480 frames keeps the whole jump, at a lower rate, not only its first 480 frames", () => {
  /* 120 frames a second for 8 seconds, from frame 30 of the clip: each frame's first point says which clip frame it is. */
  const frame = (i) => Array.from({ length: 33 }, () => [i / 10000, 0.5, 1]);
  const p = sync.cleanPoints({ w: 720, h: 1280, fps: 120, from: 30, frames: Array.from({ length: 960 }, (_, k) => frame(30 + k)) });
  assert.equal(p.frames.length, 480);
  assert.equal(p.fps, 60);
  assert.equal(p.from, 15);
  /* Frame k is clip frame 2 * (from + k) at 120 a second: the same moment as frame from + k at 60. */
  for (const k of [0, 1, 240, 479]) assert.equal(p.frames[k][0][0], (2 * (15 + k)) / 10000, `frame ${k}`);
  assert.ok(p.frames.at(-1)[0][0] >= 0.0988, "it reaches the end of the track");

  const short = sync.cleanPoints({ w: 1, h: 1, fps: 60, from: 7, frames: [frame(7), null] });
  assert.deepEqual([short.fps, short.from, short.frames.length, short.frames[1]], [60, 7, 2, null], "480 or fewer: unchanged");
});

/* ---------- PR-1: tonight's session that didn't get there ---------- */

test("PR-1: a session that didn't reach the account, on a phone whose log is in it, isn't called \"not moved in\"", async () => {
  const realSync = auto.reach.syncNow;
  try {
    freshPhone();
    keepSignIn("u1");
    synced("u1");
    current = account({ rpc: { my_progress: { total: 40, session: null } } });
    auto.reach.syncNow = async () => {
      throw new Error("the signal dropped");
    };
    assert.deepEqual(await auto.myProgress("tonight"), { error: true });

    /* This phone's log was never moved into this account: "Move it in" is right. */
    synced("someone-else");
    auto.reach.syncNow = async () => ({ ask: true, up: 0, down: 0 });
    assert.deepEqual(await auto.myProgress("tonight"), { total: 40, session: null });
  } finally {
    auto.reach.syncNow = realSync;
  }
});

/* ---------- the You page ---------- */

test("AC-6: the You page back on screen with no signal says the account can't be reached; never the username form, setup or sign-in", async () => {
  freshPhone();
  keepSignIn("u1");
  synced();
  const fake = account({ tables: { profiles: [profileRow("u1")] }, rpc: { am_i_owner: false } });
  const els = await openYouPage(fake);
  assert.deepEqual(shown(els), ["in", "leave"]);
  assert.equal(els.hello.textContent, "Hello, skater_u1");

  for (const fail of ["profileError", "aalError", "sessionError"]) {
    fake.state[fail] = true;
    fake.emit("SIGNED_IN");
    await tick(40);
    assert.deepEqual(shown(els), ["off"], fail);
    assert.equal(els.off.kids.h2?.textContent, AWAY.title, fail);
    fake.state[fail] = false;
    fake.emit("SIGNED_IN");
    await tick(40);
    assert.deepEqual(shown(els), ["in", "leave"], `${fail}: back with signal`);
  }
});

test("AC-6b: opening Profile draws once, whatever the library says about the sign-in it was opened with, and tries again after a slow moment (2026-12-27)", async () => {
  const phoneWith = (more = {}) => {
    freshPhone();
    keepSignIn("u1");
    synced();
    const fake = account({ tables: { profiles: [profileRow("u1")] }, rpc: { am_i_owner: false } });
    Object.assign(fake.state, more);
    /* What the real library does as soon as someone listens. */
    const listen = fake.auth.onAuthStateChange;
    fake.auth.onAuthStateChange = (f) => {
      const r = listen(f);
      queueMicrotask(() => (f("SIGNED_IN", fake.state.session), f("INITIAL_SESSION", fake.state.session)));
      return r;
    };
    return fake;
  };
  const asked = (fake) => fake.state.calls.filter(([n]) => n === "am_i_owner").length;
  const fake = phoneWith(), els = await openYouPage(fake);
  await tick(40);
  assert.deepEqual(shown(els), ["in", "leave"]);
  assert.equal(asked(fake), 1, "one draw");
  fake.emit("SIGNED_IN");
  await tick(40);
  assert.equal(asked(fake), 2, "a sign-in after that draws");
  const slow = phoneWith({ profileError: true }), page = await openYouPage(slow);
  assert.deepEqual(shown(page), ["off"]);
  slow.state.profileError = false;
  await tick(1700);
  assert.deepEqual(shown(page), ["in", "leave"], "tried again by itself");
});

test("AC-6c: the second try waits for a slow first one, and a card or the invite box whose answer didn't come is asked for again", async () => {
  const js = readFileSync(new URL("../public/js/account.js", import.meta.url), "utf8"), again = js.slice(js.indexOf("async function tryAgain"), js.indexOf("const onceMore"));
  assert.match(again, /for \(const ms of \[1500, 5000\]\)[\s\S]*await soon\(ms\);\s*await drawing;[\s\S]*await render\(\)/, "one after the other");
  freshPhone();
  keepSignIn("u1");
  synced();
  const n = {}, fails = (name, then) => () => { n[name] = (n[name] || 0) + 1; if (n[name] === 1) throw new Error("slow"); return then; };
  const fake = account({ tables: { profiles: [profileRow("u1")] }, rpc: { am_i_owner: fails("owner", true), my_blocks: fails("blocks", []), my_ice: fails("ice", { count_me: true, may_count: true }) } });
  const rpc = fake.rpc;
  fake.rpc = async (...a) => { try { return await rpc(...a); } catch (e) { return { data: null, error: { message: e.message } }; } };
  const els = await openYouPage(fake);
  assert.equal(els.owner.hidden, true);
  await tick(2700);
  assert.deepEqual([els.owner.hidden, els.blocked.hidden, els.sharing.hidden], [false, false, false], "each came on by itself");
});

test("AC-7: \"Change my password\" asks for the authenticator's code again first, and needs no email", async () => {
  freshPhone();
  keepSignIn("u1");
  synced();
  const els = await openYouPage(account({ tables: { profiles: [profileRow("u1")] }, rpc: { am_i_owner: false } }));
  await els["change-password"].fire("click");
  assert.equal(els.code.hidden, false);
  assert.equal(els.reset.hidden, true);
  assert.match(els["code-why"].textContent, /Before you set a new password/);
  assert.doesNotMatch(els["leave-msg"].textContent, /any device/);
});

test("AC-8: a paused account that deletes itself clears this phone too, and is deleted as itself, never as the last account", async () => {
  /* (a) A paused account, whose log is on this phone. */
  freshPhone();
  keepSignIn("P");
  synced("P");
  putLog([session("s1")]);
  const asked = [];
  globalThis.__answer = (m) => (asked.push(m), false);
  const paused = account({ user: "P", tables: { profiles: [profileRow("P", { closed_at: "2026-12-03T00:00:00Z" })] }, rpc: { delete_my_account: null } });
  const els = await openYouPage(paused);
  assert.deepEqual(shown(els), ["paused", "leave"]);
  /* (c) "Sign out and clear this phone" from the paused screen knows the log was moved in. */
  await els["signout-clear"].fire("click");
  assert.match(asked[0], /They stay in your account/);
  globalThis.__answer = null;
  await wipeWith(els, "everything");
  assert.equal(logIds(), null, "the phone is clear (the owner, 2026-12-22)");
  assert.equal(paused.state.session, null, "and signed out");
  assert.match(els["wipe-done-text"].textContent, /account and everything in it are deleted.*device is cleared/);

  /* (b) On the same page: A signs in and out, then B (paused) signs in and deletes itself. */
  freshPhone();
  keepSignIn("A");
  synced("A");
  putLog([session("s1")]);
  const fake = account({ user: "A", tables: { profiles: [profileRow("A"), profileRow("B", { closed_at: "2026-12-03T00:00:00Z" })] }, rpc: { am_i_owner: false, delete_my_account: null } });
  const page = await openYouPage(fake);
  assert.deepEqual(shown(page), ["in", "leave"]);
  await page.signout.fire("click");
  await tick(40);
  assert.deepEqual(shown(page), ["out"]);
  fake.state.session = { user: { id: "B", email: "b@example.com", created_at: "2026-01-01T00:00:00Z" } };
  keepSignIn("B");
  fake.emit("SIGNED_IN");
  await tick(40);
  assert.deepEqual(shown(page), ["paused", "leave"]);
  const real = localStorage.removeItem;
  globalThis.localStorage.removeItem = () => {};
  await wipeWith(page, "everything");
  globalThis.localStorage.removeItem = real;
  assert.deepEqual(JSON.parse(localStorage.getItem("skatelodge.movein.no")), ["B"], "a log the phone wouldn't let go of is marked B's, not A's");
  assert.match(page["wipe-done-title"].textContent, /Almost/, "and it says so");
});

test("AC-12: \"Download everything\" holds friends, clubs, coaching, blocks, picks and reports too, as privacy.html says", async () => {
  freshPhone();
  keepSignIn("u1");
  synced();
  const blobs = [];
  const realUrl = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  URL.createObjectURL = (b) => (blobs.push(b), "blob:test");
  URL.revokeObjectURL = () => {};
  /* The page lets go of the file 10 seconds later; that timer mustn't keep the tests waiting. */
  const realTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (f, ms, ...a) => {
    const t = realTimeout(f, ms, ...a);
    if (ms >= 5000) t.unref?.();
    return t;
  };
  try {
    const rpc = {
      am_i_owner: false,
      my_friends: { friends: [{ username: "pal", since: "2026-11-01" }], asked_me: [], i_asked: [], who_may_ask: "anyone", adult: true },
      my_clubs: { clubs: [{ id: 1, name: "Rink Club", role: "skater" }], asked: null },
      my_coaching: { coaches: [], homework: [], cues: [] },
      my_students: [],
      my_blocks: [{ username: "not_nice", avatar_colour: null, at: "2026-11-20T00:00:00Z" }],
      my_ice: { count_me: true, may_count: true, picks: ["p1"], counts: { p2: 4 }, waiting: [{ id: 7, mine: true }, { id: 8, mine: false }] },
      my_ice_moves: [{ rink: "kent", date: "2026-12-24", start: "06:00", end: "07:00", kind: "freestyle", now: null }],
      my_fresh_ice: { held: 1, this_week: 0, days: [], kept: 2 },
      my_inbox: [{ key: "alert:1", kind: "alert" }],
      my_reports: { accounts: [{ username: "not_nice", reason: "unkind", note: null, at: "2026-11-20T00:00:00Z" }], schedule_changes: [] },
      my_skate_extras: { sharpen_alerts: [{ pair: "pair-1", minutes: 900 }], shop_suggestions: [], shop_reports: [] },
      my_rink_sharing: { on: true, adult: true, sharing: [{ username: "pal", colour: null, since: "2026-12-01" }], asked_me: [], i_asked: [], presence: null },
      my_coach_clips: { sent: [{ coach: "coach_c", kind: "skeleton", jump: "waltz" }], notes_got: [], replies: [], notes_written: [] },
      my_coach_videos: { shown_to_you: [{ coach: "coach_c", skill: "pre-free-skate.waltz-jump" }], yours: [] },
      my_here_now: { count: null, counts_today: null, shown_to: { rink: "kent", clubmates: false } },
      my_online_kept: { last_on: "2026-12-22T00:00:00Z", stickers_on_your_pond: [{ sticker: "star", from: "pal" }], stickers_you_left: [] },
      my_extras_kept: { buddy: "fox", time_in_app: { five: 3 } },
      my_toys: { ok: true, holding: "2026-12-28", toys: [{ week: "2026-12-28", giant: false, club: "Rink Club" }] },
      my_pages_opened: { ok: true, pages: { home: "2026-12-24" } },
      my_skater_names: [{ name: "Biscuit", until: "2026-12-22T00:00:00Z", taken_down: false }],
      my_club_life: { fundraiser_times: [{ fundraiser: "Bake sale", shown: "Ina" }] },
    };
    const fake = account({ tables: { profiles: [profileRow("u1")], rink_stamps: [{ user_id: "u1", rink_id: "kent", visits: 2 }] }, rpc });
    const els = await openYouPage(fake);
    await els.download.fire("click");
    const file = JSON.parse(await blobs[0].text());
    for (const k of ["profiles", "practice_sessions", "jump_results", "rink_stamps", "friends", "clubs", "coaching", "students", "blocks", "picks", "double_xp", "extras", "stuffed_animals", "inbox", "reports", "programs", "journal_pages", "skates", "skate_extras", "rink_sharing", "coach_clips"]) assert.ok(k in file, k);
    assert.deepEqual(file.messages, [{ at: "2026-12-22T12:00:00Z", words: "See you there", in: "#general in Rink Club" }], "what you wrote, unlocked (0054)");
    assert.deepEqual(file.skater_names, rpc.my_skater_names, "your skater's past names still kept (0051)");
    assert.deepEqual(file.club_life, rpc.my_club_life, "fundraiser times, hours, orders and reminders (0060)");
    assert.deepEqual(file.here_now, rpc.my_here_now, "who can see you're here, and your count (0050)");
    assert.deepEqual(file.coach_clips, rpc.my_coach_clips, "the jumps sent to a coach, their notes and the replies (0044)");
    assert.deepEqual(file.ice_moved, rpc.my_ice_moves, "starred times that moved (0105)");
    assert.deepEqual(file.rink_sharing, rpc.my_rink_sharing, "whom you share rinks with, and your own \"I am here\" (0036)");
    assert.deepEqual(file.skate_extras, rpc.my_skate_extras, "the sharpening alerts and shops (0034)");
    assert.deepEqual(file.reports, rpc.my_reports, "the reports this skater sent (privacy.html: \"blocks and reports included\")");
    assert.deepEqual(file.friends.friends, [{ username: "pal", since: "2026-11-01" }]);
    assert.deepEqual(file.blocks, rpc.my_blocks);
    assert.deepEqual(file.picks, { count_me: true, picks: ["p1"], my_changes_waiting: [{ id: 7, mine: true }] }, "only this skater's own part of the Ice page");

    /* One part that can't be read: no file, rather than a file that leaves it out. */
    delete rpc.my_clubs;
    await els.download.fire("click");
    assert.equal(blobs.length, 1);
    assert.match(els["leave-msg"].textContent, /couldn't be made/);
  } finally {
    URL.createObjectURL = realUrl.create;
    URL.revokeObjectURL = realUrl.revoke;
    globalThis.setTimeout = realTimeout;
  }
});

/* ---------- Delete my data (0048, account/wipe.js; the owner, 2026-12-22) ---------- */

test("Start fresh: the account's copy goes first, then the phone's; still signed in and in step with the account", async () => {
  freshPhone();
  keepSignIn("u1");
  synced();
  putLog([session("s1")]);
  const at = new Date().toISOString();
  const fake = account({ tables: { profiles: [profileRow("u1")] }, rpc: { am_i_owner: false, start_fresh: () => (assert.deepEqual(logIds(), ["s1"], "the phone is untouched until the account answers"), { ok: true, at }) } });
  const els = await openYouPage(fake);
  await wipeWith(els, "fresh");
  assert.equal(logIds(), null);
  assert.ok(fake.state.session, "still signed in");
  assert.equal(JSON.parse(localStorage.getItem(SYNC)).fresh, at);
  assert.equal(JSON.parse(localStorage.getItem(SYNC)).user, "u1");
  assert.ok(!fake.state.calls.some(([n]) => n === "delete_my_account"));
  assert.equal(els["wipe-code"].value, "", "the code isn't left in the box");
});

test("Delete my data: a refusal, no signal, a wrong word or a wrong code deletes nothing", async () => {
  for (const [rpc, change, why] of [
    [{ start_fresh: { ok: false, why: "You started fresh less than an hour ago." } }, null, /less than an hour/],
    [{}, null, /can't tell if it was deleted/],
    [{ start_fresh: { ok: true, at: "2026-12-22T00:00:00Z" } }, (els) => (els["wipe-word"].value = "no"), /Type delete/],
    [{ start_fresh: { ok: true, at: "2026-12-22T00:00:00Z" } }, (els) => (els["wipe-code"].value = "12"), /6 digit/],
  ]) {
    freshPhone();
    keepSignIn("u1");
    synced();
    putLog([session("s1")]);
    const fake = account({ tables: { profiles: [profileRow("u1")] }, rpc: { am_i_owner: false, ...rpc } });
    const els = await openYouPage(fake);
    if (change) {
      await els.openWipe.fire("click");
      await els.fresh.fire("change");
      await els["wipe-next"].fire("click");
      await tick(20);
      els["wipe-word"].value = "delete";
      els["wipe-code"].value = "123456";
      change(els);
      await els["wipe-go"].fire("click");
      await tick(20);
      assert.ok(!fake.state.calls.some(([n]) => n === "start_fresh"));
    } else await wipeWith(els, "fresh");
    assert.match(els["wipe-msg"].textContent, why);
    assert.deepEqual(logIds(), ["s1"]);
  }
});

test("Delete my data with no one signed in clears the phone, asks no code and calls no account", async () => {
  freshPhone();
  putLog([session("s1")]);
  const fake = account({});
  fake.state.session = null;
  const els = await openYouPage(fake);
  assert.equal(els["phone-data"].hidden, false);
  await wipeWith(els, null);
  assert.equal(els["wipe-code-field"].hidden, true);
  assert.equal(logIds(), null);
  assert.ok(!fake.state.calls.some(([n]) => /fresh|delete/.test(n)));
});

test("after Start fresh on one phone, another clears its older copy, keeps what's newer, and sends nothing old back", async () => {
  freshPhone();
  keepSignIn("u1");
  synced("u1", "2026-12-02T00:00:00.000Z");
  putLog([session("old"), session("new", { date: "2026-12-11", savedAt: "2026-12-11T20:00:00.000Z" })]);
  const stamps = { user: "u1", at: { aches: "2026-12-01T00:00:00.000Z", punch: "2026-12-11T00:00:00.000Z" } };
  localStorage.setItem("skatelodge.stamps.v1", JSON.stringify(stamps));
  localStorage.setItem("skatelodge.aches.v1", JSON.stringify({ schema: 1, aches: [], rest: ["2026-12-01"] }));
  localStorage.setItem("skatelodge.look.v1", "aurora");
  const list = [{ id: 1, syncId: "j-old", savedAt: "2026-12-01T20:00:00.000Z", sentTo: "u1" }];
  const store = { ...jumpsStore(list), deleteJump: async (id) => list.splice(list.findIndex((j) => j.id === id), 1) };
  const fake = account({ tables: { profiles: [profileRow("u1")], fresh_starts: [{ user_id: "u1", at: "2026-12-10T00:00:00.000Z" }] } });
  const pages = { all: async () => [], remove: async () => {}, prune: async () => {}, update: async () => {} };
  const r = await sync.syncNow(fake, { jumpsStore: store, journalStore: pages });
  assert.equal(r.fresh, true);
  assert.deepEqual(logIds(), ["new"]);
  assert.deepEqual(fake.tables.practice_sessions.map((x) => x.id), ["new"]);
  assert.equal(list.length, 0);
  assert.equal((fake.tables.aches || []).length, 0, "old aches never go back up");
  assert.equal(localStorage.getItem("skatelodge.look.v1"), "aurora");
  const again = await sync.syncNow(fake, { jumpsStore: store, journalStore: pages });
  assert.equal(again.fresh, undefined, "once is enough");
  assert.deepEqual(logIds(), ["new"]);
});

test("another account's Start fresh never clears a log that isn't its own", async () => {
  freshPhone();
  keepSignIn("u1");
  synced("someone-else");
  putLog([session("theirs")]);
  const fake = account({ tables: { profiles: [profileRow("u1")], fresh_starts: [{ user_id: "u1", at: "2026-12-10T00:00:00.000Z" }] } });
  assert.equal((await sync.syncNow(fake, { jumpsStore: jumpsStore() })).ask, true);
  assert.deepEqual(logIds(), ["theirs"]);
});

/* The separate review of 2026-12-22: what another phone does when the skater started fresh. */
const FRESH = "2026-12-10T20:00:00.000Z", BEFORE = "2026-12-05T20:00:00.000Z", SINCE = "2026-12-11T20:00:00.000Z";
const phoneB = (extra = {}) => {
  freshPhone();
  keepSignIn("u1");
  synced("u1", "2026-12-06T00:00:00.000Z");
  const store = new Map();
  return {
    pages: { store, all: async () => [...store.values()], remove: async (id) => store.delete(id), prune: async (ids) => store.forEach((v, k) => ids.has(v.program) || store.delete(k)), update: async (id, f) => { const n = f(store.get(id) || null); if (n === null) store.delete(id); else if (n) store.set(id, n); return n; } },
    fake: account({ tables: { profiles: [profileRow("u1")], fresh_starts: [{ user_id: "u1", at: FRESH }] }, ...extra }),
  };
};
const stampTimes = (at) => localStorage.setItem("skatelodge.stamps.v1", JSON.stringify({ user: "u1", at }));
const program = (id, extra = {}) => ({ id, name: id, kind: "free", lengthSec: 120, event: "", eventDate: "", path: [], elements: [], moments: [], runs: [], updated: BEFORE, acct: "u1", ...extra });

test("Start fresh elsewhere: an old program with a new page or run-through here stays, with neither lost; an untouched one goes", async () => {
  const { fake, pages } = phoneB();
  localStorage.setItem("skatelodge.programs.v1", JSON.stringify({ schema: 1, programs: [
    program("pr-page"), program("pr-run", { runs: [["2026-12-11", 1, 0, 0], ["2026-12-01", 2, 0, 0]] }), program("pr-idle", { runs: [["2026-12-01", 3, 0, 0]] }),
  ] }));
  pages.store.set("pr-page|2026-12-11", { id: "pr-page|2026-12-11", program: "pr-page", day: "2026-12-11", feel: null, marks: [], words: "new", next: "", updated: SINCE, acct: null, session: null });
  pages.store.set("pr-page|2026-12-01", { id: "pr-page|2026-12-01", program: "pr-page", day: "2026-12-01", feel: null, marks: [], words: "old", next: "", updated: BEFORE, acct: "u1", session: null });
  await sync.syncNow(fake, { jumpsStore: jumpsStore(), journalStore: pages });
  assert.deepEqual([...pages.store.values()].map((x) => x.words), ["new"]);
  assert.deepEqual(fake.tables.programs.map((x) => x.id).sort(), ["pr-page", "pr-run"]);
  assert.deepEqual(fake.tables.programs.find((x) => x.id === "pr-run").runs, [["2026-12-11", 1, 0, 0]], "older run-throughs are gone");
  assert.ok(fake.tables.programs.every((x) => x.updated_at >= FRESH), "with a time the account takes");
});

test("Start fresh elsewhere: one new sore spot doesn't bring the old ones back", async () => {
  const { fake, pages } = phoneB();
  const { addAche, emptyAches, SPOTS } = await import("../public/js/practice/aches.js");
  const both = ["2026-12-01", "2026-12-11"].reduce((d, date) => addAche(d, { date, spot: SPOTS[0][0], side: "left", session: null }), emptyAches());
  localStorage.setItem("skatelodge.aches.v1", JSON.stringify({ ...both, rest: ["2026-12-02", "2026-12-20"] }));
  stampTimes({ aches: SINCE });
  await sync.syncNow(fake, { jumpsStore: jumpsStore(), journalStore: pages });
  assert.deepEqual(fake.tables.aches[0].aches.map((a) => a.date), ["2026-12-11"]);
  assert.deepEqual(fake.tables.aches[0].rest, ["2026-12-20"]);
});

test("Start fresh elsewhere: an old plan goes even with something else unsent, and the page is told; a new plan stays", async () => {
  for (const [planAt, stays] of [[BEFORE, false], [SINCE, true], [undefined, false]]) {
    const { fake, pages } = phoneB();
    localStorage.setItem(PRACTICE, JSON.stringify({ schema: 1, plan: { bookedMin: 60, items: [{ skillId: "waltz-jump", target: null }] }, sessions: [] }));
    localStorage.setItem("skatelodge.waiting.v1", JSON.stringify({ at: SINCE }));
    stampTimes(planAt ? { plan: planAt } : {});
    const r = await sync.syncNow(fake, { jumpsStore: jumpsStore(), journalStore: pages });
    assert.equal((fake.tables.practice_plans || []).length, stays ? 1 : 0, String(planAt));
    if (!stays) assert.ok(r.down > 0, "an open Practice page reads the log again");
  }
});

test("Start fresh elsewhere: a phone ten minutes slow keeps what's new and the account takes it", async () => {
  const slow = 10 * 60e3, { fake, pages } = phoneB({ rpc: { server_now: () => new Date(Date.now() + slow).toISOString() } });
  const at = (min) => new Date(Date.parse(FRESH) - slow + min * 60e3).toISOString(); // minutes after it, by the slow clock
  putLog([session("before", { date: "2026-12-10", savedAt: at(-5) }), session("after", { date: "2026-12-10", savedAt: at(3) })]);
  await sync.syncNow(fake, { jumpsStore: jumpsStore(), journalStore: pages });
  assert.deepEqual(logIds(), ["after"]);
  assert.deepEqual(fake.tables.practice_sessions.map((x) => [x.id, x.saved_at]), [["after", FRESH]]);
});

test("moving a log in after a fresh start: what's older stays on the phone and is counted, never lost", async () => {
  const { fake, pages } = phoneB();
  localStorage.removeItem(SYNC);
  putLog([session("older", { date: "2026-12-05", savedAt: BEFORE }), session("newer", { date: "2026-12-11", savedAt: SINCE })]);
  const r = await sync.syncNow(fake, { firstTime: true, jumpsStore: jumpsStore(), journalStore: pages });
  assert.equal(r.before, 1);
  assert.deepEqual(logIds().sort(), ["newer", "older"]);
  assert.deepEqual(fake.tables.practice_sessions.map((x) => x.id), ["newer"]);
  await sync.syncNow(fake, { jumpsStore: jumpsStore(), journalStore: pages });
  assert.deepEqual(logIds().sort(), ["newer", "older"], "nor at the next sync");
});

test("Start fresh with something the phone wouldn't let go of: the next sync clears it", () => {
  freshPhone();
  sync.startedFresh("u1", FRESH, ["journal"]);
  assert.equal(JSON.parse(localStorage.getItem(SYNC)).fresh, undefined);
  sync.startedFresh("u1", FRESH, []);
  assert.equal(JSON.parse(localStorage.getItem(SYNC)).fresh, FRESH);
});

/* ---------- sweep 4 (SWEEP4.md, 2026-12-25): setting up two-step sign-in ---------- */

test("Two-step setup: Try again fetches a missing key, and a page the phone reloaded shows the same key", async () => {
  net.online = true;
  freshPhone();
  keepSignIn("u1", "aal1");
  const h = account({ aal: "aal1" });
  let made = 0, dropped = 0, up = false;
  h.auth.mfa.getAuthenticatorAssuranceLevel = async () => ({ data: { currentLevel: "aal1", nextLevel: "aal1" }, error: null });
  h.auth.mfa.listFactors = async () => ({ data: { all: made ? [{ id: `f${made}`, status: "unverified" }] : [], totp: [] }, error: null });
  h.auth.mfa.unenroll = async () => (dropped++, {});
  h.auth.mfa.enroll = async () => (up ? { data: { id: `f${++made}`, totp: { uri: "otpauth://totp/x", qr_code: "<svg></svg>", secret: `ABCD000${made}` } }, error: null } : { data: null, error: { name: "AuthApiError", status: 429 } });
  let e = await openYouPage(h);
  assert.match(e["setup-msg"].textContent, /Nothing you typed is wrong/);
  assert.equal(e["setup-go"].textContent, "Try again");
  assert.equal(e["setup-code"].disabled, true, "nothing to type yet, so the browser doesn't stop the button");
  up = true;
  await e["form-setup"].fire("submit");
  await tick(40);
  assert.equal(e["setup-secret"].textContent, "ABCD 0001");
  assert.equal(e["setup-go"].textContent, "Turn it on");
  assert.equal(e["setup-code"].disabled, false);
  e = await openYouPage(h);
  assert.equal(e["setup-secret"].textContent, "ABCD 0001", "the key already in the authenticator");
  assert.deepEqual([made, dropped], [1, 0]);
  sessionStorage.removeItem("skatelodge.setup");
  e = await openYouPage(h);
  assert.equal(e["setup-secret"].textContent, "ABCD 0002");
  assert.match(e["setup-msg"].textContent, /This is a new key/);
});
