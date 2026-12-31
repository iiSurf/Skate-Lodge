/* What the sweep of 2026-12-30 found on the pages: practice hours in an ended quarter, what a long stay counts for, the words with no
   signal, and what a page fetches that it doesn't need. The database's half is supabase/tests/sweep_19.sql. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
globalThis.document ??= { getElementById: () => null, querySelector: () => null, addEventListener() {}, createElement: () => ({ setAttribute() {}, append() {}, style: {}, dataset: {}, classList: { add() {} } }) };
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.addEventListener ??= () => {};
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const W = await import("../public/js/team/practice/words.js"), H = await import("../public/js/home/practice.js"), M = await import("../public/js/team/practice/mine.js");

test("the button says the time that will count, not the whole stay", () => {
  assert.equal(H.counted([{ minutes: 105 }]), 105);
  assert.equal(H.counted([{ minutes: 105 }, { minutes: 105 }]), 105);
  assert.equal(H.counted([{ minutes: 105 }, { minutes: 150 }]), null, "two clubs, two answers: no number");
  assert.equal(H.counted([]), null);
  assert.doesNotMatch(read("public/js/home/practice.js"), /`Count \$\{hAndM\(min\)\}`/);
});
test("a quarter with a goal stays in reach when the one now has none", () => {
  const ids = (r) => M.quartersOf(r).map(([k]) => k);
  assert.deepEqual(ids({ terms: ["autumn"], term: null, now: "winter" }), ["autumn", "winter"]);
  assert.deepEqual(ids({ terms: ["autumn"], term: "autumn", now: "winter" }), ["autumn", "winter"], "and the way back");
  assert.deepEqual(ids({ terms: ["winter"], term: "winter", now: "winter" }), ["winter"]);
});
test("why there's nothing to show yet: another day only when the day is the reason", () => {
  const at = { today: "2026-12-30", day: "2026-12-29", times: true, answered: false };
  assert.match(M.seeNo(at), /couldn't load/);
  assert.match(M.seeNo({ ...at, answered: true }), /Check the times/);
  assert.match(M.seeNo({ ...at, times: false }), /started and stopped/);
  for (const day of ["2026-12-22", "2026-12-31"]) assert.match(M.seeNo({ ...at, day }), /last week/);
  assert.match(M.seeNo({ ...at, day: "2026-12-23" }), /couldn't load/);
  assert.match(M.seeNo({ ...at, day: "" }), /day first/);
});
test("nobody is behind an even pace once the quarter is over", () => {
  const q = { ends: "2026-12-11" };
  assert.equal(W.isOver(q, "2026-12-11"), false, "its last day still counts");
  assert.equal(W.isOver(q, "2026-12-12"), true);
  assert.equal(W.isOver(null, "2026-12-12"), false);
  assert.ok(!/pace|behind/.test(Object.values(W.paceWords(true)).join(" ")));
  for (const f of ["practice/mine.js", "practice/board.js", "winter.js", "waiting.js"]) assert.match(read(`public/js/team/${f}`), /isOver\(/, f);
});
test("the quarter picked on the leaderboard is the one Goal and skaters opens, and the other way round, in that club", () => {
  assert.equal(W.seenTerm(1), null);
  W.seeTerm(1, "autumn");
  assert.equal(W.seenTerm(1), "autumn");
  assert.equal(W.seenTerm(2), null, "another club starts at its own");
  W.seeTerm(1, null);
  assert.equal(W.seenTerm(1), null);
  for (const f of ["practice/board.js", "practice/goal.js"]) {
    assert.match(read(`public/js/team/${f}`), /p_term: seenTerm\(t\.club\)/, f);
    assert.doesNotMatch(read(`public/js/team/${f}`), /^let term\b/m, f);
  }
  assert.match(read("public/js/team/waiting.js"), /seeTerm\(t\.club, null\)/, "Run the club is about now");
});
test("once a quarter is over, whoever is short of the goal fell short, however late they started", () => {
  const late = { goal: 1200, done: 0, behind: 0 }, near = { goal: 1200, done: 1190, behind: 0 }, there = { goal: 1200, done: 1260, behind: 0 }, slow = { goal: 1200, done: 300, behind: 90 };
  assert.deepEqual([late, near, there, slow, null].map((s) => W.lateBy(s, true)), [1200, 10, 0, 900, 0]);
  assert.deepEqual([late, near, there, slow, null].map((s) => W.lateBy(s, false)), [0, 0, 0, 90, 0], "while it runs, only behind an even pace");
  for (const f of ["practice/board.js", "winter.js"]) assert.match(read(`public/js/team/${f}`), /lateBy\(/, f);
});
test("what the practice pages say in red or amber is light in the dark looks", () => {
  const css = read("public/css/hours.css"), dark = css.slice(css.indexOf('/* The dark looks'));
  for (const s of ["small.pr-late", ".lk-end.is-wait", '.pr-fact[data-s="bad"]']) assert.ok(dark.includes(s), s);
  for (const theme of ["nightice", "pixel", "neon"]) assert.ok(dark.includes(`[data-theme="${theme}"]`), theme);
});
test("the words of every practice card come only when a picture has to be drawn or played", async () => {
  const line = /^import [^\n]*cards\.js"/m;
  for (const f of ["skill/pictures.js", "skill/moving.js", "from-coach.js"]) assert.doesNotMatch(read(`public/js/${f}`), line, f);
  const { OUTS } = await import("../public/js/skill/pictures.js"), scenes = await import("../public/js/skill/scenes.js"), { CARDS } = await import("../public/js/skill/cards.js");
  assert.equal(OUTS, scenes.OUTS, "said twice, so the page needn't fetch the scenes for it");
  for (const id of Object.keys(CARDS)) assert.equal(scenes.stillOf(id)?.length, 2, id);
  for (const p of ["home", "friends", "account", "team", "practice", "wardrobe"]) assert.doesNotMatch(read(`public/${p}.html`), /modulepreload" href="\/js\/skill\/(cards|scenes)/, p);
});
test("the club's bigger screens come when they're opened, and every address still has one", async () => {
  const team = read("public/js/team.js"), { VIEWS } = await import("../public/js/team/model.js"), map = team.slice(team.indexOf("const SCREENS = {"), team.indexOf("};", team.indexOf("const SCREENS = {")));
  for (const v of VIEWS) assert.match(map, new RegExp(`(^|[\\s{,"])${v}["]?\\s*[,:}]`), v);
  for (const [, file, name] of team.matchAll(/later\(\(\) => import\("\.\/(team\/[\w/]+\.js)"\), "(\w+)"\)/g)) assert.match(read(`public/js/${file}`), new RegExp(`export (async )?function ${name}\\b`), name);
  for (const [k, file] of [["orders", "orders"], ["mine", "practice/mine"], ["boards", "practice/board"], ["place", "member"]]) for (const [, name] of map.matchAll(new RegExp(`\\b${k}\\("(\\w+)"\\)`, "g"))) assert.match(read(`public/js/team/${file}.js`), new RegExp(`export (async function|function|const) ${name}\\b`), `${k} ${name}`);
  for (const f of ["orders", "waiting", "member", "history", "photo"]) assert.doesNotMatch(read("public/team.html"), new RegExp(`/js/team/${f}\\.js`), f);
});
test("the site's settings are asked for once a page, and again after no signal", async () => {
  const { siteConfig } = await import("../public/js/account/client.js"), was = globalThis.fetch;
  let n = 0;
  globalThis.fetch = async () => { if (++n === 1) throw new Error("no signal"); return { json: async () => ({ accounts: false }) }; };
  try {
    await assert.rejects(siteConfig());
    assert.deepEqual(await Promise.all([siteConfig(), siteConfig()]), [{ accounts: false }, { accounts: false }]);
    await siteConfig();
    assert.equal(n, 2);
  } finally {
    globalThis.fetch = was;
  }
});
