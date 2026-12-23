/* Our skater (the owner approved the look, 2026-12-01, design/character.html): built from shapes in three.js, every piece in
   its outfit colour, figure skates whose blades carry their two edges (outside blue, inside coral). */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { inSet } from "./setlist.js";

export const OUTFITS = [
  { name: "Lodge colours", toque: "#c8402f", jacket: "#127a73", pants: "#22355a", gloves: "#f4c04e", skates: "#f7f7f2", skin: "#d9a37e", hair: "#3b2a20" },
  { name: "Your example: green toque, white jacket, red pants, purple gloves, black skates", toque: "#1f7a4f", jacket: "#f4f4f0", pants: "#c8402f", gloves: "#7b4fc8", skates: "#1b1d22", skin: "#b9805b", hair: "#1e1611" },
  { name: "Night skate", toque: "#c9b8ff", jacket: "#2c4466", pants: "#111827", gloves: "#9fd3f5", skates: "#f7f7f2", skin: "#f0c7a8", hair: "#a0662c" },
];
const NAMES = { toque: "Toque", jacket: "Jacket", pants: "Pants", gloves: "Gloves", skates: "Skates" };

export function mats(o) {
  const m = (c, r = 0.65, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0, ...extra });
  return { skin: m(o.skin, 0.55), hair: m(o.hair, 0.7), toque: m(o.toque, 0.9), toqueBand: m(new THREE.Color(o.toque).multiplyScalar(0.8), 0.95),
    jacket: m(o.jacket, 0.7), pants: m(o.pants, 0.6), gloves: m(o.gloves, 0.85), skates: m(o.skates, 0.4), sole: m("#3a3f47", 0.6),
    blade: m("#c3ccd6", 0.22, { metalness: 0.3 }), eye: m("#16161c", 0.3), mouth: m("#9c4a43", 0.6), cheek: m("#e98f84", 0.8, { transparent: true, opacity: 0.35 }) };
}
// A smooth shape turned around an axis from a profile [radius, height]; flatten squashes it front to back.
function lathe(pts, m, flatten = 1, seg = 20) {
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), m);
  mesh.scale.z = flatten;
  return mesh;
}
function joint(parent, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }
function sphere(r, m, sx = 1, sy = 1, sz = 1) { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), m); s.scale.set(sx, sy, sz); return s; }

// A figure skating blade (after the owner's example of a real one, 2026-12-01; our own simple version): a long thin
// steel runner, longer than the boot, with a rocker-curved bottom, a tail past the heel and toe pick teeth at the front;
// two separate mounts, a wide sole plate under the ball of the foot and a heel plate under the heel, each on its own
// slanted post with a window cut through it; and an open arch between the posts. Side profile: u forward, v up, in the
// foot's own coordinates (the boot's sole is at v = -0.127, its heel at -0.143). Hollow-ground underneath, so the runner
// has two edges: outside (blue) and inside (coral).
const rocker = (u) => -0.19 + 0.75 * (u - 0.04) ** 2;
function profile(pts, holes = []) {
  const sh = new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(u, v)));
  for (const h of holes) sh.holes.push(new THREE.Path(h.map(([u, v]) => new THREE.Vector2(u, v))));
  return sh;
}
function slab(shape, width, m) {
  const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 1, curveSegments: 8 }), m);
  mesh.rotation.y = -Math.PI / 2; mesh.position.x = width / 2;
  return mesh;
}
function figureBlade(M, edges = false, side = 1, only = null) {
  const g = new THREE.Group();
  const us = [];
  for (let u = -0.125; u <= 0.2; u += 0.008) us.push(+u.toFixed(4));
  const SOLE = -0.133, HEEL = -0.153;
  const r = (u) => rocker(u) + 0.014;
  // The runner: bottom on the rocker, about 1.4 cm tall, its tail rising behind the heel; toe pick teeth at the front.
  const bottom = us.filter((u) => u <= 0.19).map((u) => [u, rocker(u)]);
  const t = rocker(0.19);
  const pick = [[0.197, t + 0.005], [0.193, t + 0.011], [0.203, t + 0.015], [0.198, t + 0.021], [0.208, t + 0.026], [0.202, t + 0.032], [0.211, t + 0.037], [0.203, t + 0.044]];
  // The frame above the runner: up the toe to the sole plate, along under the sole, a sweeping arch down to the runner
  // and up again into the heel stanchion, then back along under the heel and down the tail.
  const frame = [
    [0.198, SOLE - 0.004], [0.04, SOLE - 0.004],
    [0.03, r(0.03) + 0.022], [0.0, r(0.0) + 0.014], [-0.02, r(-0.02) + 0.02],
    [-0.025, HEEL - 0.004], [-0.105, HEEL - 0.004], [-0.122, r(-0.122) + 0.004],
  ];
  const sh = profile([...bottom, ...pick, ...frame]);
  // Windows in the toe and heel stanchions, as on real blades.
  sh.holes.push(new THREE.Path([[0.06, r(0.06) + 0.008], [0.17, r(0.17) + 0.012], [0.15, SOLE - 0.012], [0.07, SOLE - 0.012]].map(([u, v]) => new THREE.Vector2(u, v))));
  sh.holes.push(new THREE.Path([[-0.098, r(-0.098) + 0.008], [-0.04, r(-0.04) + 0.008], [-0.038, HEEL - 0.012], [-0.09, HEEL - 0.012]].map(([u, v]) => new THREE.Vector2(u, v))));
  g.add(slab(sh, 0.0045, M.blade));
  // The sole and heel plates under the boot, wider than the runner, with rounded ends.
  const plate = (u0, u1, v, w) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, 0.004, 18), M.blade);
    m.scale.z = (u1 - u0) / w; m.position.set(0, v - 0.002, (u0 + u1) / 2);
    return m;
  };
  g.add(plate(0.035, 0.19, SOLE, 0.062), plate(-0.105, -0.02, HEEL, 0.055));
  if (edges) {
    const w = 0.0045;
    // the outside edge is on the side away from the other foot: +x for the left skate, -x for the right
    for (const [x, c, k] of [[side * (w / 2 + 0.0012), 0x2a7fc1, "out"], [-side * (w / 2 + 0.0012), 0xc8402f, "in"]]) {
      if (only && only !== k) continue;
      const pts = us.filter((u) => u > -0.11 && u < 0.19).map((u) => new THREE.Vector3(x, rocker(u) + 0.0015, u));
      const line = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.002, 5), new THREE.MeshBasicMaterial({ color: c }));
      line.userData.edge = k;
      g.add(line);
    }
  }
  return g;
}

