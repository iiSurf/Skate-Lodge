/* The program journal (design/program-journal.html, approved 2026-12-12): what a page may hold, the sync with the
   account both ways, deletions, signing out, and the account's own rules (0033). Made-up programs and words only. */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as J from "../public/js/journal/model.js";
import { journalPlan, settlePage, syncJournal, pageRow, pageFromRow } from "../public/js/journal/sync.js";
import { moveInWhat } from "../public/js/account/movein.js";
import { signOutAndClear, clearWords } from "../public/js/account/clear.js";
import { noteChange, readWaiting, settle } from "../public/js/account/waiting.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const page = (o = {}) => J.cleanPage({ program: "p-1", day: "2026-12-12", feel: 4, marks: { "e-1": "good" }, words: "Toe loop felt calm.", next: "", updated: "2026-12-12T20:00:00.000Z", ...o });

/* ---------- what a page may hold ---------- */

test("a page keeps only what the journal makes, cleaned as the account checks it", () => {
  const p = J.cleanPage({
    program: "p-1", day: "2026-12-12", feel: 9, marks: { "e-1": "good", "e-2": "great", "bad id": "good", "e-3": "shaky", "e-4": "not" },
    words: "line one\r\nline two\ttabbed\u0007bell", next: "  wait\nfor the cello  ", updated: "2026-12-12T20:00:00Z", acct: "u1", extra: "dropped",
  });
  assert.deepEqual(p, {
    id: "p-1|2026-12-12", program: "p-1", day: "2026-12-12", feel: 0, marks: { "e-1": "good", "e-3": "shaky", "e-4": "not" },
    words: "line one\nline two\ttabbedbell", next: "wait for the cello", updated: "2026-12-12T20:00:00.000Z", acct: "u1",
  });
  assert.equal(J.cleanPage({ program: "p 1", day: "2026-12-12" }), null, "a program id the account wouldn't take");
  assert.equal(J.cleanPage({ program: "p-1", day: "2026-02-30" }), null, "a day that doesn't exist");
  assert.equal(J.cleanPage({ program: "p-1", day: "1999-12-31" }), null, "a day before 2000");
  assert.equal(J.cleanPage({ program: "p-1", day: "2026-12-12T06:00" }), null, "a time of day");
  assert.equal(J.cleanPage(null), null);
});

test("words stop at 2,000 characters as the account counts them, never cutting an emoji in half", () => {
  const w = J.cleanWords("⛸".repeat(2001));
  assert.equal(Array.from(w).length, 2000);
  assert.equal(J.cleanWords("a".repeat(1999) + "⛸⛸"), "a".repeat(1999) + "⛸");
  assert.equal(Array.from(J.cleanNext("x".repeat(200))).length, 120);
  /* Pasted control characters past ASCII (U+0085, U+009F) would make the account refuse the page forever. */
  assert.equal(J.cleanNext("Wait\u0085for\u009fthe\u2028cello"), "Wait for the cello");
  assert.equal(J.cleanWords("a\u0085b"), "a\u0085b", "the words' own rule allows them, as the account does");
  const marks = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`e-${i}`, "good"]));
  assert.equal(Object.keys(J.cleanMarks(marks)).length, 30, "at most 30 marks, a program's most elements");
});

test("an empty page is one with nothing answered and nothing written", () => {
  assert.equal(J.isEmpty(page({ feel: 0, marks: {}, words: "  \n ", next: "" })), true);
  assert.equal(J.isEmpty(page({ feel: 0, marks: {}, words: "", next: "Breathe" })), false);
  assert.equal(J.isEmpty(page({ feel: 1, marks: {}, words: "" })), false);
});

