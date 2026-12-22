/* The second sweep's fixes, beyond its own tests (LOG.md, 2026-12-22). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { stripClip, scrubMoov, boxes } from "../public/js/jump/strip.js";
import { openLog } from "../public/js/practice/log.js";
import { checkStored } from "../server/clips.js";

const box = (type, ...parts) => {
  const body = Buffer.concat(parts), head = Buffer.alloc(8);
  head.writeUInt32BE(8 + body.length, 0);
  head.write(type, 4, "latin1");
  return Buffer.concat([head, body]);
};
const WHERE = "lat=47.6205 lon=-122.3493 2026-12-13T10:15";
/* A 4-second clip at 60 frames a second, with a hidden note put at every level of its headers and after the last box. */
function clipWithNotes() {
  const words = (...v) => Buffer.concat(v.map((x) => { const b = Buffer.alloc(4); b.writeUInt32BE(x); return b; }));
  const note = () => box("uuid", Buffer.alloc(16), Buffer.from(WHERE));
  const n = (len, at, v) => { const b = Buffer.alloc(len); b.writeUInt32BE(v, at); return b; };
  const hdlr = Buffer.alloc(24);
  hdlr.write("vide", 8, "latin1");
  const stts = Buffer.alloc(16);
  [1, 240, 10].forEach((v, k) => stts.writeUInt32BE(v, 4 + 4 * k));
  const stbl = box("stbl", box("stsd", Buffer.from([0, 0, 0, 0, 0, 0, 0, 1]), box("hvc1", Buffer.alloc(78))), box("stts", stts), box("stsc", words(0, 1, 1, 1, 1)), box("stsz", words(0, 210, 1)), box("stco", words(0, 1, 24)), note());
  const mdia = box("mdia", box("mdhd", n(24, 12, 600)), box("hdlr", hdlr), box("minf", box("vmhd", Buffer.alloc(12)), note(), stbl), box("udta", Buffer.from(WHERE)));
  const trak = box("trak", box("tkhd", Buffer.alloc(84)), box("tref", Buffer.from(WHERE)), mdia);
  return Buffer.concat([box("ftyp", Buffer.from("qt  "), Buffer.alloc(4)), box("mdat", Buffer.from("PICTURE".repeat(30))), box("moov", box("mvhd", n(100, 12, 600)), trak, note(), Buffer.from([0, 0, 1, 0, 9]))]);
}

test("the phone blanks a note hidden at any level of the headers, keeps the picture, and the server then takes the clip", async () => {
  const raw = clipWithNotes();
  const out = await stripClip(new Blob([raw]));
  assert.equal(out.ok, true, out.why);
  const sent = Buffer.from(await out.blob.arrayBuffer());
  assert.equal(sent.length, raw.length);
  assert.ok(!sent.includes("lat=47"), "no trace of the note is left");
  assert.ok(sent.includes("PICTURE".repeat(30)));
  const path = "11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.mp4";
  const store = (buf) => ({ read: async (p, a, b) => ({ bytes: new Uint8Array(buf.subarray(a, Math.min(b, buf.length))), total: buf.length }) });
  assert.equal((await checkStored(store(sent), path)).ok, true);
  assert.equal((await checkStored(store(raw), path)).ok, false, "the same clip, not cleaned, is refused");
});

test("cleaning twice changes nothing more, and every box keeps its place", () => {
  const raw = clipWithNotes(), moov = boxes(raw, 0, raw.length).find((b) => b.type === "moov");
  const once = scrubMoov(new Uint8Array(raw.subarray(moov.start, moov.end)));
  assert.deepEqual(scrubMoov(once.slice()), once);
});

test("a practice log that can't be read is set aside before anything new is written; a good one makes no copy", () => {
  const kept = new Map([["k", '{"schema":1,"sessions":[{']]);
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  assert.equal(openLog("k", storage).sessions.length, 0);
  assert.equal(kept.get("k.damaged"), '{"schema":1,"sessions":[{');
  kept.clear();
  openLog("k", storage);
  kept.set("k", '{"schema":1,"plan":{"items":[]},"sessions":[]}');
  openLog("k", storage);
  assert.equal(kept.has("k.damaged"), false);
});

