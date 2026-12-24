/* Makes public/models/sound.bin, the land of the rink map: our own small Puget Sound, its shores drawn by hand (the
   drawing: design/new-look/map3d.js). Run it again when a rink is added, so its ground is flat: node tools/sound.mjs.
   Nothing is fetched. */
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { at, hash, ss, fbm, ridge, bend, GRID, spot, standing, pack } from "../public/js/map/ground.js";

const P = (...a) => a.map(([la, lo]) => at(la, -122 - lo));
/* The shores: the Sound from its east side down and its west side back up, the lakes, and the islands. */
const SOUND = P([48.2, .30], [48.05, .22], [47.985, .235], [47.95, .30], [47.87, .335], [47.81, .385], [47.75, .385], [47.70, .40], [47.665, .43], [47.635, .395], [47.607, .345], [47.582, .35], [47.596, .39], [47.575, .418], [47.53, .395], [47.50, .38], [47.45, .37], [47.40, .335], [47.35, .325], [47.33, .37], [47.305, .42], [47.28, .42], [47.262, .435], [47.295, .49], [47.315, .54], [47.26, .552], [47.20, .575], [47.15, .63], [47.09, .71], [46.95, .80], [46.95, .95], [47.10, .80], [47.18, .665], [47.255, .578], [47.30, .59], [47.34, .565], [47.42, .54], [47.50, .505], [47.54, .515], [47.555, .60], [47.55, .655], [47.575, .645], [47.60, .60], [47.66, .605], [47.72, .565], [47.80, .495], [47.89, .505], [47.925, .55], [47.92, .62], [47.86, .60], [47.78, .66], [47.70, .76], [47.60, .92], [47.75, .86], [47.90, .70], [48.2, .72]);
const LAKES = [P([47.765, .27], [47.74, .235], [47.70, .215], [47.64, .212], [47.60, .20], [47.55, .185], [47.505, .20], [47.50, .235], [47.55, .262], [47.60, .285], [47.64, .275], [47.69, .262], [47.73, .285]), P([47.66, .10], [47.65, .075], [47.60, .068], [47.565, .06], [47.565, .095], [47.61, .11])];
const ISLES = [P([47.71, .55], [47.70, .515], [47.65, .50], [47.60, .505], [47.585, .545], [47.63, .575], [47.68, .575]), P([47.51, .47], [47.47, .44], [47.40, .455], [47.385, .395], [47.35, .43], [47.335, .50], [47.40, .515], [47.47, .505]), P([47.592, .235], [47.575, .213], [47.535, .215], [47.53, .235], [47.56, .25]), P([48.2, .60], [48.05, .39], [47.975, .36], [47.93, .43], [48.0, .55], [48.2, .72])];

const seg = (px, pz, a, b) => {
  const vx = b[0] - a[0], vz = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * vx + (pz - a[1]) * vz) / (vx * vx + vz * vz)));
  return Math.hypot(px - a[0] - vx * t, pz - a[1] - vz * t);
};
const poly = (px, pz, S) => {
  let d = 1e9, inn = false;
  for (let i = 0, j = S.length - 1; i < S.length; j = i++) {
    d = Math.min(d, seg(px, pz, S[j], S[i]));
    if (S[i][1] > pz !== S[j][1] > pz && px < ((S[j][0] - S[i][0]) * (pz - S[i][1])) / (S[j][1] - S[i][1]) + S[i][0]) inn = !inn;
  }
  return inn ? -d : d;
};
/* How far onto land: + inland, - on water. */
export const land = (x, z) => {
  let d = poly(x, z, SOUND);
  for (const l of LAKES) d = Math.min(d, poly(x, z, l));
  for (const s of ISLES) d = Math.max(d, -poly(x, z, s));
  return d;
};
const data = JSON.parse(readFileSync(new URL("../data/rinks.json", import.meta.url), "utf8")), rinks = [...standing(data.rinks || data).values()];
const height = (x, z) => {
  const near = Math.min(...rinks.map((p) => Math.hypot(x - p[0], z - p[1]) / 6)), d = land(x, z) + (fbm(x * 0.5, z * 0.5) - 0.5) * 1.1;
  if (d < 0) return Math.max(-1.2, d * 0.5);
  const e = ss(33, 62, x), w = ss(-34, -66, x) * ss(46, 0, Math.abs(z + 5)), n = ss(-58, -84, z);
  return 0.25 + ss(0, 1.6, d) * 0.45 + fbm(x * 0.16, z * 0.16) * 1.3 * ss(0, 5, d)
    + (ridge(x * 0.085, z * 0.085) ** 2 * 15 + ridge(x * 0.2, z * 0.2) * 4.5) * (e * 1.05 + w * 1.25 + n * 0.55) * ss(0.8, 1.9, near) + (e + w) * 1.5;
};
const CITIES = [[47.61, -122.33, 9], [47.60, -122.19, 6], [47.25, -122.45, 7], [47.98, -122.21, 5], [47.47, -122.22, 6], [47.57, -122.63, 4], [47.80, -122.30, 6], [47.69, -122.15, 5]].map(([la, lo, r]) => [...at(la, lo), r * 1.3]);

const heights = Array.from({ length: (GRID.NX + 1) * (GRID.NZ + 1) }, (_, i) => height(...spot(i))), trees = [], lights = [];
for (let i = 0; i < 24000; i++) {
  const x = -70 + hash(i, 11) * 150, z = -112 + hash(i, 12) * 175, q = land(x, z), near = Math.min(...rinks.map((p) => Math.hypot(x - p[0], (z - p[1]) * 1.2)));
  if (q <= 0.3 || near <= 5.5) continue;
  const y = height(x, z);
  if (q > 0.8 && near > 7.4 && y < 8 && fbm(x * 0.22 + 9, z * 0.22) > 0.47 && trees.length < 2600) trees.push([x, y + bend(z), z, 0.5 + hash(i, 13) * 0.55]);
  if (Math.max(...CITIES.map(([cx, cz, r]) => 1 - Math.hypot(x - cx, z - cz) / r)) > hash(i, 14) * 0.95) lights.push([x + hash(i, 15), y + 0.45 + bend(z), z + hash(i, 16)]);
}
const out = gzipSync(Buffer.from(pack({ heights, trees, lights })), { level: 9 });
writeFileSync(new URL("../public/models/sound.bin", import.meta.url), out);
console.log(`sound.bin: ${Math.round(out.length / 1024)} KB, ${trees.length} trees, ${lights.length} lights`);