test("the note to next time is the newest one, and one element's history reads oldest first", () => {
  const pages = [
    page({ day: "2026-12-05", next: "Free leg back.", marks: { "e-5": "good" } }),
    page({ day: "2026-12-09", next: "", marks: { "e-5": "shaky" } }),
    page({ day: "2026-12-12", next: "Wait for the cello.", marks: { "e-5": "shaky" }, words: "Rushed the salchow again. The toe loop was right on the music.\nSalchow two-footed." }),
    page({ program: "p-2", day: "2026-12-13", next: "Another program's note." }),
  ];
  assert.deepEqual(J.lastNote(pages, "p-1"), { next: "Wait for the cello.", day: "2026-12-12" });
  assert.equal(J.lastNotes(pages).get("p-2").next, "Another program's note.");
  assert.deepEqual(J.history(pages, "p-1", "e-5"), { days: [{ day: "2026-12-05", mark: "good" }, { day: "2026-12-09", mark: "shaky" }, { day: "2026-12-12", mark: "shaky" }], good: 1 });
  assert.deepEqual(J.history(pages, "p-1", "e-5", 2).days.map((d) => d.day), ["2026-12-09", "2026-12-12"], "the last few, still oldest first");
  assert.deepEqual(J.linesAbout(pages, "p-1", "Salchow").map((x) => x.line), ["Rushed the salchow again.", "Salchow two-footed."]);
  assert.deepEqual(J.linesAbout(pages, "p-1", "free leg", { field: "next" }), [{ day: "2026-12-05", line: "Free leg back." }]);
  assert.deepEqual(J.linesAbout(pages, "p-1", "a"), [], "too short a name finds nothing");
});

test("the line after saving: tough after a low face, a win for an element's first good, any day otherwise", () => {
  const before = [page({ day: "2026-12-01", marks: { "e-1": "shaky" } })];
  assert.equal(J.cheerFor(page({ feel: 2 }), before), "tough");
  assert.equal(J.cheerFor(page({ feel: 4, marks: { "e-1": "good" } }), before), "win");
  assert.equal(J.cheerFor(page({ feel: 4, marks: { "e-1": "good" } }), [page({ day: "2026-12-01", marks: { "e-1": "good" } })]), "any");
  assert.equal(J.cheerFor(page({ feel: 4, marks: { "e-1": "good" } }), []), "any", "a first page has nothing to beat");
});

test("a day's run-throughs from the music room, in words", () => {
  const runs = [["2026-12-12", 1, 2, 1], ["2026-12-11", 0, 0, 0]];
  assert.deepEqual(J.runsOn(runs, "2026-12-12"), { clean: 1, mostly: 2, stopped: 1, all: 4 });
  assert.equal(J.runsWords(J.runsOn(runs, "2026-12-12")), "4 runs · 1 clean, 2 mostly clean, 1 stopped partway");
  assert.equal(J.runsOn(runs, "2026-12-10"), null);
  assert.equal(J.runsWords(J.runsOn(runs, "2026-12-11")), "");
});

test("days in words are the calendar day, whatever the phone's time zone", () => {
  assert.equal(J.longDay("2026-12-12"), "Saturday, December 12");
  assert.equal(J.cardDay("2026-12-12"), "Saturday, Dec 12");
  assert.equal(J.sinceWords("2026-10-03", "2026-12-12"), "Since October");
  assert.equal(J.sinceWords("2025-10-03", "2026-12-12"), "Since October 2025");
});

/* ---------- the sync's choices ---------- */

const ms = (iso) => Date.parse(iso);

