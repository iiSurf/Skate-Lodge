/* A coach's own video of a skill (0066, 2026-12-23): the new file is made of only what a player needs, the rules for it are the
   same on the phone and on the server, the movement gives the 3-D skater the coach's own limbs, and the pages say what's true.
   Who may see one is tried in the database itself (supabase/tests/coach_shows.sql). */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readMovie, writeMovie, h264Entry, cutAt, toRead, codecName, moveBy } from "../public/js/coachclip/mp4.js";
import { sizeFor, bitrateFor, cut } from "../public/js/coachclip/shrink.js";
import { readTop, judge, scrubMoov, stripClip, SHOW, MAX_BYTES } from "../public/js/jump/strip.js";
import { movedEnd, movedWhole, snapTo, LONGEST } from "../public/js/coachclip/trim.js";
import { moveMaker, KEPT, PER_SECOND } from "../public/js/coachclip/moves.js";
import { follow, poseFrom } from "../public/js/skill/follow.js";
import { PICKS } from "../public/js/coachclip/cues.js";
import { shownWords, whenShown, secondsOf } from "../public/js/coachclip/shown.js";
import { act } from "../server/clips.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
/* skater.js needs a browser's 3-D library, so its poses are read from the file. */
const POSES = (() => { const src = read("public/js/skill/skater.js"), at = src.indexOf("export const POSES = ") + 21; return new Function(`return ${src.slice(at)}`)(); })();
const near = (a, b, by = 1e-3) => Math.abs(a - b) <= by;
const reader = (blob) => async (a, b) => new Uint8Array(await blob.slice(a, b).arrayBuffer());

/* A made-up clip: 3 seconds at 60 a second, a whole picture each second, two out of order after each one as phones do. */
const SETUP = Uint8Array.of(1, 0x64, 0, 0x2a, 0xff, 0xe1, 0, 0, 1, 0, 0);
function clip({ n = 180, fps = 60, every = 60, reorder = false, turn = 0, brand } = {}) {
  const samples = [];
  for (let i = 0; i < n; i++) {
    const j = i % every;
    const shown = !reorder || j === 0 || i + 2 >= n || j >= every - 2 ? i : j % 3 === 1 ? i + 2 : i - 1;
    samples.push({ data: new Uint8Array(20 + (i % 7)).fill(i % 251), size: 20 + (i % 7), pts: shown / fps, key: j === 0 });
  }
  return writeMovie({ samples, entry: h264Entry(1280, 720, SETUP), width: 1280, height: 720, turn, brand });
}

test("a new file reads back as it was written: every picture, its time, and which way up", async () => {
  for (const turn of [0, 90, 180, 270]) for (const reorder of [false, true]) {
    const { blob, seconds } = clip({ turn, reorder }), t = await readMovie(blob);
    assert.ok(t, `turn ${turn}`);
    assert.equal(t.turn, turn);
    assert.equal(t.codec, "avc1.64002a");
    assert.equal(t.samples.length, 180);
    assert.ok(near(t.fps, 60, 0.05) && near(t.seconds, 3) && near(seconds, 3));
    assert.deepEqual(t.samples.map((s) => Math.round(s.pts * 60)).sort((a, b) => a - b), Array.from({ length: 180 }, (_, i) => i), "every moment is shown once");
    assert.equal(t.samples.some((s, i) => i && s.pts < t.samples[i - 1].pts), reorder);
    const bytes = await reader(blob)(t.samples[100].at, t.samples[100].at + t.samples[100].size);
    assert.ok(bytes.every((b) => b === 100), "each picture is where the file says");
  }
});

test("its headers hold nothing extra: they are already what taking the place and time out would leave, and pass the server's check", async () => {
  const { blob } = clip({ reorder: true, turn: 90 }), found = await readTop(reader(blob), blob.size), verdict = judge(found, SHOW);
  assert.deepEqual([verdict.ok, Math.round(verdict.fps), Math.round(verdict.seconds)], [true, 60, 3]);
  assert.deepEqual(scrubMoov(found.moov), found.moov);
  const stripped = await stripClip(blob);
  assert.ok(stripped.ok);
});

