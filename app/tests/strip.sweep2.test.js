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
  const note = () => box("uuid", Buffer.alloc(16), Buffer.from(WHERE));
  const n = (len, at, v) => { const b = Buffer.alloc(len); b.writeUInt32BE(v, at); return b; };
  const hdlr = Buffer.alloc(24);
  hdlr.write("vide", 8, "latin1");
  const stts = Buffer.alloc(16);
  [1, 240, 10].forEach((v, k) => stts.writeUInt32BE(v, 4 + 4 * k));
  const stbl = box("stbl", box("stsd", Buffer.from([0, 0, 0, 0, 0, 0, 0, 1]), box("hvc1", Buffer.alloc(78))), box("stts", stts), note());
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
