/* Home (the redesign, slice 2): the greeting, the note of the day, your next picked ice, and the three counts. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { weekTarget, greeting, noteOfDay, notesForToday, keyOf, nextPicked, dayWord, streakDays, minutesThisMonth, hoursWord, sessionsThisWeek } from "../public/js/home/logic.js";
import { WORDS } from "../public/js/words.js";

test("the greeting follows the time of day, with the username when there is one", () => {
  assert.equal(greeting(7), "Good morning");
  assert.equal(greeting(12), "Good afternoon");
  assert.equal(greeting(16), "Good afternoon");
  assert.equal(greeting(17), "Good evening");
  assert.equal(greeting(8, "mika_glides"), "Morning, mika_glides");
  assert.equal(greeting(20, "mika_glides"), "Evening, mika_glides");
});

test("the 42 kept lines are all there, in seven groups, and none of the online examples", () => {
  const groups = Object.values(WORDS);
  assert.equal(groups.length, 7);
  assert.equal(groups.reduce((n, g) => n + g.lines.length, 0), 42);
  assert.equal(WORDS.any.lines.length, 13);
  const all = groups.flatMap((g) => g.lines).join(" ");
  for (const bit of ["Still show up", "write off December", "pick up where you left off", "not just what you're good at"]) {
    assert.ok(!all.includes(bit), bit);
  }
});

test("the note of the day stays the same all day and changes the next", () => {
  const lines = WORDS.any.lines;
  assert.equal(noteOfDay("2026-12-03", lines), noteOfDay("2026-12-03", lines));
  assert.notEqual(noteOfDay("2026-12-03", lines), noteOfDay("2026-12-04", lines));
  const seen = new Set();
  for (let d = 1; d <= lines.length; d++) seen.add(noteOfDay(`2027-01-${String(d).padStart(2, "0")}`, lines));
  assert.equal(seen.size, lines.length, "every line once before any repeats");
  assert.equal(noteOfDay("2026-12-03", []), "");
});

const S = (x) => ({ rinkId: "kent", date: "2026-12-04", start: "06:00", end: "07:30", kind: "freestyle", ...x });

test("a pick's key matches the week page's", () => {
  assert.equal(keyOf(S()), "kent|2026-12-04|06:00|07:30|freestyle");
  assert.equal(keyOf({ shared: "abc" }), "shared:abc");
  const week = readFileSync(new URL("../public/js/week.js", import.meta.url), "utf8");
  assert.ok(week.includes('const keyOf = (s) => (s.shared ? sharedKey(s.shared) : [s.rinkId, s.date, s.start, s.end, s.kind].join("|"));'), "the week page builds keys the same way");
});

test("the next ice is the first picked session that hasn't ended", () => {
  const list = [
    S({ date: "2026-12-05", start: "19:30", end: "21:00" }),
    S({ date: "2026-12-03", start: "06:00", end: "07:00" }), // today, already over
    S({ date: "2026-12-03", start: "17:45", end: "18:45" }), // today, later
    S({ date: "2026-12-04" }),
  ];
  const picks = new Set(list.map(keyOf));
  const isPick = (k) => picks.has(k);
  const now = 12 * 60;
  assert.equal(nextPicked(list, isPick, "2026-12-03", now).start, "17:45");
  assert.equal(nextPicked(list, isPick, "2026-12-03", 19 * 60).date, "2026-12-04");
  assert.equal(nextPicked(list, () => false, "2026-12-03", now), null, "nothing picked");
  const cancelled = [S({ date: "2026-12-04", cancelled: true }), S({ date: "2026-12-06" })];
  assert.equal(nextPicked(cancelled, () => true, "2026-12-03", now).date, "2026-12-06", "a cancelled pick never counts");
  assert.equal(nextPicked([S({ start: "6am" })], () => true, "2026-12-03", now), null, "a bad time is left out");
});

test("the day reads Today, Tomorrow, a weekday, or a date", () => {
  assert.equal(dayWord("2026-12-03", "2026-12-03"), "Today");
  assert.equal(dayWord("2026-12-04", "2026-12-03"), "Tomorrow");
  assert.equal(dayWord("2026-12-05", "2026-12-03"), "Sat");
  assert.equal(dayWord("2026-12-11", "2026-12-03"), "Fri Dec 11");
});

const L = (date, minutes = 60) => ({ date, minutes });

test("days in a row count back from today, or from yesterday before you've skated today", () => {
  assert.equal(streakDays([L("2026-12-03"), L("2026-12-02"), L("2026-12-01"), L("2026-11-28")], "2026-12-03"), 3);
  assert.equal(streakDays([L("2026-12-02"), L("2026-12-01")], "2026-12-03"), 2, "not broken yet this morning");
  assert.equal(streakDays([L("2026-12-01")], "2026-12-03"), 0);
  assert.equal(streakDays([L("2026-12-03"), L("2026-12-03")], "2026-12-03"), 1, "two sessions in a day are one day");
  assert.equal(streakDays([], "2026-12-03"), 0);
});

test("minutes this month, and how they read", () => {
  const log = [L("2026-12-03", 60), L("2026-12-02", 75), L("2026-12-01", 45), L("2026-11-30", 90)];
  assert.equal(minutesThisMonth(log, "2026-12-03"), 180);
  assert.equal(hoursWord(0), "0m");
  assert.equal(hoursWord(45), "45m");
  assert.equal(hoursWord(90), "1.5h");
  assert.equal(hoursWord(180), "3h");
  assert.equal(hoursWord(725), "12h");
});

test("sessions this week run Monday to Sunday", () => {
  const log = [L("2026-12-03"), L("2026-11-30"), L("2026-11-29"), L("2026-12-07")];
  assert.equal(sessionsThisWeek(log, "2026-12-03"), 2);
  assert.equal(sessionsThisWeek(log, "2026-11-29"), 1, "Sunday is the end of the week before");
});

test("Home builds its page with text, never HTML, and reads nothing it doesn't show", () => {
  const js = readFileSync(new URL("../public/js/home.js", import.meta.url), "utf8");
  assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
  assert.doesNotMatch(js, /localStorage\.setItem/, "Home only reads the phone's storage");
});

test("the notes about having shown up wait for a session logged today", () => {
  const lines = WORDS.any.lines;
  const showed = lines.filter((l) => /show(ed|ing) up/i.test(l));
  assert.ok(showed.length >= 2, "the list still has the shown-up notes");
  const none = notesForToday(lines, false);
  assert.equal(none.length, lines.length - showed.length);
  for (const l of showed) assert.ok(!none.includes(l));
  assert.deepEqual(notesForToday(lines, true), lines);
  for (let d = 1; d <= 31; d++) assert.ok(!showed.includes(noteOfDay(`2026-12-${String(d).padStart(2, "0")}`, none)));
});

test("the journal's target card: the first jump target, and the best this week", () => {
  const plan = { items: [{ skillId: "spin", target: { stars: 4 } }, { skillId: "waltz", target: { landed: 6, of: 10 } }] };
  const ses = (date, landed) => ({ date, entries: [{ skillId: "waltz", tries: { landed } }] });
  const t = weekTarget({ plan, sessions: [ses("2026-11-30", 2), ses("2026-12-02", 4), ses("2026-11-27", 9)] }, "2026-12-03");
  assert.deepEqual(t, { skillId: "waltz", want: 6, of: 10, best: 4, left: 2 }, "last week's 9 doesn't count");
  assert.equal(weekTarget({ plan: { items: [{ skillId: "spin", target: { stars: 4 } }] }, sessions: [] }, "2026-12-03"), null);
  assert.equal(weekTarget({ plan, sessions: [ses("2026-12-01", 8)] }, "2026-12-03").left, 0);
});