test("a coach's video: up to 30 MB, 20 seconds, 20 pictures a second or more, and one track with no sound", () => {
  assert.equal(SHOW.bytes, 30 * 1024 * 1024);
  assert.ok(SHOW.bytes < MAX_BYTES);
  assert.match(read("supabase/migrations/0066_coach_shows.sql"), /31457280/);
  const strip = read("public/js/jump/strip.js");
  assert.match(strip, /"sound"/);
  assert.match(read("server/clips.js"), /checkStored\(clips, p\.path, SHOW\)/);
});

test("the server refuses one with sound, one too long, and one too slow, whatever the page said", async () => {
  const long = clip({ n: 60 * 21 }), slow = clip({ n: 30, fps: 10, every: 10 }), good = clip();
  for (const [made, why] of [[long, "length"], [slow, "fps"], [good, null]]) {
    const v = judge(await readTop(reader(made.blob), made.blob.size), SHOW);
    assert.equal(v.ok ? null : v.why, why);
  }
  /* A second track (sound) beside the pictures. */
  const top = await readTop(reader(good.blob), good.blob.size), at = String.fromCharCode(...top.moov).indexOf("trak") - 4;
  const trak = top.moov.slice(at), two = new Uint8Array(top.moov.length + trak.length);
  two.set(top.moov);
  two.set(trak, top.moov.length);
  assert.equal(judge({ ...top, moov: two }, SHOW).why, "sound");
});

test("cutting without redrawing starts at a whole picture and leaves nothing out in between", async () => {
  for (const reorder of [false, true]) {
    const { blob } = clip({ reorder }), t = await readMovie(blob), c = cutAt(t, 1.3, 2.4);
    assert.ok(near(c.start, 1), "back to the whole picture before it");
    assert.ok(c.samples[0].key && c.samples.every((s) => s.pts >= c.start));
    const shown = c.samples.map((s) => Math.round(s.pts * 60)).sort((a, b) => a - b);
    assert.deepEqual(shown, shown.map((_, i) => 60 + i), "no gaps");
    assert.ok(c.end <= 2.4 + 0.02);
    assert.throws(() => cut(blob, t, 1.3, 2.4), /before the chosen part/, "never more than was chosen");
    const made = cut(blob, t, 1, 2.4), again = await readMovie(made.blob);
    assert.equal(again.samples.length, c.samples.length);
    assert.ok(judge(await readTop(reader(made.blob), made.blob.size), SHOW).ok);
  }
  const read = toRead(await readMovie(clip().blob), 1.3, 2.4).map((s) => Math.round(s.pts * 60));
  assert.deepEqual([read[0], read.at(-1), read.length], [60, 143, 84]);
  /* A phone's clip: two pictures after a whole one show before it, and need the ones before that. Safari's decoder stopped at
     them (2026-12-23), so they are never read when the part starts there. */
  const phone = { fps: 60, samples: [[0, 1], [2], [1], [5, 1], [3], [4], [7], [6]].map(([n, key]) => ({ pts: n / 60, key: Boolean(key) })) };
  assert.deepEqual(toRead(phone, 5 / 60, 1).map((s) => Math.round(s.pts * 60)), [5, 7, 6]);
  assert.deepEqual(toRead(phone, 0, 1).map((s) => Math.round(s.pts * 60)), [0, 2, 1, 5, 3, 4, 7, 6]);
});

/* The review, 2026-12-23: a start rounded to a hundredth fell just before its whole picture, and the cut began a second early. */
test("cut only: the start is always exactly a whole picture, so nothing before it is sent", async () => {
  const t = await readMovie(clip({ n: 700, fps: 59.94, every: 37 }).blob), keys = t.samples.filter((s) => s.key).map((s) => s.pts), snap = snapTo(keys);
  assert.ok(keys.some((k) => Math.round(k * 100) / 100 < k - 1e-3), "some fall just after a hundredth");
  for (let i = 0; i < 110; i++) {
    const from = snap(i / 10);
    assert.ok(keys.includes(from));
    assert.equal(cutAt(t, from, from + 1).start, from);
  }
  /* An arrow key always moves it on to the next one, and back to the one before. */
  let at = snap(0);
  for (const k of keys.slice(1)) assert.equal((at = snap(at + 0.1, false, at)), k);
  for (const k of keys.slice(0, -1).reverse()) assert.equal((at = snap(at - 0.1, true)), k);
});

