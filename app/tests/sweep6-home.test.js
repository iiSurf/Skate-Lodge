/* Sweep 6 (2026-12-25): Home, messages, the map, shops, friends, ponds and the weekly report. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { reportCard } from "../public/js/report/model.js";
import { agoWords } from "../public/js/home/club.js";
import { inkFor } from "../public/js/game/rewards.js";
import { nowAt } from "../public/js/crowd.js";
import { OUTCOMES } from "../public/js/practice/log.js";

const read = (f) => readFileSync(new URL("../public/" + f, import.meta.url), "utf8");
const between = (s, a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));

/* ---------- the weekly report ---------- */

const WEEK = { start: "2026-12-21", end: "2026-12-27" }, SIX = { landed: 6, of: 10 };
const ses = (date, landed, fell, target = SIX, stars = 0) => ({ id: date, date, savedAt: `${date}T20:00:00Z`, minutes: 60, entries: [{ skillId: "x", tries: { ...Object.fromEntries(OUTCOMES.map((k) => [k, 0])), landed, fell }, stars, target, note: "" }] });
const needs = (...sessions) => reportCard(WEEK, { sessions, today: WEEK.end }).needs.map((n) => n.why);

test("messages-3: a target met once this week isn't still to do because a later session missed it", () => {
  assert.deepEqual(needs(ses("2026-12-22", 8, 2), ses("2026-12-24", 3, 7)), []);
  assert.deepEqual(needs(ses("2026-12-22", 3, 7), ses("2026-12-24", 8, 2)), []);
  assert.deepEqual(needs(ses("2026-12-22", 4, 2), ses("2026-12-24", 3, 7)), ["target land 6 of 10, best 4"]);
  /* Another target starts again, with its own best. */
  assert.deepEqual(needs(ses("2026-12-22", 8, 2), ses("2026-12-24", 5, 5, { landed: 9, of: 10 })), ["target land 9 of 10, best 5"]);
  assert.deepEqual(needs(ses("2026-12-22", 8, 2, null), ses("2026-12-24", 3, 7)), ["target land 6 of 10, best 3"]);
  /* Enough landings in too many tries: the tries are said, or the line would argue with itself. */
  assert.deepEqual(needs(ses("2026-12-22", 8, 12)), ["target land 6 of 10, best 8 of 20"]);
  /* A low last rating still counts, unless that session met the target. */
  assert.deepEqual(needs(ses("2026-12-22", 8, 2, SIX, 3), ses("2026-12-24", 3, 7, SIX, 2)), ["rough this week"]);
  assert.deepEqual(needs(ses("2026-12-24", 8, 2, SIX, 2)), []);
});

/* ---------- Home ---------- */

test("ice-1: the top of Home is drawn again when your session's time moves, and its sheet opens on the newest", () => {
  const h = read("js/home/hero.js"), says = between(h, "const says =", ";");
  for (const k of ["date", "start", "end", "kind"]) assert.ok(says.includes(`d.next.${k}`), k);
  assert.match(h, /b\.addEventListener\("click", \(\) => now\?\.next && openNext\(now, b\)\)/);
  assert.match(h, /if \(held\) box\.querySelector\("button, a"\)\?\.focus/, "the focus stays on the card");
});

test("game-4: Home left open past midnight is drawn whole for the new day, before the usual minute's look", () => {
  const h = read("js/home.js"), tick = between(h, "function tick(", "\n}");
  assert.match(tick, /if \(drawnDay && drawnDay !== todayISO\(new Date\(\)\)\) return void start\(\);/);
  assert.ok(tick.indexOf("drawnDay") < tick.indexOf("drawHero("));
});

test("game-5: the full blade alert waits from Save until the kiss and cry closes", () => {
  const s = read("js/home/skates.js");
  assert.ok(s.indexOf("scoring = true") < s.indexOf('"skatelodge:clock"', s.indexOf("scoring = true")) && s.includes("scoring = true"));
  assert.match(s, /finally[\s\S]{0,60}scoring = false/);
  assert.match(s, /v\?\.alert && !saved && [^)]*!scoring\) setTimeout/);
});

test("game-1: the blade card can't grow wider than its half of the screen, and a due card's words wrap", () => {
  const css = read("css/home.css");
  for (const c of [".hm-half", ".hm-card"]) assert.match(css, new RegExp(`\\n\\${c} \\{[^}]*grid-template-columns: minmax\\(0, 1fr\\)`));
  assert.match(css, /:is\(\.hm-card--new, \.hm-card--due\) \.hm-card-words :is\(b, small\) \{[^}]*white-space: normal/);
});

test("the club chat's Yesterday is the day before, not any time under 48 hours ago", () => {
  const now = new Date(2026, 11, 25, 21, 0).getTime();
  assert.equal(agoWords(new Date(2026, 11, 24, 8, 0).toISOString(), now), "Yesterday");
  assert.notEqual(agoWords(new Date(2026, 11, 23, 23, 0).toISOString(), now), "Yesterday");
});

/* ---------- names on their colors ---------- */

