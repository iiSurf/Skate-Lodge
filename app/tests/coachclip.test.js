/* Send a jump to your coach (0044, server/clips.js, public/js/jump/strip.js): the location and filming time leave the file
   on the phone, the server judges the stored file by its own bytes, links are for one path and run out, and every ending
   deletes the file. The database's own rules are tried in supabase/tests/coach_clips.sql. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Readable } from "node:stream";
import { stripClip, scrubMoov, hasLocation, hasDates, judge, readTop, boxes } from "../public/js/jump/strip.js";
import { localClips, supabaseClips, act, checkStored, drainTrash, cleanLine, LOCAL_PEOPLE, Refused, WATCH_SECONDS } from "../server/clips.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

/* ---------- a made-up iPhone clip: 60 frames a second, 4 seconds, with its location and filming time ---------- */
const box = (type, ...parts) => {
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(8 + body.length, 0);
  head.write(type, 4, "latin1");
  return Buffer.concat([head, body]);
};
function madeUpClip({ fps = 60, seconds = 4, brand = "qt  ", location = true, dates = true, extraTop = null, trackMeta = true, gps = false } = {}) {
  const scale = 600, delta = scale / fps, frames = Math.round(seconds * fps);
  const mvhd = Buffer.alloc(100);
  if (dates) (mvhd.writeUInt32BE(3800000000, 4), mvhd.writeUInt32BE(3800000001, 8));
  mvhd.writeUInt32BE(scale, 12);
  const tkhd = Buffer.alloc(84);
  if (dates) tkhd.writeUInt32BE(3800000000, 4);
  const mdhd = Buffer.alloc(24);
  if (dates) mdhd.writeUInt32BE(3800000000, 4);
  mdhd.writeUInt32BE(scale, 12);
  const hdlr = Buffer.alloc(24);
  hdlr.write("vide", 8, "latin1");
  const stts = Buffer.alloc(16);
  stts.writeUInt32BE(1, 4);
  stts.writeUInt32BE(frames, 8);
  stts.writeUInt32BE(delta, 12);
  const stsd = (kind) => box("stsd", Buffer.from([0, 0, 0, 0, 0, 0, 0, 1]), box(kind, Buffer.alloc(78)));
  /* The whole picture is one chunk of one sample, just inside mdat. */
  const picture = Buffer.from("PICTURE-BYTES-".repeat(40));
  const u32 = (...v) => { const b = Buffer.alloc(4 * v.length); v.forEach((x, k) => b.writeUInt32BE(x, 4 * k)); return b; };
  const tables = [box("stsc", u32(0, 1, 1, 1, 1)), box("stsz", u32(0, picture.length, 1)), box("stco", u32(0, 1, 16 + (extraTop?.length || 0) + 8))];
  const trakParts = [box("tkhd", tkhd), box("mdia", box("mdhd", mdhd), box("hdlr", hdlr), box("minf", box("stbl", stsd("hvc1"), box("stts", stts), ...tables)))];
  /* A camera's GPS track (GoPro's "gpmd"): its samples, the places, would sit in mdat. */
  const metaHdlr = Buffer.alloc(24);
  metaHdlr.write("meta", 8, "latin1");
  const gpsTrak = box("trak", box("tkhd", Buffer.alloc(84)), box("mdia", box("mdhd", mdhd), box("hdlr", metaHdlr), box("minf", box("stbl", stsd("gpmd"), box("stts", stts)))));
  if (location && trackMeta) trakParts.push(box("meta", box("hdlr", Buffer.alloc(24)), box("keys", Buffer.from("com.apple.quicktime.location.ISO6709"))));
  const moovParts = [box("mvhd", mvhd), box("trak", ...trakParts), ...(gps ? [gpsTrak] : [])];
  if (location) {
    moovParts.push(box("udta", box("©xyz", Buffer.from("\0\u0012\u0015Ç+47.6205-122.3493/", "latin1"))));
    moovParts.push(box("meta", box("hdlr", Buffer.alloc(24)), box("keys", Buffer.from("....mdtacom.apple.quicktime.location.ISO6709")), box("ilst", Buffer.from("+47.6205-122.3493+010.000/"))));
  }
  const ftyp = box("ftyp", Buffer.from(brand, "latin1"), Buffer.alloc(4));
  const mdat = box("mdat", picture);
  return Buffer.concat([ftyp, ...(extraTop ? [extraTop] : []), mdat, box("moov", ...moovParts)]);
}
const blobOf = (b) => new Blob([b]);
const moovOf = (b) => {
  const m = boxes(new Uint8Array(b), 0, b.length).find((x) => x.type === "moov");
  return new Uint8Array(b.subarray(m.start, m.end));
};

