/* The owner's last notes (2026-12-22): the passport's shake, and the database kept awake. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("the passport shakes once by itself, a touch or key ends it, Reduce Motion has none, and nothing asks for the phone's motion", () => {
  const js = read("public/js/passport.js");
  assert.equal((js.match(/\n\s+hint\(\);/g) || []).length, 1, "once, as the page opens");
  assert.match(js, /function hint\(\) \{\s*if \(still\) return;/);
  assert.match(js, /for \(const type of \["pointerdown", "keydown"\]\) addEventListener\(type, endHint, true\);/);
  assert.doesNotMatch(js, /DeviceOrientation|deviceorientation|requestPermission/);
});

test("Vercel reads the week once a day, so the database is asked even if GitHub's schedule stops", () => {
  const { crons } = JSON.parse(read("vercel.json"));
  assert.deepEqual(crons.map((c) => c.path), ["/api/week"], "a public page that reads the database: no secret, nothing new to reach");
  const [min, hour, ...rest] = crons[0].schedule.split(" ");
  assert.ok(/^\d+$/.test(min) && /^\d+$/.test(hour) && rest.join(" ") === "* * *", "once a day: Vercel's free plan refuses a deploy that asks for more");
  assert.match(read("api/week.js"), /await store\.rinks\(\)/);
});

/* ---------- the weekly report card ---------- */

import { reportCard, keepOptions } from "../public/js/report/model.js";
import { cleanWeekPicks, withPicks, picksFor, mergeWeekPicks } from "../public/js/report/picks.js";
import { cleanLog } from "../public/js/practice/log.js";
import { weekFrom } from "../public/js/season/week.js";

const tries = (landed, fell = 0) => ({ landed, fell });
const session = (id, date, entries, more = {}) => ({ id, date, savedAt: `${date}T20:00:00Z`, minutes: 65, entries, ...more });
const log = cleanLog({ schema: 1, sessions: [
  session("w1", "2026-12-02", [{ skillId: "a.spin", stars: 2 }]),
  session("p1", "2026-12-09", [{ skillId: "a.waltz", tries: tries(5, 8) }, { skillId: "a.spin", stars: 2 }, { skillId: "a.cross", stars: 3 }]),
  session("t2", "2026-12-19", [{ skillId: "a.waltz", tries: tries(6, 2), target: { landed: 8, of: 10 } }, { skillId: "a.cross", stars: 4 }], { startedAt: "2026-12-19T19:30:00Z", endedAt: "2026-12-19T20:35:00Z" }),
  session("t1", "2026-12-15", [{ skillId: "a.waltz", tries: tries(3, 3) }, { skillId: "a.spin", stars: 2 }, { skillId: "a.new", stars: 5 }, { skillId: "a.blank" }]),
  session("n1", "2026-12-22", [{ skillId: "a.late", stars: 1 }]),
] }).sessions;
const WEEK = weekFrom("2026-12-17", "2026-12-22");

test("a report card has the week's sessions in order, each skill beside the week before, and only real rises", () => {
  const c = reportCard(WEEK, { sessions: log, today: "2026-12-22" });
  assert.deepEqual(c.sessions.map((s) => s.id), ["t1", "t2"], "Monday to Sunday only, oldest first");
  assert.equal(c.minutes, 130);
  const by = Object.fromEntries(c.skills.map((k) => [k.skillId, k]));
  assert.deepEqual(Object.keys(by).sort(), ["a.cross", "a.new", "a.spin", "a.waltz"], "a skill with nothing logged isn't worked on");
  assert.deepEqual([by["a.waltz"].landed, by["a.waltz"].tries, by["a.waltz"].up.from], [9, 14, "5 of 13"]);
  assert.equal(by["a.cross"].up.from, "★★★");
  assert.equal(by["a.spin"].up, null, "the same rating is not a rise");
  assert.equal(by["a.new"].first, true);
});

