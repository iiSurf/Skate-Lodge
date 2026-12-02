/* Poses for the skill cards: the approved skater's joint angles at a moment of a skill, set by hand from how each skill
   is taught (to be checked by a coach). Angles [x, y, z] in radians. Legs: thigh x below 0 swings the leg forward, above
   0 back; z moves it out to the side (+ for the left leg, - for the right). Knee (shn) x above 0 bends. Foot (ft) x above
   0 points the toe. Arms: upper arm x below 0 lifts it forward, z lifts it out to the side (+ left, - right); forearm x
   below 0 bends the elbow. Torso x above 0 leans forward, y twists. Root y lowers (-) or raises (+) the whole skater.
   A pose names another with `from` and changes only some joints. `mirror(name)` swaps left and right. */

import { POSES } from "./skater.js";

const SIDE = { lua: "rua", lfa: "rfa", lth: "rth", lshn: "rshn", lft: "rft", lsh: "rsh" };
for (const [a, b] of Object.entries(SIDE)) SIDE[b] = a;

/* Left and right swapped: the same pose on the other foot. */
export function mirror(p) {
  const out = {};
  for (const [k, v] of Object.entries(p)) {
    if (k === "root" || k === "from") { out[k] = v; continue; }
    const a = v || [];
    out[SIDE[k] || k] = [a[0] || 0, -(a[1] || 0), -(a[2] || 0)];
  }
  return out;
}

const armsOut = { lua: [-0.25, 0, 1.15], lfa: [-0.25], rua: [-0.25, 0, -1.15], rfa: [-0.25] };
/* Arms in, as in a spin: upper arms forward at chest height, forearms folded across in front, hands meeting. */
const armsIn = { lua: [-1.3, 0, 0.3], lfa: [0, 0, -1.45], rua: [-1.3, 0, -0.3], rfa: [0, 0, 1.45] };
const armsFront = { lua: [-0.7, 0, 0.45], lfa: [-0.35], rua: [-0.7, 0, -0.45], rfa: [-0.35] };

