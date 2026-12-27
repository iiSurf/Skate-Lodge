/* Your skates and New ice session (the owner, 2026-12-09): blade time counted from the practice log, sharpenings, boots,
   the full-blade alert, and the clock. */
import test from "node:test";
import assert from "node:assert/strict";
import * as S from "../public/js/skates/model.js";
import * as C from "../public/js/skates/clock.js";
import { cleanLog } from "../public/js/practice/log.js";
import { EDGES } from "../public/js/skates/edges.js";

const T = (iso) => Date.parse(iso);
/* Times here are written in UTC and the days are the phone's own, so tests run at noon UTC, the same day everywhere
   from UTC-11 to UTC+11. */
const sess = (id, date, minutes, skates = "p1", savedAt = `${date}T12:00:00.000Z`) => ({ id, date, minutes, skates, savedAt, entries: [] });

function setUp() {
  return S.addPair(S.emptySkates(), { id: "p1", bootId: "b1", kind: "classic", blades: "My blades", bladeMin: 390, limitHours: 25, boots: "My boots", bootMin: 6000 }, T("2026-12-01T12:00:00Z"));
}

test("set-up makes the pair you skate in, with its boots, and the time already on them", () => {
  const s = setUp();
  assert.equal(s.current, "p1");
  assert.equal(S.currentPair(s).limitMin, 1500);
  assert.equal(S.bootsOn(s, "p1").name, "My boots");
  assert.equal(S.bladeMinutes(s, S.currentPair(s), []), 390, "6 h 30 m on them at set-up");
});

test("blade time is the time at set-up plus every session on that pair since, and nothing else", () => {
  const s = setUp(), p = S.currentPair(s);
  const sessions = [
    sess("before", "2026-11-30", 60), // skated before set-up: the 6 h 30 m covers it
    sess("same-day-before", "2026-12-01", 45, "p1", "2026-12-01T11:00:00.000Z"),
    sess("same-day-after", "2026-12-01", 50, "p1", "2026-12-01T13:00:00.000Z"),
    sess("later", "2026-12-03", 70),
    sess("other-pair", "2026-12-03", 90, "p2"),
    sess("no-pair", "2026-12-03", 90, ""),
    sess("logged-late", "2026-11-28", 30, "p1", "2026-12-04T12:00:00.000Z"), // skated before set-up, saved after
  ];
  assert.equal(S.bladeMinutes(s, p, sessions), 390 + 50 + 70);
  /* Deleting a session corrects the count by itself. */
  assert.equal(S.bladeMinutes(s, p, sessions.filter((x) => x.id !== "later")), 390 + 50);
});

test("I got them sharpened starts the count at 0 and keeps the time that was on them; taking it back undoes it", () => {
  let s = setUp();
  const sessions = [sess("a", "2026-12-02", 600), sess("b", "2026-12-05", 60)];
  s = S.sharpen(s, "p1", { id: "sh1", min: S.bladeMinutes(s, S.currentPair(s), sessions.slice(0, 1)), shop: "Edge Works", hollow: "1/2" }, T("2026-12-04T12:00:00Z"));
  assert.equal(s.sharpenings[0].min, 990);
  assert.equal(s.sharpenings[0].hollow, "1/2");
  assert.equal(S.bladeMinutes(s, S.currentPair(s), sessions), 60, "only what was skated since");
  assert.equal(S.averageAtSharpening(s), 990);
  s = S.removeSharpening(s, "sh1");
  assert.equal(S.bladeMinutes(s, S.currentPair(s), sessions), 390 + 660);
});

test("the states: sharp, getting dull from 70%, time to sharpen at the limit; the fill is whole percents up to 100", () => {
  assert.equal(S.bladeState(0, 1500), "sharp");
  assert.equal(S.bladeState(1049, 1500), "sharp");
  assert.equal(S.bladeState(1050, 1500), "dull");
  assert.equal(S.bladeState(1500, 1500), "due");
  assert.equal(S.fillPercent(692, 1500), 46);
  assert.equal(S.fillPercent(4000, 1500), 100);
  assert.equal(S.fillPercent(-5, 1500), 0);
  assert.equal(S.hm(692), "11 h 32 m");
  assert.equal(S.hm(45), "0 h 45 m");
  assert.equal(S.hm(65), "1 h 05 m");
  assert.equal(S.hm(10), "0 h 10 m", "under an hour keeps the same shape as zero (the After skating sheet)");
  assert.equal(S.hm(-3), "0 h 00 m");
  assert.equal(S.hm(0), "0 h 00 m");
  assert.deepEqual(S.hmParts(1540), { h: 25, m: 40 });
});

