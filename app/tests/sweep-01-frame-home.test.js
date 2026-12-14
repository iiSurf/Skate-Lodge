/* Sweep 01: the frame, Home, themes, page shell. Tests named "BUG:" are expected to fail until fixed. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { noteOfDay, notesForToday } from "../public/js/home/logic.js";
import { WORDS } from "../public/js/words.js";
import { pageForPath, activeTab, readFavs, DEFAULT_FAVS, PAGES } from "../public/js/frame/pages.js";

const PUB = new URL("../public/", import.meta.url);
const read = (p) => readFileSync(new URL(p, PUB), "utf8");

/* Overruled by the owner, 2026-12-13 (ROADMAP Decided): the note of the day "Changes after a session". The shown-up notes
   wait for a session logged today (home.test.js), so on some days the note changes once one is logged; without a new
   session it stays the same all day. This checks that decision in place of the sweep's "never changes". */
test("the note of the day stays the same until a session is logged, and may change after one (the owner, 2026-12-13)", () => {
  const lines = WORDS.any.lines;
  let changed = 0;
  for (let d = 1; d <= 28; d++) {
    const day = `2026-12-${String(d).padStart(2, "0")}`;
    const before = noteOfDay(day, notesForToday(lines, false));
    const after = noteOfDay(day, notesForToday(lines, true));
    assert.equal(before, noteOfDay(day, notesForToday(lines, false)), `${day}: the same note all day before a session`);
    assert.equal(after, noteOfDay(day, notesForToday(lines, true)), `${day}: the same note all day after one`);
    if (before !== after) changed++;
  }
  assert.ok(changed > 0, "no day's note changes once a session is logged, against the owner's \"Changes after a session\"");
});

test("BUG: a skater can choose their four favourites (BUILD.md redesign slice 3: 'choosing your four'); nothing writes skatelodge.menu.v1", { todo: "waits for an approved drawing of the picker (ROADMAP)" }, () => {
  const writers = [];
  const walk = (dir) => {
    for (const d of readdirSync(new URL(dir, PUB), { withFileTypes: true })) {
      if (d.isDirectory()) walk(`${dir}${d.name}/`);
      else if (d.name.endsWith(".js")) {
        const src = read(`${dir}${d.name}`);
        if (/setItem\(\s*(FAVS_KEY|"skatelodge\.menu\.v1")/.test(src)) writers.push(`${dir}${d.name}`);
      }
    }
  };
  walk("js/");
  assert.ok(writers.length > 0, "no code stores a chosen set of four");
});

test("every URL form of a page lights the same tab", () => {
  for (const p of PAGES) {
    for (const form of [p.path, p.path + "/", p.path + ".html", p.path + "?x=1", p.path + "#a"]) {
      if (p.path === "/") continue;
      assert.equal(pageForPath(form), p.id, form);
    }
  }
  assert.equal(pageForPath("/index.html"), "ice");
  assert.equal(pageForPath("/practice#log"), "practice");
  assert.equal(activeTab("/coach", DEFAULT_FAVS), "all");
});

test("odd stored favourites give the default four", () => {
  for (const raw of ["null", "5", '"home"', "{}", "[", '["home","home","home","home"]', '["__proto__","constructor","home","ice"]']) {
    assert.deepEqual(readFavs(raw), DEFAULT_FAVS, raw);
  }
});

test("every All-sheet page has a published file", () => {
  for (const p of PAGES) assert.ok(read(p.path === "/" ? "index.html" : `${p.path.slice(1)}.html`).length > 0, p.path);
});

test("look.js and the picker agree on the themes", () => {
  const a = read("js/look.js").match(/var THEMES = \[([^\]]*)\]/)[1];
  const b = read("js/account/look.js").match(/const BAR = \{([^}]*)\}/)[1];
  const names = (s) => [...s.matchAll(/"?([a-z]+)"?\s*(?:,|:|$)/g)].map((m) => m[1]).filter((n) => !/^[0-9a-f]{6}$/.test(n));
  assert.deepEqual(new Set(a.match(/"([a-z]+)"/g)), new Set(b.match(/\b([a-z]+):/g).map((x) => `"${x.slice(0, -1)}"`)));
  void names;
});
