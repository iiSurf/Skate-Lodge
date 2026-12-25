/* The level road, Double XP, trophies with counts, blade buddies and the skater gliding on Home (0080, 2026-12-24): the page's
   lists are the database's, every picture is there, and what has to stay quiet stays quiet. */

import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { ROAD, REWARDS, levelXp, levelCost, xpTo } from "../public/js/game/rewards.js";
import { levelFrom } from "../public/js/game/xp.js";
import { stops, windowOf, whoStands, END } from "../public/js/game/road.js";
import { IDS, FROM, howTo, picOf, frameOf, isBuddy } from "../public/js/buddy/list.js";
import { PACKS, STICKERS, yoursToLeave, stickerOf } from "../public/js/pond/stickers.js";
import { TRAILS, wordsOf } from "../public/js/game/gifts.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8"), SQL = read("supabase/migrations/0080_level_road.sql"), JS = (f) => read(`public/js/${f}`);

test("every level to 50 unlocks something, each with a name, a kind and a few words", () => {
  const s = stops();
  assert.equal(END, 50);
  assert.deepEqual(s.map((x) => x.level), Array.from({ length: 50 }, (_, i) => i + 1), "no level is empty");
  for (const r of ROAD) {
    const w = wordsOf(r);
    assert.ok(w.name && w.kind && w.what, `${r.level} ${r.kind}`);
    assert.doesNotMatch(`${w.name} ${w.kind} ${w.what}`, /\w-\w/, "no hyphens");
  }
  for (let n = 5; n <= 50; n += 5) assert.ok(REWARDS.some((r) => r.level === n && r.kind === "token"), `level ${n} gives a Double XP`);
});

test("the XP a level takes is one rule: adding up each level's cost, the same as the database's level_xp", () => {
  assert.match(SQL, /case when p_level <= 25 then 100 \* \(p_level - 1\) \+ 25 \* \(p_level - 1\) \* \(p_level - 2\) else 16200 \+ 1300 \* \(p_level - 25\) end/);
  let sum = 0;
  for (let n = 1; n <= 80; n++) {
    assert.equal(levelXp(n), sum, `level ${n}`);
    assert.deepEqual(levelFrom(sum), { level: n, into: 0, need: levelCost(n) });
    if (n > 1) assert.deepEqual(levelFrom(sum - 1).level, n - 1);
    sum += levelCost(n);
  }
  assert.equal(xpTo(30, { level: 24, into: 10 }), levelXp(30) - levelXp(24) - 10);
});

test("the road shows where you are and what's next, at any level, and everyone stands at their own", () => {
  for (let l = 1; l <= 70; l++) {
    const [a, b] = windowOf(l), [c, d] = windowOf(l, { cols: 5 }), at = Math.min(l, 50);
    assert.ok(a >= 1 && b <= 50 && a <= at && b >= at, `phone, level ${l}`);
    assert.ok(c >= 1 && d <= 50 && c <= at && d >= at && (c - 1) % 5 === 0, `computer, level ${l}: ${c} to ${d}`);
    if (at < 50) assert.ok(b > at, `level ${l} sees the next one`);
  }
  assert.deepEqual(windowOf(9, { whole: true }), [1, 50]);
  const friends = [{ username: "a", level: 5 }, { username: "b", level: 5 }, { username: "c", level: 400 }, { username: "d", level: null }];
  assert.deepEqual(whoStands(friends, 5, [1, 50]).map((x) => [x.level, x.friends.length, x.you]), [[1, 1, false], [5, 2, true], [50, 1, false]]);
  assert.deepEqual(whoStands([], 7, [6, 14]), [{ level: 7, friends: [], you: true }]);
});

test("the 24 buddies are the database's, each with its picture, and the egg has one", () => {
  const fromLevels = REWARDS.filter((r) => r.kind === "buddy").map((r) => r.value), fn = SQL.slice(SQL.indexOf("function public.buddy_days"), SQL.indexOf("-- What's yours, what's picked"));
  const fromDoing = [...fn.matchAll(/select '([a-z]+)',/g)].map((m) => m[1]);
  assert.equal(IDS.length, 24);
  assert.deepEqual([...fromLevels, ...fromDoing].sort(), [...IDS].sort());
  assert.deepEqual(fromDoing.sort(), Object.keys(FROM).sort());
  const models = JS("buddy/models.js");
  for (const id of IDS) {
    assert.ok(existsSync(new URL(`../public${picOf(id)}`, import.meta.url)), id);
    assert.ok(howTo(id), id);
    assert.ok(frameOf(id)[0] > 1, id);
    assert.match(models, new RegExp(`\\b${id}\\b`), id);
  }
  assert.ok(existsSync(new URL("../public/img/buddies/egg.webp", import.meta.url)));
  for (const bad of ["__proto__", "constructor", "../fox", null, ["fox"]]) assert.equal(isBuddy(bad), false);
});

