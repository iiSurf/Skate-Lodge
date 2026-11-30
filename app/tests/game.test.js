/* The kiss and cry and the level: the page's numbers and level arithmetic match the database's rules (supabase/tests/xp.sql
   checks the database itself), and the scoreboard puts nothing on the page as markup. */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { levelFrom, levelCost, sessionNumbers, breakdown } from "../public/js/game/xp.js";

test("levels cost 100 + 50 x (n - 1), the same as the database", () => {
  assert.equal(levelCost(1), 100);
  assert.equal(levelCost(9), 500);
  assert.deepEqual(levelFrom(0), { level: 1, into: 0, need: 100 });
  assert.deepEqual(levelFrom(99), { level: 1, into: 99, need: 100 });
  assert.deepEqual(levelFrom(100), { level: 2, into: 0, need: 150 });
  assert.deepEqual(levelFrom(360), { level: 3, into: 110, need: 200 }, "the same total as xp.sql's skater");
  assert.deepEqual(levelFrom(-5), { level: 1, into: 0, need: 100 });
});

const tries = (landed, fell = 0) => ({ landed, "two-footed": 0, "stepped-out": 0, "under-rotated": 0, popped: 0, fell });

test("the scoreboard's lines come from the session itself, with a personal best measured against earlier sessions", () => {
  const before = [{ entries: [{ skillId: "spin", tries: null, stars: 3, target: null, note: "" }] }];
  const session = {
    minutes: 62,
    entries: [
      { skillId: "waltz", tries: tries(3, 2), stars: 0, target: { landed: 3, of: 5 }, note: "" },
      { skillId: "spin", tries: null, stars: 4, target: { stars: 4 }, note: "" },
      { skillId: "edge", tries: null, stars: 0, target: null, note: "just a note" },
    ],
  };
  assert.deepEqual(sessionNumbers(session, before), { minutes: 62, practiced: 2, landed: 3, tries: 5, met: 2, targets: 2, pb: { skillId: "spin", stars: 4 } });
  assert.equal(sessionNumbers(session, []).pb, null, "a first rating isn't a personal best");
});

test("the XP breakdown adds up to the database's rule for a session", () => {
  const parts = { minutes: 60, practiced: 2, targets: 2, pbs: 1, solids: 1, firsts: 0, checked_in: false };
  const sum = breakdown(parts).reduce((n, [, xp]) => n + xp, 0);
  assert.equal(sum, 145, "the same session as xp.sql's today1");
  assert.deepEqual(breakdown(null), []);
});

test("the kiss and cry puts no markup and no style attributes on the page", () => {
  const src = readFileSync(new URL("../public/js/game/kisscry.js", import.meta.url), "utf8");
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(src), "text only, through textContent and elements");
  assert.ok(!/setAttribute\("style"/.test(src));
  const page = readFileSync(new URL("../public/practice.html", import.meta.url), "utf8");
  assert.ok(!/style="/.test(page), "the security policy refuses style attributes");
});

import { JUMP_SKILL } from "../public/js/celebrate/stamps.js";

test("the database's jump list matches the page's, so a first landed jump pays once across Jump Lab and the log", () => {
  const sql = readFileSync(new URL("../supabase/migrations/0008_first_landed_once.sql", import.meta.url), "utf8");
  const pairs = [...sql.matchAll(/when '([a-z0-9.-]+)' then '([a-z-]+)'/g)].map((m) => [m[2], m[1]]);
  assert.deepEqual(Object.fromEntries(pairs), JUMP_SKILL);
});
