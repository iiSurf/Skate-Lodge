import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { request } from "node:http";
import { fileStore } from "../server/store.js";
import { runRefresh, MIN_GAP_MS } from "../server/refresh.js";
import { WINDOW_MS } from "../server/spikes.js";
import { readCalendar } from "../public/js/schedule.js";
import { checkUrl, isPublicAddress } from "../server/net.js";
import { hasSecret } from "../server/http.js";

const ICS = ["BEGIN:VCALENDAR", "X-WR-TIMEZONE:America/Los_Angeles", "BEGIN:VEVENT", "UID:a", "DTSTART;TZID=America/Los_Angeles:20261124T130000", "DTEND;TZID=America/Los_Angeles:20261124T143000", "SUMMARY:Public Session", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
const NOW = () => new Date("2026-11-23T18:00:00Z");
const APP = new URL("../", import.meta.url).pathname;

function tempStore(sources) {
  const dir = mkdtempSync(join(APP, ".tmp-"));
  const store = fileStore(pathToFileURL(join(dir, "store.json")));
  store.sources = async () => sources;
  return { store, done: () => rmSync(dir, { recursive: true, force: true }) };
}
const src = () => ({ id: "sprinker-ice", rinkId: "sprinker", kind: "public", url: "https://www.piercecountywa.gov/x.ics", approved: true, termsChecked: "2026-12-06" });

test("BUG: a 200 answer that is not a calendar (a block page sent as text/plain) keeps the last good sessions", async () => {
  const { store, done } = tempStore([{ ...src(), rinkId: "kent" }]);
  try {
    await runRefresh({ store, fetch: async () => ({ text: ICS }), now: NOW });
    const later = () => new Date(NOW().getTime() + MIN_GAP_MS + 1000);
    const r = await runRefresh({ store, fetch: async () => ({ text: "<html>Access denied. Please enable cookies.</html>" }), now: later });
    const week = await store.week("2026-11-23", "2026-11-29");
    assert.equal(r.results[0].ok, false, "a page with no VCALENDAR in it is a failed read, not an empty calendar");
    assert.equal(week.sessions.length, 1, "the old sessions must still be there");
  } finally { done(); }
});

test("BUG: the spike window covers the longest gap between the scheduled refresh runs", () => {
  /* The database's timer (0082) runs the job now. GitHub's one run a day is only the spare. */
  const sql = readFileSync(join(APP, "supabase/migrations/0082_ice_timer.sql"), "utf8");
  const mins = [...sql.matchAll(/'ice-times-\d', '(\d+) (\d+) \* \* \*'/g)].map((m) => +m[2] * 60 + +m[1]).sort((a, b) => a - b);
  assert.equal(mins.length, 4);
  let gap = 0;
  for (let i = 0; i < mins.length; i++) gap = Math.max(gap, (mins[(i + 1) % mins.length] - mins[i] + 1440) % 1440 || 1440);
  assert.ok(WINDOW_MS >= gap * 60000, `window is ${WINDOW_MS / 3600000} h but runs are up to ${(gap / 60).toFixed(1)} h apart: events in between are never counted (under-13 reports "every one")`);
});

test("BUG: an ICS event with a huge EXDATE list does not crash the reader with a stack overflow", () => {
  const body = "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART:20261214T100000\r\nDTEND:20261214T110000\r\nRRULE:FREQ=WEEKLY\r\nEXDATE:" + "20261221,".repeat(900000) + "\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n";
  assert.doesNotThrow(() => readCalendar(body, { id: "s", rinkId: "r", kind: "public", zone: "America/Los_Angeles" }, { today: "2026-12-13" }));
});

test("BUG: the local server serves a sibling folder whose name starts with 'public'", async () => {
  const name = "public-sweep03tmp";
  const dir = join(APP, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "secret.txt"), "outside public");
  const port = 20000 + Math.floor(Math.random() * 20000);
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (/^SUPABASE_|^GOOGLE_|^VAPID_/.test(k)) delete env[k];
  const child = spawn(process.execPath, ["tools/dev.mjs", String(port)], { cwd: APP, env, stdio: ["ignore", "pipe", "pipe"] });
  try {
    await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("no start")), 8000); child.stdout.on("data", () => (clearTimeout(t), res())); child.on("exit", () => rej(new Error("exit"))); });
    const body = await new Promise((res, rej) => { const r = request({ host: "127.0.0.1", port, path: `/..%2f${name}/secret.txt` }, (m) => { let s = ""; m.on("data", (c) => (s += c)); m.on("end", () => res(s)); }); r.on("error", rej); r.end(); });
    assert.notEqual(body, "outside public", "a file outside public/ was served");
  } finally { child.kill(); rmSync(dir, { recursive: true, force: true }); }
});

test("addresses that point inside are refused: decimal, hex, mapped IPv6, trailing dots, ports, schemes", () => {
  for (const u of ["https://2130706433/", "https://0x7f.1/", "https://[::ffff:7f00:1]/", "https://[::1]/", "https://localhost./", "https://x.local./", "https://example.com:8443/", "http://example.com/", "file:///etc/passwd", "https://u:p@example.com/", "https://169.254.169.254/", "https://[64:ff9b::a9fe:a9fe]/"]) {
    assert.throws(() => checkUrl(u), undefined, u);
  }
  assert.equal(isPublicAddress("8.8.8.8"), true);
  assert.equal(isPublicAddress("2606:4700::1111"), true);
});

test("the job secret is refused when short, wrong or missing", () => {
  const req = (a) => ({ headers: { authorization: a } });
  assert.equal(hasSecret(req("Bearer short"), "short"), false);
  assert.equal(hasSecret(req("Bearer " + "a".repeat(20)), "a".repeat(20)), true);
  assert.equal(hasSecret(req("Bearer " + "b".repeat(20)), "a".repeat(20)), false);
  assert.equal(hasSecret({ headers: {} }, "a".repeat(20)), false);
});
