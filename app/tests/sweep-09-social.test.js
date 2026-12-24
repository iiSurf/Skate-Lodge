import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const MATE = read("public/js/friends/mate.js");
const FRIENDS = read("public/js/friends.js");

test("BUG: removing a friend from their profile leaves that profile on screen (onDone only reacts to block)", () => {
  /* A friend's page is on Friends since the new look: it closes after a block or Remove friend, and stays after a report. */
  assert.match(MATE, /onDone: \(what\) => \{\s*if \(what === "report"\) return;\s*seen\.delete\(name\);\s*gone\(what\);/);
  assert.match(FRIENDS, /gone: /);
});

test("BUG: a scanned friend code is dropped from the tab before use_friend_code answers, so a dropped signal loses it", () => {
  const i = FRIENDS.indexOf("sessionStorage.removeItem(PENDING)");
  const j = FRIENDS.indexOf('gameCall("use_friend_code"');
  assert.ok(i > -1 && j > -1);
  assert.ok(i > j, "the code should be removed only after the call answered (ok or a real refusal)");
});

test("safety menu offers Block and Report on everyone the rink map shows", () => {
  assert.match(read("public/js/map.js"), /openPersonMenu\(p\.username, opener, \[\], \{ onDone/);
});
