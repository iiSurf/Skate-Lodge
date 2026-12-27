/* Server fixes from the second look at schedules (2026-12-05). Each test here failed before its fix. The fakes are the
   second reviewer's (audit-02-schedules). */

import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { safeFetch } from "../server/fetcher.js";
import { checkUrl } from "../server/net.js";
import { fileStore } from "../server/store.js";
import { runRefresh } from "../server/refresh.js";
import weekHandler from "../api/week.js";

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
async function callWeek(url) {
  const res = fakeRes();
  await weekHandler({ method: "GET", url, headers: {} }, res);
  return { status: res.statusCode, json: JSON.parse(res.body) };
}

const GOOGLE = "https://www.googleapis.com/calendar/v3/calendars/x/events";
const KEY = { "x-goog-api-key": "made-up-test-key" };

test("the key header goes to the first address, and is not sent on after a redirect to another host", async () => {
  const net = fakeNet({
    [GOOGLE]: { status: 302, headers: { location: "https://collector.example.com/grab" } },
    "https://collector.example.com/grab": { body: "{}" },
  });
  await safeFetch(GOOGLE, { transport: net.transport, accept: ["application/json"], headers: KEY });
  assert.equal(net.calls[0].headers["x-goog-api-key"], KEY["x-goog-api-key"]);
  assert.equal(net.calls[1].headers["x-goog-api-key"], undefined, `the key was sent to ${net.calls[1].url}`);
  assert.equal(net.calls[1].headers["user-agent"], "SkateLodge-schedule-reader/0.1", "the plain headers still go");
});

test("a redirect to a sub-host of the same name is another origin and gets no key either", async () => {
  const net = fakeNet({
    [GOOGLE]: { status: 301, headers: { location: "https://evil.www.googleapis.com/x" } },
    "https://evil.www.googleapis.com/x": { body: "{}" },
  });
  await safeFetch(GOOGLE, { transport: net.transport, accept: ["application/json"], headers: KEY });
  assert.equal(net.calls[1].headers["x-goog-api-key"], undefined);
});

test("a redirect on the same host keeps the key", async () => {
  const net = fakeNet({
    [GOOGLE]: { status: 302, headers: { location: "/calendar/v3/calendars/y/events" } },
    "https://www.googleapis.com/calendar/v3/calendars/y/events": { body: "{}" },
  });
  await safeFetch(GOOGLE, { transport: net.transport, accept: ["application/json"], headers: KEY });
  assert.equal(net.calls[1].headers["x-goog-api-key"], KEY["x-goog-api-key"]);
});

test("a name meaning 'this machine' with a trailing dot is refused before anything is sent", () => {
  for (const u of ["https://localhost./x", "https://localhost../x", "https://metadata.google.internal./computeMetadata/v1/", "https://printer.local./x", "https://a.localhost./x", "https://intranet./x"]) {
    assert.throws(() => checkUrl(u), /private network/, `${u} passed checkUrl`);
  }
  assert.equal(checkUrl("https://cal.example.com./x.ics").hostname, "cal.example.com.", "an ordinary public name with a dot still passes");
});

test("two calls to the job at the same moment run it only once", async () => {
  const dir = mkdtempSync(join(new URL("../", import.meta.url).pathname, ".tmp-secondlook-"));
  try {
    const store = fileStore(pathToFileURL(join(dir, "store.json")));
    store.sources = async () => [{ id: "made-up", rinkId: "kent", kind: "public", url: "https://cal.example.com/x.ics", approved: true, termsChecked: "2026-11-22" }];
    let fetches = 0;
    const fetch = async () => (fetches++, { text: "BEGIN:VCALENDAR\r\nEND:VCALENDAR" });
    const now = () => new Date("2026-12-04T18:00:00Z");
    const all = await Promise.all([1, 2, 3].map(() => runRefresh({ store, fetch, now })));
    assert.equal(all.filter((r) => r.ran).length, 1, `${all.filter((r) => r.ran).length} calls ran (fetched ${fetches} times)`);
    assert.equal(fetches, 1);
    const later = await runRefresh({ store, fetch, now: () => new Date("2026-12-04T18:11:00Z") });
    assert.equal(later.ran, true, "eleven minutes on it runs again");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a claim that throws does not stop later calls from running", async () => {
  const dir = mkdtempSync(join(new URL("../", import.meta.url).pathname, ".tmp-secondlook-"));
  try {
    const store = fileStore(pathToFileURL(join(dir, "store.json")));
    store.sources = async () => [];
    const broken = { ...store, switchOn: async () => { throw new Error("down"); } };
    await assert.rejects(runRefresh({ store: broken, now: () => new Date("2026-12-04T18:00:00Z") }), /down/);
    const ok = await runRefresh({ store, now: () => new Date("2026-12-04T19:00:00Z") });
    assert.equal(ok.ran, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("/api/week refuses a Monday after the last day sessions are kept, and allows the last week that has kept days", async () => {
  /* Monday 2026-12-07 in Seattle. Sessions are kept for DAYS_AHEAD (35) days: up to 2027-01-10. */
  mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-07T20:00:00Z") });
  try {
    const past = await callWeek("/api/week?start=2027-01-11");
    assert.equal(past.status, 400, `2027-01-11 starts after the last kept day but got ${past.status}`);
    assert.match(past.json.error, /Monday/);
    const last = await callWeek("/api/week?start=2027-01-04");
    assert.notEqual(last.status, 400, "the week holding the last kept day is still asked for");
  } finally {
    mock.timers.reset();
  }
});

test("the job claims its run through the database's one-step claim when the store has it, and falls back when it fails", async () => {
  const base = { switchOn: async () => true, rinks: async () => [], sources: async () => [], replaceSessions: async () => {}, recordCheck: async () => {} };
  let fallback = 0;
  const steps = { lastRun: async () => (fallback++, null), setLastRun: async () => {} };
  const now = () => new Date("2026-12-05T18:00:00Z");
  assert.equal((await runRefresh({ store: { ...base, ...steps, claimRun: async () => false }, now })).ran, false, "the database said another instance has it");
  assert.equal(fallback, 0, "no read-then-write when the database answered");
  assert.equal((await runRefresh({ store: { ...base, ...steps, claimRun: async () => true }, now })).ran, true);
  assert.equal(fallback, 0);
  assert.equal((await runRefresh({ store: { ...base, ...steps, claimRun: async () => { throw new Error("no claim_job yet"); } }, now })).ran, true, "0022 not in yet: the old steps");
  assert.equal(fallback, 1);
});

test("the Supabase store asks claim_job with the server's key, the name and the gap", async () => {
  const src = readFileSync(new URL("../server/store.js", import.meta.url), "utf8");
  assert.match(src, /async claimRun\(name, gapMs\) \{\s*const got = await write\("\/rpc\/claim_job", \{ method: "POST", body: \{ p_name: name, p_every: `\$\{Math\.round\(gapMs \/ 1000\)\} seconds` \} \}\);\s*if \(typeof got !== "boolean"\) throw/);
});

test("Club: a refused leave says why and keeps the club on screen", () => {
  const src = readFileSync(new URL("../public/js/club.js", import.meta.url), "utf8");
  assert.match(src, / r = await gameCall\("leave_club", \{ p_club: c\.id \}\);\s*\} finally \{\s*leaving = false;\s*\}\s*if \(!r \|\| r\.error \|\| r\.ok === false\) \{\s*\$\("leave-msg"\)\.textContent = about\(c, r\?\.why/);
  assert.match(readFileSync(new URL("../public/club.html", import.meta.url), "utf8"), /id="leave-msg" role="status"/);
});
