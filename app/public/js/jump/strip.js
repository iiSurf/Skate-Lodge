/* What leaves the phone when a skater sends a clip to their coach (SECURITY.md section 7), and what our server checks
   came in. Both use this file, so the phone and the server agree on what "nothing tells where or when" means.

   iPhones write where a clip was filmed into its headers (the "moov" box): a "©xyz" box in the movie's user data, and
   location keys in its "meta" box; and when it was filmed in the movie, track and media headers. Before sending, the
   phone renames the user data and meta boxes (the movie's and each track's) to "free" and zeroes their bytes, and zeroes
   the dates, keeping every size the same, so nothing else in the file moves and the picture is never re-encoded.
   iPhones also write timed metadata tracks (face boxes, light level, a maker note); other cameras write GPS tracks
   (GoPro "gpmd", "camm") and subtitle tracks. Only picture and sound tracks of known kinds are kept: any other track's
   box is turned into "free" the same way, and so is any top-level box that isn't the picture or its headers (XMP in a
   "uuid" box can hold a place and a time), and what those other tracks recorded, which sits among the pictures (keptRanges). Inside the headers only the boxes a player needs are kept (KEPT, below). The server refuses a file whose headers aren't exactly what this phone-side
   scrub would leave (security review, 2026-12-13).

   Only headers are read, never the picture. Every size is checked against the bytes there, with caps, so a broken or
   hostile file gives an answer, not a hang. Plain functions on bytes: they run in the browser and in Node. */

import { timingFromMoov } from "./container.js";

export const MAX_BYTES = 50 * 1024 * 1024;
export const MAX_SECONDS = 20;
export const MIN_FPS = 55; // "60 frames a second": iPhones record 59.94
const MAX_MOOV = 8 * 1024 * 1024;
const MAX_BOXES = 20000;
/* The first box's brand says what kind of file it is: QuickTime, or MP4 and its cousins. */
const BRANDS = new Set(["qt  ", "isom", "iso2", "iso3", "iso4", "iso5", "iso6", "mp41", "mp42", "avc1", "M4V "]);
const TOP = new Set(["ftyp", "moov", "mdat", "free", "skip", "wide"]);
/* Top-level boxes the phone blanks (to "free", all zeros) and the server reads to see they are blank: up to 1 MB each. */
const BLANKABLE = new Set(["free", "skip", "wide", "uuid"]);
const MAX_BLANK = 1024 * 1024;
/* The tracks kept, by handler, and the sample kinds each may hold. */
const KEEP = {
  vide: new Set(["avc1", "avc3", "hvc1", "hev1"]),
  soun: new Set(["mp4a", "lpcm", "sowt", "twos", "alac", "ac-3", "ec-3", "Opus", "fLaC"]),
};
const enc = (s) => [...s].map((c) => c.charCodeAt(0) & 0xff);
const XYZ = enc("©xyz");

const typeAt = (u8, p) => String.fromCharCode(u8[p + 4], u8[p + 5], u8[p + 6], u8[p + 7]);

/* The boxes inside u8[start, end): [{ type, at, start, end }] where at is the box's first byte and start is just after
   its header. Stops at the first box that doesn't fit. */
export function boxes(u8, start, end) {
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const out = [];
  for (let p = start, n = 0; p + 8 <= end && n < MAX_BOXES; n++) {
    let size = view.getUint32(p);
    let header = 8;
    if (size === 1) {
      if (p + 16 > end) break;
      size = view.getUint32(p + 8) * 2 ** 32 + view.getUint32(p + 12);
      header = 16;
    } else if (size === 0) size = end - p;
    if (size < header || p + size > end) break;
    out.push({ type: typeAt(u8, p), at: p, start: p + header, end: p + size });
    p += size;
  }
  return out;
}

/* A "meta" box is a full box (4 bytes of version and flags first) in MP4, and a plain one in QuickTime. */
function metaChildren(u8, box) {
  const plain = boxes(u8, box.start, box.end);
  if (plain.length && plain[0].type === "hdlr") return plain;
  return boxes(u8, box.start + 4, box.end);
}

function neuter(u8, box) {
  u8.set(enc("free"), box.at + 4);
  u8.fill(0, box.start, box.end);
}

/* The creation and change times of a movie, track or media header: 4 bytes each after version and flags (8 in version 1). */
function zeroDates(u8, box) {
  if (box.end - box.start < 12) return;
  const wide = u8[box.start] === 1;
  u8.fill(0, box.start + 4, box.start + 4 + (wide ? 16 : 8));
}

