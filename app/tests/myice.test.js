import test from "node:test";
import assert from "node:assert/strict";
import { choiceKey, cleanChoices, rinksByCalendar, kindsAt, iceOn, dayStrip, soonWords } from "../public/js/myice.js";
import { guessKind, KIND_IDS } from "../public/js/ice.js";

const S = (rinkId, kind, date, start, end, extra = {}) => ({ rinkId, kind, date, start, end, ...extra });

test("collegiate ice is a kind, and calendar titles that say so are sorted to it", () => {
  assert.ok(KIND_IDS.includes("collegiate"));
  assert.equal(guessKind("Collegiate Ice"), "collegiate");
  assert.equal(guessKind("College skate"), "collegiate");
  assert.equal(guessKind("Freestyle"), "freestyle");
});

test("choices keep only real rinks and kinds, without repeats", () => {
  const got = cleanChoices(["kent|freestyle", "kent|freestyle", "kent|nope", "mars|public", "kent|public|x", 7, "bremerton|collegiate"], ["kent", "bremerton"]);
  assert.deepEqual([...got], ["kent|freestyle", "bremerton|collegiate"]);
  assert.equal(cleanChoices("not a list", ["kent"]).size, 0);
});

test("rinks whose calendar is read come first, the rest keep their order", () => {
  const rinks = [{ id: "a" }, { id: "kent" }, { id: "b" }, { id: "brem" }];
  const out = rinksByCalendar(rinks, [{ rinkId: "brem" }, { rinkId: "kent" }, { rinkId: "kent" }]);
  assert.deepEqual(out.map((r) => r.id), ["kent", "brem", "a", "b"]);
  assert.deepEqual(out.map((r) => r.calendar), [true, true, false, false]);
});

test("a rink offers the kinds it lists, plus chosen ones; with nothing listed, the usual figure skating kinds", () => {
  const ss = [S("kent", "public", "2026-12-07", "12:00", "13:00"), S("kent", "freestyle", "2026-12-07", "06:00", "07:00"), S("kent", "other", "2026-12-07", "08:00", "09:00")];
  assert.deepEqual(kindsAt("kent", ss, new Set(["kent|collegiate"])), ["freestyle", "public", "collegiate"]);
  assert.deepEqual(kindsAt("empty", ss, new Set()), ["freestyle", "public", "collegiate", "adult"]);
});

test("a day shows only the chosen rink and kind, in time order", () => {
  const ss = [
    S("kent", "freestyle", "2026-12-06", "15:00", "16:00"),
    S("kent", "public", "2026-12-06", "12:00", "13:00"),
    S("kent", "freestyle", "2026-12-06", "06:15", "07:30"),
    S("brem", "freestyle", "2026-12-06", "09:00", "10:00"),
    S("kent", "freestyle", "2026-12-07", "06:15", "07:30"),
  ];
  const chosen = new Set([choiceKey("kent", "freestyle")]);
  assert.deepEqual(iceOn(ss, chosen, "2026-12-06").map((s) => s.start), ["06:15", "15:00"]);
});

test("the strip is seven days from today, counting chosen sessions but not cancelled ones", () => {
  const ss = [S("kent", "freestyle", "2026-12-06", "06:00", "07:00"), S("kent", "freestyle", "2026-12-08", "06:00", "07:00", { cancelled: true }), S("kent", "freestyle", "2026-12-12", "06:00", "07:00"), S("kent", "freestyle", "2026-12-13", "06:00", "07:00")];
  const strip = dayStrip(ss, new Set(["kent|freestyle"]), "2026-12-06");
  assert.equal(strip.length, 7);
  assert.equal(strip[6].date, "2026-12-12");
  assert.deepEqual(strip.map((d) => d.count), [1, 0, 0, 0, 0, 0, 1]);
});

test("how soon: in minutes, now, or nothing once it's over or far off", () => {
  const s = S("kent", "public", "2026-12-06", "12:30", "14:00");
  assert.equal(soonWords(s, "2026-12-06", 12 * 60 - 10), "In 40 min");
  assert.equal(soonWords(s, "2026-12-06", 13 * 60), "Now");
  assert.equal(soonWords(s, "2026-12-06", 14 * 60), null);
  assert.equal(soonWords(s, "2026-12-06", 11 * 60), "In 1 h 30 min");
  assert.equal(soonWords(s, "2026-12-06", 8 * 60), null);
  assert.equal(soonWords(s, "2026-12-07", 12 * 60), null);
});
