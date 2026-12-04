/* Phase 5, when the ice moves: the week page's reading of shared sessions, and its words. The database (0017) checks
   every change again; these check the page shows only what it should, never a name, and offers only allowed choices. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NOTES, fromShared, changeLine, waitingWords, dayChoices, TIMES, problemWith, countWords, sharedKey, isSharedKey, keptPicks, slotWords, emptyWords, otherRinks } from "../public/js/shared.js";

const SQL = readFileSync(new URL("../supabase/migrations/0017_ice_moves.sql", import.meta.url), "utf8");
const ID = "0b9f6a7e-3c1d-4e2f-9a8b-1c2d3e4f5a6b";
const row = (x = {}) => ({ id: ID, rink: "kent", kind: "freestyle", date: "2026-12-05", start: "19:30", end: "20:30", price: null, note: null,
  cancelled: false, how: null, action: null, was: null, waiting: false, ...x });

test("the reasons are the database's fixed list", () => {
  const m = SQL.match(/note text check \(note in \(([^)]+)\)\)/);
  assert.ok(m, "the note check is in 0017");
  assert.deepEqual(m[1].match(/'([a-z]+)'/g).map((x) => x.slice(1, -1)).sort(), NOTES.map((n) => n[0]).sort());
});

test("a shared row becomes a session, and anything malformed is left out", () => {
  const s = fromShared(row());
  assert.equal(s.shared, ID);
  assert.equal(s.rinkId, "kent");
  assert.equal(fromShared(row({ id: "not-a-uuid" })), null);
  assert.equal(fromShared(row({ start: "7pm" })), null);
  assert.equal(fromShared(row({ date: "<b>" })), null);
  assert.equal(fromShared(null), null);
  assert.equal(fromShared(row({ note: "free text" })).note, null);
  assert.equal(fromShared(row({ how: "ana_axel" })).how, null);
});

test("a change says where it came from, never who", () => {
  const moved = fromShared(row({ how: "skaters", action: "move", was: { day: "2026-12-05", start: "18:00", end: "19:00" } }));
  assert.match(changeLine(moved), /^Moved from 6–7 PM · confirmed by 2 skaters$/);
  const other = fromShared(row({ how: "coach", action: "move", was: { day: "2026-12-04", start: "18:00", end: "19:00" } }));
  assert.match(changeLine(other), /Dec 4/);
  assert.equal(changeLine(fromShared(row({ how: "coach-own", action: "cancel", cancelled: true }))), "Cancelled · changed by a coach");
  assert.equal(changeLine(fromShared(row())), "");
});

test("a waiting suggestion in words", () => {
  const w = { action: "cancel", note: "holiday", before: { day: "2026-12-06", start: "10:00", end: "11:30" } };
  assert.equal(waitingWords(w).now, "Holiday hours");
  assert.match(waitingWords(w).was, /Dec 6/);
  assert.match(waitingWords({ action: "add", kind: "adult", date: "2026-12-05", start: "13:00", end: "14:00" }).now, /^New: Adult skate/);
});

test("choices only: days from today to 35 ahead, times every 15 minutes", () => {
  const d = dayChoices("2026-12-02");
  assert.equal(d.length, 36);
  assert.equal(d[0].label, "Today");
  assert.equal(d[35].date, "2027-01-06");
  assert.equal(TIMES[0], "05:00");
  assert.equal(TIMES.at(-1), "23:45");
  assert.ok(TIMES.every((t) => /^\d{2}:(00|15|30|45)$/.test(t)));
});

test("the page refuses what the database refuses", () => {
  const ok = { action: "move", kind: "freestyle", date: "2026-12-05", start: "19:30", end: "20:30" };
  assert.equal(problemWith(ok, "2026-12-02"), "");
  assert.match(problemWith({ ...ok, end: "19:45" }, "2026-12-02"), /30 minutes/);
  assert.match(problemWith({ ...ok, end: "23:45" }, "2026-12-02"), /4 hours/);
  assert.match(problemWith({ ...ok, end: "19:00" }, "2026-12-02"), /ends after/);
  assert.match(problemWith({ ...ok, date: "2026-12-01" }, "2026-12-02"), /5 weeks/);
  assert.match(problemWith({ ...ok, date: "2027-01-07" }, "2026-12-02"), /5 weeks/);
  assert.match(problemWith({ ...ok, kind: null, action: "add", rink: "north" }, "2026-12-02"), /kind/);
  assert.equal(problemWith({ ...ok, action: "add", rink: null }, "2026-12-02"), "Choose the rink.", "a new session needs its rink");
  assert.equal(problemWith({ ...ok, action: "add", rink: "north" }, "2026-12-02"), "");
  assert.equal(problemWith(ok, "2026-12-02"), "", "a move keeps the session's own rink");
  assert.equal(problemWith({ action: "cancel" }, "2026-12-02"), "");
});

test("counts show only from 3", () => {
  assert.equal(countWords(2), "");
  assert.equal(countWords(undefined), "");
  assert.equal(countWords(5), "5 skaters picked this");
  assert.equal(countWords(3, true), "You and 3 others picked this");
  assert.equal(countWords(2, true), "");
});

test("shared picks have keys of their own", () => {
  assert.ok(isSharedKey(sharedKey(ID)));
  assert.ok(!isSharedKey("kent|2026-12-05|19:30|20:30|freestyle"));
  assert.ok(!isSharedKey("shared:../../x"));
});

/* Bug hunt, second pass (2026-12-04). */

