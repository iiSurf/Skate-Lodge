/* Skaters' session reports on the rinks page: the right slot, plain words, and nothing from fewer than the server allows. */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { partOf, dowOf, sayFor, reportFor, linesForRink, historyFor } from "../public/js/reports.js";

const reports = [
  { rinkId: "kent", dow: 6, part: "evening", reports: 4, quiet: 3, busy: 0, packed: 1, fresh: 2, fine: 2, rough: 0 },
  { rinkId: "kent", dow: 2, part: "morning", reports: 1, quiet: 1, busy: 0, packed: 0, fresh: 1, fine: 0, rough: 0 },
  { rinkId: "kent", dow: 3, part: "afternoon", reports: 3, quiet: 1, busy: 1, packed: 1, fresh: 0, fine: 0, rough: 0 },
];

test("a session's slot matches the database's: day of the week and part of the day", () => {
  assert.equal(partOf("06:30"), "morning");
  assert.equal(partOf("12:00"), "afternoon");
  assert.equal(partOf("16:59"), "afternoon");
  assert.equal(partOf("17:00"), "evening");
  assert.equal(dowOf("2026-11-28"), 6, "a Saturday");
  assert.equal(dowOf("2026-11-29"), 7, "a Sunday");
  assert.equal(reportFor(reports, "kent", "2026-11-28", "09:00"), null);
  assert.equal(reportFor(reports, "bremerton", "2026-11-28", "19:00"), null);
});

test("from the first report (the owner, 2026-11-30): one report says so, more say usually, a split says mixed", () => {
  assert.equal(sayFor(reportFor(reports, "kent", "2026-11-28", "19:00")), "Skaters say: usually quiet · ice mixed");
  assert.equal(sayFor(reports[1]), "1 skater said: quiet · ice fresh");
  assert.equal(sayFor(reports[2]), "Skaters say: mixed");
  assert.equal(sayFor({ reports: 0 }), "");
});

test("the history is counts with no dates, for dots and for screen readers", () => {
  const h = historyFor(reports[0]);
  assert.deepEqual(h.rows.map((r) => [r.label, r.n]), [["Quiet", 3], ["Busy", 0], ["Packed", 1], ["Ice Fresh", 2], ["Ice Fine", 2], ["Ice Rough", 0]]);
  assert.equal(h.sentence, "Last 8 weeks, 4 reports: quiet 3 times, packed once; ice fresh twice, fine twice.");
  assert.ok(!/\d{4}-\d{2}|week of/i.test(JSON.stringify(h)), "no dates");
  assert.deepEqual(linesForRink(reports, "kent"), ["Tuesday mornings: quiet · ice fresh (1 report)", "Wednesday afternoons: mixed (3 reports)", "Saturday evenings: usually quiet · ice mixed (4 reports)"]);
});

test("the report questions and the summary carry no skater: the page sends only the session and two choices", () => {
  const auto = readFileSync(new URL("../public/js/account/auto.js", import.meta.url), "utf8");
  assert.match(auto, /rpc\("report_session", \{ p_session: String\(sessionId\)\.slice\(0, 80\), p_busy: busy, p_ice: ice \}\)/);
  const sql = readFileSync(new URL("../supabase/migrations/0009_session_reports.sql", import.meta.url), "utf8");
  const table = sql.slice(sql.indexOf("create table public.session_reports"), sql.indexOf(");", sql.indexOf("create table public.session_reports")));
  assert.ok(!/user_id|session_id/.test(table), "a report row has no skater and no session");
});
