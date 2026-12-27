/* The desktop layout (the owner, 2026-12-22, "Build, side menu"; design/desktop). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { keptSide, keepSide, newMessages, sideGroups, SIDE_KEY, WIDE } from "../public/js/frame/side.js";
import { places, match } from "../public/js/frame/find.js";
import { weekDays, eightWeeks } from "../public/js/practice/weekcard.js";
import { lanes, hoursFor } from "../public/js/ice/weekview.js";
import { PAGES } from "../public/js/frame/pages.js";

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");
const pages = readdirSync(new URL("../public/", import.meta.url)).filter((f) => f.endsWith(".html"));
const box = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
};

test("every page with the menu has the desktop styles last, and only for a wide window", () => {
  let n = 0;
  for (const p of pages) {
    const html = read(p);
    if (!html.includes('src="/js/frame.js"') && !html.includes('src="js/frame.js"')) continue;
    n++;
    const sheets = [...html.matchAll(/<link rel="stylesheet"[^>]*>/g)].map((m) => m[0]);
    assert.match(sheets.at(-1), /desktop\.css/, p);
    assert.match(sheets.at(-1), /media="\(min-width: 1000px\)"/, p);
  }
  assert.ok(n >= 20, String(n));
  assert.equal(WIDE, "(min-width: 1000px)");
});

test("made narrow again, what only a wide window has is put away", () => {
  const narrow = read("css/frame.css").split("@media (max-width: 999.98px)")[1];
  for (const c of ["side", "find-btn", "top-go", "is-wide", "cl-find", "cw-heads"]) assert.ok(narrow.includes(`.${c}`), c);
});

test("the side menu reaches every page of the All sheet, and Messages", () => {
  const ids = new Set(sideGroups().flatMap((g) => g.pages.map((p) => p.id)));
  for (const p of PAGES) if (p.group !== "you") assert.ok(ids.has(p.id), p.id);
  assert.ok(ids.has("messages"));
});

test("the name and picture kept for the menu are only for the account they came from", () => {
  const storage = box();
  keepSide("u1", { name: "mossy_axel", level: 7, unread: 4, picture: "data:image/png;base64,AAAA" }, { storage, now: 1000 });
  assert.equal(keptSide("u1", { storage, now: 2000 }).name, "mossy_axel");
  assert.equal(keptSide("u1", { storage, now: 2000 }).fresh, true);
  assert.equal(keptSide("u1", { storage, now: 1000 + 3 * 60000 }).fresh, false);
  assert.equal(keptSide("u2", { storage, now: 2000 }), null);
  assert.equal(keptSide(null, { storage, now: 2000 }), null);
  storage.setItem(SIDE_KEY, JSON.stringify({ user: "u1", name: "x", at: 1, picture: "https://example.com/x.png" }));
  assert.equal(keptSide("u1", { storage, now: 2 }).picture, null, "only a picture made here");
  assert.ok(read("js/account/clear.js").includes(SIDE_KEY), "cleared with the account");
});

test("new messages are counted across channels and friends", () => {
  assert.equal(newMessages({ clubs: [{ channels: [{ new: 4 }, {}] }], friends: [{ new: 2 }] }), 6);
  assert.equal(newMessages({ on: false, friends: [{ new: 2 }] }), 0);
  assert.equal(newMessages(null), 0);
});

test("Find finds a page by its name", () => {
  assert.equal(match(places(), "jump")[0].name, "Jump Lab");
  assert.equal(match(places(), "zzzz").length, 0);
});

test("this week's days and the last eight weeks come from the log's dates", () => {
  const s = ["2026-12-21", "2026-12-22", "2026-12-15", "2026-11-02", "2026-11-01"].map((date) => ({ date }));
  const d = weekDays(s, "2026-12-22");
  assert.deepEqual(d.map((x) => x.on), [true, true, false, false, false, false, false]);
  assert.equal(d.findIndex((x) => x.today), 1);
  assert.deepEqual(eightWeeks(s, "2026-12-22").map((w) => w.n), [1, 0, 0, 0, 0, 0, 1, 2]);
  assert.equal(eightWeeks(s, "2026-12-27").at(-1).n, 2, "Sunday is still this week");
  assert.equal(eightWeeks([], "2026-12-21").length, 8);
});

test("the week calendar puts sessions at the same time side by side, and never loses one", () => {
  const s = (start, end) => ({ start, end });
  assert.deepEqual(lanes([s("06:00", "07:00"), s("07:00", "08:00")]).map((x) => [x.lane, x.of]), [[0, 1], [0, 1]]);
  assert.deepEqual(lanes([s("06:00", "08:00"), s("07:00", "09:00")]).map((x) => x.of), [2, 2]);
  const five = Array.from({ length: 5 }, () => s("10:00", "11:00")), out = lanes(five);
  const more = out.filter((x) => x.more).reduce((n, x) => n + x.more, 0);
  assert.equal(out.filter((x) => x.s).length + more, 5);
  const pick = { ...s("10:00", "11:00"), mine: true };
  assert.ok(lanes([...five, pick], (x) => Boolean(x.mine)).some((x) => x.s === pick), "one you picked is always drawn");
  assert.deepEqual(hoursFor([]), { from: 6, to: 22 });
  assert.deepEqual(hoursFor([s("18:15", "19:15"), s("23:15", "23:59")]), { from: 16, to: 24 }, "evening ice isn't below twelve empty hours");
  assert.deepEqual(hoursFor([s("05:15", "06:15")]), { from: 5, to: 22 });
});

test("a wide window adds no HTML from text", () => {
  for (const f of ["frame/side", "frame/find", "frame/columns", "home/pond", "home/hero", "home/rings", "home/tiles", "home/club", "home/welcome", "practice/wide", "practice/weekcard", "ice/weekview", "messages/thread"]) assert.doesNotMatch(read(`js/${f}.js`), /innerHTML|insertAdjacentHTML|outerHTML/, f);
});

test("the review's privacy fixes stay (2026-12-23)", () => {
  const ms = read("js/messages.js"), club = read("js/club.js"), acc = read("js/account.js"), hero = read("js/home/hero.js");
  assert.match(ms, /if \(view === "list" \|\| view === "make" \|\| view === "people"\) \{\s*closeSide\(\);/, "no thread stays beside a list");
  assert.match(club, /clearLife\(\);\s*clearRooms\(\);\s*drawTop\(\);[\s\S]{0,160}\[shelf\.asks, shelf\.link\]/, "nothing of a club you've left stays");
  assert.match(acc, /function render\(\) \{\s*resetSide\(\);/, "the menu follows signing out");
  assert.match(hero, /Boolean\(r\) && !r\.error && r\.ok !== false/, "a pick that didn't save isn't shown as saved");
  assert.match(ms, /addEventListener\?\.\("change", resized\)/, "resizing keeps a half-filled form");
});

test("what a skater reads says \"this device\", which is true on a computer too (the owner, 2026-12-23)", () => {
  const js = readdirSync(new URL("../public/js/", import.meta.url), { recursive: true }).filter((f) => String(f).endsWith(".js") && !/vendor|probe/.test(f)).map((f) => `js/${f}`);
  for (const f of [...pages.filter((p) => p !== "probe.html"), ...js]) {
    const words = f.endsWith(".html") ? read(f).replace(/<!--[\s\S]*?-->/g, "") : read(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");
    assert.doesNotMatch(words, /\bthis phone\b/i, f);
  }
});
