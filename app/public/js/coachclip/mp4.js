/* Reading and writing the small part of the MP4 format that a coach's own video needs (coachclip/shrink.js): where each
   picture of a clip sits in the file and when it shows, and a new file made from chosen pictures. Our writer puts in what a
   player needs and nothing else: no sound, no place, no time, no name of a phone or an app, so the headers are already as
   jump/strip.js would leave them (and it checks them again before sending). Plain functions on bytes: they run in the
   browser and in Node. Every size is checked against the bytes there, so a broken file gives null, not a hang. */

import { boxes, scrubMoov } from "../jump/strip.js";

const MAX_MOOV = 32 * 1024 * 1024; // the headers of an hour of video are far smaller
const MAX_SAMPLES = 400000;
const COMMON = new Set(["avc1", "avc3", "hvc1", "hev1"]);

const inside = (u8, b, type) => b && boxes(u8, b.start, b.end).find((x) => x.type === type);

/* The clip's picture track: { samples: [{ at, size, pts, key }] in the file's own (decoding) order, with pts in seconds
   from the clip's start; entry, brand, codec, setup, width, height, turn (0, 90, 180 or 270), seconds, fps }, or null. */
export async function readMovie(file) {
  try {
    const read = async (a, b) => new Uint8Array(await file.slice(a, b).arrayBuffer());
    let brand = "", moov = null;
    for (let p = 0, n = 0; p + 8 <= file.size && n < 1000 && !moov; n++) {
      const head = await read(p, Math.min(file.size, p + 16)), v = new DataView(head.buffer);
      let size = v.getUint32(0), start = 8;
      const type = String.fromCharCode(...head.subarray(4, 8));
      if (size === 1) (size = v.getUint32(8) * 2 ** 32 + v.getUint32(12)), (start = 16);
      else if (size === 0) size = file.size - p;
      if (size < start || p + size > file.size) return null;
      if (type === "ftyp") brand = String.fromCharCode(...(await read(p + start, p + start + 4)));
      if (type === "moov") {
        if (size > MAX_MOOV) return null;
        moov = await read(p + start, p + size);
      }
      p += size;
    }
    return moov && trackOf(moov, brand, file.size);
  } catch {
    return null;
  }
}

/* A turn as the four numbers a player (and a canvas) wants, and how far to move the picture back into view after it. */
const TURNS = { 0: [1, 0, 0, 1], 90: [0, 1, -1, 0], 180: [-1, 0, 0, -1], 270: [0, -1, 1, 0] };
export const moveBy = ([a, b, c, d], w, h) => [(a < 0 ? w : 0) + (c < 0 ? h : 0), (b < 0 ? w : 0) + (d < 0 ? h : 0)];

