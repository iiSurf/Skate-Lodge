/* Two made-up devices and a made-up account, with the app's real syncing between them (night-sync.test.js). Each device has its own
   storage and its own clock, which may be wrong; the account refuses, drops the signal or pauses when a test says so. */
import * as S from "../public/js/account/sync.js";
import * as R from "../public/js/account/records.js";
import * as W from "../public/js/account/waiting.js";
import * as St from "../public/js/account/stamps.js";
import * as L from "../public/js/practice/log.js";
import * as P from "../public/js/program/plan.js";
import * as J from "../public/js/journal/model.js";
export { R, W, St, L, P, J };

const Real = Date;
let off = 0;
export const clock = { t: Real.UTC(2026, 11, 20, 18), adv(n) { this.t += n; } };
export const MIN = 60000;
globalThis.Date = class extends Real {
  constructor(...a) { a.length ? super(...a) : super(clock.t + off); }
  static now() { return clock.t + off; }
};
globalThis.dispatchEvent = () => true;
globalThis.addEventListener ??= () => {};
const jwt = `x.${Buffer.from(JSON.stringify({ aal: "aal2" })).toString("base64url")}.y`;

/* localStorage: its keys can be listed as a browser's can. */
function shelf() {
  const m = new Map(), t = {
    getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k), key: (i) => [...m.keys()][i] ?? null,
  };
  return new Proxy(t, {
    ownKeys: () => [...m.keys(), ...Object.keys(t)],
    getOwnPropertyDescriptor: (_, k) => (m.has(k) ? { enumerable: true, configurable: true, value: m.get(k) } : Object.getOwnPropertyDescriptor(t, k)),
    get: (_, k) => (k === "length" ? m.size : t[k]),
  });
}

export class Account {
  constructor() {
    this.tables = { profiles: [{ id: "u1", created_at: "2026-01-01T00:00:00Z", closed_at: null }] };
    this.paused = false;
    this.fail = () => false; // (table, op) => true: no signal
    this.lost = () => false; // (table, op) => true: it was done, but the answer never came
    this.before = async () => {}; // (table, op): something happens just before the account answers
  }
  /* As the row rules do: a paused account's lists are empty, with no error, and it takes nothing. */
  rows(t) { return this.paused && t !== "profiles" ? [] : (this.tables[t] ||= []); }
  run(t, q) {
    const mine = (r) => (r.user_id === undefined || r.user_id === "u1") && q.f.every((f) => f(r)), rows = this.rows(t), gone = (name, key, ids) => (this.tables[name] = (this.tables[name] || []).filter((r) => !ids.has(r[key])));
    if (q.op === "delete") {
      const ids = new Set(rows.filter(mine).map((r) => r.id));
      if (!this.paused) this.tables[t] = rows.filter((r) => !mine(r));
      if (t === "practice_sessions") gone("practice_entries", "session_id", ids);
      if (t === "programs") gone("journal_pages", "program_id", ids);
      return { data: null, error: null };
    }
    if (q.op === "update") return rows.filter(mine).forEach((r) => Object.assign(r, structuredClone(q.p))), { data: null, error: null };
    if (q.op === "upsert") {
      if (this.paused) return { data: null, error: { code: "42501", message: "row-level security" } };
      const keys = (q.o?.onConflict || "user_id").split(","), out = [], parent = { practice_entries: ["practice_sessions", "session_id"], journal_pages: ["programs", "program_id"] }[t];
      for (const p of [].concat(q.p)) {
        const row = structuredClone(p);
        if (parent && !(this.tables[parent[0]] || []).some((r) => r.id === row[parent[1]])) return { data: null, error: { code: "23503", message: "nothing to belong to" } };
        /* Never more than five minutes ahead of the account's own clock (0028). */
        if (row.updated_at && Real.parse(row.updated_at) > clock.t + 5 * MIN) row.updated_at = new Real(clock.t + 5 * MIN).toISOString();
        const i = rows.findIndex((r) => keys.every((k) => r[k] === row[k]));
        i < 0 ? rows.push(row) : (rows[i] = { ...rows[i], ...row });
        out.push(row);
      }
      return { data: out, error: null };
    }
    let list = rows.filter(mine).sort((a, b) => q.by.reduce((n, c) => n || (a[c] < b[c] ? -1 : a[c] > b[c] ? 1 : 0), 0));
    if (q.range) list = list.slice(q.range[0], q.range[1] + 1);
    return { data: q.one ? list[0] ?? null : list, error: null };
  }
  client() {
    const from = (t) => {
      const q = { op: "select", f: [], by: [], range: null, one: false }, b = {}, set = (fn) => (...a) => (fn(...a), b);
      return Object.assign(b, {
        select: set(() => {}), order: set((c) => q.by.push(c)), range: set((a, z) => (q.range = [a, z])), eq: set((c, v) => q.f.push((r) => r[c] === v)), in: set((c, l) => q.f.push((r) => l.includes(r[c]))),
        gte: set((c, v) => q.f.push((r) => r[c] >= v)), maybeSingle: set(() => (q.one = true)), single: set(() => (q.one = true)), delete: set(() => (q.op = "delete")),
        upsert: set((p, o) => Object.assign(q, { op: "upsert", p, o })), update: set((p) => Object.assign(q, { op: "update", p })),
        then: (yes, no) => (async () => {
          await this.before(t, q.op);
          if (this.lost(t, q.op)) return this.run(t, q), { data: null, error: { message: "Failed to fetch", code: "" } };
          return this.fail(t, q.op) ? { data: null, error: { message: "Failed to fetch", code: "" } } : structuredClone(this.run(t, q));
        })().then(yes, no),
      });
    };
    const rpc = async (n) => ({ data: n === "account_ready" ? !this.paused : n === "server_now" ? new Real(clock.t).toISOString() : null, error: null });
    return { from, rpc, auth: { getUser: async () => ({ data: { user: { id: "u1", created_at: "2026-01-01T00:00:00Z" } } }) } };
  }
}

