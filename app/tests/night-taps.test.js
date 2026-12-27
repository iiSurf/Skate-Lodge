/* Found by tapping at random on every page (2026-12-26). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), "utf8");

test("My boots is never a blank page: a pair with no boots kept says so, with the button to add them", () => {
  const js = read("js/skates.js"), shelf = js.slice(js.indexOf("function drawShelf()"), js.indexOf("function drawShelf()") + 900);
  assert.match(shelf, /\$\("boots"\)\.hidden = !rows\.length && !skates\.pairs\.length/);
  assert.match(shelf, /if \(!rows\.length\) return \$\("shelf"\)\.replaceChildren\(noneYet\(/);
});

test("leaving a club asks once: a second tap while it is on its way is not sent", () => {
  const js = read("js/club.js"), leave = js.slice(js.indexOf("let leaving = false;"));
  assert.match(leave, /^let leaving = false;\n\$\("leave"\)\.addEventListener\("click", async \(\) => \{\n {2}if \(leaving\) return;/);
  assert.match(leave.slice(0, 900), /leaving = true;[\s\S]*finally \{\n {4}leaving = false;/);
});

test("a long word typed as an event's name wraps in the program's header", () => {
  assert.match(read("css/programs.css"), /\.pg-what \{ overflow-wrap: anywhere;/);
});

test("team pages: drawing again after leaving the view still answers, so what waits on it doesn't break", () => {
  assert.match(read("js/team.js"), /redraw: async \(words = null\) => \(here\(\) \? show\(true, words\) : null\)/);
});

test("Programs: a tap about a program that's gone goes back to the list, whatever the tap", () => {
  const js = read("js/programs.js"), taps = js.slice(js.indexOf("function onClick(ev)"));
  assert.match(js, /const NO_PROGRAM = new Set\(\["open", "home", "view", "new", "kind", "create", "close"\]\)/);
  assert.ok(taps.indexOf("if (!p && !NO_PROGRAM.has(act))") < taps.indexOf("switch (act)"));
});
