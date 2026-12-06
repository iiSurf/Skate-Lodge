/* The line after saving a session (the owner, 2026-12-03: words in "All three places"). */
import test from "node:test";
import assert from "node:assert/strict";
import { cheerFor, cheerGroup } from "../public/js/practice/cheer.js";
import { WORDS } from "../public/js/words.js";

const s = (date, stars = [3], id = date) => ({ id, date, entries: stars.map((n) => ({ skillId: "x", stars: n })) });

test("a first is a win, before anything else", () => {
  assert.equal(cheerGroup(s("2026-11-10", [1]), [], [{ kind: "solid" }]), "win");
});

test("a session where every rated skill was 1 or 2 stars gets a gentle line", () => {
  assert.equal(cheerGroup(s("2026-11-10", [1, 2]), [s("2026-11-08")]), "tough");
  assert.equal(cheerGroup(s("2026-11-10", [1, 4]), [s("2026-11-08")]), "any", "one good skill isn't a tough session");
  assert.equal(cheerGroup(s("2026-11-10", [0]), [s("2026-11-08")]), "any", "nothing rated isn't tough");
});

test("two weeks or more since the last session is a welcome back, never a December nudge", () => {
  assert.equal(cheerGroup(s("2026-12-20"), [s("2026-12-06")]), "back");
  assert.equal(cheerGroup(s("2026-12-20"), [s("2026-12-10")]), "december");
  assert.equal(cheerGroup(s("2026-12-20"), []), "any", "a first ever session isn't a return or a December nudge");
  assert.equal(cheerGroup(s("2026-11-20"), [s("2026-11-15")]), "any");
});

test("the line comes from its group and stays the same for a session", () => {
  const a = cheerFor(s("2026-11-20", [3], "abc"), [s("2026-11-15")]);
  assert.ok(WORDS.any.lines.includes(a.line));
  assert.deepEqual(cheerFor(s("2026-11-20", [3], "abc"), [s("2026-11-15")]), a);
});