test("still needs work comes from the skater's own targets and low ratings, with weeks in a row", () => {
  const c = reportCard(WEEK, { sessions: log, today: "2026-12-22" });
  assert.deepEqual(c.needs, [
    { skillId: "a.waltz", why: "target land 8 of 10, best 6" },
    { skillId: "a.spin", why: "rough, 3 weeks in a row" },
  ]);
  assert.deepEqual(keepOptions(c).slice(0, 2), ["a.waltz", "a.spin"], "offered first for next week");
});

test("picks belong to the week after, and last week's say whether they came up", () => {
  let p = cleanWeekPicks(null);
  p = withPicks(p, "2026-12-14", ["a.spin", "a.mohawk"]);
  p = withPicks(p, "2026-12-21", ["a.waltz"]);
  const c = reportCard(WEEK, { sessions: log, picks: p, today: "2026-12-22" });
  assert.deepEqual(c.said, [{ skillId: "a.spin", done: true }, { skillId: "a.mohawk", done: false }]);
  assert.deepEqual(c.next, { week: "2026-12-21", picked: ["a.waltz"] });
  assert.deepEqual(withPicks(p, "2026-12-21", []).weeks.map((w) => w.week), ["2026-12-14"], "none picked takes the week away");
});

test("picks are cleaned: real Mondays, five at most, keys from the lists only, and two phones keep both", () => {
  const p = cleanWeekPicks({ weeks: [{ week: "2026-12-22", skills: ["a"] }, { week: "2026-02-30", skills: ["a"] }, { week: "2026-12-21", skills: ["a", "a", "<b>", 4, "b", "c", "d", "e", "f"] }, { week: "2026-12-21", skills: ["z"] }, null] });
  assert.deepEqual(p, { weeks: [{ week: "2026-12-21", skills: ["a", "b", "c", "d", "e"] }] });
  const m = mergeWeekPicks(p, cleanWeekPicks({ weeks: [{ week: "2026-12-21", skills: ["x"] }, { week: "2026-12-14", skills: ["y"] }] }));
  assert.deepEqual([picksFor(m, "2026-12-21")[0], picksFor(m, "2026-12-14")[0]], ["a", "y"]);
});

test("the picture of a report card leaves out times and rinks", () => {
  const js = read("public/js/report/picture.js").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(js, /startedAt|endedAt|clockTime|\.rink|\.date\b/);
});

/* ---------- about how many are on the ice ---------- */

import { nowAt, pastFor, isOnNow, BANDS } from "../public/js/crowd.js";
import { supabaseStore } from "../server/store.js";

const at = Date.parse("2026-12-22T17:30:00Z");
test("the count now: in plain words, with its age, and gone after 90 minutes", () => {
  const crowd = { now: [{ rinkId: "r", band: 2, reports: 2, at: "2026-12-22T17:15:00Z" }], past: [] };
  assert.deepEqual(nowAt(crowd, "r", at), { band: 2, dots: 4, words: "About 10 to 20 skaters", by: "comfortable · 2 skaters said so · 15 min ago" });
  assert.equal(nowAt({ now: [{ rinkId: "r", band: 1, reports: 1, at: "2026-12-22T17:30:00Z" }] }, "r", at).words, "Under 10 skaters");
  assert.equal(nowAt(crowd, "r", at + 76 * 60000), null);
  assert.equal(nowAt(crowd, "other", at), null);
  assert.equal(nowAt({ now: [{ rinkId: "r", band: 9, reports: 1, at: "2026-12-22T17:30:00Z" }] }, "r", at), null);
  assert.equal(nowAt(undefined, "r", at), null, "an older answer kept by the phone has no counts");
});

