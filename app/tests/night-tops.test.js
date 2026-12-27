/* A tall celebration opens at its top on a small phone (the overnight pass, 2026-12-26): opening a dialog moves the focus
   to its first button, which pulled the week's and the season's sheets down past their own headline. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (f) => readFileSync(new URL(`../public/js/${f}`, import.meta.url), "utf8");
for (const f of ["game/weeksheet.js", "game/seasonsheet.js", "game/kisscry.js"])
  test(`${f} opens at its top`, () => assert.match(read(f), /dialog\.showModal\(\);\s*done\.focus\(\{ preventScroll: true \}\);\s*dialog\.scrollTop = 0;/));
test("the week's scoreboard has no dash between its dates", () => assert.doesNotMatch(read("game/weeksheet.js"), /" - "/));
