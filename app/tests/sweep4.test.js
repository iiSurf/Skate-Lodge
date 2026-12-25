/* The fourth sweep's page fixes that can be checked without a page (SWEEP4.md, 2026-12-25). The ones that need one are at the
   end of hunt-accounts.test.js (signing in) and sweep3-practice.test.js (the log). */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { trouble, BUSY, AWAY } from "../public/js/account/trouble.js";
import { followed, followIce } from "../public/js/ice/follow.js";
import { after } from "../public/js/skates/model.js";
import { sortShops } from "../public/js/shops/logic.js";
import { sessionNow } from "../public/js/map/layout.js";
import { joinBlocks } from "../public/js/schedule.js";
import { mergePage, cleanPage } from "../public/js/journal/model.js";

const js = (f) => readFileSync(new URL(`../public/js/${f}`, import.meta.url), "utf8");

test("a sign-in refused for a busy Wi-Fi or an outage never blames what was typed", () => {
  assert.equal(trouble({ name: "AuthApiError", status: 429 }), BUSY);
  assert.equal(trouble({ name: "AuthRetryableFetchError", status: 0 }), AWAY);
  assert.equal(trouble({ name: "AuthRetryableFetchError", status: 503 }), AWAY);
  assert.equal(trouble({ name: "AuthApiError", status: 500 }), AWAY);
  assert.equal(trouble({ name: "AuthApiError", status: 500 }, true), null, "a sign-up our own database refused looks like this");
  assert.equal(trouble({ name: "AuthApiError", status: 400 }), null, "a wrong password is still a wrong password");
  assert.equal(trouble(null), null);
});

test("a star follows its ice when the rink adds or drops a half hour", () => {
  const slot = (start, end, more = {}) => ({ rinkId: "kraken", date: "2026-12-26", kind: "freestyle", title: "Freestyle", start, end, ...more });
  const key = "kraken|2026-12-26|18:00|20:00|freestyle", halves = [slot("18:00", "18:30"), slot("18:30", "19:00"), slot("19:00", "19:30"), slot("19:30", "20:00")];
  assert.deepEqual(followed([key], joinBlocks(halves)), [key]);
  assert.deepEqual(followed([key], joinBlocks([...halves, slot("20:00", "20:30")])), ["kraken|2026-12-26|18:00|20:30|freestyle"]);
  assert.deepEqual(followed([key], joinBlocks(halves.slice(0, 3))), ["kraken|2026-12-26|18:00|19:30|freestyle"]);
  for (const other of [slot("21:00", "22:00"), slot("18:00", "20:30", { kind: "public" }), slot("18:00", "20:30", { rinkId: "other" }), slot("18:00", "20:30", { date: "2026-12-27" })])
    assert.deepEqual(followed([key], [other]), [key], "never to other ice");
  assert.deepEqual(followed(["shared:abc", 7], [slot("18:00", "20:00")]), ["shared:abc", 7]);
  const m = new Map([["skatelodge.picks.v1", JSON.stringify([key])], ["skatelodge.stamps.v1", JSON.stringify({ user: "u", at: { picks: "2026-12-20T10:00:00.000Z" } })]]), store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  assert.equal(followIce(joinBlocks(halves), store), false);
  assert.equal(followIce(joinBlocks(halves.slice(0, 3)), store), true);
  assert.deepEqual(JSON.parse(m.get("skatelodge.picks.v1")), ["kraken|2026-12-26|18:00|19:30|freestyle"]);
  assert.equal(JSON.parse(m.get("skatelodge.stamps.v1")).at.picks, "2026-12-20T10:00:00.001Z", "a newer list from another device still wins");
});

test("ice from before a sharpening never counts on the fresh blades, however late it's saved again", () => {
  const cut = { at: "2026-12-25T20:00:00.000Z", day: "2026-12-25" };
  assert.equal(after({ date: "2026-12-25", endedAt: "2026-12-25T19:00:00.000Z", savedAt: "2026-12-25T21:00:00.000Z" }, cut), false);
  assert.equal(after({ date: "2026-12-25", endedAt: "2026-12-25T22:00:00.000Z", savedAt: "2026-12-25T22:01:00.000Z" }, cut), true);
  assert.equal(after({ date: "2026-12-25", savedAt: "2026-12-25T21:00:00.000Z" }, cut), true, "with no clock, when it was saved");
});

test("a far shop isn't near your rinks, and the rink map knows collegiate ice", () => {
  const rinks = new Map([["snoking-snoqualmie", { id: "snoking-snoqualmie", lat: 47.53, lng: -121.87 }]]);
  const far = { id: "x", name: "Far shop", rink: "snoking-snoqualmie", atRink: false, far: true, lat: 47.66, lng: -117.43 };
  assert.equal(sortShops([far], rinks, ["snoking-snoqualmie"])[0].near, false);
  const now = sessionNow([{ rinkId: "kraken", date: "2026-12-26", start: "20:00", end: "21:15", kind: "collegiate" }], "kraken", { date: "2026-12-26", time: "20:30" });
  assert.equal(now.kind, "Collegiate");
});

test("a page joined from two devices is always the newer one, even where the clock runs behind", () => {
  const p = (words, updated) => cleanPage({ program: "p1", day: "2026-12-25", words, updated });
  const theirs = p("Good spins. Loops too.", "2099-01-01T00:00:00.000Z"), made = mergePage(p("Good spins.", "2026-12-25T00:00:00.000Z"), p("Good spins. Tired.", "2026-12-25T01:00:00.000Z"), theirs);
  assert.ok(made.updated > theirs.updated);
  for (const f of ["journal.js", "programs.js", "music.js"]) assert.match(js(f), /updated: later\(/, f);
});

test("the pages themselves: joined half hours on the map, a missed look, and nothing of the last skater left", () => {
  assert.match(js("map.js"), /sessions = joinBlocks\(/);
  assert.match(js("map.js"), /const m = got \?\? \(storedSession\(\)\?\.ready \? \{ error: true \} : null\);/);
  assert.match(js("week.js"), /onlyFor\("Ice"/);
  assert.match(js("coach.js"), /onlyFor\("Coach"/);
  assert.match(js("week.js"), /if \(had\) return \(gotAt = 0\), render\(\);/, "a schedule on screen survives a failed reload");
});
