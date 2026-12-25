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
  // Stroking: bent on the left, the right pushed out to the side and back from its inside edge. The pushing blade is on
  // the ice; it was 7 cm above it (bug hunt, 2026-12-04).
  pushL: { root: { y: -0.13 }, torso: [0.28, 0.1], head: [-0.25], ...armsOut, lth: [-0.5, 0, 0.05], lshn: [1.1], lft: [-0.5], rth: [0.3, 0, -0.45], rshn: [0.05], rft: [-0.2] },
  // A forward spiral: chest forward, the free leg lifted behind above the hip, arms wide.
  spiral: { root: { y: -0.02 }, torso: [1.2], head: [-1.0], lua: [-0.15, 0, 1.4], lfa: [-0.1], rua: [-0.15, 0, -1.4], rfa: [-0.1], lth: [-0.05, 0, 0.02], lshn: [0.05], lft: [-0.05], rth: [1.6, 0, -0.06], rshn: [0.0], rft: [0.6] },
  // Into a spin: bent on the left, the right leg out wide, arms open.
  spinEntry: { root: { y: -0.08 }, torso: [0.15, 0.3], head: [0, 0.3], ...armsOut, lth: [-0.4, 0, 0.04], lshn: [0.8], lft: [-0.3], rth: [0.2, 0, -0.75], rshn: [0.05], rft: [0.3] },
  // An upright spin: tall on the left, the right foot crossed in front at the shin, arms pulled in.
  spin: { root: { y: 0.0 }, torso: [0.02], head: [0, 0, 0], ...armsIn, lth: [0, 0, 0], lshn: [0.05], lft: [0.05], rth: [-0.3, 0, 0.16], rshn: [0.65], rft: [0.45] },
  // On the right back edge, knee bent, the left leg reaching straight back with its toe pick in the ice. The pick stayed
  // 21 cm above the ice before (bug hunt, 2026-12-04).
  toePickL: { root: { y: -0.09 }, torso: [0.32, -0.25], head: [-0.15, 0.2], lua: [-0.5, 0, 0.9], lfa: [-0.3], rua: [-0.6, 0, -0.5], rfa: [-0.4], rth: [-0.35, 0, -0.02], rshn: [0.85], rft: [-0.3], lth: [0.5, 0, 0.06], lshn: [0.1], lft: [0.85] },
  // The same, the left leg reaching back with its toe off the ice: gliding in before the pick (a Lutz).
  reachL: { root: { y: -0.09 }, torso: [0.32, -0.25], head: [-0.15, 0.2], lua: [-0.5, 0, 0.9], lfa: [-0.3], rua: [-0.6, 0, -0.5], rfa: [-0.4], rth: [-0.35, 0, -0.02], rshn: [0.85], rft: [-0.3], lth: [0.8, 0, 0.06], lshn: [0.15], lft: [0.95] },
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
  // The push under: weight on the crossed right foot, the left leg stretched out under it to the right. With the lean
  // into the circle, the pushing blade is on the ice; it was 7 cm above it (bug hunt, 2026-12-04).
  xoverPush: { root: { y: -0.1 }, torso: [0.25, 0.25], head: [0, 0.35], lua: [0.35, 0, 1.0], lfa: [-0.2], rua: [-0.75, 0, -0.55], rfa: [-0.3], rth: [-0.4, 0, 0.12], rshn: [0.9], rft: [-0.35], lth: [0.2, 0, -0.3], lshn: [0.05], lft: [-0.1] },
  // A two-foot spin: both feet a little apart, tall, arms in.
  twoFootSpin: { root: { y: -0.01 }, torso: [0.03], head: [0], ...armsIn, lth: [-0.03, 0, 0.07], lshn: [0.12], lft: [-0.05], rth: [-0.03, 0, -0.07], rshn: [0.12], rft: [-0.05] },
  // Before a loop jump: sitting on the right back outside edge, the left leg crossed in front, arms out.
  loopReady: { root: { y: -0.12 }, torso: [0.3, 0.15], head: [-0.1, 0.2], lua: [-0.3, 0, 1.0], lfa: [-0.3], rua: [-0.5, 0, -0.8], rfa: [-0.35], rth: [-0.5], rshn: [1.05], rft: [-0.4], lth: [-0.55, 0, -0.12], lshn: [0.35], lft: [0.4] },
  // Shoot the duck: down low on the left, the right leg straight out in front, arms forward.
  shootDuck: { root: { y: -0.47 }, torso: [0.6], head: [-0.55], lua: [-1.35, 0, 0.25], lfa: [-0.05], rua: [-1.35, 0, -0.25], rfa: [-0.05], lth: [-1.45, 0, 0.1], lshn: [2.25], lft: [-0.75], rth: [-1.45, 0, -0.05], rshn: [0.05], rft: [0.15] },
  // A bunny hop in the air: legs apart front and back, arms forward.
  bunnyAir: { root: { y: 0 }, torso: [0.05], head: [0], ...armsFront, lth: [-0.7, 0, 0.03], lshn: [0.2], lft: [0.3], rth: [0.55, 0, -0.03], rshn: [0.3], rft: [0.5] },
  // Landing a bunny hop on the left toe pick, the right foot behind, about to step forward.
  // The toe pick rests on the ice; it went 7 cm into it (bug hunt, 2026-12-04).
  toeL: { root: { y: 0.035 }, torso: [0.1], head: [0], ...armsFront, lth: [-0.3, 0, 0.03], lshn: [0.25], lft: [0.75], rth: [0.3, 0, -0.03], rshn: [0.35], rft: [0.3] },
  // A hockey stop: knees bent, both blades turned across the line of travel, hips low, leaning back from the skid.
  hockey: { root: { y: -0.13 }, torso: [0.15, -0.35], head: [0, -0.6], ...armsOut, lth: [-0.55, 0, 0.1], lshn: [1.0], lft: [-0.4], rth: [-0.55, 0, -0.1], rshn: [1.0], rft: [-0.4] },
  // A backward inside pivot: the left toe pick in the ice at the centre, the right knee bent, skating round it.
  // Sitting on the ice, legs out in front, hands beside the hips.
  // Seated on the ice with the heels resting on it; the skates went 23 cm into the ice (bug hunt, 2026-12-04).
  sitIce: { root: { y: -0.88 }, torso: [-0.15], head: [0.1], lua: [0.5, 0, 0.35], lfa: [-0.2], rua: [0.5, 0, -0.35], rfa: [-0.2], lth: [-1.85, 0, 0.12], lshn: [0.35], lft: [0.2], rth: [-1.85, 0, -0.12], rshn: [0.35], rft: [0.2] },
  // Getting up: on the right knee, left foot flat in front, hands on the left knee.
  // The front foot is flat on the ice; it went 11 cm into it (bug hunt, 2026-12-04).
  kneel: { root: { y: -0.48 }, torso: [0.35], head: [-0.2], lua: [-0.9, 0, 0.15], lfa: [-0.4], rua: [-0.9, 0, -0.15], rfa: [-0.4], lth: [-1.6, 0, 0.1], lshn: [1.4], lft: [0.2], rth: [0.05, 0, -0.08], rshn: [1.55], rft: [0.6] },
  // Marching: the right knee lifted, standing on the left.
  march: { root: { y: -0.02 }, torso: [0.1], head: [-0.05], ...armsFront, lth: [-0.05, 0, 0.03], lshn: [0.15], lft: [-0.05], rth: [-0.75, 0, -0.03], rshn: [1.0], rft: [0.25] },
  // Swizzles: heels together, toes out, knees bent, then feet apart.
  swizzleOut: { root: { y: -0.1 }, torso: [0.18], head: [-0.1], ...armsFront, lth: [-0.35, 0.45, 0.36], lshn: [0.8], lft: [-0.3], rth: [-0.35, -0.45, -0.36], rshn: [0.75], rft: [-0.3] },
  swizzleIn: { root: { y: -0.02 }, torso: [0.1], head: [-0.05], ...armsFront, lth: [-0.15, -0.3, 0.02], lshn: [0.3], lft: [-0.15], rth: [-0.15, 0.3, -0.02], rshn: [0.3], rft: [-0.15] },
  // Backward swizzles: toes together, heels apart.
  bSwizzleOut: { root: { y: -0.1 }, torso: [0.2], head: [-0.1], ...armsFront, lth: [-0.35, -0.45, 0.36], lshn: [0.8], lft: [-0.3], rth: [-0.35, 0.45, -0.36], rshn: [0.75], rft: [-0.3] },
  // Backward wiggles: both heels swung to one side, hips twisting.
  wiggle: { root: { y: -0.05 }, torso: [0.2, -0.2], head: [-0.1, 0.15], ...armsFront, lth: [-0.25, 0.35, 0.04], lshn: [0.55], lft: [-0.25], rth: [-0.25, 0.35, -0.04], rshn: [0.55], rft: [-0.25] },
  // Snowplow stop on both feet: feet apart, toes in, knees bent, pushing the heels out.
  snowplow: { root: { y: -0.12 }, torso: [0.25], head: [-0.1], ...armsFront, lth: [-0.45, -0.4, 0.22], lshn: [0.9], lft: [-0.35], rth: [-0.45, 0.4, -0.22], rshn: [0.9], rft: [-0.35] },
  // Half swizzle pump: gliding on the left, the right pressing out and back in.
  pumpR: { root: { y: -0.08 }, torso: [0.2], head: [-0.1], ...armsOut, lth: [-0.35, 0, 0.03], lshn: [0.75], lft: [-0.3], rth: [-0.3, -0.45, -0.28], rshn: [0.7], rft: [-0.3] },
  // Backward snowplow: knees bent, the right toe turned out, heel pressing into the ice.
  bSnowplow: { root: { y: -0.12 }, torso: [0.3], head: [-0.1], ...armsFront, lth: [-0.4, 0, 0.06], lshn: [0.85], lft: [-0.35], rth: [-0.2, -0.7, -0.25], rshn: [0.8], rft: [-0.45] },
  // A forward lunge: deep on the left, the right leg stretched back and turned out, so the inner side of the right boot
  // rests on the ice and its blade doesn't touch. A blade on the ice would turn the skater, and a toe pick would stop them
  // (the owner, 2026-12-22; it stood on the toe pick before).
  lunge: { root: { y: -0.45 }, torso: [0.15], head: [-0.1], ...armsOut, lth: [-1.4, 0, 0.06], lshn: [2.15], lft: [-0.65], rth: [0.95, -1.35], rshn: [0.03], rft: [0.3, -0.2, -0.55] },
  // Backward stroking: bent on the right, the left pushing out in front and to the side. The pushing blade is on the ice;
  // it was 8 cm above it (bug hunt, 2026-12-04).
  bkPush: { root: { y: -0.1 }, torso: [0.25], head: [-0.05, 0.2], ...armsOut, rth: [-0.45], rshn: [0.95], rft: [-0.35], lth: [-0.45, 0, 0.3], lshn: [0.2], lft: [0.2] },
  // A T-stop: on the right, knee bent, the left foot behind, turned across and dragging.
  tStop: { root: { y: -0.08 }, torso: [0.12], head: [0], ...armsFront, rth: [-0.3], rshn: [0.75], rft: [-0.3], lth: [0.35, 1.25, 0.08], lshn: [0.25], lft: [0] },
  // A sit spin: down low on the left, the right leg straight out in front, arms forward.
  sit: { root: { y: -0.42 }, torso: [0.7], head: [-0.6], lua: [-1.3, 0, 0.35], lfa: [-0.1], rua: [-1.3, 0, -0.35], rfa: [-0.1], lth: [-1.35, 0, 0.08], lshn: [2.1], lft: [-0.7], rth: [-1.45, 0, -0.08], rshn: [0.05], rft: [0.2] },
  // A camel: like the spiral, chest and free leg level, arms wide.
  camel: { root: { y: -0.04 }, torso: [1.45], head: [-1.2], lua: [-0.2, 0, 1.45], lfa: [-0.1], rua: [-0.2, 0, -1.45], rfa: [-0.1], lth: [-0.05, 0, 0.02], lshn: [0.2], lft: [-0.1], rth: [1.55, 0, -0.06], rshn: [0.0], rft: [0.6] },
  // A layback: head and shoulders back, the free leg bent behind, arms up.
  layback: { root: { y: -0.02 }, torso: [-0.75, 0, 0], head: [-0.4], lua: [-2.6, 0, 0.35], lfa: [-0.3], rua: [-2.6, 0, -0.35], rfa: [-0.3], lth: [0.05, 0, 0.02], lshn: [0.25], lft: [0], rth: [0.7, 0, -0.45], rshn: [1.3], rft: [0.5] },
  // A split jump in the air: legs split front and back, arms out.
  splitAir: { root: { y: 0 }, torso: [0.15], head: [0], lua: [-0.4, 0, 1.3], lfa: [-0.1], rua: [-0.4, 0, -1.3], rfa: [-0.1], lth: [-1.4, 0, 0.04], lshn: [0.0], lft: [0.5], rth: [1.35, 0, -0.04], rshn: [0.0], rft: [0.5] },
  // A stag jump in the air: the front knee bent, back leg straight.
  stagAir: { root: { y: 0 }, torso: [0.15], head: [0], lua: [-0.4, 0, 1.3], lfa: [-0.1], rua: [-0.4, 0, -1.3], rfa: [-0.1], lth: [-1.3, 0, 0.04], lshn: [1.5], lft: [0.4], rth: [1.25, 0, -0.04], rshn: [0.0], rft: [0.5] },
  // A chassé: on the left, the right foot lifted just beside it, 2 to 5 cm off the ice under the lean the cards
  // use; it went 8 cm into it (bug hunt, 2026-12-04).
  chasse: { root: { y: -0.05 }, torso: [0.12], head: [0, 0.2], ...armsOut, lth: [-0.25, 0, 0.02], lshn: [0.5], lft: [-0.2], rth: [-0.4, 0, -0.05], rshn: [1.0], rft: [-0.5] },
  // A backward spin: on the right, tall, the left leg crossed in front of the right shin.
  backspinX: { root: { y: 0 }, torso: [0.02], head: [0], ...armsIn, rth: [0, 0, 0], rshn: [0.05], rft: [0.05], lth: [-0.3, 0, -0.18], lshn: [0.65], lft: [0.45] },
  // A pivot: the skating knee bent deep, the other leg out with its toe pick in. Both skates are on the ice; they went
  // 7 cm into it (bug hunt, 2026-12-04).
  pivot: { root: { y: -0.095 }, torso: [0.35, 0.2], head: [0, 0.4], ...armsOut, lth: [-0.05, 0, 0.55], lshn: [0.1], lft: [0.85], rth: [-0.45], rshn: [1.05], rft: [-0.35] },

  // ---------- hockey and power, speed, dance and theatre (2026-12-24) ----------
  // Hockey stance: feet a little wide, knees and hips bent, chest up, hands in front as if holding a stick.
  ready: { root: { y: -0.2 }, torso: [0.55], head: [-0.45], lua: [-0.7, 0, 0.3], lfa: [-0.75], rua: [-0.7, 0, -0.3], rfa: [-0.75], lth: [-0.85, 0, 0.16], lshn: [1.35], lft: [-0.5], rth: [-0.85, 0, -0.16], rshn: [1.35], rft: [-0.5] },
  // The basic position in speed skating: sitting low, back rounded and level, hands resting behind the back.
  speed: { root: { y: -0.36 }, torso: [1.0], head: [-0.8], lua: [0.6, 0, 0.12], lfa: [0, 0, -1.3], rua: [0.6, 0, -0.12], rfa: [0, 0, 1.3], lth: [-1.25, 0, 0.05], lshn: [1.85], lft: [-0.6], rth: [-1.25, 0, -0.05], rshn: [1.85], rft: [-0.6] },
  // The same on the left foot, the right brought back in behind it.
  speedL: { root: { y: -0.36 }, torso: [1.0], head: [-0.8], lua: [0.6, 0, 0.12], lfa: [0, 0, -1.3], rua: [0.6, 0, -0.12], rfa: [0, 0, 1.3], lth: [-1.25, 0, 0.03], lshn: [1.85], lft: [-0.6], rth: [-0.55, 0, -0.03], rshn: [2.15], rft: [0.3] },
  // Low on the left, the right leg pushed straight out to the side.
  speedPush: { root: { y: -0.355 }, torso: [1.0, 0.08], head: [-0.8], lua: [0.6, 0, 0.12], lfa: [0, 0, -1.3], rua: [0.6, 0, -0.12], rfa: [0, 0, 1.3], lth: [-1.25, 0, 0.05], lshn: [1.85], lft: [-0.6], rth: [-0.3, 0, -0.93], rshn: [0.05], rft: [0.15, 0, 0.3] },
  // On the start line: one foot ahead, low, the other arm forward.
  speedStart: { root: { y: -0.25 }, torso: [0.7], head: [-0.55], lua: [0.85, 0, 0.2], lfa: [-0.7], rua: [-1.0, 0, -0.1], rfa: [-0.9], lth: [-1.1, 0, 0.05], lshn: [1.35], lft: [-0.25], rth: [0.6, -0.5, -0.12], rshn: [0.4], rft: [-0.75] },
  // On the left, the right leg swung through and held out in front.
  freeFront: { root: { y: -0.03 }, torso: [0.05], head: [-0.05], ...armsOut, lth: [-0.15, 0, 0.02], lshn: [0.3], lft: [-0.15], rth: [-0.62, 0, -0.03], rshn: [0.05], rft: [0.45] },
  // On the left, the right stretched behind, both knees soft: a long dance edge.
  freeBack: { root: { y: -0.06 }, torso: [0.08], head: [-0.05], ...armsOut, lth: [-0.35, 0, 0.02], lshn: [0.7], lft: [-0.35], rth: [0.6, 0, -0.05], rshn: [0.05], rft: [0.5] },
  // On the left, the right foot crossing behind it.
  crossBehind: { root: { y: -0.05 }, torso: [0.1], head: [-0.05], ...armsOut, lth: [-0.3, 0, -0.02], lshn: [0.6], lft: [-0.3], rth: [0.1, 0, 0.27], rshn: [0.75], rft: [-0.1] },
  // A slide chasse: on the left, the right foot sliding off the ice in front, leg straight.
  slide: { root: { y: -0.06 }, torso: [0.04], head: [0], ...armsOut, lth: [-0.35, 0, 0.02], lshn: [0.7], lft: [-0.35], rth: [-0.42, 0, -0.03], rshn: [0.02], rft: [0.35] },
  // A spread eagle: both feet on the ice, heels toward each other and toes turned out, hips open, tall.
  spreadEagle: { root: { y: -0.058 }, torso: [-0.06], head: [-0.05], lua: [-0.1, 0, 1.4], lfa: [-0.1], rua: [-0.1, 0, -1.4], rfa: [-0.1], lth: [0, 1.25, 0.34], lshn: [0.06], lft: [0], rth: [0, -1.25, -0.34], rshn: [0.06], rft: [0] },
  // An Ina Bauer: the front knee deep, the back leg straight, the feet on two lines, the chest open.
  inaBauer: { root: { y: -0.205 }, torso: [-0.3], head: [-0.3], lua: [-0.3, 0, 1.9], lfa: [-0.15], rua: [-0.2, 0, -1.2], rfa: [-0.15], lth: [-0.95, 0.35, 0.12], lshn: [1.35], lft: [-0.4], rth: [0.62, -0.9, -0.12], rshn: [0.05], rft: [-0.1] },
  // A knee slide: one foot flat in front, down on the other knee, arms open to the sides.
  kneeSlide: { root: { y: -0.48 }, torso: [-0.05], head: [-0.15], lua: [-0.4, 0, 1.7], lfa: [-0.1], rua: [-0.4, 0, -1.7], rfa: [-0.1], lth: [-1.6, 0, 0.1], lshn: [1.4], lft: [0.2], rth: [0.05, 0, -0.08], rshn: [1.55], rft: [0.6] },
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

