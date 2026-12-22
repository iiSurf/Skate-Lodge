/* The owner's last notes (2026-12-22): the passport's shake, and the database kept awake. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("the passport shakes once by itself, a touch or key ends it, Reduce Motion has none, and nothing asks for the phone's motion", () => {
  const js = read("public/js/passport.js");
  assert.equal((js.match(/\n\s+hint\(\);/g) || []).length, 1, "once, as the page opens");
  assert.match(js, /function hint\(\) \{\s*if \(still\) return;/);
  assert.match(js, /for \(const type of \["pointerdown", "keydown"\]\) addEventListener\(type, endHint, true\);/);
  assert.doesNotMatch(js, /DeviceOrientation|deviceorientation|requestPermission/);
});

test("Vercel reads the week once a day, so the database is asked even if GitHub's schedule stops", () => {
  const { crons } = JSON.parse(read("vercel.json"));
  assert.deepEqual(crons.map((c) => c.path), ["/api/week"], "a public page that reads the database: no secret, nothing new to reach");
  const [min, hour, ...rest] = crons[0].schedule.split(" ");
  assert.ok(/^\d+$/.test(min) && /^\d+$/.test(hour) && rest.join(" ") === "* * *", "once a day: Vercel's free plan refuses a deploy that asks for more");
  assert.match(read("api/week.js"), /await store\.rinks\(\)/);
});
