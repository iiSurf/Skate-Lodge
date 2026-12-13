/* The week sheet (ROADMAP, Decided, the kiss and cry; drawn and approved 2026-11-29, design/kiss-and-cry.html part 3):
   a week's Monday to Sunday across months, years and leap days; its totals and best moment, picked in one place with
   the season sheet's; when it opens by itself; the goal ring from the database's answers; and the sheet's own rules
   (text only, Reduce Motion), and the four party looks (design/week-sheet-party.html, 2026-12-13): which one a week shows, the line for each kind of week, D's stamps. Every name and number is made up. */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as W from "../public/js/season/week.js";
import * as Z from "../public/js/season/model.js";
import { cleanLog } from "../public/js/practice/log.js";
import { wholeWeek, weekFacts, weekLine, lookFor, LOOKS, headline, stampsFor, shortSpan, weekNumber, still } from "../public/js/game/weeksheet.js";

const root = new URL("../", import.meta.url);
const read = (f) => readFileSync(new URL(f, root), "utf8");

const S = (id, date, minutes, rink, entries = [], savedAt = `${date}T20:00:00.000Z`) => ({ id, date, savedAt, minutes, rink: rink ? { name: rink } : null, entries });
const J = (skillId, landed, fell, stars = 0) => ({ skillId, tries: { landed, "two-footed": 0, "stepped-out": 0, "under-rotated": 0, popped: 0, fell }, stars, target: null, note: "" });
const R = (skillId, stars) => ({ skillId, tries: null, stars, target: null, note: "" });
const LOG = cleanLog({ schema: 1, sessions: [
  S("a", "2026-11-02", 60, "Frosty Pond", [J("j.salchow", 0, 5), R("s.spin", 2)]),
  S("b", "2026-11-03", 45, "Frosty Pond", [J("j.salchow", 0, 4)]),
  S("c", "2026-11-10", 50, "Frosty Pond", [J("j.salchow", 0, 3), R("s.spin", 3)]),
  S("d", "2026-11-12", 70, "Maple Rink", [J("j.salchow", 2, 3), J("j.toe", 4, 1)]),
  S("e", "2026-11-15", 55, "Frosty Pond", [R("s.spin", 3)]),
  S("f", "2026-11-16", 40, "Frosty Pond", []),
  S("g", "2026-12-07", 30, "Maple Rink", []),
] }).sessions;

test("a week runs Monday to Sunday, named as drawn, across months, years and leap days", () => {
  assert.deepEqual(W.weekFrom("2026-11-12", "2026-12-13"), { start: "2026-11-09", end: "2026-11-15", span: "Monday 9 to Sunday 15 November" });
  assert.equal(W.weekFrom("2026-11-09").start, "2026-11-09", "a Monday is its own week's first day");
  assert.equal(W.weekFrom("2026-11-15").start, "2026-11-09", "a Sunday is its week's last day");
  assert.equal(W.weekFrom("2026-11-16").start, "2026-11-16", "and the Monday after starts the next");
  assert.equal(W.weekFrom("2026-12-02", "2026-12-13").span, "Monday 30 November to Sunday 6 December");
  assert.equal(W.weekFrom("2026-01-01", "2026-12-13").span, "Monday 29 December 2025 to Sunday 4 January 2026");
  assert.equal(W.weekFrom("2025-11-12", "2026-12-13").span, "Monday 10 to Sunday 16 November 2025", "another year names it");
  assert.deepEqual([W.weekFrom("2024-02-29").start, W.weekFrom("2024-02-29").end], ["2024-02-26", "2024-03-03"], "a leap day");
  assert.equal(W.weekBefore("2026-12-13").start, "2026-11-30");
  assert.equal(W.weekBefore("2026-12-14").start, "2026-12-07", "on Monday the week before is the one just ended");
  for (let d = "2026-01-01"; d <= "2027-01-07"; d = Z.addDays(d, 1)) {
    const w = W.weekFrom(d);
    assert.ok(w.start <= d && d <= w.end, d);
    assert.equal(new Date(`${w.start}T00:00:00Z`).getUTCDay(), 1, `${d}: starts on a Monday`);
    assert.equal(Z.addDays(w.start, 6), w.end);
  }
});

