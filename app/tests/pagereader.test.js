/* The page reader (server/pagereader.js, server/htmltext.js), tested only on made-up pages in tests/fixtures/pages and a
   pretend network. No real site is ever fetched here. */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tokenize, pageParts, decodeText } from "../server/htmltext.js";
import {
  PAGE_HOSTS, PAGE_LIMITS, USER_AGENT, allowedHosts, checkPageUrl, fetchPage, findRange, findDate, readPage, runPageReader,
} from "../server/pagereader.js";
import { KIND_IDS, kindName } from "../public/js/ice.js";

const page = (name) => readFileSync(new URL(`./fixtures/pages/${name}`, import.meta.url), "utf8");
const TODAY = "2026-12-13"; // a Sunday
const src = (over = {}) => ({ id: "made-up-source", rinkId: "made-up-rink", shape: "days", kind: "mixed", ...over });
const brief = (rows) => rows.map((r) => `${r.date} ${r.start}-${r.end} ${r.kind}`);

/* Every row the reader gives is in the calendar job's shape and passes the output checks. */
function assertClean(rows) {
  for (const r of rows) {
    assert.deepEqual(Object.keys(r).sort(), ["date", "end", "kind", "rinkId", "sourceId", "start", "title"]);
    assert.match(r.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(r.start, /^([01]\d|2[0-3]):[0-5]\d$/);
    assert.match(r.end, /^([01]\d|2[0-3]):[0-5]\d$/);
    assert.ok(r.end > r.start);
    assert.ok(KIND_IDS.includes(r.kind) && r.kind !== "other");
    assert.equal(r.title, kindName(r.kind), "the title is always our own name for the kind");
  }
}

/* ---------- The host list ---------- */

test("the host list holds only the Kraken rink, frozen, and the reader opens nothing else", async () => {
  assert.deepEqual(PAGE_HOSTS.map((e) => e.host), ["www.krakencommunityiceplex.com"]);
  assert.ok(Object.isFrozen(PAGE_HOSTS) && PAGE_HOSTS.every((e) => Object.isFrozen(e)));
  assert.equal(PAGE_HOSTS[0].termsChecked, "2026-12-13", "the day of the rink's written yes");
  assert.match(PAGE_HOSTS[0].note, /in writing/);
  assert.deepEqual(allowedHosts(PAGE_HOSTS, new Date("2026-12-13T20:00:00Z")), ["www.krakencommunityiceplex.com"]);
  assert.deepEqual(allowedHosts(PAGE_HOSTS, new Date("2026-12-12T20:00:00Z")), [], "not before the day of the yes");
  assert.throws(() => checkPageUrl("https://schedule.cedar-hollow.example/hours"), /not on the list/);
  assert.throws(() => checkPageUrl("https://krakencommunityiceplex.com/x/"), /not on the list/, "the exact host only");
  let called = false;
  await assert.rejects(fetchPage("https://schedule.cedar-hollow.example/hours", { fetch: async () => { called = true; } }), /not on the list/);
  const r = await runPageReader({ store: { switchOn: async () => true }, sources: [src({ url: "https://schedule.cedar-hollow.example/", termsChecked: "2026-12-01" })] });
  assert.equal(r.results[0].ok, false);
  assert.equal(called, false);
});

const HOST = "schedule.cedar-hollow.example";
const LIST = [{ host: HOST, termsChecked: "2026-12-01", note: "Made up for tests: its made-up terms allow reading." }];

test("only well-written entries count: an exact host, the day its terms were read, and a note", () => {
  const now = new Date("2026-12-13T12:00:00Z");
  assert.deepEqual(allowedHosts(LIST, now), [HOST]);
  for (const bad of [
    { host: "*.cedar-hollow.example", termsChecked: "2026-12-01", note: LIST[0].note },
    { host: "Schedule.Cedar-Hollow.example", termsChecked: "2026-12-01", note: LIST[0].note },
    { host: "cedar-hollow", termsChecked: "2026-12-01", note: LIST[0].note },
    { host: HOST, note: LIST[0].note },
    { host: HOST, termsChecked: "2026-02-30", note: LIST[0].note },
    { host: HOST, termsChecked: "2027-01-01", note: LIST[0].note },
    { host: HOST, termsChecked: "2026-12-01", note: "ok" },
    { host: HOST, termsChecked: "2026-12-01" },
    null,
    "schedule.cedar-hollow.example",
  ]) assert.deepEqual(allowedHosts([bad], now), [], JSON.stringify(bad));
});

test("addresses off the list, not https, or asking a data service or carrying a key are refused before anything is sent", () => {
  assert.equal(checkPageUrl(`https://${HOST}/hours?month=12`, LIST).hostname, HOST);
  for (const u of [
    `http://${HOST}/hours`,
    `https://${HOST}:8443/hours`,
    `https://user:pw@${HOST}/hours`,
    "https://cedar-hollow.example/hours",
    `https://www.${HOST}/hours`,
    `https://${HOST}.elsewhere.example/hours`,
    "https://elsewhere.example/hours",
    "https://127.0.0.1/hours",
    `https://${HOST}/hours?api_key=pk_made_up`,
    `https://${HOST}/hours?token=made-up`,
    `https://${HOST}/hours?sessionid=made-up`,
    `https://${HOST}/api/v1/events`,
    `https://${HOST}/graphql`,
    `https://${HOST}/events.json`,
    `https://${HOST}/season.pdf`,
    `https://${HOST}/calendar.ics`,
    "not an address",
  ]) assert.throws(() => checkPageUrl(u, LIST), Error, u);
});

/* ---------- Fetching, with a pretend network ---------- */

async function* chunks(text, size = 4096) {
  for (let i = 0; i < text.length; i += size) yield Buffer.from(text.slice(i, i + size));
}
function fakeNet(routes) {
  const calls = [];
  const transport = async (url, { headers, signal }) => {
    calls.push({ url, headers });
    const r = routes[url];
    if (!r) throw new Error("no route");
    if (typeof r === "function") return r({ signal });
    return { status: r.status ?? 200, headers: r.headers ?? { "content-type": "text/html; charset=utf-8" }, body: chunks(r.body ?? "") };
  };
  return { transport, calls };
}
const URL1 = `https://${HOST}/hours`;

test("a page is fetched with no cookies, no key and a plain client name, and no link in it is followed", async () => {
  const { transport, calls } = fakeNet({ [URL1]: { body: page("hostile.html") } });
  const html = await fetchPage(URL1, { allowlist: LIST, transport });
  assert.match(html, /Thornbury Rink/);
  assert.equal(calls.length, 1, "only the one page: no meta refresh, link, frame or script address is followed");
  assert.deepEqual(Object.keys(calls[0].headers).sort(), ["accept", "accept-encoding", "user-agent"]);
  assert.equal(calls[0].headers.accept, "text/html");
  assert.equal(calls[0].headers["user-agent"], USER_AGENT);
  assert.match(USER_AGENT, /^SkateLodge-page-reader\/[\d.]+$/, "names no person");
});

test("redirects must stay on the same allowed host, and stay https", async () => {
  const hop = (to) => ({ status: 302, headers: { location: to }, body: chunks("") });
  const ok = fakeNet({ [URL1]: hop("/hours/december"), [`https://${HOST}/hours/december`]: { body: "<p>hi</p>" } });
  assert.equal(await fetchPage(URL1, { allowlist: LIST, transport: ok.transport }), "<p>hi</p>");
  for (const to of ["https://elsewhere.example/hours", `https://www.${HOST}/hours`, `http://${HOST}/hours`, "https://169.254.169.254/latest"]) {
    const net = fakeNet({ [URL1]: hop(to), [to]: { body: "<p>should not be read</p>" } });
    await assert.rejects(fetchPage(URL1, { allowlist: LIST, transport: net.transport }), Error, to);
    assert.equal(net.calls.length, 1, to);
  }
  const loop = fakeNet({ [URL1]: hop(URL1) });
  await assert.rejects(fetchPage(URL1, { allowlist: LIST, transport: loop.transport }), /redirects/);
});

test("too big, the wrong kind of file, an error answer, or too slow is refused", async () => {
  const big = "<p>" + "x".repeat(PAGE_LIMITS.maxBytes) + "</p>";
  await assert.rejects(fetchPage(URL1, { allowlist: LIST, transport: fakeNet({ [URL1]: { body: big } }).transport }), /too big/);
  await assert.rejects(
    fetchPage(URL1, { allowlist: LIST, transport: fakeNet({ [URL1]: { headers: { "content-type": "text/html", "content-length": String(10 * 1024 * 1024) }, body: "" } }).transport }),
    /too big/,
  );
  for (const type of ["application/json", "application/pdf", "text/calendar", "application/octet-stream", ""]) {
    const net = fakeNet({ [URL1]: { headers: type ? { "content-type": type } : {}, body: "{}" } });
    await assert.rejects(fetchPage(URL1, { allowlist: LIST, transport: net.transport }), /kind of file/, type);
  }
  await assert.rejects(fetchPage(URL1, { allowlist: LIST, transport: fakeNet({ [URL1]: { status: 403, body: "no robots" } }).transport }), /403/);
  const slow = fakeNet({
    [URL1]: ({ signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error("aborted")))),
  });
  const keep = PAGE_LIMITS.timeoutMs;
  PAGE_LIMITS.timeoutMs = 50;
  try {
    await assert.rejects(fetchPage(URL1, { allowlist: LIST, transport: slow.transport }), /too long/);
  } finally {
    PAGE_LIMITS.timeoutMs = keep;
  }
});

