/* The wardrobe (the owner, 2026-12-22): one list of sets on the page and in the database, and what gets onto a skater.
   The database's own checks are in supabase/tests/wardrobe.sql. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SETS, setOf, inSet } from "../public/js/skill/setlist.js";
import { dressedAs, myOutfit, localWorn, knowsWorn, saveWorn, DEFAULT, clean } from "../public/js/skill/outfit.js";
import { ROAD, LAST_REWARD, REWARDS } from "../public/js/game/rewards.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const SQL = read("supabase/migrations/0053_wardrobe.sql");

test("the page and the database have the same ten sets and levels", () => {
  assert.equal(SETS.length, 10);
  assert.deepEqual([...SQL.matchAll(/when '([a-z-]+)' then (\d+)/g)].map((m) => [m[1], +m[2]]), SETS.map((s) => [s.id, s.level]));
  assert.ok(SQL.includes(`check (wearing in (${SETS.map((s) => `'${s.id}'`).join(", ")}))`));
  const prints = read("public/js/skill/prints.js");
  for (const s of SETS) assert.ok(prints.includes(`  "${s.id}": {`), s.id);
});

test("the University's own marks stay out", () => {
  assert.doesNotMatch(read("public/js/skill/prints.js").replace(/\/\*[\s\S]*?\*\//g, ""), /husk|washington/i);
});

test("only known sets and colours reach a skater", () => {
  assert.equal(dressedAs(null, null), null);
  assert.equal(dressedAs({ jacket: "red" }, "nope"), null);
  assert.deepEqual(dressedAs(null, "sakura"), { ...DEFAULT, set: "sakura" });
  const o = inSet(dressedAs(DEFAULT, "signature"));
  assert.deepEqual([o.jacket, o.pants, o.toque], [setOf("signature").top, setOf("signature").legs, DEFAULT.toque]);
  assert.equal(setOf("__proto__"), null);
  assert.equal(inSet(DEFAULT), DEFAULT);
});

test("the outfit that is saved never carries the set, and an old database offers none", async () => {
  const m = await myOutfit(async () => ({ outfit: DEFAULT, name: null, wearing: "archive" }));
  assert.ok(clean(m.outfit));
  assert.deepEqual([m.worn.set, m.wearing, m.canWear], ["archive", "archive", true]);
  const old = await myOutfit(async () => ({ outfit: DEFAULT, name: null }));
  assert.deepEqual([old.wearing, old.canWear, old.worn.set], [null, false, undefined]);
});

test("the level road shows every set and every other reward, in order", () => {
  assert.equal(ROAD.length, REWARDS.length + SETS.length);
  assert.ok(ROAD.every((r, i) => !i || ROAD[i - 1].level <= r.level));
  assert.equal(LAST_REWARD, 50);
});

test("a set kept on the phone shows only for the account that wears it (separate review, 2026-12-22)", async () => {
  const kept = new Map(), before = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: new Proxy({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) }, { ownKeys: () => [...kept.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }) });
  try {
    kept.set("skatelodge.wearing.v1", "sakura|somebody-else");
    assert.equal(localWorn().set, undefined);
    kept.set("skatelodge.wearing.v1", "sakura");
    assert.equal(localWorn().set, undefined);
    saveWorn("sakura"); // nobody signed in: nothing is kept
    assert.equal(kept.has("skatelodge.wearing.v1"), false);
    assert.equal(knowsWorn(), true, "nobody signed in: there's no account to ask");
    kept.set("sb-test-auth-token", JSON.stringify({ user: { id: "moss" } }));
    assert.equal(knowsWorn(), false, "a new phone hasn't heard what the account wears, so the pictures ask once");
    saveWorn("sakura");
    assert.equal(knowsWorn(), true);
    assert.equal(kept.get("skatelodge.wearing.v1"), "sakura|moss");
    assert.equal(localWorn().set, "sakura", "their own account sees it, with no signal too");
    kept.delete("sb-test-auth-token"); // a plain sign-out
    assert.equal(localWorn().set, undefined);
  } finally {
    if (before) Object.defineProperty(globalThis, "localStorage", before);
    else delete globalThis.localStorage;
  }
  assert.match(read("public/js/account/sync.js"), /"skatelodge\.wearing\.v1"/);
});

test("the review's fixes stay: loose cloth follows the pose, closed pictures rest, starting fresh is waited for", () => {
  assert.match(read("public/js/skill/prints.js"), /transformed \+= normal \* float/);
  assert.match(read("public/js/skill/view.js"), /!document\.hidden && canvas\.clientWidth/);
  assert.match(SQL, /pg_advisory_xact_lock_shared\(hashtextextended\('start_fresh:' \|\| me::text, 0\)\)/);
  /* What's saved is what was on when Wear it was tapped, not what's tried on while it saves (2026-12-24). */
  assert.match(read("public/js/wardrobe.js"), /const want = \{ outfit: clean\(now\.outfit\), set: now\.set, toy: now\.toy \};/);
  assert.match(read("public/js/wardrobe.js"), /saved = \{ \.\.\.saved, set: want\.set \}/);
});

test("a locked set shows in its own colors with a lock on it, never as a gray ghost (the owner, 2026-12-24)", () => {
  const css = readFileSync(new URL("../public/css/wardrobe.css", import.meta.url), "utf8"), js = readFileSync(new URL("../public/js/wardrobe.js", import.meta.url), "utf8");
  assert.doesNotMatch(css, /is-locked[^{]*\{[^}]*(grayscale|opacity)/);
  assert.match(js, /if \(no\) t\.b\.append\(lockMark\(\)\)/);
});

test("marking a club as checked asks about its outfits on the spot, since the app never goes by a club's name", () => {
  const js = readFileSync(new URL("../public/js/review.js", import.meta.url), "utf8");
  assert.match(js, /call === "owner_check_club" && on && !c\.all_sets\) await askSets\(b, c\)/);
  assert.match(js, /if \(yes && r\?\.ok\) await askSets\(b, c\)/);
  assert.match(js, /async function askSets\(opener, c\) \{\s*if \(!\(await askFirst\([^;]*\)\)\) return;\s*const r = await gameCall\("owner_club_sets", \{ p_club: c\.id, p_on: true \}\)/);
});