test("short names on Sessions", () => {
  const t = "2026-12-13";
  assert.equal(W.weekLabel(W.weekFrom("2026-12-10"), t), "This week");
  assert.equal(W.weekLabel(W.weekFrom("2026-12-01"), t), "Last week");
  assert.equal(W.weekLabel(W.weekFrom("2026-11-10"), t), "9–15 Nov");
  assert.equal(W.weekLabel(W.weekFrom("2026-10-28"), t), "26 Oct – 1 Nov");
  assert.equal(W.weekLabel(W.weekFrom("2026-01-01"), t), "29 Dec – 4 Jan 2026");
  assert.deepEqual(W.weeksWithSessions(LOG, t).map((w) => w.start), ["2026-12-07", "2026-11-16", "2026-11-09", "2026-11-02"]);
});

test("a week's totals: sessions, minutes, days, rinks, skills, landings and its best moment", () => {
  const week = W.weekFrom("2026-11-09", "2026-12-13");
  const programs = [{ runs: [["2026-11-08", 9, 9, 9], ["2026-11-11", 2, 1, 0], ["2026-11-16", 5, 0, 0]] }];
  const t = W.weekTotals(week, { sessions: LOG, programs, today: "2026-12-13" });
  assert.equal(t.sessions, 3, "Monday 9 to Sunday 15, both ends counted");
  assert.equal(t.minutes, 50 + 70 + 55);
  assert.equal(t.days, 3);
  assert.equal(t.rinks, 2);
  assert.deepEqual(t.topRink, { name: "Frosty Pond", count: 2 });
  assert.equal(t.skills, 3);
  assert.equal(t.landed, 6);
  assert.deepEqual(t.runs, { clean: 2, all: 3 }, "run-throughs in the week only");
  assert.deepEqual(t.ratedUp.map((r) => [r.skillId, r.from, r.to]), [["s.spin", 2, 3]]);
  assert.equal(t.inARow, 2, "weeks in a row with a session, ending with this one");
  assert.equal(t.thisWeek, false);
  assert.deepEqual(W.bestMoment(t), { kind: "first", skillId: "j.toe", date: "2026-11-12", rink: "Maple Rink", after: 1 });
  assert.equal(W.bestMoment, Z.bestMoment, "one place picks the best moment for the week and the season");
  const words = Z.momentWords({ kind: "first", skillId: "j.salchow", date: "2026-11-12", rink: "Maple Rink", after: 9 }, () => "Salchow", Z.weekday);
  assert.deepEqual(words, { title: "First landed Salchow", sub: "Thursday at Maple Rink, after 9 sessions trying it." });

  const so = W.weekTotals(W.weekFrom("2026-11-16"), { sessions: LOG, today: "2026-11-17" });
  assert.equal(so.thisWeek, true);
  assert.deepEqual([so.sessions, so.minutes, so.inARow], [1, 40, 3]);
  assert.deepEqual(W.bestMoment(so), { kind: "longest", date: "2026-11-16", rink: "Frosty Pond", minutes: 40 });
  const none = W.weekTotals(W.weekFrom("2026-11-23"), { sessions: LOG, today: "2026-12-13" });
  assert.deepEqual([none.sessions, none.minutes, none.inARow, W.bestMoment(none)], [0, 0, 0, null]);
});

test("the sheet opens by itself once, for the week just finished, only when it had sessions", () => {
  assert.equal(W.dueWeek(LOG, "2026-11-16", null)?.start, "2026-11-09", "the Monday after");
  assert.equal(W.dueWeek(LOG, "2026-11-22", null)?.start, "2026-11-09", "any day that week, until it's seen");
  assert.equal(W.dueWeek(LOG, "2026-11-16", "2026-11-09"), null, "once");
  assert.equal(W.dueWeek(LOG, "2026-11-15", null)?.start, "2026-11-02", "on Sunday the week isn't over yet");
  assert.equal(W.dueWeek(LOG, "2026-11-30", null), null, "a week with no sessions opens nothing");
  assert.equal(W.dueWeek(LOG, "2026-12-13", null), null, "and a week further back isn't brought up again");
});

