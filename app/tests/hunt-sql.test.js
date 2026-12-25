/* The bug hunt's database fixes (0021, 2026-12-04), as far as they can be checked without a database. The SQL itself is
   tried in a real Postgres by supabase/tests/hunt.sql in CI. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const SQL = readFileSync(new URL("../supabase/migrations/0021_bug_hunt.sql", import.meta.url), "utf8");
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("is_jump_skill lists exactly the jumps on the skill lists", () => {
  const dir = new URL("../public/data/skills/", import.meta.url);
  const jumps = [];
  const walk = (o) => {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === "object") {
      if (o.id && o.cat === "jumps") jumps.push(o.id);
      Object.values(o).forEach(walk);
    }
  };
  for (const f of readdirSync(dir)) walk(JSON.parse(readFileSync(new URL(f, dir), "utf8")));
  // The newest script that sets the list (0077, every level).
  const at = new URL("../supabase/migrations/", import.meta.url);
  const newest = readdirSync(at).sort().map((f) => readFileSync(new URL(f, at), "utf8")).filter((s) => /function public\.is_jump_skill\(/.test(s)).at(-1);
  const from = newest.indexOf("function public.is_jump_skill("), body = newest.slice(from, newest.indexOf("$$;", from));
  const listed = [...body.matchAll(/'([a-z0-9.-]+)'/g)].map((m) => m[1]);
  assert.ok(jumps.length > 10);
  assert.deepEqual([...listed].sort(), [...jumps].sort());
});

test("CI runs every SQL test file, the bug hunt's too", () => {
  const ci = readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8");
  for (const f of readdirSync(new URL("../supabase/tests/", import.meta.url))) assert.ok(ci.includes(`supabase/tests/${f}`), f);
  assert.match(read("supabase/checks/ready.sql"), /\(24, 'The bug hunt''s fixes \(0021\) are in'/);
});

test("0021: past level 20 the inbox promises nothing; a title change checks only what changes", () => {
  assert.match(SQL, /case when l\.level <= \(select max\(r\.level\) from public\.level_rewards r\) then 'See what it unlocks on the level road' else 'More rewards are coming' end/);
  assert.match(SQL, /p_colour is not null and p_colour is distinct from cur\.avatar_colour/);
  assert.match(SQL, /p_title is not null and p_title is distinct from cur\.title/);
});

test("0021 replaces functions only: no table or older function is dropped", () => {
  assert.doesNotMatch(SQL, /\bdrop\b/i);
  assert.doesNotMatch(SQL, /\balter table\b/i);
});

test("the kiss and cry names homework met and the session's own day's limit", () => {
  const k = read("public/js/game/kisscry.js");
  assert.match(k, /const hw = Math\.max\(0, Number\(s\.homework\) \|\| 0\);/);
  assert.match(k, /\$\{s\.today === false \? "That day's" : "Today's"\} limit is \$\{s\.cap \|\| p\.cap\} XP/);
});