test("each page goes up, comes down, or is removed, like a program", () => {
  const programs = new Set(["p-1"]);
  const local = [
    page({ day: "2026-12-01", updated: "2026-12-12T10:00:00Z" }), // newer here: up
    page({ day: "2026-12-02", updated: "2026-12-12T08:00:00Z" }), // newer there: down
    page({ day: "2026-12-03", updated: "2026-12-10T08:00:00Z", acct: "u1" }), // gone there, saved before: removed here
    page({ day: "2026-12-04", updated: "2026-12-12T10:00:00Z", acct: "u1" }), // gone there but changed since: up again
    page({ day: "2026-12-05" }), // new here: up
    page({ day: "2026-12-06" }), // deleted here meanwhile (waiting): neither
    page({ program: "p-gone", day: "2026-12-07" }), // its program left this phone: neither
  ];
  const remote = new Map([
    ["p-1|2026-12-01", ms("2026-12-12T09:00:00Z")],
    ["p-1|2026-12-02", ms("2026-12-12T09:00:00Z")],
    ["p-1|2026-12-08", ms("2026-12-12T09:00:00Z")], // only there: down
    ["p-1|2026-12-06", ms("2026-12-12T09:00:00Z")],
    ["p-gone|2026-12-09", ms("2026-12-12T09:00:00Z")], // a program not on this phone: not brought down
  ]);
  const plan = journalPlan({ local, remote, user: "u1", programs, since: ms("2026-12-11T00:00:00Z"), gone: new Set(["p-1|2026-12-06"]) });
  assert.deepEqual(plan, { push: ["p-1|2026-12-01", "p-1|2026-12-04", "p-1|2026-12-05"], pull: ["p-1|2026-12-02", "p-1|2026-12-08"], drop: ["p-1|2026-12-03"], same: [] });
  /* The first sync after "move it into your account?" sends everything, and removes nothing. */
  assert.deepEqual(journalPlan({ local, remote: new Map(), user: "u1", programs, since: 0, firstTime: true }).drop, []);
  /* The same page in the account, never marked here as being there (a sync stopped after sending it): brought down
     once, so a deletion on another phone is recognised later. Marked already: nothing to do. */
  const same = [page({ day: "2026-12-10", updated: "2026-12-12T09:00:00Z" }), page({ day: "2026-12-11", updated: "2026-12-12T09:00:00Z", acct: "u1" })];
  const both = new Map([["p-1|2026-12-10", ms("2026-12-12T09:00:00Z")], ["p-1|2026-12-11", ms("2026-12-12T09:00:00Z")]]);
  assert.deepEqual(journalPlan({ local: same, remote: both, user: "u1", programs, since: ms("2026-12-11T00:00:00Z") }), { push: [], pull: ["p-1|2026-12-10"], drop: [], same: ["p-1|2026-12-11"] });
  /* A page saved for another account is never treated as deleted from this one. (It reaches this account only after the
     skater says yes to moving this phone's data in, like everything else on the phone.) */
  assert.deepEqual(journalPlan({ local: [page({ day: "2026-12-03", updated: "2026-12-10T08:00:00Z", acct: "u2" })], remote: new Map(), user: "u1", programs, since: ms("2026-12-11T00:00:00Z") }).push, ["p-1|2026-12-03"]);
});

test("once the sync is done, a page changed or deleted here meanwhile keeps that change", () => {
  const was = ms("2026-12-12T10:00:00Z");
  const here = page({ updated: "2026-12-12T10:00:00Z" });
  const edited = page({ updated: "2026-12-12T10:05:00Z", words: "Typed during the sync." });
  const theirs = page({ updated: "2026-12-12T10:02:00Z", words: "From the other phone.", acct: "u1" });
  assert.equal(settlePage({ cur: here, was, pulled: theirs, user: "u1" }), theirs, "unchanged here: the account's copy");
  assert.equal(settlePage({ cur: edited, was, pulled: theirs, user: "u1" }), undefined, "typed here since, and later: kept");
  assert.equal(settlePage({ cur: null, was, pulled: theirs, user: "u1" }), undefined, "deleted here since: stays deleted");
  assert.equal(settlePage({ cur: null, was: undefined, pulled: theirs, user: "u1" }), theirs, "new from the account");
  assert.equal(settlePage({ cur: null, was: undefined, pulled: theirs, deletedNow: true, user: "u1" }), undefined);
  assert.deepEqual(settlePage({ cur: here, was, pushedAt: "2026-12-12T10:00:01.000Z", user: "u1" }), { ...here, acct: "u1", updated: "2026-12-12T10:00:01.000Z", synced: "2026-12-12T10:00:01.000Z" });
  assert.equal(settlePage({ cur: edited, was, pushedAt: "2026-12-12T10:00:01.000Z", user: "u1" }), undefined, "changed since it was sent: goes next time");
  assert.equal(settlePage({ cur: here, was, drop: true, user: "u1" }), null);
  assert.equal(settlePage({ cur: edited, was, drop: true, user: "u1" }), undefined);
});

test("only the page's own fields are sent, and a row from the account is cleaned", () => {
  assert.deepEqual(Object.keys(pageRow(page())).sort(), ["day", "feel", "marks", "next", "program_id", "updated_at", "words"]);
  assert.deepEqual(pageFromRow({ program_id: "p-1", day: "2026-12-12", feel: 3, marks: { "e-1": "great" }, words: "<script>x</script>", next: "a\nb", updated_at: "2026-12-12T10:00:00+00:00", user_id: "u1" }, "u1"),
    { id: "p-1|2026-12-12", program: "p-1", day: "2026-12-12", feel: 3, marks: {}, words: "<script>x</script>", next: "a b", updated: "2026-12-12T10:00:00.000Z", acct: "u1", synced: "2026-12-12T10:00:00.000Z" });
});