test("the goal ring: this week and last from my_progress, an older week from my_season's rings", () => {
  const p = { goal: 4, streak: 5, freezes: 2, week: { start: "2026-11-16", sessions: 1, off_ice: 0, minutes: 40, goal: 4, met: false, xp: 60 },
    last_week: { start: "2026-11-09", sessions: 3, off_ice: 1, minutes: 175, goal: 3, met: true, xp: 512 } };
  assert.deepEqual(W.ringFor(W.weekFrom("2026-11-10"), p, null), { count: 4, goal: 3, met: true, streak: 5, freezes: 2, offIce: 1, xp: 512, signedIn: true });
  assert.equal(W.ringFor(W.weekFrom("2026-11-10"), { ...p, week: { ...p.week, met: true } }, null).streak, 4, "this week's closed ring isn't last week's");
  assert.deepEqual(W.ringFor(W.weekFrom("2026-11-17"), p, null), { count: 1, goal: 4, met: false, streak: 5, freezes: 2, offIce: 0, xp: 60, signedIn: true });
  assert.equal(W.ringFor(W.weekFrom("2026-11-03"), p, null), null, "an older week needs the rings");
  const older = W.ringFor(W.weekFrom("2026-11-03"), p, ["2026-10-19", "2026-10-26", "2026-11-02"]);
  assert.deepEqual([older.met, older.streak, older.freezes, older.count], [true, 3, null, null]);
  assert.equal(W.ringFor(W.weekFrom("2026-11-03"), p, ["2026-10-26"]).met, false);
  assert.equal(W.ringFor(W.weekFrom("2026-11-10"), { signedIn: false }, []), null, "signed out");
  assert.equal(W.ringFor(W.weekFrom("2026-11-10"), { error: true }, []), null, "offline");
  assert.equal(W.runEndingAt(["2025-12-22", "2025-12-29", "2026-01-05"], "2026-01-05"), 3, "across the new year");
  assert.equal(W.runEndingAt(["2025-12-22", "2026-01-05"], "2026-01-05"), 1);
});

test("the look turns each week, A to D, by the week's Monday, across years", () => {
  assert.deepEqual(LOOKS, ["podium", "lanterns", "didit", "scores"]);
  assert.equal(lookFor("2024-01-01"), "podium", "the fixed Monday is A");
  let m = "2025-12-01";
  const seen = [];
  for (let i = 0; i < 12; i++, m = Z.addDays(m, 7)) seen.push(lookFor(m));
  for (let i = 0; i < 12; i++) assert.equal(LOOKS.indexOf(seen[(i + 1) % 12]), (LOOKS.indexOf(seen[i]) + 1) % 4, `week ${i} to the next`);
  assert.equal(lookFor("2025-12-29"), LOOKS[(LOOKS.indexOf(lookFor("2025-12-22")) + 1) % 4], "the week across the new year is next in turn");
  assert.equal(lookFor("2027-01-04"), LOOKS[(LOOKS.indexOf(lookFor("2026-12-28")) + 1) % 4]);
  assert.equal(lookFor("2023-12-25"), "scores", "a week before the fixed Monday still turns");
  assert.equal(lookFor("2023-12-18"), "didit");
  for (let d = "2026-11-30"; d <= "2026-12-06"; d = Z.addDays(d, 1)) assert.equal(lookFor(d), lookFor("2026-11-30"), `${d}: the same look all week`);
  assert.equal(lookFor(W.weekFrom("2026-12-10").start), lookFor(W.weekFrom("2026-12-10").start), "reopened, the same look");
  const count = Object.fromEntries(LOOKS.map((l) => [l, 0]));
  for (let d = "2026-01-05"; d < "2027-01-04"; d = Z.addDays(d, 7)) count[lookFor(d)]++;
  assert.deepEqual(Object.values(count), [13, 13, 13, 13], "a year's 52 weeks share them evenly");
  assert.equal(shortSpan(W.weekFrom("2026-12-02")), "30 Nov to 6 Dec");
  assert.equal(shortSpan(W.weekFrom("2026-01-01")), "29 Dec 2025 to 4 Jan 2026");
  assert.deepEqual([weekNumber("2026-11-30"), weekNumber("2025-12-29"), weekNumber("2026-12-28")], [49, 1, 53]);
});

