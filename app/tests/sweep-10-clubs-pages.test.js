import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), "utf8");

test("BUG: 'See your club' after joining finds the club by name, but club names are not unique (use the id the join answered)", () => {
  const src = read("js/club.js");
  assert.doesNotMatch(src, /c\.name === joinedName/, "two clubs may share a name, so the wrong club can open");
});

test("BUG: asking for a club has no one-send-per-tap guard (two quick taps send two requests)", () => {
  const src = read("js/start.js"); // clubs start on their own page now (0058)
  const ask = src.slice(src.indexOf("async function startIt"), src.indexOf('$("form-start").addEventListener'));
  assert.match(ask, /if \(starting\) return;[\s\S]*disabled = true/, "the ask form needs a guard like invite() and the homework form have");
});

test("BUG: coach.js names the student after the await from the global, so a tap on another student meanwhile gives a wrong 'Sent to'", () => {
  const src = read("js/coach.js");
  assert.doesNotMatch(src, /`Sent to \$\{student\}/, "capture the student before the await and use that name");
});

test("BUG: 'Your coaches' switch stays in the new position when the save fails, so it shows less sharing than the database holds", () => {
  const src = read("js/account/coaches.js");
  assert.match(src, /if \(!r\?\.ok\)[^\n]*(input\.checked|draw\()/, "a failed save must put the switch back (or redraw from the database)");
});

test("BUG: coach.html still says 'Add to their plan' though homework shows under From your coach (PR-16 copy)", () => {
  assert.doesNotMatch(read("coach.html"), /Add to their plan/);
});
