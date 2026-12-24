/* Home's ways into the sessions, "Days in a row", and the bottom bar while the keyboard is up (the owner, 2026-12-22). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { bestRun, monthDays, addMonths, monthName } from "../public/js/sessions/model.js";
import { streakDays } from "../public/js/home/logic.js";
import { keyboardUp, takesTyping } from "../public/js/frame/bar.js";

const src = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");
const on = (date, minutes = 45, id = date) => ({ id, date, minutes, savedAt: `${date}T20:00:00.000Z`, entries: [] });

test("Home: Sessions sits beside Start in a wide window, and each ring's line is a link to its own page", () => {
  assert.match(src("js/home/skates.js"), /\["sessions", "Sessions", "\/sessions"\]\][\s\S]{0,300}row\.append\(go, \.\.\.more\);/);
  const rings = src("js/home/rings.js"), sessions = src("js/sessions.js");
  for (const to of ["days", "week"]) assert.ok(rings.includes(`"/sessions#${to}"`), to);
  assert.match(rings, /view: "hours"/, "club hours open Your hours");
  assert.match(sessions, /h === "#days"\) return drawDays\(\)/);
  assert.match(sessions, /M\.PERIODS\.some\(\(\[v\]\) => h === `#\$\{v\}`\)\) state\.period = h\.slice\(1\)/);
});

test("the longest run: two sessions in a day count once, the newest of equal runs is named, and a future day never counts", () => {
  const s = ["2026-12-01", "2026-12-02", "2026-12-02", "2026-12-10", "2026-12-11", "2026-12-23"].map((d, k) => on(d, 45, `s${k}`));
  assert.deepEqual(bestRun(s, "2026-12-22"), { days: 2, end: "2026-12-11" });
  assert.deepEqual(bestRun([], "2026-12-22"), { days: 0, end: "" });
  /* Across a year's end and the night the clocks change. */
  assert.equal(bestRun(["2025-12-31", "2026-01-01", "2026-01-02"].map((d) => on(d)), "2026-12-22").days, 3);
  assert.equal(bestRun(["2026-10-31", "2026-11-01", "2026-11-02"].map((d) => on(d)), "2026-12-22").days, 3);
  const now = [on("2026-12-20"), on("2026-12-21")];
  assert.equal(bestRun(now, "2026-12-22").days, streakDays(now, "2026-12-22"), "the same count as Home's");
});

test("a month as weeks from Monday, with each day's minutes, its newest session, and today", () => {
  const early = { ...on("2026-12-12", 30, "a"), savedAt: "2026-12-12T10:00:00.000Z" };
  const m = monthDays([early, on("2026-12-12", 45, "b"), on("2026-11-30"), on("2026-12-31")], "2026-12", "2026-12-22");
  const days = m.weeks.flat();
  assert.ok(m.weeks.every((w) => w.length === 7));
  assert.equal(days.filter(Boolean).length, 31);
  assert.equal(days.findIndex(Boolean), 1, "December 1, 2026 is a Tuesday");
  assert.deepEqual(days.find((d) => d?.n === 12), { day: "2026-12-12", n: 12, today: false, minutes: 75, id: "b" });
  assert.equal(m.skated, 1, "not November's, nor one dated after today");
  assert.deepEqual(days.filter((d) => d?.today).map((d) => d.n), [22]);
  assert.equal(monthDays([], "2027-02", "2027-02-10").weeks.length, 4, "a February that fills four weeks exactly");
  assert.equal(addMonths("2026-12", 1), "2027-01");
  assert.equal(addMonths("2026-01", -1), "2025-12");
  assert.equal(monthName("2026-12"), "December 2026");
});

test("the bar hides only while the keyboard is up for a box you type in", () => {
  assert.equal(keyboardUp({ typing: true, seen: 400, full: 740 }), true);
  assert.equal(keyboardUp({ typing: false, seen: 400, full: 740 }), false, "nothing to type in: a phone that tells its height late can't lose the bar");
  assert.equal(keyboardUp({ typing: true, seen: 690, full: 740 }), false, "Safari's own bars, or a real keyboard on a tablet");
  assert.equal(keyboardUp({ typing: true, seen: NaN, full: 740 }), false);
  assert.equal(takesTyping({ tagName: "INPUT", type: "number" }), true);
  assert.equal(takesTyping({ tagName: "TEXTAREA" }), true);
  for (const type of ["checkbox", "range", "file", "submit"]) assert.equal(takesTyping({ tagName: "INPUT", type }), false, type);
  assert.equal(takesTyping({ tagName: "SELECT" }), false);
  assert.equal(takesTyping(null), false);
  assert.match(src("js/frame.js"), /seen: view\.height \* view\.scale/, "zooming in isn't a keyboard");
  assert.match(src("css/frame.css"), /\.tabbar\.is-away \{ visibility: hidden; \}/);
});

test("no box's words are under 16px, so an iPhone never zooms in on one and leaves the bar adrift", () => {
  assert.match(src("css/app.css"), /:where\(input, select, textarea\) \{ font: inherit; \}/);
  for (const f of readdirSync(new URL("../public/css/", import.meta.url))) {
    for (const [, sel, body] of src(`css/${f}`).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!sel.split(",").some((one) => /\b(input|select|textarea)(\[[^\]]*\]|:not\([^)]*\))*\s*$/.test(one.trim()))) continue;
      const size = /font(?:-size)?:[^;]*?(\d*\.?\d+)(rem|px)/.exec(body);
      if (size) assert.ok(Number(size[1]) * (size[2] === "rem" ? 16 : 1) >= 16, `${f}: ${sel.trim()}`);
    }
  }
});