test("the kind of week and its line, the same in all four looks", () => {
  const t = (o = {}) => ({ sessions: 3, inARow: 2, thisWeek: false, ...o });
  const R = (o = {}) => ({ count: 3, goal: 3, met: true, streak: 5, freezes: 2, offIce: 0, ...o });
  const line = (tt, r) => {
    const f = weekFacts(tt, r);
    return [f.kind, weekLine(f)];
  };
  assert.deepEqual(line(t(), R()), ["closed", "Five weeks in a row. Every lantern is a week you showed up."], "B's own, with its lanterns");
  const closed = (look, streak = 5) => weekLine(weekFacts(t(), R({ streak })), look);
  assert.equal(closed("podium"), "Five weeks in a row. The flowers are yours.");
  assert.equal(closed("didit"), "Ring closed for the fifth week running. Future you is going to love this.");
  assert.equal(closed("didit", 22), "Ring closed for the 22nd week running. Future you is going to love this.");
  assert.equal(closed("scores"), "Five weeks in a row on the board. Same again next week?");
  /* only B has lanterns: no other look's line or headline mentions them, for any kind of week */
  const kinds = [[t(), R()], [t(), R({ streak: 1 })], [t({ sessions: 2 }), R({ count: 2, met: false, streak: 0 })], [t({ sessions: 1 }), R({ count: 1, met: false })],
    [t({ sessions: 0 }), R({ count: 0, met: false })], [t({ sessions: 0 }), R({ count: 0, met: false, streak: 0 })], [t({ sessions: 1, thisWeek: true }), R({ count: 1, met: false })]];
  for (const look of ["podium", "didit", "scores"])
    for (const [tt, r] of kinds) {
      const f = weekFacts(tt, r);
      assert.doesNotMatch(`${weekLine(f, look)} ${headline(look, f.kind)}`, /lantern/i, `${look} ${f.kind}`);
    }
  assert.deepEqual(line(t(), R({ streak: 1 })), ["first", "Your first closed ring. This is how streaks start."]);
  assert.deepEqual(line(t({ sessions: 2 }), R({ count: 2, met: false, streak: 0 })), ["close", "So close. Two sessions is a real week of skating."]);
  assert.deepEqual(line(t({ sessions: 1 }), R({ count: 1, met: false, streak: 5, freezes: 1 })), ["one", "One session still counts. Next week, two?"], "a freeze held it, as drawn on B's small week");
  assert.deepEqual(line(t({ sessions: 0 }), R({ count: 0, met: false, streak: 5, freezes: 1 })), ["freeze", "Your freeze kept your 5 weeks safe. Back at it Monday?"]);
  assert.deepEqual(line(t({ sessions: 0 }), R({ count: 0, met: false, streak: 0, freezes: 0 })), ["none", "Rest weeks happen. The pond will be here."]);
  assert.deepEqual(line(t({ sessions: 1, thisWeek: true }), R({ count: 1, met: false })), ["sofar", "Two more sessions to close your ring this week."]);
  assert.deepEqual(line(t({ sessions: 25 }), R({ streak: 25 })), ["closed", "25 weeks in a row. Every lantern is a week you showed up."]);
  /* signed out: sessions against the usual 3, weeks in a row with a session, no freezes and so none held */
  const out = weekFacts(t({ sessions: 3, inARow: 2 }), null);
  assert.deepEqual([out.kind, out.goal, out.met, out.streak, out.freezes, out.held, out.ringText], ["closed", 3, true, 2, null, false, "3/3"]);
  assert.equal(weekFacts(t({ sessions: 1, inARow: 4 }), null).kind, "one");
  assert.equal(weekFacts(t({ sessions: 0, inARow: 0 }), null).kind, "none");
  /* an older week from my_season: closed, with no count */
  assert.equal(weekFacts(t(), { count: null, goal: 4, met: true, streak: 3, freezes: null }).ringText, "✓");
  assert.equal(weekFacts(t({ sessions: 2 }), R({ count: 2, goal: 3, met: false })).fill, 2 / 3);
  /* every look has a headline for every kind */
  for (const l of LOOKS) for (const k of ["closed", "first", "close", "one", "freeze", "none", "sofar"]) assert.ok(headline(l, k), `${l} ${k}`);
  assert.equal(headline("didit", "one"), "You showed\nup!");
  assert.equal(headline("lanterns", "one"), "You still\nlit a lantern");
  assert.equal(headline("podium", "closed"), "Take a bow");
  /* D's stamps: only what was earned */
  const ids = (f, b) => stampsFor(f, b).map((x) => x.id);
  assert.deepEqual(ids(weekFacts(t(), R()), { kind: "first", skill: "Salchow" }), ["ring", "streak", "first"]);
  assert.deepEqual(ids(weekFacts(t({ sessions: 1 }), R({ count: 1, met: false, streak: 5 })), null), ["showed", "streak", "freeze"]);
  assert.deepEqual(ids(weekFacts(t({ sessions: 1 }), R({ count: 1, met: false, streak: 0 })), { kind: "longest" }), ["showed"]);
  assert.deepEqual(ids(weekFacts(t({ sessions: 0 }), R({ count: 0, met: false, streak: 0 })), null), [], "nothing earned, no stamp");
});

