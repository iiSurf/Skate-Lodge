import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const PROFILE = read("public/js/profile.js");
const FRIENDS = read("public/js/friends.js");

test("BUG: removing a friend from their profile leaves that profile on screen (onDone only reacts to block)", () => {
  const m = /openPersonMenu\(p\.username, dots, extras, \{ onDone: \(what\) => \{([\s\S]*?)\}, skaterName: p\.skater_name \}\)\);/.exec(PROFILE);
  assert.ok(m, "menu call found");
  assert.ok(/extra/.test(m[1]), "profile.js should leave or reload after 'extra' (Remove friend), not only after 'block'");
});

test("BUG: a scanned friend code is dropped from the tab before use_friend_code answers, so a dropped signal loses it", () => {
  const i = FRIENDS.indexOf("sessionStorage.removeItem(PENDING)");
  const j = FRIENDS.indexOf('gameCall("use_friend_code"');
  assert.ok(i > -1 && j > -1);
  assert.ok(i > j, "the code should be removed only after the call answered (ok or a real refusal)");
});

test("safety menu offers Block and Report on the map's tap-a-rink sheet", () => {
  assert.match(read("public/js/map.js"), /openPersonMenu\(p\.username, opener, \[\], \{ open/);
});