/* A trak box's handler ("vide", "soun", "meta", ...) and its sample kinds, or null when it can't be read. */
export function trackKind(u8, trak) {
  const mdia = boxes(u8, trak.start, trak.end).find((b) => b.type === "mdia");
  if (!mdia) return null;
  const kids = boxes(u8, mdia.start, mdia.end);
  const h = kids.find((b) => b.type === "hdlr");
  if (!h || h.end - h.start < 12) return null;
  const handler = String.fromCharCode(...u8.subarray(h.start + 8, h.start + 12));
  const minf = kids.find((b) => b.type === "minf");
  const stbl = minf && boxes(u8, minf.start, minf.end).find((b) => b.type === "stbl");
  const stsd = stbl && boxes(u8, stbl.start, stbl.end).find((b) => b.type === "stsd");
  if (!stsd || stsd.end - stsd.start < 8) return { handler, samples: [] };
  return { handler, samples: boxes(u8, stsd.start + 8, stsd.end).map((b) => b.type) };
}
const keptTrack = (k) => Boolean(k && KEEP[k.handler] && k.samples.length && k.samples.every((t) => KEEP[k.handler].has(t)));

/* The boxes kept at each level of the headers: what a player needs, and nothing else. Any other box (user data, meta, a
   "uuid" or a box nobody knows) could hold a place or a time, so it is blanked (sweep 2, 2026-12-22). The tables a player
   needs (sample sizes, colour, codec settings) are kept as they are: a camera has no place to write a note in them. */
const KEPT = {
  moov: new Set(["mvhd", "trak"]),
  trak: new Set(["tkhd", "tapt", "edts", "mdia"]),
  tapt: new Set(["clef", "prof", "enof"]),
  edts: new Set(["elst"]),
  mdia: new Set(["mdhd", "hdlr", "minf"]),
  minf: new Set(["vmhd", "smhd", "hdlr", "dinf", "stbl"]),
  dinf: new Set(["dref"]),
  stbl: new Set(["stsd", "stts", "ctts", "cslg", "stss", "stps", "sdtp", "stsc", "stsz", "stz2", "stco", "co64", "sgpd", "sbgp", "csgm"]),
};
/* How long each header is (version 0; version 1 is 12 bytes longer): bytes past that mean nothing. */
const HEAD = { mvhd: 100, tkhd: 84, mdhd: 24 };
/* Inside a picture's description (after its 78 fixed bytes) sit its codec settings; a note there is blanked. */
function scrubEntries(u8, stsd) {
  for (const e of boxes(u8, stsd.start + 8, stsd.end)) {
    if (!KEEP.vide.has(e.type)) continue;
    for (const x of boxes(u8, Math.min(e.end, e.start + 78), e.end)) if (["uuid", "udta", "meta"].includes(x.type)) neuter(u8, x);
  }
}
function scrubInside(u8, level, start, end) {
  let p = start;
  for (const b of boxes(u8, start, end)) {
    p = b.end;
    if (!KEPT[level].has(b.type) || (b.type === "trak" && !keptTrack(trackKind(u8, b)))) neuter(u8, b);
    else if (HEAD[b.type]) {
      zeroDates(u8, b);
      u8.fill(0, Math.min(b.end, b.start + HEAD[b.type] + (u8[b.start] === 1 ? 12 : 0)), b.end);
    } else if (b.type === "hdlr") u8.fill(0, Math.min(b.end, b.start + 24), b.end); // the handler's name, in words
    else if (b.type === "dref") for (const r of boxes(u8, b.start + 8, b.end)) u8.fill(0, Math.min(r.end, r.start + 4), r.end); // a file's old path
    else if (b.type === "stsd") scrubEntries(u8, b);
    else if (KEPT[b.type]) scrubInside(u8, b.type, b.start, b.end);
  }
  /* Bytes after the last whole box belong to nothing a player reads. */
  u8.fill(0, p, end);
}

/* Rewrites a moov box's contents in place (give it a copy): no user data, no meta, no unknown box, no dates, and only
   picture and sound tracks of known kinds. The same length. Running it twice changes nothing more. */
export function scrubMoov(u8) {
  scrubInside(u8, "moov", 0, u8.length);
  return u8;
}