function trackOf(moov, brand, total) {
  const view = new DataView(moov.buffer, moov.byteOffset, moov.byteLength), u32 = (at) => view.getUint32(at);
  for (const trak of boxes(moov, 0, moov.length).filter((b) => b.type === "trak")) {
    const mdia = inside(moov, trak, "mdia"), hdlr = inside(moov, mdia, "hdlr"), stbl = inside(moov, inside(moov, mdia, "minf"), "stbl");
    if (!hdlr || !stbl || String.fromCharCode(...moov.subarray(hdlr.start + 8, hdlr.start + 12)) !== "vide") continue;
    const box = (type) => inside(moov, stbl, type), mdhd = inside(moov, mdia, "mdhd"), tkhd = inside(moov, trak, "tkhd");
    const stsd = box("stsd"), stts = box("stts"), ctts = box("ctts"), stss = box("stss"), stsz = box("stsz"), stsc = box("stsc"), stco = box("stco") || box("co64");
    if (!mdhd || !tkhd || !stsd || !stts || !stsz || !stsc || !stco) return null;
    const first = boxes(moov, stsd.start + 8, stsd.end)[0];
    if (!first || !COMMON.has(first.type) || u32(stsd.start + 4) !== 1) return null;
    const scale = u32(mdhd.start + (moov[mdhd.start] === 1 ? 20 : 12)), n = u32(stsz.start + 8), same = u32(stsz.start + 4);
    if (!scale || !n || n > MAX_SAMPLES || (!same && stsz.start + 12 + 4 * n > stsz.end)) return null;
    /* A table's rows, never past its own end. */
    const rows = (b, width) => Math.min(u32(b.start + 4), Math.floor((b.end - b.start - 8) / width));
    const samples = [];
    const wide = stco.type === "co64", chunks = rows(stco, wide ? 8 : 4), runs = rows(stsc, 12);
    for (let k = 0, run = 0; k < chunks && samples.length < n; k++) {
      while (run + 1 < runs && u32(stsc.start + 8 + 12 * (run + 1)) <= k + 1) run++;
      let at = wide ? u32(stco.start + 8 + 8 * k) * 2 ** 32 + u32(stco.start + 12 + 8 * k) : u32(stco.start + 8 + 4 * k);
      for (let j = u32(stsc.start + 12 + 12 * run); j > 0 && samples.length < n; j--) {
        const size = same || u32(stsz.start + 12 + 4 * samples.length);
        if (at + size > total) return null;
        samples.push({ at, size, pts: 0, key: !stss });
        at += size;
      }
    }
    if (samples.length !== n) return null;
    for (let k = 0, i = 0, t = 0; k < rows(stts, 8); k++) for (let c = u32(stts.start + 8 + 8 * k), d = u32(stts.start + 12 + 8 * k); c > 0 && i < n; c--, t += d) samples[i++].pts = t;
    if (ctts) for (let k = 0, i = 0; k < rows(ctts, 8); k++) for (let c = u32(ctts.start + 8 + 8 * k), d = view.getInt32(ctts.start + 12 + 8 * k); c > 0 && i < n; c--) samples[i++].pts += d;
    if (stss) for (let k = 0; k < rows(stss, 4); k++) if (samples[u32(stss.start + 8 + 4 * k) - 1]) samples[u32(stss.start + 8 + 4 * k) - 1].key = true;
    if (!samples.some((s) => s.key)) return null;
    /* Time counts from the first picture that shows. A clip trimmed in Photos can carry hidden pictures before that, which
       its edit list skips: they come out with a time under zero, and are never offered. */
    let zero = samples.reduce((a, s) => Math.min(a, s.pts), Infinity), stop = Infinity, parts = 0;
    const elst = inside(moov, inside(moov, trak, "edts"), "elst"), v1 = elst && moov[elst.start] === 1;
    const mvhd = inside(moov, { start: 0, end: moov.length }, "mvhd"), ticks = mvhd && u32(mvhd.start + (moov[mvhd.start] === 1 ? 20 : 12));
    if (elst) for (let k = 0; k < rows(elst, v1 ? 20 : 12); k++) {
      const at = elst.start + 8 + k * (v1 ? 20 : 12), from = v1 ? view.getInt32(at + 8) * 2 ** 32 + u32(at + 12) : view.getInt32(at + 4);
      if (from < 0) continue; // a pause before the clip starts
      const long = v1 ? u32(at) * 2 ** 32 + u32(at + 4) : u32(at);
      zero = Math.max(zero, from);
      /* An ending that was trimmed off is still in the file too. A video of several parts has hidden middles: not one to read. */
      if (long && ticks) stop = from + (long / ticks) * scale;
      if (++parts > 1) return null;
    }
    const end = (stop - zero) / scale;
    for (const s of samples) s.pts = (s.pts - zero) / scale;
    const shown = samples.map((s) => s.pts).filter((t) => t >= -1e-6 && t < end - 1e-3).sort((a, b) => a - b);
    if (shown.length < 2) return null;
    const gaps = shown.slice(1).map((t, i) => t - shown[i]).filter((g) => g > 0).sort((a, b) => a - b), gap = gaps[Math.floor(gaps.length / 2)];
    if (!gap) return null;
    /* How the player turns it, and flips it like a mirror: one of eight ways, or else it's shown as it is. */
    const at = tkhd.start + (moov[tkhd.start] === 1 ? 52 : 40), way = [0, 4, 12, 16].map((k) => Math.sign(view.getInt32(at + k)));
    const m = Math.abs(way[0] * way[3] - way[1] * way[2]) === 1 && !(way[0] && way[1]) ? way : TURNS[0];
    const turn = { "1,0": 0, "0,1": 90, "-1,0": 180, "0,-1": 270 }[`${m[0]},${m[1]}`];
    const setup = boxes(moov, first.start + 78, first.end).find((x) => x.type === (first.type.startsWith("a") ? "avcC" : "hvcC"));
    if (!setup) return null;
    const bytes = moov.slice(setup.start, setup.end);
    return {
      samples, brand, turn, m, fps: 1 / gap, seconds: Math.min(end, shown[shown.length - 1] + gap), codec: codecName(first.type, bytes), setup: bytes,
      entry: moov.slice(first.at, first.end), width: view.getUint16(first.start + 24), height: view.getUint16(first.start + 26),
    };
  }
  return null;
}

