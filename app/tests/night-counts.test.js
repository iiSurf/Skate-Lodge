/* The night of 2026-12-26: counts, dates and words found wrong by running the pages' own code. Each fails without its fix. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as S from "../public/js/skates/model.js";
import { ringLines } from "../public/js/home/rings.js";
import { seasonTotals } from "../public/js/season/model.js";
import { statusWords, longDay } from "../public/js/practice/punch.js";
import { targetText } from "../public/js/practice/log.js";

const src = (f) => readFileSync(new URL(`../public/js/${f}`, import.meta.url), "utf8");

test("a mistyped session that's put right doesn't use up the sharpening alert", () => {
  const now = Date.parse("2026-12-01T12:00:00Z");
  let k = S.addPair(S.cleanSkates(null), { id: "pair-one", bootId: "boot-one", kind: "classic", limitHours: 10 }, now);
  const pair = k.pairs[0], on = (id, minutes, day) => ({ id, date: day, minutes, skates: pair.id, savedAt: `${day}T20:00:00.000Z`, entries: [] });
  const wrong = [on("s1", 660, "2026-12-05")], right = [on("s1", 60, "2026-12-05")], full = [...right, on("s2", 560, "2026-12-08")];
  assert.equal(S.pairView(k, pair, wrong).alert, true);
  k = S.alertSeen(k, pair.id);
  assert.equal(S.pairView(k, k.pairs[0], full).alert, false, "seen for good: the mistake");
  k = S.settleAlerts(k, right);
  assert.equal(S.pairView(k, k.pairs[0], right).alert, false);
  assert.equal(S.pairView(k, k.pairs[0], full).alert, true);
  assert.equal(S.settleAlerts(k, right), k, "nothing to put right, nothing to save");
  const later = S.settleAlerts(S.alertSeen(k, pair.id, { later: true, min: 5000 }), full);
  assert.equal(later.pairs[0].remindAt, 620 + S.REMIND_AFTER_MIN);
  assert.equal((src("sessions.js").match(/settleSkates\(\);/g) || []).length, 2, "after a delete and after an edit");
});

test("the account's last week isn't this week's on Home, early on Monday east of the rinks", () => {
  const base = { sessions: [], today: "2026-12-28" };
  assert.equal(ringLines({ ...base, week: { start: "2026-12-21", sessions: 3, off_ice: 1 } })[0].n, "0");
  assert.equal(ringLines({ ...base, week: { start: "2026-12-28", sessions: 2, off_ice: 0 } })[0].n, "2");
});

test("a jump landed in one program isn't a first landing again in another", () => {
  const land = (skillId) => [{ skillId, tries: { landed: 1, fell: 0 }, stars: 0 }];
  const t = seasonTotals({ start: "2026-12-21", end: "2026-12-27" }, { sessions: [
    { id: "a", date: "2026-12-15", minutes: 30, entries: land("pre-free-skate.waltz-jump") },
    { id: "b", date: "2026-12-22", minutes: 30, entries: land("badge-12.waltz-jump") },
  ] });
  assert.deepEqual(t.firsts, []);
});

test("Practice looks for tonight's ice by the rinks' own clock, as Home does", () => {
  const s = src("practice.js"), f = s.slice(s.indexOf("function renderWhen()"), s.indexOf("function targetEditor"));
  assert.match(f, /todayIn\("America\/Los_Angeles", now\)/);
  assert.match(f, /minutesIn\("America\/Los_Angeles", now\)/);
});

test("Practice says the time Home found for tonight: My Ice counts as well as stars, until it's taken off", async () => {
  const s = src("practice.js"), f = s.slice(s.indexOf("function renderWhen()"), s.indexOf("function targetEditor"));
  const say = (local, tab) => {
    const box = {}, store = (o) => ({ getItem: (k) => (k in o ? JSON.stringify(o[k]) : null) });
    new Function("$", "todayIn", "minutesIn", "fmtTime", "localStorage", "sessionStorage", f + "\nrenderWhen();")(() => box, () => "2026-12-26", () => 17 * 60, (t) => t, store(local), store(tab));
    return box.textContent;
  };
  const star = { "skatelodge.picks.v1": ["kent|2026-12-26|23:15|23:59|freestyle"] };
  const home = { "skatelodge.nextice.v1": { next: { rinkId: "brem", date: "2026-12-26", start: "18:15", end: "19:15", kind: "freestyle" }, picked: false, starred: false } };
  assert.equal(say(star, {}), "Tonight, 23:15");
  assert.equal(say({ ...star, "skatelodge.myice.v1": ["brem|freestyle"] }, home), "Tonight, 18:15");
  assert.equal(say(star, home), "Tonight, 23:15", "taken out of My Ice since");
});

test("a date in another year says the year, and one star is one star", () => {
  assert.equal(longDay("2027-12-26", "2026-12-26"), "December 26, 2027");
  assert.equal(longDay("2026-12-26", "2026-12-26"), "December 26");
  assert.match(statusWords({ kind: "pass", until: "2027-12-26", bought: "2026-12-26" }, "2026-12-26"), /2027/);
  assert.match(targetText({ stars: 1 }), /^1 star or more/);
  assert.match(targetText({ stars: 3 }), /^3 stars or more/);
});

test("sheets and tab pages move only for people who haven't asked for less motion", async () => {
  const { turnIn } = await import("../public/js/frame/turn.js"), was = globalThis.matchMedia;
  let moved = 0;
  const part = { hidden: false, animate: () => moved++ };
  try {
    globalThis.matchMedia = () => ({ matches: true });
    turnIn(part);
    assert.equal(moved, 0);
    globalThis.matchMedia = () => ({ matches: false });
    turnIn([part, { hidden: true, animate: () => moved++ }], null);
    assert.equal(moved, 1);
  } finally {
    globalThis.matchMedia = was;
  }
  const css = readFileSync(new URL("../public/css/frame.css", import.meta.url), "utf8");
  assert.match(css, /prefers-reduced-motion: reduce\) \{ dialog:is\(\.bell-sheet, \.sg-dlg, \.tr-sheet\)\[open\], [^{]*::backdrop \{ animation: none !important; \}/);
});

test("the owner's password box on Reports is hidden until the database says it's the owner", () => {
  const html = readFileSync(new URL("../public/review.html", import.meta.url), "utf8"), js = src("review.js");
  assert.match(html, /id="pw"[^>]* hidden>/);
  assert.ok(js.indexOf('$("pw").hidden = false') > js.indexOf("return showNeed(needWhy())"), "after the check");
});