/* Where the kept tracks' own pictures and sound sit in the file: sorted [start, end) pairs, or null when a table can't be
   read. A track's box only points at its samples, so blanking a GPS or face-box track's header leaves what it recorded
   among the pictures: everything in "mdat" outside these pairs is blanked too (the separate review, 2026-12-22). Read
   this before scrubMoov, which takes the other tracks' tables away. */
export function keptRanges(moov) {
  const view = new DataView(moov.buffer, moov.byteOffset, moov.byteLength);
  const all = [], raw = [], starts = [];
  for (const trak of boxes(moov, 0, moov.length).filter((b) => b.type === "trak")) {
    const inside = (b, type) => b && boxes(moov, b.start, b.end).find((x) => x.type === type);
    const stbl = inside(inside(inside(trak, "mdia"), "minf"), "stbl"), kind = trackKind(moov, trak), kept = keptTrack(kind);
    const at = inside(stbl, "stco") || inside(stbl, "co64"), sizes = inside(stbl, "stsz"), per = inside(stbl, "stsc");
    const rows = (b, head, width) => (b && b.end - b.start >= head ? Math.min(view.getUint32(b.start + head - 4), Math.floor((b.end - b.start - head) / width)) : -1);
    const wide = at?.type === "co64", chunks = rows(at, 8, wide ? 8 : 4);
    const where = (k) => (wide ? view.getUint32(at.start + 8 + 8 * k) * 2 ** 32 + view.getUint32(at.start + 12 + 8 * k) : view.getUint32(at.start + 8 + 4 * k));
    for (let k = 0; k < chunks; k++) starts.push(where(k));
    if (!kept) continue;
    const runs = rows(per, 8, 12);
    if (chunks < 0 || runs < 1 || !sizes || sizes.end - sizes.start < 12) return null;
    const same = view.getUint32(sizes.start + 4), listed = view.getUint32(sizes.start + 8);
    if (!same && listed > (sizes.end - sizes.start - 12) / 4) return null;
    /* Plain sound counts its samples in more than one way, so its chunks are kept up to the next chunk of any track. */
    const plain = kind.handler === "soun" && kind.samples.some((t) => ["lpcm", "sowt", "twos"].includes(t));
    let sample = 0;
    for (let k = 0, run = 0; k < chunks && sample < listed; k++) {
      while (run + 1 < runs && view.getUint32(per.start + 8 + 12 * (run + 1)) <= k + 1) run++;
      const n = Math.min(view.getUint32(per.start + 12 + 12 * run), listed - sample), start = where(k);
      let size = same * n;
      if (!same) for (let i = 0; i < n; i++) size += view.getUint32(sizes.start + 12 + 4 * (sample + i));
      sample += n;
      (plain ? raw : all).push([start, start + size]);
    }
  }
  if (raw.length) {
    starts.sort((a, b) => a - b);
    raw.sort((a, b) => a[0] - b[0]);
    let i = 0, most = 0;
    for (const [start, end] of raw) {
      while (i < starts.length && starts[i] <= start) i++;
      /* The last chunk of all has no next one: it is taken to be as long as the longest before it. */
      const stop = i < starts.length ? starts[i] : most ? Math.max(end, start + most) : Infinity;
      if (stop !== Infinity) most = Math.max(most, stop - start);
      all.push([start, stop]);
    }
  }
  all.sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const [a, b] of all) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else if (b > a) out.push([a, b]);
  }
  return out;
}

/* The pieces of an "mdat" box as it is sent: the kept ranges from the file, and zeros for the rest. */
const ZEROS = new Uint8Array(65536);
function mdatParts(file, box, ranges) {
  const parts = [file.slice(box.at, box.start)];
  let p = box.start;
  const blank = (to) => {
    for (; p < to; p += Math.min(ZEROS.length, to - p)) parts.push(ZEROS.subarray(0, Math.min(ZEROS.length, to - p)));
  };
  for (const [a, b] of ranges) {
    const from = Math.max(p, a), to = Math.min(box.end, b);
    if (to <= from) continue;
    blank(from);
    parts.push(file.slice(from, to));
    p = to;
  }
  blank(box.end);
  return parts;
}

const has = (u8, needle) => {
  outer: for (let i = 0; i + needle.length <= u8.length; i++) {
    for (let k = 0; k < needle.length; k++) if (u8[i + k] !== needle[k]) continue outer;
    return true;
  }
  return false;
};
const LOCATION_WORDS = [enc("ISO6709"), enc("quicktime.location"), enc("com.apple.quicktime.location")];