/* The codec's full name, as a browser wants it ("avc1.64002a", "hvc1.2.4.L153.B0"), read from its own settings. */
export function codecName(type, c) {
  const hex = (n) => n.toString(16);
  if (type.startsWith("a")) return `${type}.${[c[1], c[2], c[3]].map((b) => hex(b).padStart(2, "0")).join("")}`;
  let flags = ((c[2] << 24) | (c[3] << 16) | (c[4] << 8) | c[5]) >>> 0, back = 0;
  for (let i = 0; i < 32; i++, flags >>>= 1) back = ((back << 1) | (flags & 1)) >>> 0;
  const more = [...c.subarray(6, 12)];
  while (more.length && !more[more.length - 1]) more.pop();
  return [`${type}.${["", "A", "B", "C"][c[1] >> 6]}${c[1] & 31}`, hex(back), `${c[1] & 32 ? "H" : "L"}${c[12]}`, ...more.map((b) => hex(b).toUpperCase())].join(".");
}

/* Which pictures it takes to show the clip from `from` to `to` (seconds): all from the whole picture before it. */
function neededFor(track, from, to) {
  const { samples } = track;
  let first = -1;
  samples.forEach((s, i) => { if (s.key && (first < 0 || s.pts <= from + 1e-4)) first = i; });
  let last = first;
  for (let i = first; i < samples.length; i++) if (samples[i].pts < to - 1e-4) last = i;
  return { first, last };
}

/* Those pictures, in the file's order. Ones that show before the whole picture it starts at are made from pictures that
   aren't read, so they are left out: Safari's decoder stops at them. */
export function toRead(track, from, to) {
  const { first, last } = neededFor(track, from, to), start = track.samples[first].pts;
  return track.samples.slice(first, last + 1).filter((s, i) => !i || s.pts > start);
}

/* Cutting without redrawing: a clip can only start at a whole picture, so this starts at the one at or before `from`, and
   ends at the last place where every picture so far is there. { samples, start, end } in seconds; what is outside it is
   not in the new file. */
export function cutAt(track, from, to) {
  const all = toRead(track, from, to), start = all[0].pts;
  const order = new Map(all.map((s) => s.pts).sort((a, b) => a - b).map((t, i) => [t, i]));
  let whole = 1, latest = start;
  all.forEach((s, i) => {
    latest = Math.max(latest, s.pts);
    if (latest < to - 1e-4 && order.get(latest) === i) whole = i + 1;
  });
  const samples = all.slice(0, whole);
  return { samples, start, end: samples.reduce((a, s) => Math.max(a, s.pts), start) + 1 / track.fps };
}

/* ---------- writing ---------- */

const u32 = (...n) => { const v = new DataView(new ArrayBuffer(4 * n.length)); n.forEach((x, i) => v.setUint32(4 * i, x >>> 0)); return new Uint8Array(v.buffer); };
const u16 = (...n) => { const v = new DataView(new ArrayBuffer(2 * n.length)); n.forEach((x, i) => v.setUint16(2 * i, x & 0xffff)); return new Uint8Array(v.buffer); };
const text = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const join = (parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) (out.set(p, at), (at += p.length));
  return out;
};
const box = (type, ...parts) => {
  const body = join(parts);
  return join([u32(body.length + 8), text(type), body]);
};
const matrix = (m, w, h) => {
  const [a, b, c, d] = m, one = 65536, [x, y] = moveBy(m, w, h);
  return u32(a * one, b * one, 0, c * one, d * one, 0, x * one, y * one, 0x40000000);
};
/* The same number in a row, as [how many, number] pairs. */
const inRuns = (list) => list.reduce((out, x) => { const l = out[out.length - 1]; if (l && l[1] === x) l[0]++; else out.push([1, x]); return out; }, []);

