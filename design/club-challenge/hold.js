/* How a skater holds a stuffed animal. Each hold says where the toy is, seen from the skater's chest, and where on it each hand goes;
   the arms are worked out from that, so the mittens stay on the toy while one hold turns into another. */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { plush, FIT } from "./plush.js";
const V = (a) => new THREE.Vector3(...a), mix = (a, b, t) => a + (b - a) * t, mixes = (a, b, t) => a.map((x, i) => mix(x, b[i], t)), ease = (t) => ((t = Math.min(1, Math.max(0, t))), t * t * (3 - 2 * t));
export const TALL = 0.47; // metres
/* at, turn: the toy. l, r: the palms (null: that arm is free). el, er: which way the elbows go. head, chest: added to the pose. */
export const HOLDS = {
  two: { at: [0, -0.03, 0.3], turn: [-0.05, 0, 0], l: [0.118, 0.115, 0.335], r: [-0.118, 0.115, 0.335], el: [0.7, -1, -0.5], er: [-0.7, -1, -0.5], head: [0.06, 0, 0], chest: [-0.03] },
  one: { at: [0.13, 0.09, 0.2], turn: [-0.05, -0.12, 0.16], l: [0.07, 0.15, 0.32], r: null, el: [1, -0.75, -0.1], er: [-0.7, -1, -0.5], head: [0, 0, 0.05], chest: [-0.02] },
  /* Up and out in front, the elbows wide and forward: a head this big has no room for arms that go straight up (the owner saw them go into it, 2026-12-25; gaps.mjs measures it). */
  up: { at: [0, 0.752, 0.355], turn: [-0.06, 0, 0], l: [0.138, 0.767, 0.325], r: [-0.138, 0.767, 0.325], el: [1, -0.32, 0.45], er: [-1, -0.32, 0.45], head: [-0.07, 0, 0], chest: [-0.14] },
  hug: { at: [-0.02, 0.0, 0.205], turn: [0.02, 0.1, -0.13], l: [-0.07, 0.12, 0.33], r: [0.05, 0.19, 0.33], el: [1, -0.5, 0.25], er: [-1, -0.45, 0.25], head: [0.12, 0.1, 0.24], chest: [0.03], shut: 1 },
  down: { at: [-0.25, -0.46, 0.12], turn: [0, -0.1, 0.38], l: null, r: [-0.33, -0.05, 0.1], el: [0.7, -1, -0.5], er: [-0.6, -0.4, -1], head: [0, 0, 0], chest: [0] },
};
/* The turn of an upper arm (or a forearm, in its own arm's space) that points it along d. */
const aim = (d) => { const z = Math.asin(Math.max(-1, Math.min(1, d.x))); return [Math.atan2(-d.z, -d.y), 0, z]; };
function arm(build, side, to, pole) {
  const s = side === "l" ? 1 : -1, a = 0.27 * build.arms, b = 0.245 * build.arms + 0.055, T = V(to);
  let up = 0, out = null;
  for (let i = 0; i < 3; i++) {
    const S = new THREE.Vector3((build.shx - build.rise[0] * up) * s, build.shy + build.rise[1] * up, -0.006), D = T.clone().sub(S), n = Math.min(D.length(), (a + b) * 0.998), dir = D.normalize();
    const along = (a * a - b * b + n * n) / (2 * n), off = Math.sqrt(Math.max(0, a * a - along * along)), P = V(pole).addScaledVector(dir, -V(pole).dot(dir)).normalize();
    const E = dir.clone().multiplyScalar(along).addScaledVector(P, off), F = dir.clone().multiplyScalar(n).sub(E).normalize(), ua = aim(E.clone().normalize());
    const R = new THREE.Quaternion().setFromEuler(new THREE.Euler(...ua));
    out = [ua, aim(F.applyQuaternion(R.clone().invert()))];
    up = THREE.MathUtils.smoothstep(new THREE.Vector3(0, -1, 0).applyQuaternion(R).y, -0.1, 0.95);
  }
  return out;
}
/* The hold at a moment, from [seconds, hold] in turn: each change takes `soft` seconds. */
export function holdAt(keys, t, soft = 1.7) {
  let i = 0;
  while (i < keys.length - 1 && t >= keys[i + 1][0]) i++;
  const B = HOLDS[keys[i][1]], A = HOLDS[keys[Math.max(0, i - 1)][1]], w = i ? ease((t - keys[i][0]) / soft) : 1, o = {};
  for (const k of ["at", "turn", "el", "er", "head", "chest"]) o[k] = mixes(A[k], B[k], w);
  for (const k of ["l", "r"]) { o[k] = A[k] && B[k] ? mixes(A[k], B[k], w) : B[k] || A[k]; o[k + "w"] = mix(A[k] ? 1 : 0, B[k] ? 1 : 0, w); }
  o.shut = mix(A.shut || 0, B.shut || 0, ease((w - 0.45) / 0.4));
  /* From a hug to overhead the toy swings out in front, never through the face. */
  const lift = Math.abs(A.at[1] - B.at[1]) > 0.5 ? Math.sin(Math.PI * w) * 0.17 : 0;
  for (const k of ["at", "l", "r"]) if (o[k]) o[k] = [o[k][0], o[k][1], o[k][2] + lift];
  return o;
}
/* The same hold for a toy that isn't shaped like the teddy bear. Overhead there is room, so nothing changes there. */
export function fitted(h, id) {
  const { low = 0, hands = [0, 0] } = FIT[id] || {}, w = 1 - ease((h.at[1] - 0.2) / 0.4), down = ([x, y, z], dy, dz) => [x, y + dy * w, z + dz * w];
  return { ...h, at: down(h.at, -low, 0), l: h.l && down(h.l, hands[0] - low, hands[1]), r: h.r && down(h.r, hands[0] - low, hands[1]) };
}
/* Puts the arms, head and chest of a hold into a pose. */
export function take(q, h, build) {
  for (const s of ["l", "r"]) {
    const w = h[s + "w"];
    if (!w || !h[s]) continue;
    const [ua, fa] = arm(build, s, h[s], h["e" + s]);
    q[s + "ua"] = mixes([0, 1, 2].map((i) => q[s + "ua"]?.[i] || 0), ua, w);
    q[s + "fa"] = mixes([0, 1, 2].map((i) => q[s + "fa"]?.[i] || 0), fa, w);
    q[s + "hand"] = mixes([0, 1, 2].map((i) => q[s + "hand"]?.[i] || 0), [0, 0, 0], w);
  }
  q.head = [0, 1, 2].map((i) => (q.head?.[i] || 0) + h.head[i]);
  q.torso = [0, 1, 2].map((i) => (q.torso?.[i] || 0) + (h.chest[i] || 0));
  return q;
}
/* The toy itself, for a skater made by softSkater: hang it on their chest and move it with place(hold, sway). */
export function toyFor(sk, id) {
  const g = plush(id), box = new THREE.Group();
  g.scale.setScalar(TALL);
  box.add(g);
  sk.torso.add(box);
  return { g: box, place: (h, sway = 0) => { box.position.set(...h.at); box.rotation.set(h.turn[0] + sway * 0.5, h.turn[1], h.turn[2] + sway); } };
}