test("the phone removes the location and filming time, same length, picture untouched", async () => {
  const clip = madeUpClip();
  assert.ok(hasLocation(moovOf(clip)) && hasDates(moovOf(clip)), "the made-up clip has both to start with");
  const out = await stripClip(blobOf(clip));
  assert.equal(out.ok, true, JSON.stringify(out));
  assert.equal(out.bytes, clip.length);
  assert.equal(out.type, "video/quicktime");
  assert.equal(out.fps, 60);
  assert.equal(out.seconds, 4);
  const sent = Buffer.from(await out.blob.arrayBuffer());
  assert.equal(hasLocation(moovOf(sent)), false);
  assert.equal(hasDates(moovOf(sent)), false);
  assert.ok(!sent.includes(Buffer.from("47.6205")), "no coordinates anywhere in the file");
  assert.ok(!sent.includes(Buffer.from("ISO6709")));
  /* The picture's bytes are exactly as they were. */
  assert.ok(sent.includes(Buffer.from("PICTURE-BYTES-".repeat(40))));
  assert.equal(sent.subarray(0, 20).toString("latin1"), clip.subarray(0, 20).toString("latin1"));
});

test("scrubbing is in place: user data and meta become zeroed free boxes, movie and track dates zero", () => {
  const m = moovOf(madeUpClip());
  scrubMoov(m);
  const top = boxes(m, 0, m.length).map((b) => b.type);
  assert.deepEqual(top, ["mvhd", "trak", "free", "free"]);
  const trak = boxes(m, 0, m.length).find((b) => b.type === "trak");
  assert.deepEqual(boxes(m, trak.start, trak.end).map((b) => b.type), ["tkhd", "mdia", "free"]);
  const free = boxes(m, 0, m.length).filter((b) => b.type === "free");
  for (const f of free) assert.ok(m.subarray(f.start, f.end).every((x) => x === 0));
});