/* ---------- Reading times and dates ---------- */

test("times are read only when they are clearly times", () => {
  const r = (l) => (findRange(l) ? `${findRange(l).start}-${findRange(l).end}` : null);
  assert.equal(r("Public Skate 12:00 PM - 2:30 PM"), "12:00-14:30");
  assert.equal(r("6am-7:15am Freestyle"), "06:00-07:15");
  assert.equal(r("6:00 - 7:15 PM"), "18:00-19:15");
  assert.equal(r("11:00 - 12:30 PM"), "11:00-12:30");
  assert.equal(r("10 a.m. to 9 p.m."), "10:00-21:00");
  assert.equal(r("noon - 1:30pm"), "12:00-13:30");
  assert.equal(r("8pm-midnight"), "20:00-23:59");
  assert.equal(r("18:00–19:15"), "18:00-19:15");
  assert.equal(r("Ages 6-12, 3pm - 5pm"), "15:00-17:00");
  for (const l of ["6:00 - 7:15", "9:30pm - 1am", "25:00 - 26:00", "13:00-25:00", "TBA", "3:00 PM - 3:00 PM", "Rink 1-2"]) assert.equal(r(l), null, l);
});

test("dates must be real, near today, and on the day of the week they name", () => {
  assert.equal(findDate("Monday, December 14, 2026", TODAY), "2026-12-14");
  assert.equal(findDate("Tue Dec 15", TODAY), "2026-12-15");
  assert.equal(findDate("Fri 1/8", TODAY), "2027-01-08");
  assert.equal(findDate("2026-12-20", TODAY), "2026-12-20");
  assert.equal(findDate("Thu 12/17/2026", TODAY), "2026-12-17");
  for (const d of ["Monday, December 15, 2026", "February 30, 2027", "13/45/2026", "June 5, 1990", "Dec 14, 2031"]) assert.equal(findDate(d, TODAY), "odd", d);
  assert.equal(findDate("No public sessions today.", TODAY), null);
});

