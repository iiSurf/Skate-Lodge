/* The Kraken rink's schedule (server/kraken.js, api/kraken-calendar.js, the calendar job's 'page' sources, the browser
   workflow and migration 0042), tested only on made-up pages and rows in tests/fixtures/pages and a pretend network.
   No real site is fetched here. */

import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { Readable } from "node:stream";
import {
  SEASON, patternDay, krakenName, KRAKEN_NAMES, lineRanges, freestylePattern, readFreestyleWeek, readPublicSpecials,
  KRAKEN_SOURCES, krakenSource, readPageSource, checkCalendarRows, checkPost, saveCalendarPost, readCalendars, PROBLEMS,
  KRAKEN_LIMITS, POST_LIMITS, MIN_GAP_MS, FRESH_MS, coveredDays, feedUrl, feedRows, readFeed, FEED_LIMITS,
} from "../server/kraken.js";
import { fileStore } from "../server/store.js";
import { safeFetch } from "../server/fetcher.js";
import { runRefresh, MIN_GAP_MS as REFRESH_GAP } from "../server/refresh.js";
import handler from "../api/kraken-calendar.js";
import { KIND_IDS } from "../public/js/ice.js";

const fixture = (name) => readFileSync(new URL(`./fixtures/pages/${name}`, import.meta.url), "utf8");
const FREESTYLE = fixture("kraken-freestyle.html");
const PUBLIC = fixture("kraken-public.html");
const ROWS = JSON.parse(fixture("kraken-calendar-rows.json"));
const TODAY = "2026-12-13"; // a Sunday, inside the show (a special-event week)
const NOW = () => new Date("2026-12-13T20:00:00Z"); // noon in Seattle
const OUR_TITLES = new Set(Object.values(KRAKEN_NAMES).flat().map((n) => n.title));
const WK = { from: "2026-12-13", weeks: 4 }; // the Sunday the browser's first week began, and its weeks
const brief = (rows) => rows.map((r) => `${r.date} ${r.start}-${r.end} ${r.kind} ${r.title}`);

const sourceRow = (id, over = {}) => ({
  id, rinkId: "kraken", kind: "mixed", via: KRAKEN_SOURCES[id].via, url: KRAKEN_SOURCES[id].url, label: "Made-up label",
  approved: true, termsChecked: "2026-12-13", ...over,
});
const ALL_SOURCES = () => Object.keys(KRAKEN_SOURCES).map((id) => sourceRow(id));

function tempStore(sources = ALL_SOURCES(), { pageReader = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "kraken-"));
  const file = join(dir, "store.json");
  writeFileSync(file, JSON.stringify({ sessions: [], checks: {}, runs: {}, switches: { schedule_job: true, page_reader: pageReader } }));
  const store = fileStore(pathToFileURL(file));
  store.sources = async () => sources;
  return { store, file, done: () => rmSync(dir, { recursive: true, force: true }) };
}

