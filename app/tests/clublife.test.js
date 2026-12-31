/* Club life (0060, TEAM.md): the page's own words and sums, the hourly reminders, and what the page may do. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import * as m from "../public/js/team/model.js";
import handler from "../api/push.js";
import dates from "../api/club-dates.js";
import { clubIcs } from "../public/js/team/ics.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the address says which screen, and nothing else gets through", () => {
  assert.deepEqual(m.readPlace("#c=3&v=order&id=12"), { club: 3, view: "order", id: 12, month: null, who: null });
  assert.deepEqual(m.readPlace("#c=-1&v=constructor&id=1e9&m=2026-13"), { club: null, view: "calendar", id: null, month: null, who: null });
  for (const v of m.VIEWS) assert.equal(m.readPlace(m.placeOf({ club: 1, view: v, id: 2 })).view, v);
});

test("days and times are the club's, wherever the phone is", () => {
  assert.equal(m.momentOf("2026-12-26", "07:00"), "2026-12-26T15:00:00.000Z");
  assert.equal(m.momentOf("2026-07-04", "21:00"), "2026-07-05T04:00:00.000Z");
  assert.equal(m.momentOf("2026-11-01", "01:30"), "2026-11-01T09:30:00.000Z", "the hour that happens twice is the second, as in the database");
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
  assert.equal(m.closesShort("2026-12-26T05:00:00Z", day), "Friday, 9\u00a0pm");
  assert.equal(m.closesShort("2027-01-07T05:00:00Z", day), "Wednesday, January 6, 9\u00a0pm");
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
  const csv = m.sheetOfOrders([{ username: "axel_ina", side: "women", name: '=HYPERLINK("x")', size: "M, long", cents: 4200 }], [{ username: "axel_ina", total: 4200, paid: 4200 }]);
  assert.equal(csv.split("\r\n")[1], `,axel_ina,Women's,"'=HYPERLINK(""x"")","M, long",42.00,Yes`);
  assert.equal(m.sheetOfOrders([{ username: "axel_ina", side: "women", name: "Crewneck", size: "M", cents: 4200 }], [], new Map([["axel_ina", "Ina Kowalski"]])).split("\r\n").at(-1), "Ina Kowalski,axel_ina,Women's,Crewneck,M,42.00,No", "with the club's names (0064)");
});

test("who has paid: nothing, part, all, or more than the order comes to now", () => {
  const people = [{ username: "a", total: 8000, paid: null }, { username: "b", total: 8000, paid: 4200 }, { username: "c", total: 4200, paid: 4200 }, { username: "d", total: 0, paid: 3800 }];
  assert.deepEqual(people.map(m.paidWord), ["No", "Part", "Yes", "Yes"]);
  assert.deepEqual(m.paidSums(people), { paid: 3, paidCents: 12200, unpaid: 2, unpaidCents: 11800 });
});

test("every no the database can give has words of its own", () => {
  const sql = read("supabase/migrations/0060_club_life.sql") + read("supabase/migrations/0061_club_rewards.sql");
  const whys = new Set([...sql.matchAll(/'why', '(\w+)'/g)].map((x) => x[1]));
  assert.ok(whys.size > 10);
  const other = m.no("not a reason");
  for (const w of whys) assert.notEqual(m.no(w), other, `"${w}" has no words`);
});

test("the pages put words on as text only, and keep nothing on the phone", () => {
  for (const f of ["public/js/team.js", ...readdirSync(new URL("../public/js/team/", import.meta.url), { recursive: true }).filter((f) => f.endsWith(".js")).map((f) => `public/js/team/${f}`)]) {
    assert.doesNotMatch(read(f), /innerHTML|insertAdjacentHTML|outerHTML|sessionStorage/, f);
    /* Your choices of how the calendar is shown, and your own picks of ice: nothing of the club's (likes.js, mine.js). */
    if (!/\/(likes|mine)\.js$/.test(f)) assert.doesNotMatch(read(f), /localStorage/, f);
    /* Where an event sits in its week, and a small window beside it: numbers worked out here (grid.js, event.js). */
    if (!/\/(grid|event|practice\/pieces|practice\/board)\.js$/.test(f)) assert.doesNotMatch(read(f), /\.style\b/, f);
  }
  assert.deepEqual(read("public/js/team/likes.js").match(/setItem\(.*\)/g), ["setItem(KEY, JSON.stringify({ view, off: [...off], ice }))"]);
  assert.doesNotMatch(read("public/js/team/mine.js"), /setItem/);
  /* Practice hours (0102): how long a bar is, and nothing else. */
  for (const f of ["pieces", "board"]) for (const m of read(`public/js/team/practice/${f}.js`).matchAll(/\.style\b.{0,40}/g)) assert.match(m[0], /^\.style\.setProperty\("--(p|at|h|a|w)", (`\$\{|of\()/, f);
  for (const m of read("public/js/team/grid.js").matchAll(/\.style\.(\w+)/g)) assert.match(m[1], /^grid(Row|Column)$/);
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

    /* The database's timer (0062): a ticket is checked with the database, and spent, before anything is sent. */
    const T = "ab".repeat(32), spent = [];
    globalThis.fetch = async (u, i) => (spent.push([String(u).split("/").pop(), i.body]), new Response(String(spent.length === 1), { status: 200 }));
    assert.deepEqual(await call(`Ticket ${T}`), { code: 200, body: '{"ok":true}' });
    assert.deepEqual(spent, [["take_push_ticket", `{"p_ticket":"${T}"}`]]);
    assert.equal((await call(`Ticket ${T}`)).code, 401, "a second time");
    const n = spent.length;
    for (const bad of [`Ticket ${T}0`, `Ticket ${T.slice(1)}`, "Ticket ", `Ticket ${T.toUpperCase()}`, `Bearer ${T}`]) assert.equal((await call(bad)).code, 401, bad);
    assert.equal(spent.length, n, "one of the wrong shape never reaches the database");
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

test("the calendar file: whole days, the club's times, midnight, and no way to add a line", () => {
  const ics = clubIcs("Moss Creek, SC", [
    { what: "date", ref: 1, title: "Dinner; bring\nBEGIN:VEVENT", day: "2026-12-26", last_day: null, at: "18:30:00", until: null, place: "Noodles, 1st Ave" },
    { what: "date", ref: 2, title: "Classic", day: "2026-12-30", last_day: "2027-01-01", at: "08:00:00", until: null, place: null },
    { what: "fundraiser", ref: 3, title: "Late sale", day: "2026-07-04", last_day: null, at: "22:00:00", until: "24:00:00", place: null },
  ], { now: new Date("2026-12-23T20:00:00Z") });
  for (const l of ["X-WR-CALNAME:Moss Creek\\, SC", "DTSTART;TZID=America/Los_Angeles:20261226T183000", "SUMMARY:Dinner\\; bring\\nBEGIN:VEVENT", "LOCATION:Noodles\\, 1st Ave", "DTSTART;VALUE=DATE:20261230", "DTEND;VALUE=DATE:20270102", "DTSTART;TZID=America/Los_Angeles:20260704T220000", "DTEND;TZID=America/Los_Angeles:20260705T000000", "UID:fundraiser-3@skate-lodge", "SUMMARY:Classic (starts 8 am)"]) assert.ok(ics.includes(`${l}\r\n`), l);
  assert.equal(ics.split("\r\n").filter((l) => l === "BEGIN:VEVENT").length, 3);
  const one = (day, at, until) => clubIcs(null, [{ what: "date", ref: 1, title: "x", day, last_day: null, at, until, place: null }]);
  assert.match(one("2026-11-01", "01:30"), /DTSTART:20261101T093000Z/, "the hour that happens twice is an exact moment");
  assert.match(one("2027-03-14", "02:30"), /DTSTART;TZID=America\/Los_Angeles:20270314T033000/, "the skipped one is a time that exists");
  assert.ok(clubIcs("Moss", []).includes("BEGIN:VTIMEZONE"), "an empty calendar still holds one thing");
  /* The clock changes, as the database has them (la_at): March's skipped hour lands an hour later, November's is the second one. */
  assert.equal(m.momentOf("2027-03-14", "02:30"), "2027-03-14T10:30:00.000Z");
  assert.equal(m.momentOf("2026-11-01", "01:30"), "2026-11-01T09:30:00.000Z");
  assert.equal(m.momentOf("2026-07-04", "09:00"), "2026-07-04T16:00:00.000Z");
  assert.ok(ics.split("\r\n").every((l) => Buffer.byteLength(l) <= 75));
});

test("the link a phone follows: the same empty calendar for every key that opens nothing, and an error only when we're down", async () => {
  const before = { ...process.env }, real = globalThis.fetch, k = "k".repeat(43), logs = [], said = console.error;
  Object.assign(process.env, { SUPABASE_URL: "https://bxwnpefnmlmvmwglrely.supabase.co", SUPABASE_SECRET_KEY: "sb_secret_test" });
  console.error = (...a) => logs.push(a.join(" "));
  const call = async (url, method = "GET") => {
    const res = { h: {}, setHeader(n, v) { this.h[n] = v; }, end(b) { this.body = String(b ?? ""); } };
    await dates({ method, url, headers: {} }, res);
    return res;
  };
  let asked = 0, answer = () => new Response("null");
  globalThis.fetch = async (u, o) => (asked++, assert.match(String(u), /rpc\/club_feed$/), assert.equal(o.body, JSON.stringify({ p_key: k })), answer());
  try {
    for (const bad of ["", "?k=", "?k=short", `?k=${"k".repeat(42)}.`, `?k=${k}k`]) assert.equal((await call(`/api/club-dates${bad}`)).statusCode, 404);
    assert.equal(asked, 0, "nothing that isn't a key reaches the database");
    const none = await call(`/api/club-dates?k=${k}`);
    assert.equal(none.statusCode, 200);
    assert.ok(!none.body.includes("VEVENT"));
    assert.equal(none.h["cache-control"], "private, no-store");
    assert.match(none.h["content-type"], /^text\/calendar/);
    answer = () => new Response(JSON.stringify({ name: "Moss", days: [{ what: "date", ref: 1, title: "Dinner", day: "2026-12-26", last_day: null, at: null, until: null, place: null }] }));
    assert.match((await call(`/api/club-dates?k=${k}`)).body, /SUMMARY:Dinner/);
    assert.equal((await call(`/api/club-dates?k=${k}`, "POST")).statusCode, 405);
    answer = () => { throw new Error(`no answer for ${k}`); };
    assert.equal((await call(`/api/club-dates?k=${k}`)).statusCode, 503, "the phone keeps what it has");
    assert.ok(logs.length && !logs.join().includes(k), "the key is never logged");
  } finally {
    globalThis.fetch = real;
    console.error = said;
    for (const n of Object.keys(process.env)) if (!(n in before)) delete process.env[n];
    Object.assign(process.env, before);
  }
});

test("a due reminder rings with only its kind", () => {
  const sw = read("public/sw.js"), at = sw.indexOf('said.kind === "clubdate"');
  assert.ok(at > 0);
  assert.match(sw.slice(at, at + 260), /body: "Something on your club's calendar is coming up"/);
});

test("the club pages' styles never restyle another page's cards (the lists on Messages did, 2026-12-23)", () => {
  const css = (f) => read(`public/css/${f}`).replace(/\/\*[\s\S]*?\*\//g, "");
  const own = new Set([...css("team.css").matchAll(/([^{}]+)\{/g)].flatMap((r) => r[1].split(",")).map((s) => s.trim()).filter((s) => /^\.[\w-]+$/.test(s)));
  assert.ok(own.has(".tm-post"));
  for (const f of ["messages.css", "club.css"]) for (const s of own) assert.ok(!new RegExp(`(^|[},])\\s*\\${s}\\s*[,{]`, "m").test(css(f)), `${s} is in ${f} too`);
});