// One skate (s: 1 left, -1 right), after a real figure skating boot: it rises just above the ankle with a padded
// collar and a forward lean, the tongue stands above the top, laces run from the toe box up to hooks, the toe is rounded,
// and a tall heel block lifts the heel onto the blade's heel plate. Drawn from a side profile (u forward, v up, the
// ankle at 0, the sole at -0.127) and rounded off at every edge.
export function makeSkate(M, o, s, edges, only = null) {
  const g = new THREE.Group();
  const W = 0.072;
  const upper = profile([
    [-0.06, -0.127], [0.14, -0.127], [0.178, -0.122], [0.196, -0.108], [0.195, -0.093], [0.18, -0.082],
    [0.12, -0.066], [0.075, -0.043], [0.058, -0.01], [0.06, 0.04], [0.068, 0.072],
    [-0.04, 0.072], [-0.058, 0.03], [-0.07, -0.03], [-0.077, -0.085], [-0.072, -0.115],
  ]);
  const boot = new THREE.Mesh(new THREE.ExtrudeGeometry(upper, { depth: W - 0.024, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 4, curveSegments: 10 }), M.skates);
  boot.rotation.y = -Math.PI / 2; boot.position.x = (W - 0.024) / 2;
  g.add(boot);
  // The tongue, standing a little above the top at the front.
  const tongue = new THREE.Mesh(new THREE.ExtrudeGeometry(profile([[0.04, 0.02], [0.07, 0.02], [0.082, 0.088], [0.05, 0.092]]),
    { depth: 0.04, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 3 }), M.skates);
  tongue.rotation.y = -Math.PI / 2; tongue.position.x = 0.02; g.add(tongue);
  // The padded collar round the top.
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.009, 8, 20), M.skates);
  collar.rotation.x = Math.PI / 2 + 0.12; collar.scale.set(1.05, 1.6, 1); collar.position.set(0, 0.076, 0.012); g.add(collar);
  // Laces criss-crossing up the front, and hooks near the top.
  const dark = new THREE.Color(o.skates).getHSL({}).l > 0.5;
  const laceM = new THREE.MeshStandardMaterial({ color: dark ? 0xdfe3e7 : 0x8a939c, roughness: 0.9 });
  const hookM = new THREE.MeshStandardMaterial({ color: 0x8c96a1, roughness: 0.3, metalness: 0.6 });
  const front = [[0.165, -0.078], [0.14, -0.071], [0.115, -0.062], [0.095, -0.05], [0.078, -0.036], [0.068, -0.018]];
  // Each lace turns the other way from the one before, so they cross. (indexOf on a new [u, v] array was always -1, so
  // every lace turned the same way: bug hunt, 2026-12-04.)
  for (const [i, [u, v]] of front.entries()) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.004, 0.006), laceM);
    l.position.set(0, v + 0.009, u + 0.002); l.rotation.y = (i % 2 ? 0.35 : -0.35); g.add(l);
    for (const x of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 8, 6), hookM); e.position.set(x * 0.027, v + 0.008, u); g.add(e); }
  }
  for (const v of [0.012, 0.036, 0.058]) for (const x of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.005, 0.0016, 6, 10, Math.PI * 1.4), hookM);
    h.position.set(x * 0.033, v, 0.062 - v * 0.08); h.rotation.y = Math.PI / 2; g.add(h);
  }
  // The sole edge, and the tall heel block the heel plate bolts to.
  const sole = new THREE.Mesh(new THREE.BoxGeometry(W - 0.004, 0.006, 0.215), M.sole); sole.position.set(0, -0.13, 0.065); g.add(sole);
  const heel = new THREE.Mesh(new THREE.ExtrudeGeometry(profile([[-0.07, -0.127], [0.0, -0.127], [-0.004, -0.15], [-0.068, -0.15]]),
    { depth: W - 0.016, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 1 }), M.sole);
  heel.rotation.y = -Math.PI / 2; heel.position.x = (W - 0.016) / 2; g.add(heel);
  g.add(figureBlade(M, edges, s, only));
  return g;
}

