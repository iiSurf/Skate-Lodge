/* Each program's cover in Practice: your skater, and the partner or team some programs have, in one clear moment of it (the
   owner, 2026-12-24: the old ones were stills from the first skill's card, and some looked awkward). Joint angles as in
   poses.js. ry turns the whole picture; at: [to the right, toward you], in metres; own turns only you; the rest of a team
   is in `with`. No three.js here. */
import { PALMS } from "./heads.js";

const H = Math.PI / 2, wide = { lua: [-0.15, 0, 1.4], lfa: [-0.12], rua: [-0.15, 0, -1.4], rfa: [-0.12] };
const UP = { lua: [-0.1, 0, 2.35], lfa: [-0.35], rua: [-0.1, 0, -2.35], rfa: [-0.35], ...PALMS };
/* A hand on the hip, and a hand on a neighbor's shoulder: [the left one, the right one]. */
const HIP = [{ lua: [0.25, 0, 0.75], lfa: [-0.5, 0, -1.35] }, { rua: [0.25, 0, -0.75], rfa: [-0.5, 0, 1.35] }], LINK = [{ lua: [0.12, 0, 1.42], lfa: [0] }, { rua: [0.12, 0, -1.42], rfa: [0] }];
/* Synchro's line, everyone with the same leg out. */
const line = (l, r) => ({ from: "freeFront", ...l, ...r, head: [-0.08, 0] });
export const COVERS = {
  "snowplow-sam": { pose: { from: "snowplow", ...wide, rua: [-0.2, 0, -1.95], rfa: [-0.2, 0, -0.85], rhand: PALMS.rhand, head: [-0.08, 0, -0.1] }, ry: 0.12 },
  "lts-basic": { pose: { from: "pushL", head: [-0.25, -0.25] }, ry: 0.75 },
  hockey: { pose: { from: "hockey", root: { y: -0.16 }, torso: [0.42, 0], head: [-0.42, -0.2], lua: [-0.75, 0, 0.5], lfa: [-0.9, 0, -0.35], rua: [-0.75, 0, -0.5], rfa: [-0.9, 0, 0.35], lth: [-0.75, 0.25, 0.2], lshn: [1.3], lft: [-0.55], rth: [-0.75, -0.25, -0.2], rshn: [1.3], rft: [-0.55] }, ry: 0.7 },
  "lts-adult": { pose: { from: "freeBack", ...wide, head: [-0.08, -0.35] }, ry: 1.0 },
  adaptive: { pose: { from: "swizzleOut", ...wide, head: [-0.12, -0.2, 0.06] }, ry: 0.55 },
  "adaptive-badges": { pose: { from: "glideL", ...UP, head: [-0.2, 0] }, ry: 0.15 },
  "lts-freeskate": { pose: { from: "splitAir", head: [-0.1, -0.3] }, ry: 0.9 },
  speed: { pose: { from: "speedPush", head: [-0.8, -0.2] }, ry: 0.75 },
  axel: { pose: { from: "swingR", root: { y: 0.16 }, lua: [-1.0, 0, 0.75], lfa: [-0.45], rua: [-1.0, 0, -0.75], rfa: [-0.45], torso: [-0.05, 0.1], head: [-0.12, -0.2], rth: [-1.25, 0, -0.1], rshn: [0.7], rft: [0.4] }, ry: 0.85 },
  synchro: { pose: line(LINK[0], LINK[1]), at: [0, 0], with: [{ pose: line(LINK[0], HIP[1]), at: [-0.56, 0] }, { pose: line(HIP[0], LINK[1]), at: [0.56, 0] }] },
  dance: { pose: { from: "freeBack", ...wide }, at: [-0.34, 0], own: 0.9, with: [{ pose: { from: "freeBack", ...wide }, at: [0.34, -0.25], ry: 0.9 }] },
  pairs: { pose: { from: "spiral", head: [-0.95, -0.12] }, at: [-0.5, 0], own: 1.0, with: [{ pose: { from: "lunge", head: [-0.05, -0.45] }, at: [0.62, -0.1], ry: 1.0 }] },
  theatre: { pose: { from: "stand", ...UP }, at: [0, 0], with: [{ pose: { from: "crouch", ...LINK[1], rua: [-0.1, 0, -1.9], rhand: PALMS.rhand }, at: [-0.6, 0.12], ry: 0.25 }, { pose: { from: "crouch", ...LINK[0], lua: [-0.1, 0, 1.9], lhand: PALMS.lhand }, at: [0.6, 0.12], ry: -0.25 }] },
  artistry: { pose: "lunge", ry: 0.6 },
};