test("the whole week's counts", () => {
  const t = W.weekTotals(W.weekFrom("2026-11-09"), { sessions: LOG, today: "2026-12-13" });
  const rows = Object.fromEntries(wholeWeek(t, null).map(([k, v]) => [k, v]));
  assert.deepEqual(rows, { "Days on the ice": "3", Rinks: "2", "Skills practiced": "3", "Jumps and moves landed": "6", "Skills rated up": "1", "First landings": "2", "Longest session": "1h 10m" });
});

test("Reduce Motion: the finished scene, still, with no roll, no thump and no buzz", () => {
  const before = globalThis.matchMedia;
  try {
    globalThis.matchMedia = (q) => ({ matches: q === "(prefers-reduced-motion: reduce)" });
    assert.equal(still(), true);
    globalThis.matchMedia = () => ({ matches: false });
    assert.equal(still(), false);
  } finally {
    globalThis.matchMedia = before;
  }
  const src = read("public/js/game/weeksheet.js");
  assert.match(src, /let finished = still\(\);/, "with Reduce Motion the sheet starts finished");
  assert.match(src, /if \(!finished && rolls\.length\)/, "and the board doesn't roll");
  assert.match(src, /!finished && !still\(\) && typeof navigator\.vibrate === "function" && navigator\.userActivation\?\.hasBeenActive\) navigator\.vibrate/, "the buzz only where the browser allows, never with Reduce Motion");
  const css = read("public/css/week.css");
  assert.match(css, /prefers-reduced-motion: reduce\) \{\n  \.wk \*, \.wk \*::before, \.wk \*::after \{ animation: none !important; transition: none !important; \}/);
  assert.match(css, /\.wk-now \.wk-e[^{]*\{ animation: none !important; \}/, "a tap skips to the finished scene");
  /* every entry animation ends where the still scene is: no animation class sets a hidden resting state */
  for (const cls of ["wk-rise", "wk-fade", "wk-fill", "wk-gift", "wk-fw", "wk-lit", "wk-pop", "wk-out", "wk-unfurl", "wk-slam"])
    assert.doesNotMatch(css, new RegExp(`\\.${cls} \\{[^}]*opacity: 0`), cls);
});

test("the sheet puts everything on the page as text, has a Reduce Motion off state, and is opened from three places", () => {
  const src = read("public/js/game/weeksheet.js");
  assert.doesNotMatch(src, /innerHTML|insertAdjacentHTML|outerHTML/);
  assert.doesNotMatch(src, /setAttribute\(\s*"style"|"style":|\bstyle: |\.style\s*=|cssText/, "no style attribute: the page allows only its own style files");
  assert.match(src, /prefers-reduced-motion: reduce/);
  assert.match(src, /\/css\/week\.css/);
  assert.match(read("public/js/home.js"), /maybeShowWeek/);
  assert.match(read("public/js/practice.js"), /maybeShowWeek/);
  assert.match(read("public/js/sessions.js"), /openWeek/);
  assert.match(read("public/js/account/clear.js"), /skatelodge\.week\.seen\.v1/, "the note is cleared at sign-out");
});
