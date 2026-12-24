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
