/* Session history (0039; design/session-history.html): a timed session's start and end times kept and synced, never
   shown to a coach; sore spots and journal pages tied to their session; ice time added by hand; and the Sessions
   page's own rules (weeks, the summary, what was recorded in a session, the blade time it added, "Your ice time"). */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import * as M from "../public/js/sessions/model.js";
import * as S from "../public/js/skates/model.js";
import * as C from "../public/js/skates/clock.js";
import { cleanLog, cleanTimes } from "../public/js/practice/log.js";
import { sessionRow, sessionFromRows } from "../public/js/account/sync.js";
import { cleanAches, addAche } from "../public/js/practice/aches.js";
import { cleanPage, sessionFor } from "../public/js/journal/model.js";
import { pageRow, pageFromRow } from "../public/js/journal/sync.js";

const root = new URL("../", import.meta.url);
const read = (f) => readFileSync(new URL(f, root), "utf8");
const T = (iso) => Date.parse(iso);

/* A phone's storage, for the store's own functions. */
function phone(entries = {}) {
  const store = new Map(Object.entries(entries));
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  return store;
}

test("a session keeps its start and end only when both are real, the end after the start, within 600 minutes", () => {
  const base = { id: "a", date: "2026-12-12", minutes: 85, entries: [] };
  const ok = cleanLog({ schema: 1, sessions: [{ ...base, startedAt: "2026-12-13T03:15:00Z", endedAt: "2026-12-13T04:40:00Z" }] }).sessions[0];
  assert.equal(ok.startedAt, "2026-12-13T03:15:00.000Z");
  assert.equal(ok.endedAt, "2026-12-13T04:40:00.000Z");
  for (const [a, b, why] of [
    ["2026-12-13T03:15:00Z", null, "a start with no end"],
    [null, "2026-12-13T04:40:00Z", "an end with no start"],
    ["2026-12-13T04:40:00Z", "2026-12-13T03:15:00Z", "an end before the start"],
    ["2026-12-13T03:15:00Z", "2026-12-13T03:15:00Z", "an end at the start"],
    ["2026-12-13T03:00:00Z", "2026-12-13T13:01:00Z", "601 minutes"],
    ["1999-12-31T23:00:00Z", "2000-01-01T01:00:00Z", "before 2000"],
    ["at the rink", "2026-12-13T04:40:00Z", "words"],
  ]) {
    const s = cleanLog({ schema: 1, sessions: [{ ...base, startedAt: a, endedAt: b }] }).sessions[0];
    assert.equal(s.startedAt, undefined, why);
    assert.equal(s.endedAt, undefined, why);
  }
  assert.deepEqual(cleanTimes("2026-12-12T08:00:00Z", "2026-12-12T18:00:00Z"), { startedAt: "2026-12-12T08:00:00.000Z", endedAt: "2026-12-12T18:00:00.000Z" }, "exactly 600 minutes is fine");
  assert.equal("startedAt" in cleanLog({ schema: 1, sessions: [base] }).sessions[0], false, "a session from before has no times, not empty ones");
});

test("End session offers the start and the end, but not for a clock left on or under a minute", () => {
  const clock = C.startClock("p1", T("2026-12-12T19:15:00Z"));
  assert.deepEqual(C.ending(clock, 60, T("2026-12-12T20:40:00Z")).times, { startedAt: "2026-12-12T19:15:00.000Z", endedAt: "2026-12-12T20:40:00.000Z" });
  assert.equal(C.ending(clock, 60, T("2026-12-12T23:30:00Z")).times, null, "past 4 hours: the times wouldn't be true");
  assert.equal(C.ending(clock, 60, T("2026-12-12T19:15:20Z")).times, null, "under a minute");
});

