/* The season sheet (ROADMAP, Decided, the kiss and cry; 0041): a season's first and last day for any start month,
   across the new year and leap years; the season start month kept and synced like the look; the totals and the best
   moment from the skater's own records; and the sheet's own rules (text only, Reduce Motion). */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as Z from "../public/js/season/model.js";
import { cleanLog } from "../public/js/practice/log.js";

const root = new URL("../", import.meta.url);
const read = (f) => readFileSync(new URL(f, root), "utf8");

test("the start month: 1 to 12 only, July when there is none", () => {
  for (const [v, want] of [[1, 1], [12, 12], ["7", 7], [" 9 ", 9], [0, null], [13, null], [6.5, null], ["July", null], [null, null], ["1e1", null], [-3, null]]) {
    assert.equal(Z.cleanMonth(v), want, String(v));
  }
  assert.equal(Z.monthOrDefault(null), 7);
  assert.equal(Z.monthOrDefault("13"), 7);
  assert.equal(Z.monthOrDefault(3), 3);
});

test("a July season runs from 1 July to 30 June, across the new year", () => {
  assert.deepEqual(pick(Z.seasonOf("2026-12-13", 7)), { start: "2026-07-01", end: "2027-06-30", name: "2026 to 2027" });
  assert.deepEqual(pick(Z.seasonOf("2026-06-30", 7)), { start: "2025-07-01", end: "2026-06-30", name: "2025 to 2026" });
  assert.deepEqual(pick(Z.seasonOf("2026-07-01", 7)), { start: "2026-07-01", end: "2027-06-30", name: "2026 to 2027" });
  assert.deepEqual(pick(Z.seasonOf("2026-01-01")), { start: "2025-07-01", end: "2026-06-30", name: "2025 to 2026" }, "July by default");
  assert.equal(Z.seasonOf("2026-03-02", 7).span, "July 2025 to June 2026");
});

test("every start month: twelve months long, no day missed or counted twice", () => {
  for (let m = 1; m <= 12; m++) {
    for (const day of ["2023-01-01", "2024-02-29", "2024-03-01", "2025-06-15", "2026-12-31", "2099-12-31"]) {
      const s = Z.seasonOf(day, m);
      assert.ok(s.start <= day && day <= s.end, `${day} is in its season (month ${m})`);
      assert.equal(s.start.slice(5), `${String(m).padStart(2, "0")}-01`);
      assert.equal(Z.addDays(s.end, 1), Z.seasonOf(Z.addDays(s.end, 1), m).start, "the next day starts the next season");
      assert.equal(Z.seasonBefore(day, m).end, Z.addDays(s.start, -1), "the season before ends the day before");
      const days = (Date.parse(`${s.end}T00:00:00Z`) - Date.parse(`${s.start}T00:00:00Z`)) / 864e5 + 1;
      assert.ok(days === 365 || days === 366, `${days} days`);
    }
  }
  assert.deepEqual(pick(Z.seasonOf("2026-05-04", 1)), { start: "2026-01-01", end: "2026-12-31", name: "2026" });
  assert.equal(Z.seasonOf("2026-05-04", 1).span, "January 2026 to December 2026");
  assert.deepEqual(pick(Z.seasonOf("2026-12-31", 12)), { start: "2026-12-01", end: "2027-11-30", name: "2026 to 2027" });
  assert.deepEqual(pick(Z.seasonOf("2026-11-30", 12)), { start: "2025-12-01", end: "2026-11-30", name: "2025 to 2026" });
});

test("leap years: a season starting in March ends on 29 February when there is one", () => {
  assert.equal(Z.seasonOf("2024-02-10", 3).end, "2024-02-29");
  assert.equal(Z.seasonOf("2024-02-29", 3).start, "2023-03-01");
  assert.equal(Z.seasonOf("2025-02-10", 3).end, "2025-02-28");
  assert.equal(Z.seasonOf("2100-02-10", 3).end, "2100-02-28", "2100 is not a leap year");
  assert.equal(Z.seasonOf("2000-02-10", 3).end, "2000-02-29", "2000 is");
  assert.equal(Z.addDays("2024-02-28", 1), "2024-02-29");
  assert.equal(Z.weekOf("2026-12-13"), "2026-12-07", "a Sunday's week starts the Monday before");
  assert.equal(Z.weekOf("2026-01-01"), "2025-12-29", "across the new year");
});