const BASE = {
  ...POSES,
  // Both feet under the hips, knees softly bent, arms out in front.
  twoFoot: { root: { y: -0.03 }, torso: [0.1], head: [-0.05], ...armsFront, lth: [-0.12, 0, 0.03], lshn: [0.3], lft: [-0.18], rth: [-0.12, 0, -0.03], rshn: [0.3], rft: [-0.18] },
  // A deep bend on both feet, back straight, arms reaching forward.
  dip: { root: { y: -0.3 }, torso: [0.45], head: [-0.45], lua: [-1.45, 0, 0.25], lfa: [-0.1], rua: [-1.45, 0, -0.25], rfa: [-0.1], lth: [-1.15, 0, 0.08], lshn: [1.75], lft: [-0.6], rth: [-1.15, 0, -0.08], rshn: [1.75], rft: [-0.6] },
  // On the left foot, the right just off the ice behind it, arms out at the sides.
  glideL: { root: { y: -0.03 }, torso: [0.08], head: [-0.05], ...armsOut, lth: [-0.15, 0, 0.02], lshn: [0.3], lft: [-0.15], rth: [0.3, 0, -0.04], rshn: [0.3], rft: [0.45] },
  // Stroking: bent on the left, the right pushed out to the side and back from its inside edge.
  pushL: { root: { y: -0.09 }, torso: [0.28, 0.1], head: [-0.25], ...armsOut, lth: [-0.5, 0, 0.05], lshn: [0.95], lft: [-0.35], rth: [0.55, 0, -0.5], rshn: [0.05], rft: [0.25] },
  // A forward spiral: chest forward, the free leg lifted behind above the hip, arms wide.
  spiral: { root: { y: -0.02 }, torso: [1.2], head: [-1.0], lua: [-0.15, 0, 1.4], lfa: [-0.1], rua: [-0.15, 0, -1.4], rfa: [-0.1], lth: [-0.05, 0, 0.02], lshn: [0.05], lft: [-0.05], rth: [1.6, 0, -0.06], rshn: [0.0], rft: [0.6] },
  // Into a spin: bent on the left, the right leg out wide, arms open.
  spinEntry: { root: { y: -0.08 }, torso: [0.15, 0.3], head: [0, 0.3], ...armsOut, lth: [-0.4, 0, 0.04], lshn: [0.8], lft: [-0.3], rth: [0.2, 0, -0.75], rshn: [0.05], rft: [0.3] },
  // An upright spin: tall on the left, the right foot crossed in front at the shin, arms pulled in.
  spin: { root: { y: 0.0 }, torso: [0.02], head: [0, 0, 0], ...armsIn, lth: [0, 0, 0], lshn: [0.05], lft: [0.05], rth: [-0.3, 0, 0.16], rshn: [0.65], rft: [0.45] },
  // On the right back edge, knee bent, the left leg reaching back to put its toe pick in.
  toePickL: { root: { y: -0.09 }, torso: [0.32, -0.25], head: [-0.15, 0.2], lua: [-0.5, 0, 0.9], lfa: [-0.3], rua: [-0.6, 0, -0.5], rfa: [-0.4], rth: [-0.35, 0, -0.02], rshn: [0.85], rft: [-0.3], lth: [0.8, 0, 0.06], lshn: [0.15], lft: [0.95] },
  // Vaulting over the toe pick: up tall, arms coming in.
  vault: { root: { y: 0.06 }, torso: [0.05], head: [0], lua: [-1.1, 0, 0.5], lfa: [-0.9], rua: [-1.1, 0, -0.5], rfa: [-0.9], lth: [0.3, 0, 0.04], lshn: [0.1], lft: [0.7], rth: [0.05], rshn: [0.1], rft: [0.3] },
  // Rotating in the air: arms in, legs crossed, tall and tight.
  airIn: { root: { y: 0 }, torso: [0], head: [0], ...armsIn, lth: [-0.05, 0, -0.12], lshn: [0.12], lft: [0.4], rth: [0.05, 0, 0.12], rshn: [0.12], rft: [0.4] },
  // On the left back inside edge, knee bent, the right leg extended behind, ready to swing round.
  lbiReady: { root: { y: -0.08 }, torso: [0.3, 0.45], head: [-0.1, -0.3], ...armsOut, lth: [-0.3, 0, 0.0], lshn: [0.9], lft: [-0.3], rth: [0.45, 0, -0.35], rshn: [0.1], rft: [0.45] },
  // The free leg swinging round in front.
  swingR: { root: { y: -0.02 }, torso: [0.12, -0.1], head: [0, 0.2], ...armsFront, lth: [-0.15], lshn: [0.55], lft: [-0.15], rth: [-0.7, 0, -0.35], rshn: [0.25], rft: [0.35] },
  // A mohawk: on the left forward inside edge, the right heel brought in to the left instep, hips open.
  mohawkReady: { root: { y: -0.05 }, torso: [0.1, 0.45], head: [0, 0.4], ...armsOut, lth: [-0.2, 0, 0.0], lshn: [0.45], lft: [-0.2], rth: [0.15, -0.9, -0.15], rshn: [0.3], rft: [0.2] },
  // A crouch before a hop, and the hop with feet together.
  crouch: { root: { y: -0.14 }, torso: [0.3], head: [-0.25], lua: [0.5, 0, 0.3], lfa: [-0.2], rua: [0.5, 0, -0.3], rfa: [-0.2], lth: [-0.65, 0, 0.04], lshn: [1.1], lft: [-0.45], rth: [-0.65, 0, -0.04], rshn: [1.1], rft: [-0.45] },
  hop: { root: { y: 0 }, torso: [0.02], head: [0], lua: [-1.6, 0, 0.3], lfa: [-0.2], rua: [-1.6, 0, -0.3], rfa: [-0.2], lth: [0, 0, 0.03], lshn: [0.1], lft: [0.5], rth: [0, 0, -0.03], rshn: [0.1], rft: [0.5] },
  // A back glide on the right, the left leg extended in front (after a turn).
  backR: { root: { y: -0.04 }, torso: [0.12], head: [0, 0.3], ...armsOut, rth: [-0.1], rshn: [0.4], rft: [-0.15], lth: [-0.4, 0, 0.05], lshn: [0.1], lft: [0.4] },
  // A forward crossover, circle to the left: bent on the left, the right foot passing over in front of the left toe.
  xoverL: { root: { y: -0.08 }, torso: [0.22, 0.25], head: [0, 0.35], lua: [0.35, 0, 1.0], lfa: [-0.2], rua: [-0.75, 0, -0.55], rfa: [-0.3], lth: [-0.4, 0, 0.0], lshn: [0.8], lft: [-0.3], rth: [-0.45, 0, 0.32], rshn: [0.75], rft: [0.1] },
  // The push under: weight on the crossed right foot, the left leg stretched out under it to the right.
  xoverPush: { root: { y: -0.1 }, torso: [0.25, 0.25], head: [0, 0.35], lua: [0.35, 0, 1.0], lfa: [-0.2], rua: [-0.75, 0, -0.55], rfa: [-0.3], rth: [-0.4, 0, 0.12], rshn: [0.9], rft: [-0.35], lth: [0.25, 0, -0.5], lshn: [0.05], lft: [0.35] },
  // A two-foot spin: both feet a little apart, tall, arms in.
  twoFootSpin: { root: { y: -0.01 }, torso: [0.03], head: [0], ...armsIn, lth: [-0.03, 0, 0.07], lshn: [0.12], lft: [-0.05], rth: [-0.03, 0, -0.07], rshn: [0.12], rft: [-0.05] },
  // Before a loop jump: sitting on the right back outside edge, the left leg crossed in front, arms out.
  loopReady: { root: { y: -0.12 }, torso: [0.3, 0.15], head: [-0.1, 0.2], lua: [-0.3, 0, 1.0], lfa: [-0.3], rua: [-0.5, 0, -0.8], rfa: [-0.35], rth: [-0.5], rshn: [1.05], rft: [-0.4], lth: [-0.55, 0, -0.12], lshn: [0.35], lft: [0.4] },
  // Shoot the duck: down low on the left, the right leg straight out in front, arms forward.
  shootDuck: { root: { y: -0.47 }, torso: [0.6], head: [-0.55], lua: [-1.35, 0, 0.25], lfa: [-0.05], rua: [-1.35, 0, -0.25], rfa: [-0.05], lth: [-1.45, 0, 0.1], lshn: [2.25], lft: [-0.75], rth: [-1.45, 0, -0.05], rshn: [0.05], rft: [0.15] },
  // A bunny hop in the air: legs apart front and back, arms forward.
  bunnyAir: { root: { y: 0 }, torso: [0.05], head: [0], ...armsFront, lth: [-0.7, 0, 0.03], lshn: [0.2], lft: [0.3], rth: [0.55, 0, -0.03], rshn: [0.3], rft: [0.5] },
  // Landing a bunny hop on the left toe pick, the right foot behind, about to step forward.
  toeL: { root: { y: -0.03 }, torso: [0.1], head: [0], ...armsFront, lth: [-0.3, 0, 0.03], lshn: [0.25], lft: [0.75], rth: [0.3, 0, -0.03], rshn: [0.35], rft: [0.3] },
  // A hockey stop: knees bent, both blades turned across the line of travel, hips low, leaning back from the skid.
  hockey: { root: { y: -0.13 }, torso: [0.15, -0.35], head: [0, -0.6], ...armsOut, lth: [-0.55, 0, 0.1], lshn: [1.0], lft: [-0.4], rth: [-0.55, 0, -0.1], rshn: [1.0], rft: [-0.4] },
  // A backward inside pivot: the left toe pick in the ice at the centre, the right knee bent, skating round it.
  pivot: { root: { y: -0.16 }, torso: [0.35, 0.2], head: [0, 0.4], ...armsOut, lth: [-0.05, 0, 0.55], lshn: [0.1], lft: [0.85], rth: [-0.45], rshn: [1.05], rft: [-0.35] },
};

/* A pose by name, with `from` resolved and mirrors made: "glideL" or mirrored "glideL~". */
export function poseOf(p) {
  if (typeof p === "string") {
    if (p.endsWith("~")) return mirror(poseOf(p.slice(0, -1)));
    return BASE[p] || BASE.stand;
  }
  const { from, ...change } = p;
  return { ...poseOf(from || "stand"), ...change };
}