/* A clip's headers changed by hand, as other apps write them: at(box name) is where that box's own bytes start. */
async function changed(blob, how) {
  const b = new Uint8Array(await blob.arrayBuffer()), v = new DataView(b.buffer);
  const at = (name) => { for (let i = 0; i < b.length; i++) if ([...name].every((c, k) => b[i + k] === c.charCodeAt(0))) return i + 4; throw new Error(name); };
  return new Blob([how(b, v, at) || b]);
}
test("an ending trimmed off in another app is still in the file, and is never offered or sent", async () => {
  const { blob } = clip({ reorder: true }), short = await changed(blob, (b, v, at) => void v.setUint32(at("elst") + 8, 2 * 90000)), t = await readMovie(short);
  assert.ok(near((await readMovie(blob)).seconds, 3) && near(t.seconds, 2, 0.02), `${t.seconds}`);
  assert.ok(toRead(t, 0, t.seconds).every((s) => s.pts < 2));
  /* Two parts put together: what lies between them is hidden, so it isn't read at all. */
  const two = await changed(blob, (b, v, at) => {
    const e = at("elst"), end = e + 20;
    for (const [name, by] of [["elst", 12], ["edts", 12], ["trak", 12], ["moov", 12]]) v.setUint32(at(name) - 8, v.getUint32(at(name) - 8) + by);
    v.setUint32(e + 4, 2);
    v.setUint32(e + 8, 45000);
    return Uint8Array.from([...b.slice(0, end), ...[45000, 180000, 0x10000].flatMap((x) => [x >>> 24, (x >> 16) & 255, (x >> 8) & 255, x & 255]), ...b.slice(end)]);
  });
  assert.equal(await readMovie(two), null);
});
test("a clip filmed like a mirror keeps its left and right", async () => {
  for (const m of [[-1, 0, 0, 1], [1, 0, 0, -1], [0, 1, 1, 0], [0, -1, -1, 0], [0, 1, -1, 0]]) {
    const odd = await changed(clip().blob, (b, v, at) => { const k = at("tkhd") + 40; m.forEach((x, i) => v.setInt32(k + [0, 4, 12, 16][i], x * 65536)); }), t = await readMovie(odd);
    assert.deepEqual(t.m, m);
    assert.equal(Boolean(t.turn % 180), !m[0]);
    /* Every corner lands inside the picture. */
    const [x, y] = moveBy(m, 1280, 720), [w, h] = m[0] ? [1280, 720] : [720, 1280];
    const xs = [[0, 0], [1280, 0], [0, 720], [1280, 720]].map(([a, b]) => [m[0] * a + m[2] * b + x, m[1] * a + m[3] * b + y]);
    assert.deepEqual([Math.min(...xs.map((c) => c[0])), Math.max(...xs.map((c) => c[0])), Math.min(...xs.map((c) => c[1])), Math.max(...xs.map((c) => c[1]))], [0, w, 0, h]);
    assert.deepEqual((await readMovie(cut(odd, t, 1, 2).blob)).m, m, "and so does a cut of it");
  }
});

test("a broken file is no video, not a hang or a crash", async () => {
  const { blob } = clip(), whole = new Uint8Array(await blob.arrayBuffer());
  for (let i = 0; i < 400; i++) {
    const bad = whole.slice(0, 200 + i * 9);
    for (let k = 0; k < 6; k++) bad[(i * 131 + k * 977) % bad.length] = (i * 37 + k * 11) & 255;
    const t = await readMovie(new Blob([bad]));
    if (t) assert.ok(t.samples.every((s) => s.at + s.size <= bad.length));
  }
  assert.equal(await readMovie(new Blob(["not a video"])), null);
  assert.equal(await readMovie(new Blob([])), null);
});