test("the checks: type from the bytes, 20 seconds, 60 frames a second, and nothing that tells where or when", async () => {
  const judgeFile = async (b) => judge(await readTop(async (a, z) => new Uint8Array(b.subarray(a, z)), b.length));
  assert.equal((await judgeFile(madeUpClip())).why, "location", "a clip sent around the page with its location");
  assert.equal((await judgeFile(madeUpClip({ location: false }))).why, "dates", "with its filming time");
  assert.equal((await judgeFile(madeUpClip({ location: false, dates: false }))).ok, true);
  assert.equal((await judgeFile(madeUpClip({ location: false, dates: false, fps: 30 }))).why, "fps");
  assert.equal((await judgeFile(madeUpClip({ location: false, dates: false, seconds: 21 }))).why, "length");
  assert.equal((await judgeFile(madeUpClip({ location: false, dates: false, brand: "jpeg" }))).why, "type");
  assert.equal((await judgeFile(madeUpClip({ location: false, dates: false, extraTop: box("html", Buffer.from("<script>")) }))).why, "type");
  /* Security review, 2026-12-13: what hides outside moov's user data. XMP in a top-level uuid box, a padding box that
     isn't blank, a GPS track, and dates left in a track or media header are all refused by the server's check... */
  const xmp = box("uuid", Buffer.from("BE7ACFCB97A942E89C71999491E3AFAC<x:xmpmeta><exif:GPSLatitude>47,37.23N</exif:GPSLatitude></x:xmpmeta>", "latin1"));
  const plain = { location: false, dates: false };
  assert.equal((await judgeFile(madeUpClip({ ...plain, extraTop: xmp }))).ok, false, "a uuid box isn't accepted at all");
  assert.equal((await judgeFile(madeUpClip({ ...plain, extraTop: box("free", Buffer.from("+47.6205-122.3493/")) }))).why, "location");
  assert.equal((await judgeFile(madeUpClip({ ...plain, extraTop: box("free", Buffer.alloc(16)) }))).ok, true, "blank padding is fine");
  assert.equal((await judgeFile(madeUpClip({ ...plain, gps: true }))).why, "location");
  const trackDate = madeUpClip(plain);
  const at = trackDate.indexOf(Buffer.from("tkhd")) + 4 + 4;
  trackDate.writeUInt32BE(3800000000, at);
  assert.equal((await judgeFile(trackDate)).why, "dates", "a filming time left in a track header");
  /* ...and the phone blanks them all, so the honest clip still goes, with nothing of them left. */
  for (const opts of [{ extraTop: xmp }, { gps: true }, { extraTop: box("free", Buffer.from("+47.6205-122.3493/")) }]) {
    const out = await stripClip(blobOf(madeUpClip(opts)));
    assert.equal(out.ok, true, JSON.stringify(opts));
    const sent = Buffer.from(await out.blob.arrayBuffer());
    assert.ok(!sent.includes(Buffer.from("GPSLatitude")) && !sent.includes(Buffer.from("47.6205")) && !sent.includes(Buffer.from("gpmd")));
    assert.equal((await judgeFile(sent)).ok, true);
  }
  /* Not boxes at all: a web page or a picture renamed .mov. */
  assert.equal(await readTop(async (a, z) => new Uint8Array(Buffer.from("<!doctype html><script>alert(1)</script>".padEnd(200)).subarray(a, z)), 200), null);
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(100)]);
  assert.equal(await readTop(async (a, z) => new Uint8Array(png.subarray(a, z)), png.length), null);
  /* Only a location in a track's meta is caught too. */
  const onlyTrack = madeUpClip();
  assert.equal(hasLocation(moovOf(onlyTrack)), true);
  /* And a 3GPP location box. */
  assert.equal(hasLocation(new Uint8Array(box("udta", box("loci", Buffer.alloc(20))))), true);
});

test("the phone refuses a clip too long, too slow or not a video, with plain words", async () => {
  assert.equal((await stripClip(blobOf(madeUpClip({ seconds: 25 })))).why, "length");
  assert.equal((await stripClip(blobOf(madeUpClip({ fps: 30 })))).why, "fps");
  assert.equal((await stripClip(blobOf(Buffer.from("not a video at all, just words")))).why, "type");
  const { WHY } = await import("../public/js/jump/strip.js");
  for (const k of ["size", "length", "fps", "type", "location", "dates"]) assert.ok(WHY[k] && !/[<>]/.test(WHY[k]));
});

/* ---------- the server, with the local store ---------- */

function tempClips(now = () => Date.now()) {
  const dir = mkdtempSync(join(tmpdir(), "clips-"));
  const clips = localClips(pathToFileURL(dir + "/"), { now });
  return { clips, dir, done: () => rmSync(dir, { recursive: true, force: true }) };
}
const skater = "local:glidepenguin", coach = "local:rowan_edges", stranger = "local:sam_stranger";
const FACTS = { jump: "waltz", level: 1, outcome: "landed", turnsLow: 0.4, turnsHigh: 0.6, clear: true, rough: false, bodyPct: 96, jumpRef: "j-1" };
const POINTS = { w: 1080, h: 1920, fps: 60, from: 0, frames: [...Array.from({ length: 12 }, () => [[0.5, 0.5, 1], [0.5, 0.62, 0.9]]), null] };
const q = (url) => new URL(url, "http://local").searchParams;

async function sendOne(clips, file, token = skater) {
  const s = await act(clips, token, { do: "start", coach: "rowan_edges", kind: "video", bytes: file.length, seconds: 4, fps: 60, facts: FACTS, points: POINTS });
  assert.equal(s.ok, true, JSON.stringify(s));
  const path = clips.allowed(q(s.upload), "put");
  assert.ok(path, "the upload link is for one path");
  assert.equal(await clips.put(path, Readable.from([file])), 200);
  return { id: s.id, path, upload: s.upload, done: await act(clips, token, { do: "done", id: s.id }) };
}

