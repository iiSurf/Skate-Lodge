/* Audit 05: accounts, the age question, sync and moving in, signing out and clearing this phone (BUILD.md phase 3,
   SECURITY.md sections 2 and 12). Tests whose names start with "BUG:" are expected to FAIL against the current code. */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/* A phone's storage, enough for the account code. */
function memoryStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
    _map: m,
  };
}
globalThis.localStorage = memoryStorage();

const { bornFrom, thirteen } = await import("../public/js/account/age.js");
const { sessionRow, jumpRow, syncNow } = await import("../public/js/account/sync.js");
const { PHONE_KEYS, signOutAndClear } = await import("../public/js/account/clear.js");
const { moveInStep } = await import("../public/js/account/movein.js");

/* ---------- the age question: month and year, the edges ---------- */

test("age: the month of the 13th birthday is not yet, the month after is, across a year's turn", () => {
  const jan = new Date(2027, 0, 1); // 1 January 2027
  assert.equal(thirteen({ y: 2013, m: 12 }, jan), true, "born December 2013: 13 from January 2027");
  assert.equal(thirteen({ y: 2014, m: 1 }, jan), false, "born January 2014: the birthday month itself is not yet");
  const dec31 = new Date(2026, 11, 31, 23, 59);
  assert.equal(thirteen({ y: 2013, m: 12 }, dec31), false, "still December: not yet");
  assert.deepEqual(bornFrom("12", "2026", dec31), { y: 2026, m: 12 }, "this month is not in the future");
  assert.equal(bornFrom("1", "2027", dec31), null, "next month is");
  assert.equal(bornFrom("1", " 2000 ", dec31)?.y, 2000, "spaces around the year are fine");
  assert.equal(bornFrom("1", "02000", dec31), null, "five digits are not a year");
});

/* ---------- sync: only the allowlist, never the clip ---------- */

test("sync rows carry only the allowlisted columns; a jump row has nothing about a clip or the phone's own id", () => {
  const s = { id: "s1", date: "2026-12-01", minutes: 30, note: "", savedAt: "2026-12-01T10:00:00.000Z", rink: null, entries: [], extra: "x", clip: "blob" };
  assert.deepEqual(Object.keys(sessionRow(s, null)).sort(), ["before_account", "date", "id", "minutes", "note", "rink_id", "rink_name", "saved_at"]);
  assert.equal(sessionRow(s, null).before_account, false, "no account time known: not marked");
  const j = { id: 3, syncId: "u-1", jump: "waltz", level: 1, tried: 0.5, outcome: "landed", savedAt: "2026-12-01T10:00:00.000Z", when: "2026-12-01T09:00", hasClip: true, clip: new Uint8Array(4), file: "a.mov", measured: {} };
  const row = jumpRow(j, "2026-11-01T00:00:00Z");
  for (const k of ["clip", "file", "hasClip"]) assert.ok(!(k in row), k);
  assert.equal(row.id, "u-1", "the lasting id, not the phone's own number");
});

/* A stand-in for Supabase that enforces the database's own checks on the synced tables (0003, 0004), and records what
   reached the account. */
function fakeAccount({ user = "u1" } = {}) {
  const sent = { practice_sessions: [], jump_results: [] };
  const validDay = (d) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
    const [y, m, dd] = d.split("-").map(Number);
    const t = new Date(Date.UTC(y, m - 1, dd));
    return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === dd;
  };
  const inRange = (iso) => iso == null || (iso >= "2000-01-01" && iso <= "2100-01-01");
  const check = {
    practice_sessions: (r) => validDay(r.date) && r.date > "2000-01-01" && r.date < "2100-01-01" && inRange(r.saved_at),
    jump_results: (r) => inRange(r.filmed_at) && inRange(r.saved_at),
  };
  const result = (data, error = null) => ({ data, error });
  function query(table) {
    let op = "select", payload = null;
    const q = {
      select() { return q; }, eq() { return q; }, in() { return q; }, gte() { return q; }, order() { return q; },
      delete() { op = "delete"; return q; },
      upsert(row) { op = "upsert"; payload = row; return q; },
      range() { op = "ids"; return q; },
      single() { op = "single"; return q; },
      maybeSingle() { op = "maybe"; return q; },
      then(resolve, reject) {
        let r;
        if (op === "upsert") {
          const rows = Array.isArray(payload) ? payload : [payload];
          const bad = check[table] && rows.find((x) => !check[table](x));
          if (bad) r = result(null, { message: `new row for relation "${table}" violates check constraint` });
          else {
            if (sent[table]) sent[table].push(...rows.map((x) => x.id));
            r = result(null);
          }
        } else if (op === "single") r = result({ created_at: "2026-11-01T00:00:00+00:00" });
        else if (op === "ids") r = result([]);
        else r = result(op === "maybe" ? null : []);
        return Promise.resolve(r).then(resolve, reject);
      },
    };
    return q;
  }
  return { sent, sb: { auth: { getUser: async () => ({ data: { user: { id: user, created_at: "2026-11-01T00:00:00Z" } } }) }, from: query } };
}