/* True when a moov box's contents still say where: a "©xyz" or 3GPP "loci" box anywhere in its user data or meta (the
   movie's or a track's), or a location key's name anywhere in it. */
export function hasLocation(u8) {
  const look = (list, depth) => {
    for (const b of list) {
      if (b.type === "©xyz" || b.type === "loci") return true;
      if (depth > 6) continue;
      if (b.type === "meta") {
        if (look(metaChildren(u8, b), depth + 1)) return true;
      } else if (["trak", "udta", "ilst", "mdia", "minf"].includes(b.type)) {
        if (look(boxes(u8, b.start, b.end), depth + 1)) return true;
      } else if (b.type === "keys" || b.type === "free") {
        /* Keys name what follows; a "free" box we made is all zeros. */
        if (has(u8.subarray(b.start, b.end), XYZ)) return true;
      }
    }
    return false;
  };
  if (look(boxes(u8, 0, u8.length), 0)) return true;
  return LOCATION_WORDS.some((w) => has(u8, w));
}

/* True when the movie header still says when it was filmed. */
export function hasDates(u8) {
  const mvhd = boxes(u8, 0, u8.length).find((b) => b.type === "mvhd");
  if (!mvhd || mvhd.end - mvhd.start < 12) return false;
  const wide = u8[mvhd.start] === 1;
  return u8.subarray(mvhd.start + 4, mvhd.start + 4 + (wide ? 16 : 8)).some((x) => x !== 0);
}

const brandOf = (u8, ftyp) => (ftyp.end - ftyp.start >= 4 ? String.fromCharCode(...u8.subarray(ftyp.start, ftyp.start + 4)) : "");
export const typeForBrand = (brand) => (brand === "qt  " ? "video/quicktime" : "video/mp4");

/* A coach's own video of a skill (coachclip/shrink.js makes the file): smaller, any ordinary frame rate, and no sound track. */
export const SHOW = { bytes: 30 * 1024 * 1024, minFps: 20, sound: false };

/* The checks every clip must pass, from its top-level box list and its moov's contents. Shared by the phone (before
   sending) and the server (after the upload). Resolves to { ok: true, seconds, fps, type } or { ok: false, why }. */
export function judge({ total, top, ftypBrand, moov }, { bytes = MAX_BYTES, minFps = MIN_FPS, sound = true } = {}) {
  if (!(total > 16) || total > bytes) return { ok: false, why: "size" };
  if (!top.length || top[0].type !== "ftyp" || !BRANDS.has(ftypBrand)) return { ok: false, why: "type" };
  if (top.some((b) => !TOP.has(b.type))) return { ok: false, why: "type" };
  /* Every box besides the headers and the picture is blank: nothing hides beside them. */
  if (top.some((b) => BLANKABLE.has(b.type) && b.blank !== true)) return { ok: false, why: "location" };
  if (top[top.length - 1].end !== total) return { ok: false, why: "type" };
  if (top.filter((b) => b.type === "moov").length !== 1 || !top.some((b) => b.type === "mdat")) return { ok: false, why: "type" };
  if (!moov) return { ok: false, why: "type" };
  const timing = timingFromMoov(moov.buffer.slice(moov.byteOffset, moov.byteOffset + moov.byteLength));
  if (!timing) return { ok: false, why: "type" };
  if (timing.seconds > MAX_SECONDS + 0.5) return { ok: false, why: "length" };
  if (timing.fps < minFps) return { ok: false, why: "fps" };
  if (hasLocation(moov)) return { ok: false, why: "location" };
  if (hasDates(moov)) return { ok: false, why: "dates" };
  /* Only picture and sound tracks, and the headers exactly as the phone's scrub leaves them: no track or media dates,
     no user data or meta anywhere, no other track (a GPS or subtitle track keeps its samples in mdat). */
  const tracks = boxes(moov, 0, moov.length).filter((b) => b.type === "trak");
  if (!tracks.length || !tracks.every((t) => keptTrack(trackKind(moov, t)))) return { ok: false, why: "location" };
  if (!sound && (tracks.length !== 1 || trackKind(moov, tracks[0]).handler !== "vide")) return { ok: false, why: "sound" };
  const again = scrubMoov(moov.slice());
  for (let i = 0; i < again.length; i++) if (again[i] !== moov[i]) return { ok: false, why: "dates" };
  return { ok: true, seconds: Math.round(timing.seconds * 100) / 100, fps: timing.fps, type: typeForBrand(ftypBrand) };
}

