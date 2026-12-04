/* The Ice page's own code (public/js/week.js), read as text, since the page needs a browser to run. Each check here is
   for a bug found in the bug hunt (2026-12-03). */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const week = readFileSync(new URL("../public/js/week.js", import.meta.url), "utf8");

test("a rink whose only sessions were added by skaters stays in More rinks, with its schedule link", () => {
  const others = week.match(/const others = ([^\n]+)/)?.[1] || "";
  assert.match(others, /readHere/, "More rinks is the rinks with no schedule read this week");
  assert.doesNotMatch(others, /withSessions/, "skater-added sessions must not take a rink (and its link) out of More rinks");
  assert.match(week, /const readHere = new Set\(d\.sessions\.map\(\(s\) => s\.rinkId\)\)/);
  assert.match(week, /others\.map\(\(r\) => html`[\s\S]{0,600}Schedule on \$\{/, "each rink in More rinks has its link");
});

test("switching weeks quickly shows only the newest week", () => {
  const body = week.slice(week.indexOf("async function load()"), week.indexOf("function sessionCard")).trimEnd();
  assert.match(body, /const mine = \+\+loads;/);
  const firstCheck = body.indexOf("if (mine !== loads) return;");
  assert.ok(firstCheck > 0 && firstCheck < body.indexOf("state.data = data"), "an older week's answer is dropped before it's used");
  assert.match(body, /catch \{\s*if \(mine !== loads\) return;/, "an older week's failure doesn't cover the newer week");
  assert.match(body, /if \(mine !== loads\) return;\s*render\(\);\s*\}$/, "and only the newest load draws the page");
});