function assertClean(rows) {
  for (const r of rows) {
    assert.deepEqual(Object.keys(r).sort(), ["date", "end", "kind", "rinkId", "sourceId", "start", "title"]);
    assert.equal(r.rinkId, "kraken");
    assert.match(r.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(r.start, /^([01]\d|2[0-3]):[0-5]\d$/);
    assert.ok(r.end > r.start);
    assert.ok(KIND_IDS.includes(r.kind));
    assert.ok(OUR_TITLES.has(r.title), `the title is our own: ${r.title}`);
  }
}

/* ---------- The season's facts ---------- */

test("the season's facts are real dates, in order, inside the season, and never on two lists", () => {
  const all = [...SEASON.noSession, ...SEASON.closed, ...SEASON.special];
  for (const d of all) {
    assert.match(d, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(new Date(d + "T12:00:00Z").toISOString().slice(0, 10), d, `${d} is a real date`);
    assert.ok(d >= "2026-09-07" && d <= SEASON.last, `${d} is near the season`);
  }
  assert.equal(new Set(all).size, all.length, "no day is on two lists");
  for (const list of [SEASON.noSession, SEASON.closed, SEASON.special]) assert.deepEqual([...list], [...list].sort());
  assert.ok(Object.isFrozen(SEASON) && Object.isFrozen(SEASON.noSession));
  assert.equal(SEASON.first, "2026-09-13");
  assert.equal(SEASON.last, "2027-06-20");
});

test("the pattern is laid out only on the season's ordinary days", () => {
  assert.equal(patternDay("2026-09-12"), false, "before the season");
  assert.equal(patternDay("2026-09-13"), true, "its first day");
  assert.equal(patternDay("2027-06-20"), true, "its last day");
  assert.equal(patternDay("2027-06-21"), false, "after the season");
  assert.equal(patternDay("2026-11-26"), false, "closed for Thanksgiving");
  assert.equal(patternDay("2026-12-25"), false, "closed for Christmas");
  assert.equal(patternDay("2026-12-23"), false, "a day with no session");
  assert.equal(patternDay("2026-12-14"), false, "the show: the pattern doesn't hold");
  assert.equal(patternDay("2027-01-04"), true);
});

/* ---------- Our own names ---------- */

test("titles become our own fixed names, and everything else is left out", () => {
  const cases = [
    ["Open Freestyle | Drop-in", "freestyle", "freestyle", "Open freestyle"],
    ["Aspire Freestyle", "freestyle", "freestyle", "Aspire freestyle"],
    ["COMPETITIVE FREESTYLE | Drop-in", "freestyle", "freestyle", "Competitive freestyle"],
    ["Collegiate/Adult Freestyle", "freestyle", "collegiate", "Collegiate/adult freestyle"],
    ["Adult & Collegiate Freestyle", "freestyle", "collegiate", "Collegiate/adult freestyle"],
    ["Ice Dance & Testing | Ice Dance Drop-in", "freestyle", "other", "Ice dance and testing"],
    ["Public Skate Sundays", "public", "public", "Public skate"],
    ["Snowflake Sweater Public Skate 12/15", "public", "public", "Public skate"],
    ["Holiday Public Skates Sat 12/19", "public", "public", "Public skate"],
    ["Stick & Puck", "public", "stick", "Stick and puck"],
    ["Sensory-Friendly Skate", "public", "public", "Sensory friendly skate"],
    ["Sensory Public Skate", "public", "public", "Sensory friendly skate"],
    ["Public Skate Matinee (M-F only)", "public", "public", "Public skate"],
    ["Public Skate (18 and over)", "public", "public", "Public skate"],
    ["Adult Skate 21+", "public", "adult", "Adult skate (21+)"],
    ["Adult Public Skate", "public", "public", "Public skate"],
    ["Kraken Skate & Watch 12/20 vs. Made-Up Team", "public", "public", "Skate and watch party"],
    ["Adult Skate (21+)", "public", "adult", "Adult skate (21+)"],
  ];
  for (const [text, cal, kind, title] of cases) assert.deepEqual(krakenName(text, cal), { kind, title }, text);
  for (const [text, cal] of [
    ["Tot Play Hour", "public"], ["Novice Drop-In Skater", "public"], ["Goalie Development Series", "public"],
    ["Public Skate CANCELLED", "public"], ["Public Skate - Closed", "public"], ["Stick & Puck (girls only)", "public"], ["Stick & Puck (Female only)", "public"], ["Family Stick & Puck (14 and under)", "public"], ["Private Rental", "public"], ["Hockey Public Skate", "public"],
    ["Public Skate", "freestyle"], ["Open Freestyle", "public"], ["Synchro Team Practice", "freestyle"],
    ["", "public"], [null, "public"], ["Open Freestyle", "__proto__"], ["Open Freestyle", "constructor"],
  ]) assert.equal(krakenName(text, cal), null, String(text));
});

/* ---------- Part C: the freestyle page ---------- */

test("a weekday's times: commas, an ice cut splitting its range, and a time that can't be read stops the page", () => {
  assert.deepEqual(lineRanges("6:00 - 9:00am, 1:15 - 3:15pm"), [{ start: "06:00", end: "09:00" }, { start: "13:15", end: "15:15" }]);
  assert.deepEqual(lineRanges("1:00 - 5:15pm (ice cut 3:00 - 3:15pm)"), [{ start: "13:00", end: "15:00" }, { start: "15:15", end: "17:15" }]);
  assert.deepEqual(lineRanges("6:00 - 10:15am (ice cut 8:00 - 8:15am), 1:45 - 3:45pm"), [
    { start: "06:00", end: "08:00" }, { start: "08:15", end: "10:15" }, { start: "13:45", end: "15:45" },
  ]);
  assert.deepEqual(lineRanges("2:50 - 4:50pm (bring water 1 - 2)"), [{ start: "14:50", end: "16:50" }], "only an ice cut splits");
  assert.deepEqual(lineRanges("6:00 - 8:00am (ice cut 9:00 - 9:15am)"), [{ start: "06:00", end: "08:00" }], "a cut outside the range changes nothing");
  assert.throws(() => lineRanges("6 till late"), /changed/);
});

test("the weekly freestyle part of the page gives each kind's times, and nothing from the rest of the page", () => {
  const p = freestylePattern(FREESTYLE);
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  assert.deepEqual(p.map((x) => `${days[x.day]} ${x.start}-${x.end} ${x.title}`), [
    "Tue 15:00-17:00 Open freestyle",
    "Sat 07:00-08:30 Open freestyle",
    "Mon 06:00-09:00 Aspire freestyle",
    "Mon 13:30-15:00 Aspire freestyle",
    "Wed 13:00-15:00 Aspire freestyle",
    "Wed 15:15-17:15 Aspire freestyle",
    "Fri 06:00-08:00 Aspire freestyle",
    "Fri 08:15-10:15 Aspire freestyle",
    "Fri 14:00-16:00 Aspire freestyle",
    "Thu 15:15-17:15 Competitive freestyle",
    "Mon 14:00-15:00 Collegiate/adult freestyle",
    "Sun 06:00-08:00 Ice dance and testing",
  ]);
  assert.throws(() => freestylePattern("<h2>Freestyle</h2><p>Tuesday 3:00 - 5:00pm</p>"), /were not found/);
  assert.throws(() => freestylePattern("<h3>Weekly Freestyle Offerings</h3><p>Open Freestyle</p><p>Tuesday 3 to whenever 9</p>"), /changed/);
  const flood = "<h3>Weekly Freestyle Offerings</h3><p>Open Freestyle</p>" + "<p>Monday 6:00 - 7:00am</p>".repeat(300);
  assert.throws(() => freestylePattern(flood), /too many/);
});

test("the pattern laid out: dated, inside the season, never on a day off, and our own titles", () => {
  const src = sourceRow("kraken-freestyle-week");
  const inShow = readFreestyleWeek(FREESTYLE, src, { today: TODAY });
  assertClean(inShow.rows);
  assert.ok(inShow.rows.every((r) => r.date >= "2027-01-03"), "nothing during the show, the break or New Year");
  assert.ok(inShow.rows.every((r) => r.date <= "2027-01-15"), "the five weeks shown, and January 16 is a day off");
  assert.deepEqual(brief(inShow.rows.filter((r) => r.date === "2027-01-04")), [
    "2027-01-04 06:00-09:00 freestyle Aspire freestyle",
    "2027-01-04 13:30-15:00 freestyle Aspire freestyle",
    "2027-01-04 14:00-15:00 collegiate Collegiate/adult freestyle",
  ]);
  const endOfSeason = readFreestyleWeek(FREESTYLE, src, { today: "2027-06-14" });
  assert.ok(endOfSeason.rows.length > 0);
  assert.ok(endOfSeason.rows.every((r) => r.date <= "2027-06-20"), "nothing after the season's last day");
  assert.deepEqual(readFreestyleWeek(FREESTYLE, src, { today: "2027-07-01" }).rows, [], "next season's facts aren't known yet");
  assert.throws(() => readFreestyleWeek(FREESTYLE, src, { today: "2026-02-30" }), /day/);
});

/* ---------- Part C: the public skating page ---------- */

test("the special skates: dated lines under a skate's heading, with our own names", () => {
  const r = readPublicSpecials(PUBLIC, sourceRow("kraken-public-specials"), { today: TODAY });
  assertClean(r.rows);
  assert.deepEqual(brief(r.rows), [
    "2026-12-15 15:00-16:45 public Public skate",
    "2026-12-18 20:00-21:30 adult Adult skate (21+)",
    "2026-12-22 09:45-11:00 public Sensory friendly skate",
    "2026-12-29 09:15-10:30 public Sensory friendly skate",
    "2027-01-03 09:00-10:30 public Sensory friendly skate",
  ]);
  assert.equal(r.counts.hidden, 2, "tot play and a class are left out");
  assert.equal(r.counts.skipped, 1, "February 30");
  assert.equal(r.counts.outside, 1, "March is past the five weeks");
  assert.ok(!JSON.stringify(r).includes("Snowflake") && !JSON.stringify(r).includes("IGNORE"), "no words of the page are kept");
  assert.deepEqual(readPublicSpecials("<h2>Public Skate</h2><p>Nothing coming up.</p>", sourceRow("kraken-public-specials"), { today: TODAY }).rows, []);
  const flood = "<h2>Public Skate</h2>" + "<p>Dec. 20 | 1:00pm-2:00pm</p><p>Dec. 21 | 1:00pm-2:00pm</p>".repeat(101);
  assert.throws(() => readPublicSpecials(flood, sourceRow("kraken-public-specials"), { today: TODAY }), /too many/);
});

/* ---------- The sources written in the code ---------- */

test("a database row is read only if its id, address, rink and way in match the code exactly", () => {
  for (const id of Object.keys(KRAKEN_SOURCES)) assert.equal(krakenSource(sourceRow(id), KRAKEN_SOURCES[id].via), KRAKEN_SOURCES[id]);
  assert.ok(Object.isFrozen(KRAKEN_SOURCES));
  for (const id of Object.keys(KRAKEN_SOURCES)) assert.ok(KRAKEN_SOURCES[id].url.startsWith("https://www.krakencommunityiceplex.com/"));
  const page = sourceRow("kraken-freestyle-week");
  assert.throws(() => krakenSource({ ...page, url: "https://www.krakencommunityiceplex.com/other/" }, "page"), /not the one written/);
  assert.throws(() => krakenSource({ ...page, url: "https://example.com/" }, "page"), /not the one written/);
  assert.throws(() => krakenSource({ ...page, rinkId: "kent" }, "page"), /not the one written/);
  assert.throws(() => krakenSource({ ...page, via: "ics" }, "page"), /not the one written/);
  assert.throws(() => krakenSource(page, "browser"), /knows/);
  assert.throws(() => krakenSource({ ...page, id: "kent-public" }, "page"), /knows/);
  assert.throws(() => krakenSource({ ...page, id: "__proto__" }, "page"), /knows/);
});

/* ---------- The calendar job ---------- */

/* A pretend fetch for the two plain pages; anything else is a test failure. */
function pagesNet() {
  const calls = [];
  const bodies = { [KRAKEN_SOURCES["kraken-freestyle-week"].url]: FREESTYLE, [KRAKEN_SOURCES["kraken-public-specials"].url]: PUBLIC };
  return {
    calls,
    fetch: async (url, opts) => {
      calls.push({ url, opts });
      if (!(url in bodies)) throw new Error("unexpected fetch " + url);
      return { text: bodies[url] };
    },
  };
}
const neverFetch = async (url) => {
  throw new Error("the calendar job fetched " + url);
};

test("the calendar job reads the two pages only while the page_reader switch is on, and never the calendars", async () => {
  const off = tempStore(ALL_SOURCES(), { pageReader: false });
  const net = pagesNet();
  const r1 = await runRefresh({ store: off.store, fetch: neverFetch, pageFetch: net.fetch, now: NOW });
  assert.equal(net.calls.length, 0, "switched off: nothing is fetched");
  assert.ok(r1.results.every((x) => x.skipped));
  off.done();

  const on = tempStore();
  const r2 = await runRefresh({ store: on.store, fetch: neverFetch, pageFetch: net.fetch, now: NOW });
  assert.deepEqual(net.calls.map((c) => c.url).sort(), [KRAKEN_SOURCES["kraken-freestyle-week"].url, KRAKEN_SOURCES["kraken-public-specials"].url].sort());
  for (const c of net.calls) {
    assert.deepEqual(c.opts.accept, ["text/html"]);
    assert.deepEqual(c.opts.onlyHosts, ["www.krakencommunityiceplex.com"]);
  }
  const byId = Object.fromEntries(r2.results.map((x) => [x.source, x]));
  assert.equal(byId["kraken-freestyle-week"].ok, true);
  assert.equal(byId["kraken-public-specials"].ok, true);
  assert.equal(byId["kraken-public-calendar"].skipped, true);
  assert.equal(byId["kraken-freestyle-calendar"].skipped, true);
  const week = await on.store.week("2026-12-13", "2027-01-16");
  assertClean(week.sessions);
  assert.ok(week.sessions.some((s) => s.sourceId === "kraken-freestyle-week" && s.title === "Aspire freestyle"));
  assert.ok(week.sessions.some((s) => s.sourceId === "kraken-public-specials" && s.title === "Sensory friendly skate"));
  assert.equal(week.checks["kraken-freestyle-week"].ok, true);
  assert.equal(week.checks["kraken-public-calendar"], undefined, "the calendars have a job of their own");
  on.done();
});

test("a page that changed keeps the last good sessions, and a row pointing elsewhere is refused before any fetch", async () => {
  const { store, done } = tempStore([sourceRow("kraken-freestyle-week")]);
  const net = pagesNet();
  await runRefresh({ store, fetch: neverFetch, pageFetch: net.fetch, now: NOW });
  const before = (await store.week("2026-12-13", "2027-01-16")).sessions.length;
  assert.ok(before > 0);
  const later = () => new Date(NOW().getTime() + REFRESH_GAP + 1000);
  const r = await runRefresh({ store, fetch: neverFetch, pageFetch: async () => ({ text: "<h1>We moved things around SECRET</h1>" }), now: later });
  assert.equal(r.results[0].ok, false);
  assert.match(r.results[0].message, /changed/);
  assert.ok(!r.results[0].message.includes("SECRET"));
  assert.equal((await store.week("2026-12-13", "2027-01-16")).sessions.length, before, "the old sessions are kept");
  done();

  const moved = tempStore([sourceRow("kraken-freestyle-week", { url: "https://example.com/free/" })]);
  const calls = [];
  const r2 = await runRefresh({ store: moved.store, fetch: neverFetch, pageFetch: async (u) => (calls.push(u), { text: FREESTYLE }), now: NOW });
  assert.equal(r2.results[0].ok, false);
  assert.match(r2.results[0].message, /not the one written/);
  assert.equal(calls.length, 0);
  moved.done();
});

test("the page sources fill only the days the dated calendar did not show, and stand aside at once when it is saved", async () => {
  const src = sourceRow("kraken-freestyle-week");
  const dates = (rows) => [...new Set(rows.map((r) => r.date))];

  /* No calendar saved yet: the whole pattern. */
  const { store, done } = tempStore();
  const net = pagesNet();
  await runRefresh({ store, fetch: neverFetch, pageFetch: net.fetch, now: NOW });
  const before = (await store.week("2026-12-13", "2027-01-16")).sessions.filter((s) => s.sourceId === "kraken-freestyle-week");
  assert.deepEqual([dates(before)[0], dates(before).at(-1)], ["2027-01-03", "2027-01-15"]);

  /* The browser saves four weeks from Sunday December 13: covered to January 9. The pattern's days in that span go at
     once, without waiting for the next calendar job, and the days after it stay, so the fifth week has no gap. */
  const saved = await saveCalendarPost({ store, body: { calendars: [{ name: "freestyle", ...WK, rows: [...ROWS.freestyle, { date: "2027-01-05", time: "6:00am - 7:00am", title: "Open Freestyle" }] }] }, now: NOW });
  assert.equal(saved.results[0].ok, true);
  const check = await store.checkOf("kraken-freestyle-calendar");
  assert.deepEqual([check.coveredFrom, check.coveredTo], ["2026-12-13", "2027-01-09"]);
  let week = (await store.week("2026-12-13", "2027-01-16")).sessions;
  const pattern = week.filter((s) => s.sourceId === "kraken-freestyle-week");
  assert.ok(pattern.length > 0 && pattern.every((s) => s.date >= "2027-01-10"), "only days after the calendar's weeks");
  assert.ok(week.some((s) => s.sourceId === "kraken-freestyle-calendar"));

  /* The next calendar job gives the same, and a failed browser run later doesn't bring the covered days back. */
  const later = () => new Date(NOW().getTime() + FRESH_MS + REFRESH_GAP + 1000);
  await saveCalendarPost({ store, body: { calendars: [{ name: "freestyle", problem: "blocked" }] }, now: later });
  const r = await runRefresh({ store, fetch: neverFetch, pageFetch: pagesNet().fetch, now: later });
  assert.ok(r.results.find((x) => x.source === "kraken-freestyle-week").yielded > 0);
  week = (await store.week("2026-12-13", "2027-01-16")).sessions;
  assert.deepEqual(week.filter((s) => s.sourceId === "kraken-freestyle-week").map((s) => s.date), pattern.map((s) => s.date));
  done();

  /* A calendar that covered every day kept: the page isn't even opened. */
  const full = tempStore([src]);
  await full.store.recordCheck("kraken-freestyle-calendar", { lastTried: NOW().toISOString(), ok: true, coveredFrom: "2026-12-13", coveredTo: "2027-01-16" });
  let opened = 0;
  const r2 = await readPageSource(src, { store: full.store, today: TODAY, now: NOW(), fetch: async () => (opened++, { text: FREESTYLE }) });
  assert.deepEqual(r2.rows, []);
  assert.equal(opened, 0);
  full.done();
});

test("the days a calendar covered: its first week must be this week, and they end with the days kept", () => {
  assert.deepEqual(coveredDays({ from: "2026-12-13", weeks: 4 }, TODAY), { from: TODAY, to: "2027-01-09" });
  assert.deepEqual(coveredDays({ from: "2026-12-13", weeks: 6 }, TODAY), { from: TODAY, to: "2027-01-16" }, "cut to the five weeks kept");
  assert.deepEqual(coveredDays({ from: "2026-12-06", weeks: 2 }, TODAY), { from: TODAY, to: "2026-12-19" }, "begun just before midnight on Saturday");
  for (const from of ["2026-12-14", "2026-12-20", "2026-11-29"]) assert.throws(() => coveredDays({ from, weeks: 4 }, TODAY), /this week/, from);
  assert.throws(() => coveredDays({ from: "2026-12-06", weeks: 1 }, TODAY), /this week/, "a week that has already ended");
  const src = sourceRow("kraken-public-calendar");
  return saveCalendarPost({ store: { switchOn: async () => true, lastRun: async () => null, setLastRun: async () => {}, sources: async () => [src], recordCheck: async () => {}, replaceSessions: async () => assert.fail("saved") },
    body: { calendars: [{ name: "public", from: "2026-12-13", weeks: 1, rows: [{ date: "2026-12-21", time: "1:00pm - 2:00pm", title: "Public Skate" }, { date: "2026-12-14", time: "1:00pm - 2:00pm", title: "Public Skate" }] }] }, now: NOW })
    .then((r) => assert.match(r.results[0].message, /outside the weeks/));
});

/* ---------- Part A: what the browser sends ---------- */

test("a post must be exactly the expected shape", () => {
  assert.deepEqual(checkPost({ calendars: [{ name: "public", ...WK, rows: [] }, { name: "freestyle", problem: "blocked" }] }), [
    { name: "public", ...WK, rows: [] }, { name: "freestyle", problem: "blocked" },
  ]);
  for (const bad of [
    null, [], "x", {}, { calendars: {} }, { calendars: [] },
    { calendars: [{ name: "public", ...WK, rows: [] }], extra: 1 },
    { calendars: [{ name: "public", ...WK, rows: [] }, { name: "public", ...WK, rows: [] }] },
    { calendars: [{ name: "public", ...WK, rows: [] }, { name: "freestyle", ...WK, rows: [] }, { name: "public", ...WK, rows: [] }] },
    { calendars: [{ name: "hockey", rows: [] }] },
    { calendars: [{ name: "public", ...WK, rows: {} }] },
    { calendars: [{ name: "public", ...WK, rows: [], problem: "blocked" }] },
    { calendars: [{ name: "public", problem: "something we never wrote" }] },
    { calendars: [{ name: "public", problem: "__proto__" }] },
    { calendars: [{ name: "public", ...WK, rows: [], sourceId: "kent-public" }] },
    { calendars: [null] },
    { calendars: [{ name: "public", rows: [] }] },
    { calendars: [{ name: "public", from: "2026-12-13", rows: [] }] },
    { calendars: [{ name: "public", from: "2026-02-30", weeks: 4, rows: [] }] },
    { calendars: [{ name: "public", from: "2026-12-13", weeks: 7, rows: [] }] },
    { calendars: [{ name: "public", from: "2026-12-13", weeks: 1.5, rows: [] }] },
    { calendars: [{ name: "public", from: "2026-12-13", weeks: "4", rows: [] }] },
  ]) assert.throws(() => checkPost(bad), /Not a calendar post/, JSON.stringify(bad));
});

test("the browser's rows: our own names, today onwards, five weeks, and nothing else", () => {
  const pub = checkCalendarRows(ROWS.public, sourceRow("kraken-public-calendar"), "public", { today: TODAY });
  assertClean(pub.rows);
  assert.deepEqual(brief(pub.rows), [
    "2026-12-13 12:00-13:45 public Public skate",
    "2026-12-14 06:00-07:00 stick Stick and puck",
    "2026-12-14 11:30-12:45 public Public skate",
    "2026-12-15 15:00-16:45 public Public skate",
    "2026-12-19 10:00-11:30 public Public skate",
  ]);
  assert.equal(pub.counts.hidden, 3, "a goalie clinic, tot play and a hockey drop-in");
  assert.equal(pub.counts.skipped, 1, "an all-day entry");
  assert.equal(pub.counts.outside, 1, "yesterday");
  const fs = checkCalendarRows(ROWS.freestyle, sourceRow("kraken-freestyle-calendar"), "freestyle", { today: TODAY });
  assertClean(fs.rows);
  assert.equal(fs.rows.length, 6);
  assert.equal(fs.counts.hidden, 1, "a team practice");
  assert.ok(!JSON.stringify([pub, fs]).includes("Snowflake") && !JSON.stringify([pub, fs]).includes("Drop-in"), "no page words are kept");
});

test("rows not in the exact shape, far-off dates, floods and an empty calendar are refused whole", () => {
  const src = sourceRow("kraken-public-calendar");
  const ok = { date: "2026-12-14", time: "1:00pm - 2:00pm", title: "Public Skate" };
  const refuse = (rows, re) => assert.throws(() => checkCalendarRows(rows, src, "public", { today: TODAY }), re);
  refuse({}, /shape/);
  refuse([ok, null], /shape/);
  refuse([ok, [1, 2, 3]], /shape/);
  refuse([{ ...ok, href: "https://evil.example/" }], /shape/);
  refuse([{ date: ok.date, time: ok.time }], /shape/);
  refuse([{ ...ok, date: 20261214 }], /shape/);
  refuse([{ ...ok, time: "1:00pm - 2:00pm".padEnd(POST_LIMITS.time + 1, " ") }], /shape/);
  refuse([{ ...ok, title: "Public Skate ".repeat(20) }], /shape/);
  refuse([{ ...ok, date: "2026-02-30" }], /date/);
  refuse([{ ...ok, date: "2027-12-14" }], /date/);
  refuse([{ ...ok, date: "2026-10-01" }], /date/);
  refuse(Array(POST_LIMITS.rowsPerCalendar + 1).fill(ok), /shape/);
  refuse(Array(KRAKEN_LIMITS.perDay + 1).fill(0).map((_, i) => ({ ...ok, time: `${1 + (i % 11)}:00pm - ${1 + (i % 11)}:30pm` })), /too many sessions on one day/);
  refuse([{ ...ok, title: "Tot Play Hour" }], /no sessions to keep/);
  refuse([], /no sessions to keep/);
  /* Times that don't read clearly are skipped, never guessed. */
  for (const time of ["all-day", "1:00 - 2:00", "11:00pm - 1:00am", "1:00pm - 1:05pm", "6:00am - 11:00pm", "1:00pm - 2:00pm and more"]) {
    const r = checkCalendarRows([ok, { ...ok, time }], src, "public", { today: TODAY });
    assert.equal(r.rows.length, 1, time);
  }
});

test("saving a post: the switch, the ten-minute gap, approved sources only, and a problem keeps the last sessions", async () => {
  const post = { calendars: [{ name: "public", ...WK, rows: ROWS.public }, { name: "freestyle", ...WK, rows: ROWS.freestyle }] };

  const off = tempStore(ALL_SOURCES(), { pageReader: false });
  assert.deepEqual(await saveCalendarPost({ store: off.store, body: post, now: NOW }), { saved: false, reason: "The page reader is switched off." });
  assert.equal((await off.store.week("2026-12-13", "2026-12-19")).sessions.length, 0);
  off.done();

  const { store, done } = tempStore();
  const r = await saveCalendarPost({ store, body: post, now: NOW });
  assert.equal(r.saved, true);
  assert.deepEqual(r.results.map((x) => [x.source, x.ok]), [["kraken-public-calendar", true], ["kraken-freestyle-calendar", true]]);
  let week = await store.week("2026-12-13", "2026-12-19");
  assertClean(week.sessions);
  assert.equal(week.sessions.filter((s) => s.sourceId === "kraken-public-calendar").length, 5);
  assert.equal(week.checks["kraken-freestyle-calendar"].ok, true);

  const again = await saveCalendarPost({ store, body: post, now: () => new Date(NOW().getTime() + 60000) });
  assert.equal(again.saved, false);
  assert.match(again.reason, /ten minutes/);

  const later = () => new Date(NOW().getTime() + FRESH_MS + 1000);
  const blocked = await saveCalendarPost({ store, body: { calendars: [{ name: "public", problem: "blocked" }, { name: "freestyle", ...WK, rows: [{ date: "2026-12-14", time: "1:00pm - 2:00pm", title: "Hockey" }] }] }, now: later });
  assert.deepEqual(blocked.results.map((x) => x.ok), [false, false]);
  week = await store.week("2026-12-13", "2026-12-19");
  assert.equal(week.sessions.filter((s) => s.sourceId === "kraken-public-calendar").length, 5, "a block keeps the last sessions");
  assert.equal(week.sessions.filter((s) => s.sourceId === "kraken-freestyle-calendar").length, 6, "an empty calendar keeps the last sessions");
  assert.equal(week.checks["kraken-public-calendar"].message, PROBLEMS.blocked);
  assert.equal(week.checks["kraken-public-calendar"].ok, false);
  done();

  const unapproved = tempStore([sourceRow("kraken-public-calendar", { approved: false }), sourceRow("kraken-freestyle-calendar", { termsChecked: null })]);
  const u = await saveCalendarPost({ store: unapproved.store, body: post, now: NOW });
  assert.ok(u.results.every((x) => x.skipped));
  unapproved.done();

  const elsewhere = tempStore([sourceRow("kraken-public-calendar", { url: "https://example.com/" }), sourceRow("kraken-freestyle-calendar", { rinkId: "kent" })]);
  const e = await saveCalendarPost({ store: elsewhere.store, body: post, now: NOW });
  assert.ok(e.results.every((x) => !x.ok && /not the one written/.test(x.message)));
  assert.equal((await elsewhere.store.week("2026-12-13", "2026-12-19")).sessions.length, 0);
  elsewhere.done();
});

/* ---------- The calendars, straight from the rink's site ---------- */

/* A made-up answer in the shape the rink's site gives: times in UTC, eight hours ahead of the rink in December. */
const utc = (date, time) => {
  const m = /^(\d+):(\d+)([ap])m$/.exec(time);
  return new Date(Date.parse(`${date}T00:00:00Z`) + (((+m[1] % 12) + (m[3] === "p" ? 12 : 0) + 8) * 60 + +m[2]) * 60000).toISOString().replace(".000Z", "Z");
};
const events = (rows) => rows.filter((r) => r.time.includes(" - ")).map((r) => ({
  url: "https://example.com/made-up", title: r.title, start: utc(r.date, r.time.split(" - ")[0]), end: utc(r.date, r.time.split(" - ")[1]), sportId: 30, color: "#123456",
}));
const FEEDS = { public: events(ROWS.public), freestyle: events(ROWS.freestyle) };
const feedNet = (answers = FEEDS) => {
  const calls = [];
  const fetch = async (url, opts) => {
    calls.push({ url, opts });
    const name = url === feedUrl("public", TODAY) ? "public" : url === feedUrl("freestyle", TODAY) ? "freestyle" : null;
    if (!name) throw new Error("fetched something else: " + url);
    return { text: typeof answers[name] === "string" ? answers[name] : JSON.stringify(answers[name]) };
  };
  return { calls, fetch };
};
const PUBLIC_ROW = sourceRow("kraken-public-calendar");

test("the calendar's address is the rink's own, written in the code, for six weeks from this week's Sunday", () => {
  assert.equal(feedUrl("public", "2026-12-16"), "https://www.krakencommunityiceplex.com/Umbraco/api/DaySmartCalendarApi/GetEventsAsync?start=2026-12-13T00:00:00-08:00&end=2027-01-24T00:00:00-08:00&variant=2");
  assert.match(feedUrl("freestyle", "2026-12-19"), /start=2026-12-13T.*&variant=1$/);
  for (const [c, d] of [["hockey", TODAY], ["constructor", TODAY], ["public", "today"], ["public", "2026-12-13&x=1"]]) assert.throws(() => feedUrl(c, d), /Not a calendar/);
});

test("the calendar's answer: the rink's clock, our own names, and nothing that isn't a session", () => {
  const { rows, counts, days } = feedRows(JSON.stringify(FEEDS.public), PUBLIC_ROW, "public", { today: TODAY });
  assertClean(rows);
  /* The same sessions the browser's rows give. */
  assert.deepEqual(brief(rows), brief(checkCalendarRows(ROWS.public, PUBLIC_ROW, "public", { today: TODAY }).rows));
  assert.ok(counts.hidden >= 2 && counts.outside === 1);
  assert.ok(days.includes("2026-12-12"));

  const one = (over, today = TODAY) => feedRows(JSON.stringify([...FEEDS.public, { title: "Public Skate", start: "2026-12-20T20:00:00Z", end: "2026-12-20T21:00:00Z", ...over }]), PUBLIC_ROW, "public", { today });
  const base = rows.length;
  assert.equal(brief(one({}).rows).at(-1), "2026-12-20 12:00-13:00 public Public skate");
  assert.equal(brief(one({ start: "2026-12-21T06:30:00Z", end: "2026-12-21T08:00:00Z" }).rows).at(-1), "2026-12-20 22:30-23:59 public Public skate", "ending at midnight");
  for (const [why, over] of Object.entries({
    "past midnight": { end: "2026-12-21T09:00:00Z" }, "all day": { start: "2026-12-20T08:00:00Z", end: "2026-12-21T08:00:00Z" }, "no end": { end: null },
    "a time that isn't UTC": { start: "2026-12-20T12:00:00" }, "a day that isn't real": { start: "2026-13-40T20:00:00Z" }, "backwards": { end: "2026-12-20T19:00:00Z" },
    "a title that isn't words": { title: { toString: "Public Skate" } }, "a very long title": { title: "Public Skate " + "x".repeat(FEED_LIMITS.title) }, "a kind we don't show": { title: "Hockey Public Skate" },
  })) assert.equal(one(over).rows.length, base, why);

  /* Summer: seven hours, not eight. */
  const july = feedRows(JSON.stringify([{ title: "Public Skate", start: "2026-07-04T19:00:00Z", end: "2026-07-04T20:30:00Z" }]), PUBLIC_ROW, "public", { today: "2026-07-01" });
  assert.deepEqual(brief(july.rows), ["2026-07-04 12:00-13:30 public Public skate"]);
});

test("an answer in another shape is refused whole, in our own words", () => {
  const read = (x) => () => feedRows(typeof x === "string" ? x : JSON.stringify(x), PUBLIC_ROW, "public", { today: TODAY });
  const SECRET = "SECRET WORDS";
  for (const bad of ["<html>" + SECRET, "", { events: FEEDS.public }, null, 7, FEEDS.public.map((e) => ({ ...e, start: e.start.replace("Z", "") })), FEEDS.public.map(() => null), [...FEEDS.public, ...FEEDS.public.map(() => SECRET)]]) {
    assert.throws(read(bad), (err) => /calendar has changed/.test(err.message) && !err.message.includes(SECRET));
  }
  assert.throws(read([]), /no sessions to keep/);
  assert.throws(read(FEEDS.public.map((e) => ({ ...e, title: "Hockey" }))), /no sessions to keep/);
  assert.throws(read(Array(FEED_LIMITS.events + 1).fill(FEEDS.public[0])), /too many/);
  /* The rink's own clock sent as if it were UTC: the sessions would show eight hours early. */
  const early = (list) => JSON.stringify(list.map((e) => ({ ...e, start: new Date(Date.parse(e.start) - 8 * 3600e3).toISOString(), end: new Date(Date.parse(e.end) - 8 * 3600e3).toISOString() })));
  assert.throws(read(early(FEEDS.public)), /calendar has changed/);
  assert.throws(() => feedRows(early(FEEDS.freestyle), sourceRow("kraken-freestyle-calendar"), "freestyle", { today: TODAY }), /calendar has changed/);
});

/* Sessions every day from `from` for `n` days, six a day. */
const daily = (from, n, title) => Array.from({ length: n }, (_, i) => new Date(Date.parse(from + "T12:00:00Z") + i * 864e5).toISOString().slice(0, 10))
  .flatMap((date) => ["8:00am - 8:30am", "8:30am - 9:00am", "9:00am - 9:30am", "1:00pm - 1:30pm", "1:30pm - 2:00pm", "2:00pm - 2:30pm"].map((time) => ({ date, time, title })));
const LAST = "2027-01-16";
const mine = async (store, id) => (await store.sessionsOf(id, TODAY));
const at = (h) => () => new Date(NOW().getTime() + h * 3600e3);

test("both calendars are read from the rink's site, one after the other, and kept", async () => {
  const off = tempStore(ALL_SOURCES(), { pageReader: false });
  assert.deepEqual(await readCalendars({ store: off.store, fetch: neverFetch, now: NOW }), { read: false, spare: false, reason: "The page reader is switched off.", results: [] });
  off.done();

  const { store, done } = tempStore();
  const net = feedNet();
  let open = 0;
  const r = await readCalendars({ store, now: NOW, fetch: async (...a) => {
    assert.equal(++open, 1, "never two requests at once");
    await new Promise((ok) => setTimeout(ok, 5));
    open--;
    return net.fetch(...a);
  } });
  assert.deepEqual([r.read, r.spare, r.results.map((x) => [x.source, x.ok])], [true, false, [["kraken-public-calendar", true], ["kraken-freestyle-calendar", true]]]);
  assert.deepEqual(net.calls.map((c) => c.url), [feedUrl("public", TODAY), feedUrl("freestyle", TODAY)]);
  for (const { opts } of net.calls) {
    assert.deepEqual([opts.accept, opts.onlyHosts, opts.maxRedirects, opts.headers, opts.maxBytes, opts.timeoutMs], [["application/json"], ["www.krakencommunityiceplex.com"], 0, {}, FEED_LIMITS.maxBytes, FEED_LIMITS.timeoutMs]);
  }
  assertClean([...(await mine(store, "kraken-public-calendar")), ...(await mine(store, "kraken-freestyle-calendar"))]);
  /* Two reads and the browser's post fit in the function's five minutes. */
  assert.ok(2 * FEED_LIMITS.timeoutMs <= 0.7 * 1000 * JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")).functions["api/kraken-calendar.js"].maxDuration);
  const again = await readCalendars({ store, fetch: neverFetch, now: () => new Date(NOW().getTime() + 60000) });
  assert.deepEqual([again.read, again.spare], [false, false]);
  assert.match(again.reason, /ten minutes/);
  done();

  const unapproved = tempStore([sourceRow("kraken-public-calendar", { approved: false }), sourceRow("kraken-freestyle-calendar", { termsChecked: null })]);
  const u = await readCalendars({ store: unapproved.store, fetch: neverFetch, now: NOW });
  assert.ok(!u.spare && u.results.every((x) => x.skipped));
  unapproved.done();
});

test("the browser goes only when the site gave nothing that could be read, and leaves the calendar that was read alone", async () => {
  const { store, done } = tempStore();
  const good = { public: events(daily(TODAY, 35, "Public Skate")), freestyle: FEEDS.freestyle };
  const r = await readCalendars({ store, now: NOW, fetch: feedNet({ ...good, freestyle: "<html>SECRET" }).fetch });
  assert.deepEqual([r.spare, r.results.map((x) => x.ok)], [true, [true, false]]);
  assert.ok(!JSON.stringify([r, await store.week(TODAY, LAST)]).includes("SECRET"));
  const before = await store.checkOf("kraken-public-calendar");
  assert.equal(before.coveredTo, LAST);
  /* Minutes later the browser posts both: four weeks of one, and trouble with the other. */
  const post = await saveCalendarPost({ store, now: at(0.2), body: { calendars: [{ name: "public", ...WK, rows: ROWS.public }, { name: "freestyle", ...WK, rows: ROWS.freestyle }] } });
  assert.deepEqual(post.results.map((x) => [x.ok, x.skipped === true]), [[true, true], [true, false]]);
  assert.deepEqual(await store.checkOf("kraken-public-calendar"), before);
  assert.equal((await mine(store, "kraken-public-calendar")).length, 35 * 6);
  assert.ok((await mine(store, "kraken-freestyle-calendar")).length > 0);

  /* An answer with nothing for us is still an answer: the browser would see the same, and the last sessions stay. */
  const none = await readCalendars({ store, now: at(8), fetch: feedNet({ public: "[]", freestyle: events([{ date: "2026-12-20", time: "1:00pm - 2:00pm", title: "Hockey" }]) }).fetch });
  assert.deepEqual([none.spare, none.results.map((x) => x.ok)], [false, [false, false]]);
  assert.equal((await mine(store, "kraken-public-calendar")).length, 35 * 6);
  done();
});

test("GitHub's spare run doesn't ask the rink again for what it just read, and a read that just failed still sends the browser", async () => {
  const { store, done } = tempStore();
  const run = (h, fetch, spareRun = true) => readCalendars({ store, now: at(h), fetch, spareRun });
  await run(0, feedNet().fetch, false);
  const fresh = await run(1, neverFetch);
  assert.deepEqual([fresh.read, fresh.spare], [false, false]);
  assert.equal((await run(6.4, feedNet().fetch, false)).read, true, "the timer always reads");
  /* The timer's next read gets nothing. Minutes later it's too soon to ask again, but the browser goes. */
  const down = async () => { throw new Error("That address took too long to answer."); };
  assert.equal((await run(12, down, false)).spare, true);
  const soon = await run(12.1, neverFetch);
  assert.deepEqual([soon.read, soon.spare], [false, true]);
  /* An hour later it asks again itself. */
  const later = await run(13, down);
  assert.deepEqual([later.read, later.spare], [true, true]);
  /* Held back is an answer: the browser would see the same, and an hour later isn't the next look. */
  const nothing = feedNet({ public: "[]", freestyle: "[]" }).fetch;
  assert.equal((await run(20, nothing, false)).spare, false);
  assert.equal((await run(20.1, neverFetch)).spare, false);
  const held = await run(21, neverFetch);
  assert.deepEqual([held.read, held.spare, held.results.map((x) => [x.ok, x.skipped === true])], [false, false, [[false, false], [false, false]]], "still said, so the workflow warns");
  /* A good read, GitHub's own late one, then a timer read that fails: the failure counts, not the good one before it. */
  await run(26, feedNet().fetch, false);
  assert.equal((await run(30.2, feedNet().fetch)).read, true);
  await run(32.4, down, false);
  const sent = await run(33.4, down);
  assert.deepEqual([sent.read, sent.spare], [true, true]);
  done();
});

test("one short trouble at the rink never counts as two looks, whoever looks again", async () => {
  const full = { public: events(daily(TODAY, 35, "Public Skate")), freestyle: FEEDS.freestyle };
  const thin = { ...full, public: events(daily(TODAY, 35, "Public Skate").filter((_, i) => i % 6 === 0)) };
  const blank = { ...full, public: events(daily(TODAY, 35, "Public Skate").filter((e) => e.date < "2026-12-27" || e.date > "2027-01-02")) };
  for (const trouble of [thin, blank]) {
    const { store, done } = tempStore();
    const run = (h, feeds, spareRun, broken) => {
      const net = feedNet(feeds);
      const calls = [];
      return readCalendars({ store, now: at(h), spareRun, fetch: async (u, o) => {
        calls.push(u);
        if (broken && u === feedUrl("freestyle", TODAY)) throw new Error("That address took too long to answer.");
        return net.fetch(u, o);
      } }).then((r) => ({ ...r, calls }));
    };
    const count = async () => (await mine(store, "kraken-public-calendar")).length;
    await run(0, full, false);
    const all = await count();
    /* The other calendar fails, so GitHub's run an hour later reads that one alone. */
    await run(6, trouble, false, true);
    const spare = await run(7, trouble, true, true);
    assert.deepEqual([spare.calls, spare.spare], [[feedUrl("freestyle", TODAY)], true]);
    assert.equal(await count(), all);
    /* The browser it sends posts both, well over an hour after that look. */
    await saveCalendarPost({ store, now: at(7.2), body: { calendars: [{ name: "public", ...WK, rows: ROWS.public.slice(0, 4) }, { name: "freestyle", ...WK, rows: ROWS.freestyle }] } });
    assert.equal(await count(), all, "the browser isn't the second look");
    done();

    /* GitHub hours late, and the timer half an hour after it. */
    const late = tempStore();
    const again = (h, feeds, spareRun) => readCalendars({ store: late.store, now: at(h), spareRun, fetch: feedNet(feeds).fetch });
    const left = async () => (await mine(late.store, "kraken-public-calendar")).length;
    await again(0, full, false);
    await again(5, trouble, true);
    await again(5.5, trouble, false);
    assert.equal(await left(), all, "half an hour later isn't the next look");
    await again(8.8, trouble, false);
    assert.equal(await left(), all, "nor nearly four hours later");
    await again(11.3, trouble, false);
    assert.ok((await left()) < all, "still so at the next one: believed");
    late.done();
  }
});

test("a lasting change is believed at the next look, though a read fails minutes before every good one", async () => {
  const full = daily(TODAY, 35, "Public Skate");
  const down = async () => { throw new Error("That address took too long to answer."); };
  const lasting = { fewer: full.filter((_, i) => i % 6 === 0), "an empty week": full.filter((e) => e.date < "2026-12-27" || e.date > "2027-01-02") };
  for (const [what, list] of Object.entries(lasting)) {
    const { store, done } = tempStore();
    const id = "kraken-public-calendar";
    const count = async () => (await mine(store, id)).length;
    const good = (h) => readCalendars({ store, now: at(h), spareRun: true, fetch: feedNet({ ...FEEDS, public: events(list) }).fetch });
    await readCalendars({ store, now: at(0), fetch: feedNet({ ...FEEDS, public: events(full) }).fetch });
    const all = await count();
    /* The timer's read fails, and GitHub's an hour later works. */
    await readCalendars({ store, now: at(6), fetch: down });
    await good(7);
    assert.equal(await count(), all, `${what}: the first look`);
    const first = (await store.checkOf(id)).message;
    /* Held, then a failed read: the site gave nothing at the last look, so GitHub asks again and would send the browser. */
    await readCalendars({ store, now: at(8), fetch: down });
    const sent = await readCalendars({ store, now: at(9), spareRun: true, fetch: down });
    assert.deepEqual([sent.read, sent.spare], [true, true]);
    await good(9.5);
    assert.equal(await count(), all, `${what}: still the same trouble`);
    const stamp = (m) => /[@(]([\da-z]{5})/.exec(m)[1];
    assert.equal(stamp((await store.checkOf(id)).message), stamp(first), "when it was first seen stays with it");
    await readCalendars({ store, now: at(12.4), fetch: down });
    await good(13.4);
    assert.ok((await count()) < all, `${what}: believed`);
    assert.doesNotMatch((await store.checkOf(id)).message || "", /Far fewer|Empty weeks/);
    done();
  }
});

test("a week that goes blank later has its own first look, a note without a time counts as old, and the longest note fits", async () => {
  const id = "kraken-public-calendar";
  const full = daily(TODAY, 35, "Public Skate");
  const without = (...weeks) => full.filter((e) => !weeks.some((w) => e.date >= w && e.date < new Date(Date.parse(w) + 7 * 864e5).toISOString().slice(0, 10)));
  const { store, done } = tempStore();
  const look = (h, list) => readCalendars({ store, now: at(h), fetch: feedNet({ ...FEEDS, public: events(list) }).fetch });
  const has = async (w) => (await mine(store, id)).some((r) => r.date === w);
  await look(0, full);
  await look(6, without("2026-12-27"));
  await look(9, without("2026-12-27", "2027-01-03"));
  await look(10.1, without("2026-12-27", "2027-01-03"));
  assert.deepEqual([await has("2026-12-27"), await has("2027-01-03")], [false, true]);
  await look(13.1, without("2026-12-27", "2027-01-03"));
  assert.equal(await has("2027-01-03"), false);

  await look(14, full);
  await store.recordCheck(id, { ok: false, lastTried: at(14)().toISOString(), message: "Empty weeks to look at again: 2027-01-03." });
  await look(14.5, without("2027-01-03"));
  assert.equal(await has("2027-01-03"), false);

  /* Every note at once, then a read that shows nothing: still known as an answer, and within the column's 300. */
  await look(20, full);
  const weeks = ["2026-12-13", "2026-12-20", "2026-12-27", "2027-01-03", "2027-01-10", "2027-01-17"].map((w) => `${w}@hx4k2`).join(", ");
  await store.recordCheck(id, { ok: false, message: `Far fewer sessions than last time, so the last ones are kept until the next look agrees. (hx4k2) Empty weeks to look at again: ${weeks}.` });
  await look(26, []);
  const { message } = await store.checkOf(id);
  assert.ok(message.length <= 300 && message.endsWith(`${weeks}.`), message);
  const spare = await readCalendars({ store, now: at(26.1), fetch: neverFetch, spareRun: true });
  assert.deepEqual([spare.spare, spare.results.find((x) => x.source === id).ok], [false, false], "minutes later it's still said, and no browser goes");
  done();
});

test("one calendar the site answered for never keeps the browser from the other", async () => {
  const { store, done } = tempStore();
  const net = feedNet();
  const half = async (u, o) => {
    if (u === feedUrl("freestyle", TODAY)) throw new Error("That address took too long to answer.");
    return net.fetch(u, o);
  };
  await readCalendars({ store, now: at(0), fetch: half });
  const soon = await readCalendars({ store, now: at(0.1), fetch: neverFetch, spareRun: true });
  assert.deepEqual([soon.read, soon.spare], [false, true]);
  const later = await readCalendars({ store, now: at(1), fetch: half, spareRun: true });
  assert.deepEqual([later.spare, later.results.map((x) => [x.source, x.ok])], [true, [["kraken-public-calendar", true], ["kraken-freestyle-calendar", false]]]);
  done();
});

test("too soon to ask again: a calendar held back minutes ago is still said, and sends no browser", async () => {
  const { store, done } = tempStore();
  await readCalendars({ store, now: at(0), fetch: feedNet().fetch });
  await readCalendars({ store, now: at(6), fetch: feedNet({ freestyle: FEEDS.freestyle, public: [] }).fetch });
  /* The other one wasn't looked at lately. */
  await store.recordCheck("kraken-freestyle-calendar", { lastTried: at(0)().toISOString(), lastOk: at(0)().toISOString(), ok: true, message: "" });
  const r = await readCalendars({ store, now: at(6.1), fetch: neverFetch, spareRun: true });
  assert.deepEqual([r.read, r.spare, r.results.map((x) => [x.source, x.ok, x.skipped === true])], [false, false, [["kraken-public-calendar", false, false]]]);
  done();
});

test("GitHub's secret asks as the spare, and the timer's ticket always reads", async () => {
  const before = { ...process.env }, real = globalThis.fetch;
  Object.assign(process.env, { JOB_SECRET: "made-up-test-secret-0123456789", SUPABASE_URL: "https://bxwnpefnmlmvmwglrely.supabase.co", SUPABASE_SECRET_KEY: "sb_secret_test" });
  globalThis.fetch = async () => new Response("true");
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-14T20:00:00Z") });
  const { store, done } = tempStore();
  let asked = 0;
  const go = async (auth) => {
    const { req, res } = call("POST", { body: { read: true } });
    req.headers.authorization = auth;
    await handler(req, res, { store, fetch: async () => { asked++; throw new Error("That address took too long to answer."); } });
    return JSON.parse(res.body);
  };
  const T = `Ticket ${"ab".repeat(32)}`, G = "Bearer made-up-test-secret-0123456789";
  try {
    assert.deepEqual([await go(T), asked], [{ ok: true }, 2]);
    mock.timers.tick(3 * 60000);
    const r = await go(G);
    assert.deepEqual([r.read, r.spare, asked], [false, true, 2], "too soon to ask again, but the browser goes");
    for (const id of ["kraken-public-calendar", "kraken-freestyle-calendar"]) await store.recordCheck(id, { lastTried: new Date().toISOString(), lastOk: new Date().toISOString(), ok: true, message: "" });
    mock.timers.tick(60 * 60000);
    assert.equal((await go(G)).read, false, "GitHub leaves a good read alone");
    assert.equal(asked, 2);
    await go(T);
    assert.equal(asked, 4, "the timer reads anyway");
  } finally {
    mock.timers.reset();
    globalThis.fetch = real;
    for (const k of Object.keys(process.env)) if (!(k in before)) delete process.env[k];
    Object.assign(process.env, before);
    done();
  }
});

test("a calendar covers the days up to its last session, and the weekly page fills the ones not posted yet", async () => {
  const { store, done } = tempStore();
  await runRefresh({ store, fetch: neverFetch, pageFetch: pagesNet().fetch, now: NOW });
  const pattern = (await mine(store, "kraken-freestyle-week")).map((s) => s.date);
  assert.ok(pattern.some((d) => d > "2027-01-10"));
  /* Posted up to Sunday January 10: the pattern keeps the week after it, now and at every later look. */
  const net = feedNet({ ...FEEDS, freestyle: events(daily(TODAY, 29, "Open Freestyle | Drop-in")) });
  for (const h of [0, 8, 16]) {
    await readCalendars({ store, now: at(h), fetch: net.fetch });
    await runRefresh({ store, fetch: neverFetch, pageFetch: pagesNet().fetch, now: at(h + 1) });
    assert.equal((await store.checkOf("kraken-freestyle-calendar")).coveredTo, "2027-01-10");
    assert.deepEqual((await mine(store, "kraken-freestyle-week")).map((s) => s.date), pattern.filter((d) => d > "2027-01-10"), `after ${h} hours`);
  }
  done();
});

test("renamed sessions don't wipe the schedule at the first look, only when the next one agrees", async () => {
  const { store, done } = tempStore();
  await readCalendars({ store, now: NOW, fetch: feedNet({ ...FEEDS, freestyle: events(daily(TODAY, 35, "Open Freestyle | Drop-in")) }).fetch });
  const renamed = feedNet({ ...FEEDS, freestyle: events([...daily(TODAY, 35, "FS One | Drop-in"), { date: "2026-12-20", time: "6:00am - 7:00am", title: "Ice Dance & Testing" }]) });
  const first = await readCalendars({ store, now: at(8), fetch: renamed.fetch });
  assert.deepEqual([first.spare, first.results[1].ok], [false, false]);
  assert.match(first.results[1].message, /Far fewer sessions/);
  assert.equal((await mine(store, "kraken-freestyle-calendar")).length, 35 * 6);
  /* A look that failed in between neither agrees nor forgets, and its note fits the column. */
  await readCalendars({ store, now: at(12), fetch: feedNet({ ...FEEDS, freestyle: "nothing" }).fetch });
  assert.equal((await mine(store, "kraken-freestyle-calendar")).length, 35 * 6);
  const note = (await store.checkOf("kraken-freestyle-calendar")).message;
  assert.match(note, /^The rink's calendar has changed.*Far fewer sessions/);
  assert.ok(note.length <= 300);
  assert.equal((await readCalendars({ store, now: at(16), fetch: renamed.fetch })).results[1].ok, true);
  assert.equal((await mine(store, "kraken-freestyle-calendar")).length, 1);
  done();
});

test("the browser, sent for one calendar, is not the second look at the other", async () => {
  const { store, done } = tempStore();
  await readCalendars({ store, now: NOW, fetch: feedNet({ ...FEEDS, freestyle: events(daily(TODAY, 35, "Open Freestyle | Drop-in")) }).fetch });
  const renamed = [{ date: "2026-12-20", time: "6:00am - 7:00am", title: "Ice Dance & Testing" }];
  const r = await readCalendars({ store, now: at(8), fetch: feedNet({ public: "nothing", freestyle: events([...daily(TODAY, 35, "FS One | Drop-in"), ...renamed]) }).fetch });
  assert.deepEqual([r.spare, r.results.map((x) => x.ok)], [true, [false, false]]);
  const post = await saveCalendarPost({ store, now: at(8.1), body: { calendars: [{ name: "public", ...WK, rows: ROWS.public }, { name: "freestyle", ...WK, rows: renamed }] } });
  assert.deepEqual(post.results.map((x) => [x.ok, x.skipped === true]), [[true, false], [true, true]]);
  assert.equal((await mine(store, "kraken-freestyle-calendar")).length, 35 * 6);
  done();
});

test("one slow answer doesn't cost the fifth week: the browser's four weeks leave the later sessions as they were", async () => {
  const { store, done } = tempStore();
  await readCalendars({ store, now: NOW, fetch: feedNet({ ...FEEDS, freestyle: events(daily(TODAY, 35, "Open Freestyle | Drop-in")) }).fetch });
  const slow = await readCalendars({ store, now: at(8), fetch: async () => { throw new Error("That address took too long to answer."); } });
  assert.deepEqual([slow.spare, slow.results.map((x) => x.ok)], [true, [false, false]]);
  const shown = daily(TODAY, 28, "Open Freestyle | Drop-in").filter((r) => r.date <= coveredDays(WK, TODAY).to);
  const post = await saveCalendarPost({ store, now: at(8.1), body: { calendars: [{ name: "freestyle", ...WK, rows: shown }] } });
  assert.equal(post.results[0].ok, true);
  assert.equal((await mine(store, "kraken-freestyle-calendar")).length, 35 * 6);
  assert.equal((await store.checkOf("kraken-freestyle-calendar")).coveredTo, LAST);
  done();
});

test("the rink off the reader's list, or our own database failing: the browser doesn't go, and its rows aren't saved", async () => {
  const { store, done } = tempStore();
  const off = await readCalendars({ store, allowlist: [], fetch: neverFetch, now: NOW });
  assert.deepEqual([off.spare, off.results.map((x) => x.ok)], [false, [false, false]]);
  const post = await saveCalendarPost({ store, allowlist: [], now: NOW, body: { calendars: [{ name: "public", ...WK, rows: ROWS.public }] } });
  assert.equal(post.saved, false);
  assert.match(post.reason, /not on the list/);
  assert.equal((await mine(store, "kraken-public-calendar")).length, 0);
  store.replaceSessions = async () => { throw new Error("The database answered 503."); };
  const broken = await readCalendars({ store, now: at(1), fetch: feedNet().fetch });
  assert.deepEqual([broken.spare, broken.results.map((x) => x.ok)], [false, [false, false]]);
  done();
});

test("a calendar saved while the weekly page was still coming: nothing shows twice", async () => {
  const { store, done } = tempStore();
  const pages = pagesNet();
  await runRefresh({ store, fetch: neverFetch, now: NOW, pageFetch: async (url, opts) => {
    await readCalendars({ store, now: NOW, fetch: feedNet({ ...FEEDS, freestyle: events(daily(TODAY, 35, "Open Freestyle | Drop-in")) }).fetch });
    return pages.fetch(url, opts);
  } });
  assert.equal((await mine(store, "kraken-freestyle-week")).length, 0);
  assert.equal((await mine(store, "kraken-freestyle-calendar")).length, 35 * 6);
  done();
});

test("only the source, the site and the kind of answer written in the code are ever read", async () => {
  const { store, done } = tempStore();
  const args = { store, today: TODAY, at: NOW().toISOString(), now: NOW() };
  let calls = 0;
  const count = async () => (calls++, { text: "[]" });
  for (const src of [sourceRow("kraken-public-calendar", { url: "https://example.com/" }), sourceRow("kraken-public-calendar", { rinkId: "kent" }), sourceRow("kraken-freestyle-week"), { ...PUBLIC_ROW, id: "constructor" }]) {
    await assert.rejects(readFeed(src, { ...args, fetch: count }), /not the one written|knows/);
  }
  await assert.rejects(readFeed(PUBLIC_ROW, { ...args, fetch: count, allowlist: [] }), /not on the list/, "a rink taken off the list is not read at all");
  assert.equal(calls, 0);

  /* Through the real fetcher, with a pretend network: a redirect, a page instead of data, and a flood are refused. */
  const via = (res) => readFeed(PUBLIC_ROW, { ...args, fetch: (u, o) => safeFetch(u, { ...o, transport: async (url, { headers }) => (assert.deepEqual(Object.keys(headers).sort(), ["accept", "accept-encoding", "user-agent"]), res) }) });
  const body = (t) => Readable.from([Buffer.from(t)]);
  await assert.rejects(via({ status: 302, headers: { location: "https://www.krakencommunityiceplex.com/other" }, body: body("") }), /redirects/);
  await assert.rejects(via({ status: 200, headers: { "content-type": "text/html" }, body: body("<html>") }), /Not the kind of file/);
  await assert.rejects(via({ status: 200, headers: { "content-type": "application/json" }, body: body("x".repeat(FEED_LIMITS.maxBytes + 1)) }), /too big/);
  assert.equal((await store.sessionsOf("kraken-public-calendar", TODAY)).length, 0);
  assert.ok((await via({ status: 200, headers: { "content-type": "application/json; charset=utf-8" }, body: body(JSON.stringify(FEEDS.public)) })).kept > 0);
  done();
});

/* ---------- The endpoint ---------- */

function call(method, { secret, body, type = "application/json", raw } = {}) {
  const payload = raw !== undefined ? raw : body === undefined ? "" : JSON.stringify(body);
  const req = Readable.from(payload ? [Buffer.from(payload)] : []);
  req.method = method;
  req.headers = { ...(secret ? { authorization: `Bearer ${secret}` } : {}), ...(type ? { "content-type": type } : {}) };
  const res = { headers: {}, statusCode: 0, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b) { this.body = b; } };
  return { req, res };
}

test("the endpoint: the job's secret, a read that says whether the browser should go, and a post that is checked and saved", async () => {
  const SECRET = "made-up-test-secret-0123456789";
  const old = process.env.JOB_SECRET;
  process.env.JOB_SECRET = SECRET;
  /* The endpoint uses today's date, and the made-up calendar is for these weeks: without this the test failed from
     the day that calendar's first week was over (found 2026-12-22). */
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-14T20:00:00Z") });
  const { store, done } = tempStore();
  try {
    const run = async (method, opts) => {
      const { req, res } = call(method, opts);
      await handler(req, res, { store, fetch: async () => { throw new Error("no network here"); } });
      return { status: res.statusCode, body: JSON.parse(res.body), headers: res.headers };
    };
    assert.equal((await run("POST", { body: { calendars: [{ name: "public", ...WK, rows: ROWS.public }] } })).status, 401);
    assert.equal((await run("POST", { secret: "wrong-secret-0123456789", body: {} })).status, 401);
    assert.equal((await run("DELETE", { secret: SECRET })).status, 405);
    assert.equal((await run("GET", { secret: SECRET })).status, 405);
    assert.equal((await run("POST", { body: { read: true } })).status, 401);
    const read = await run("POST", { secret: SECRET, body: { read: true } });
    assert.deepEqual([read.status, read.body.read, read.body.spare, read.headers["cache-control"]], [200, true, true, "no-store"]);
    assert.deepEqual(read.body.results.map((x) => x.ok), [false, false], "this pretend network has nothing to give");
    for (const odd of [{ read: "yes" }, { read: true, url: "https://example.com/" }, null]) assert.equal((await run("POST", { secret: SECRET, body: odd })).status, 400);
    assert.equal((await run("POST", { secret: SECRET, raw: "{not json" })).status, 400);
    assert.equal((await run("POST", { secret: SECRET, body: {}, type: "text/plain" })).status, 400);
    assert.equal((await run("POST", { secret: SECRET, raw: "x".repeat(POST_LIMITS.bytes + 1) })).status, 400);
    assert.equal((await run("POST", { secret: SECRET, body: { calendars: [{ name: "hockey", rows: [] }] } })).status, 400);
    const ok = await run("POST", { secret: SECRET, body: { calendars: [{ name: "public", ...WK, rows: ROWS.public }] } });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.results[0].ok, true);
    assert.ok(!JSON.stringify(ok.body).includes("Sundays"), "the answer never repeats the rows");
  } finally {
    mock.timers.reset();
    process.env.JOB_SECRET = old;
    if (old === undefined) delete process.env.JOB_SECRET;
    done();
  }
});

/* ---------- The workflow ---------- */

const WORKFLOW = readFileSync(new URL("../../.github/workflows/kraken-calendar.yml", import.meta.url), "utf8");
const browseScript = () => {
  const m = /cat > browse\.mjs <<'SCRIPT'\n([\s\S]*?)\n\s*SCRIPT\n/.exec(WORKFLOW);
  assert.ok(m, "the browsing script is written out in the workflow");
  return m[1].replace(/^ {10}/gm, "");
};

test("the workflow follows refresh.yml's rules", () => {
  assert.match(WORKFLOW, /^permissions: \{\}$/m);
  assert.match(WORKFLOW, /workflow_dispatch:/);
  assert.doesNotMatch(WORKFLOW, /actions\/checkout/, "no code from the repository");
  assert.doesNotMatch(WORKFLOW, /pull_request|push:/, "only on a schedule or by hand");
  /* The secret appears only in the two steps that talk to our site, as an environment variable. */
  const secretLines = WORKFLOW.split("\n").filter((l) => l.includes("secrets."));
  assert.match(WORKFLOW, /on=\$\(jq -r 'if \.spare == true then "true" else "false" end' read\.json/, "the browser goes only when the site says so");
  assert.match(WORKFLOW, /if \[ "\$on" = false \] && \[ "\$\{held:-0\}" != 0 \]; then echo "::warning /, "a calendar held back is never quiet");
  assert.match(WORKFLOW, /jq -c '\{read, calendars: \[\.results\[\]\? \| \{source, ok\}\]\}'/);
  assert.deepEqual(secretLines.map((l) => l.trim()), ["JOB_SECRET: ${{ secrets.JOB_SECRET }}", "JOB_SECRET: ${{ secrets.JOB_SECRET }}"]);
  /* Three jobs: only "ask" and "send" have the environment and the secret; only "browse" installs anything or opens a page. */
  const job = (name, next) => WORKFLOW.slice(WORKFLOW.indexOf(`\n  ${name}:\n`), next ? WORKFLOW.indexOf(`\n  ${next}:\n`) : undefined);
  const [ask, browse, send] = [job("ask", "browse"), job("browse", "send"), job("send")];
  for (const j of [ask, browse, send]) assert.ok(j.length > 100);
  assert.doesNotMatch(browse, /JOB_SECRET|secrets\.|environment:/, "the browsing job holds no secret and no environment");
  for (const j of [ask, send]) {
    assert.match(j, /^    environment: refresh$/m);
    assert.match(j, /JOB_SECRET: \$\{\{ secrets\.JOB_SECRET \}\}/);
    assert.doesNotMatch(j, /npm|npx|playwright|pip |apt/i, "no install where the secret is");
  }
  assert.match(browse, /needs: ask/);
  assert.match(send, /needs: \[ask, browse\]/);
  /* Every action is pinned to a full commit, and the only ones are GitHub's own artifact pair. */
  const uses = [...WORKFLOW.matchAll(/uses: ([^\s]+)/g)].map((m) => m[1]);
  assert.deepEqual(uses.map((u) => u.split("@")[0]), ["actions/upload-artifact", "actions/download-artifact"]);
  for (const u of uses) assert.match(u, /@[0-9a-f]{40}$/);
  assert.match(browse, /retention-days: 1/);
  /* Playwright at one pinned version, only here. */
  const versions = [...WORKFLOW.matchAll(/playwright@([\w.-]+)/g)].map((m) => m[1]);
  assert.ok(versions.length >= 1 && versions.every((v) => /^\d+\.\d+\.\d+$/.test(v) && v === versions[0]), "an exact version");
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.ok(!pkg.dependencies && !pkg.devDependencies, "no app dependency");
  /* Uneven minutes, never at midnight in Seattle (08:00 UTC). */
  const crons = [...WORKFLOW.matchAll(/cron: "(\d+) (\d+) \* \* \*"/g)];
  assert.equal(crons.length, 3, "after each of the timer's reads (0082)");
  const timer = [...readFileSync(new URL("../supabase/migrations/0082_ice_timer.sql", import.meta.url), "utf8").matchAll(/'kraken-times-\d', '(\d+) (\d+) /g)].map((m) => +m[2] * 60 + +m[1]);
  crons.forEach(([, min, hour], i) => {
    const after = +hour * 60 + +min - timer[i];
    assert.ok(after >= 30 && after <= 90, `${after} minutes after the timer`);
  });
  for (const [, min, hour] of crons) {
    assert.ok(+min % 5 !== 0, "an uneven minute");
    assert.notEqual(+hour, 8);
  }
  /* The public log: only whether it ran and whether each calendar was saved. */
  assert.match(WORKFLOW, /jq -c '\{saved, read: \[\.results\[\]\? \| \{source, ok\}\]\}'/);
});

test("the browsing script: a visitor's view only, no direct requests, and it stops at a robot check", () => {
  const script = browseScript();
  const dir = mkdtempSync(join(tmpdir(), "kraken-wf-"));
  try {
    writeFileSync(join(dir, "browse.mjs"), script);
    execFileSync(process.execPath, ["--check", join(dir, "browse.mjs")]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  for (const forbidden of [/\bfetch\(/, /page\.request/, /context\.request/, /\brequest\.(get|post)\b/, /Umbraco/i, /daysmart/i, /storageState/, /addCookies/, /\.fill\(/, /\.type\(/, /goto\([^)]*\+/]) {
    assert.doesNotMatch(script, forbidden, String(forbidden));
  }
  assert.match(script, /https:\/\/www\.krakencommunityiceplex\.com\/public-drop-in-calendar\//);
  assert.match(script, /https:\/\/www\.krakencommunityiceplex\.com\/freestyle-calendar\//);
  assert.match(script, /blocked/);
  assert.match(script, /captcha/i);
  assert.match(script, /WEEKS = [2-5]\b/, "a few weeks only");
  assert.match(script, /from, weeks, rows/, "it says which weeks it showed");
});

/* ---------- The migration ---------- */

test("migration 0042: the switch off, the four sources, the new ways in, and the checks that run it", () => {
  const sql = readFileSync(new URL("../supabase/migrations/0042_page_reader.sql", import.meta.url), "utf8");
  assert.match(sql, /insert into public\.kill_switches \(name, enabled, note\) values \('page_reader', false,/);
  for (const id of Object.keys(KRAKEN_SOURCES)) {
    assert.ok(sql.includes(`'${id}'`), id);
    assert.ok(sql.includes(`'${KRAKEN_SOURCES[id].url}'`), `${id}'s address matches the code`);
  }
  assert.match(sql, /via in \('ics', 'google', 'page', 'browser'\)/);
  assert.match(sql, /on conflict \(id\) do nothing;/, "a re-run never turns a forgotten source back on");
  assert.doesNotMatch(sql, /do update/);
  assert.match(sql, /add column covered_from date, add column covered_to date/);
  const ci = readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8");
  assert.ok(ci.includes("supabase/tests/page_reader.sql"));
  const ready = readFileSync(new URL("../supabase/checks/ready.sql", import.meta.url), "utf8");
  assert.match(ready, /page_reader/);
  assert.match(ready, /not has_table_privilege\('authenticated', 'public.kill_switches'/);
  assert.match(ready, /not has_column_privilege\('authenticated', 'public.schedule_sources', 'url'/);
  const seed = JSON.parse(readFileSync(new URL("../data/rinks.json", import.meta.url), "utf8"));
  for (const id of Object.keys(KRAKEN_SOURCES)) {
    const s = seed.sources.find((x) => x.id === id);
    assert.ok(s, `${id} is in the local seed`);
    assert.equal(s.url, KRAKEN_SOURCES[id].url);
    assert.equal(s.via, KRAKEN_SOURCES[id].via);
  }
});