test("saving a timed session keeps its times in the practice log, and they go to the account and come back", async () => {
  const store = phone();
  const { saveTimed, PRACTICE_KEY } = await import("../public/js/skates/store.js");
  const r = saveTimed({ day: "2026-12-12", minutes: 85, pairId: "p1", times: { startedAt: "2026-12-12T19:15:00Z", endedAt: "2026-12-12T20:40:00Z" } }, new Date("2026-12-12T20:41:00Z"));
  assert.ok(r.session);
  const kept = cleanLog(JSON.parse(store.get(PRACTICE_KEY))).sessions[0];
  assert.equal(kept.startedAt, "2026-12-12T19:15:00.000Z");
  assert.equal(kept.endedAt, "2026-12-12T20:40:00.000Z");
  const row = sessionRow(kept, "2026-11-01T00:00:00Z");
  assert.equal(row.started_at, kept.startedAt);
  assert.equal(row.ended_at, kept.endedAt);
  const back = sessionFromRows({ ...row, started_at: "2026-12-12T19:15:00+00:00", ended_at: "2026-12-12T20:40:00+00:00" }, []);
  assert.equal(cleanLog({ schema: 1, sessions: [back] }).sessions[0].startedAt, kept.startedAt);
  /* A session without times sends no times at all, so it never clears them (and an account before 0039 still takes it). */
  const typed = sessionRow({ ...kept, startedAt: undefined, endedAt: undefined }, "2026-11-01T00:00:00Z");
  assert.equal("started_at" in typed || "ended_at" in typed, false);
  assert.equal("startedAt" in sessionFromRows({ ...typed, started_at: null, ended_at: null }, []), false);
});

test("Practice keeps a timed session's times when it is saved again there", () => {
  const src = read("public/js/practice.js");
  assert.match(src, /if \(stored\.startedAt\) Object\.assign\(fresh, \{ startedAt: stored\.startedAt, endedAt: stored\.endedAt \}\);/);
});