test("sizes and names: the longer side 1280 at most, even numbers, and an iPhone's own codec name", () => {
  assert.deepEqual(sizeFor(1920, 1080, 90), { w: 720, h: 1280 });
  assert.deepEqual(sizeFor(3840, 2160, 0), { w: 1280, h: 720 });
  assert.deepEqual(sizeFor(640, 363, 0), { w: 640, h: 364 });
  assert.ok((bitrateFor(1280, 720, 60) / 8) * 20 < SHOW.bytes / 2, "20 seconds fit twice over");
  assert.equal(codecName("hvc1", Uint8Array.of(1, 2, 0x20, 0, 0, 0, 0xb0, 0, 0, 0, 0, 0, 123)), "hvc1.2.4.L123.B0");
});

test("the trim: never over 20 seconds or under one, and always inside the video", () => {
  let p = { from: 0, to: 20 };
  p = movedEnd(p, "from", 5, 60);
  assert.deepEqual(p, { from: 5, to: 20 });
  assert.deepEqual(movedEnd(p, "to", 50, 60), { from: 30, to: 50 });
  assert.deepEqual(movedEnd(p, "from", 19.8, 60), { from: 19.8, to: 20.8 });
  assert.deepEqual(movedEnd(p, "to", 2, 60), { from: 1, to: 2 });
  assert.deepEqual(movedWhole(p, 58, 60), { from: 45, to: 60 });
  assert.deepEqual(movedEnd({ from: 0, to: 0.6 }, "from", 0.5, 0.6), { from: 0, to: 0.6 }, "a very short video stays whole");
  for (let i = 0; i < 500; i++) {
    p = movedEnd(p, i % 2 ? "from" : "to", ((i * 7919) % 700) / 10 - 5, 60);
    assert.ok(p.from >= 0 && p.to <= 60 && p.to - p.from <= LONGEST + 1e-9 && p.to - p.from >= 1 - 1e-9, JSON.stringify(p));
  }
});

/* ---------- the movement ---------- */

const body = (dx = 0, size = 0.2) => {
  const p = Array.from({ length: 33 }, () => [0.5 + dx, 0.5, 1]);
  p[0] = [0.5 + dx, 0.5 - size, 1];
  return { p, body: Array.from({ length: 33 }, (_, i) => [dx, i / 100, 0.5]), box: [0.4 + dx, 0.5 - size, 0.6 + dx, 0.5 + size] };
};
test("only the coach is followed: the biggest first, then whoever is nearest, and nobody rather than someone else", async () => {
  let found = [];
  const m = moveMaker(async () => found, { w: 720, h: 1280 });
  for (let n = 0; n < 60; n++) {
    /* A bigger person comes in on the far side at 10; the coach is hidden from 20 to 30. */
    found = [...(n >= 20 && n < 30 ? [] : [body(0)]), ...(n >= 10 ? [body(0.4, 0.4)] : [])];
    await m.add(null, n / 60);
  }
  const { fps, frames } = m.done();
  assert.equal(fps, PER_SECOND);
  assert.equal(frames.length, 30, "every second picture of 60 a second");
  assert.deepEqual(frames.map((f, i) => (f ? null : i)).filter((x) => x != null), [10, 11, 12, 13, 14]);
  for (const f of frames.filter(Boolean)) {
    assert.equal(f.length, KEPT.length * 3);
    assert.ok(f.every(Number.isInteger));
    assert.deepEqual(f.slice(0, 3), [0, 0, -500], "across, up, and toward the camera, in millimetres");
  }
});
test("too little seen is no movement at all", async () => {
  const m = moveMaker(async () => [], { w: 720, h: 1280 });
  for (let n = 0; n < 60; n++) await m.add(null, n / 30);
  assert.equal(m.done(), null);
});
/* The review, 2026-12-23: counting pictures, a clip that fell to 15 a second in poor light had the skater 4 seconds off. */
test("the skater keeps time with the video whatever the phone's frame rate did", async () => {
  for (const rates of [[60], [30], [24], [25], [42], [30, 15], [60, 24, 60]]) {
    const times = [];
    for (let t = 0; t < 20; t += 1 / rates[Math.min(rates.length - 1, Math.floor((t / 20) * rates.length))]) times.push(t);
    const m = moveMaker(async () => [body(0)], { w: 720, h: 1280 });
    for (const t of times) await m.add(null, t);
    const { fps, frames } = m.done();
    assert.equal(fps, PER_SECOND);
    assert.ok(frames.length <= 640 && Math.abs(frames.length / fps - 20) < 0.1, `${rates}: ${frames.length}`);
    /* Each filled moment has a picture of the video within a thirtieth of a second of it. */
    frames.forEach((f, i) => f && assert.ok(times.some((t) => Math.abs(t - i / fps) < 1 / 30), `${rates} at ${i}`));
  }
});

