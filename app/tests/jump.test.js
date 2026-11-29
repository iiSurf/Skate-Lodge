/* Jump Lab's pure parts: the turn counter, the frame-rate checks, and the tracking window. The browser-only parts (the tracker,
   the history store, the page) are checked by hand in a browser; see LOG.md. */

import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { countJump, halfTurns, rowsFrom, skaterShare, turnsText } from "../public/js/jump/turns.js";
import { rateFromTimes, frameRateVerdict, trackWindow } from "../public/js/jump/clip.js";

/* A made-up skater, seen from the side in a square picture: standing with feet apart, then from frame `a` to `b` in the air
   with feet together, turning `turns` times. */
function madeUpJump({ total = 80, a = 20, b = 50, turns = 2 } = {}) {
  const frames = [];
  for (let i = 0; i < total; i++) {
    const air = i >= a && i <= b, angle = air ? (2 * Math.PI * turns * (i - a)) / (b - a) : 0;
    const p = Array.from({ length: 33 }, () => [0.5, 0.5, 1]);
    const half = 0.05 * Math.cos(angle);
    p[0] = [0.5, 0.3, 1];
    p[11] = [0.5 - half, 0.4, 1];
    p[12] = [0.5 + half, 0.4, 1];
    p[23] = [0.48, 0.55, 1];
    p[24] = [0.52, 0.55, 1];
    p[27] = air ? [0.49, 0.8, 1] : [0.35, 0.8, 1];
    p[28] = air ? [0.51, 0.8, 1] : [0.65, 0.8, 1];
    frames.push({ i, p });
  }
  return frames;
}

test("a made-up double is counted as two turns, and shown as a range around it", () => {
  const r = countJump(madeUpJump({ turns: 2 }), { w: 1000, h: 1000, fps: 60 });
  assert.ok(r, "a jump is found");
  assert.ok(Math.abs(r.turns - 2) < 0.05, `counted ${r.turns}`);
  assert.equal(r.halfTurns, 4);
  assert.ok(r.low <= 2 && r.high >= 2, `range ${r.low} to ${r.high}`);
  assert.ok(r.high - 2 >= 2 - r.low, "the range leans high, because the tests counted too few more often");
});

test("a made-up single and triple are counted too", () => {
  for (const turns of [1, 3]) {
    const r = countJump(madeUpJump({ turns, b: 20 + 15 * turns }), { w: 1000, h: 1000, fps: 60 });
    assert.ok(Math.abs(r.turns - turns) < 0.1, `${turns}: counted ${r.turns}`);
  }
});

test("no jump is found when the skater only stands, or when there are too few frames", () => {
  assert.equal(countJump(madeUpJump({ turns: 0 }), { w: 1000, h: 1000, fps: 60 }), null);
  assert.equal(countJump(madeUpJump().slice(0, 5), { w: 1000, h: 1000, fps: 60 }), null);
  assert.equal(countJump([], { w: 1000, h: 1000, fps: 60 }), null);
});

test("frames with no body found are skipped, not counted as turns", () => {
  const frames = madeUpJump({ turns: 2 }).map((f, k) => (k % 7 === 3 ? { i: f.i, p: null } : f));
  const r = countJump(frames, { w: 1000, h: 1000, fps: 60 });
  assert.ok(r && Math.abs(r.turns - 2) < 0.3, `counted ${r && r.turns}`);
});

test("a wobble near edge on is not counted as a half turn", () => {
  const rows = [0.5, 0.15, -0.1, 0.12, 0.6, 0.5].map((shW, i) => ({ i, shW }));
  assert.equal(halfTurns(rows).length, 0);
});

test("the skater's size in the picture is the middle of the frames", () => {
  const share = skaterShare(madeUpJump(), { w: 1000, h: 1000 });
  assert.ok(Math.abs(share - 0.5) < 0.01, `share ${share}`);
  assert.equal(rowsFrom([{ i: 0, p: null }], 1).length, 0);
});

test("turns are written with a half sign", () => {
  assert.equal(turnsText(2), "2");
  assert.equal(turnsText(2.5), "2½");
  assert.equal(turnsText(0.5), "½");
  assert.equal(turnsText(3.5), "3½");
});

test("the frame rate is the middle gap between frames, so one late frame doesn't change it", () => {
  const t60 = Array.from({ length: 30 }, (_, k) => k / 60);
  t60[12] += 0.03;
  assert.equal(Math.round(rateFromTimes(t60)), 60);
  assert.equal(Math.round(rateFromTimes(Array.from({ length: 30 }, (_, k) => k / 30))), 30);
  assert.equal(rateFromTimes([0, 0.1]), null, "too few frames to tell");
});

test("under 60 frames a second is rough, with a reason", () => {
  assert.equal(frameRateVerdict(59.94).ok, true);
  assert.equal(frameRateVerdict(30).rough, true);
  assert.match(frameRateVerdict(30).text, /needs 60/);
  assert.equal(frameRateVerdict(null).rough, true);
});