/* The skater on a card at time t (0 to 1): joints blended between the keys around it; place, facing and height blended too. */
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (f) => f * f * (3 - 2 * f);
export function poseOn(card, t) {
  const K = card.keys;
  let i = 0;
  while (i < K.length - 2 && t > K[i + 1][0]) i++;
  const [t0, p0, x0, z0, r0, h0, l0] = K[i], [t1, p1, x1, z1, r1, h1, l1] = K[i + 1];
  const f = Math.min(1, Math.max(0, (t - t0) / (t1 - t0 || 1)));
  const e = smooth(f);
  const A = poseOf(p0), B = poseOf(p1), q = {};
  for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
    if (k === "root") continue;
    const a = A[k] || [], b = B[k] || [];
    q[k] = [0, 1, 2].map((j) => lerp(a[j] || 0, b[j] || 0, e));
  }
  // Facing turns at an even pace between keys (a spin keeps spinning); height and crouch ease in and out.
  q.root = { y: lerp((A.root || {}).y || 0, (B.root || {}).y || 0, e) + lerp(h0 || 0, h1 || 0, e), ry: lerp(r0, r1, f), lean: lerp(l0 || 0, l1 || 0, e) };
  return { q, x: lerp(x0, x1, e), z: lerp(z0, z1, e) };
}