test("the coach never sees the times: coach_view names its columns, and no function returns a session row whole", () => {
  const files = readdirSync(new URL("supabase/migrations/", root)).filter((f) => /^\d{4}_.*\.sql$/.test(f)).sort();
  const sql = files.map((f) => read(`supabase/migrations/${f}`)).join("\n");
  const views = [...sql.matchAll(/create (?:or replace )?function public\.coach_view\([\s\S]*?\n\$\$;/g)].map((m) => m[0]);
  assert.ok(views.length >= 1, "coach_view found");
  for (const v of views) {
    assert.doesNotMatch(v, /started_at|ended_at/, "coach_view never reads the times");
    assert.doesNotMatch(v, /\bs\.\*|to_jsonb\(s\d?\)|row_to_json/, "coach_view never returns a session row whole");
  }
  /* 0039 grants nothing, and nothing after it names a session's times outside the skater's own rows. started_at is only
     a session's; ended_at is also when a schedule change or a shop suggestion ended (0017, 0031), which 0046 replaces
     functions about, so for ended_at it is every function that reads practice_sessions that must not name it. */
  for (const f of files.filter((x) => x >= "0040")) {
    const text = read(`supabase/migrations/${f}`);
    assert.doesNotMatch(text, /started_at/, f);
    for (const body of text.split(/^create (?:or replace )?function /m).slice(1)) {
      /* The time to sharpen asks when a session ended (0085). It gives back one number of minutes, and no skater may run it
         (tests/sharpen.sql checks that). */
      if (body.startsWith("public.blade_minutes(")) {
        assert.match(body, /^public\.blade_minutes\(u uuid, p jsonb, sharps jsonb\)\nreturns integer /, f);
        continue;
      }
      if (/practice_sessions/.test(body)) assert.doesNotMatch(body.slice(0, body.indexOf("\n$$;")), /ended_at/, `${f}: ${body.slice(0, 60)}`);
    }
    if (f < "0046") assert.doesNotMatch(text, /ended_at/, f);
  }
  const m39 = read("supabase/migrations/0039_session_times.sql");
  assert.doesNotMatch(m39, /\bgrant\b/i);
  assert.match(m39, /ended_at <= started_at \+ interval '600 minutes'/);
  assert.match(m39, /revoke execute on function public\.journal_own_session\(\) from public, anon, authenticated;/);
  assert.match(m39, /on delete set null \(session_id\)/);
  /* The coach's page shows what coach_view gives, nothing about times. */
  assert.doesNotMatch(read("public/js/coach.js"), /startedAt|started_at|endedAt|ended_at/);
});

test("CI runs the SQL test, and the readiness check has a row for 0039", () => {
  assert.match(read("../.github/workflows/ci.yml"), /supabase\/tests\/session_times\.sql/);
  assert.match(read("supabase/checks/ready.sql"), /\(41, 'Session history:/);
});

test("a sore spot noted after a save keeps its session; anything odd is dropped, never the note", () => {
  const d = addAche(cleanAches(null), { date: "2026-12-12", spot: "knee", side: "left", session: "8d1f-aa" });
  assert.deepEqual(d.aches, [{ date: "2026-12-12", spot: "knee", side: "left", session: "8d1f-aa" }]);
  const odd = cleanAches({ aches: [{ date: "2026-12-12", spot: "knee", side: "left", session: "<b>x</b>" }, { date: "2026-12-12", spot: "hip", side: "both", session: 5 }] });
  assert.deepEqual(odd.aches.map((a) => a.spot).sort(), ["hip", "knee"], "the notes stay");
  for (const a of odd.aches) assert.equal("session" in a, false);
  assert.match(read("public/js/practice.js"), /askSore\(session\.date, session\.id\)/);
});

test("a journal page belongs to the only session that day, or the one just saved; otherwise to none", () => {
  const now = T("2026-12-12T21:00:00Z");
  const one = [{ id: "s1", date: "2026-12-12", savedAt: "2026-12-12T09:00:00.000Z" }];
  assert.equal(sessionFor(one, "2026-12-12", now), "s1");
  assert.equal(sessionFor(one, "2026-12-11", now), null);
  const two = [...one, { id: "s2", date: "2026-12-12", savedAt: "2026-12-12T20:30:00.000Z" }];
  assert.equal(sessionFor(two, "2026-12-12", now), "s2", "the one just saved");
  assert.equal(sessionFor(two, "2026-12-12", T("2026-12-13T12:00:00Z")), null, "several, none just saved: matched by the day");
  const p = cleanPage({ program: "prog-1", day: "2026-12-12", words: "held it", session: "s2" });
  assert.equal(p.session, "s2");
  assert.equal(pageRow(p).session_id, "s2");
  assert.equal(pageFromRow({ ...pageRow(p), session_id: "s2" }, "u1").session, "s2");
  const none = cleanPage({ program: "prog-1", day: "2026-12-12", words: "held it", session: "<script>" });
  assert.equal("session" in none, false);
  assert.equal("session_id" in pageRow(none), false, "no session sent when there is none");
});

test("+ Add ice time saves an untimed session on the pair, which the blade counts", async () => {
  const store = phone();
  const { addIceTime, PRACTICE_KEY } = await import("../public/js/skates/store.js");
  const now = new Date();
  const day = M.isoDay(now);
  const r = addIceTime({ day, minutes: 75, pairId: "p1" }, now);
  assert.ok(r.session, JSON.stringify(r));
  const log = cleanLog(JSON.parse(store.get(PRACTICE_KEY)));
  assert.deepEqual([log.sessions[0].minutes, log.sessions[0].skates, log.sessions[0].timed, log.sessions[0].entries.length], [75, "p1", false, 0]);
  const skates = S.addPair(S.emptySkates(), { id: "p1", bootId: "b1", kind: "classic" }, Date.now() - 86400000);
  assert.equal(S.bladeMinutes(skates, skates.pairs[0], log.sessions), 75);
  assert.ok(addIceTime({ day, minutes: 0, pairId: "p1" }, now).error, "nothing to add");
  assert.ok(addIceTime({ day, minutes: 601, pairId: "p1" }, now).error, "over 10 hours");
  assert.ok(addIceTime({ day: "2999-01-01", minutes: 30, pairId: "p1" }, now).error, "a day ahead");
  assert.ok(addIceTime({ day: "1999-01-01", minutes: 30, pairId: "p1" }, now).error, "before 2000");
  assert.match(read("public/skates.html"), /id="add-time">(?:(?!<\/button>)[\s\S])*<b>Add ice time<\/b>/);
});

test("sessions by week, newest first, with a week, month or year summary and the rink skated most", () => {
  const today = "2026-12-12"; // a Saturday
  const s = (id, date, minutes, rink, extra = {}) => ({ id, date, minutes, rink: rink ? { id: "x", name: rink } : null, entries: [], savedAt: `${date}T20:00:00.000Z`, ...extra });
  const list = [s("a", "2026-12-07", 60, "Cedar"), s("b", "2026-12-12", 85, "Cedar"), s("c", "2026-12-10", 90, "Lake"), s("d", "2026-12-04", 90, "Pine"), s("e", "2026-11-01", 30, "Cedar")];
  const weeks = M.byWeek(list, today);
  assert.deepEqual(weeks.map((w) => w.label), ["This week", "Last week", "Week of Oct 26"]);
  assert.deepEqual(weeks[0].sessions.map((x) => x.id), ["b", "c", "a"]);
  assert.equal(weeks[0].minutes, 235);
  assert.deepEqual(M.summary(list, "week", today), { count: 3, minutes: 235, rink: { name: "Cedar", count: 2 } });
  assert.equal(M.summary(list, "month", today).count, 4);
  assert.equal(M.summary(list, "year", today).count, 5);
  assert.equal(M.hm(85), "1h 25m");
  assert.equal(M.hm(60), "1h 00m");
  assert.equal(M.hm(45), "45m");
  assert.equal(M.hours(2880), "48h");
  assert.equal(M.rinkColors(list).get("Cedar"), M.RINK_COLORS[0], "the most skated rink is blue, as drawn");
});

test("a time range reads as drawn: one am or pm when both share it", () => {
  const at = (h, m) => new Date(2026, 11, 12, h, m).toISOString();
  assert.equal(M.timeRange({ startedAt: at(19, 15), endedAt: at(20, 40) }), "7:15 to 8:40 pm");
  assert.equal(M.timeRange({ startedAt: at(11, 30), endedAt: at(13, 0) }), "11:30 am to 1:00 pm");
  assert.equal(M.timeRange({}), "");
});

test("what was recorded goes to its own session, or else to that day's last session", () => {
  const sessions = [
    { id: "am", date: "2026-12-12", minutes: 60, savedAt: "2026-12-12T15:00:00.000Z", entries: [] },
    { id: "pm", date: "2026-12-12", minutes: 85, savedAt: "2026-12-13T04:40:00.000Z", entries: [] },
  ];
  const got = M.recorded(sessions, {
    aches: [{ date: "2026-12-12", spot: "knee", side: "left", session: "am" }, { date: "2026-12-12", spot: "hip", side: "both" }, { date: "2026-12-01", spot: "hip", side: "both" }],
    pages: [{ program: "p", day: "2026-12-12", session: "am" }, { program: "q", day: "2026-12-12" }],
    programs: [{ runs: [["2026-12-12", 2, 1, 1]] }, { runs: [["2026-12-12", 0, 0, 0], ["2026-12-11", 3, 0, 0]] }],
  });
  assert.deepEqual(got.get("am").aches.map((a) => a.spot), ["knee"]);
  assert.deepEqual(got.get("pm").aches.map((a) => a.spot), ["hip"]);
  assert.deepEqual(got.get("am").pages.map((p) => p.program), ["p"]);
  assert.deepEqual(got.get("pm").pages.map((p) => p.program), ["q"]);
  assert.deepEqual(got.get("pm").runs, { clean: 2, mostly: 1, stopped: 1, all: 4 });
  assert.equal(got.get("am").runs.all, 0);
});

test("the blade time a session added, and the blade's time now", () => {
  const skates = S.addPair(S.emptySkates(), { id: "p1", bootId: "b1", kind: "frame", limitHours: 25 }, Date.now() - 3 * 86400000);
  const day = M.isoDay(new Date());
  const s = { id: "a", date: day, minutes: 85, skates: "p1", savedAt: new Date().toISOString(), entries: [] };
  const v = M.bladeAdded(s, skates, S, [s]);
  assert.deepEqual([v.min, v.counts, v.now, v.limit], [85, true, 85, 1500]);
  assert.equal(M.bladeAdded({ ...s, skates: "" }, skates, S, [s]), null);
  assert.equal(M.bladeAdded({ ...s, skates: "gone" }, skates, S, [s]).removed, true);
  const sharp = S.sharpen(skates, "p1", { id: "sh1", min: 85 });
  assert.equal(M.bladeAdded(s, sharp, S, [s]).counts, false, "skated before the sharpening");
});

test("Your ice time: total, usual length, 12 weeks, by rink, by skates, and session lengths", () => {
  const today = "2026-12-12";
  const mk = (i, date, minutes, rink, skates) => ({ id: `s${i}`, date, minutes, rink: { id: "r", name: rink }, skates, entries: [], savedAt: `${date}T20:00:00.000Z` });
  const list = [mk(1, "2026-12-12", 85, "Cedar", "p1"), mk(2, "2026-12-10", 90, "Lake", "p1"), mk(3, "2026-12-07", 60, "Cedar", "p2"), mk(4, "2026-11-30", 75, "Cedar", "p1"), mk(5, "2026-09-01", 150, "Pine", "p2"), { ...mk(6, "2026-12-11", 0, "Pine", "p1") }];
  const st = M.iceStats(list, today, { pairName: (id) => (id === "p1" ? "Blue carbons" : "Old whites") });
  assert.equal(st.count, 5, "sessions with minutes");
  assert.equal(st.total, 460);
  assert.equal(st.since, "2026-09-01");
  assert.equal(st.usual, 85);
  assert.equal(st.week.length, 12);
  assert.equal(st.week.at(-1).start, "2026-12-07");
  assert.equal(st.week.at(-1).minutes, 235);
  assert.deepEqual(st.byRink.map((r) => [r.name, r.minutes]), [["Cedar", 220], ["Pine", 150], ["Lake", 90]]);
  assert.deepEqual(st.bySkates.map((r) => [r.name, r.minutes]), [["Blue carbons", 250], ["Old whites", 210]]);
  assert.deepEqual(st.lengths.map((g) => g.count), [0, 1, 1, 2, 0, 1]);
  assert.equal(st.usualWords, "usually 1h 15m to 1h 30m");
  assert.equal(M.chartTop(st.week), 4);
  for (const [top, lines] of [[2, [2, 1]], [4, [4, 2]], [6, [6, 4, 2]], [8, [8, 4]], [10, [8, 4]], [12, [12, 8, 4]], [30, [30, 20, 10]]]) assert.deepEqual(M.chartLines(top), lines, "even steps");
});

test("the Sessions page: its own look, as text only, nothing moving, reached from Practice and the All sheet", () => {
  const js = read("public/js/sessions.js"), html = read("public/sessions.html"), css = read("public/css/sessions.css");
  assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|html`/, "nothing put on the page as markup");
  assert.doesNotMatch(html, /\sstyle="/, "no style written into the page (style-src 'self')");
  assert.doesNotMatch(css, /animation|transition/, "nothing moves");
  assert.match(js, /Only you see these times\./);
  assert.match(read("public/practice.html"), /<a href="\/sessions"><span class="jelly" data-c="sessions" data-pic="sessions" aria-hidden="true">/);
  assert.match(read("public/js/frame/pages.js"), /\{ id: "sessions", name: "Sessions", path: "\/sessions", icon: "sessions", group: "training" \}/);
  assert.match(read("public/privacy.html"), /when it started and ended, which only you see/);
});

test("a row's first line agrees with timed or typed: a timed session without times never says Logged", () => {
  const at = (h, m) => new Date(2026, 11, 12, h, m).toISOString();
  assert.equal(M.whenLine({ timed: true, minutes: 85, startedAt: at(19, 15), endedAt: at(20, 40) }), "7:15 to 8:40 pm");
  assert.equal(M.whenLine({ timed: true, minutes: 0 }), "Under a minute on the clock");
  assert.equal(M.whenLine({ timed: true, minutes: 60 }), "Timed with New ice session");
  assert.equal(M.whenLine({ timed: false, minutes: 45 }), "Logged, no times");
  assert.match(readFileSync(new URL("../public/js/sessions.js", import.meta.url), "utf8"), /"ss-lock", M\.whenLine\(s\)/);
});
