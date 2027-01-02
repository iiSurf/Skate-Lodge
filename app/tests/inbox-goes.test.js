/* A tap in the inbox opens what it's about (the owner, 2026-12-24: "Level 2" went nowhere). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { goesTo, askedFor } from "../public/js/game/goes.js";
const root = new URL("../", import.meta.url), read = (f) => readFileSync(new URL(f, root), "utf8");

test("a level opens the road on that level, and Trophies reads the same address", () => {
  assert.equal(goesTo({ kind: "level", key: "level:2" }), "/trophies#level-2");
  assert.deepEqual(askedFor("#level-2"), { level: 2 });
  assert.equal(goesTo({ kind: "badge", key: "badge:first-session" }), "/trophies#badge-first-session");
  assert.deepEqual(askedFor("#badge-first-session"), { badge: "first-session" });
  for (const h of ["", "#room", "#level-", "#level-2x", "#badge-<b>", null]) assert.equal(askedFor(h), null);
});
test("every kind the database puts in the inbox opens a page that's there", () => {
  const f = readdirSync(new URL("supabase/migrations/", root)).filter((x) => read(`supabase/migrations/${x}`).includes("function public.inbox_items(")).at(-1);
  const sql = read(`supabase/migrations/${f}`).split("function public.inbox_items(")[1].split("\n$$;")[0];
  const kinds = new Set([...sql.matchAll(/(?:select|union all select) '[a-z]+:'[^\n]*?, '([a-z]+)'(?: as kind)?,/g)].map((m) => m[1]));
  assert.ok(kinds.size >= 10, [...kinds].join());
  for (const kind of kinds) {
    const to = goesTo({ kind, key: `${kind}:x` }), page = to?.split("#")[0];
    assert.ok(page && existsSync(new URL(`public${page === "/" ? "/index" : page}.html`, root)), `${kind} goes to ${to}`);
  }
});
test("nothing written in an item can send the skater anywhere else", () => {
  assert.equal(goesTo({ kind: "badge", key: "badge://evil.example" }), "/trophies#room");
  assert.equal(goesTo({ kind: "level", key: "level:2#x" }), "/trophies");
  for (const it of [{ kind: "constructor", key: "x" }, { kind: "https://evil.example", key: "" }, {}, undefined]) assert.equal(goesTo(it), null);
});
test("ice that changed opens My Ice on its day, and only a real day is passed on", async () => {
  const at = (day) => ({ day, start: "06:30", end: "07:30" });
  assert.equal(goesTo({ kind: "ice", key: "icecal:1:2", ice: { was: at("2027-01-02"), now: at("2027-01-03") } }), "/#day=2027-01-03");
  assert.equal(goesTo({ kind: "ice", key: "icecal:1:2", ice: { was: at("2027-01-02"), now: null } }), "/#day=2027-01-02");
  for (const ice of [undefined, null, {}, { now: { day: "//evil.example" } }, { now: { day: "2027-01-02#x" } }]) assert.equal(goesTo({ kind: "ice", key: "ice:live:1", ice }), "/");
  const w = read("public/js/week.js"), f = w.slice(w.indexOf("function takeDay()"), w.indexOf("takeDay();\nfunction openRink"));
  /* As the page starts, nothing puts today over the link's day (it did, from any other page: 2027-01-01). */
  assert.doesNotMatch(w, /^  state\.day = todayIn/m);
  const { addDays } = await import("../public/js/util.js");
  const run = (hash, wide = false) => {
    const state = { view: "all", week: 0, day: null, kinds: new Set(["public"]), rinks: new Set(["kent"]), picksOnly: true };
    const took = new Function("state", "globalThis", "history", "location", "rinkToday", "addDays", "monday", "showRange", "isWide", "forNow", `${f}\nreturn takeDay();`)(
      state, { location: { hash } }, { replaceState() {} }, {}, () => "2027-01-01", addDays, () => "2026-12-28", () => {}, () => wide, false);
    return [took, state.view, state.week, state.day, state.kinds.size + state.rinks.size];
  };
  assert.deepEqual(run("#day=2027-01-02"), [true, "mine", 0, "2027-01-02", 0]);
  assert.deepEqual(run("#day=2027-01-05"), [true, "mine", 1, "2027-01-05", 0]);
  assert.deepEqual(run("#day=2027-01-09"), [true, "mine", 1, "2027-01-09", 0]);
  for (const [d, week] of [["2027-01-02", 0], ["2027-01-09", 1]]) assert.deepEqual(run(`#day=${d}`, true), [true, "all", week, d, 0]);
  for (const h of ["", "#day=2026-12-31", "#day=2027-01-11", "#day=x", "#rink=kent"]) assert.deepEqual(run(h), [false, "all", 0, null, 2]);
});
