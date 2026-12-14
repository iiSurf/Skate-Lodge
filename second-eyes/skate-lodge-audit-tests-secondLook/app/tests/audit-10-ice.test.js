/* Audit 10: phase 5 on the page side. The page's own checks of a suggestion match the database's numbers at the edge
   (30 minutes to 4 hours, today to 35 days ahead, a count only from 3), and the calendar file for a repeating session. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildIcs, occurrencesInWeek } from "../public/js/ice.js";
import { problemWith, countWords, dayChoices, TIMES, fromShared, waitingWords } from "../public/js/shared.js";
import { addDays } from "../public/js/util.js";

const today = "2026-12-04";
const form = (over) => ({ action: "add", kind: "freestyle", date: today, start: "18:00", end: "19:00", ...over });

test("a session of exactly 30 minutes or exactly 4 hours is fine; one minute either side is not", () => {
  assert.equal(problemWith(form({ start: "18:00", end: "18:30" }), today), "");
  assert.match(problemWith(form({ start: "18:00", end: "18:29" }), today), /30 minutes/);
  assert.equal(problemWith(form({ start: "08:00", end: "12:00" }), today), "");
  assert.match(problemWith(form({ start: "08:00", end: "12:01" }), today), /4 hours/);
  assert.match(problemWith(form({ start: "19:00", end: "18:00" }), today), /ends after it starts/);
});

test("a day from today up to exactly 35 days ahead; not 36, not yesterday", () => {
  assert.equal(problemWith(form({ date: addDays(today, 35) }), today), "");
  assert.match(problemWith(form({ date: addDays(today, 36) }), today), /5 weeks/);
  assert.match(problemWith(form({ date: addDays(today, -1) }), today), /5 weeks/);
  const days = dayChoices(today);
  assert.equal(days.length, 36);
  assert.equal(days[35].date, addDays(today, 35));
});

test("the time list offers only times the database takes, every 15 minutes", () => {
  assert.equal(TIMES[0], "05:00");
  assert.equal(TIMES[TIMES.length - 1], "23:45");
  assert.ok(TIMES.every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)));
});

test('"picked this" shows only from 3, and says "You and N others" on your own pick', () => {
  assert.equal(countWords(2), "");
  assert.equal(countWords(3), "3 skaters picked this");
  assert.equal(countWords(3, true), "You and 3 others picked this");
  assert.equal(countWords(null), "");
});

test('a waiting change shows as "may have changed" and says what it was and what it would be', () => {
  const s = fromShared({ id: "00000000-0000-0000-0000-000000000001", rink: "kent", kind: "freestyle", date: "2026-12-05", start: "18:00", end: "19:00", waiting: true });
  assert.equal(s.waiting, true);
  const w = waitingWords({ action: "move", kind: "freestyle", date: "2026-12-05", start: "19:00", end: "20:00", before: { day: "2026-12-05", start: "18:00", end: "19:00" } });
  assert.ok(w.was && w.now && w.was !== w.now);
  assert.equal(waitingWords({ action: "cancel", note: "holiday", before: { day: "2026-12-05", start: "18:00", end: "19:00" } }).now, "Holiday hours");
});

/* ice.js says "Repeating sessions repeat weekly" in the file it writes, and an every-2-weeks session repeats with INTERVAL=2.
   But the first date (DTSTART) is the next matching weekday from today, without looking at which weeks are "on". In an off
   week the calendar then holds the session in exactly the weeks the week view says it doesn't happen. Latent today: the
   week page only exports one-day sessions. */
test("BUG: an every-2-weeks session exported in an off week starts on a day it does not happen", () => {
  const s = { id: "x", rinkId: "r", kind: "freestyle", days: [1], date: null, start: "18:00", end: "19:00", price: null, note: "", from: "2026-11-30", to: null, skip: [], every: 2 };
  // The week view: on in the week of Nov 30 and Dec 14, off in the week of Dec 7.
  assert.equal(occurrencesInWeek([s], "2026-12-07").length, 0);
  assert.equal(occurrencesInWeek([s], "2026-12-14").length, 1);
  const ics = buildIcs([s], [{ id: "r", name: "Rink", city: "" }], { now: new Date(2026, 11, 7, 9) });
  const start = /DTSTART:(\d{8})/.exec(ics)[1];
  assert.equal(start, "20261214", `the calendar file starts the every-2-weeks session on ${start}, an off week`);
});