test("the full-blade alert shows once per sharpening, again after Remind me later's 3 more hours, and after the next one", () => {
  let s = setUp();
  const full = [sess("a", "2026-12-02", 600), sess("b", "2026-12-03", 600)]; // 390 + 1200 = 1590, over 1500
  let v = S.pairView(s, S.currentPair(s), full);
  assert.equal(v.state, "due");
  assert.equal(v.alert, true);
  s = S.alertSeen(s, "p1");
  assert.equal(S.pairView(s, S.currentPair(s), full).alert, false, "seen: not again");
  s = S.alertSeen(s, "p1", { later: true, min: 1590 });
  assert.equal(S.pairView(s, S.currentPair(s), [...full, sess("c", "2026-12-04", 120)]).alert, false, "2 more hours: not yet");
  assert.equal(S.pairView(s, S.currentPair(s), [...full, sess("c", "2026-12-04", 180)]).alert, true, "3 more hours: again");
  s = S.sharpen(s, "p1", { id: "sh1", min: 1590 }, T("2026-12-05T12:00:00Z"));
  v = S.pairView(s, S.currentPair(s), [...full, sess("d", "2026-12-06", 1500)]);
  assert.equal(v.alert, true, "the next time they fill, it shows again");
});

test("several pairs: each counts only its own sessions, and the pair you skate in can change", () => {
  let s = setUp();
  s = S.addPair(s, { id: "p2", bootId: "b2", kind: "frame", limitHours: 30, boots: "Dance boots" }, T("2026-12-01T12:00:00Z"));
  assert.equal(s.current, "p1", "a second pair doesn't take over unless asked");
  const sessions = [sess("a", "2026-12-02", 60, "p1"), sess("b", "2026-12-02", 40, "p2")];
  assert.equal(S.bladeMinutes(s, s.pairs[1], sessions), 40);
  s = S.setCurrent(s, "p2");
  assert.equal(S.currentPair(s).kind, "frame");
  s = S.removePair(s, "p2", T("2026-12-03T12:00:00Z"));
  assert.equal(s.current, "p1", "the pair you skate in falls back to one that's left");
  assert.equal(s.boots.length, 2, "its boots stay on the shelf");
  assert.ok(s.boots.find((b) => b.id === "b2").until);
});

test("new boots: the old pair moves down the shelf with its time, the new ones start at 0, and the blades keep counting", () => {
  let s = setUp();
  const sessions = [sess("a", "2026-12-02", 100), sess("b", "2026-12-06", 30)];
  s = S.newBoots(s, "p1", { id: "b9", name: "New boots", color: "navy" }, T("2026-12-04T12:00:00Z"));
  const shelf = S.bootShelf(s, sessions);
  assert.equal(shelf.rows[0].boot.id, "b9");
  assert.equal(shelf.rows[0].min, 30);
  assert.equal(shelf.rows[1].min, 6000 + 100);
  assert.equal(shelf.total, 6130);
  assert.equal(S.bladeMinutes(s, S.currentPair(s), sessions), 390 + 130, "the blades moved over with their time");
});

test("new blades start from the time given and leave the old sharpenings in the history", () => {
  let s = S.sharpen(setUp(), "p1", { id: "sh1", min: 1400 }, T("2026-12-02T12:00:00Z"));
  s = S.newBlades(s, "p1", { kind: "frame", bladeMin: 0 }, T("2026-12-03T12:00:00Z"));
  assert.equal(S.currentPair(s).kind, "frame");
  assert.equal(S.bladeMinutes(s, S.currentPair(s), [sess("a", "2026-12-04", 45)]), 45);
  assert.equal(s.sharpenings.length, 1);
});