function pick(s) {
  return { start: s.start, end: s.end, name: s.name };
}

/* A small log with made-up rinks. */
const S = (id, date, minutes, rink, entries = [], savedAt = `${date}T20:00:00.000Z`) => ({ id, date, savedAt, minutes, rink: rink ? { name: rink } : null, entries });
const J = (skillId, landed, fell, stars = 0) => ({ skillId, tries: { landed, "two-footed": 0, "stepped-out": 0, "under-rotated": 0, popped: 0, fell }, stars, target: null, note: "" });
const R = (skillId, stars) => ({ skillId, tries: null, stars, target: null, note: "" });
const LOG = [
  S("a", "2025-05-02", 60, "Frosty Pond", [J("j.salchow", 0, 5), R("s.spin", 2)]),
  S("b", "2025-07-01", 45, "Frosty Pond", [J("j.salchow", 0, 4), R("s.spin", 2)]),
  S("c", "2025-07-09", 90, "Maple Rink", [J("j.salchow", 2, 3), R("s.spin", 3)]),
  S("d", "2025-07-16", 30, "Frosty Pond", [J("j.toe", 1, 1), R("s.spin", 4), R("m.mohawk", 1)]),
  S("e", "2025-08-20", 120, "Frosty Pond", [J("j.salchow", 3, 1)]),
  S("f", "2026-06-30", 50, null, [R("m.mohawk", 2)]),
  S("g", "2026-07-01", 60, "Maple Rink", [J("j.loop", 1, 0)]),
];

test("a season's totals: sessions, hours, rinks, skills rated up, first landings, run-throughs, weeks in a row", () => {
  const season = Z.seasonOf("2026-01-01", 7);
  const programs = [{ runs: [["2025-06-30", 9, 9, 9], ["2025-07-10", 2, 1, 1], ["2026-06-30", 1, 0, 0], ["2026-07-01", 5, 0, 0]] }, { runs: [["2025-08-01", 0, 2, 0], ["bad", 4, 4, 4]] }];
  const t = Z.seasonTotals(season, { sessions: cleanLog({ schema: 1, sessions: LOG }).sessions, programs, today: "2026-12-13" });
  assert.equal(t.sessions, 5, "1 July 2025 to 30 June 2026, both ends counted");
  assert.equal(t.minutes, 45 + 90 + 30 + 120 + 50);
  assert.equal(t.rinks, 2);
  assert.deepEqual(t.topRink, { name: "Frosty Pond", count: 3 });
  assert.deepEqual(t.ratedUp.map((r) => [r.skillId, r.from, r.to]).sort(), [["m.mohawk", 1, 2], ["s.spin", 2, 4]], "a first rating isn't a rating up; from the best before");
  assert.deepEqual(t.firsts.map((f) => [f.skillId, f.date, f.after]), [["j.salchow", "2025-07-09", 3], ["j.toe", "2025-07-16", 1]], "a jump landed again later isn't a first");
  assert.deepEqual(t.runs, { clean: 3, all: 7 }, "run-throughs in the season only");
  assert.equal(t.weeks, 3, "the weeks of 30 June, 7 July and 14 July 2025");
  assert.deepEqual(t.longest, { minutes: 120, date: "2025-08-20", rink: "Frosty Pond" });
  assert.equal(t.over, true);
  assert.deepEqual(Z.bestMoment(t), { kind: "first", skillId: "j.toe", date: "2025-07-16", rink: "Frosty Pond", after: 1 });
});

