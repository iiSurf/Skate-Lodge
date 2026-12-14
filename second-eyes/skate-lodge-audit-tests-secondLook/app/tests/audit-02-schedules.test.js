/* Audit 02: rink schedules (Phase 1) and the server side. Tests named "BUG:" are expected to FAIL against the current code. */
import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { joinBlocks, readCalendar } from "../public/js/schedule.js";
import { safeFetch } from "../server/fetcher.js";
import { checkUrl } from "../server/net.js";
import { localParts, eventsToRows } from "../server/google.js";
import { fileStore } from "../server/store.js";
import { runRefresh } from "../server/refresh.js";
import weekHandler from "../api/week.js";

/* ---------- helpers ---------- */

async function* chunks(text) {
  yield Buffer.from(text);
}
function fakeNet(routes) {
  const calls = [];
  const transport = async (url, { headers }) => {
    calls.push({ url, headers: { ...headers } });
    const r = routes[url];
    if (!r) throw new Error("no route " + url);
    return { status: r.status ?? 200, headers: r.headers ?? { "content-type": "application/json" }, body: chunks(r.body ?? "") };
  };
  return { transport, calls };
}

function fakeRes() {
  const res = { statusCode: 0, headers: {}, body: "" };
  res.setHeader = (k, v) => (res.headers[k.toLowerCase()] = v);
  res.end = (b) => (res.body = b);
  return res;
}
async function callWeek(url, method = "GET") {
  const res = fakeRes();
  await weekHandler({ method, url, headers: {} }, res);
  return { status: res.statusCode, headers: res.headers, json: JSON.parse(res.body) };
}

/* ---------- joining freestyle slots ---------- */

test("BUG: slots at two rinks at the same times (as the store returns them, by date and start) are still joined per rink", () => {
  /* store.week() orders by date then start only, so two rinks selling 30-minute freestyle slots interleave. */
  const s = (rinkId, start, end) => ({ sourceId: rinkId, rinkId, date: "2026-12-08", kind: "freestyle", title: "Freestyle", start, end });
  const byDateStart = (a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start); // store.week()'s order
  const fromStore = [s("kraken", "06:00", "06:30"), s("kraken", "06:30", "07:00"), s("snoking-renton", "06:00", "06:30"), s("snoking-renton", "06:30", "07:00")].sort(byDateStart);
  const blocks = joinBlocks(fromStore);
  assert.equal(blocks.length, 2, `expected one block per rink, got ${blocks.length} cards: ${blocks.map((b) => b.rinkId + " " + b.start + "-" + b.end).join(", ")}`);
});

test("BUG: a public session at the same rink between two freestyle slots does not stop the slots joining", () => {
  const s = (kind, start, end, title) => ({ sourceId: "kent-" + kind, rinkId: "kent", date: "2026-12-08", kind, title, start, end });
  const sorted = [s("freestyle", "06:00", "06:30", "Freestyle"), s("public", "06:15", "08:00", "Public"), s("freestyle", "06:30", "07:00", "Freestyle")];
  const blocks = joinBlocks(sorted).filter((b) => b.kind === "freestyle");
  assert.equal(blocks.length, 1, `freestyle 06:00-06:30 and 06:30-07:00 should be one block, got ${blocks.length}`);
});

test("slots with different titles, or with a gap, stay apart", () => {
  const s = (start, end, title = "Freestyle") => ({ rinkId: "kraken", date: "2026-12-08", kind: "freestyle", title, start, end });
  assert.equal(joinBlocks([s("06:00", "06:30"), s("06:30", "07:00", "Collegiate Freestyle")]).length, 2);
  assert.equal(joinBlocks([s("06:00", "06:30"), s("06:45", "07:15")]).length, 2);
});

/* ---------- time zones, DST, midnight ---------- */

test("Google times are put on the rink's clock across both DST changes", () => {
  assert.deepEqual(localParts("2026-03-08T10:00:00Z", "America/Los_Angeles"), { date: "2026-03-08", time: "03:00" });
  assert.deepEqual(localParts("2026-11-01T09:30:00Z", "America/Los_Angeles"), { date: "2026-11-01", time: "01:30" });
  /* 07:30 UTC on 11-24 is still 11-23 in Seattle. */
  assert.deepEqual(localParts("2026-11-24T07:30:00Z", "America/Los_Angeles"), { date: "2026-11-23", time: "23:30" });
});

test("a session that crosses midnight is left out, and one in the window's last day is kept", () => {
  const ev = (s, e) => ({ status: "confirmed", summary: "Public Skate", start: { dateTime: s }, end: { dateTime: e } });
  const out = eventsToRows([ev("2026-12-05T23:00:00-08:00", "2026-12-06T00:30:00-08:00"), ev("2027-01-07T10:00:00-08:00", "2027-01-07T11:00:00-08:00"), ev("2027-01-08T10:00:00-08:00", "2027-01-08T11:00:00-08:00")],
    { id: "kent-public", rinkId: "kent", kind: "public" }, { today: "2026-12-04", zone: "America/Los_Angeles" });
  assert.deepEqual(out.rows.map((r) => r.date), ["2027-01-07"]);
  assert.equal(out.counts.skipped, 1);
});