/* ---------- the sync, with a pretend account and a pretend phone ---------- */

function account(rows = [], { refuse = () => null } = {}) {
  const calls = [];
  const from = (t) => {
    assert.equal(t, "journal_pages");
    const q = { op: "select", f: [], range: null, payload: null };
    const run = async () => {
      calls.push({ op: q.op, payload: q.payload });
      const match = (r) => q.f.every((f) => f(r));
      if (q.op === "delete") {
        for (let i = rows.length - 1; i >= 0; i--) if (match(rows[i])) rows.splice(i, 1);
        return { data: null, error: null };
      }
      if (q.op === "upsert") {
        const code = refuse(q.payload);
        if (code) return { data: null, error: { message: "refused", code } };
        const i = rows.findIndex((r) => r.program_id === q.payload.program_id && r.day === q.payload.day);
        const row = { ...q.payload, updated_at: q.payload.updated_at };
        if (i >= 0) rows[i] = row;
        else rows.push(row);
        return { data: [{ updated_at: row.updated_at }], error: null };
      }
      let out = rows.filter(match);
      if (q.range) out = out.slice(q.range[0], q.range[1] + 1);
      return { data: out.map((r) => ({ ...r })), error: null };
    };
    const b = {
      select: () => b, order: () => b,
      range: (a, z) => ((q.range = [a, z]), b),
      eq: (c, v) => (q.f.push((r) => r[c] === v), b),
      in: (c, list) => (q.f.push((r) => list.includes(r[c])), b),
      delete: () => ((q.op = "delete"), b),
      upsert: (p) => ((q.op = "upsert"), (q.payload = p), b),
      then: (res, rej) => Promise.resolve().then(run).then(res, rej),
    };
    return b;
  };
  return { rows, calls, from };
}
function phone(list = []) {
  const m = new Map(list.map((p) => [p.id, p]));
  return {
    m,
    all: async () => [...m.values()],
    prune: async (keep) => {
      let n = 0;
      for (const [id, p] of m) if (!keep.has(p.program)) m.delete(id), n++;
      return n;
    },
    update: async (id, fn) => {
      const next = fn(m.get(id) || null);
      if (next === null) m.delete(id);
      else if (next !== undefined) m.set(id, J.cleanPage(next));
      return next;
    },
  };
}
const row = (o = {}) => ({ user_id: "u1", program_id: "p-1", day: "2026-12-12", feel: 4, marks: { "e-1": "good" }, words: "From the account.", next: "", updated_at: "2026-12-12T09:00:00.000Z", ...o });

test("a page written here reaches the account, and one from the account comes down", async () => {
  const sb = account([row({ day: "2026-12-10", words: "Written on the other phone." })]);
  const store = phone([page({ day: "2026-12-12", words: "Written here." })]);
  const r = await syncJournal(sb, { user: "u1", store, programs: new Set(["p-1"]), since: "2026-12-11T00:00:00.000Z" });
  assert.deepEqual({ up: r.up, down: r.down, skipped: r.skipped }, { up: 1, down: 1, skipped: 0 });
  assert.equal(sb.rows.find((x) => x.day === "2026-12-12").words, "Written here.");
  assert.equal(sb.rows.find((x) => x.day === "2026-12-12").user_id, "u1");
  assert.equal(store.m.get("p-1|2026-12-10").words, "Written on the other phone.");
  assert.equal(store.m.get("p-1|2026-12-12").acct, "u1", "now known to be in the account");
  /* Nothing changed since: the next sync sends and brings nothing. */
  const again = await syncJournal(sb, { user: "u1", store, programs: new Set(["p-1"]), since: "2026-12-12T21:00:00.000Z" });
  assert.deepEqual({ up: again.up, down: again.down }, { up: 0, down: 0 });
});