test("the tracking window is at most 8 seconds and never past the end", () => {
  assert.deepEqual(trackWindow(1, 20, 60), { from: 60, to: 540, seconds: 8 });
  assert.deepEqual(trackWindow(3, 5, 60), { from: 180, to: 300, seconds: 2 });
  assert.equal(trackWindow(-1, 5, 60).from, 0);
});

/* The app's counter must give the same answers as the Jump Lab test did on the nine clips with a known answer
   (ROADMAP.md, third round). Uses the test's saved body points on this computer; skipped when they are not here. */
const OUT = new URL("../../spikes/jump-lab/out/", import.meta.url);
const KNOWN = [
  ["Amber_Glenn_2025_Worlds_Free_Skate_3A_01", 3.5], ["Amber_Glenn_2025_Worlds_Free_Skate_3A_02", 2.6],
  ["Jason_Brown_2025_Worlds_Short_Program_3F", 2.0], ["Amber_Glenn_2025_Worlds_Practice_3Lo", 2.3],
  ["Adam_Siao_Him_Fa_2025_Worlds_Gala_3Lz", 3.7], ["2025_Skate_America_Kim_Chae-yeon_3S", 2.6],
  ["2025_Skate_America_Starr_Andrews_3T", 3.2], ["Adam_Siao_Him_Fa_2025_Worlds_Practice_4T", 2.9],
  ["2025_Skate_America_Kazuki_Tomono_4S", 3.0],
];
test("the app counts the nine known clips exactly as the Jump Lab test did", { skip: !existsSync(OUT) && "the test's saved points are not on this computer" }, () => {
  const files = readdirSync(OUT);
  for (const [name, counted] of KNOWN) {
    const file = files.find((f) => f.startsWith(name + "-") && f.endsWith("-VIDEO-0.json"));
    assert.ok(file, `${name} has saved points`);
    const d = JSON.parse(readFileSync(new URL(file, OUT), "utf8"));
    const r = countJump(d.frames, d);
    assert.equal(Math.round(r.turns * 10) / 10, counted, name);
  }
});

/* The frame rate read from a clip's own timing table. */
import { timingFromMoov, readTiming } from "../public/js/jump/container.js";

/* A minimal moov holding one video track: 6 frames at 600 ticks a second, first frame stretched (as phones do). */
function madeUpMoov({ scale = 600, entries = [[1, 20], [5, 10]], kind = "vide" } = {}) {
  const box = (type, ...parts) => {
    const body = Buffer.concat(parts);
    const head = Buffer.alloc(8);
    head.writeUInt32BE(8 + body.length, 0);
    head.write(type, 4, "latin1");
    return Buffer.concat([head, body]);
  };
  const hdlr = Buffer.alloc(24); hdlr.write(kind, 8, "latin1");
  const mdhd = Buffer.alloc(24); mdhd.writeUInt32BE(scale, 12);
  const stts = Buffer.alloc(8 + entries.length * 8); stts.writeUInt32BE(entries.length, 4);
  entries.forEach(([c, d], k) => { stts.writeUInt32BE(c, 8 + k * 8); stts.writeUInt32BE(d, 12 + k * 8); });
  const trak = box("trak", box("mdia", box("hdlr", hdlr), box("mdhd", mdhd), box("minf", box("stbl", box("stts", stts)))));
  return trak;
}
const ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);

test("the frame rate comes from the file's timing table, using the most common gap", () => {
  assert.deepEqual(timingFromMoov(ab(madeUpMoov())), { fps: 60, frames: 6, seconds: 70 / 600, created: null });
  assert.equal(timingFromMoov(ab(madeUpMoov({ entries: [[30, 20]] }))).fps, 30);
});

test("a file with no video track, or a broken table, gives no answer instead of a wrong one", () => {
  assert.equal(timingFromMoov(ab(madeUpMoov({ kind: "soun" }))), null);
  const broken = madeUpMoov();
  broken.writeUInt32BE(0xffffffff, broken.length - 20); // an entry count far bigger than the table
  assert.equal(timingFromMoov(ab(broken)), null);
  assert.equal(timingFromMoov(new ArrayBuffer(3)), null);
  const huge = Buffer.from(madeUpMoov());
  huge.writeUInt32BE(0x7fffffff, 0); // a box claiming to be bigger than the file
  assert.equal(timingFromMoov(ab(huge)), null);
});

test("a whole file is searched for its headers, at the start or the end", async () => {
  const ftyp = Buffer.from([0, 0, 0, 16, ...Buffer.from("ftypqt  "), 0, 0, 0, 0]);
  const mdat = Buffer.concat([Buffer.from([0, 0, 0, 24, ...Buffer.from("mdat")]), Buffer.alloc(16)]);
  const moovBody = madeUpMoov();
  const moov = Buffer.concat([Buffer.alloc(8), moovBody]);
  moov.writeUInt32BE(moov.length, 0); moov.write("moov", 4, "latin1");
  const end = new Blob([ftyp, mdat, moov]), start = new Blob([ftyp, moov, mdat]);
  assert.equal((await readTiming(end)).fps, 60);
  assert.equal((await readTiming(start)).fps, 60);
  assert.equal(await readTiming(new Blob([Buffer.from("not a video at all")])), null);
});