/* ---------- The three page shapes ---------- */

test("a month calendar of opening hours", () => {
  const { rows, counts } = readPage(page("month-hours.html"), src({ shape: "month", kind: "public" }), { today: TODAY });
  assertClean(rows);
  assert.equal(rows.length, 21);
  assert.deepEqual(brief(rows).slice(0, 5), [
    "2026-12-13 12:00-14:30 public", "2026-12-13 18:00-20:00 public", "2026-12-15 15:30-17:30 public", "2026-12-16 15:30-17:30 public", "2026-12-17 15:30-17:30 public",
  ]);
  assert.ok(!rows.some((r) => ["2026-12-14", "2026-12-21", "2026-12-25"].includes(r.date)), "closed days have no session");
  assert.ok(!rows.some((r) => r.date === "2026-12-19" && r.start === "20:00"), "the hockey game is hidden");
  assert.ok(rows.some((r) => r.date === "2026-12-31" && r.start === "20:00" && r.end === "23:59"));
  assert.ok(!rows.some((r) => r.date < TODAY || r.date > "2026-12-31"), "greyed days of November and January are left out");
  assert.ok(!rows.some((r) => r.start === "09:00"), "the script's data is never read");
  assert.equal(counts.hidden, 1);
  assert.ok(rows.every((r) => r.sourceId === "made-up-source" && r.rinkId === "made-up-rink"));
});