test("picks kept on the phone: past calendar picks go, shared ones stay, the newest 500 are kept", () => {
  const cal = (date) => ["kent", date, "12:00", "13:30", "public"].join("|");
  const shared = sharedKey(ID);
  assert.deepEqual(keptPicks([cal("2026-12-01"), cal("2026-12-04"), cal("2026-12-09"), shared, 7, null], "2026-12-04"), [cal("2026-12-04"), cal("2026-12-09"), shared]);
  const many = Array.from({ length: 600 }, (_, i) => cal(`2027-01-${String((i % 28) + 1).padStart(2, "0")}`).replace("12:00", `x${i}`));
  const kept = keptPicks(many, "2026-12-04");
  assert.equal(kept.length, 500);
  assert.equal(kept[499], many[599], "the newest pick is kept");
  assert.equal(kept[0], many[100], "the oldest go first");
  assert.deepEqual(keptPicks("nope", "2026-12-04"), []);
  assert.deepEqual(keptPicks([cal("2026-12-05"), cal("2026-12-05")], "2026-12-04"), [cal("2026-12-05")], "no pick twice");
});

test("a cancelled session put back on says 'Back on', not 'Moved from' the same times", () => {
  const back = fromShared(row({ how: "skaters", action: "move", date: "2026-12-05", start: "19:30", end: "20:30", was: { day: "2026-12-05", start: "19:30", end: "20:30", cancelled: true } }));
  assert.equal(back.was.cancelled, true);
  assert.equal(changeLine(back), "Back on · confirmed by 2 skaters");
  const moved = fromShared(row({ how: "coach", action: "move", was: { day: "2026-12-05", start: "18:00", end: "19:00", cancelled: true } }));
  assert.match(changeLine(moved), /^Back on, moved from 6–7 PM · confirmed by a coach$/);
  const plain = fromShared(row({ how: "coach", action: "move", was: { day: "2026-12-05", start: "18:00", end: "19:00" } }));
  assert.match(changeLine(plain), /^Moved from /);
  const w = waitingWords({ action: "move", date: "2026-12-05", start: "18:00", end: "19:00", before: { day: "2026-12-05", start: "18:00", end: "19:00", cancelled: true } });
  assert.match(w.was, /^Cancelled: /);
  assert.match(w.now, /^Back on, /);
  assert.doesNotMatch(waitingWords({ action: "move", date: "2026-12-05", start: "18:00", end: "19:00", before: { day: "2026-12-05", start: "17:00", end: "18:00" } }).now, /Back on/);
});

test("joined slots: their length only when all are the same", () => {
  const p = (start, end) => ({ start, end });
  assert.equal(slotWords([p("06:00", "06:30"), p("06:30", "07:00"), p("07:00", "07:30")]), "3 slots of 30 minutes, back to back");
  assert.equal(slotWords([p("06:00", "06:45"), p("06:45", "07:30"), p("07:30", "08:00")]), "3 slots, back to back");
  assert.equal(slotWords([p("06:00", "06:30")]), "");
  assert.equal(slotWords(undefined), "");
});

test("the empty week's words fit what's on", () => {
  assert.equal(emptyWords({ filters: false, shown: 0, read: true }), "No more sessions this week.", "no filter on: never 'match these filters'");
  assert.equal(emptyWords({ filters: true, shown: 4, read: true }), "No sessions match these filters this week.");
  assert.equal(emptyWords({ filters: true, shown: 0, read: true }), "No more sessions this week.");
  assert.equal(emptyWords({ shown: 0, read: false }), "No schedules have been read for this week yet.");
  assert.equal(emptyWords({ picksOnly: true, filters: true, picks: 2 }), "None of your picks match these filters.");
  assert.match(emptyWords({ picksOnly: true, filters: true, picks: 0 }), /^No picks this week/);
  assert.match(emptyWords({ picksOnly: true }), /^No picks this week/);
});

test("More rinks marks a rink read when its calendar was read without a problem", () => {
  const rinks = [{ id: "kent" }, { id: "bremerton" }, { id: "olympic" }];
  const sessions = [{ rinkId: "olympic" }];
  const sources = [{ id: "kent-public", rinkId: "kent" }, { id: "brem", rinkId: "bremerton" }];
  const checks = { "kent-public": { lastOk: "2026-12-04T10:00:00Z" }, brem: { ok: false } };
  assert.deepEqual(otherRinks(rinks, sessions, sources, checks), [{ id: "kent", read: true }, { id: "bremerton", read: false }]);
  assert.deepEqual(otherRinks(rinks, [], undefined, undefined).map((r) => r.read), [false, false, false]);
});