test("the season so far stops at today, and an empty season has no best moment", () => {
  const now = Z.seasonOf("2026-12-13", 7);
  const t = Z.seasonTotals(now, { sessions: [...LOG, S("h", "2026-12-20", 60, "Maple Rink")], today: "2026-12-13" });
  assert.equal(t.sessions, 1, "a session dated after today isn't counted yet");
  assert.equal(t.over, false);
  assert.deepEqual(t.firsts.map((f) => f.skillId), ["j.loop"]);
  const none = Z.seasonTotals(Z.seasonOf("2020-01-01", 7), { sessions: LOG });
  assert.deepEqual([none.sessions, none.minutes, none.rinks, none.topRink, none.weeks], [0, 0, 0, null, 0]);
  assert.equal(Z.bestMoment(none), null);
});

test("the best moment: a first landing, then a skill rated Solid, then the biggest rating up, then the longest session", () => {
  const base = { firsts: [], ratedUp: [], longest: { minutes: 95, date: "2026-01-02", rink: "" } };
  assert.equal(Z.bestMoment(base).kind, "longest");
  const up = [{ skillId: "a", from: 1, to: 3, date: "2026-01-01" }, { skillId: "b", from: 1, to: 2, date: "2026-02-01" }];
  assert.equal(Z.bestMoment({ ...base, ratedUp: up }).skillId, "a", "the biggest step up");
  assert.equal(Z.bestMoment({ ...base, ratedUp: [...up, { skillId: "c", from: 3, to: 4, date: "2025-12-01" }] }).skillId, "c", "Solid wins");
  assert.equal(Z.bestMoment({ ...base, ratedUp: up, firsts: [{ skillId: "j", date: "2026-03-01", rink: "", after: 4 }] }).kind, "first");
});

test("the longest run of weeks in a row", () => {
  assert.equal(Z.longestRun([]), 0);
  assert.equal(Z.longestRun(["2026-01-05"]), 1);
  assert.equal(Z.longestRun(["2026-01-05", "2026-01-12", "2026-01-26", "2026-02-02", "2026-02-09", "2026-01-12"]), 3);
  assert.equal(Z.longestRun(["2025-12-22", "2025-12-29", "2026-01-05"]), 3, "across the new year");
});

test("the sheet opens by itself once, for the season just finished, only when it had sessions", () => {
  const log = cleanLog({ schema: 1, sessions: LOG }).sessions;
  assert.equal(Z.dueSeason(log, 7, "2026-07-02", null)?.start, "2025-07-01");
  assert.equal(Z.dueSeason(log, 7, "2026-12-13", null)?.start, "2025-07-01", "still waiting if it hasn't been seen");
  assert.equal(Z.dueSeason(log, 7, "2026-07-02", "2025-07-01"), null, "once");
  assert.equal(Z.dueSeason(log, 7, "2026-06-30", null)?.start, "2024-07-01", "the day before, the season before that");
  assert.equal(Z.dueSeason(log, 1, "2026-01-05", null)?.start, "2025-01-01");
  assert.equal(Z.dueSeason(log, 7, "2028-07-02", null), null, "a season with no sessions opens nothing");
  assert.deepEqual(Z.seasonsWithSessions(log, 7, "2026-12-13").map((s) => s.name), ["2026 to 2027", "2025 to 2026", "2024 to 2025"]);
});

test("the start month is a setting kept in the account like the look, and only when it's set", () => {
  const rec = read("public/js/account/records.js");
  assert.match(rec, /season_month/);
  const sql = read("supabase/migrations/0041_season_month.sql");
  assert.match(sql, /season_month smallint constraint phone_settings_season_month check \(season_month between 1 and 12\)/);
  assert.match(sql, /revoke execute on function public\.my_season\(date, date\) from public, anon/);
  assert.match(read("supabase/checks/ready.sql"), /0041/);
  assert.match(read("../.github/workflows/ci.yml"), /supabase\/tests\/season\.sql/);
});

test("the sheet puts everything on the page as text, and has a Reduce Motion off state", () => {
  const src = read("public/js/game/seasonsheet.js");
  assert.doesNotMatch(src, /innerHTML|insertAdjacentHTML|outerHTML/);
  assert.match(src, /prefers-reduced-motion: reduce/);
  assert.match(read("public/css/game.css"), /prefers-reduced-motion: reduce[\s\S]*\.kc-rows li/);
});
