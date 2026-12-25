/* Headshots: how a skater stands for their profile picture, and where it's looked at from (design/first-faces.jpg, the
   owner's yes 2026-12-24). The names and the colors behind are in lookbook.js. No three.js here. */
const IN = { lua: [-1.3, 0, 0.3], lfa: [0, 0, -1.45], rua: [-1.3, 0, -0.3], rfa: [0, 0, 1.45] }, OUT = { lua: [-0.25, 0, 1.15], lfa: [-0.25], rua: [-0.25, 0, -1.15], rfa: [-0.25] };
const p = (o) => ({ from: "stand", ...o });
export const HEADS = {
  hello: { pose: p({ head: [-0.04, 0.12, 0.06] }), ry: 0.22, cam: [0, 1.74, 1.28], look: [0, 1.69, 0] },
  wave: { pose: p({ rua: [-0.25, 0, -2.5], rfa: [-0.2, 0, -0.35], head: [-0.06, 0.05, -0.12] }), ry: 0.12, cam: [-0.08, 1.8, 1.5], look: [-0.08, 1.74, 0] },
  cheer: { pose: p({ lua: [0, 0, 2.62], lfa: [-0.5], rua: [0, 0, -2.62], rfa: [-0.5], head: [-0.16, 0], torso: [-0.08, 0] }), ry: 0.08, cam: [0, 1.8, 1.8], look: [0, 1.79, 0] },
  spin: { pose: p({ ...IN, head: [0, 0.1, 0.05] }), ry: 0.4, cam: [0.04, 1.72, 1.62], look: [0.04, 1.63, 0] },
  back: { pose: p({ head: [-0.1, -1.0, 0.1], torso: [0, -0.4] }), ry: 2.0, cam: [0.02, 1.76, 1.3], look: [0.02, 1.69, 0] },
  land: { pose: p({ ...OUT, torso: [0.1, 0.1], head: [-0.12, -0.2, 0.05] }), ry: 0.75, cam: [0.06, 1.72, 1.5], look: [0.06, 1.66, 0] },
  lay: { pose: p({ lua: [-2.75, 0, 0.75], lfa: [-0.6, 0, -0.7], rua: [-2.75, 0, -0.75], rfa: [-0.6, 0, 0.7], head: [-0.34, 0.1, 0.1], torso: [-0.14] }), ry: 0.4, cam: [-0.04, 1.8, 1.65], look: [-0.06, 1.83, 0] },
  snow: { pose: p({ head: [-0.42, 0.05, 0.08], torso: [-0.06] }), ry: 0.35, cam: [0, 1.72, 1.32], look: [0, 1.67, 0] },
};
/* The same for the whole skater, on the pond or the night rink (lookbook.js, STANDS): facing you, so their hair and makeup
   show, or in a move seen from its best side. */
const H = Math.PI / 2;
export const STAND = {
  wave: { pose: p({ rua: [-0.25, 0, -2.5], rfa: [-0.2, 0, -0.35], lua: [-0.1, 0, 0.55], lfa: [-0.3], head: [-0.06, 0.05, -0.1] }), ry: 0 },
  hips: { pose: p({ lua: [0.25, 0, 0.75], lfa: [-0.5, 0, -1.35], rua: [0.25, 0, -0.75], rfa: [-0.5, 0, 1.35], head: [-0.04, 0.05, 0.08], lth: [0, 0, 0.05], rth: [0, 0, -0.12] }), ry: 0 },
  cheer: { pose: p({ lua: [0, 0, 2.45], lfa: [-0.35], rua: [0, 0, -2.45], rfa: [-0.35], head: [-0.16, 0], torso: [-0.06, 0] }), ry: 0 },
  star: { pose: p({ lua: [0, 0, 1.45], lfa: [0, 0, 0.2], rua: [0, 0, -1.45], rfa: [0, 0, -0.2], head: [-0.1, 0.05, 0.08], lth: [0, 0, 0.16], rth: [0, 0, -0.16] }), ry: 0 },
  glide: { pose: "glideL", ry: 0.3 },
  spiral: { card: "basic-6.fwd-spiral", t: 0.55, ry: H * 0.8 },
  layback: { pose: "layback", ry: H * 0.7 },
  land: { card: "pre-free-skate.waltz-jump", t: 0.95, ry: H * 0.62 },
};
export const headShot = (outfit) => HEADS[outfit?.look?.pose] || HEADS.hello;