test("sticker packs hold the database's stickers, and only packs you've unlocked are offered", () => {
  const fn = SQL.slice(SQL.indexOf("function public.sticker_pack"), SQL.indexOf("alter table public.pond_stickers drop"));
  const rows = Object.fromEntries([...fn.matchAll(/in \(([^)]+)\) then '([a-z-]+)'/g)].map((m) => [m[2], m[1].match(/[a-z]+/g)]));
  assert.deepEqual(rows, { all: STICKERS.map((s) => s[0]), ...Object.fromEntries(Object.entries(PACKS).map(([k, v]) => [k, v.map((s) => s[0])])) });
  const allowed = SQL.slice(SQL.indexOf("add constraint pond_stickers_sticker_check")).match(/sticker in \(([^)]+)\)/)[1].match(/[a-z]+/g);
  assert.deepEqual(allowed.sort(), Object.values(rows).flat().sort());
  assert.deepEqual(yoursToLeave(null), STICKERS);
  assert.equal(yoursToLeave(["aurora", "__proto__", "nope"]).length, 9);
  assert.equal(stickerOf("__proto__"), null);
  assert.deepEqual(REWARDS.filter((r) => r.kind === "stickers").map((r) => r.value).sort(), Object.keys(PACKS).sort());
});

test("every trail and move on the road can be drawn", () => {
  assert.deepEqual(REWARDS.filter((r) => r.kind === "trail").map((r) => r.value).sort(), Object.keys(TRAILS).sort());
  const lap = JS("home/lap.js"), moves = lap.slice(lap.indexOf("const MOVES = {"), lap.indexOf("export const MOVE_IDS"));
  for (const { value } of REWARDS.filter((r) => r.kind === "move")) assert.match(moves, new RegExp(`^  "?${value}"?: \\{ long: \\d`, "m"), value);
});

test("minutes: only time on the screen, never with an ice clock running, and nothing about which page", () => {
  const src = JS("game/minutes.js");
  assert.match(src, /visibilityState !== "visible"/);
  assert.match(src, /readClock\(\)/);
  assert.match(src, /gameCall\("minute_in_app"\)/, "nothing is sent with it");
  assert.doesNotMatch(src, /location|pathname|document\.title/);
});

test("the glide on Home never starts with Reduce Motion, with data saved, short of memory or on the ice, and plays once", () => {
  const hero = JS("home/hero.js"), lap = JS("home/lap.js");
  for (const [re, why] of [[/prefers-reduced-motion: reduce/, "Reduce Motion"], [/saveData/, "saving data"], [/deviceMemory < 3/, "memory"], [/!readClock\(\)/, "on the ice"]]) assert.match(hero.match(/const mayGlide = .*/)[0], re, why);
  assert.doesNotMatch(hero, /^import .*lap\.js/m, "it's fetched only when it plays");
  assert.match(lap, /if \(t >= L\.END \|\| slow > 55\) end\(\);/);
  assert.match(lap, /document\.hidden \|\| document\.querySelector\("dialog\[open\]"\)/);
  assert.match(lap, /forceContextLoss\(\)/);
  assert.match(lap, /setClearColor\(0, 0\)/);
});

test("an egg only hatches for a buddy the server says is yours, and Reduce Motion gets a still", () => {
  const up = JS("buddy/hatchup.js"), t = JS("trophies.js");
  assert.match(up, /prefers-reduced-motion: reduce/);
  assert.match(SQL.slice(SQL.indexOf("function public.hatch_buddy")), /buddy_days\(/);
  assert.match(t, /hatchUp\(/);
  for (const f of ["trophies.js", "buddy/hatchup.js", "buddy/room.js", "buddy/list.js", "game/road.js", "game/gifts.js", "game/cases.js", "game/double.js", "game/badges.js", "home/lap.js", "home/hero.js"]) {
    assert.doesNotMatch(JS(f).replace(/\/\*[\s\S]*?\*\//g, ""), /innerHTML|insertAdjacentHTML|outerHTML|\braw\(/, f);
  }
});
