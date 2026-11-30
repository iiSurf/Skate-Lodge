/* Skaters' session reports on the rinks page: the right slot, plain words, and nothing from fewer than the server allows. */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { partOf, dowOf, sayFor, reportFor, linesForRink } from "../public/js/reports.js";

const reports = [
  { rinkId: "kent", dow: 6, part: "evening", reports: 7, busy: "quiet", ice: null },
  { rinkId: "kent", dow: 2, part: "morning", reports: 5, busy: null, ice: "fresh" },
  { rinkId: "kent", dow: 3, part: "afternoon", reports: 6, busy: null, ice: null },
];

test("a session's slot matches the database's: day of the week and part of the day", () => {
  assert.equal(partOf("06:30"), "morning");
  assert.equal(partOf("12:00"), "afternoon");
  assert.equal(partOf("16:59"), "afternoon");
  assert.equal(partOf("17:00"), "evening");
  assert.equal(dowOf("2026-11-28"), 6, "a Saturday");
  assert.equal(dowOf("2026-11-29"), 7, "a Sunday");
  assert.equal(sayFor(reportFor(reports, "kent", "2026-11-28", "19:00")), "Skaters say: usually quiet");
  assert.equal(reportFor(reports, "kent", "2026-11-28", "09:00"), null);
  assert.equal(reportFor(reports, "bremerton", "2026-11-28", "19:00"), null);
});

test("only slots with something to say are shown, in plain words", () => {
  assert.deepEqual(linesForRink(reports, "kent"), ["Tuesday mornings: ice usually fresh", "Saturday evenings: usually quiet"]);
  assert.equal(sayFor(reports[2]), "", "no answer reached 60%");
  assert.deepEqual(linesForRink([], "kent"), []);
});

test("the report questions and the summary carry no skater: the page sends only the session and two choices", () => {
  const auto = readFileSync(new URL("../public/js/account/auto.js", import.meta.url), "utf8");
  assert.match(auto, /rpc\("report_session", \{ p_session: String\(sessionId\)\.slice\(0, 80\), p_busy: busy, p_ice: ice \}\)/);
  const sql = readFileSync(new URL("../supabase/migrations/0009_session_reports.sql", import.meta.url), "utf8");
  const table = sql.slice(sql.indexOf("create table public.session_reports"), sql.indexOf(");", sql.indexOf("create table public.session_reports")));
  assert.ok(!/user_id|session_id/.test(table), "a report row has no skater and no session");
});