export class Device {
  constructor(account, wrong = 0) {
    Object.assign(this, { account, wrong, ls: shelf(), pages: new Map() });
    this.ls.setItem("sb-abc-auth-token", JSON.stringify({ access_token: jwt, user: { id: "u1" } }));
    const pages = this.pages;
    this.jumps = { listJumps: async () => [], saveJump: async () => 1, putJump: async () => true, deleteJump: async () => null };
    this.journal = {
      all: async () => [...pages.values()].map(J.cleanPage), get: async (id) => pages.get(id) || null, remove: async (id) => pages.delete(id), count: async () => pages.size,
      update: async (id, fn) => {
        const n = fn(J.cleanPage(pages.get(id)));
        n === null ? pages.delete(id) : n !== undefined && pages.set(id, J.cleanPage(n));
        return n;
      },
      prune: async (keep) => { for (const [id, p] of pages) if (!keep.has(p.program)) pages.delete(id); },
    };
  }
  on(fn) {
    globalThis.localStorage = this.ls;
    off = this.wrong;
    return fn();
  }
  sync(o = {}) { return this.on(() => S.syncNow(this.account.client(), { jumpsStore: this.jumps, journalStore: this.journal, ...o })); }
  log() { return L.cleanLog(JSON.parse(this.ls.getItem("skatelodge.practice.v1") || "null")); }
  setLog(l) { this.on(() => (this.ls.setItem("skatelodge.practice.v1", JSON.stringify(L.cleanLog(l))), W.noteChange())); }
  programs() { return R.readPrograms(this.ls).map((p) => p.id); }
  addProgram(id) {
    this.on(() => {
      const p = P.cleanProgram({ id, name: id, lengthSec: 100, updated: new Date().toISOString() });
      this.ls.setItem(R.PROGRAMS_KEY, JSON.stringify({ schema: 1, programs: [...R.readPrograms(this.ls), p] }));
      W.noteChange();
    });
  }
  changeProgram(id, name) {
    this.on(() => {
      this.ls.setItem(R.PROGRAMS_KEY, JSON.stringify({ schema: 1, programs: R.readPrograms(this.ls).map((p) => (p.id === id ? { ...p, name, updated: St.later(p.updated) } : p)) }));
      W.noteChange();
    });
  }
  dropProgram(id) {
    this.on(() => {
      this.ls.setItem(R.PROGRAMS_KEY, JSON.stringify({ schema: 1, programs: R.readPrograms(this.ls).filter((p) => p.id !== id) }));
      W.noteChange({ program: id, user: "u1" });
    });
  }
  write(program, day, words) {
    this.on(() => {
      const p = J.cleanPage({ program, day, words, updated: new Date().toISOString() });
      this.pages.set(p.id, p);
      W.noteChange();
    });
  }
  tearOut(id) { this.on(() => (this.pages.delete(id), W.noteChange({ page: id, user: "u1" }))); }
}
/* Two devices signed in to one account, both synced once. */
export async function pair(wrongA = 0, wrongB = 0) {
  clock.t = Real.UTC(2026, 11, 20, 18);
  const account = new Account(), a = new Device(account, wrongA), b = new Device(account, wrongB);
  await a.sync({ firstTime: true });
  await b.sync({ firstTime: true });
  clock.adv(MIN);
  return { account, a, b };
}