const STANDS = new URL("../../clips/IMG_8434.MOV", import.meta.url);
test("one of the owner's stands clips reads as 60 frames a second", { skip: !existsSync(STANDS) && "the clip is not on this computer" }, async () => {
  const { openAsBlob } = await import("node:fs");
  const t = await readTiming(await openAsBlob(STANDS));
  assert.equal(t.fps, 60);
  assert.equal(t.frames, 245);
});

test("when the air can't be seen, the fast turning still finds the jump, marked as not clear", () => {
  /* The made-up double again, but with the feet looking apart in the air, as from a camera above. */
  const frames = madeUpJump({ turns: 2 }).map((f) => {
    if (f.i < 20 || f.i > 50) return f;
    const p = f.p.map((k) => [...k]);
    p[27] = [0.4, 0.8, 1];
    p[28] = [0.6, 0.8, 1];
    return { i: f.i, p };
  });
  const r = countJump(frames, { w: 1000, h: 1000, fps: 60 });
  assert.ok(r, "a jump is found");
  assert.equal(r.clear, false);
  assert.ok(Math.abs(r.turns - 2) <= 0.5, `counted ${r.turns}`);
  assert.equal(countJump(madeUpJump({ turns: 2 }), { w: 1000, h: 1000, fps: 60 }).clear, true, "with the air in view it is clear");
});

/* A 60-frame program whose official scores give the answer (ROADMAP.md, fourth round), with windows as a skater would pick
   them: from about a second before takeoff, up to 8 seconds. Skipped when its saved points are not on this computer. */
const GPF = "2017 GPF Brown, Jason SP USA OC [eLdx54zD-6s]-133356428-VIDEO-";
test("on the 60-frame program with a known answer, 3 of 4 jumps are within half a turn, and every range holds the answer", { skip: !(existsSync(OUT) && readdirSync(OUT).some((f) => f.startsWith(GPF))) && "the program's saved points are not on this computer" }, () => {
  const parts = readdirSync(OUT).filter((f) => f.startsWith(GPF)).map((f) => JSON.parse(readFileSync(new URL(f, OUT), "utf8")));
  const d = { ...parts[0], frames: parts.flatMap((x) => x.frames).sort((a, b) => a.i - b.i) };
  const at = (from, to) => d.frames.filter((f) => f.i >= from * d.fps && f.i < to * d.fps);
  const jumps = [[3.5, 57.1, 65.1], [3, 77.6, 79.5], [3, 79.5, 87.5], [3, 129.9, 137.9]];
  let within = 0;
  for (const [should, from, to] of jumps) {
    const r = countJump(at(from, to), d);
    assert.ok(r && r.low <= should && should <= r.high, `${should} at ${from} s: ${r && r.low} to ${r && r.high}`);
    if (Math.abs(r.turns - should) <= 0.5) within++;
  }
  assert.ok(within >= 3, `${within} of 4 within half a turn`);
});

const STANDS_POINTS = new URL("IMG_8437-VIDEO-0.json", OUT);
test("a stands clip where the air wasn't seen now gives a rough count instead of nothing", { skip: !existsSync(STANDS_POINTS) && "the clip's saved points are not on this computer" }, () => {
  const d = JSON.parse(readFileSync(STANDS_POINTS, "utf8"));
  const r = countJump(d.frames.filter((f) => f.i < 8 * d.fps), d);
  assert.ok(r, "something is found");
  assert.equal(r.clear, false, "marked as not clear");
});

test("when a clip was filmed comes from its movie header, and a nonsense time is ignored", async () => {
  const { createdFromMoov } = await import("../public/js/jump/container.js");
  const mvhd = (secs) => {
    const body = Buffer.alloc(100);
    body.writeUInt32BE(secs, 4);
    const head = Buffer.alloc(8);
    head.writeUInt32BE(108, 0);
    head.write("mvhd", 4, "latin1");
    return ab(Buffer.concat([head, body]));
  };
  const when = Date.UTC(2026, 10, 14, 19, 13, 0);
  assert.equal(createdFromMoov(mvhd(when / 1000 + 2082844800)).getTime(), when);
  assert.equal(createdFromMoov(mvhd(0)), null, "1904 is not a real filming date");
  assert.equal(createdFromMoov(mvhd(Math.floor(Date.now() / 1000) + 2082844800 + 86400 * 30)), null, "nor is next month");
  assert.equal(createdFromMoov(new ArrayBuffer(4)), null);
});

test("one of the owner's stands clips says when it was filmed", { skip: !existsSync(STANDS) && "the clip is not on this computer" }, async () => {
  const { openAsBlob } = await import("node:fs");
  const t = await readTiming(await openAsBlob(STANDS));
  assert.ok(t.created instanceof Date, "a filming time is found");
  assert.equal(t.created.getUTCFullYear(), 2026);
});