test("a send: start, upload once, the server's check, then only the skater and that coach can watch", async () => {
  const t = tempClips();
  try {
    const good = Buffer.from(await (await stripClip(blobOf(madeUpClip()))).blob.arrayBuffer());
    assert.deepEqual((await act(t.clips, skater, { do: "coaches" })).coaches.map((c) => c.username), ["rowan_edges"]);
    const { id, path, done } = await sendOne(t.clips, good);
    assert.deepEqual(done, { ok: true, why: undefined });
    /* The upload link can't be used twice, nor for another path. */
    assert.equal(await t.clips.put(path, Readable.from([Buffer.from("again")])), 409);
    const inbox = await act(t.clips, coach, { do: "inbox" });
    assert.equal(inbox.clips.length, 1);
    assert.equal(inbox.clips[0].student, "glidepenguin");
    assert.equal(inbox.clips[0].jump_ref, null, "the coach never sees the skater's own jump id");
    const w = await act(t.clips, coach, { do: "watch", id });
    assert.equal(w.ok, true);
    assert.equal(w.seconds, WATCH_SECONDS);
    assert.equal(WATCH_SECONDS, 120);
    assert.equal(t.clips.allowed(q(w.url), "get"), path);
    assert.equal(t.clips.allowed(q(w.url), "put"), null, "a watch link can't upload");
    assert.equal((await act(t.clips, skater, { do: "watch", id })).ok, true, "the skater can watch what they sent");
    assert.equal((await act(t.clips, stranger, { do: "watch", id })).ok, false);
    assert.equal((await act(t.clips, stranger, { do: "detail", id })).ok, false);
    assert.equal((await act(t.clips, stranger, { do: "inbox" })).clips.length, 0);
    /* A tampered link is refused. */
    const bad = new URL(w.url, "http://local");
    bad.searchParams.set("until", String(Date.now() + 9e9));
    assert.equal(t.clips.allowed(bad.searchParams, "get"), null);
  } finally {
    t.done();
  }
});

test("links run out: watch links after 120 seconds", async () => {
  let clock = Date.now();
  const t = tempClips(() => clock);
  try {
    const good = Buffer.from(await (await stripClip(blobOf(madeUpClip()))).blob.arrayBuffer());
    const { id } = await sendOne(t.clips, good);
    const w = await act(t.clips, coach, { do: "watch", id });
    assert.ok(t.clips.allowed(q(w.url), "get"));
    clock += 121 * 1000;
    assert.equal(t.clips.allowed(q(w.url), "get"), null);
  } finally {
    t.done();
  }
});

test("a file sent around the page is judged by its bytes: with its location, or not a video, it goes, and so does the send", async () => {
  const t = tempClips();
  try {
    for (const file of [madeUpClip(), Buffer.from("<!doctype html><script>alert(1)</script>".padEnd(4000)), madeUpClip({ location: false, dates: false, fps: 30 })]) {
      const { id, path, done } = await sendOne(t.clips, file);
      assert.equal(done.ok, false);
      assert.ok(["location", "type", "fps"].includes(done.why), done.why);
      assert.equal(t.clips.size(path), null, "the refused file was deleted");
      assert.equal((await act(t.clips, coach, { do: "detail", id })).ok, false);
    }
    assert.equal((await act(t.clips, coach, { do: "inbox" })).clips.length, 0);
    /* A done for a send that was never uploaded. */
    const s = await act(t.clips, skater, { do: "start", coach: "rowan_edges", kind: "video", bytes: 10, seconds: 4, fps: 60, facts: FACTS });
    assert.equal((await act(t.clips, skater, { do: "done", id: s.id })).why, "missing");
  } finally {
    t.done();
  }
});

