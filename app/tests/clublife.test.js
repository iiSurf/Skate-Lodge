/* Club life (0060, TEAM.md): the page's own words and sums, the hourly reminders, and what the page may do. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import * as m from "../public/js/team/model.js";
import handler from "../api/push.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the address says which screen, and nothing else gets through", () => {
  assert.deepEqual(m.readPlace("#c=3&v=order&id=12"), { club: 3, view: "order", id: 12, month: null });
  assert.deepEqual(m.readPlace("#c=-1&v=constructor&id=1e9&m=2026-13"), { club: null, view: "calendar", id: null, month: null });
  for (const v of m.VIEWS) assert.equal(m.readPlace(m.placeOf({ club: 1, view: v, id: 2 })).view, v);
});

test("days and times are the club's, wherever the phone is", () => {
  assert.equal(m.momentOf("2026-12-26", "07:00"), "2026-12-26T15:00:00.000Z");
  assert.equal(m.momentOf("2026-07-04", "21:00"), "2026-07-05T04:00:00.000Z");
  assert.equal(m.momentOf("2026-11-01", "01:30"), "2026-11-01T08:30:00.000Z", "the hour that happens twice is the first");
  assert.ok(m.momentOf("2027-03-14", "02:30"), "the hour that's skipped still gives a time");
  assert.equal(m.momentOf("", "07:00"), null);
  assert.deepEqual(m.placeInTime("2026-12-26T15:00:00Z"), { day: "2026-12-26", time: "07:00" });
  assert.equal(m.plusDays("2026-12-31", 1), "2027-01-01");
  assert.equal(m.clock("00:00:00"), "12 am");
  assert.equal(m.clock("24:00:00"), "12 am", "a fundraiser may end at midnight");
  assert.equal(m.span("11:00:00", "13:30:00"), "11:00 to 1:30");
  const month = m.monthDays("2026-11");
  assert.equal(month[0], "2026-11-01");
  assert.equal(month.length % 7, 0);
  assert.equal(m.whenWords({ day: "2026-11-23", last_day: "2026-11-24" }), "Monday and Tuesday, November 23 to 24");
  const day = Date.parse("2026-12-23T20:00:00Z");
  assert.equal(m.closesShort("2026-12-26T05:00:00Z", day), "Friday, 9 pm");
  assert.equal(m.closesShort("2027-01-07T05:00:00Z", day), "Wednesday, January 6, 9 pm");
});

test("hours, money, sizes and places", () => {
  assert.equal(m.hm(210), "3h 30m");
  assert.equal(m.typedMinutes("1", "5"), 65);
  for (const [h, min] of [["1", "60"], ["-1", "0"], ["1.5", ""], ["x", "0"]]) assert.equal(m.typedMinutes(h, min), null);
  assert.equal(m.typedCents("38.5"), 3850);
  assert.equal(m.typedCents("$42"), 4200);
  for (const v of ["", "-4", "1e3", "4.999"]) assert.equal(m.typedCents(v), null);
  assert.deepEqual(m.typedSizes("S, M,, M ,L"), ["S", "M", "L"]);
  assert.deepEqual(m.slotsOf("10:00", "14:00", 60, 2), { times: 4, places: 8 });
  assert.equal(m.slotsOf("10:00", "14:30", 60, 2), null);
  assert.equal(m.slotsOf("14:00", "10:00", 60, 2), null);
});

test("the purchaser's file can't run a formula in a spreadsheet", () => {
  const csv = m.sheetOfOrders([{ username: "axel_ina", side: "women", name: '=HYPERLINK("x")', size: "M, long", cents: 4200 }]);
  assert.equal(csv.split("\r\n")[1], `axel_ina,Women's,"'=HYPERLINK(""x"")","M, long",42.00`);
});

test("every no the database can give has words of its own", () => {
  const sql = read("supabase/migrations/0060_club_life.sql");
  const whys = new Set([...sql.matchAll(/'why', '(\w+)'/g)].map((x) => x[1]));
  assert.ok(whys.size > 10);
  const other = m.no("not a reason");
  for (const w of whys) assert.notEqual(m.no(w), other, `"${w}" has no words`);
});

test("the pages put words on as text only, and keep nothing on the phone", () => {
  for (const f of ["public/js/team.js", ...readdirSync(new URL("../public/js/team/", import.meta.url)).map((f) => `public/js/team/${f}`)]) {
    assert.doesNotMatch(read(f), /innerHTML|insertAdjacentHTML|outerHTML|localStorage|sessionStorage|\.style\b/, f);
  }
});

test("the hourly job sends what's due with the job's secret, and says nothing", async () => {
  const before = { ...process.env }, real = globalThis.fetch, asked = [];
  Object.assign(process.env, { SUPABASE_URL: "https://bxwnpefnmlmvmwglrely.supabase.co", SUPABASE_SECRET_KEY: "sb_secret_test", JOB_SECRET: "a-long-made-up-job-secret" });
  delete process.env.VAPID_PUBLIC_KEY;
  globalThis.fetch = async (u) => (asked.push(String(u)), new Response("{}", { status: 401 }));
  const call = async (auth) => {
    const res = { headers: {}, setHeader() {}, writeHead(c) { this.code = c; return this; }, end(b) { this.body = String(b ?? ""); } };
    await handler({ method: "POST", headers: { authorization: auth } }, res);
    return { code: res.code ?? res.statusCode, body: res.body };
  };
  try {
    assert.deepEqual(await call("Bearer a-long-made-up-job-secret"), { code: 200, body: '{"ok":true}' });
    assert.equal(asked.length, 0, "the secret is never sent on as a sign-in");
    assert.equal((await call("Bearer a-long-made-up-job-secreT")).code, 401);
  } finally {
    globalThis.fetch = real;
    for (const k of Object.keys(process.env)) if (!(k in before)) delete process.env[k];
    Object.assign(process.env, before);
  }
  const yml = read("../.github/workflows/reminders.yml");
  assert.match(yml, /^permissions: \{\}$/m);
  assert.match(yml, /^    environment: refresh$/m);
  assert.doesNotMatch(yml, /uses:|pull_request|push:/);
  assert.match(yml, /-o \/dev\/null/, "the log is public: only whether it answered");
});

test("a due reminder rings with only its kind", () => {
  const sw = read("public/sw.js"), at = sw.indexOf('said.kind === "clubdate"');
  assert.ok(at > 0);
  assert.match(sw.slice(at, at + 260), /body: "Something on your club's calendar is coming up"/);
});