test("game-6: a letter on any color is the ink that can be read on it, on ponds and in Friends", () => {
  for (const c of ["#ff7fa6", "#3fe0b0", "#ffe9a8"]) assert.equal(inkFor(c), "#0e2347", c);
  for (const f of ["js/pond/heads.js", "js/friends.js"]) {
    assert.match(read(f), /setProperty\("color", inkFor\(p\.colour\)\)/, f);
    assert.doesNotMatch(read(f), /\["#9fd3f5"/, f);
  }
});

/* ---------- messages ---------- */

test("messages-1: what's read on a phone lowers the number kept for the All sheet, with no side menu built", () => {
  const f = between(read("js/frame/side.js"), "export function sayUnread(", "\n}\n") + "\n}";
  const run = (built, unread) => {
    const out = { kept: [], shown: 0 };
    runInNewContext(`${f.replace("export ", "")}; sayUnread({});`, { built, readyAs: () => "u", keptSide: () => ({ name: "mika", level: 4, unread: 2, at: 1000, fresh: true }), newMessages: () => unread, keepSide: (_u, facts, o) => out.kept.push([facts.unread, facts.level, o.now]), showMe: () => out.shown++ });
    return out;
  };
  assert.deepEqual(run(null, 0), { kept: [[0, 4, 1000]], shown: 0 }, "as old as it was, so the rest is still asked for");
  assert.deepEqual(run({}, 0), { kept: [[0, 4, 1000]], shown: 1 });
  assert.deepEqual(run(null, 2).kept, []);
});

test("messages-2: an open chat is read again when a new day begins, though nothing was sent", () => {
  const m = read("js/messages.js");
  assert.match(m, /drawnOn = new Date\(\)\.toDateString\(\);/);
  assert.match(m, /if \(s !== stamp \|\| drawnOn !== new Date\(\)\.toDateString\(\)\) await refresh\(\);/);
});

test("messages-5: reading a channel leaves the new replies in its threads counted", () => {
  const m = read("js/messages.js");
  assert.match(m, /if \(now\.thread \|\| newIn\.length > 4\) return void loadChats\(\);\s+k\.new = newIn\.reduce\(\(sum, t\) => sum \+ t\.n, 0\);/);
  assert.doesNotMatch(m, /k\.new = 0;/);
});

/* ---------- from your coach ---------- */

test("messages-4: a cue card says today, a weekday for six days, and a date before that; a coach who's gone has words", () => {
  const f = read("js/from-coach.js"), at = new Date(2026, 11, 25, 9, 0);
  const dayOf = runInNewContext(`${between(f, "const dayOf =", "\n};")}\n}; dayOf`, {});
  assert.equal(dayOf("2026-12-25", at), "today");
  assert.equal(dayOf("2026-12-24", at), new Date(2026, 11, 24).toLocaleDateString(undefined, { weekday: "long" }));
  assert.equal(dayOf("2026-12-19", at), new Date(2026, 11, 19).toLocaleDateString(undefined, { weekday: "long" }));
  assert.equal(dayOf("2026-12-18", at), new Date(2026, 11, 18).toLocaleDateString(undefined, { month: "short", day: "numeric" }));
  const from = runInNewContext(`${between(f, "const from =", ";")}; from`, {});
  assert.equal(from({ coach: "someone", gone: true }), "a past coach");
  assert.equal(from({ coach: "mossy_axel" }), "mossy_axel", "as the database answered before 0085");
  assert.equal(from({ coach: null }), "a past coach");
  assert.match(f, /\.\.\.\(c\.gone \? \[\] :/, "nobody left to report");
  assert.match(f, /\nonNewDay\(start\);/);
});

/* ---------- the map, shops, first day ---------- */

test("messages-6: the map says how many come in words that read, never about under", () => {
  const m = read("js/map.js");
  assert.doesNotMatch(m, /`about \$\{BANDS/);
  assert.match(m, /say: c\.words\[0\]\.toLowerCase\(\) \+ c\.words\.slice\(1\)/);
  assert.equal(typeof nowAt, "function");
});

test("ice-6: a shop's answer is sent once however fast it's tapped", () => {
  const f = between(read("js/shops.js"), "async function answer(", "\n}\n");
  assert.match(f, /if \(deciding\.has\(args\.p_id\)\) return;\s+deciding\.add\(args\.p_id\);/);
  assert.ok(f.indexOf("deciding.delete") > f.indexOf("loadWaiting()"), "until the list has been asked for again");
});

test("ice-8: the first day asks for this week with no date of its own, so a phone in another zone gets it", () => {
  const f = read("js/firstday.js");
  assert.match(f, /const w = await ask\(\);/, "no date the first time");
  assert.match(f, /ask\(`\?start=\$\{addDays\(w\.start, 7\)\}`\)/, "and next week counts from the server's own Monday"); // 2026-12-26
});

test("words that say today, here and on ponds and trophies, are said again on a new day", () => {
  assert.match(read("js/pond.js"), /onNewDay\(stickers\)/);
  assert.match(read("js/pond.js"), /today = null;\s+mark\(\);[\s\S]{0,60}\}, \(\) => todayIn\("America\/Los_Angeles"\)\)/);
  assert.match(read("js/trophies.js"), /onNewDay\([\s\S]{0,120}pacificToday\)/);
  assert.match(read("js/friends.js"), /if \(!\$\("mate"\)\.hidden\) stillOn\(\);/);
});