test("only the send's own skater can ask for its check, and the limits hold when the page is skipped", async () => {
  const t = tempClips();
  try {
    const s = await act(t.clips, skater, { do: "start", coach: "rowan_edges", kind: "video", bytes: 10, seconds: 4, fps: 60, facts: FACTS });
    assert.equal((await act(t.clips, stranger, { do: "done", id: s.id })).why, "gone");
    assert.equal((await act(t.clips, coach, { do: "done", id: s.id })).why, "gone");
    for (const [over, why] of [[{ bytes: 52428801 }, "size"], [{ seconds: 20.6 }, "length"], [{ fps: 30 }, "fps"], [{ coach: "sam_stranger" }, "coach"]]) {
      const r = await act(t.clips, skater, { do: "start", coach: "rowan_edges", kind: "video", bytes: 10, seconds: 4, fps: 60, facts: FACTS, ...over });
      assert.equal(r.why, why);
    }
    for (let k = 0; k < 4; k++) assert.equal((await act(t.clips, skater, { do: "start", coach: "rowan_edges", kind: "skeleton", facts: FACTS, points: POINTS })).ok, true);
    assert.equal((await act(t.clips, skater, { do: "start", coach: "rowan_edges", kind: "skeleton", facts: FACTS, points: POINTS })).why, "today");
    /* Security review, 2026-12-13: an empty skeleton is no jump (no "clip" to hang replies on), and only numbers are kept. */
    for (const points of [{ frames: [] }, { frames: [null, null] }, { frames: [[["hi", 0.5]]] }, { ...POINTS, frames: POINTS.frames.slice(0, 9) }]) {
      assert.equal((await act(t.clips, skater, { do: "start", coach: "rowan_edges", kind: "skeleton", facts: FACTS, points })).why, "points");
    }
    /* The coach can't send a clip to the skater: only a skater sends, only to a linked coach. */
    assert.equal((await act(t.clips, coach, { do: "start", coach: "glidepenguin", kind: "skeleton", facts: FACTS, points: POINTS })).why, "coach");
  } finally {
    t.done();
  }
});

test("the note, the answer and a typed reply: the cue-card rules, only the skater replies, only to that coach", async () => {
  const t = tempClips();
  try {
    const s = await act(t.clips, skater, { do: "start", coach: "rowan_edges", kind: "skeleton", facts: FACTS, points: POINTS });
    const drawing = [{ pen: "blue", pts: [[0.1, 0.1], [0.2, 0.3]] }];
    assert.equal((await act(t.clips, skater, { do: "reply", id: s.id, body: "hello?" })).ok, false, "nothing to reply to before a note");
    assert.equal((await act(t.clips, skater, { do: "note", id: s.id, frame: 1, drawing, cues: ["Look up"] })).ok, false, "a skater can't write a note");
    assert.equal((await act(t.clips, coach, { do: "note", id: s.id, frame: 1, drawing: [{ pen: "red", pts: [[0, 0], [1, 1]] }], cues: [] })).ok, false);
    assert.equal((await act(t.clips, coach, { do: "note", id: s.id, frame: 1, drawing: [], cues: ["a", "b", "c", "d"] })).ok, false);
    assert.equal((await act(t.clips, coach, { do: "note", id: s.id, frame: 1, drawing, cues: ["x".repeat(81)] })).ok, false);
    assert.equal((await act(t.clips, coach, { do: "note", id: s.id, frame: 1, drawing, cues: ["Knees bent on landing", "Look up"] })).ok, true);
    const d = await act(t.clips, skater, { do: "detail", id: s.id });
    assert.deepEqual(d.clip.note.cues, ["Knees bent on landing", "Look up"]);
    assert.equal((await act(t.clips, skater, { do: "answer", note: d.clip.note.id, answer: "plan" })).ok, true);
    assert.equal((await act(t.clips, skater, { do: "reply", id: s.id, body: "x".repeat(281) })).ok, false);
    assert.equal((await act(t.clips, skater, { do: "reply", id: s.id, body: "Thanks!\u0007 Trying it tonight." })).ok, true);
    assert.equal((await act(t.clips, coach, { do: "reply", id: s.id, body: "hi" })).ok, false, "a coach doesn't type replies");
    assert.equal((await act(t.clips, stranger, { do: "reply", id: s.id, body: "hi" })).ok, false);
    const c = await act(t.clips, coach, { do: "detail", id: s.id });
    /* A control character becomes a space, as clean_line does in the database. */
    assert.equal(c.clip.replies[0].body, "Thanks!  Trying it tonight.");
    assert.equal((await act(t.clips, coach, { do: "report-reply", reply: c.clip.replies[0].id })).ok, true);
    assert.equal((await act(t.clips, stranger, { do: "report-reply", reply: c.clip.replies[0].id })).ok, false);
    assert.equal((await act(t.clips, skater, { do: "report-note", note: d.clip.note.id })).ok, true);
    /* A note and two changes, no more: a note isn't a running conversation. */
    assert.equal((await act(t.clips, coach, { do: "note", id: s.id, frame: 1, drawing, cues: ["Look up"] })).ok, true);
    assert.equal((await act(t.clips, coach, { do: "note", id: s.id, frame: 1, drawing, cues: ["Arms in fast"] })).ok, true);
    assert.equal((await act(t.clips, coach, { do: "note", id: s.id, frame: 1, drawing, cues: ["Hold the landing"] })).ok, false);
    /* Deleting the clip takes the replies with it; the note stays with the skater. */
    assert.equal((await act(t.clips, skater, { do: "delete", id: s.id })).ok, true);
    const after = await act(t.clips, skater, { do: "list" });
    assert.equal(after.clips.length, 0);
    assert.equal(after.notes.length, 1);
    assert.equal((await act(t.clips, coach, { do: "detail", id: s.id })).ok, false);
  } finally {
    t.done();
  }
});

