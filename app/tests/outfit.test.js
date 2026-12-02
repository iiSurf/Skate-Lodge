/* The outfit editor: the page's colour sets are exactly the database's (0016_outfit.sql), and the page's own check
   lets through only an outfit the database would take. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SET, SKIN, HAIR, PIECES, NAMES, DEFAULT, clean, nameOf } from "../public/js/skill/outfit.js";

const SQL = readFileSync(new URL("../supabase/migrations/0016_outfit.sql", import.meta.url), "utf8");
const lists = [...SQL.matchAll(/any \(array\[([^\]]+)\]\)/g)].map((m) => m[1].match(/'(#[0-9a-f]{6})'/g).map((x) => x.slice(1, -1)));

test("the page's colours are the database's", () => {
  assert.deepEqual(lists, [SET, SKIN, HAIR]);
  assert.equal(SET.length, 16);
  assert.equal(SKIN.length, 8);
  assert.equal(HAIR.length, 8);
  for (const l of [SET, SKIN, HAIR]) assert.equal(new Set(l).size, l.length, "no colour twice");
  assert.deepEqual(NAMES.set.length, 16);
  assert.deepEqual([NAMES.skin.length, NAMES.hair.length], [8, 8]);
  const keys = SQL.match(/= array\[('gloves'[^\]]+)\]/)[1].match(/'([a-z]+)'/g).map((x) => x.slice(1, -1));
  assert.deepEqual(keys, PIECES.map(([k]) => k).sort(), "the same seven pieces");
});

test("only whole outfits from the sets pass", () => {
  assert.deepEqual(clean(DEFAULT), DEFAULT, "the lodge's own colours are from the sets");
  const me = { toque: "#1f7a4f", jacket: "#f4f4f0", pants: "#c8402f", gloves: "#7b4fc8", skates: "#1b1d22", skin: "#c08a63", hair: "#3b2a20" };
  assert.deepEqual(clean(me), me, "the owner's example");
  for (const bad of [null, "x", [], { ...me, jacket: "#123456" }, { ...me, skin: "#1f7a4f" }, { ...me, hair: "#7b4fc8" },
    { ...me, note: "hi" }, { ...me, toque: ["#1f7a4f"] }, { ...me, toque: "#1F7A4F" }, (({ gloves, ...rest }) => rest)(me)]) {
    assert.equal(clean(bad), null, JSON.stringify(bad));
  }
  assert.equal(nameOf("jacket", "#f4f4f0"), "white");
  assert.equal(nameOf("hair", "#1e1611"), "black");
});