/* ---------- what the other tracks recorded, among the pictures (the separate review, 2026-12-22) ---------- */

/* A file whose mdat holds, in turns, pictures and a GPS track's samples, and a few stray bytes. big: 64-bit offsets.
   sound: a plain-sound track whose table counts its samples as 1 byte each. */
function clipWithGps({ big = false, lie = false, sound = false } = {}) {
  const u32 = (...v) => { const b = Buffer.alloc(4 * v.length); v.forEach((x, k) => b.writeUInt32BE(x, 4 * k)); return b; };
  const pics = Array.from({ length: 4 }, (_, k) => Buffer.from(`PIC${k}`.repeat(30))), gps = pics.map(() => Buffer.from(WHERE));
  const wave = pics.map((_, k) => Buffer.from(`SND${k}`.repeat(8)));
  const at = { pic: [], gps: [], snd: [] }, parts = [];
  let p = 16 + 8; // after ftyp, inside mdat
  const put = (list, b) => (list?.push(p), parts.push(b), (p += b.length));
  pics.forEach((pic, k) => (put(at.pic, pic), put(at.gps, gps[k]), sound && put(at.snd, wave[k])));
  put(null, Buffer.from("stray " + WHERE));
  const track = (handler, entry, offsets, sizes, perChunk, count) => {
    const h = Buffer.alloc(24);
    h.write(handler, 8, "latin1");
    const off = big ? box("co64", u32(0, offsets.length, ...offsets.flatMap((o) => [0, o]))) : box("stco", u32(0, offsets.length, ...offsets));
    const stts = handler === "vide" ? u32(0, 1, 240, 10) : u32(0, 1, count, 1);
    return box("trak", box("tkhd", Buffer.alloc(84)), box("mdia", box("mdhd", u32(0, 0, 0, 600, 2400, 0)), box("hdlr", h),
      box("minf", box("stbl", box("stsd", u32(0, 1), box(entry, Buffer.alloc(78))), box("stts", stts), box("stsc", u32(0, 1, 1, perChunk, 1)), box("stsz", sizes), off))));
  };
  const n = pics[0].length;
  const tracks = [track("vide", "hvc1", at.pic, lie ? u32(0, 0, 9999) : u32(0, 0, 8, ...pics.flatMap(() => [n - 7, 7])), 2, 8), track("meta", "gpmd", at.gps, u32(0, WHERE.length, 4), 1, 4)];
  if (sound) tracks.push(track("soun", "sowt", at.snd, u32(0, 1, 32), 8, 32));
  return Buffer.concat([box("ftyp", Buffer.from("qt  "), Buffer.alloc(4)), box("mdat", ...parts), box("moov", box("mvhd", Buffer.concat([Buffer.alloc(12), u32(600), Buffer.alloc(84)])), ...tracks)]);
}

for (const big of [false, true]) test(`a GPS track's samples are blanked among the pictures, and every picture is kept (${big ? "64" : "32"}-bit offsets)`, async () => {
  const raw = clipWithGps({ big });
  const out = await stripClip(new Blob([raw]));
  assert.equal(out.ok, true, out.why);
  const sent = Buffer.from(await out.blob.arrayBuffer());
  assert.equal(sent.length, raw.length);
  assert.ok(raw.includes("lat=47") && !sent.includes("lat=47") && !sent.includes("stray"), "no sample and no stray byte is left");
  for (let k = 0; k < 4; k++) assert.equal(sent.indexOf(`PIC${k}`.repeat(30)), raw.indexOf(`PIC${k}`.repeat(30)), `picture ${k} is where it was`);
});

test("plain sound is kept whole even when its table counts one byte a sample; a table that can't be right sends nothing", async () => {
  const out = await stripClip(new Blob([clipWithGps({ sound: true })]));
  const sent = Buffer.from(await out.blob.arrayBuffer());
  for (let k = 0; k < 4; k++) assert.ok(sent.includes(`SND${k}`.repeat(8)));
  assert.ok(!sent.includes("lat=47"));
  assert.equal((await stripClip(new Blob([clipWithGps({ lie: true })]))).ok, false);
});