export function skater(outfit, opts = {}) {
  const o = inSet(outfit); // the plain skater wears a set's colours, without its prints
  const M = mats(o);
  const root = new THREE.Group();
  const hips = joint(root, 0, 1.0, 0);
  hips.add(sphere(0.135, M.pants, 1, 0.75, 0.78));
  const torso = joint(hips, 0, 0.04, 0);
  // Waist to shoulders: narrow at the waist, fuller at the chest, round at the shoulders.
  torso.add(lathe([[0.001, 0], [0.12, 0], [0.112, 0.1], [0.118, 0.2], [0.142, 0.32], [0.15, 0.4], [0.13, 0.47], [0.075, 0.52], [0.001, 0.53]], M.jacket, 0.7));
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.02, 8, 16), M.jacket); collar.rotation.x = Math.PI / 2; collar.position.y = 0.52; torso.add(collar);
  const zip = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.42, 0.004), new THREE.MeshStandardMaterial({ color: new THREE.Color(o.jacket).multiplyScalar(0.7) })); zip.position.set(0, 0.29, 0.1); torso.add(zip);
  const neck = joint(torso, 0, 0.52, 0);
  neck.add(lathe([[0.04, 0], [0.038, 0.07], [0.001, 0.075]], M.skin));
  const head = joint(neck, 0, 0.17, 0.005);
  head.add(sphere(0.1, M.skin, 0.92, 1.12, 1));
  const jaw = sphere(0.075, M.skin, 1, 0.8, 0.95); jaw.position.set(0, -0.055, 0.02); head.add(jaw);
  for (const s of [-1, 1]) {
    const e = sphere(0.012, M.eye, 1, 1.25, 0.6); e.position.set(0.036 * s, 0.005, 0.088); head.add(e);
    const ear = sphere(0.022, M.skin, 0.5, 1, 0.8); ear.position.set(0.092 * s, -0.005, 0); head.add(ear);
    const ck = sphere(0.018, M.cheek, 1, 0.6, 0.4); ck.position.set(0.052 * s, -0.035, 0.08); head.add(ck);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.006, 0.006), M.hair); brow.position.set(0.037 * s, 0.035, 0.09); brow.rotation.z = -0.12 * s; head.add(brow);
  }
  const nose = sphere(0.014, M.skin, 0.8, 1, 1); nose.position.set(0, -0.02, 0.1); head.add(nose);
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.004, 6, 12, Math.PI), M.mouth); mouth.position.set(0, -0.052, 0.09); mouth.rotation.z = Math.PI; head.add(mouth);
  const hair = sphere(0.104, M.hair, 0.95, 1.1, 1.02); hair.position.set(0, 0.012, -0.012); head.add(hair);
  const tail = sphere(0.04, M.hair, 0.8, 1.4, 0.8); tail.position.set(0, -0.06, -0.1); head.add(tail);
  // The toque: a knit dome, a folded band, a pompom.
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.108, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.toque); dome.scale.set(0.98, 1.15, 1.02); dome.position.y = 0.04; head.add(dome);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.106, 0.045, 20), M.toqueBand); band.position.y = 0.045; band.scale.z = 1.02; head.add(band);
  const pom = sphere(0.038, M.toque); pom.position.y = 0.175; head.add(pom);
  const parts = { root, hips, torso, neck, head };
  for (const [side, s] of [["l", 1], ["r", -1]]) {
    const sh = joint(torso, 0.155 * s, 0.44, 0);
    sh.add(sphere(0.05, M.jacket));
    const ua = joint(sh, 0, 0, 0);
    ua.add(lathe([[0.001, -0.28], [0.038, -0.27], [0.044, -0.13], [0.046, 0]], M.jacket));
    const el = joint(ua, 0, -0.27, 0); el.add(sphere(0.037, M.jacket));
    const fa = joint(el, 0, 0, 0);
    fa.add(lathe([[0.001, -0.245], [0.03, -0.24], [0.034, -0.12], [0.037, 0]], M.jacket));
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.02, 14), M.gloves); cuff.position.y = -0.24; fa.add(cuff);
    const hand = joint(fa, 0, -0.26, 0);
    const palm = sphere(0.038, M.gloves, 0.75, 1.15, 0.5); palm.position.y = -0.03; hand.add(palm);
    const thumb = sphere(0.015, M.gloves, 1, 1.8, 1); thumb.position.set(-0.025 * s, -0.012, 0.012); thumb.rotation.z = 0.5 * s; hand.add(thumb);
    // Legs: a fuller thigh, a knee, a calf that swells then narrows to the boot.
    const th = joint(hips, 0.075 * s, -0.04, 0);
    th.add(lathe([[0.001, -0.44], [0.05, -0.43], [0.064, -0.28], [0.074, -0.1], [0.075, 0]], M.pants));
    const kn = joint(th, 0, -0.43, 0); kn.add(sphere(0.05, M.pants));
    const shn = joint(kn, 0, 0, 0);
    shn.add(lathe([[0.001, -0.345], [0.036, -0.34], [0.046, -0.24], [0.054, -0.1], [0.048, 0]], M.pants));
    const ft = joint(shn, 0, -0.33, 0);
    ft.add(makeSkate(M, o, s, !!opts.edges));
    for (const [k, v] of Object.entries({ sh, ua, fa, th, shn, ft })) parts[side + k] = v;
  }
  return parts;
}