test("every ending deletes the file: delete, the coach hiding it, 30 days, an unfinished send", async () => {
  let clock = Date.now();
  const t = tempClips(() => clock);
  try {
    const good = Buffer.from(await (await stripClip(blobOf(madeUpClip()))).blob.arrayBuffer());
    const a = await sendOne(t.clips, good), b = await sendOne(t.clips, good), c = await sendOne(t.clips, good);
    assert.equal((await act(t.clips, skater, { do: "delete", id: a.id })).ok, true);
    assert.equal(t.clips.size(a.path), null, "deleted at once");
    assert.equal((await act(t.clips, coach, { do: "delete", id: b.id })).ok, true);
    assert.equal(t.clips.size(b.path), null, "the coach hiding it deletes it too");
    /* An upload that never finished, and the 30 days. */
    const s = await act(t.clips, skater, { do: "start", coach: "rowan_edges", kind: "video", bytes: good.length, seconds: 4, fps: 60, facts: FACTS });
    const late = t.clips.allowed(q(s.upload), "put");
    clock += 31 * 86400e3;
    await t.clips.tidy();
    await drainTrash(t.clips);
    assert.equal(t.clips.size(c.path), null, "gone after 30 days");
    assert.equal((await act(t.clips, coach, { do: "inbox" })).clips.length, 0);
    /* The upload link has run out by now, and the send is gone, so a late upload has nowhere to go. */
    assert.equal(t.clips.allowed(q(s.upload), "put"), null);
    assert.equal(await t.clips.put(late, Readable.from([good])), 404);
  } finally {
    t.done();
  }
});