test("what's read back is cleaned: bad kinds, limits, colours, hollows and names can't get through", () => {
  const s = S.cleanSkates({
    schema: 1, current: "nope",
    pairs: [
      { id: "p1", kind: "classic", blades: "x".repeat(99) + "\u0007", limitMin: 99999, since: { at: "2026-12-01T12:00:00Z", day: "2026-12-01" }, startMin: -4 },
      { id: "p2", kind: "gold-plated", since: { at: "2026-12-01T12:00:00Z", day: "2026-12-01" } },
      { id: "<script>", kind: "classic", since: { at: "2026-12-01T12:00:00Z", day: "2026-12-01" } },
      { id: "p3", kind: "frame", since: { at: "nonsense", day: "2026-02-31" } },
    ],
    boots: [
      { id: "b1", pairId: "p1", color: "plaid", since: { at: "2026-12-01T12:00:00Z", day: "2026-12-01" } },
      { id: "b2", pairId: "p1", since: { at: "2026-12-01T12:00:00Z", day: "2026-12-01" } },
    ],
    sharpenings: [{ id: "s1", pairId: "p1", at: "2026-12-02T12:00:00Z", day: "2026-12-02", min: 1500, hollow: "2 inches", shop: "A shop" }],
    extra: "dropped",
  });
  assert.equal(s.pairs.length, 1);
  assert.equal(s.pairs[0].blades.length, 40);
  assert.equal(s.pairs[0].limitMin, 3600, "60 hours at most");
  assert.equal(s.pairs[0].startMin, 0);
  assert.equal(s.current, "p1");
  assert.equal(s.boots[0].color, "white");
  assert.ok(s.boots[1].until, "one pair of boots on a pair at a time");
  assert.equal(s.sharpenings[0].hollow, "");
  assert.ok(!("extra" in s));
  assert.deepEqual(S.cleanSkates(null), S.emptySkates());
  assert.deepEqual(S.cleanSkates({ schema: 2, pairs: [] }), S.emptySkates());
});

test("the practice log keeps the pair a session was skated in and whether it was timed, and nothing odd", () => {
  const log = cleanLog({ schema: 1, sessions: [
    { id: "a", date: "2026-12-02", minutes: 60, skates: "p1", timed: true, entries: [] },
    { id: "b", date: "2026-12-02", minutes: 60, skates: "../../x", timed: "yes", entries: [] },
  ] });
  assert.equal(log.sessions[0].skates, "p1");
  assert.equal(log.sessions[0].timed, true);
  assert.equal(log.sessions[1].skates, "");
  assert.equal(log.sessions[1].timed, false);
});

test("New ice session counts from the tap, and End session offers the minutes counted", () => {
  const clock = C.startClock("p1", T("2026-12-09T19:15:00Z"));
  assert.equal(C.elapsedMin(clock, T("2026-12-09T20:20:20Z")), 65);
  const end = C.ending(clock, 60, T("2026-12-09T20:20:00Z"));
  assert.equal(end.min, 65);
  assert.equal(end.forgot, false);
  assert.equal(C.nudge(65, -C.STEP_MIN), 60);
  assert.equal(C.nudge(3, -C.STEP_MIN), 0, "never below 0");
  assert.equal(C.nudge(598, C.STEP_MIN), 600, "never above the log's 600");
});

test("a clock left on past 4 hours offers tonight's booked minutes instead and says so", () => {
  const clock = C.startClock("p1", T("2026-12-09T12:00:00Z"));
  const long = C.ending(clock, 75, T("2026-12-09T16:30:00Z"));
  assert.equal(long.forgot, true);
  assert.equal(long.min, 75);
  assert.equal(long.counted, 270);
  const nextDay = C.ending(clock, 75, T("2026-12-10T12:30:00Z"));
  assert.equal(nextDay.forgot, true);
  assert.equal(nextDay.overnight, true);
  assert.equal(nextDay.day, "2026-12-09", "the session is on the day it started");
  const from = new Date(2026, 11, 9, 23, 10).getTime(), late = C.ending(C.startClock("p1", from), 60, from + 90 * 60000);
  assert.deepEqual([late.forgot, late.overnight, late.min, late.day, Boolean(late.times)], [false, true, 90, "2026-12-09", true], "late ice past midnight is a whole session, with its times");
});

test("a kept clock is cleaned: none from the future or more than 2 days ago, and only the start and the pair", () => {
  const now = T("2026-12-09T12:00:00Z");
  assert.equal(C.cleanClock({ startedAt: "2026-12-09T13:00:00Z" }, now), null);
  assert.equal(C.cleanClock({ startedAt: "2026-12-06T12:00:00Z" }, now), null);
  assert.equal(C.cleanClock({ startedAt: "junk" }, now), null);
  assert.deepEqual(C.cleanClock({ startedAt: "2026-12-09T11:00:00Z", pairId: "p1", rink: "kent" }, now), { startedAt: "2026-12-09T11:00:00.000Z", pairId: "p1" });
});

test("the fill's edge on the blade pictures moves from heel to toe, for both blades, at every percent", () => {
  for (const kind of S.KINDS) {
    const e = EDGES[kind];
    assert.equal(e.length, 101);
    for (let p = 1; p <= 100; p++) {
      assert.ok(e[p][2] > e[p - 1][2], `${kind} ${p}%: the bottom of the edge moves toward the toe`);
      for (const v of e[p]) assert.ok(v > 0 && v < 1, `${kind} ${p}%: inside the picture`);
      assert.ok(e[p][1] < e[p][3], "the top is above the bottom");
    }
  }
});

