/* "Your ice moved" for the rinks' own calendars (0105), on the Ice page. Made-up times only. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { movedIce, goneWords } from "../public/js/ice/moved.js";
import { line } from "../public/js/ice/phone.js";

const D = "2027-02-03";
const B = (start, end, kind = "freestyle", rinkId = "kent") => ({ rinkId, date: D, start, end, kind, title: "Freestyle", parts: [] });
const M = (start, end, now, kind = "freestyle", rink = "kent") => ({ rink, date: D, start, end, kind, now });
const key = (a, b, kind = "freestyle", rink = "kent") => [rink, D, a, b, kind].join("|");
const stars = (...ks) => (k) => ks.includes(k);

test("a starred time that's gone keeps its card, crossed out, and says only what the calendar does", () => {
  const { gone } = movedIce([M("06:00", "07:00", null)], [B("12:00", "13:00")], stars(key("06:00", "07:00")));
  assert.equal(gone.length, 1);
  assert.ok(gone[0].cancelled && gone[0].offCalendar);
  assert.equal(goneWords(gone[0]), "The rink's calendar doesn't show it anymore");
  const said = String(line(gone[0], { key: "k", pick: true, rink: "Kent" }));
  assert.match(said, /Off the calendar: Freestyle at Kent/);
  assert.match(said, /is-off/);
  assert.doesNotMatch(said, /Canceled/);
});

test("a time with a new one elsewhere that day says where", () => {
  const { gone } = movedIce([M("06:00", "07:00", ["18:00", "19:00"])], [B("18:00", "19:00")], stars(key("06:00", "07:00")));
  assert.match(goneWords(gone[0]), /^Now 6 to 7 PM$/);
  assert.match(String(line(gone[0], { key: "k", pick: true, rink: "Kent" })), /Now 6 to 7 PM/);
});

test("a star that followed its ice says what it was, on its own card only", () => {
  const blocks = [B("06:15", "07:15"), B("06:15", "07:15", "public")];
  const { gone, was } = movedIce([M("06:00", "07:00", ["06:15", "07:15"])], blocks, stars(key("06:15", "07:15"), key("06:15", "07:15", "public")));
  assert.equal(gone.length, 0);
  assert.deepEqual([...was.keys()], [key("06:15", "07:15")]);
  assert.match(was.get(key("06:15", "07:15")), /^Was 6 to 7 AM$/);
});

test("nothing for a star taken off, ice that's back, or an answer in another shape", () => {
  assert.deepEqual(movedIce([M("06:00", "07:00", null)], [], stars()).gone, []);
  assert.deepEqual(movedIce([M("06:00", "07:00", null)], [B("06:00", "08:00")], stars(key("06:00", "07:00"))).gone, []);
  for (const bad of [null, { error: true }, [null, {}, M("6", "7", null), M("06:00", "07:00", ["x", "y"]), M("07:00", "06:00", null)]]) assert.deepEqual(movedIce(bad, [], () => true).gone, []);
});

test("the bell shows one off the calendar with the same cross as a canceled one", () => {
  const bell = readFileSync(new URL("../public/js/game/bell.js", import.meta.url), "utf8"), sql = readFileSync(new URL("../supabase/migrations/0105_ice_moved.sql", import.meta.url), "utf8");
  assert.match(bell, /\^\(Cancell\?ed\|Off the calendar\)/);
  assert.match(sql, /'Off the calendar: ' \|\| public\.kind_words/);
});
