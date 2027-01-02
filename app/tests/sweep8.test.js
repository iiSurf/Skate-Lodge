/* The sweep of 2027-01-01: what a first visit fetches, and a few things that started over or were asked for twice. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { readyAt } from "../public/js/skill/pictures.js";
import { READY, START } from "../public/js/skill/ready.js";
import { DEFAULT } from "../public/js/skill/outfit.js";
import { lateBy } from "../public/js/celebrate/celebrate.js";
import { FIGURE_AT } from "../public/js/celebrate/card.js";

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");
const DIR = new URL("../public/img/you/", import.meta.url);

test("every ready picture is there, as small as a picture, and no old one is left behind", () => {
  const wanted = [...READY.map((id) => readyAt(id, DEFAULT)), ...START.map(([id, o]) => readyAt(id, o))].map((at) => at.replace("/img/you/", ""));
  assert.deepEqual(readdirSync(DIR).filter((f) => !f.startsWith(".")).sort(), [...wanted].sort(), "run node design/you/draw.mjs after the skater's look, the clothes or the lists change");
  for (const f of wanted) {
    const b = readFileSync(new URL(f, DIR));
    assert.equal(b.toString("latin1", 0, 4) + b.toString("latin1", 8, 12), "RIFFWEBP", f);
    assert.ok(statSync(new URL(f, DIR)).size < 40000, f);
  }
});

test("a ready picture never stands in for other clothes, another pose, or a stuffed animal in the hand", () => {
  assert.equal(readyAt("night-stand", { ...DEFAULT, jacket: "#123456" }), null);
  assert.equal(readyAt("a-pose-nobody-drew", DEFAULT), null);
  assert.equal(readyAt(START[0][0], DEFAULT), null);
  assert.equal(readyAt(START[0][0], START[1][1]), null);
});

test("phones don't fetch the ready pictures ahead of time", () => {
  assert.doesNotMatch(read("sw.js"), /img\/you\//);
});

test("the first landed card goes on from where it is when your skater takes a while to draw", () => {
  assert.equal(lateBy(0), 0);
  assert.equal(lateBy(FIGURE_AT), 0);
  assert.equal(lateBy(FIGURE_AT + 1500), 1500);
  const js = read("js/celebrate/celebrate.js");
  assert.match(js, /current\.late = lateBy\(performance\.now\(\) - start\)/);
  assert.match(js, /frameAt\(t - current\.late\)/);
  assert.match(js, /out: true, H: current\.outH, late: 0/, "the one to keep starts with them in it");
});

test("My Ice on a phone shows starred ice that left the calendar, with no rinks chosen", () => {
  const js = read("js/week.js"), at = js.slice(js.indexOf("function renderPhone("));
  assert.match(at, /started = mine && !state\.chosen\.size && !shown\.length && /);
  assert.ok(at.indexOf("const shown = all.filter(wanted)") < at.indexOf("started = mine"));
});

test("Account asks for your coaches once", () => {
  assert.doesNotMatch(read("js/account/coaches.js"), /setTimeout\(draw/);
  assert.equal(read("js/account.js").match(/\bdrawCoaches\(\)/g).length, 1);
});
