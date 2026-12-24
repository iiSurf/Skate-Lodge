/* Makes the hair and face files from hair.py small enough for a phone: node design/blender/small.mjs <from> <to>.
   Each style becomes two files, bare and under the hat, so a phone fetches only the one it draws. Normals are left out
   (js/skill/looks.js works them out from the triangles, as hair.py did), points and triangles are put near each other and
   kept as differences, and the whole is gzipped. unpack() in looks.js reads them back; tests/looks.test.js checks. */
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";
import { gzipSync } from "node:zlib";

const [from, to] = process.argv.slice(2), BITS = 14, TOP = 2 ** BITS - 1;
function read(path) {
  const b = readFileSync(path), buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), len = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
  let at = 4 + len;
  const take = (T, n) => { const a = new T(buf, at, n); at += Math.ceil(a.byteLength / 4) * 4; return a; };
  return head.parts.map((p) => ({ ...p, pos: take(Uint16Array, p.n * 3), nor: take(Int8Array, p.n * 3), skin: take(Uint8Array, p.n * 4), w: take(Uint8Array, p.n * 4), tri: take(Uint16Array, p.t * 3), shade: take(Uint8Array, p.n) }));
}
/* Triangles in the order of a walk from each to a neighbour, and points in the order the triangles first use them. */
function walk({ tri, t, n }) {
  const at = Array.from({ length: n }, () => []);
  for (let i = 0; i < t; i++) for (let k = 0; k < 3; k++) at[tri[i * 3 + k]].push(i);
  const done = new Uint8Array(t), order = [], to = new Int32Array(n).fill(-1), back = [];
  const recent = [];
  let from = 0;
  while (order.length < t) {
    let next = -1, best = -1;
    for (let r = recent.length - 1; r >= Math.max(0, recent.length - 12); r--) for (const i of at[recent[r]]) if (!done[i]) {
      const s = [0, 1, 2].reduce((x, k) => x + (to[tri[i * 3 + k]] >= 0 ? 2 : 0), 0) + r / recent.length;
      if (s > best) [best, next] = [s, i];
    }
    if (next < 0) { while (done[from]) from++; next = from; }
    done[next] = 1;
    order.push(next);
    for (let k = 0; k < 3; k++) { const v = tri[next * 3 + k]; if (to[v] < 0) { to[v] = back.length; back.push(v); } recent.push(v); }
    if (recent.length > 4000) recent.splice(0, 3000);
  }
  return { order, to, back };
}
const zig = (d) => (d < 0 ? -2 * d - 1 : 2 * d);
function pack(parts) {
  const head = [], out = [];
  for (const p of parts) {
    const { order, to, back } = walk(p), n = back.length, planes = [];
    for (let a = 0; a < 3; a++) {
      const lo = new Uint8Array(n), hi = new Uint8Array(n);
      let was = 0;
      back.forEach((v, i) => { const q = Math.round((p.pos[v * 3 + a] / 65535) * TOP), z = zig(q - was); was = q; lo[i] = z & 255; hi[i] = z >> 8; });
      planes.push(lo, hi);
    }
    const shade = new Uint8Array(n), torso = new Uint8Array(n);
    let was = 0;
    back.forEach((v, i) => { shade[i] = (p.shade[v] - was) & 255; was = p.shade[v]; torso[i] = p.w[v * 4 + 1]; });
    const lo = new Uint8Array(p.t * 3), hi = new Uint8Array(p.t * 3);
    let top = 0;
    order.forEach((i, j) => {
      const c = [0, 1, 2].map((k) => to[p.tri[i * 3 + k]]), s = c.indexOf(Math.max(...c)); // the newest point last; the triangle faces the same way
      [c[(s + 1) % 3], c[(s + 2) % 3], c[s]].forEach((v, k) => { const d = top - v; if (d < 0) throw new Error("order"); lo[j * 3 + k] = d & 255; hi[j * 3 + k] = d >> 8; if (v === top) top++; });
    });
    const long = torso.some(Boolean);
    head.push({ name: p.name, mat: p.mat, n, t: p.t, lo: p.lo, size: p.size, ...(p.fade && { fade: 1 }), ...(long && { long: 1 }) });
    out.push(...planes, shade, ...(long ? [torso] : []), lo, hi);
  }
  const h = Buffer.from(JSON.stringify({ bits: BITS, parts: head })), len = Buffer.alloc(4);
  len.writeUInt32LE(h.length);
  return gzipSync(Buffer.concat([len, h, ...out.map((x) => Buffer.from(x))]), { level: 9 });
}
mkdirSync(to, { recursive: true });
let all = 0;
for (const f of readdirSync(from).filter((x) => x.endsWith(".bin"))) {
  const parts = read(`${from}/${f}`), id = f.slice(0, -4), files = id === "face" ? [["face", parts]] : [["bare", id], ["hat", `${id}-hat`]].map(([k, name]) => [name, parts.filter((p) => p.name === k)]);
  for (const [name, ps] of files) {
    const b = pack(ps);
    writeFileSync(`${to}/${name}.bin`, b);
    all += b.length;
    console.log(name, Math.round(b.length / 1024), "KB");
  }
}
console.log("all", Math.round(all / 1024), "KB");