test("a list of days, one rink picked out of two", () => {
  const { rows } = readPage(page("week-days.html"), src({ where: "Rink A" }), { today: TODAY });
  assertClean(rows);
  assert.deepEqual(brief(rows), [
    "2026-12-13 06:00-07:15 freestyle",
    "2026-12-14 06:00-06:30 freestyle",
    "2026-12-14 06:30-07:00 freestyle",
    "2026-12-14 11:00-12:30 stick",
    "2026-12-16 09:30-11:00 adult",
    "2026-12-16 16:00-17:00 learn",
    "2026-12-19 12:00-14:00 public",
  ]);
  const all = readPage(page("week-days.html"), src(), { today: TODAY }).rows;
  assert.ok(all.some((r) => r.date === "2026-12-13" && r.kind === "public"), "without a rink named, Rink B's public skate is in");
  assert.ok(!all.some((r) => /hockey|practice|rental|resurfac/i.test(r.title)));
});

test("a list table covering two rinks", () => {
  const { rows, counts } = readPage(page("table-list.html"), src({ shape: "table", where: "Larkspur" }), { today: TODAY });
  assertClean(rows);
  assert.deepEqual(brief(rows), [
    "2026-12-17 06:00-07:00 freestyle",
    "2026-12-17 12:00-13:30 public",
    "2026-12-18 10:00-11:00 stick",
    "2026-12-21 19:30-21:00 collegiate",
  ]);
  assert.equal(counts.odd, 1, "Sat 12/20 is a Sunday");
  assert.equal(counts.outside, 2, "1 December has passed and March is past the five weeks");
  assert.equal(counts.hidden, 1, "the birthday party");
  assert.equal(counts.skipped, 1, "TBA");
});

/* ---------- Hostile and broken pages ---------- */

test("a hostile page: no script, comment, attribute, frame or odd date gets through, and no page words reach a row", () => {
  const html = page("hostile.html");
  const { rows, counts } = readPage(html, src(), { today: TODAY });
  assertClean(rows);
  assert.deepEqual(brief(rows), [
    "2026-12-14 09:00-10:00 public",
    "2026-12-14 10:30-11:30 public",
    "2026-12-14 11:45-12:15 freestyle",
    "2026-12-14 19:00-20:30 public",
    "2026-12-17 09:00-10:00 freestyle",
  ]);
  assert.ok(counts.odd >= 3, "a wrong weekday, February 30 and 1990");
  const text = JSON.stringify(rows);
  for (const bad of ["Ignore", "script", "alert", "onerror", "cookie", "javascript", "elsewhere", "‮"]) assert.ok(!text.includes(bad), bad);
  /* What the tokenizer keeps: no attribute, no script or style text, no comment, nothing after an unfinished script. */
  const words = pageParts(html).map((p) => (p.type === "line" ? p.text : JSON.stringify(p.rows))).join("\n");
  for (const bad of ["document.write", "fetch(", "content:", "data-time", "onload", "https://", "3am-4am", "5am-6am", "Friday, December 18"]) assert.ok(!words.includes(bad), bad);
  assert.match(words, /<script>alert\(1\)<\/script>/, "escaped markup stays plain words");
});

test("a page that fills itself by script gives nothing, in every shape", () => {
  for (const shape of ["days", "month", "table"]) {
    const { rows } = readPage(page("shell.html"), src({ shape }), { today: TODAY });
    assert.deepEqual(rows, [], shape);
  }
  assert.ok(!JSON.stringify(pageParts(page("shell.html"))).includes("pk_live"), "a key in plain view is never even kept");
});

test("a calendar whose days are out of order is refused whole; unfinished markup does not throw", () => {
  assert.throws(() => readPage(page("broken.html"), src({ shape: "month", kind: "public" }), { today: TODAY }), /out of order/);
  assert.doesNotThrow(() => pageParts(page("broken.html")));
  assert.deepEqual(readPage(page("broken.html"), src({ kind: "public" }), { today: TODAY }).rows, []);
});

