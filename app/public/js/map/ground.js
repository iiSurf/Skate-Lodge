/* The land of the rink map (design/rink-map-night.jpg, the owner's yes 2026-12-24): where a rink's latitude and longitude
   fall on our own small model of Puget Sound, and how the ground file is laid out. Pure, with no drawing in it: the page
   (sound.js), the tool that makes public/models/sound.bin (tools/sound.mjs) and the tests share it. Kilometres, north is
   -z. No map company is asked for anything. */

const KX = 75.3, KZ = 111;
export const at = (lat, lng) => [(lng + 122.28) * KX, -(lat - 47.55) * KZ];

export const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const sm = (t) => t * t * (3 - 2 * t);
export const ss = (a, b, x) => sm(Math.max(0, Math.min(1, (x - a) / (b - a))));
export const noise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), u = sm(x - i), v = sm(y - j);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
};
export const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3) * 0.17;
export const ridge = (x, y) => 1 - Math.abs(noise(x, y) * 2 - 1);

/* The far end of the land rolls away, so there is a horizon and a sky. */
export const bend = (z) => -((Math.max(0, -z - 44) ** 2) * 0.0125);

/* The grid: heights at NX + 1 by NZ + 1 places over W by D kilometres, each nudged a little so no line shows. */
export const GRID = { W: 190, D: 250, NX: 210, NZ: 270, X: 4, Z: -22 };
export const spot = (i) => {
  const c = i % (GRID.NX + 1), r = Math.floor(i / (GRID.NX + 1));
  return [GRID.X - GRID.W / 2 + (c * GRID.W) / GRID.NX + (hash(i, 1) - 0.5) * 0.35, GRID.Z - GRID.D / 2 + (r * GRID.D) / GRID.NZ + (hash(i, 2) - 0.5) * 0.35];
};

/* Where each rink stands: its own place, with rinks closer than a rink is wide eased apart so each can be tapped. The same
   rinks give the same places whatever order they come in. */
export function standing(rinks) {
  const list = rinks.filter((r) => Number.isFinite(r?.lat) && Number.isFinite(r?.lng)).map((r) => ({ id: r.id, p: at(r.lat, r.lng) })).sort((a, b) => (a.id < b.id ? -1 : 1));
  for (let k = 0; k < 90; k++) for (const a of list) for (const b of list) {
    if (a === b) continue;
    const dx = a.p[0] - b.p[0], dz = (a.p[1] - b.p[1]) * 0.8, d = Math.hypot(dx, dz) || 0.1, m = 13.2 - d;
    if (m <= 0) continue;
    const q = (m * 0.12) / d;
    a.p[0] += dx * q;
    a.p[1] += dz * q;
    b.p[0] -= dx * q;
    b.p[1] -= dz * q;
  }
  return new Map(list.map((r) => [r.id, r.p]));
}

/* sound.bin: "SKLM", then how many heights, trees and lights, then each as whole numbers: heights in 1/500 km, places in
   1/200 km, a tree's size in 1/1000. Pressed (gzip) on disk. */
const MARK = 0x4d4c4b53;
export function pack({ heights, trees, lights }) {
  const b = new ArrayBuffer(16 + heights.length * 2 + trees.length * 8 + lights.length * 6), v = new DataView(b);
  [MARK, heights.length, trees.length, lights.length].forEach((n, i) => v.setUint32(i * 4, n, true));
  let o = 16;
  const put = (n) => (v.setInt16(o, Math.round(n), true), (o += 2));
  for (const h of heights) put(h * 500);
  for (const [x, y, z, k] of trees) put(x * 200), put(y * 200), put(z * 200), put(k * 1000);
  for (const [x, y, z] of lights) put(x * 200), put(y * 200), put(z * 200);
  return b;
}
export function unpack(b) {
  const v = new DataView(b), [mark, h, t, l] = [0, 4, 8, 12].map((i) => v.getUint32(i, true));
  if (mark !== MARK || h !== (GRID.NX + 1) * (GRID.NZ + 1) || b.byteLength !== 16 + h * 2 + t * 8 + l * 6) throw new Error("not the map's ground");
  let o = 16;
  const get = (k) => { const n = v.getInt16(o, true) / k; o += 2; return n; };
  return {
    heights: Float32Array.from({ length: h }, () => get(500)),
    trees: Array.from({ length: t }, () => [get(200), get(200), get(200), get(1000)]),
    lights: Array.from({ length: l }, () => [get(200), get(200), get(200)]),
  };
}
/* The ground's height at a place, from the nearest of the grid's. */
export function heightAt(heights, x, z) {
  const c = Math.max(0, Math.min(GRID.NX, Math.round(((x - GRID.X + GRID.W / 2) * GRID.NX) / GRID.W))), r = Math.max(0, Math.min(GRID.NZ, Math.round(((z - GRID.Z + GRID.D / 2) * GRID.NZ) / GRID.D)));
  return heights[r * (GRID.NX + 1) + c];
}