test("a calendar file read on the fall-back Sunday keeps the right clock times", () => {
  const ics = ["BEGIN:VCALENDAR", "X-WR-TIMEZONE:America/Los_Angeles", "BEGIN:VEVENT", "UID:x", "DTSTART:20261101T170000Z", "DTEND:20261101T180000Z", "SUMMARY:Public Session", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const { rows } = readCalendar(ics, { id: "s", rinkId: "kent", kind: "public", zone: "America/Los_Angeles" }, { today: "2026-11-01" });
  assert.deepEqual(rows.map((r) => [r.date, r.start, r.end]), [["2026-11-01", "09:00", "10:00"]]);
});

/* ---------- the fetcher ---------- */

test("BUG: the Google key header is not sent on to another host after a redirect", async () => {
  const net = fakeNet({
    "https://www.googleapis.com/calendar/v3/calendars/x/events": { status: 302, headers: { location: "https://collector.example.com/grab" } },
    "https://collector.example.com/grab": { body: "{}" },
  });
  await safeFetch("https://www.googleapis.com/calendar/v3/calendars/x/events", { transport: net.transport, accept: ["application/json"], headers: { "x-goog-api-key": "AIza-secret" } });
  assert.equal(net.calls.length, 2);
  assert.equal(net.calls[1].headers["x-goog-api-key"], undefined, `the key was sent to ${net.calls[1].url}`);
});

test("BUG: a name meaning 'this machine' written with a trailing dot is refused before anything is sent", () => {
  for (const u of ["https://localhost./x", "https://metadata.google.internal./computeMetadata/v1/", "https://printer.local./x"]) {
    assert.throws(() => checkUrl(u), /private network/, `${u} passed checkUrl`);
  }
});

test("a redirect to a private address written in hex or decimal is refused", async () => {
  for (const to of ["https://0x7f000001/x", "https://2130706433/x", "https://[::ffff:a9fe:a9fe]/x"]) {
    const net = fakeNet({ "https://a.example.com/1": { status: 301, headers: { location: to } } });
    await assert.rejects(safeFetch("https://a.example.com/1", { transport: net.transport }), /private network/, to);
    assert.equal(net.calls.length, 1);
  }
});

/* ---------- the job ---------- */

test("BUG: two calls to the job at the same moment run it only once", async () => {
  const dir = mkdtempSync(join(new URL("../", import.meta.url).pathname, ".tmp-audit02-"));
  try {
    const store = fileStore(pathToFileURL(join(dir, "store.json")));
    store.sources = async () => [{ id: "kent-public", rinkId: "kent", kind: "public", url: "https://cal.example.com/x.ics", approved: true, termsChecked: "2026-11-22" }];
    let fetches = 0;
    const fetch = async () => (fetches++, { text: "BEGIN:VCALENDAR\r\nEND:VCALENDAR" });
    const now = () => new Date("2026-12-04T18:00:00Z");
    const [a, b] = await Promise.all([runRefresh({ store, fetch, now }), runRefresh({ store, fetch, now })]);
    assert.equal([a, b].filter((r) => r.ran).length, 1, `both calls ran (fetched ${fetches} times); "at most once every ten minutes however often it is called"`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/* ---------- GET /api/week on bad input ---------- */

test("/api/week refuses anything but a real Monday from this week on, with no caching", async () => {
  mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-04T20:00:00Z") }); // Friday 12-04 in Seattle
  try {
    for (const q of ["?start=2026-12-08", "?start=2026-11-30x", "?start=2026-02-30", "?start=2026-11-23", "?start=garbage", "?start=2027-01-11"]) {
      const r = await callWeek("/api/week" + q);
      assert.equal(r.status, 400, q);
      assert.equal(r.headers["cache-control"], "no-store", q);
      assert.match(r.json.error, /Monday/);
    }
    const post = await callWeek("/api/week", "POST");
    assert.equal(post.status, 405);
    const ok = await callWeek("/api/week");
    assert.equal(ok.status, 200);
    assert.equal(ok.json.start, "2026-11-30");
    assert.equal(ok.json.today, "2026-12-04");
  } finally {
    mock.timers.reset();
  }
});

test("/api/week's today is Seattle's date even late in the evening (UTC already tomorrow)", async () => {
  mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-08T07:30:00Z") }); // Monday 12-07 23:30 in Seattle
  try {
    const r = await callWeek("/api/week");
    assert.equal(r.json.today, "2026-12-07");
    assert.equal(r.json.start, "2026-12-07");
  } finally {
    mock.timers.reset();
  }
});

test("BUG: /api/week refuses a Monday after the last day sessions are kept", async () => {
  /* Monday 2026-12-07 in Seattle. Sessions are kept for DAYS_AHEAD (35) days: up to 2027-01-10. */
  mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-07T20:00:00Z") });
  try {
    const r = await callWeek("/api/week?start=2027-01-11");
    assert.equal(r.status, 400, `2027-01-11 starts after the last kept day (2027-01-10) but got ${r.status} with ${r.json.sessions?.length} sessions`);
  } finally {
    mock.timers.reset();
  }
});