/* A description of H.264 pictures, from the encoder's own settings (its "avcC" bytes). */
export const h264Entry = (w, h, setup) => box("avc1", u32(0), u16(0, 1), u32(0, 0, 0, 0), u16(w, h), u32(0x480000, 0x480000, 0), u16(1), new Uint8Array(32), u16(24, 0xffff), box("avcC", setup));

/* A new clip from pictures in decoding order: samples [{ data (bytes or a piece of a file), size, pts (seconds), key }].
   width and height are the pictures' own; turn, or m with a flip in it, is how the player turns them. Resolves to { blob, seconds }. */
export function writeMovie({ samples, entry, width, height, turn = 0, m = TURNS[turn], brand = "isom" }) {
  const scale = 90000, qt = brand === "qt  ";
  const zero = Math.min(...samples.map((s) => s.pts)), show = samples.map((s) => Math.round((s.pts - zero) * scale));
  const order = [...show].sort((a, b) => a - b), steps = order.slice(1).map((t, i) => t - order[i]);
  steps.push([...steps].sort((a, b) => a - b)[Math.floor(steps.length / 2)] || Math.round(scale / 30));
  const late = show.map((t, i) => t - order[i]), shift = Math.max(0, -Math.min(...late)), total = steps.reduce((a, b) => a + b, 0);
  const keys = samples.flatMap((s, i) => (s.key ? [i + 1] : []));
  const PER = 30, chunks = Math.ceil(samples.length / PER), left = samples.length - PER * (chunks - 1);
  const place = (from) => {
    const at = [];
    let p = from;
    samples.forEach((s, i) => { if (i % PER === 0) at.push(p); p += s.size; });
    return at;
  };
  const headers = (from) => scrubMoov(join([
    box("mvhd", u32(0, 0, 0, scale, total, 0x10000), u16(0x100, 0), u32(0, 0), matrix(TURNS[0], 0, 0), new Uint8Array(24), u32(2)),
    box("trak",
      box("tkhd", u32(3, 0, 0, 1, 0, total, 0, 0), u16(0, 0, 0, 0), matrix(m, width, height), u32(width * 65536, height * 65536)),
      ...(shift ? [box("edts", box("elst", u32(0, 1, total, shift, 0x10000)))] : []),
      box("mdia",
        box("mdhd", u32(0, 0, 0, scale, total), u16(0x55c4, 0)),
        box("hdlr", u32(0, 0), text("vide"), u32(0, 0, 0), new Uint8Array(1)),
        box("minf",
          box("vmhd", u32(1), u16(0, 0, 0, 0)),
          box("dinf", box("dref", u32(0, 1), box("url ", u32(1)))),
          box("stbl",
            box("stsd", u32(0, 1), entry),
            box("stts", u32(0, inRuns(steps).length), u32(...inRuns(steps).flat())),
            ...(late.some(Boolean) ? [box("ctts", u32(0, inRuns(late).length), u32(...inRuns(late.map((x) => x + shift)).flat()))] : []),
            ...(keys.length < samples.length ? [box("stss", u32(0, keys.length), u32(...keys))] : []),
            box("stsc", chunks > 1 && left !== PER ? u32(0, 2, 1, PER, 1, chunks, left, 1) : u32(0, 1, 1, chunks > 1 ? PER : left, 1)),
            box("stsz", u32(0, 0, samples.length), u32(...samples.map((s) => s.size))),
            box("stco", u32(0, chunks), u32(...place(from)))))))]));
  const ftyp = box("ftyp", text(qt ? "qt  " : "isom"), u32(0x200), text(qt ? "qt  " : "isomiso2avc1mp41")), size = samples.reduce((n, s) => n + s.size, 0);
  /* The headers are as long wherever the pictures start, so they are made once to be measured, and once to be kept. */
  const head = headers(headers(0).length + ftyp.length + 16);
  return { blob: new Blob([ftyp, u32(head.length + 8), text("moov"), head, u32(size + 8), text("mdat"), ...samples.map((s) => s.data)], { type: qt ? "video/quicktime" : "video/mp4" }), seconds: total / scale };
}
