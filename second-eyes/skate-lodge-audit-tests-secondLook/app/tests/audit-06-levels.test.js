/* Audit 06: the level arithmetic on the phone matches the database's (0007/0010/0017: level n to n + 1 costs
   100 + 50 x (n - 1); the inbox's "XP to reach level n" is 100 (n - 1) + 25 (n - 1)(n - 2)). All expected to pass. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { levelFrom, levelCost } from "../public/js/game/xp.js";
import { levelCost as roadCost, xpTo, REWARDS } from "../public/js/game/rewards.js";

const MIGRATIONS = new URL("../supabase/migrations/", import.meta.url);
const reach = (n) => 100 * (n - 1) + 25 * (n - 1) * (n - 2);

test("xp.js and rewards.js use the same level cost", () => {
  for (let n = 1; n <= 300; n++) assert.equal(levelCost(n), roadCost(n), `level ${n}`);
});

test("levelFrom agrees with the inbox's closed form at every edge", () => {
  for (let n = 2; n <= 200; n++) {
    assert.equal(levelFrom(reach(n)).level, n, `exactly ${reach(n)} XP`);
    assert.equal(levelFrom(reach(n)).into, 0);
    assert.equal(levelFrom(reach(n) - 1).level, n - 1, `one short of level ${n}`);
  }
  assert.deepEqual(levelFrom(0), { level: 1, into: 0, need: 100 });
  assert.deepEqual(levelFrom(-50), { level: 1, into: 0, need: 100 });
  assert.deepEqual(levelFrom(300), { level: 3, into: 50, need: 200 });
});

test("xpTo on the level road matches the closed form", () => {
  for (let total = 0; total < 6000; total += 37) {
    const at = levelFrom(total);
    for (const r of REWARDS) assert.equal(xpTo(r.level, at), Math.max(0, reach(r.level) - total), `level ${r.level} from ${total} XP`);
  }
});

test("every migration that works out a level uses 100 + 50 x (n - 1), and the inbox the same closed form", () => {
  const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql"));
  let loops = 0, inbox = 0;
  for (const f of files) {
    const sql = readFileSync(new URL(f, MIGRATIONS), "utf8");
    for (const m of sql.matchAll(/cost := ([^;]+);/g)) { loops++; assert.equal(m[1].trim(), "100 + 50 * (lvl - 1)", f); }
    for (const m of sql.matchAll(/lv\.total >= ([^\n]+)/g)) { inbox++; assert.match(m[1], /100 \* \(g\.n - 1\) \+ 25 \* \(g\.n - 1\) \* \(g\.n - 2\)/, f); }
  }
  assert.ok(loops >= 3 && inbox >= 1);
});