/* ---------- the skate bench: boot work and notes on fit (0037) ---------- */

test("boot work: heat-moulded or punched out, which boot and who, newest first, on the boots on the pair then", () => {
  let s = setUp();
  const now = T("2026-12-10T12:00:00Z");
  s = S.addWork(s, "p1", { id: "w1", kind: "heat", side: "both", day: "2026-11-02", who: "  Edge   shop " }, now);
  s = S.addWork(s, "p1", { id: "w2", kind: "punch", side: "left", day: "2026-12-05" }, now);
  assert.deepEqual(S.workNewest(s).map((w) => w.id), ["w2", "w1"]);
  assert.equal(s.work[0].who, "Edge shop");
  assert.equal(s.work[0].bootId, "b1", "kept on the boots on the pair then");
  /* A day after today, a gone pair, or an odd kind changes nothing. */
  assert.equal(S.addWork(s, "p1", { id: "w3", kind: "heat", day: "2026-12-11" }, now), s);
  assert.equal(S.addWork(s, "nope", { id: "w3", kind: "heat", day: "2026-12-01" }, now), s);
  assert.equal(S.addWork(s, "p1", { id: "w3", kind: "bake", side: "both", day: "2026-12-01" }, now).work.length, 2);
  /* New boots: the old boots' work stays on them. */
  s = S.newBoots(s, "p1", { id: "b2" }, T("2026-12-10T13:00:00Z"));
  s = S.addWork(s, "p1", { id: "w4", kind: "punch", side: "right", day: "2026-12-10" }, T("2026-12-10T14:00:00Z"));
  assert.deepEqual(s.work.map((w) => w.bootId), ["b1", "b1", "b2"]);
  s = S.removeWork(s, "w2");
  assert.deepEqual(S.workNewest(s).map((w) => w.id), ["w4", "w1"]);
  /* Removing the pair keeps its work in the history. */
  assert.equal(S.removePair(s, "p1").work.length, 2);
});

test("boot work has a limit a pair and in all", () => {
  let s = setUp();
  const now = T("2026-12-10T12:00:00Z");
  for (let i = 0; i < S.MAX.workPerPair + 3; i++) s = S.addWork(s, "p1", { id: `w${i}`, kind: "heat", day: "2026-12-01" }, now);
  assert.equal(s.work.length, S.MAX.workPerPair);
  assert.equal(S.workRoom(s, "p1"), false);
});

test("notes on fit: added with today's day, changed keeping it, deleted, capped at 280 characters and 30 a pair", () => {
  let s = setUp();
  s = S.addNote(s, "p1", { id: "n1", text: "Left heel lifts a little.\nLace the top hook looser." }, T("2026-12-08T12:00:00Z"));
  s = S.addNote(s, "p1", { id: "n2", text: "Better after the punch." }, T("2026-12-10T12:00:00Z"));
  assert.deepEqual(S.notesNewest(s).map((n) => n.id), ["n2", "n1"]);
  assert.equal(s.notes[0].text, "Left heel lifts a little. Lace the top hook looser.", "one line, as the account keeps it");
  assert.equal(s.notes[0].day, "2026-12-08");
  s = S.editNote(s, "n1", "Heel fine now.", T("2026-12-11T12:00:00Z"));
  assert.equal(s.notes.find((n) => n.id === "n1").text, "Heel fine now.");
  assert.equal(s.notes.find((n) => n.id === "n1").day, "2026-12-08", "a changed note keeps its day");
  assert.equal(S.editNote(s, "n1", "   "), s, "emptied, it stays as it was");
  assert.equal(S.addNote(s, "p1", { id: "n3", text: " \n " }), s, "an empty note isn't kept");
  s = S.removeNote(s, "n2");
  assert.deepEqual(s.notes.map((n) => n.id), ["n1"]);
  /* 280 characters as the account counts them: an emoji is one, and never cut in half. */
  const long = S.addNote(s, "p1", { id: "n4", text: "😀".repeat(300) }, T("2026-12-11T12:00:00Z")).notes.at(-1).text;
  assert.equal(Array.from(long).length, 280);
  assert.equal(long, "😀".repeat(280));
  for (let i = 0; i < 40; i++) s = S.addNote(s, "p1", { id: `m${i}`, text: `note ${i}` });
  assert.equal(s.notes.length, S.MAX.notesPerPair);
  assert.equal(S.noteRoom(s, "p1"), false);
});