test("past counts: the same rink, weekday and part of the day, never the day itself, and last year's", () => {
  const p = (day, part = "evening", rinkId = "r", band = 3) => ({ rinkId, day, part, band, reports: 1 });
  const past = [p("2026-12-22"), p("2026-12-15"), p("2026-12-08"), p("2026-12-16"), p("2026-12-15", "morning"), p("2026-12-15", "evening", "x"), p("2025-12-23", "evening", "r", 4)];
  const h = pastFor({ past }, "r", "2026-12-22", "18:30");
  assert.deepEqual([h.title, h.last, h.rows.map((x) => x.day), h.year.day], ["Tuesday evenings here", "Last time: 20 to 35 skaters", ["2026-12-15", "2026-12-08"], "2025-12-23"]);
  assert.equal(pastFor({ past: [] }, "r", "2026-12-22", "18:30"), null);
  const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const s = { date: "2026-12-22", start: "18:00", end: "19:00" };
  assert.deepEqual([1049, 1050, 1139, 1140].map((n) => isOnNow(s, "2026-12-22", n, toMin)), [false, true, true, false]);
  assert.equal(isOnNow({ ...s, cancelled: true }, "2026-12-22", 1100, toMin), false);
  assert.equal(BANDS.length, 5);
});

test("the server passes on only numbers, and drops anything unexpected", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => new Response(JSON.stringify(String(url).endsWith("crowd_live")
    ? [{ rink_id: "r", band: 2, reports: 3, at: "2026-12-22T17:15:00+00:00", username: "someone" }, { rink_id: "r", band: 7, reports: 3, at: "x" }]
    : [{ rink_id: "r", day: "2026-12-15", part: "evening", band: 1, reports: 1, user_id: "u" }, { rink_id: "r", day: "<b>", part: "evening", band: 1, reports: 1 }]), { status: 200 }));
  const c = await supabaseStore({ SUPABASE_URL: "https://x.supabase.co", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test" }).crowd();
  assert.deepEqual(c, { now: [{ rinkId: "r", band: 2, reports: 3, at: "2026-12-22T17:15:00.000Z" }], past: [{ rinkId: "r", day: "2026-12-15", part: "evening", band: 1 }] });
});

test("showing friends you're here is one tap each time, never remembered or done by itself", () => {
  const js = read("public/js/passport/here.js");
  assert.equal((js.match(/"share_checkin"/g) || []).length, 1);
  assert.match(js, /button\("Show friends", "btn btn--small", go\("friends"\)\)/);
  assert.doesNotMatch(js, /localStorage/);
  assert.match(read("supabase/migrations/0050_last_notes.sql"), /not coalesce\(\(select p\.age_band = '18\+'/);
});

/* ---------- coach videos ---------- */

import { readdirSync } from "node:fs";
import { cleanVideos, videosFor } from "../public/js/videos.js";

test("every coach video is a real id from one of the owner's four channels, for skills in the lists", () => {
  const raw = JSON.parse(read("public/data/videos.json"));
  assert.deepEqual(Object.keys(raw.channels).map((c) => c.toLowerCase()).sort(), ["coachjulia", "hashtagjimmy", "iceedgeacademy", "nextedgetutorials"]);
  const ids = new Set(readdirSync(new URL("../public/data/skills/", import.meta.url)).filter((f) => f !== "index.json")
    .flatMap((f) => JSON.parse(read(`public/data/skills/${f}`)).levels.flatMap((l) => l.skills.map((s) => s.id))));
  const list = cleanVideos(raw);
  assert.equal(list.length, raw.videos.length, "none dropped");
  assert.equal(new Set(list.map((v) => v.id)).size, list.length, "none twice");
  for (const v of list) for (const s of v.skills) assert.ok(ids.has(s), `${v.id}: ${s}`);
});

test("a skill's videos start with one from each coach, and nothing but a plain link leads to YouTube", () => {
  const v = (id, coach, short = false) => ({ id, coach, short, skills: ["s"] });
  assert.deepEqual(videosFor([v("1", "A"), v("2", "A"), v("3", "B", true), v("4", "C")], "s").map((x) => x.id), ["1", "4", "3", "2"]);
  assert.deepEqual(cleanVideos({ channels: { a: "A" }, videos: [{ id: "javascript:", title: "x", by: "a", skills: [] }, { id: "abcdefghijk", title: "x", by: "other", skills: [] }] }), []);
  assert.match(read("public/js/videos.js"), /a\.rel = "noopener noreferrer"/);
  assert.doesNotMatch(read("vercel.json"), /youtube|ytimg/, "the page's rules still let nothing from YouTube in");
});