test("a flood of sessions, a huge page, or a tag bomb is refused with a plain sentence, never the page's words", () => {
  const MARK = "MADE-UP-MARKER-7731";
  const clock = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const flood = `<h3>Monday, December 14, 2026</h3>` + Array.from({ length: 40 }, (_, i) => `<div>${MARK} ${clock(780 + i * 10)} - ${clock(800 + i * 10)} Public Skate</div>`).join("");
  assert.throws(() => readPage(flood, src(), { today: TODAY }), (e) => /too many sessions on one day/.test(e.message) && !e.message.includes(MARK));
  const many = Array.from({ length: 34 }, (_, d) => {
    const date = new Date(Date.UTC(2026, 11, 13 + d)).toISOString().slice(0, 10);
    return `<h3>${date}</h3>` + Array.from({ length: 20 }, (_, i) => `<div>${String(6 + (i % 14)).padStart(2, "0")}:${String(i).padStart(2, "0")} - 21:00 Public Skate</div>`).join("");
  }).join("");
  assert.throws(() => readPage(many, src(), { today: TODAY }), /too many sessions\./);
  assert.throws(() => readPage("<p>" + "x".repeat(PAGE_LIMITS.maxBytes + 1), src(), { today: TODAY }), /too big/);
  const t0 = Date.now();
  assert.throws(() => tokenize("<b>".repeat(250000)), /too many tags/);
  assert.throws(() => pageParts("<table></table>".repeat(60)), /too many tables/);
  /* Pathological input stays quick: an unfinished quote, a sea of "<", and an unclosed script. */
  tokenize('<a href="' + "x".repeat(1_000_000));
  tokenize("<".repeat(1_000_000).slice(0, 190000));
  tokenize("<script>" + "<b>".repeat(500000));
  assert.ok(Date.now() - t0 < 3000, "bounded work");
});

test("sources must name a known shape and kind", () => {
  for (const bad of [{ shape: "pdf" }, { kind: "other" }, { kind: "party" }, { id: "" }, { where: "" }, { where: "x".repeat(61) }]) {
    assert.throws(() => readPage("<p></p>", src(bad), { today: TODAY }), Error, JSON.stringify(bad));
  }
  assert.throws(() => readPage("<p></p>", src(), { today: "2026-13-01" }));
});

test("entities are decoded and hidden characters removed", () => {
  assert.equal(decodeText("Stick &amp; Puck&nbsp;&ndash;&#39;&#x41;&bogus;"), "Stick & Puck –'A&bogus;");
  assert.equal(decodeText("Free‮style​\u0000").replace(/\s+/g, " ").trim(), "Free style");
});

/* ---------- The job, never scheduled ---------- */

test("the job needs a listed host, its switch on, and a source whose terms were read; it returns drafts and writes nothing", async () => {
  const net = fakeNet({ [URL1]: { body: page("month-hours.html") } });
  const now = () => new Date("2026-12-13T20:00:00Z");
  const source = src({ shape: "month", kind: "public", url: URL1, termsChecked: "2026-12-01", zone: "America/Los_Angeles" });
  const writes = [];
  const store = (on) => ({ switchOn: async (name) => name === "page_reader" && on, replaceSessions: async () => writes.push(1) });

  assert.equal((await runPageReader({ store: store(false), sources: [source], allowlist: LIST, transport: net.transport, now })).ran, false);
  assert.equal((await runPageReader({ store: null, sources: [source], allowlist: LIST, transport: net.transport, now })).ran, false);
  assert.equal(net.calls.length, 0);

  const r = await runPageReader({
    store: store(true),
    sources: [source, { ...source, id: "unread-terms", termsChecked: undefined }, { ...source, id: "elsewhere", url: "https://elsewhere.example/hours" }],
    allowlist: LIST, transport: net.transport, now,
  });
  assert.equal(r.ran, true);
  assert.equal(r.results[0].ok, true);
  assert.equal(r.results[0].drafts.length, 21);
  assert.equal(r.results[1].ok, false);
  assert.match(r.results[1].message, /terms/);
  assert.equal(r.results[2].ok, false);
  assert.match(r.results[2].message, /not on the list/);
  assert.equal(net.calls.length, 1);
  assert.equal(writes.length, 0, "nothing is written");

  const hostileNet = fakeNet({ [URL1]: { body: `<h2>December 2026</h2><table><tr><td>1 SECRET-PAGE-WORDS</td><td>7</td></tr></table>` } });
  const bad = await runPageReader({ store: store(true), sources: [source], allowlist: LIST, transport: hostileNet.transport, now });
  assert.equal(bad.results[0].ok, false);
  assert.ok(!bad.results[0].message.includes("SECRET"), "the error is our own sentence");
});

test("the general reader (runPageReader) is not wired into any job: only the Kraken readers are, through kraken.js", () => {
  for (const f of ["../server/refresh.js", "../server/kraken.js", "../vercel.json"]) {
    assert.ok(!readFileSync(new URL(f, import.meta.url), "utf8").includes("runPageReader"), f);
  }
  assert.ok(!readFileSync(new URL("../server/refresh.js", import.meta.url), "utf8").includes("pagereader"), "refresh.js reaches pages only through kraken.js");
});