test("boot work and notes read back are cleaned: odd fields, kinds, sides, days and too much text can't get through", () => {
  const base = setUp();
  const at = "2026-12-10T12:00:00.000Z";
  const raw = {
    ...base,
    work: [
      { id: "w1", pairId: "p1", bootId: "b1", kind: "heat", side: "left", day: "2026-12-01", who: "Shop", at, extra: "<b>x</b>" },
      { id: "w2", pairId: "p1", bootId: "b1", kind: "melt", side: "left", day: "2026-12-01", who: "", at },
      { id: "w3", pairId: "p1", bootId: "b1", kind: "punch", side: "middle", day: "2026-12-01", who: "", at },
      { id: "w4", pairId: "p1", bootId: "", kind: "punch", side: "both", day: "2026-02-30", who: "", at },
      { id: "w5", pairId: "p1", bootId: "bad id!", kind: "punch", side: "both", day: "2026-12-01", who: "", at },
      { id: "w6", pairId: "p1", bootId: "", kind: "punch", side: "both", day: "2026-12-01", who: "x".repeat(99), at },
    ],
    notes: [
      { id: "n1", pairId: "p1", bootId: "b1", day: "2026-12-01", text: "<img src=x onerror=alert(1)>", at },
      { id: "n2", pairId: "p1", bootId: "b1", day: "2026-12-01", text: "", at },
      { id: "n3", pairId: "p1", bootId: "b1", day: "2026-12-01", text: "a".repeat(400), at },
      { id: "n1", pairId: "p1", bootId: "b1", day: "2026-12-01", text: "same id twice", at },
    ],
  };
  const s = S.cleanSkates(raw);
  assert.deepEqual(s.work.map((w) => w.id), ["w1", "w6"]);
  assert.deepEqual(Object.keys(s.work[0]).sort(), ["at", "bootId", "day", "id", "kind", "pairId", "side", "who"]);
  assert.equal(s.work[1].who.length, S.MAX.shop);
  assert.deepEqual(s.notes.map((n) => n.id), ["n1", "n3"]);
  assert.equal(s.notes[0].text, "<img src=x onerror=alert(1)>", "kept as the words typed; the page only ever shows it as text");
  assert.equal(s.notes[1].text.length, S.MAX.note);
  assert.deepEqual(S.cleanSkates({ ...base, work: "junk", notes: null }).work, []);
});

test("0037: boot work and notes on fit are two more checked lists on the skater's own skates row", async () => {
  const { readFileSync } = await import("node:fs");
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  const sql = read("supabase/migrations/0037_bench_extras.sql");
  assert.match(sql, /alter table public\.skates\s+add column boot_work jsonb not null default '\[\]'::jsonb check \(public\.skates_work_ok\(boot_work\)\)/);
  assert.match(sql, /add column fit_notes jsonb not null default '\[\]'::jsonb check \(public\.skates_notes_ok\(fit_notes\)\)/);
  assert.doesNotMatch(sql, /security definer|grant |create policy|create table/i, "no new powers, tables or rules: the row's own rules cover it");
  /* The limits the database checks are the phone's own. */
  assert.match(sql, /jsonb_array_length\(w\) > 60/);
  assert.ok(S.MAX.work === 60 && S.MAX.workPerPair === 20 && S.MAX.notes === 100 && S.MAX.notesPerPair === 30 && S.MAX.note === 280 && S.MAX.shop === 60);
  assert.match(sql, /\) <= 20;/);
  assert.match(sql, /jsonb_array_length\(n\) > 100/);
  assert.match(sql, /\) <= 30;/);
  assert.match(sql, /skate_text_ok\(x -> 'text', 280\)/);
  assert.match(sql, /skate_text_ok\(x -> 'who', 60\)/);
  assert.match(sql, /array\['at', 'bootId', 'day', 'id', 'kind', 'pairId', 'side', 'who'\]/);
  assert.match(sql, /array\['at', 'bootId', 'day', 'id', 'pairId', 'text'\]/);
  /* The row is read whole by "Download everything", deleted with the account, and closed to everyone else (0029). */
  assert.match(read("public/js/account.js"), /DOWNLOAD_TABLES = \[[^\]]*"skates"/);
  assert.match(read("public/js/account.js"), /sb\.from\(t\)\.select\("\*"\)/);
  assert.match(read("supabase/migrations/0029_skates.sql"), /user_id uuid primary key default auth\.uid\(\) references auth\.users on delete cascade/);
  assert.match(read("supabase/checks/ready.sql"), /\(39, 'The skate bench: boot work and notes on fit/);
  assert.match(read("../.github/workflows/ci.yml"), /supabase\/tests\/bench\.sql/);
});