/* The skater's own joints, worked out by hand from the angles, to see where each point of the body lands. */
const mm = (a, b) => a.map((r) => b[0].map((_, j) => r.reduce((t, v, k) => t + v * b[k][j], 0)));
const mv = (a, v) => a.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]), ad = (a, b) => a.map((v, i) => v + b[i]);
const turn = (x, y, z) => {
  const c = Math.cos, s = Math.sin;
  return mm(mm([[1, 0, 0], [0, c(x), -s(x)], [0, s(x), c(x)]], [[c(y), 0, s(y)], [0, 1, 0], [-s(y), 0, c(y)]]), [[c(z), -s(z), 0], [s(z), c(z), 0], [0, 0, 1]]);
};
function points(q) {
  const at = (F, v) => ad(F.p, mv(F.R, v)), J = (P, o, k) => ({ R: mm(P.R, turn(...[0, 1, 2].map((i) => q[k]?.[i] || 0))), p: at(P, o) }), o = [];
  const root = { R: turn(0, q.root?.ry || 0, 0), p: [0, q.root?.y || 0, 0] }, hips = J(root, [0, 1, 0], "hips"), torso = J(hips, [0, 0.04, 0], "torso"), head = J(torso, [0, 0.69, 0], "head");
  o[0] = at(head, [0, 0, 0.1]);
  [["l", 1], ["r", -1]].forEach(([n, s], i) => {
    const ua = J(torso, [0.155 * s, 0.44, 0], `${n}ua`), fa = J(ua, [0, -0.27, 0], `${n}fa`), th = J(hips, [0.075 * s, -0.04, 0], `${n}th`), sh = J(th, [0, -0.43, 0], `${n}shn`), ft = J(sh, [0, -0.33, 0], `${n}ft`);
    [[1, at(head, [0.09 * s, 0, 0])], [3, ua.p], [5, fa.p], [7, at(fa, [0, -0.26, 0])], [9, th.p], [11, sh.p], [13, ft.p], [15, at(ft, [0, -0.05, -0.07])], [17, at(ft, [0, -0.05, 0.17])]].forEach(([k, p]) => (o[k + i] = p));
  });
  return o;
}
test("the skater's arms and legs go where the coach's were, within 2 cm, facing any way", () => {
  for (const [name, pose] of Object.entries(POSES)) for (const ry of [0, 1, 2.5, -2]) {
    const want = points({ ...pose, root: { ...(pose.root || {}), lean: 0, ry } }), got = points(poseFrom(want, name === "air" ? 0.3 : 0));
    const mid = (p) => p[9].map((v, i) => (v + p[10][i]) / 2), a = mid(want), b = mid(got);
    for (let k = 3; k < 15; k++) assert.ok(Math.hypot(...want[k].map((v, i) => v - a[i] - (got[k][i] - b[i]))) < 0.02, `${name}, facing ${ry}, point ${k}`);
    const low = Math.min(got[13][1], got[14][1]);
    assert.ok(near(low, name === "air" ? 0.5 : 0.2, 0.001), `${name}: the skate is on the ice, or as high as the jump`);
  }
});
test("a movement plays at any moment: gaps are filled, a jump goes up and comes down, and odd points give no NaN", () => {
  const flat = points({ ...POSES.stand, root: {} }).flatMap((p) => [p[0] * 1000, (p[1] - 1) * 1000, p[2] * 1000].map(Math.round));
  const f = follow({ fps: 30, air: [10, 22], frames: Array.from({ length: 40 }, (_, i) => (i % 5 === 3 ? null : flat)) });
  assert.ok(near(f.high, (9.81 * 0.4 ** 2) / 8, 1e-6));
  assert.ok(near(f.at(16 / 30).root.y - f.at(2 / 30).root.y, f.high, 0.01));
  assert.ok(near(f.at(30 / 30).root.y, f.at(2 / 30).root.y, 0.01));
  for (const t of [-1, 0, 0.5, 1.3, 99]) assert.ok(Object.values(f.at(t)).flatMap((v) => (Array.isArray(v) ? v : Object.values(v))).every(Number.isFinite));
  assert.equal(follow({ fps: 30, air: null, frames: [null, null] }), null);
  for (const n of [0, 5, -3000]) assert.ok(Object.values(poseFrom(Array.from({ length: 19 }, () => [n, n, n]))).flatMap((v) => (Array.isArray(v) ? v : Object.values(v))).every(Number.isFinite), "every point in one place");
});

