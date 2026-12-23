/* Aches and rest (practice/aches.js): fixed choices only, cleaned on every read, saved to the account by the sync (records.js), a copy on this phone. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ACHES_KEY, cleanAches, emptyAches, addAche, removeAche, toggleRest, repeated, repeatWords, acheWords, weekLine, restChoices, achesCSV, MAX_ACHES } from "../public/js/practice/aches.js";
import { PHONE_KEYS } from "../public/js/account/clear.js";

const src = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");

test("cleaning keeps only known spots, sides and real days, in order, within the limit", () => {
  const raw = { aches: [
    { date: "2026-12-10", spot: "knee", side: "left", extra: "<b>x</b>" },
    { date: "2026-12-09", spot: "ankle", side: "both" },
    { date: "2026-02-30", spot: "knee", side: "left" },
    { date: "2026-12-10", spot: "neck", side: "left" },
    { date: "2026-12-10", spot: "knee", side: "up" },
    "junk", null,
  ], rest: ["2026-12-14", "2026-12-14", "nope", 5, "1999-01-01"] };
  const c = cleanAches(raw);
  assert.deepEqual(c.aches, [{ date: "2026-12-09", spot: "ankle", side: "both" }, { date: "2026-12-10", spot: "knee", side: "left" }]);
  assert.deepEqual(c.rest, ["2026-12-14"]);
  assert.deepEqual(cleanAches("garbage"), emptyAches());
  const many = { aches: Array.from({ length: MAX_ACHES + 5 }, () => ({ date: "2026-12-01", spot: "hip", side: "right" })) };
  assert.equal(cleanAches(many).aches.length, MAX_ACHES);
});

test("add, remove and toggling a rest day", () => {
  let d = addAche(emptyAches(), { date: "2026-12-12", spot: "back", side: "both" });
  assert.equal(d.aches.length, 1);
  assert.equal(addAche(d, { date: "2026-12-12", spot: "back", side: "sideways" }).aches.length, 1, "a bad choice isn't kept");
  assert.equal(removeAche(d, 0).aches.length, 0);
  d = toggleRest(d, "2026-12-13");
  assert.deepEqual(d.rest, ["2026-12-13"]);
  assert.deepEqual(toggleRest(d, "2026-12-13").rest, []);
});

test("the same spot 3 times in 14 days is said plainly, sides counted together; older notes don't count", () => {
  let d = emptyAches();
  for (const [date, side] of [["2026-11-28", "left"], ["2026-12-01", "left"], ["2026-12-05", "right"]]) d = addAche(d, { date, spot: "ankle", side });
  assert.deepEqual(repeated(d, "2026-12-12"), [], "the 28 November one is outside the 14 days");
  d = addAche(d, { date: "2026-12-12", spot: "ankle", side: "both" });
  assert.deepEqual(repeated(d, "2026-12-12"), [{ spot: "ankle", count: 3 }]);
  const w = repeatWords({ spot: "ankle", count: 3 });
  assert.match(w, /Your ankle has come up 3 times in the last 14 days\. Worth showing your coach, and a doctor if it keeps hurting\./);
  assert.ok(!/injur|diagnos|sprain|fracture/i.test(w), "no medical claims");
  assert.equal(acheWords({ spot: "foot", side: "left" }), "left foot or heel");
  assert.equal(acheWords({ spot: "back", side: "both" }), "lower back, both sides");
});

test("the week line counts skated days and planned rest days, Monday to Sunday, and a rest is never a missed day", () => {
  /* Saturday 12 December 2026: the week is Monday 7 to Sunday 13. */
  const d = { ...emptyAches(), rest: ["2026-12-06", "2026-12-09", "2026-12-13", "2026-12-08"] };
  const line = weekLine(d, ["2026-12-07", "2026-12-08", "2026-12-08", "2026-12-14"], "2026-12-12");
  assert.equal(line, "This week: 2 days skated, 2 rest days planned. A planned rest keeps your week whole.");
  assert.deepEqual(restChoices("2026-12-30"), ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04", "2027-01-05"]);
});

test("the spreadsheet has every note and rest day by date", () => {
  const d = { schema: 1, aches: [{ date: "2026-12-10", spot: "foot", side: "left" }], rest: ["2026-12-09"] };
  assert.equal(achesCSV(d), "date,what,spot,side\n2026-12-09,planned rest,,\n2026-12-10,sore,Foot or heel,left\n");
});

test("sign out and clear removes it; the page says it stays on the phone and never builds markup from it", () => {
  assert.equal(ACHES_KEY, "skatelodge.aches.v1");
  assert.ok(PHONE_KEYS.includes(ACHES_KEY));
  assert.match(src("practice.html"), /Saved to your account when you're signed in, with a copy on this device for when there's no signal\. Only you see it: never your coach, your friends or your club\./);
  assert.ok(!/not even to your account|Kept on this device\./.test(src("practice.html") + src("js/practice.js")), "no line still says it stays on the phone");
  /* Every change is noted for the account and sent soon after (records.js, 0038). */
  assert.match(src("js/practice.js"), /function saveAches[\s\S]*?stamp\("aches"\)[\s\S]*?syncSoon\(/);
  assert.match(src("js/practice.js"), /aches-wipe[\s\S]*?saveAches\(cleanAches\(null\)\)/, "Delete empties the account's copy too");
  assert.match(src("practice.html"), /<legend>Anything sore\? \(optional\)<\/legend>/);
  const js = src("js/practice/aches.js") + src("js/practice.js");
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(js));
  assert.ok(!/fetch\(|gameCall\([^)]*ache/i.test(src("js/practice/aches.js")), "the model itself sends nothing: the account sync does (records.js)");
});
