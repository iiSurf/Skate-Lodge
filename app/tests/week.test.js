/* The Ice page's own code (public/js/week.js), read as text, since the page needs a browser to run. Each check here is
   for a bug found in the bug hunt (2026-12-03). */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const week = readFileSync(new URL("../public/js/week.js", import.meta.url), "utf8");

test("a rink whose only sessions were added by skaters stays in More rinks, with its schedule link", () => {
  const others = week.match(/const others = ([^\n]+)/)?.[1] || "";
  assert.match(others, /otherRinks\(d\.rinks, (d\.sessions|weekSessions),/, "More rinks is the rinks with no schedule session read this week");
  assert.doesNotMatch(others, /withSessions|shared/, "skater-added sessions must not take a rink (and its link) out of More rinks");
  assert.match(week, /others\.map\(\(r\) => html`[\s\S]{0,800}Schedule on \$\{/, "each rink in More rinks has its link");
});

test("switching weeks quickly shows only the newest week", () => {
  const body = week.slice(week.indexOf("async function load()"), week.indexOf("function sessionCard")).trimEnd();
  assert.match(body, /const mine = \+\+loads;/);
  const firstCheck = body.indexOf("if (mine !== loads) return;");
  assert.ok(firstCheck > 0 && firstCheck < body.indexOf("state.data = data"), "an older week's answer is dropped before it's used");
  assert.match(body, /catch \{\s*if \(mine !== loads\) return;/, "an older week's failure doesn't cover the newer week");
  assert.match(body, /if \(mine !== loads\) return;\s*render\(\);/, "and only the newest load draws the page");
  assert.match(body, /render\(\);\s*if \(!state\.error\) moveUp\(\)\.then\(\(moved\) => moved && mine === loads && render\(\)/, "picks move up after the week is drawn, and only the newest load draws again");
  assert.doesNotMatch(body, /await moveUp\(\)/, "the week is never held back by picks moving up");
});

/* Bug hunt, second pass (2026-12-04). */

const fn = (name) => {
  const at = week.indexOf(name);
  assert.ok(at >= 0, name);
  const next = week.slice(at + 1).search(/\n(async )?function |\ndocument\.addEventListener/);
  return week.slice(at, at + 1 + next);
};

test("My picks: the phone keeps today's and later picks, newest 500, and the count is this week's", () => {
  assert.match(week, /set = new Set\(keptPicks\(JSON\.parse\(localStorage\.getItem\(PICKS\) \|\| "\[\]"\), todayIn\(ZONE\)\)\)/);
  assert.match(week, /localStorage\.setItem\(PICKS, JSON\.stringify\(keptPicks\(\[\.\.\.set\], todayIn\(ZONE\)\)\)\)/);
  assert.doesNotMatch(week, /slice\(0, 500\)/, "the oldest 500 are never what's kept");
  assert.match(week, /const pickCount = all\.filter\(\(s\) => isPick\(keyOf\(s\)\)\)\.length;/);
  assert.match(week, /picks: pickCount \}\)/, "the wide window's chip");
});

test("picks moving up: a refused one leaves the phone, one that didn't get through stays, one run at a time", () => {
  const body = fn("async function moveUp()");
  assert.match(body, /if \(!state\.serverPicks \|\| moving\) return false;/);
  assert.match(body, /if \(!r \|\| r\.error\) continue;/, "no answer: kept for next time");
  assert.doesNotMatch(body, /r\.ok === false\) continue/, "a refusal is not kept to be asked again on every visit");
  assert.match(body, /picks\.remove\(k\);/);
  assert.match(body, /finally \{\s*moving = false;/);
});

test("the week asked for is the rinks' week, by Pacific time", () => {
  assert.match(week, /const ZONE = "America\/Los_Angeles";/);
  assert.match(fn("function monday("), /const t = todayIn\(ZONE\);/);
  assert.doesNotMatch(fn("function monday("), /todayISO\(\)/);
});

test("joined slots say their length only when every slot is that long", () => {
  assert.match(week, /slotWords\(s\.parts\)/);
  assert.doesNotMatch(week, /s\.parts\[0\]\.end/);
});

test("nothing to show: the words depend on the filters, the picks and what was read", () => {
  assert.match(week, /emptyWords\(\{ picksOnly: state\.picksOnly, filters: active > 0, shown: all\.length, picks: pickCount, read: withSessions\.size > 0 \}\)/);
  assert.doesNotMatch(week, /"No sessions match these filters this week\." : "No schedules/);
});

test("More rinks: a rink whose calendar is read, with nothing this week, isn't called unread", () => {
  assert.match(week, /const unread = others\.filter\(\(r\) => !r\.read\);/);
  assert.match(week, /unread\.length === others\.length \? "We don't read these schedules yet\./);
  assert.match(week, /r\.read \? " · Nothing on its calendar this week" : ""/);
});

test("while schedule changes are switched off, nothing offers to confirm, call wrong or put back", () => {
  assert.match(fn("function askBlock("), /const on = Boolean\(state\.ice && state\.ice\.on\);[\s\S]*if \(!w\.may \|\| !on\) return/);
  assert.match(fn("function sharedCard("), /recent && !recent\.mine && !s\.waiting && state\.ice\.on \?/);
});

test("the sheet's rule never says 'a this rink stamp', and never 'a' before a rink's name", () => {
  const body = fn("function renderSheet()");
  assert.match(body, /another skater with a stamp at \$\{rinkOf\.has\(f\.rink\) \? rink\.name : "that rink"\}/);
  assert.doesNotMatch(body, /with a \$\{rink\.name\} stamp/);
});

test("a send that answers after the sheet closed, or another opened, leaves the new sheet alone and says what happened", () => {
  const body = fn("async function sendSheet()");
  assert.doesNotMatch(body, /if \(!state\.form\) return;/);
  assert.match(body, /const here = state\.form === f;/);
  assert.match(body, /if \(f\.error && here\) return renderSheet\(\);\s*if \(here\) sheetEl\(\)\.close\(\);/);
  assert.match(body, /state\.msg = f\.error \? `Your suggestion didn't send\. \$\{f\.error\}`/);
});

test("a new session that goes live doesn't promise that skaters who picked it will hear", () => {
  assert.match(fn("async function sendSheet()"), /f\.action === "add" \? "Done\. It's live now\." : "Done\. It's live now, and skaters who picked it will be told\."/);
});

test("confirm, this is wrong and put back go once, even on a double tap", () => {
  const body = fn("async function decide(");
  assert.match(body, /if \(deciding\.has\(id\)\) return;\s*deciding\.add\(id\);/);
  assert.match(body, /\.finally\(\(\) => deciding\.delete\(id\)\)/);
});

test("the picks store is made after everything it reads is defined (a ReferenceError there emptied My picks)", () => {
  const store = week.indexOf("const picks = (() => {");
  for (const name of ["const ZONE", "const PICKS"]) {
    const at = week.indexOf(name);
    assert.ok(at >= 0 && at < store, `${name} comes before the picks store`);
  }
});

test("confirming someone's new session doesn't promise that skaters who picked it will hear", () => {
  assert.match(week, /if \(act === "confirm"\) \{[\s\S]{0,400}w && w\.action === "add" \? "Confirmed\. It's live now\." : "Confirmed\. It's live, and skaters who picked it will be told\."/);
});
