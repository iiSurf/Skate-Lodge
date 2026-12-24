/* Warm-up, Sessions and Jump Lab in the new look (design/new-look-more-train.jpg, -jump.jpg and -desk.jpg, the owner's yes
   2026-12-24): the numbers on the night rink, a pose for every move, and your skater doing a jump over and over. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as W from "../public/js/warmup/model.js";
import * as M from "../public/js/sessions/model.js";
import { MOVE_POSES, moveScene } from "../public/js/skill/moves.js";
import { CARDS } from "../public/js/skill/cards.js";
import { JUMPS, OUTCOMES, cardFor, dotOf, shortName, turnsOf, turnWord, turnWords } from "../public/js/jump/tiles.js";
import { betterThan } from "../public/js/jump/best.js";
import { shown } from "../public/js/skill/moving.js";

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");

test("a routine's length in big: seconds, whole minutes and halves", () => {
  assert.deepEqual(W.bigLength(30), ["30", "seconds"]);
  assert.deepEqual(W.bigLength(1), ["1", "second"]);
  assert.deepEqual(W.bigLength(300), ["5", "min"]);
  assert.deepEqual(W.bigLength(330), ["5½", "min"]);
  assert.deepEqual(W.bigLength(59), ["59", "seconds"]);
});

test("every move of every routine has a pose of its own, and a routine shows two moves it really has", () => {
  for (const [id] of W.MOVES) {
    assert.ok(MOVE_POSES[id], `${id} has no pose`);
    assert.ok(moveScene(`warm-${id}`), id);
    assert.equal(moveScene(`warm-${id}-night`).light, "night", id);
  }
  assert.equal(moveScene("warm-somersault"), null);
  for (const r of W.BUILT_IN) {
    const has = new Set(r.steps.map((s) => s.move));
    assert.ok(W.showing(r).every((m) => has.has(m)), r.id);
  }
});

const day = (date, minutes) => ({ id: date, date, minutes, savedAt: `${date}T20:00:00.000Z`, entries: [] });
test("the gold bars: a day each in a week, a week each in a month, a month each in a year, and nothing after today", () => {
  const all = [day("2026-12-21", 45), day("2026-12-22", 60), day("2026-12-22", 30), day("2026-12-02", 50), day("2026-01-09", 75), day("2026-12-26", 99), day("2025-12-22", 99)];
  const week = M.bars(all, "week", "2026-12-24"), month = M.bars(all, "month", "2026-12-24"), year = M.bars(all, "year", "2026-12-24");
  assert.deepEqual(week.map((b) => b.minutes), [45, 90, 0, 0, 0, 0, 0]);
  assert.deepEqual(week.map((b) => b.label).join(""), "MTWTFSS");
  assert.equal(year.length, 12);
  assert.deepEqual([year[0].minutes, year[11].minutes], [75, 185]);
  for (const [period, b] of [["week", week], ["month", month], ["year", year]]) assert.equal(b.reduce((n, x) => n + x.minutes, 0), M.summary(all, period, "2026-12-24").minutes, `${period}: the bars add up to the big number`);
});

test("minutes in big and in a line", () => {
  assert.deepEqual(M.bigTime(175), ["2:55", "on the ice"]);
  assert.deepEqual(M.bigTime(1), ["1", "minute on the ice"]);
  assert.deepEqual(M.bigTime(6300), ["105", "hours on the ice"]);
  assert.equal(M.brief(60), "1h");
  assert.equal(M.brief(70), "1h 10m");
  assert.equal(M.brief(45), "45m");
  assert.ok(!/undefined|NaN/.test(M.bigTime(0).join() + M.brief(0)));
});

test("a saved jump's tile: its name, one number to the nearest half turn, and a dot that isn't only a color", () => {
  assert.equal(shortName({ jump: "salchow", level: 1 }), "Salchow");
  assert.equal(shortName({ jump: "salchow", level: 2 }), "Double salchow");
  assert.equal(shortName({ jump: "waltz", level: 3 }), "Waltz jump");
  assert.equal(shortName({ jump: "other", level: 1 }), "Another jump");
  assert.equal(shortName({ jump: "other", level: 2 }), "Other double jump");
  assert.equal(turnsOf({ turnsLow: null }), null);
  assert.equal(turnsOf({ turnsLow: 1, turnsHigh: 2, turns: 1.2 }), 1);
  assert.equal(turnsOf({ turnsLow: 0, turnsHigh: 0.5, turns: 0.1 }), 0.5, "a jump is never no turns at all");
  assert.deepEqual([0.5, 1, 1.5].map(turnWord), ["turn", "turn", "turns"]);
  assert.equal(turnWords({ turnsLow: 1, turnsHigh: 2, turns: 1.4 }), "1½ turns");
  assert.deepEqual(Object.keys(OUTCOMES).map(dotOf), [1, 2, 2, 2, 3, 3]);
  const css = read("css/jumplab.css");
  assert.match(css, /\.jl-dot\[data-o="2"\] \{ background: none; border:/, "almost is a ring");
  assert.match(css, /\.jl-dot\[data-o="3"\] \{ height: 4px;/, "popped or fell is a line");
  for (const j of Object.keys(JUMPS)) assert.ok(CARDS[cardFor(j)], j);
});

test("Your best yet: only when a jump beats every other one of its kind outright", () => {
  const j = (outcome, turns, clear = true) => ({ outcome, tried: 1, measured: { turns, clear } });
  assert.equal(betterThan(j("landed", 1), [j("landed", 0.8), j("fell", 1)]), true);
  assert.equal(betterThan(j("landed", 1), [j("landed", 1)]), false, "as good isn't better");
  assert.equal(betterThan(j("fell", 1), [j("landed", 0.5)]), false);
});

test("the moving skater: it starts with the first picture, rests on the last, and fades only at the ends", () => {
  assert.equal(shown(0).i, 0);
  assert.equal(shown(0.9).i, shown(0.99).i, "it rests on the landing");
  assert.equal(shown(0.5).alpha, 1);
  assert.equal(shown(0).alpha, 0);
  assert.deepEqual(shown(1.3), shown(0.3), "round and round");
  assert.deepEqual(shown(-0.7).i, shown(0.3).i);
  let last = 0;
  for (let t = 0; t < 1; t += 0.01) (assert.ok(shown(t).i >= last), (last = shown(t).i));
  const js = read("js/skill/moving.js");
  assert.match(js, /if \(!seen \|\| still\(\) \|\| !canvas\.isConnected\) return;/, "never off screen, and never with Reduce Motion");
  assert.doesNotMatch(js, /fetch\(|innerHTML/);
});

test("Jump Lab says nothing it doesn't measure, and a saved jump's page is drawn on this device", () => {
  assert.doesNotMatch(read("js/tour/plan.js") + read("jumplab.html"), /how high|how long/i);
  for (const f of ["js/jump/saved.js", "js/jump/stage.js", "js/jump/tiles.js", "js/jumplab.js"]) assert.doesNotMatch(read(f), /innerHTML|insertAdjacentHTML|outerHTML|fetch\(/, f);
});