/* ---------- the words and the lists ---------- */

test("the cues on the page and in the database are the same, and kept in one place", () => {
  const sql = read("supabase/migrations/0066_coach_shows.sql"), mine = sql.slice(sql.indexOf("function public.show_cues"));
  assert.deepEqual([...mine.slice(0, mine.indexOf("$$;")).matchAll(/'([A-Z][^']+)'/g)].map((m) => m[1]), PICKS);
  for (const f of ["public/js/coach.js", "public/js/coachclip/coach.js"]) assert.doesNotMatch(read(f), /const PICKS/);
});
test("what a coach showed is said in plain words", () => {
  assert.equal(shownWords("mossy_axel", "Waltz jump"), "mossy_axel showed you a waltz jump");
  assert.equal(shownWords("mossy_axel", "Axel"), "mossy_axel showed you an Axel");
  assert.equal(shownWords("mossy_axel", "Salchow jump"), "mossy_axel showed you a Salchow jump");
  assert.equal(shownWords("mossy_axel", "Upright spin (at least 3 turns)"), "mossy_axel showed you an upright spin");
  assert.equal(shownWords("mossy_axel", "Forward crossovers"), "mossy_axel showed you: Forward crossovers");
  assert.equal(shownWords("mossy_axel", "Backward outside edges on a circle, clockwise"), "mossy_axel showed you: Backward outside edges on a circle, clockwise");
  const now = new Date("2026-12-23T20:00:00");
  assert.equal(whenShown("2026-12-23T01:00:00", now), "today");
  assert.equal(whenShown("2026-12-22T23:00:00", now), "on Tuesday");
  assert.match(whenShown("2026-12-01T12:00:00", now), /Dec 1$/);
  assert.deepEqual([secondsOf(6.02), secondsOf(0.4), secondsOf("14.6")], ["6 seconds", "1 second", "15 seconds"]);
});

/* ---------- the server's steps ---------- */

test("the server passes on only what the database allows, and never makes a link it wasn't given a path for", async () => {
  const calls = [], links = [];
  const clips = {
    kind: "supabase", user: () => ({ rpc: async (n, a) => (calls.push([n, a]), answers[n]) }),
    admin: { rpc: async (n, a) => (calls.push([n, a]), answers[n]) }, signUpload: async (p) => (links.push(p), "up"), signView: async (p) => (links.push(p), "view"),
    remove: async () => true,
  };
  let answers = { show_start: { ok: false, why: "student" }, show_access: { ok: false }, owner_show: { ok: false } };
  const ask = (body) => act(clips, "t", body);
  assert.equal((await ask({ do: "show-start", students: ["x"], cues: [] })).why, "student");
  assert.ok(!(await ask({ do: "show-watch", id: "00000000-0000-0000-0000-000000000001" })).ok);
  assert.ok(!(await ask({ do: "show-reported", id: "00000000-0000-0000-0000-000000000001" })).ok);
  assert.deepEqual(links, []);
  answers = { show_start: { ok: true, id: "i", path: "a/i.mp4" } };
  const r = await ask({ do: "show-start", skill: { evil: 1 }, students: [{ a: 1 }, "glide_owl", ...Array(400).fill("x")], cues: Array(99).fill("Look up"), moves: [1], bytes: "9", seconds: 3, fps: 60 });
  assert.ok(r.ok && links.length === 1);
  const sent = calls.at(-1)[1];
  assert.ok(sent.p_students.length <= 301 && sent.p_cues.length <= 4 && sent.p_moves === null, "lists are cut short and anything odd is dropped");
});
