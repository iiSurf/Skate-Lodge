/* Practice hours for a club (0102): the order of the leaderboard, a skate beside the ice, the summary to keep, what time off does
   to a goal, the words for every no, and what is kept on the device. The rules themselves are the database's, and are tested in
   supabase/tests/practice_hours.sql. Every name is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import { HOOKS, STUBS } from "./sweep2-23-harness.mjs";
register("data:text/javascript," + encodeURIComponent(HOOKS), import.meta.url, { data: { ...STUBS, place: "export const lastPlace = () => null;" } });
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.matchMedia ||= () => ({ matches: false, addEventListener() {} });
const B = await import("../public/js/team/practice/board.js"), MINE = await import("../public/js/team/practice/mine.js"), W = await import("../public/js/team/practice/words.js");
const M = await import("../public/js/team/model.js"), A = await import("../public/js/team/asked.js"), P = await import("../public/js/account/practice.js"), C = await import("../public/js/account/clear.js");
const G = await import("../public/js/team/practice/goal.js"), H = await import("../public/js/team/history.js");
const { goesTo } = await import("../public/js/game/goes.js");

test("the leaderboard: most practiced first, or most to go, or by name, and whoever hasn't started comes last", () => {
  const p = (username, done, goal = 1200, started = true) => ({ username, started, state: { done, goal } });
  const team = [p("cy", 300), p("al", 700), p("zoe", 0, 1200, false), p("bo", 700, 900), p("di", 1300)];
  const names = (by, name) => B.ranked(team, by, name).map((x) => x.username).join(" ");
  assert.equal(names("done"), "di al bo cy zoe");
  assert.equal(names("left"), "cy al bo di zoe");
  assert.equal(names("name", (u) => ({ al: "Wren", bo: "ada" })[u] || u), "bo cy di al zoe");
  assert.equal(team[0].username, "cy", "the list it was given is left alone");
});

test("a skate beside the ice: slots that follow on are one stretch, and past midnight runs on", () => {
  const morning = ["06:15", "06:45", "07:15", "07:45", "08:15", "08:45", "09:15"].map((from, i, l) => ({ kind: "freestyle", from, to: l[i + 1] || "09:45" }));
  const l = B.laneOf({ came: "2026-12-23T14:20:00Z", went: "2026-12-23T16:20:00Z", slots: morning });
  assert.deepEqual([l.a, l.b, l.slots.map((s) => [s.a, s.b])], [380, 500, [[375, 585]]]);
  const late = B.laneOf({ came: "2026-12-24T07:30:00Z", went: "2026-12-24T08:30:00Z", slots: [{ kind: "public", from: "23:00", to: "00:30" }] });
  assert.deepEqual([late.a, late.b, late.slots[0].a, late.slots[0].b], [1410, 1470, 1380, 1470]);
  assert.deepEqual(B.laneOf({ came: "2026-12-23T14:20:00Z", went: "2026-12-23T16:20:00Z", slots: null }).slots, []);
  assert.equal(W.iceWords(morning), "Freestyle, 6:15 to 9:45 am");
});

test("the summary to keep: hours, no rink, time or reason, and a name can't become a formula", () => {
  const people = [{ username: "al_ex", goal: 1200, practiced: 1215, days_off: 7, volunteer: 90, needed: 600, rink: "kraken", kind: "sick" }, { username: "bo_ex", goal: null, practiced: 0, days_off: 0, volunteer: 0, needed: null }];
  const rows = B.summaryRows(people, new Map([["al_ex", '=HYPERLINK("x")']])), text = M.csvOf(rows);
  assert.deepEqual(rows[1], ['=HYPERLINK("x")', "al_ex", "20.00", "20.25", "Yes", 7, "1.50", "10.00"]);
  assert.deepEqual(rows[2], ["", "bo_ex", "", "0.00", "", 0, "0.00", ""], "nobody is said to have missed a goal they were never given");
  assert.ok(text.split("\r\n")[1].startsWith(`"'=HYPERLINK(""x"")"`));
  assert.doesNotMatch(text, /kraken|sick/);
});

test("time off makes the goal smaller by its share of the quarter, to the nearest 15 minutes, as the database does", () => {
  const s = "2026-12-07", e = "2027-02-26"; // 82 days
  assert.equal(MINE.goalAfter(1200, 0, s, e), 1200);
  assert.equal(MINE.goalAfter(1200, 7, s, e), 1095);
  assert.equal(MINE.goalAfter(1200, 82, s, e), 0);
  assert.equal(MINE.goalAfter(1200, 90, s, e), 0);
  assert.match(read("supabase/migrations/0102_practice_hours.sql"), /round\(p_needed::numeric \* \(p_ends - p_starts \+ 1 - p_off\) \/ \(p_ends - p_starts \+ 1\) \/ 15\) \* 15/, "the same sum there");
});

test("medals at half, three quarters and all of a goal, the weeks of a quarter, and lengths in words", () => {
  assert.deepEqual([W.nextMedal(1200, 0), W.nextMedal(1200, 600), W.nextMedal(1200, 900), W.nextMedal(1200, 1200), W.nextMedal(0, 0)], [{ medal: "bronze", left: 600 }, { medal: "silver", left: 300 }, { medal: "gold", left: 300 }, null, null]);
  assert.deepEqual([0, 45, 60, 134].map(W.hAndM), ["0 h", "45 m", "1 h", "2 h 14 m"]);
  const weeks = W.weeksOf([{ state: "yes", day: "2026-12-07", minutes: 60 }, { state: "yes", day: "2026-12-14", minutes: 30 }, { state: "waiting", day: "2026-12-14", minutes: 99 }, { state: "yes", day: "2027-02-26", minutes: 25 }], "2026-12-07", "2027-02-26");
  assert.deepEqual([weeks.length, weeks[0], weeks[1], weeks.at(-1)], [12, 60, 30, 25]);
});

test("the competition team in one tap: who is named, and what is said once it's saved", () => {
  assert.equal(G.namesOf(["Ada"]), "Ada");
  assert.equal(G.namesOf(["Ada", "Bo"]), "Ada and Bo");
  assert.equal(G.namesOf(["Ada", "Bo", "Cy", "Di"]), "Ada, Bo, Cy and Di");
  assert.equal(G.namesOf(["Ada", "Bo", "Cy", "Di", "Ed"]), "Ada, Bo, Cy and 2 more");
  assert.equal(G.savedWords({ ada_ex: true, bo_ex: false }), "Saved. Anyone new taps Start before anything is shared.");
  assert.equal(G.savedWords({ bo_ex: false }), "Saved.", "nobody new has anything to start");
  const js = read("public/js/team/practice/goal.js");
  assert.match(js, /others\.filter\(\(p\) => p\.on_team\)/, "only people the board may choose");
  assert.doesNotMatch(js, /mates[^;]*checked = false/, "it never switches anyone off");
});

test("the practice pages ask in the app's own sheet: the browser's question can stay away, and then a button does nothing", () => {
  for (const f of ["goal", "mine", "board", "pieces"]) assert.doesNotMatch(read(`public/js/team/practice/${f}.js`), /\bconfirm\(/, f);
  assert.match(read("public/js/team/parts.js"), /export function askFirst[\s\S]{0,600}addEventListener\("close", \(\) => done\(false\)\)/, "closing it is a no");
});

test("the history says a quarter's lines plainly, and leaves every other line as it was written", () => {
  assert.equal(H.plainly("set winter quarter: 0h 00m each"), "chose the days of the winter quarter");
  assert.equal(H.plainly("set winter quarter: 10h 30m each"), "set winter quarter: 10 h 30 m each");
  assert.equal(H.plainly("set the winter practice goal: 21h 00m each"), "set the winter practice goal: 21 h each");
  for (const x of ["gave practice hours to ada_ex", "made the fundraiser set winter quarter: 0h 00m each", "took away the winter practice goal"]) assert.equal(H.plainly(x), x);
});

test("what waits for the board can always be seen and taken back: no goal, sharing stopped, or a day outside the quarter", () => {
  const w = { id: 1, state: "waiting" };
  assert.deepEqual(MINE.waitingOf({ times: [w, { id: 2, state: "yes" }, { id: 3, state: "no" }], off: [{ id: 4, state: "yes" }, w] }), { times: [w], off: [w] });
  assert.deepEqual(MINE.waitingOf({}), { times: [], off: [] });
  assert.equal([...read("public/js/team/practice/mine.js").matchAll(/ stillWaiting\(t, r, msg\)[,\]]/g)].length, 2, "the page with no goal, and the page once sharing has stopped");
  const sql = read("supabase/migrations/0102_practice_hours.sql"), mine = sql.slice(sql.indexOf("function public.my_practice("), sql.indexOf("function public.club_ready("));
  assert.match(mine, /or t\.state = 'waiting' or t\.day between/);
  assert.match(mine, /or x\.state = 'waiting' or x\.from_day between/);
});

test("every no the practice functions can give has words of its own on the page that asks", () => {
  const sql = read("supabase/migrations/0102_practice_hours.sql"), other = M.no("not a reason"), pages = ["public/js/team/practice/mine.js", "public/js/team/practice/board.js", "public/js/team/practice/goal.js", "public/js/home/practice.js", "public/js/team/member.js"].map(read).join("\n");
  const whys = new Set([...sql.matchAll(/'why', '(\w+)'/g)].map((x) => x[1]));
  assert.ok(whys.size > 8);
  for (const w of whys) assert.ok(M.no(w) !== other || new RegExp(`\\b${w}: "|=== "${w}"`).test(pages), `"${w}" has no words`);
});

test("the bell and the list of what waits lead to the right screens", () => {
  for (const k of ["practice:12", "timeoff:3", "nudge:9"]) assert.equal(goesTo({ key: k, kind: "came" }), "/team#v=practice", k);
  assert.equal(A.waitingCount({ to_approve: 1, practice_waits: 5, asking: 3 }), 9);
  assert.equal(A.waitingCount(null), 0);
  assert.equal(A.waitingWords({ asking: 3, practice_waits: 5, to_approve: 0 }), "3 asked to join, 5 for practice");
  assert.deepEqual(["2026-12-30T10:00:00Z", "2026-12-29T20:00:00Z", "2026-12-20T20:00:00Z"].map((at) => A.asked(at, "2026-12-30")), ["asked today", "asked yesterday", "asked 10 days ago"]);
});

test("what is kept on the device is only which clubs count practice and the medal worn, never where the practice log is kept", () => {
  store.clear();
  store.set("skatelodge.practice.v1", "the skater's own log");
  assert.equal(P.keepPractice(true, 4), true, "the first one: Home, already drawn, shows its practice card");
  assert.equal(P.keepPractice(true, 4), false);
  assert.equal(P.keepPractice(true, 9), false);
  assert.match(read("public/js/home/club.js"), /keepPractice\([\s\S]{0,160}dispatchEvent\(new Event\("skatelodge:practice"\)\)/);
  assert.match(read("public/js/home/skates.js"), /addEventListener\("skatelodge:practice", practiceCard\)/);
  assert.equal(P.countsPractice(), true);
  assert.equal(store.get("skatelodge.clubhours.v1"), "[4,9]");
  P.keepPractice(false, 4);
  P.noPractice();
  assert.equal(P.countsPractice(), false);
  assert.equal(P.wearMedal({ term: "winter", medal: "gold" }), true);
  assert.deepEqual(P.wornMedal(), { term: "winter", medal: "gold" });
  store.set("skatelodge.medal.v1", JSON.stringify({ term: "../evil", medal: "gold" }));
  assert.equal(P.wornMedal(), null, "an address is only ever one of ours");
  assert.equal(store.get("skatelodge.practice.v1"), "the skater's own log");
  assert.equal(new Set(C.PHONE_KEYS).size, C.PHONE_KEYS.length, "two things under one name would write over each other");
  for (const k of ["skatelodge.clubhours.v1", "skatelodge.medal.v1"]) assert.ok(C.PHONE_KEYS.includes(k), `${k} goes when someone signs out and clears`);
});

test("where a skater is never leaves the device: only the rink's name is sent, and a club hears nothing before Count it", () => {
  const js = read("public/js/home/practice.js"), sent = [...js.matchAll(/gameCall\("(\w+)"(?:, (\{[^}]*\}|args))?/g)].map((m) => [m[1], m[2] || ""]);
  assert.deepEqual([...new Set(sent.map(([n]) => n))].sort(), ["practice_drop", "practice_in", "practice_now", "practice_out", "practice_share"]);
  for (const [n, a] of sent) assert.doesNotMatch(a, /lat|lng|coords|\bat\b(?!\.rink)/, n);
  assert.equal([...js.matchAll(/"practice_share"/g)].length, 1, "one button sends it");
  const css = read("public/css/hours.css");
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.ok(readdirSync(new URL("../public/css/", import.meta.url)).includes("practice.css"), "the Practice page keeps its own styles");
});