// Angles [x, y, z]: forward is +z. Leg forward = negative x; knee bend = positive x. Arm out to the side: + for left, - for right.
export function pose(p, q) {
  for (const k of Object.keys(q)) if (p[k] && k !== "root") p[k].rotation.set(q[k][0] || 0, q[k][1] || 0, q[k][2] || 0);
  if (q.root) { p.root.position.y = q.root.y || 0; p.root.rotation.set(0, q.root.ry || 0, -(q.root.lean || 0)); } // lean: + toward the skater's left
}
export const POSES = {
  stand: { torso: [0.02], head: [0.03, 0.2], lua: [0.08, 0, 0.22], lfa: [-0.35], rua: [0.08, 0, -0.22], rfa: [-0.35], lth: [-0.04, 0, 0.03], lshn: [0.08], rth: [0.04, 0, -0.03], rshn: [0.08], lft: [0, 0.25], rft: [0, -0.25] },
  glide: { root: { y: -0.07 }, torso: [0.2, 0.25], head: [-0.12, -0.2], lua: [0.75, 0, 0.5], lfa: [-0.3], rua: [0.8, 0, -0.55], rfa: [-0.3], lth: [-0.5, 0, 0.05], lshn: [0.85], lft: [-0.3], rth: [0.55, 0, -0.1], rshn: [0.2], rft: [0.55] },
  takeoff: { root: { y: 0.07 }, torso: [0.02], head: [-0.1], lua: [-1.95, 0, 0.3], lfa: [-0.35], rua: [-1.95, 0, -0.3], rfa: [-0.35], lth: [0.15], lshn: [0.15], lft: [0.55], rth: [-1.25, 0, -0.05], rshn: [0.4], rft: [0.25] },
  air: { root: { y: 0.46, ry: Math.PI / 2 }, torso: [0.0], head: [0.0, 0.35], lua: [-0.3, 0, 1.2], lfa: [-0.35], rua: [-0.3, 0, -1.2], rfa: [-0.35], lth: [0.0, 0, 0.55], lshn: [0.3], lft: [0.3], rth: [0.0, 0, -0.7], rshn: [0.1], rft: [-0.1] },
  // On the right foot alone, the free leg behind, for looking at the edges from behind.
  right: { torso: [0.05], head: [0, 0, 0], lua: [0, 0, 1.25], lfa: [-0.2], rua: [0, 0, -1.25], rfa: [-0.2], lth: [0.55, 0, 0.1], lshn: [0.7], lft: [0.5], rth: [-0.1], rshn: [0.25], rft: [-0.15] },
  land: { root: { y: -0.08, ry: Math.PI }, torso: [0.22, -0.15], head: [-0.12, 0.2], lua: [-0.15, 0, 1.4], lfa: [-0.12], rua: [-0.15, 0, -1.45], rfa: [-0.12], lth: [0.95, 0, 0.12], lshn: [0.05], lft: [0.6], rth: [-0.38], rshn: [0.8], rft: [-0.35] },
};