/* A camera's file has a handful of top-level boxes. Each one is a read, and on the server a request to Storage, so the
   walk stops at the first box that can't be right and never goes past these (sweep 2, 2026-12-22). */
const MAX_TOP = 16, MAX_PADDING = 8;

/* Walks a file's top-level boxes with read(start, end) -> Promise<Uint8Array> and its total size, reading only each
   box's header and the moov box. Resolves to what judge() needs, or null for a file that can't be a clip. */
export async function readTop(read, total) {
  const top = [];
  let ftypBrand = "", moov = null, padding = 0;
  for (let p = 0; p < total; ) {
    if (top.length >= MAX_TOP) break;
    if (p + 8 > total) return null;
    const head = await read(p, Math.min(total, p + 16));
    const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
    let size = view.getUint32(0), header = 8;
    if (size === 1) {
      if (head.length < 16) return null;
      size = view.getUint32(8) * 2 ** 32 + view.getUint32(12);
      header = 16;
    } else if (size === 0) size = total - p;
    if (size < header || p + size > total) return null;
    const box = { type: typeAt(head, 0), at: p, start: p + header, end: p + size };
    top.push(box);
    if (top.length === 1 ? box.type !== "ftyp" : !TOP.has(box.type) && !BLANKABLE.has(box.type)) break;
    if (box.type === "ftyp" && top.length === 1) ftypBrand = brandOf(await read(box.start, Math.min(box.end, box.start + 4)), { start: 0, end: 4 });
    if (box.type === "moov") {
      if (moov || box.end - box.start > MAX_MOOV) return null;
      moov = await read(box.start, box.end);
    }
    /* Read what a padding box holds, to see it's blank (and, on the phone, to blank it). */
    if (BLANKABLE.has(box.type)) {
      if (box.end - box.start > MAX_BLANK || ++padding > MAX_PADDING) return null;
      box.blank = box.type !== "uuid" && (await read(box.start, box.end)).every((x) => x === 0);
    }
    p = box.end;
  }
  return { total, top, ftypBrand, moov };
}

/* On the phone: the clip as it will be sent, with its location and dates gone, and what the checks found. The moov box is
   the only part copied; the picture and sound are passed through as they are. Resolves to { ok: true, blob, seconds, fps, bytes, type }
   or { ok: false, why }. */
export async function stripClip(file) {
  const read = async (a, b) => new Uint8Array(await file.slice(a, b).arrayBuffer());
  let found;
  try {
    found = await readTop(read, file.size);
  } catch {
    found = null;
  }
  if (!found) return { ok: false, why: "type" };
  const ranges = found.moov && keptRanges(found.moov);
  if (found.moov) scrubMoov(found.moov);
  /* Padding and "uuid" boxes become blank "free" boxes of the same size. */
  const parts = [];
  for (const b of found.top) {
    if (b.type === "moov") parts.push(file.slice(b.at, b.start), found.moov);
    else if (BLANKABLE.has(b.type)) {
      const head = await read(b.at, b.start);
      head.set(enc("free"), 4);
      parts.push(head, new Uint8Array(b.end - b.start));
      b.type = "free";
      b.blank = true;
    } else if (b.type === "mdat") parts.push(...mdatParts(file, b, ranges || []));
    else parts.push(file.slice(b.at, b.end));
  }
  const verdict = judge(found);
  if (!verdict.ok) return verdict;
  /* Tables that don't say where the pictures are, or say they're outside the file: not a clip that could play. */
  const inMdat = ([a, b]) => found.top.some((m) => m.type === "mdat" && a >= m.start && (b <= m.end || b === Infinity));
  if (!ranges?.length || !ranges.every(inMdat)) return { ok: false, why: "type" };
  const blob = new Blob(parts, { type: verdict.type });
  if (blob.size !== file.size) return { ok: false, why: "type" };
  return { ...verdict, blob, bytes: blob.size };
}

/* What to tell the skater when a clip can't go. */
export const WHY = {
  size: "Clips can be up to 50 MB. Trim it in Photos first, around the jump.",
  length: "Clips can be up to 20 seconds. Trim it in Photos first, around the jump.",
  fps: "Only clips filmed at 60 frames a second can be sent, so your coach sees every frame of the jump.",
  type: "This clip couldn't be read as an iPhone or MP4 video, so it can't be sent.",
  location: "This clip's location couldn't be removed, so it wasn't sent.",
  dates: "This clip's filming time couldn't be removed, so it wasn't sent.",
};
