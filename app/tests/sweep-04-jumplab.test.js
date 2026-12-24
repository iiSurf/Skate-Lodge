/* Sweep 04: Jump Lab math, container reading, page copy. Tests named "BUG:" are expected to fail on the current code. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { countJump } from "../public/js/jump/turns.js";
import { timingFromMoov } from "../public/js/jump/container.js";
import { bestOfEach } from "../public/js/jump/best.js";

const O = { w: 1000, h: 1000, fps: 60 };
function jump({ total = 90, standTo = 0, a = 20, b = 50, turns = 2 } = {}) {
  const frames = [];
  for (let i = 0; i < total; i++) {
    const together = i >= standTo && i <= b, turning = i >= a && i <= b;
    const angle = turning ? (2 * Math.PI * turns * (i - a)) / (b - a) : 0;
    const p = Array.from({ length: 33 }, () => [0.5, 0.5, 1]);
    const half = 0.05 * Math.cos(angle);
    p[0] = [0.5, 0.3, 1]; p[11] = [0.5 - half, 0.4, 1]; p[12] = [0.5 + half, 0.4, 1];
    p[23] = [0.48, 0.55, 1]; p[24] = [0.52, 0.55, 1];
    p[27] = together ? [0.49, 0.8, 1] : [0.35, 0.8, 1]; p[28] = together ? [0.51, 0.8, 1] : [0.65, 0.8, 1];
    frames.push({ i, p });
  }
  return frames;
}

test("BUG: standing with feet together before takeoff is not counted as extra turns", () => {
  const r = countJump(jump({ standTo: 0, a: 25, b: 55 }), O);
  assert.ok(r);
  /* 4 half turns seen; the part turn before the first one can't be more than a half turn (the gap between two crossings). */
  assert.ok(r.turns <= r.halfTurns / 2 + 1, `4 half turns counted as ${r.turns.toFixed(2)} turns, range ${r.low} to ${r.high}`);
});

test("BUG: left and right shoulders swapping every frame is not a clear 19-turn jump", () => {
  const fl = [];
  for (let i = 0; i < 40; i++) {
    const p = Array.from({ length: 33 }, () => [0.5, 0.5, 1]), h = i % 2 ? 0.05 : -0.05;
    p[0] = [0.5, 0.3, 1]; p[11] = [0.5 - h, 0.4, 1]; p[12] = [0.5 + h, 0.4, 1];
    p[23] = [0.48, 0.55, 1]; p[24] = [0.52, 0.55, 1]; p[27] = [0.49, 0.8, 1]; p[28] = [0.51, 0.8, 1];
    fl.push({ i, p });
  }
  const r = countJump(fl, O);
  assert.ok(!r || !(r.clear && r.turns > 6), `reported ${r && r.turns} turns, clear=${r && r.clear}, ${r && r.turnsPerSecond} turns a second`);
});

const box = (type, ...parts) => { const body = Buffer.concat(parts); const h = Buffer.alloc(8); h.writeUInt32BE(8 + body.length, 0); h.write(type, 4, "latin1"); return Buffer.concat([h, body]); };
function moov(scale, entries) {
  const hdlr = Buffer.alloc(24); hdlr.write("vide", 8, "latin1");
  const mdhd = Buffer.alloc(24); mdhd.writeUInt32BE(scale, 12);
  const stts = Buffer.alloc(8 + entries.length * 8); stts.writeUInt32BE(entries.length, 4);
  entries.forEach(([c, d], k) => { stts.writeUInt32BE(c, 8 + k * 8); stts.writeUInt32BE(d, 12 + k * 8); });
  const b = box("trak", box("mdia", box("hdlr", hdlr), box("mdhd", mdhd), box("minf", box("stbl", box("stts", stts)))));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
}

test("BUG: a timing table claiming billions of frames a second is not believed", () => {
  const t = timingFromMoov(moov(4000000000, [[100, 1]]));
  assert.ok(t === null || t.fps <= 1000, `fps read as ${t && t.fps}`);
});

test("a hostile timing table with a tiny rate or zero counts gives no usable rate", () => {
  assert.ok(!timingFromMoov(moov(1, [[100, 4000000000]]))?.fps);
  assert.equal(timingFromMoov(moov(600, [[0, 10]])), null);
  assert.equal(timingFromMoov(moov(0, [[10, 10]])), null);
});

test("Jump Lab shows one step at a time, each named where it stands", () => {
  const html = readFileSync(new URL("../public/jumplab.html", import.meta.url), "utf8"), js = readFileSync(new URL("../public/js/jumplab.js", import.meta.url), "utf8"), css = readFileSync(new URL("../public/css/jumplab.css", import.meta.url), "utf8");
  for (const [id, view, name] of [["step-find", "find", "Find the jump"], ["step-who", "who", "Tap yourself"]]) {
    assert.match(html, new RegExp(`id="${id}" aria-label="${name}"`));
    assert.match(js, new RegExp(`${view}: "${name}"`));
    assert.ok(css.includes(`.jl-page:not([data-view="${view}"]) #${id}`), `${id} only shows on its own step`);
  }
});

test("the ghost is the landed, clear, closest jump, then the newest", () => {
  const pts = { frames: [[[0, 0, 1]]] };
  const mk = (id, outcome, clear, turns, savedAt) => ({ id, jump: "flip", level: 2, tried: 2, outcome, measured: { clear, turns }, points: pts, savedAt });
  const best = bestOfEach([mk(1, "fell", true, 2, "2026-12-01"), mk(2, "landed", false, 2, "2026-12-02"), mk(3, "landed", true, 3.5, "2026-12-01"), mk(4, "landed", true, 2.1, "2026-12-01")]);
  assert.deepEqual(best.map((j) => j.id), [4]);
});
