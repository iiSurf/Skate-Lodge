/* The 3-D skater doing what a coach did (the owner, 2026-12-01: the skater beside the coach's video is made from the coach's
   own movement). From 19 points of the body in three dimensions (coachclip/moves.js) to the joints of the skater in
   skater.js and soft.js, whose angles poses.js describes. Only directions are used, so the skater keeps its own shape.
   A single camera guesses depth, so this is a likeness to learn from, not a measurement, and the page says so.
   Plain numbers in, plain numbers out: it runs in Node too (tests/coachshow.test.js). */

const NOSE = 0, EAR = [1, 2], SH = [3, 4], EL = [5, 6], WR = [7, 8], HIP = [9, 10], KN = [11, 12], AN = [13, 14], HEEL = [15, 16], TOE = [17, 18];
const POINTS = 19;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a, or = [0, 1, 0]) => (len(a) > 1e-6 ? mul(a, 1 / len(a)) : or);
const mix = (a, b, t) => add(mul(a, 1 - t), mul(b, t));
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const ease = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/* A turned frame is its three axes, [right-to-left, up, forward]: the skater's left is +x, and they face +z. */
const frame = (x, y) => { const up = unit(y), side = unit(sub(x, mul(up, dot(x, up))), [1, 0, 0]); return [side, up, cross(side, up)]; };
const into = (F, v) => [dot(F[0], v), dot(F[1], v), dot(F[2], v)]; // a direction in the room, seen from inside the frame
/* One frame's turn, seen from inside another, as the [x, y, z] angles the poses use (turned about x, then y, then z). */
function angles(outer, inner) {
  const c = inner.map((a) => into(outer, a)), y = Math.asin(clamp(c[2][0], -1, 1));
  return Math.abs(c[2][0]) < 0.9999 ? [Math.atan2(-c[2][1], c[2][2]), y, Math.atan2(-c[1][0], c[0][0])] : [Math.atan2(c[1][2], c[1][1]), y, 0];
}
/* A limb hanging from `outer` and pointing along d, swung there the shortest way, with no twist of its own. */
function limb(outer, d) {
  const v = into(outer, d), axis = [-v[2], 0, v[0]], s = Math.hypot(v[0], v[2]), a = Math.atan2(s, -v[1]);
  if (s < 1e-6) return v[1] <= 0 ? outer : [outer[0], mul(outer[1], -1), mul(outer[2], -1)];
  const k = mul(axis, 1 / s), turned = (p) => add(add(mul(p, Math.cos(a)), mul(cross(k, p), Math.sin(a))), mul(k, dot(k, p) * (1 - Math.cos(a))));
  return [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((e) => { const t = turned(e); return add(add(mul(outer[0], t[0]), mul(outer[1], t[1])), mul(outer[2], t[2])); });
}

/* The skater's joints for one moment: pts is 19 points [x, y, z] (across, up, toward the camera), lift how far off the ice. */
export function poseFrom(pts, lift = 0) {
  const both = (k) => mid(pts[k[0]], pts[k[1]]), up = [0, 1, 0], q = {};
  const spine = unit(sub(both(SH), both(HIP)));
  /* Which way they face: across the hips, helped by the shoulders. */
  const across = unit(add(unit(sub(pts[HIP[0]], pts[HIP[1]]), [1, 0, 0]), mul(unit(sub(pts[SH[0]], pts[SH[1]]), [1, 0, 0]), 0.5)), [1, 0, 0]);
  const ahead = cross(across, up), ry = Math.atan2(ahead[0], ahead[2]);
  const room = [[Math.cos(ry), 0, -Math.sin(ry)], up, [Math.sin(ry), 0, Math.cos(ry)]];
  /* The hips lean part of the way the back does; the back does the rest. */
  const hips = frame(sub(pts[HIP[0]], pts[HIP[1]]), mix(up, spine, 0.4)), chest = frame(sub(pts[SH[0]], pts[SH[1]]), spine);
  q.hips = angles(room, hips);
  q.torso = angles(hips, chest).map((a, i) => clamp(a, i === 1 ? -0.9 : -1.5, i === 1 ? 0.9 : 1.5));
  const face = sub(pts[NOSE], both(EAR)), looks = frame(sub(pts[EAR[0]], pts[EAR[1]]), cross(face, sub(pts[EAR[0]], pts[EAR[1]])));
  q.head = angles(chest, looks).map((a) => clamp(a * 0.7, -0.8, 0.8));

  const feet = [], legs = [];
  ["l", "r"].forEach((n, i) => {
    const arm = limb(chest, unit(sub(pts[EL[i]], pts[SH[i]]), [0, -1, 0]));
    q[`${n}ua`] = angles(chest, arm);
    q[`${n}fa`] = angles(arm, limb(arm, unit(sub(pts[WR[i]], pts[EL[i]]), mul(arm[1], -1))));
    /* A knee only bends one way, about the line across the thigh: taken from the bend itself when there's enough of one, or
       else from the hips. */
    const thigh = unit(sub(pts[KN[i]], pts[HIP[i]]), [0, -1, 0]), shin = unit(sub(pts[AN[i]], pts[KN[i]]), thigh);
    const bend = Math.acos(clamp(dot(thigh, shin), -1, 1)), hinge = unit(cross(thigh, shin), hips[0]), swung = limb(hips, thigh);
    const level = sub(hips[0], mul(thigh, dot(hips[0], thigh))), plain = len(level) > 0.35 ? unit(level) : swung[0];
    const side = dot(hinge, plain) > 0 ? unit(mix(plain, hinge, ease(bend, 0.25, 0.8) * 0.7), plain) : plain;
    const leg = frame(side, mul(thigh, -1)), knee = clamp(dot(hinge, leg[0]) >= -0.2 ? bend : 0, 0, 2.3);
    q[`${n}th`] = angles(hips, leg);
    q[`${n}shn`] = [knee, 0, 0];
    const c = Math.cos(knee), s = Math.sin(knee), low = [leg[0], add(mul(leg[1], c), mul(leg[2], s)), add(mul(leg[2], c), mul(leg[1], -s))];
    /* Where this ankle is, on the skater's own legs, with the hips 1 m up. */
    const hip = add(mul(hips[0], i ? -0.075 : 0.075), mul(hips[1], -0.04));
    feet.push(1 + hip[1] - 0.43 * leg[1][1] - 0.33 * low[1][1]);
    legs.push({ n, i, low });
  });
  const lowest = Math.min(...feet);
  for (const { n, i, low } of legs) {
    /* The skate on the ice is flat on it; one in the air points where the foot does. */
    const foot = unit(sub(pts[TOE[i]], pts[HEEL[i]]), low[2]), flat = (1 - ease(feet[i] - lowest, 0.03, 0.16)) * (lift > 0.02 ? 0 : 1);
    const along = unit([foot[0], foot[1] * (1 - flat), foot[2]], low[2]), side = unit(cross(low[1], along), low[0]);
    q[`${n}ft`] = angles(low, [side, cross(along, side), along]).map((a, k) => (k ? clamp(a, -0.5, 0.5) : clamp(a, -0.7, 1.0)));
  }
  /* An ankle is 20 cm over the ice when its skate stands on it. */
  q.root = { y: 0.2 - lowest + lift, ry, lean: 0 };
  return q;
}

/* The whole movement: at(seconds) gives the joints at that moment. moves is { fps, air: [from, to] or null, frames }. */
export function follow(moves) {
  const n = moves.frames.length, pts = Array.from({ length: n }, (_, i) => (moves.frames[i] ? Array.from({ length: POINTS }, (_, k) => moves.frames[i].slice(3 * k, 3 * k + 3)) : null));
  /* Pictures where nobody was found take the way between the ones around them. */
  const known = pts.flatMap((p, i) => (p ? [i] : []));
  if (!known.length) return null;
  for (let i = 0, k = 0; i < n; i++) {
    if (pts[i]) continue;
    while (k + 1 < known.length && known[k + 1] < i) k++;
    const a = known[k] < i ? known[k] : known[0], b = known[k] < i && k + 1 < known.length ? known[k + 1] : a;
    pts[i] = moves.frames[a] && a === b ? pts[a] : pts[a].map((p, j) => mix(p, pts[b][j], (i - a) / (b - a)));
  }
  /* A little smoothing: the tracker's points tremble. */
  const soft = pts.map((p, i) => p.map((v, j) => add(mul(v, 0.5), mul(add(pts[Math.max(0, i - 1)][j], pts[Math.min(n - 1, i + 1)][j]), 0.25))));
  /* How high a jump goes follows from how long it lasts: g t² / 8. */
  const [a, b] = moves.air || [0, 0], air = Math.min(0.9, (b - a) / moves.fps), high = (9.81 * air * air) / 8;
  /* How far from the middle a hand or a foot ever goes, whichever way it's turned, in metres. */
  const reach = soft.reduce((m, p) => p.reduce((a, v) => Math.max(a, Math.hypot(v[0], v[2]) / 1000), m), 0);
  return {
    seconds: n / moves.fps,
    high,
    reach,
    at(seconds) {
      const f = clamp(seconds * moves.fps, 0, n - 1), i = Math.floor(f), j = Math.min(n - 1, i + 1), u = moves.air ? clamp((f - a) / (b - a), 0, 1) : 0;
      return poseFrom(soft[i].map((p, k) => mix(p, soft[j][k], f - i)), 4 * high * u * (1 - u));
    },
  };
}
