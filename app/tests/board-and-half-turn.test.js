/* The owner's four answers of 2026-12-26: a waltz jump is half a turn, the board's positions, and taking someone who has left off an order. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { turnsOf, turnWords, rangeWords } from "../public/js/jump/tiles.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("a waltz jump is half a turn, whatever was counted or when nothing was; no other jump is guessed", () => {
  for (const m of [null, { turnsLow: null }, { turnsLow: 1, turnsHigh: 2, turns: 1.4 }]) assert.equal(turnsOf(m, "waltz"), 0.5);
  assert.equal(turnWords({ turnsLow: null }, "waltz"), "½ turn");
  assert.equal(rangeWords(0.5, 0.5), "½ turn");
  for (const j of ["axel", "toe-loop", "other", "", undefined, "constructor"]) assert.equal(turnsOf({ turnsLow: null }, j), null, String(j));
  assert.equal(turnsOf({ turnsLow: 1, turnsHigh: 2, turns: 1.4 }, "loop"), 1.5);
});

test("the half turn is said to come from the jump picked, and what Jump Lab really counted is saved as it was", () => {
  const js = read("public/js/jumplab.js");
  assert.match(js, /is always half a turn, so this comes from the jump you picked\./);
  assert.match(js, /turnsLow: r \? r\.low : null, turnsHigh: r \? r\.high : null/);
  assert.match(js, /state\.sayTurns\?\.\(jump\)/);
});

test("each position fits the box and the database's rule for a title, and only fundraisers get the orders", () => {
  const src = /export const POSITIONS = (\{.*\});/.exec(read("public/js/club.js"))[1], list = new Function(`return ${src}`)();
  assert.deepEqual(Object.keys(list), ["VP of Internal Affairs", "VP of Operations", "Treasurer", "Co-Fundraiser", "Social Media Chair", "Activities Chair", "Recreational Team Chair"]);
  for (const t of Object.keys(list)) assert.ok(t.length <= 24 && /^[A-Za-z0-9][A-Za-z0-9 &/.'-]*$/.test(t), t);
  assert.deepEqual(Object.keys(list).filter((t) => list[t].includes("purchaser")), ["Co-Fundraiser"]);
});

test("an order is taken off only for someone who has left, by whoever runs orders, and asks first", () => {
  const js = read("public/js/team/orders.js"), sql = read("supabase/migrations/0090_take_off_order.sql");
  assert.match(js, /p\.left && own\.length > 0 && button\("Take this order off"/);
  assert.match(js, /if \(!confirm\(`Take /);
  assert.match(sql, /o := public\.hold_order\(p_id\);/);
  assert.match(sql, /not exists \(select 1 from public\.club_members m where m\.club_id = o\.club_id and m\.user_id = p\.id\)/);
  assert.match(js, /r\.can_run && t\.link\("New order", "build"\)/, "members never see New order");
});

test("taking a title away never leaves the jobs a position had only just checked", () => {
  const js = read("public/js/club.js");
  assert.match(js, /const takeBack = \(\) => ours\.splice\(0\)\.forEach\(\(i\) => \(i\.checked = false\)\);/);
  assert.match(js, /"Take the title away", "btn btn--plain sf-wide", \(e\) => \(takeBack\(\), send\(/);
});