test("a page deleted here is deleted from the account first, and never comes back down", async () => {
  const sb = account([row({ day: "2026-12-12" }), row({ day: "2026-12-11" })]);
  const store = phone([page({ day: "2026-12-11", updated: "2026-12-12T09:00:00.000Z", acct: "u1" })]);
  const r = await syncJournal(sb, { user: "u1", store, programs: new Set(["p-1"]), gone: new Set(["p-1|2026-12-12"]), since: "2026-12-12T08:00:00.000Z" });
  assert.deepEqual(r.sentPages, ["p-1|2026-12-12"]);
  assert.equal(sb.calls[0].op, "delete", "the deletion went before anything else");
  assert.deepEqual(sb.rows.map((x) => x.day), ["2026-12-11"]);
  assert.equal(store.m.has("p-1|2026-12-12"), false);
});

test("a page deleted on another phone is removed here; one changed here since isn't", async () => {
  const sb = account([]);
  const store = phone([
    page({ day: "2026-12-10", updated: "2026-12-10T09:00:00.000Z", acct: "u1" }),
    page({ day: "2026-12-11", updated: "2026-12-12T09:00:00.000Z", acct: "u1", words: "Changed after the last sync." }),
  ]);
  const r = await syncJournal(sb, { user: "u1", store, programs: new Set(["p-1"]), since: "2026-12-11T00:00:00.000Z" });
  assert.equal(store.m.has("p-1|2026-12-10"), false);
  assert.equal(sb.rows.length, 1, "the changed one went back up");
  assert.equal(r.down, 1);
});

test("a page the account refuses stays on this phone and the rest still go; a program gone from this phone takes its pages", async () => {
  const sb = account([], { refuse: (p) => (p.day === "2026-12-11" ? "23503" : p.day === "2026-12-10" ? "54000" : null) });
  const store = phone([page({ day: "2026-12-12" }), page({ day: "2026-12-11" }), page({ day: "2026-12-10" }), page({ program: "p-gone", day: "2026-12-12" })]);
  const r = await syncJournal(sb, { user: "u1", store, programs: new Set(["p-1"]) });
  assert.deepEqual({ up: r.up, skipped: r.skipped }, { up: 1, skipped: 2 });
  assert.equal(store.m.has("p-1|2026-12-11"), true);
  assert.equal(store.m.get("p-1|2026-12-11").acct, null, "not marked as in the account");
  assert.equal(store.m.has("p-gone|2026-12-12"), false);
  assert.equal(sb.calls.some((c) => c.payload?.program_id === "p-gone"), false, "never sent");
});

test("a page sent but never marked as in the account is marked next time, and isn't counted as brought down", async () => {
  const sb = account([row({ day: "2026-12-12", updated_at: "2026-12-12T20:00:00.000Z", words: "Toe loop felt calm." })]);
  const store = phone([page({ day: "2026-12-12", updated: "2026-12-12T20:00:00.000Z", acct: null })]);
  const r = await syncJournal(sb, { user: "u1", store, programs: new Set(["p-1"]), since: "2026-12-12T21:00:00.000Z" });
  assert.equal(store.m.get("p-1|2026-12-12").acct, "u1");
  assert.deepEqual({ up: r.up, down: r.down }, { up: 0, down: 0 });
  /* Now a deletion on another phone is recognised. */
  sb.rows.length = 0;
  await syncJournal(sb, { user: "u1", store, programs: new Set(["p-1"]), since: "2026-12-12T22:00:00.000Z" });
  assert.equal(store.m.size, 0);
});

test("an account without the journal's table yet: the journal waits and the rest of the sync goes on", async () => {
  const sb = { from: () => {
    const b = { select: () => b, order: () => b, range: () => b, eq: () => b, delete: () => b,
      then: (res) => res({ data: null, error: { code: "PGRST205", message: "Could not find the table" }, status: 404 }) };
    return b;
  } };
  const store = phone([page()]);
  const r = await syncJournal(sb, { user: "u1", store, programs: new Set(["p-1"]), gone: new Set(["p-1|2026-12-01"]) });
  assert.deepEqual(r, { up: 0, down: 0, skipped: 0, before: 0, sentPages: [], noTable: true }, "the deletion keeps waiting");
  assert.equal(store.m.size, 1);
});