function phoneWith(sessions) {
  globalThis.localStorage = memoryStorage({ "skatelodge.practice.v1": JSON.stringify({ schema: 1, plan: { bookedMin: 60, items: [] }, sessions }) });
}
const jumpsStoreOf = (jumps) => ({ listJumps: async () => jumps.map((j) => ({ ...j })), saveJump: async () => 1, putJump: async () => true });
const jump = (over = {}) => ({ id: 1, syncId: "j-good", jump: "salchow", level: 1, tried: 1, outcome: "landed", note: "", savedAt: "2026-12-03T20:00:00.000Z", when: "2026-12-03T12:00", measured: {}, ...over });

test("sync: with ordinary rows, everything on the phone reaches the account and the sync is remembered", async () => {
  phoneWith([{ id: "good", date: "2026-12-03", minutes: 30, savedAt: "2026-12-03T10:00:00.000Z", entries: [] }]);
  const { sb, sent } = fakeAccount();
  const r = await syncNow(sb, { firstTime: true, jumpsStore: jumpsStoreOf([jump()]) });
  assert.deepEqual(sent.practice_sessions, ["good"]);
  assert.deepEqual(sent.jump_results, ["j-good"]);
  assert.equal(r.up, 2);
  assert.equal(JSON.parse(localStorage.getItem("skatelodge.sync.v1")).user, "u1");
});

test("BUG: one session dated before 2000 (the date box has no min) stops every sync, so later sessions and jumps never reach the account", async () => {
  /* practice.html's <input type="date" id="log-date"> has no min or max, and cleanLog accepts any YYYY-MM-DD, but the
     database refuses date <= 2000-01-01 (0003) and the sync throws on the first refusal. */
  phoneWith([
    { id: "typo", date: "1999-12-04", minutes: 30, savedAt: "2026-12-02T10:00:00.000Z", entries: [] },
    { id: "good", date: "2026-12-03", minutes: 30, savedAt: "2026-12-03T10:00:00.000Z", entries: [] },
  ]);
  const { sb, sent } = fakeAccount();
  let err = null;
  try {
    await syncNow(sb, { firstTime: true, jumpsStore: jumpsStoreOf([jump()]) });
  } catch (e) {
    err = e;
  }
  assert.deepEqual(
    { sessions: sent.practice_sessions, jumps: sent.jump_results, remembered: localStorage.getItem("skatelodge.sync.v1") !== null },
    { sessions: ["good"], jumps: ["j-good"], remembered: true },
    `one row the database refuses must not stop the rest (sync threw: ${err && err.message})`,
  );
});

test("BUG: a clip whose file date is from a camera with an unset clock (1980) stops every sync for good", async () => {
  /* jumplab.js falls back to file.lastModified with no range check, and its own "when" check takes any 4-digit year;
     jumpRow sends it as filmed_at, which the database refuses before 2000 (0004). The move-in never completes, so the
     phone keeps asking and nothing after that jump is ever sent. */
  phoneWith([]);
  const { sb, sent } = fakeAccount();
  let err = null;
  try {
    await syncNow(sb, { firstTime: true, jumpsStore: jumpsStoreOf([jump({ id: 1, syncId: "j-old", when: "1980-01-01T00:00", savedAt: "2026-12-03T21:00:00.000Z" }), jump({ id: 2, syncId: "j-good" })]) });
  } catch (e) {
    err = e;
  }
  assert.deepEqual(
    { jumps: sent.jump_results.filter((x) => x === "j-good"), remembered: localStorage.getItem("skatelodge.sync.v1") !== null },
    { jumps: ["j-good"], remembered: true },
    `a filmed_at the database refuses stopped the whole sync (${err && err.message})`,
  );
});

/* ---------- moving in ---------- */

test("moving in: a phone last synced with another account is always asked about, with a warning", () => {
  const storage = memoryStorage();
  assert.deepEqual(moveInStep({ user: "b", lastUser: "a", counts: { sessions: 1 } }, storage), { step: "ask", warn: true });
  assert.deepEqual(moveInStep({ user: "b", lastUser: null, counts: { sessions: 0, jumps: 0, plan: 0 } }, storage), { step: "sync" });
});

/* ---------- sign out and clear this phone ---------- */

test("clearing this phone removes every key the account code itself keeps per account", async () => {
  for (const k of ["skatelodge.practice.v1", "skatelodge.sync.v1", "skatelodge.waiting.v1", "skatelodge.movein.no", "skatelodge.movein.ask", "skatelodge.lastRink.v1"]) {
    assert.ok(PHONE_KEYS.includes(k), k);
  }
  const storage = memoryStorage(Object.fromEntries(PHONE_KEYS.map((k) => [k, "x"])));
  const r = await signOutAndClear({ signOut: async () => {}, signedIn: async () => false, storage, deleteJumps: async () => {} });
  assert.deepEqual(r, { signedOut: true, left: [] });
  assert.equal(storage.length, 0);
});

/* ---------- copy ---------- */

test("BUG: the privacy page names the age groups the same way everywhere (13 to 17, since 0011)", () => {
  const page = readFileSync(new URL("../public/privacy.html", import.meta.url), "utf8");
  assert.match(page, /13 to 17, or 18 and over/, "the 'Who it's for' section says 13 to 17");
  assert.ok(!/14 to 17/.test(page), "privacy.html still says \"your age answer (14 to 17, or 18 and over)\" under \"With an account\"");
});
