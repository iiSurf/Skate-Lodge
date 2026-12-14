// A made-up Axel as Jump Lab's body points: a stick figure built in code (no person was filmed), seen from the side in a
// 1080 x 1920 picture at 60 frames a second. It glides in forwards, takes off, turns one and a half times in the air and
// lands gliding backwards. Jump Lab keeps 33 points a frame, each [x, y, how sure] from 0 to 1 across the picture.
//   node jump.mjs   prints what Jump Lab's own counter makes of it

const FPS = 60, W = 1080, H = 1920;
/* How far round the body is already at takeoff: none, a clean forward takeoff. */
const PRE = 0;
const ease = (a) => a * a * (3 - 2 * a);
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (k) => Math.max(0, Math.min(1, k));

/* The body in metres, facing +z, y up, before turning: [x, y, z] for each of MediaPipe's 33 points. The skater's left is +x. */
function body({ crouch = 0, tuck = 0, arms = 0, freeLeg = 0, stride = 1 }) {
  const hipY = 0.95 - crouch * 0.18, knee = 0.5 - crouch * 0.12, sh = 1.42 - crouch * 0.16, head = 1.62 - crouch * 0.16;
  const p = [];
  const L = (k) => k; // left side is +x
  /* face: nose, eyes (inner, centre, outer) left then right, ears, mouth */
  p[0] = [0, head, 0.1];
  [1, 2, 3].forEach((i, k) => (p[i] = [0.02 + k * 0.015, head + 0.03, 0.08]));
  [4, 5, 6].forEach((i, k) => (p[i] = [-0.02 - k * 0.015, head + 0.03, 0.08]));
  p[7] = [0.075, head, 0]; p[8] = [-0.075, head, 0];
  p[9] = [0.025, head - 0.05, 0.08]; p[10] = [-0.025, head - 0.05, 0.08];
  const shW = 0.19;
  p[11] = [L(shW), sh, 0]; p[12] = [-shW, sh, 0];
  /* arms: out to the side (arms = 0), or pulled in across the chest (tuck = 1), or swung back (arms = -1) */
  for (const [s, e, w] of [[1, 13, 15], [-1, 14, 16]]) {
    const out = [s * lerp(0.45, 0.12, tuck), sh - lerp(0.12, 0.25, tuck), lerp(0.05, 0.18, tuck) + arms * -0.25];
    const hand = [s * lerp(0.72, 0.02, tuck), sh - lerp(0.1, 0.32, tuck), lerp(0.08, 0.22, tuck) + arms * -0.4];
    p[e] = out; p[w] = hand;
    p[w + 2] = [hand[0] + s * 0.03, hand[1] - 0.04, hand[2]];
    p[w + 4] = [hand[0] + s * 0.02, hand[1] - 0.05, hand[2] + 0.02];
    p[w + 6] = [hand[0], hand[1] - 0.02, hand[2] + 0.03];
  }
  p[23] = [0.1, hipY, 0]; p[24] = [-0.1, hipY, 0];
  /* legs: crossed and together in the air (tuck), the free (right) leg lifted behind on the glide out (freeLeg) */
  const lk = [lerp(0.1, 0.03, tuck), knee, 0.04], rk = [lerp(-0.1, -0.02, tuck), lerp(knee, hipY - 0.3, freeLeg), lerp(0.04, -0.35, freeLeg)];
  const la = [lerp(0.1, -0.01, tuck), 0.08 + (hipY - 0.95) * 0.2, 0], ra = [lerp(-0.1, 0.02, tuck), lerp(0.08, hipY - 0.45, freeLeg), lerp(0, -0.75, freeLeg)];
  /* on the ice the feet are a stride apart, one ahead of the other; in the air they are together */
  la[2] += 0.22 * stride; ra[2] -= 0.22 * stride * (1 - freeLeg);
  p[25] = lk; p[26] = rk; p[27] = la; p[28] = ra;
  p[29] = [la[0], la[1] - 0.04, la[2] - 0.06]; p[30] = [ra[0], ra[1] - 0.04, ra[2] - 0.06];
  p[31] = [la[0], la[1] - 0.06, la[2] + 0.18]; p[32] = [ra[0], ra[1] - 0.06, ra[2] + 0.18];
  return p;
}

/* Where the skater is at time t (seconds): how far along the ice, how high, which way round, and the body's shape. */
function at(t) {
  const take = 0.9, land = 1.36, end = 2.2;
  const x = lerp(-1.6, 1.6, t / end);
  if (t < take - 0.25) return { x, lift: 0, turn: 0, shape: { arms: 0 } };
  if (t < take) {
    const k = ease((t - (take - 0.25)) / 0.25);
    return { x, lift: 0, turn: PRE * k, shape: { crouch: k, arms: -k } };
  }
  if (t < land) {
    const k = (t - take) / (land - take);
    return { x, lift: 0.5 * 4 * k * (1 - k), turn: PRE + (1.5 - PRE) * ease(k), shape: { tuck: clamp(k * 4) * clamp((1 - k) * 4), stride: 1 - clamp(k * 6) * clamp((1 - k) * 6) } };
  }
  const k = clamp((t - land) / 0.3);
  return { x, lift: 0, turn: 1.5, shape: { crouch: 0.6 * (1 - k), arms: 0, freeLeg: ease(k) } };
}

/* The skater faces along the ice (+x on screen) at turn 0, so the camera sees them side on, as Jump Lab asks. */
export function axelPoints() {
  const frames = [];
  const scale = 0.27; // metres to picture heights: the skater is about half the picture tall
  for (let i = 0; i < Math.round(2.2 * FPS); i++) {
    const t = i / FPS, s = at(t);
    const a = Math.PI / 2 + s.turn * 2 * Math.PI;
    const pts = body(s.shape).map(([x, y, z]) => {
      const rx = x * Math.cos(a) + z * Math.sin(a);
      const px = 0.5 + (s.x * 0.18 + rx) * scale * (H / W);
      const py = 0.86 - (y + s.lift) * scale;
      const r4 = (n) => Math.round(n * 10000) / 10000;
      return [r4(px), r4(py), 0.99];
    });
    frames.push(pts);
  }
  return { w: W, h: H, fps: FPS, from: 0, frames };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { countJump } = await import("../app/public/js/jump/turns.js");
  const pts = axelPoints();
  const r = countJump(pts.frames.map((p, i) => ({ i, p })), pts);
  console.log(pts.frames.length, "frames:", JSON.stringify(r));
}