test("no signal or no permission stops the journal's sync instead of being counted as refused", async () => {
  const sb = account([], { refuse: () => "42501" });
  await assert.rejects(syncJournal(sb, { user: "u1", store: phone([page()]), programs: new Set(["p-1"]) }), /refused/);
});

test("signed out during the sync, nothing more is written to this phone", async () => {
  const sb = account([row({ day: "2026-12-10" })]);
  const store = phone([]);
  let n = 0;
  await assert.rejects(syncJournal(sb, { user: "u1", store, programs: new Set(["p-1"]), stillHere: () => {
    if (++n > 1) throw new Error("Signed out while syncing.");
  } }), /Signed out/);
  assert.equal(store.m.size, 0);
});

/* ---------- deletions waiting, moving in, signing out ---------- */

function mem() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

test("a deleted page waits as its program and day, never its words, until the account has it", () => {
  globalThis.dispatchEvent = () => true;
  const s = mem();
  noteChange({ page: "p-1|2026-12-12", user: "u1", now: "2026-12-12T10:00:00.000Z" }, s);
  assert.deepEqual(readWaiting(s).pages, ["p-1|2026-12-12"]);
  assert.equal(s.getItem("skatelodge.waiting.v1").includes("salchow"), false);
  settle({ sent: { sessions: [], jumps: [], programs: [], pages: ["p-1|2026-12-12"], plan: false }, startedAt: "2026-12-12T10:01:00.000Z", user: "u1" }, s);
  assert.deepEqual(readWaiting(s).pages, []);
});

test("the move-in question counts journal pages", () => {
  assert.equal(moveInWhat({ programs: 2, pages: 5 }).what, "2 planned programs and 5 journal pages");
  assert.equal(moveInWhat({ pages: 1 }).them, "it");
});

test("signing out clears the journal from this phone, and says so when it couldn't", async () => {
  const s = mem();
  let cleared = false;
  const ok = await signOutAndClear({ signOut: async () => {}, signedIn: async () => false, storage: s, deleteJumps: async () => {}, deleteJournal: async () => (cleared = true) });
  assert.equal(cleared, true);
  assert.deepEqual(ok.left, []);
  const left = await signOutAndClear({ signOut: async () => {}, signedIn: async () => false, storage: s, deleteJumps: async () => {}, deleteJournal: async () => {
    throw new Error("busy");
  } });
  assert.deepEqual(left.left, ["journal"]);
  assert.match(clearWords(left), /^Signed out\. Your journal pages may also still be on this device/);
  assert.match(clearWords({ signedOut: true, left: ["journal", "music"] }), /journal pages.*$/);
});

/* ---------- the account's own rules (0033), read from the file ---------- */

test("0033: a page is the skater's own, on their own program, with no extra powers anywhere", () => {
  const sql = read("supabase/migrations/0033_program_journal.sql");
  assert.match(sql, /alter table public\.journal_pages enable row level security;/);
  assert.match(sql, /create policy "own journal" on public\.journal_pages for all to authenticated using \(user_id = \(select auth\.uid\(\)\)\) with check \(user_id = \(select auth\.uid\(\)\)\);/);
  assert.match(sql, /as restrictive for all to authenticated using \(\(select public\.account_ready\(\)\)\)/);
  assert.match(sql, /foreign key \(user_id, program_id\) references public\.programs \(user_id, id\) on delete cascade/);
  assert.match(sql, /revoke all on public\.journal_pages from anon, authenticated;/);
  assert.doesNotMatch(sql, /security definer/i, "nothing in the journal runs with extra powers");
  assert.match(sql, /char_length\(words\) <= 2000/);
  assert.match(sql, /char_length\(next\) <= 120/);
  assert.match(read("supabase/checks/ready.sql"), /\(34, 'A journal for each program/);
  assert.match(read("../.github/workflows/ci.yml"), /supabase\/tests\/journal\.sql/);
  assert.match(read("public/js/account.js"), /"journal_pages"/, "the account download includes the journal");
});

test("the journal's pages are drawn only through the html tag, with no inline styles", () => {
  for (const f of ["public/js/journal.js", "public/js/journal/look.js"]) {
    const src = read(f);
    assert.doesNotMatch(src, /style="/, `${f} sets no inline style`);
    assert.doesNotMatch(src, /innerHTML = (?!String\(html`)/, `${f} builds markup only with html`);
  }
});
