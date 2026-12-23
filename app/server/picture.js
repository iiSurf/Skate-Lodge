/* A photo or a logo, made safe to keep (SECURITY.md section 7; MESSAGES.md). The page has already drawn it again at a small
   size, but a request can come from anywhere, so the server trusts none of it: it reads the JPEG piece by piece and builds
   a fresh file from only the pieces a picture needs. Where and when it was taken, the phone, an embedded thumbnail, notes,
   and anything stuck on the end are never copied (bytes made to look like part of the picture itself can't be told apart
   without decoding it; they only ever reach a page as a picture). A file that isn't exactly a plain JPEG is refused. No picture library:
   nothing here ever decodes the picture, so a crafted one has nothing to break. */

const SOF = new Set([0xc0, 0xc1, 0xc2]);

/* The fresh copy, or null. */
export function cleanJpeg(file, { bytes = 600000, side = 1600 } = {}) {
  if (!Buffer.isBuffer(file) || file.length < 100 || file.length > bytes || file[0] !== 0xff || file[1] !== 0xd8) return null;
  const keep = [file.subarray(0, 2)];
  let at = 2, size = null, scans = 0;
  while (at + 4 <= file.length) {
    if (file[at] !== 0xff) return null;
    const kind = file[at + 1];
    if (kind === 0xd9) break;
    if (kind === 0xff) {
      at++;
      continue;
    }
    const n = file.readUInt16BE(at + 2), end = at + 2 + n, part = file.subarray(at + 4, end);
    if (n < 2 || end > file.length) return null;
    if ((kind >= 0xe0 && kind <= 0xef) || kind === 0xfe) {
      at = end; // notes about the picture: left out
      continue;
    }
    if (kind === 0xdb ? !tables(part, (p) => (p >> 4 > 1 || (p & 15) > 3 ? Infinity : 1 + (p >> 4 ? 128 : 64))) : kind === 0xc4 ? !codes(part) : kind === 0xdd ? n !== 4 : false) return null;
    if (SOF.has(kind)) {
      if (size || n < 11) return null;
      size = { h: part.readUInt16BE(1), w: part.readUInt16BE(3) };
      if (part[0] !== 8 || (part[5] !== 1 && part[5] !== 3) || n !== 8 + 3 * part[5] || !size.w || !size.h || size.w > side || size.h > side) return null;
    } else if (![0xdb, 0xc4, 0xdd, 0xda].includes(kind)) return null;
    keep.push(file.subarray(at, end));
    at = end;
    if (kind !== 0xda) continue;
    if (!size || part.length < 1 || part.length !== 4 + 2 * part[0] || ++scans > 20) return null;
    /* The picture's own data runs to the next real marker. */
    const from = at;
    while (at + 1 < file.length && !(file[at] === 0xff && file[at + 1] !== 0 && !(file[at + 1] >= 0xd0 && file[at + 1] <= 0xd7))) at++;
    keep.push(file.subarray(from, at));
  }
  if (!scans || file[at] !== 0xff || file[at + 1] !== 0xd9) return null;
  keep.push(Buffer.from([0xff, 0xd9]));
  return Buffer.concat(keep);
}

/* A table's piece holds whole tables and nothing after them. */
function tables(part, length) {
  let i = 0;
  while (i < part.length) i += length(part[i]);
  return i === part.length && i > 0;
}
function codes(part) {
  let i = 0;
  while (i + 17 <= part.length) {
    if (part[i] >> 4 > 1 || (part[i] & 15) > 3) return false;
    let n = 0;
    for (let k = 1; k <= 16; k++) n += part[i + k];
    if (n > 256) return false;
    i += 17 + n;
  }
  return i === part.length && i > 0;
}