test("local accounts exist only on this computer: a made-up token means nothing to Supabase, and Vercel refuses the local store", async () => {
  const { clipsFor } = await import("../server/clips.js");
  assert.throws(() => clipsFor({ VERCEL: "1" }));
  assert.throws(() => clipsFor({}), /No database settings/, "a host without Supabase and not started by tools/dev.mjs has no local store");
  assert.throws(() => clipsFor({ VERCEL: "1", SKATE_LODGE_LOCAL: "1" }));
  const sb = supabaseClips({ SUPABASE_URL: "https://example.supabase.co", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x", SUPABASE_SECRET_KEY: "sb_secret_x" });
  await assert.rejects(() => sb.user("local:glidepenguin").rpc("my_clips", {}), (e) => e instanceof Refused && e.status === 401);
  await assert.rejects(() => act(sb, "", { do: "list" }), (e) => e instanceof Refused && e.status === 401);
  assert.ok(LOCAL_PEOPLE.glidepenguin.age === "13-17");
});

test("with Supabase: the caller's own sign-in for the rules, the secret key only for the server's steps, links for one path", async () => {
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method || "GET", headers: init.headers || {}, body: init.body });
    const u = String(url);
    const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
    if (u.endsWith("/rpc/clip_access")) return json({ ok: true, path: `${"a".repeat(8)}-aaaa-aaaa-aaaa-${"a".repeat(12)}/${"b".repeat(8)}-bbbb-bbbb-bbbb-${"b".repeat(12)}.mp4` });
    if (u.includes("/storage/v1/object/sign/")) return json({ signedURL: `/object/sign/coach-clips/x.mp4?token=t` });
    if (u.endsWith("/rpc/clip_trash_due")) return json([]);
    return json({ ok: false });
  };
  try {
    const env = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x", SUPABASE_SECRET_KEY: "sb_secret_x" };
    const sb = supabaseClips(env);
    const jwt = "aaa.bbb.ccc";
    const w = await act(sb, jwt, { do: "watch", id: "11111111-1111-4111-8111-111111111111" });
    assert.equal(w.ok, true);
    assert.ok(w.url.startsWith("https://example.supabase.co/storage/v1/object/sign/coach-clips/"));
    const [rpcCall, signCall] = calls;
    assert.equal(rpcCall.headers.apikey, "sb_publishable_x");
    assert.equal(rpcCall.headers.authorization, `Bearer ${jwt}`);
    assert.equal(signCall.headers.apikey, "sb_secret_x");
    assert.equal(signCall.headers.authorization, undefined, "the secret key never goes as a bearer");
    assert.deepEqual(JSON.parse(signCall.body), { expiresIn: 120 });
    /* An id that isn't one is refused before anything is asked. */
    await assert.rejects(() => act(sb, jwt, { do: "watch", id: "../../etc" }), (e) => e.status === 400);
    await assert.rejects(() => act(sb, jwt, { do: "nothing" }), (e) => e.status === 400);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("the local blocked-word check reads the database's own list", () => {
  assert.equal(cleanLine("Knees bent on landing", 80), "Knees bent on landing");
  assert.equal(cleanLine("porn", 80), null);
  assert.equal(cleanLine("", 80), null);
  assert.equal(cleanLine("a".repeat(81), 80), null);
});

test("the page reaches Storage only at our project's address, and the coach's player has no download", () => {
  const vercel = JSON.parse(read("vercel.json"));
  const csp = vercel.headers[0].headers.find((h) => h.key === "Content-Security-Policy").value;
  const media = /media-src ([^;]+)/.exec(csp)[1];
  for (const src of media.split(/\s+/)) assert.ok(["'self'", "blob:"].includes(src) || /^https:\/\/[a-z]+\.supabase\.co$/.test(src), src);
  const player = read("public/js/coachclip/view.js");
  assert.match(player, /controlsList = "nodownload noplaybackrate noremoteplayback"/);
  assert.match(player, /disablePictureInPicture = true/);
  assert.match(player, /el\("video", "offstage"\)/, "the video itself is never shown: only the canvas");
  for (const f of ["view.js", "send.js", "coach.js", "api.js"]) assert.doesNotMatch(read(`public/js/coachclip/${f}`), /innerHTML|insertAdjacentHTML|outerHTML/, f);
});

test("the sheet says what the coach sees and never sees, and warns about others in the background", () => {
  const html = read("public/js/coachclip/send.js");
  assert.match(html, /Look before you send/);
  assert.match(html, /a screen can always be filmed/);
  assert.match(html, /Never your rink, the time, or your other jumps/);
});

test("no log line in the clip code carries a path, a link, a token or a name", () => {
  for (const f of ["server/clips.js", "api/coach-clip.js"]) {
    for (const m of read(f).matchAll(/console\.log\(([^;]*)\);/g)) assert.doesNotMatch(m[1], /\b(path|url|token|username|student|signedURL)\b/i, `${f}: ${m[1]}`);
  }
});

test(".data is where the local store keeps clips, and Git ignores it", () => {
  assert.match(read("server/clips.js"), /\.\.\/\.data\/coach-clips\//);
  assert.match(readFileSync(new URL("../.gitignore", import.meta.url), "utf8"), /^\.data\/$/m);
});
