/* Starred shops, the kept small pictures, and pages that reach the account (2026-12-26). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { cleanStars, withStar, starredFirst, STARS_KEY } from "../public/js/shops/stars.js";
import { faceKey, tooMany, AT, FACES } from "../public/js/pond/faces.js";
import { PHONE_KEYS, PICTURES } from "../public/js/account/clear.js";
import { OPENED } from "../public/js/frame/opened.js";
import { wholeYears } from "../public/js/util.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("stars: only shops' own ids, once each, the newest kept past 100", () => {
  assert.deepEqual(cleanStars(["l-kent", "l-kent", "s-12", "my words", 7, null, "__proto__"]), ["l-kent", "s-12"]);
  assert.deepEqual(cleanStars({}), []);
  assert.deepEqual(withStar(["l-a"], "l-b", true), ["l-b", "l-a"]);
  assert.deepEqual(withStar(["l-b", "l-a"], "l-b", false), ["l-a"]);
  const full = Array.from({ length: 100 }, (_, i) => `s-${i}`), more = withStar(full, "l-new", true);
  assert.equal(more.length, 100);
  assert.equal(more[0], "l-new");
  assert.ok(PHONE_KEYS.includes(STARS_KEY));
});

test("starred shops sit on top: a far one too under Near me, only those that do it under Sharpening", () => {
  const near = { id: "l-near" }, mid = { id: "l-mid" }, far = { id: "l-far" }, all = [near, mid, far], ids = (l) => l.map((s) => s.id);
  assert.deepEqual(ids(starredFirst(all, [near, mid], ["l-far", "l-mid"], "near")), ["l-mid", "l-far", "l-near"]);
  assert.deepEqual(ids(starredFirst(all, [near, mid], ["l-far"], "sharpening")), ["l-near", "l-mid"]);
  assert.deepEqual(ids(starredFirst(all, all, ["l-gone"], "all")), ["l-near", "l-mid", "l-far"]);
});

test("every page that counts toward Explore can reach the account", () => {
  const file = { "/": "index" };
  for (const [id, , path] of OPENED) assert.match(read(`public/${file[path] || path.slice(1)}.html`), /\/vendor\/supabase-js-[^"]+\/supabase\.js" defer/, id);
});

test("a small picture is kept by what's worn, whatever order it comes in, and never by who wears it", () => {
  const a = faceKey({ skin: "#111111", look: { hair: "bun", stand: "wave" }, toy: "octopus" }, "head"), b = faceKey({ look: { hair: "bun", stand: "cheer" }, skin: "#111111" }, "head");
  assert.equal(a, b);
  assert.notEqual(a, faceKey({ skin: "#111111", look: { hair: "bob" } }, "head"));
  assert.notEqual(a, faceKey({ skin: "#111111", look: { hair: "bun" } }, "near"));
  assert.match(read("public/js/pond/faces.js"), new RegExp(`STORE = "${PICTURES}"`), "cleared with the skater's own pictures");
});

test("kept small pictures: the old ones and the oldest go, nobody else's are touched", () => {
  const now = Array.from({ length: 243 }, (_, i) => `${AT}${FACES}/head/${i}`);
  assert.deepEqual(tooMany(["/skater-pictures/a/b-6", `${AT}0/head/x`, ...now]), [`${AT}0/head/x`, ...now.slice(0, 3)]);
});

test("every 3-D surface skips the library's slow check", () => {
  const walk = (d) => readdirSync(new URL(`../${d}/`, import.meta.url), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(`${d}/${f.name}`) : [`${d}/${f.name}`]));
  for (const f of walk("public/js").filter((f) => f.endsWith(".js"))) assert.doesNotMatch(read(f), /(?<!quick\()new THREE\.WebGLRenderer\(/, f);
});

test("a club's season stays on one line", () => {
  assert.equal(wholeYears("UW Figure Skating Team 26-27"), "UW Figure Skating Team 26\u201127");
  assert.equal(wholeYears("Sno-King"), "Sno-King");
});

test("Programs: a change made just after a sync brought another device's down keeps both (the separate review, 2026-12-26)", async () => {
  const P = await import("../public/js/program/plan.js"), { later } = await import("../public/js/account/stamps.js");
  const src = read("public/js/programs.js"), part = src.slice(src.indexOf("/* ---------- storage"), src.indexOf("/* How each skill has gone"));
  let n = 0, full = false, kept = null;
  const id = () => `i${++n}`, KEY = "skatelodge.programs.v1", write = (list) => (kept = JSON.stringify({ schema: 1, programs: list })), names = () => JSON.parse(kept).programs[0].elements.map((e) => e.name);
  const localStorage = { getItem: () => kept, setItem: (_, t) => { if (full) throw new Error("full"); kept = t; } };
  const one = P.cleanProgram({ ...P.newProgram({ name: "Free", kind: "free", lengthSec: 100 }, id), updated: "2026-12-20T10:00:00.000Z" });
  write([one]);
  const state = { list: [], cur: one.id, undo: [], msg: "" };
  const page = new Function("P", "later", "KEY", "localStorage", "state", "syncSoon", `${part}; return { load, change, cur };`)(P, later, KEY, localStorage, state, () => {});
  state.list = page.load();
  write([P.cleanProgram({ ...P.addElement(one, { name: "Axel", type: "jump" }, id), updated: "2026-12-21T10:00:00.000Z" })]);
  page.change(P.addElement(page.cur(), { name: "Spiral", type: "move" }, id));
  assert.deepEqual(names(), ["Axel", "Spiral"]);
  /* Out of room: the change stays on the page, and the next one still has it. */
  full = true;
  page.change(P.addElement(page.cur(), { name: "Lunge", type: "move" }, id));
  assert.match(state.msg, /out of room/);
  full = false;
  page.change(P.addElement(page.cur(), { name: "Bow", type: "move" }, id));
  assert.deepEqual(names(), ["Axel", "Spiral", "Lunge", "Bow"]);
  assert.match(src, /return Boolean\(state\.playing \|\| holding \|\|/, "and a sync never draws the page again under a moving finger");
});
