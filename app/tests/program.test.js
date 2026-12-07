import test from "node:test";
import assert from "node:assert/strict";
import * as P from "../public/js/program/plan.js";

let n = 0;
const id = () => `id-${++n}`;
/* A path straight down the long axis of the rink, 20 to 180. */
const line = [[20, 50], [100, 50], [180, 50]];

test("programs are cleaned on every read: bad fields, repeats and too many are dropped", () => {
  const got = P.cleanPrograms([
    { id: "a", name: "  Winter\n Lights ", kind: "nope", lengthSec: 5000, path: [[1, 2], [3, "x"], [500, -4]], elements: [{ id: "e1", name: "Salchow", codes: ["1S", "9Q"], x: 10, y: 10, at: 12.4 }, { id: "e1", name: "again" }, { id: "bad id!", name: "x" }] },
    { id: "a", name: "repeat" },
    { id: "<script>" },
    "junk",
  ]);
  assert.equal(got.length, 1);
  const p = got[0];
  assert.equal(p.name, "Winter Lights");
  assert.equal(p.kind, "free");
  assert.equal(p.lengthSec, P.LIMITS.lengthMax);
  assert.deepEqual(p.path, [[1, 2], [200, 0]]);
  assert.equal(p.elements.length, 1);
  assert.deepEqual(p.elements[0].codes, ["1S"]);
  assert.equal(p.elements[0].at, 12);
  assert.equal(p.elements[0].type, "jump");
  assert.equal(P.cleanPrograms("nope").length, 0);
});

test("base values come from the ISU 2026-27 table, sum for a combination, and unknown elements count as none", () => {
  assert.equal(P.SOV["1S"].base, 0.4);
  assert.equal(P.SOV["1A"].base, 1.1);
  assert.equal(P.SOV["USpB"].base, 1.2);
  assert.equal(P.SOV["StSqB"].base, 1.6);
  let p = P.newProgram({ kind: "free", lengthSec: 100 }, id);
  p = P.addElement(p, { name: "Salchow + toe loop", type: "jump", codes: ["1S", "1T"] }, id);
  p = P.addElement(p, { name: "Waltz jump", type: "jump" }, id);
  p = P.addElement(p, { type: "spin", codes: ["USpB"] }, id);
  assert.equal(P.baseOf(p.elements[0]), 0.8);
  assert.equal(P.baseOf(p.elements[1]), null);
  assert.equal(p.elements[2].name, "Upright spin");
  assert.deepEqual(P.baseTotal(p), { total: 2, matched: 2, count: 3 });
  assert.equal(P.fmtBase(null), "–");
});

test("only plain matches from our skill list get a code; waltz jumps and half jumps don't", () => {
  assert.deepEqual(P.SKILL_CODES["free-skate-2.salchow"], ["1S"]);
  assert.equal(P.SKILL_CODES["pre-free-skate.waltz-jump"], undefined);
  assert.equal(P.SKILL_CODES["free-skate-1.half-flip"], undefined);
  for (const codes of Object.values(P.SKILL_CODES)) for (const c of codes) assert.ok(P.SOV[c], c);
});

test("times read as m:ss or seconds, and print as m:ss", () => {
  assert.equal(P.parseTime("1:40"), 100);
  assert.equal(P.parseTime("1.05"), 65);
  assert.equal(P.parseTime("75"), 75);
  assert.equal(P.parseTime("1:75"), null);
  assert.equal(P.parseTime("abc"), null);
  assert.equal(P.parseTime("20:00"), null);
  assert.equal(P.fmtTime(100), "1:40");
  assert.equal(P.fmtTime(5), "0:05");
});

test("a drawn path is simplified, and elements snap onto it when tapped close", () => {
  const drawn = Array.from({ length: 50 }, (_, i) => [20 + i * 3, 50 + (i % 2) * 0.2]);
  let p = P.setPath(P.newProgram({}, id), drawn);
  assert.ok(p.path.length < 10);
  p = { ...p, path: line };
  p = P.addElement(p, { name: "Loop", codes: ["1Lo"] }, id);
  const e = p.elements[0];
  p = P.placeElement(p, e.id, 60, 55);
  assert.deepEqual([p.elements[0].x, p.elements[0].y], [60, 50]);
  p = P.placeElement(p, e.id, 60, 90);
  assert.deepEqual([p.elements[0].x, p.elements[0].y], [60, 90]);
  assert.equal(P.alongOf(p, p.elements[0]), null);
  assert.ok(P.smoothD(line).startsWith("M20,50 C"));
  assert.equal(P.arrows(line).length, 8);
});