test("the local store treats a missing page_reader switch as off, and keeps the schedule job's default", async () => {
  const { fileStore } = await import("../server/store.js");
  const { mkdtempSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { pathToFileURL } = await import("node:url");
  const dir = mkdtempSync(join(tmpdir(), "pagereader-"));
  const missing = fileStore(pathToFileURL(join(dir, "none.json")));
  assert.equal(await missing.switchOn("page_reader"), false);
  assert.equal(await missing.switchOn("schedule_job"), true);
  const f = join(dir, "store.json");
  writeFileSync(f, JSON.stringify({ sessions: [], checks: {}, runs: {}, switches: {} }));
  assert.equal(await fileStore(pathToFileURL(f)).switchOn("page_reader"), false);
  writeFileSync(f, JSON.stringify({ sessions: [], checks: {}, runs: {}, switches: { page_reader: "yes" } }));
  assert.equal(await fileStore(pathToFileURL(f)).switchOn("page_reader"), false);
  writeFileSync(f, JSON.stringify({ sessions: [], checks: {}, runs: {}, switches: { page_reader: true } }));
  assert.equal(await fileStore(pathToFileURL(f)).switchOn("page_reader"), true);
});

/* ---------- The separate review's fixes (2026-12-13) ---------- */

test("the path is read as the site reads it: decoded, with ;parameters, and data services and handlers refused", () => {
  for (const p of [
    "/x;jsessionid=1", "/hours;Token=abc", "/%61pi/x", "/x.json%3b", "/x.json;v=1", "/wp-json/x", "/WP-JSON/wp/v2/events",
    "/wp-admin/admin-ajax.php", "/ajax/schedule", "/odata/Sessions", "/feed", "/events/feed/", "/schedule.aspx", "/Handler.ashx",
    "/x.svc", "/bad%E0%A4%A", "/a%252Fb", "/a%2Fapi", "/%2e%2e/api",
  ]) assert.throws(() => checkPageUrl(`https://${HOST}${p}`, LIST), Error, p);
  for (const p of ["/hours", "/skating/public-skate", "/schedule/december-2026", "/hours;view=month", "/design", "/session-times", "/rest-and-recovery-skate"]) {
    assert.equal(checkPageUrl(`https://${HOST}${p}`, LIST).hostname, HOST, p);
  }
});

test("key words are matched as whole parameter names", () => {
  for (const q of ["design=1", "session=evening", "keyword=skate", "month=12", "signup=no", "authors=x", "tokens_left=3"]) {
    assert.equal(checkPageUrl(`https://${HOST}/hours?${q}`, LIST).hostname, HOST, q);
  }
  for (const q of ["sig=x", "key=x", "KEY=x", "token=x", "apikey=x", "api_key=x", "api-key=x", "X-Api-Key=x", "access_token=x", "signature=x", "password=x", "sid=x", "jsessionid=x", "PHPSESSID=x", "auth=x"]) {
    assert.throws(() => checkPageUrl(`https://${HOST}/hours?${q}`, LIST), /key or a sign-in/, q);
  }
});

test("a hostile content type never reaches the job's message", async () => {
  const net = fakeNet({ [URL1]: { headers: { "content-type": "SECRET-SITE-WORDS <img onerror=x>" }, body: "<p></p>" } });
  const source = src({ shape: "days", url: URL1, termsChecked: "2026-12-01" });
  const r = await runPageReader({ store: { switchOn: async () => true }, sources: [source], allowlist: LIST, transport: net.transport, now: () => new Date("2026-12-13T20:00:00Z") });
  assert.equal(r.results[0].ok, false);
  assert.equal(r.results[0].message, "Not the kind of file expected.");
});

test("second review: control characters, non-ASCII and trailing dots or spaces in the path are refused or seen through", () => {
  for (const p of ["/x.json%00", "/x.json.", "/API.", "/api..", "/%EF%BD%81pi", "/api%20", "/x.json%20.", "/hours%0A", "/caf%C3%A9"]) {
    assert.throws(() => checkPageUrl(`https://${HOST}${p}`, LIST), Error, p);
  }
  assert.equal(checkPageUrl(`https://${HOST}/hours.`, LIST).hostname, HOST, "a trailing dot on an ordinary page is fine");
});
