/* Your skater doing each move of a warm-up or a cool-down (design/new-look-more-train.jpg, the owner's yes 2026-12-24):
   [the pose, the side it's seen from, how far they tip back, how far to move them along to fit the picture]. Joint angles as in poses.js, set by hand from the words of
   each move (warmup/model.js). Off the ice, so in boots with no blades. "free" is a pose off the feet: sitting, kneeling
   or lying down. */

const hips = { lua: [0.35, 0, 0.55], lfa: [-1.5, 0, -0.9], rua: [0.35, 0, -0.55], rfa: [-1.5, 0, 0.9] };
const down = { lua: [0, 0, 0.12], lfa: [-0.15], rua: [0, 0, -0.12], rfa: [-0.15] };
const wall = { lua: [-1.4, 0, 0.12], lfa: [-0.15], rua: [-1.4, 0, -0.12], rfa: [-0.15] };
const flat = { y: 0 }, off = (y = 0) => ({ y, free: true });

export const MOVE_POSES = {
  jog: [{ torso: [0.12], lua: [0.6, 0, 0.15], lfa: [-1.5], rua: [-0.75, 0, -0.15], rfa: [-1.5], lth: [-1.0], lshn: [1.35], lft: [0.1], rth: [0.35], rshn: [0.75], rft: [0.5], root: { y: 0.04 } }, 0.95],
  "neck-rolls": [{ ...hips, head: [0.18, 0, 0.55], root: flat }, 0.15],
  twists: [{ torso: [0, 0.75], lua: [-1.35, 0, 0.5], lfa: [0, 0, -1.1], rua: [-1.35, 0, -0.5], rfa: [0, 0, 1.1], head: [0, 0.3], lth: [0, 0, 0.16], rth: [0, 0, -0.16], root: flat }, 0.1],
  "ankle-circles": [{ ...hips, lth: [-0.85], lshn: [0.7], lft: [0.65, 0, 0.3], root: flat }, 0.7],
  "toe-heel": [{ ...hips, lft: [0.75], rft: [0.75], lth: [0, 0, 0.03], rth: [0, 0, -0.03], root: { y: 0.09 } }, 0.8],
  "knee-hugs": [{ torso: [0.06], lua: [-0.75, 0, 0.12], lfa: [-1.35, 0, -0.25], rua: [-0.75, 0, -0.12], rfa: [-1.35, 0, 0.25], lth: [-1.95], lshn: [2.15], lft: [0.2], root: flat }, 0.95],
  "quad-pulls": [{ rua: [0.75, 0, -0.1], rfa: [-0.25], lua: [-2.6, 0, 0.25], lfa: [-0.15], rth: [0.12], rshn: [2.3], rft: [0.6], root: flat }, 1.0],
  "glute-pulls": [{ torso: [0.15], lua: [-0.75, 0, 0.1], lfa: [-0.75, 0, -0.5], rua: [-0.75, 0, -0.2], rfa: [-0.95, 0, 0.3], lth: [-1.35, 0, 0.75], lshn: [1.75], lft: [0], root: flat }, 0.35],
  "walking-lunges": [{ torso: [0.03], ...hips, lth: [-1.4], lshn: [1.45], lft: [-0.05], rth: [0.5], rshn: [1.35], rft: [-0.1], root: { y: -0.36 } }, 1.0],
  "leg-kicks": [{ torso: [0.08], lua: [-1.35, 0, 0.15], lfa: [-0.05], rua: [-1.35, 0, -0.15], rfa: [-0.05], lth: [-1.45], lshn: [0.02], lft: [-0.1], root: flat }, 1.05],
  "high-knees": [{ torso: [0.02], lua: [0.7, 0, 0.12], lfa: [-1.6], rua: [-1.0, 0, -0.12], rfa: [-1.7], lth: [-1.65], lshn: [1.65], lft: [0.1], rth: [0.05], rshn: [0.1], rft: [0.55], root: { y: 0.08 } }, 0.95],
  "butt-kicks": [{ torso: [0.1], lua: [0.55, 0, 0.12], lfa: [-1.5], rua: [-0.6, 0, -0.12], rfa: [-1.5], rth: [0.1], rshn: [2.35], rft: [0.6], lth: [-0.1], lshn: [0.2], lft: [0.45], root: { y: 0.06 } }, 1.05],
  grapevine: [{ lua: [-0.1, 0, 1.4], lfa: [-0.1], rua: [-0.1, 0, -1.4], rfa: [-0.1], lth: [-0.35, 0, -0.42], lshn: [0.35], lft: [0], rth: [0.12, 0, -0.05], rshn: [0.1], root: { y: -0.02 } }, 0.15],
  skips: [{ torso: [-0.03], lua: [-1.9, 0, 0.12], lfa: [-0.55], rua: [0.75, 0, -0.12], rfa: [-0.6], rth: [-1.35], rshn: [1.55], rft: [0.4], lth: [0.18], lshn: [0.05], lft: [0.85], root: { y: 0.16 } }, 0.85],
  jacks: [{ lua: [0, 0, 2.35], lfa: [-0.15], rua: [0, 0, -2.35], rfa: [-0.15], lth: [0, 0, 0.42], rth: [0, 0, -0.42], lft: [0.35], rft: [0.35], root: { y: 0.1 } }, 0.05],
  squats: [{ torso: [0.5], head: [-0.4], lua: [-1.55, 0, 0.12], lfa: [-0.05], rua: [-1.55, 0, -0.12], rfa: [-0.05], lth: [-1.4, 0, 0.15], lshn: [1.7], lft: [-0.3], rth: [-1.4, 0, -0.15], rshn: [1.7], rft: [-0.3], root: { y: -0.4 } }, 0.85],
  quad: [{ rua: [0.75, 0, -0.1], rfa: [-0.25], lua: [-0.3, 0, 1.0], lfa: [-0.2], rth: [0.1], rshn: [2.3], rft: [0.6], root: flat }, 1.0],
  breathe: [{ lua: [0, 0, 2.7], lfa: [-0.25], rua: [0, 0, -2.7], rfa: [-0.25], head: [-0.2], root: flat }, 0.15],
  march: [{ lua: [0.45, 0, 0.12], lfa: [-0.9], rua: [-0.75, 0, -0.12], rfa: [-1.0], lth: [-1.15], lshn: [1.2], lft: [0.05], root: flat }, 0.8],
  walk: [{ lua: [0.35, 0, 0.12], lfa: [-0.3], rua: [-0.4, 0, -0.12], rfa: [-0.35], lth: [-0.42], lshn: [0.08], lft: [-0.15], rth: [0.32], rshn: [0.28], rft: [0.35], root: { y: -0.03 } }, 0.95],
  "arm-circles": [{ lua: [-0.2, 0, 1.95], lfa: [-0.05], rua: [0.35, 0, -1.2], rfa: [-0.05], lth: [0, 0, 0.12], rth: [0, 0, -0.12], root: flat }, 0.25],
  "leg-swing-front": [{ torso: [-0.05], lua: [0.2, 0, 0.75], lfa: [-0.2], rua: [-0.3, 0, -1.3], rfa: [-0.1], lth: [-0.95], lshn: [0.1], lft: [0.25], root: flat }, 1.15],
  "leg-swing-side": [{ ...wall, lth: [0, 0, 0.85], lft: [0.3], root: flat }, 0.35],
  "hip-circles": [{ ...hips, torso: [0.02, 0, -0.28], head: [0, 0, 0.14], lth: [0, 0, 0.22], rth: [0, 0, -0.05], root: { y: 0, lean: -0.12 } }, 0.25],
  lunges: [{ torso: [0.02], ...down, lth: [-1.3], lshn: [1.35], lft: [-0.05], rth: [0.55], rshn: [1.2], rft: [-0.1], root: { y: -0.32 } }, 0.7],
  "skater-hops": [{ torso: [0.35, 0.3], head: [-0.2], lua: [0.7, 0, 0.5], lfa: [-0.5], rua: [-1.0, 0, 0.1], rfa: [-0.6], lth: [-0.6, 0, 0.1], lshn: [0.85], lft: [-0.25], rth: [0.35, 0, 0.4], rshn: [1.0], rft: [0.6], root: { y: -0.1, lean: 0.1 } }, 0.35],
  "two-foot-hops": [{ torso: [0.08], lua: [-0.35, 0, 0.35], lfa: [-1.2], rua: [-0.35, 0, -0.35], rfa: [-1.2], lth: [-0.45], lshn: [0.7], lft: [0.8], rth: [-0.4], rshn: [0.7], rft: [0.8], root: { y: 0.3 } }, 0.7],
  "heel-raises": [{ lua: [0, 0, 0.75], lfa: [-0.1], rua: [0, 0, -0.75], rfa: [-0.1], lft: [0.8], rft: [0.8], root: { y: 0.1 } }, 0.45],
  balance: [{ lua: [0, 0, 1.4], lfa: [-0.05], rua: [0, 0, -1.4], rfa: [-0.05], lth: [-1.2, 0, 0.1], lshn: [1.45], lft: [0.45], root: flat }, 0.45],
  calf: [{ ...wall, torso: [0.32], head: [-0.25], lth: [-0.55], lshn: [0.75], lft: [-0.2], rth: [0.55], rshn: [0], rft: [-0.5], root: { y: -0.1 } }, 1.1],
  hamstring: [{ torso: [0.85], head: [-0.5], lua: [-0.9, 0, 0.1], lfa: [-0.1], rua: [-0.75, 0, -0.1], rfa: [-0.4], lth: [-0.6], lshn: [0], lft: [-0.5], rth: [-0.1], rshn: [0.4], rft: [-0.25], root: { y: -0.06 } }, 1.1],
  "hip-flexor": [{ ...hips, torso: [-0.08], lth: [-1.4], lshn: [1.55], lft: [-0.1], rth: [0.45], rshn: [1.15], rft: [1.0], root: off() }, 1.05],
  "figure-four": [{ torso: [0.1], head: [0.35], lua: [-0.95, 0, 0.2], lfa: [-0.35], rua: [-0.95, 0, -0.2], rfa: [-0.35], lth: [-1.75], lshn: [1.55], rth: [-1.5, 0.5, -0.8], rshn: [1.6], root: off() }, 1.2, 1.45, 0.75],
  butterfly: [{ torso: [0.12], lua: [-0.75, 0, 0.1], lfa: [-0.3], rua: [-0.75, 0, -0.1], rfa: [-0.3], lth: [-1.25, 1.05, 0.95], lshn: [2.2], lft: [0.3], rth: [-1.25, -1.05, -0.95], rshn: [2.2], rft: [0.3], root: off() }, 0.25],
  "child-pose": [{ torso: [1.0], head: [0.2], lua: [-2.75, 0, 0.12], lfa: [-0.1], rua: [-2.75, 0, -0.12], rfa: [-0.1], lth: [-2.1, 0, 0.15], lshn: [2.55], lft: [1.1], rth: [-2.1, 0, -0.15], rshn: [2.55], rft: [1.1], root: off() }, 1.2, -0.7, -0.75],
  "cat-cow": [{ torso: [1.45], head: [0.35], lua: [-1.5, 0, 0.05], lfa: [0], rua: [-1.5, 0, -0.05], rfa: [0], lth: [0], lshn: [1.5], lft: [1.1], rth: [0], rshn: [1.5], rft: [1.1], root: off() }, 1.2],
  shoulder: [{ lua: [-1.45, 0, -0.55], lfa: [-0.1], rua: [-1.0, 0, 0.1], rfa: [-1.9, 0, 0.3], torso: [0, -0.1], root: flat }, 0.3],
  neck: [{ ...hips, head: [0, 0.95], root: flat }, 0],
};
/* "warm-jog" by day for a list, "warm-jog-night" for the page's top and while warming up: a picture's name to what it
   shows (pictures.js). */
export function moveScene(id) {
  const m = /^warm-([a-z-]+?)(-night)?$/.exec(id), p = m && MOVE_POSES[m[1]];
  return p ? { pose: { from: "stand", ...p[0] }, ry: p[1], tip: p[2] || 0, along: p[3] || 0, boots: true, light: m[2] ? "night" : "day", max: m[2] ? 800 : 340 } : null;
}
