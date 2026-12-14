/* A clip's exact frame rate, read from its file's timing table (the "stts" box of an MP4 or MOV, which is what iPhones
   record). Only the file's headers are read, never the picture, and every size is checked against the file, with caps,
   so a broken or hostile file gives null rather than a hang. Runs on the phone; nothing is sent anywhere. */

const MAX_MOOV = 64 * 1024 * 1024; // the headers of an hour of video are far smaller than this
const MAX_BOXES = 20000;

/* The boxes inside view[start, end): [{ type, start, end }] where start is just after the header. */
function boxes(view, start, end) {
  const out = [];
  for (let p = start, n = 0; p + 8 <= end && n < MAX_BOXES; n++) {
    let size = view.getUint32(p);
    const type = String.fromCharCode(view.getUint8(p + 4), view.getUint8(p + 5), view.getUint8(p + 6), view.getUint8(p + 7));
    let header = 8;
    if (size === 1) {
      if (p + 16 > end) break;
      size = view.getUint32(p + 8) * 2 ** 32 + view.getUint32(p + 12);
      header = 16;
    } else if (size === 0) size = end - p;
    if (size < header || p + size > end) break;
    out.push({ type, start: p + header, end: p + size });
    p += size;
  }
  return out;
}

const child = (view, box, type) => boxes(view, box.start, box.end).filter((b) => b.type === type);
const path = (view, box, types) => types.reduce((found, t) => found.flatMap((b) => child(view, b, t)), [box]);

/* When the clip was made, from the movie header (seconds since 1904, in UTC), or null if it is missing or makes no sense
   (before 2005 or more than a day in the future). */
export function createdFromMoov(buffer, now = Date.now()) {
  try {
    const view = new DataView(buffer), mvhd = boxes(view, 0, buffer.byteLength).find((b) => b.type === "mvhd");
    if (!mvhd || mvhd.end - mvhd.start < 12) return null;
    const v1 = view.getUint8(mvhd.start) === 1;
    const secs = v1 ? view.getUint32(mvhd.start + 4) * 2 ** 32 + view.getUint32(mvhd.start + 8) : view.getUint32(mvhd.start + 4);
    const ms = (secs - 2082844800) * 1000;
    return ms > Date.UTC(2005, 0, 1) && ms < now + 86400000 ? new Date(ms) : null;
  } catch {
    return null;
  }
}

/* From a "moov" box's bytes: { fps, frames, seconds, created } for the first video track, or null. fps uses the middle gap
   between frames, counting every frame and leaving out the first, because phones often stretch the first and last frame
   and a clip with uneven timing has many short entries (second look, 2026-12-05). */
export function timingFromMoov(buffer) {
  try {
    const view = new DataView(buffer), moov = { start: 0, end: buffer.byteLength };
    for (const trak of child(view, moov, "trak")) {
      const hdlr = path(view, trak, ["mdia", "hdlr"])[0];
      if (!hdlr || hdlr.end - hdlr.start < 12) continue;
      const kind = String.fromCharCode(...new Uint8Array(buffer, hdlr.start + 8, 4));
      if (kind !== "vide") continue;
      const mdhd = path(view, trak, ["mdia", "mdhd"])[0];
      const stts = path(view, trak, ["mdia", "minf", "stbl", "stts"])[0];
      if (!mdhd || !stts) continue;
      const v1 = view.getUint8(mdhd.start) === 1;
      const scale = view.getUint32(mdhd.start + (v1 ? 20 : 12));
      const entries = view.getUint32(stts.start + 4);
      if (!scale || entries > (stts.end - stts.start - 8) / 8) continue;
      let frames = 0, ticks = 0;
      const gaps = [];
      for (let k = 0; k < entries; k++) {
        const count = view.getUint32(stts.start + 8 + k * 8), delta = view.getUint32(stts.start + 12 + k * 8);
        frames += count;
        ticks += count * delta;
        if (count > 0 && delta > 0) gaps.push([delta, count, k]);
      }
      if (gaps.length && gaps[0][2] === 0 && gaps.reduce((n, g) => n + g[1], 0) > 1) gaps[0][1] -= 1;
      const counted = gaps.reduce((n, g) => n + g[1], 0);
      gaps.sort((a, b) => a[0] - b[0]);
      let common = 0;
      for (let k = 0, seen = 0; k < gaps.length; k++) if ((seen += gaps[k][1]) > Math.floor((counted - 1) / 2)) { common = gaps[k][0]; break; }
      if (!frames || !common) continue;
      /* No phone films faster than a thousand frames a second; a table that says so is broken or made up (sweep, 2026-12-13). */
      const fps = Math.round((scale / common) * 100) / 100;
      if (!(fps > 0 && fps <= 1000)) continue;
      return { fps, frames, seconds: ticks / scale, created: createdFromMoov(buffer) };
    }
  } catch {
    /* a broken table: fall through */
  }
  return null;
}

/* Finds the "moov" box in a picked file (it can be at the start or the end) and reads its timing. Resolves to null when the
   file isn't an MP4 or MOV, or its headers can't be read. */
export async function readTiming(file) {
  try {
    const size = file.size;
    let p = 0;
    for (let n = 0; n < 1000 && p + 8 <= size; n++) {
      const head = new DataView(await file.slice(p, p + 16).arrayBuffer());
      let boxSize = head.getUint32(0);
      const type = String.fromCharCode(head.getUint8(4), head.getUint8(5), head.getUint8(6), head.getUint8(7));
      let header = 8;
      if (boxSize === 1) (boxSize = head.getUint32(8) * 2 ** 32 + head.getUint32(12)), (header = 16);
      else if (boxSize === 0) boxSize = size - p;
      if (boxSize < header || p + boxSize > size) return null;
      if (type === "moov") {
        if (boxSize > MAX_MOOV) return null;
        return timingFromMoov(await file.slice(p + header, p + boxSize).arrayBuffer());
      }
      p += boxSize;
    }
  } catch {
    /* not readable */
  }
  return null;
}
