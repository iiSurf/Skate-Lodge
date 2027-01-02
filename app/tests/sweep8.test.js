/* The sweep of 2027-01-01: what a first visit fetches, and a few things that started over or were asked for twice. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { readyAt } from "../public/js/skill/pictures.js";
import { READY, START } from "../public/js/skill/ready.js";
import { DEFAULT } from "../public/js/skill/outfit.js";
import { lateBy } from "../public/js/celebrate/celebrate.js";
import { FIGURE_AT } from "../public/js/celebrate/card.js";
import { iceOn, dayStrip } from "../public/js/myice.js";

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

test("My Ice on a computer or an iPad held sideways shows starred ice too, with no rinks chosen", () => {
  const S = (rinkId, date, more = {}) => ({ rinkId, kind: "freestyle", date, start: "18:00", end: "19:00", ...more });
  const gone = S("brem", "2027-01-04", { cancelled: true, offCalendar: true }), on = S("brem", "2027-01-05"), other = S("kent", "2027-01-05");
  const all = [gone, on, other], starred = (s) => s === gone || s === on, none = new Set();
  assert.deepEqual(iceOn(all, none, "2027-01-04", starred), [gone]);
  assert.deepEqual(iceOn(all, none, "2027-01-05", starred), [on]);
  assert.deepEqual(iceOn(all, none, "2027-01-05"), []);
  assert.deepEqual(iceOn(all, new Set(["brem|freestyle"]), "2027-01-05", starred), [on], "chosen and starred is shown once");
  assert.deepEqual(dayStrip(all, none, "2027-01-04", starred).slice(0, 2).map((d) => d.count), [0, 1]);
  const js = read("js/week.js"), mine = js.slice(js.indexOf("function renderMine("), js.indexOf("function renderPhone("));
  assert.match(mine, /const some = state\.chosen\.size > 0 \|\| strip\.some/);
  assert.equal(mine.match(/iceOn\(all, state\.chosen, [\w.]+, starred\)/g).length, mine.match(/iceOn\(/g).length);
});

test("the search button goes after the bell, whichever came first", () => {
  assert.match(read("js/frame/side.js"), /bell \? bell\.after\(b\) : acts\.prepend\(b\)/);
});

test("the side menu uses the chats Messages just asked for, and Messages always asks again", async () => {
  const { askOnce } = await import("../public/js/frame/side.js");
  let asked = 0;
  const ask = async () => ({ on: true, n: ++asked });
  assert.equal((await askOnce("chats-test", ask, { ms: 0 })).n, 1);
  assert.equal((await askOnce("chats-test", ask)).n, 1, "the menu");
  assert.equal((await askOnce("chats-test", ask, { ms: 0 })).n, 2, "Messages, opened again");
  const back = Date.now() - 3600000;
  assert.equal((await askOnce("chats-test", ask, { ms: 0, now: back })).n, 3, "the clock was put back an hour");
  assert.equal((await askOnce("chats-test", ask, { now: back + 1000 })).n, 3);
  assert.match(read("js/messages.js"), /askOnce\("chats", \(\) => gameCall\("my_chats"\), \{ ms: 0 \}\)/);
});