test("elements are put in skating order and given suggested times from the path", () => {
  let p = { ...P.newProgram({ lengthSec: 100 }, id), path: line };
  p = P.addElement(p, { name: "B", x: 140, y: 50 }, id);
  p = P.addElement(p, { name: "A", x: 40, y: 50 }, id);
  p = P.addElement(p, { name: "C" }, id);
  assert.deepEqual(P.ordered(p).map((e) => e.name), ["A", "B", "C"]);
  const t = P.timeOf(p, p.elements[1]);
  assert.equal(t.suggested, true);
  assert.equal(t.at, Math.round(0.125 * 96));
  assert.equal(P.timeOf(p, p.elements[2]).at, null);
});

test("overlaps and elements past the end are found", () => {
  let p = P.newProgram({ lengthSec: 60 }, id);
  p = P.addElement(p, { name: "Steps", type: "steps", at: 30 }, id);
  p = P.addElement(p, { name: "Salchow", type: "jump", at: 45 }, id);
  p = P.addElement(p, { name: "Spin", type: "spin", at: 56 }, id);
  const o = P.overlaps(p);
  assert.equal(o.length, 1);
  assert.equal(o[0].by, 5);
  assert.equal(o[0].freeAt, 50);
  assert.deepEqual(P.pastEnd(p).map((e) => e.name), ["Spin"]);
});

test("watching follows the path in time, and names the element being done", () => {
  let p = { ...P.newProgram({ lengthSec: 100 }, id), path: line };
  p = P.addElement(p, { name: "Mid", type: "jump", x: 100, y: 50, at: 80 }, id);
  const w = P.watchAt(p, 40);
  assert.ok(Math.abs(w.x - 60) < 0.01);
  assert.equal(w.now, null);
  assert.equal(P.watchAt(p, 81).now.name, "Mid");
  assert.ok(Math.abs(P.watchAt(p, 100).x - 180) < 0.01);
  assert.equal(P.watchAt({ ...p, path: [] }, 10), null);
});

test("the music's shape is loudness in pieces from 0 to 1", () => {
  const samples = new Float32Array(3200).map((_, i) => (i < 1600 ? 0.1 : -0.5));
  const peaks = P.peaksOf(samples, 4);
  assert.deepEqual(peaks, [0.2, 0.2, 1, 1]);
  assert.deepEqual(P.peaksOf(null), []);
});

test("drawing again changes the path instead of throwing it away", () => {
  const path = [[20, 50], [100, 50], [180, 50]];
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.5;
  // from the end: carried on
  let r = P.editPath(path, [[182, 50], [190, 70], [150, 90]]);
  assert.equal(r.how, "extend");
  assert.deepEqual(r.path.slice(0, 3), path);
  assert.ok(near(r.path[r.path.length - 1], [150, 90]));
  // from the path back onto it: only that part changes
  r = P.editPath(path, [[60, 51], [80, 20], [120, 20], [140, 49]]);
  assert.equal(r.how, "part");
  assert.deepEqual(r.path[0], [20, 50]);
  assert.deepEqual(r.path[r.path.length - 1], [180, 50]);
  assert.ok(r.path.some((q) => q[1] === 20));
  // drawn the other way round, the part still goes in skating order
  const back = P.editPath(path, [[140, 49], [120, 20], [80, 20], [60, 51]]);
  assert.equal(back.how, "part");
  assert.deepEqual(back.path[1], [60, 50]);
  // from the middle and off the path: a new ending from there
  r = P.editPath(path, [[100, 52], [120, 90], [160, 95]]);
  assert.equal(r.how, "ending");
  assert.deepEqual(r.path[0], [20, 50]);
  assert.ok(near(r.path[r.path.length - 1], [160, 95]));
  // ending at the start: a new beginning
  r = P.editPath(path, [[10, 90], [15, 60], [21, 50]]);
  assert.equal(r.how, "start");
  assert.deepEqual(r.path[r.path.length - 1], [180, 50]);
  assert.ok(near(r.path[0], [10, 90]));
  // away from the path: nothing is lost
  r = P.editPath(path, [[60, 90], [120, 95]]);
  assert.equal(r.how, "away");
  assert.equal(r.path, path);
  // no path yet: a new one
  assert.equal(P.editPath([], [[10, 10], [50, 50]]).how, "new");
});

test("a path point can be dragged to bend the path", () => {
  const path = [[20, 50], [100, 50], [180, 50]];
  assert.deepEqual(P.movePoint(path, 1, 100, 20)[1], [100, 20]);
  assert.equal(P.movePoint(path, 7, 1, 1), path);
});
