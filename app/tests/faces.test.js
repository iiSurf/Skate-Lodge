/* Square profile pictures (design/first-faces.jpg, the owner's yes 2026-12-24): your skater in a pose and on a color you
   choose. Choices only, from lists the database checks (0072_looks.sql). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FACES, BEHINDS, LOOK, behindOf } from "../public/js/skill/lookbook.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const SQL = read("supabase/migrations/0072_looks.sql"), HEADS = read("public/js/skill/heads.js");

test("the poses and colors on the page are the ones the database takes, and every pose has a picture", () => {
  const db = (k) => SQL.match(new RegExp(`when '${k}' then array\\[([^\\]]*)\\]`))[1].match(/'([^']+)'/g).map((x) => x.slice(1, -1));
  /* The first pose is what everyone starts with, so it's never saved. */
  assert.deepEqual(FACES.slice(1).map(([id]) => id), db("pose"));
  assert.deepEqual(BEHINDS.map(([c]) => c), db("behind"));
  for (const [id] of FACES) assert.match(HEADS, new RegExp(`\\b${id}: `), `${id} has a pose and a camera`);
  assert.deepEqual([LOOK.pose, LOOK.behind], [db("pose"), db("behind")]);
});

test("a skater who never chose a color still has one, the same every time for the same clothes; a choice wins", () => {
  const fit = { toque: "a", jacket: "b", hair: "c" };
  assert.ok(BEHINDS.some(([c]) => c === behindOf(fit)));
  assert.equal(behindOf({ ...fit }), behindOf(fit));
  assert.ok(BEHINDS.some(([c]) => c === behindOf(null)));
  assert.equal(behindOf({ ...fit, look: { behind: "#1b2060" } }), "#1b2060");
  assert.notEqual(behindOf({ ...fit, look: { behind: "red; x" } }), "red; x");
});
