/* "Your ice moved" for the rinks' own calendars (0105), on the Ice page. Made-up times only. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { movedIce } from "../public/js/ice/moved.js";
import { iceBar, isOffBar } from "../public/js/ice/bar.js";
import { line } from "../public/js/ice/phone.js";

const D = "2027-02-03";
const B = (start, end, kind = "freestyle", rinkId = "kent") => ({ rinkId, date: D, start, end, kind, title: "Freestyle", parts: [] });
const M = (start, end, now, kind = "freestyle", rink = "kent") => ({ rink, date: D, start, end, kind, now });
const key = (a, b, kind = "freestyle", rink = "kent") => [rink, D, a, b, kind].join("|");
const words = (h) => String(h).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const stars = (...ks) => (k) => ks.includes(k);

test("a starred time that's gone keeps its card, crossed out, and says only what the calendar does", () => {
  const { gone } = movedIce([M("06:00", "07:00", null)], [B("12:00", "13:00")], stars(key("06:00", "07:00")));
  assert.equal(gone.length, 1);
  assert.ok(gone[0].cancelled && gone[0].offCalendar);
  assert.equal(words(iceBar(gone[0].change)), "Was Wed, Feb 3 6 to 7 AM Now Off the calendar");
  const said = String(line(gone[0], { key: "k", pick: true, rink: "Kent" }));
  assert.match(said, /Off the calendar: Freestyle at Kent/);
  assert.match(said, /is-off/);
  assert.doesNotMatch(said, /Canceled/);
});

test("a time with a new one elsewhere that day says where", () => {
  const { gone } = movedIce([M("06:00", "07:00", ["18:00", "19:00"])], [B("18:00", "19:00")], stars(key("06:00", "07:00")));
  assert.equal(words(iceBar(gone[0].change)), "Was Wed, Feb 3 6 to 7 AM Now Wed, Feb 3 6 to 7 PM");
  assert.match(words(line(gone[0], { key: "k", pick: true, rink: "Kent" })), /Now Wed, Feb 3 6 to 7 PM/);
});

test("a star that followed its ice says what it was, on its own card only", () => {
  const blocks = [B("06:15", "07:15"), B("06:15", "07:15", "public")];
  const { gone, was } = movedIce([M("06:00", "07:00", ["06:15", "07:15"])], blocks, stars(key("06:15", "07:15"), key("06:15", "07:15", "public")));
  assert.equal(gone.length, 0);
  assert.deepEqual([...was.keys()], [key("06:15", "07:15")]);
  const change = was.get(key("06:15", "07:15"));
  assert.equal(words(iceBar(change)), "Was Wed, Feb 3 6 to 7 AM Now Wed, Feb 3 6:15 to 7:15 AM");
  const said = String(line(blocks[0], { key: "k", pick: true, rink: "Kent", change }));
  assert.match(said, /has-bar/);
  assert.doesNotMatch(said, /is-off/);
});

test("nothing for a star taken off, ice that's back, or an answer in another shape", () => {
  assert.deepEqual(movedIce([M("06:00", "07:00", null)], [], stars()).gone, []);
  assert.deepEqual(movedIce([M("06:00", "07:00", null)], [B("06:00", "08:00")], stars(key("06:00", "07:00"))).gone, []);
  for (const bad of [null, { error: true }, [null, {}, M("6", "7", null), M("06:00", "07:00", ["x", "y"]), M("07:00", "06:00", null)]]) assert.deepEqual(movedIce(bad, [], () => true).gone, []);
});

test("the bell shows one off the calendar with the same cross as a canceled one", () => {
  const bell = readFileSync(new URL("../public/js/game/bell.js", import.meta.url), "utf8"), sql = readFileSync(new URL("../supabase/migrations/0105_ice_moved.sql", import.meta.url), "utf8");
  assert.match(bell, /\^\(Cancell\?ed\|Off the calendar\)/);
  assert.match(bell, /isOffBar\(it\.ice\)/);
  assert.match(sql, /'Off the calendar: ' \|\| public\.kind_words/);
});

test("the bar says back on and new with one part, canceled in red, and nothing for what it can't show", () => {
  const T = (start, end) => ({ day: D, start, end });
  assert.equal(words(iceBar({ how: "back", was: null, now: T("18:00", "19:00") })), "Back on Wed, Feb 3 6 to 7 PM");
  assert.equal(words(iceBar({ how: "new", was: null, now: T("18:00", "19:00") })), "New Wed, Feb 3 6 to 7 PM");
  assert.equal(words(iceBar({ how: "canceled", was: T("18:00", "19:00"), now: null })), "Was Wed, Feb 3 6 to 7 PM Now Canceled");
  assert.ok(isOffBar({ how: "canceled" }) && isOffBar({ how: "gone" }) && !isOffBar({ how: "moved" }) && !isOffBar(null));
  assert.match(String(iceBar({ how: "moved", was: T("11:30", "12:30"), now: T("15:00", "16:30") })), /<i>11:30 AM to<\/i>\s*<i>12:30 PM<\/i>/);
  for (const bad of [null, undefined, "x", {}, { how: "constructor", now: T("18:00", "19:00") }, { how: "moved", was: T("18:00", "19:00"), now: null }, { how: "gone", was: null }, { how: "moved", was: { day: "<b>", start: "1", end: "2" }, now: T("18:00", "19:00") }]) assert.equal(String(iceBar(bad)), "");
});

test("in the dark looks the old time's side is lighter than its card", () => {
  const css = readFileSync(new URL("../public/css/app.css", import.meta.url), "utf8");
  assert.match(css, /:is\(\[data-theme="nightice"\], \[data-theme="pixel"\], \[data-theme="neon"\]\) \{ & \.mvd \{ background: color-mix\(in srgb, var\(--navy\) 30%, var\(--card\)\)/);
});
