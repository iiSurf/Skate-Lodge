/* Your skater glides on Home (design/play/lap.js, which the owner watched and approved, 2026-12-24: "relaxing and flowing ... the
   kind of movement a skater may have while talking to someone on ice, and that someone is the user"). They face you, drift
   back a little, glide up to you, talk with their hands, and drift back to where the still picture stands. Their blade buddy
   drifts along after them, the picked ice trail shines behind, and the picked move is done once, slowly, out on the pond.
   Holding a stuffed animal (toy/hold.js, the owner, 2026-12-25), they show it to you, lift it and go round with it, and hug it.

   It must cost the page nothing: it starts only when Home has nothing else to do, plays once, and rests on the still
   picture. It waits while the page is hidden or scrolled away, and gives up on a device that can't keep it smooth. With
   Reduce Motion it never loads (hero.js decides). */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { quick, settle } from "../skill/quick.js";
import { loadModel, softSkater, poseSoft } from "../skill/soft.js";
import { looksReady } from "../skill/looks.js";
import { poseOf, poseOn } from "../skill/poses.js";
import { CARDS } from "../skill/cards.js";
import { STAND } from "../skill/heads.js";
import { lids } from "../skill/lids.js";
import { buddy, BUDDIES } from "../buddy/models.js";
import { TRAILS } from "../game/gifts.js";

/* The eyes Home's two pond pictures were drawn with, and where everyone goes on them: at, where the still picture stands; far,
   out on the pond; near, up by you; pal, the buddy's place beside; close, as near as the buddy comes; turn, the way they
   face at each. The night rink borrows the phone's. */
const PHONE = { size: [786, 1080], fov: 33, eye: [0, 1.6, 12.2], look: [0, 2.12, 0], at: [0.97, 5.06], far: [0.12, 2.2], near: [0.72, 6.7], pal: [-0.74, 0.34], close: 5.75, turn: [0.04, 0.46, -0.26] };
export const PLATE = {
  home: PHONE,
  wide: { size: [2428, 800], fov: 18.5, eye: [-3.9, 1.5, 16.5], look: [-3.9, 1.66, 0], at: [-1.35, 5.2], far: [-2.85, 1.6], near: [-2.05, 8.1], pal: [-0.86, 0.4], close: 6.4, turn: [0.04, 0.5, -0.3] },
  rink: { ...PHONE, far: [0.4, 3.9], near: [0.74, 6.2], turn: [0.04, 0.4, -0.24] },
  hall: { ...PHONE, far: [0.4, 3.9], near: [0.66, 5.55], turn: [0.04, 0.4, -0.24] }, // the rink on a computer, which is low
};
const H = Math.PI / 2, mix = (a, b, t) => a + (b - a) * t, cl = (t) => Math.min(1, Math.max(0, t)), ease = (t) => ((t = cl(t)), t * t * (3 - 2 * t));
const turnTo = (a, b, t) => a + ((((b - a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) * t;
function blend(A, B, t) {
  const q = {};
  for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
    if (k === "root") continue;
    const a = A[k] || [], b = B[k] || [];
    q[k] = [0, 1, 2].map((j) => mix(a[j] || 0, b[j] || 0, t));
  }
  q.root = { y: mix(A.root?.y || 0, B.root?.y || 0, t) };
  return q;
}
/* How far along its way a glide is: it gathers slowly, holds, and dies away, as a glide does. */
const GLIDE = (() => {
  const n = 400, a = [0];
  for (let i = 1; i <= n; i++) {
    const u = (i - 0.5) / n;
    a.push(a[i - 1] + ease(u / 0.42) * ease((1 - u) / 0.46));
  }
  return a.map((x) => x / a[n]);
})();
const along = (u) => {
  const x = cl(u) * 400, i = Math.min(399, Math.floor(x));
  return mix(GLIDE[i], GLIDE[i + 1], x - i);
};
/* In slowly from a, held, and out slowly by b. */
const hold = (t, a, b, soft = 1.1) => ease((t - a) / soft) * ease((b - t) / soft);

/* Someone talking with you: arms easy and a little open; one hand telling the story; both; "come along"; a laugh. */
const EASY = { from: "stand", torso: [0.03], lua: [-0.16, 0, 0.36], lfa: [-0.42, 0, -0.06], rua: [-0.16, 0, -0.36], rfa: [-0.42, 0, 0.06] };
const TELL = { rua: [-0.5, 0, -0.42], rfa: [-1.05, 0, -0.42], rhand: [-0.25, -1.2, 0] };
const BOTH = { lua: [-0.42, 0, 0.5], lfa: [-0.95, 0, 0.34], lhand: [-0.2, 1.2, 0], rua: [-0.42, 0, -0.5], rfa: [-0.95, 0, -0.34], rhand: [-0.2, -1.2, 0] };
const COME = { lua: [-0.62, 0, 0.72], lfa: [-0.5, 0, 0.42], lhand: [-0.2, 1.3, 0] };
const BACK = { lua: [0.62, 0, 0.2], lfa: [-0.1, 0, -1.05], lhand: [0, 0, -0.2], rua: [0.62, 0, -0.2], rfa: [-0.1, 0, 1.05], rhand: [0, 0, 0.2] };
const LAUGH = { laugh: [1], lua: [-0.62, 0, 0.16], lfa: [-1.72, 0, -0.5], lhand: [0, 0.4, 0] };
const LEGS = ["lth", "lshn", "lft", "rth", "rshn", "rft"];
function over(q, part, w) {
  if (w > 0) for (const [k, v] of Object.entries(part)) q[k] = [0, 1, 2].map((j) => mix(q[k]?.[j] || 0, v[j] || 0, w));
}

/* The picked move (0080_level_road.sql), slower and softer than on its skill card. long: seconds; go: metres it travels, the way
   they face; card: its card's own drawing; or a pose held, with whole turns as slow as a music box. */
const MOVES = {
  spiral: { long: 7, go: 1.35, pose: poseOn(CARDS["basic-6.fwd-spiral"], 0.55).q, in: 1.9, out: 1.9 },
  "waltz-jump": { long: 6, go: 1.25, card: "pre-free-skate.waltz-jump" },
  "loop-jump": { long: 6.4, go: 1.1, card: "free-skate-3.loop-jump" },
  axel: { long: 7, go: 1.35, card: "free-skate-6.beginning-axel" },
  "layback-spin": { long: 8.5, turns: 4, pose: poseOf("layback"), in: 1.7, out: 1.7 },
  "sit-spin": { long: 8.5, turns: 4, pose: poseOf("sit"), in: 2, out: 2 },
  "camel-spin": { long: 8.5, turns: 3, pose: poseOf("camel"), in: 1.9, out: 1.9 },
};
export const MOVE_IDS = Object.keys(MOVES);

/* A blink every few seconds, never on a beat. */
const blinkAt = (t, seed) => {
  let b = 0;
  for (let i = 0, at = 1.3 + seed; at < 60; i++, at += 2.3 + 1.9 * Math.abs(Math.sin(i * 2.4 + seed * 5))) b = Math.max(b, 1 - Math.abs(t - at) / 0.1);
  return Math.max(0, b);
};
/* Where they are, the way they face and what their body does, at any moment. */
export function story({ plate = PLATE.home, stand = "wave", move = null } = {}) {
  const V = (x, z) => new THREE.Vector3(x, 0, z), [y0, y1, y2] = plate.turn, S = V(...plate.at), F = V(...plate.far), N = V(...plate.near);
  const arc = (a, ya, b, yb, back) => {
    const n = a.distanceTo(b) * 0.4 * (back ? -1 : 1), c = new THREE.CubicBezierCurve3(a, a.clone().add(V(Math.sin(ya) * n, Math.cos(ya) * n)), b.clone().sub(V(Math.sin(yb) * n, Math.cos(yb) * n)), b);
    c.arcLengthDivisions = 200;
    return c;
  };
  /* The move happens between the first glide and the second, from A for D seconds, going to the right of the pond. */
  const m = Object.hasOwn(MOVES, move || "") ? MOVES[move] : null, A = 8.75, D = m ? m.long : 0, F2 = F.clone().add(V(m?.go || 0, 0)), y3 = m?.go ? -0.06 : y1, SIDE = H;
  /* Three easy glides, always facing you: back and away, up to you, and back to where the still picture stands. Each is one soft
     curve, and each starts along the line the last one ended on, so the blades never have to turn. */
  const WAY = [[1.3, 8.6, arc(S, y0, F, y1, true), -1], [8.9, 20, arc(F2, y3, N, y2, false), 1], [27.4, 34.4, arc(N, y2, S, y0, true), -1]], LONG = WAY.map(([, , c]) => c.getLength()), END = 36.5;
  const glide = (t) => {
    let p = S.clone(), ry = y0, v = 0, went = 0, dir = 1;
    for (const [i, [a, b, c, d]] of WAY.entries()) {
      if (t < a) break;
      const u = along((t - a) / (b - a)), g = c.getTangentAt(cl(u));
      p = c.getPointAt(u);
      ry = Math.atan2(g.x * d, g.z * d);
      v = t > b ? 0 : ((along((t + 0.05 - a) / (b - a)) - along((t - 0.05 - a) / (b - a))) * LONG[i]) / 0.1;
      went = u * LONG[i];
      dir = d;
    }
    return m?.go && t >= A && t < WAY[1][0] ? { p: F2.clone(), ry: y3, v: 0, went: 0, dir: 1 } : { p, ry, v, went, dir }; // where the move left them
  };
  const tale = (t) => (!m || t < A ? t : t < A + D ? A : t - D); // the glides' own clock, which stops for the move
  /* The move at u seconds in: its body, how much of it shows, the way it faces and how high. */
  const K = m?.card ? CARDS[m.card] : null;
  const moving = (u) => {
    if (m.card) {
      const from = 1.5, to = D - 1.7, k = cl((u - from * 0.55) / (to - from * 0.55)), c = poseOn(K, k), r1 = K.keys.at(-1)[4];
      const ry = u < from ? turnTo(y1, SIDE + c.q.root.ry, ease(u / from)) : u > to ? turnTo(SIDE + r1, y3, ease((u - to) / 1.7)) : SIDE + c.q.root.ry;
      return { q: c.q, w: hold(u, 0.1, D - 0.1, 1.3), ry, air: K.keys.some((x, i) => x[5] > 0.02 && k > (K.keys[i - 1]?.[0] ?? 0) + 0.03 && k < (K.keys[i + 1]?.[0] ?? 1)) };
    }
    const w = ease((u - 0.5) / m.in) * ease((D - 0.5 - u) / m.out);
    if (m.turns) return { q: m.pose, w, ry: y1 + m.turns * 2 * Math.PI * along(u / D), air: false };
    return { q: m.pose, w, ry: u < D / 2 ? turnTo(y1, SIDE, ease(u / 1.7)) : turnTo(SIDE, y3, ease((u - D + 1.7) / 1.7)), air: false };
  };
  const spot = (t) => {
    if (!m || t < A || t >= A + D) return glide(tale(t));
    const u = t - A, x = m.go ? m.go * along(u / D) : 0, v = m.go ? (m.go * (along((u + 0.05) / D) - along((u - 0.05) / D))) / 0.1 : 0, now = moving(u);
    return { p: F.clone().add(V(x, 0)), ry: now.ry, v, went: 0, dir: 1, air: now.air, still: !m.go };
  };
  const st = STAND[stand] || STAND.wave, standing = st.card ? poseOn(CARDS[st.card], st.t).q : poseOf(st.pose), easy = poseOf(EASY), sw = { 1: [poseOf("swizzleIn"), poseOf("swizzleOut")], "-1": [poseOf("swizzleIn"), poseOf("bSwizzleOut")] };

  const at = (t) => {
    const s = tale(t), now = m && t >= A && t < A + D ? moving(t - A) : null, { p, ry, v, went, dir } = now ? { ...spot(t), v: 0 } : glide(s), here = ease((s - 0.2) / 2.2) * ease((END - 0.2 - s) / 2.4), go = Math.min(1, v / 0.55);
    const q = blend(standing, easy, here);
    const [IN, OUT] = sw[dir];
    /* Legs: soft lemon shapes on the ice while gliding, and the weight on one foot, then the other, while standing. */
    const open = 0.5 - 0.5 * Math.cos((went / 1.35) * 2 * Math.PI), legs = blend(IN, OUT, open * 0.5), rest = Math.sin(t * 0.62 + 0.5), w = here * (1 - go), l = Math.max(0, rest) * w, r = Math.max(0, -rest) * w;
    for (const k of LEGS) q[k] = [0, 1, 2].map((j) => mix(q[k]?.[j] || 0, legs[k]?.[j] || 0, go * 0.78));
    q.root.y = mix(q.root.y, legs.root.y, go * 0.78);
    for (const k of ["torso", "head", "lua", "rua", "lfa", "rfa"]) q[k] = [0, 1, 2].map((j) => q[k]?.[j] || 0);
    q.torso[0] += (legs.torso?.[0] || 0) * go * 0.4;
    q.lth[2] += 0.09 * l;
    q.lshn[0] += 0.16 * l;
    q.lth[0] -= 0.08 * l;
    q.rth[2] -= 0.09 * r;
    q.rshn[0] += 0.16 * r;
    q.rth[0] -= 0.08 * r;
    /* Hands: they float out for balance on a glide, and talk. */
    q.lua[2] += 0.16 * go;
    q.rua[2] -= 0.16 * go;
    const tell = Math.max(hold(s, 3.2, 7.6, 1.4), hold(s, 22.8, 26.8, 1.5)), both = hold(s, 13.2, 18.2, 1.7), laugh = hold(s, 20, 23.6, 1.5), come = hold(s, 26.4, 31.6, 1.8);
    over(q, BACK, hold(s, 7.8, 13.4, 1.8));
    over(q, TELL, tell);
    over(q, BOTH, both);
    over(q, LAUGH, laugh);
    over(q, COME, come);
    q.rfa[0] += (Math.sin(t * 2.3) * 0.6 + Math.sin(t * 3.7 + 1) * 0.4) * 0.13 * Math.max(tell, both);
    q.lfa[0] += Math.sin(t * 2.1 + 1.4) * 0.12 * Math.max(both, come);
    q.rfa[2] += Math.sin(t * 1.7) * 0.1 * Math.max(tell, both);
    /* The eyes stay on you: the chest turns part of the way and the head the rest. */
    const you = Math.atan2(plate.eye[0] - p.x, plate.eye[2] - p.z), turn = Math.atan2(Math.sin(you - ry), Math.cos(you - ry)), off = turn * here * ease((Math.cos(turn) + 0.4) / 0.9), chest = Math.max(-0.3, Math.min(0.3, off * 0.4)), hy = Math.max(-0.8, Math.min(0.8, off - chest));
    const nod = hold(s, 9.6, 11.6, 0.6) + hold(s, 19.4, 21, 0.6) + hold(s, 25.2, 27, 0.6);
    q.torso[1] += chest;
    q.torso[0] += Math.sin(t * 1.5) * 0.012 + laugh * Math.sin(t * 9) * 0.012;
    q.torso[2] += rest * 0.045 * w;
    q.head = [mix(q.head[0], -0.05 + Math.sin(t * 1.3) * 0.025 + nod * Math.sin(t * 5) * 0.07 - laugh * 0.1, here), mix(q.head[1], hy + Math.sin(t * 0.9) * 0.05, here), mix(q.head[2], Math.sin(t * 0.7 + 0.6) * 0.075 + laugh * 0.1, here)];
    const bend = glide(s + 0.25).ry - glide(s - 0.25).ry, lean = Math.max(-0.07, Math.min(0.07, bend * dir * v * 0.5)) - rest * 0.03 * w;
    /* The picture they start and end on may stand turned a little. */
    const on = { q, x: p.x, z: p.z, ry: ry + (st.ry || 0) * (1 - here), lean };
    return now ? { ...on, q: blend(q, now.q, now.w), ry, lean: lean * (1 - now.w) } : on;
  };
  /* The buddy drifts after you in its own time: where you were a moment ago, smoothed, with a slow sway. */
  const WHOLE = END + D;
  const after = (t) => {
    let x = 0, z = 0, n = 0;
    for (let i = -6; i <= 6; i++) {
      const k = Math.exp(-(i * i) / 12), s = spot(t - 1.15 + i * 0.28);
      x += s.p.x * k;
      z += s.p.z * k;
      n += k;
    }
    const w = ease(t / 3) * ease((WHOLE - t) / 3), zz = z / n + plate.pal[1];
    return [x / n + plate.pal[0] + Math.sin(t * 0.72) * 0.13 * w, plate.close - Math.log(1 + Math.exp((plate.close - zz) * 3)) / 3 + Math.sin(t * 0.51) * 0.1 * w];
  };
  return { at, spot, after, END: WHOLE, move: m ? [A, D] : null };
}

/* A soft round shadow. */
function shadow(w) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d"), f = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  f.addColorStop(0, "rgba(20,30,80,.45)");
  f.addColorStop(1, "rgba(20,30,80,0)");
  g.fillStyle = f;
  g.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.64), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -H;
  m.position.y = 0.004;
  return m;
}
/* The small shapes left along a picked trail (game/gifts.js draws the same four). */
function speck(kind) {
  const c = document.createElement("canvas");
  c.width = c.height = 48;
  const g = c.getContext("2d");
  g.translate(24, 24);
  g.fillStyle = g.strokeStyle = "#fff";
  g.lineCap = "round";
  g.lineWidth = 4;
  if (kind === "flake") for (let i = 0; i < 3; i++) g.rotate(Math.PI / 3), g.beginPath(), g.moveTo(0, -18), g.lineTo(0, 18), g.stroke();
  else if (kind === "petal") g.beginPath(), g.moveTo(0, -18), g.bezierCurveTo(15, -9, 12, 12, 0, 18), g.bezierCurveTo(-12, 12, -15, -9, 0, -18), g.fill();
  else if (kind === "spark") g.beginPath(), [[0, -21], [5, -5], [21, 0], [5, 5], [0, 21], [-5, 5], [-21, 0], [-5, -5]].forEach(([x, y]) => g.lineTo(x, y)), g.fill();
  else {
    const f = g.createRadialGradient(0, 0, 2, 0, 0, 16);
    f.addColorStop(0, "#fff");
    f.addColorStop(0.45, "#fff");
    f.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = f;
    g.fillRect(-20, -20, 40, 40);
  }
  return new THREE.CanvasTexture(c);
}
/* The line their blades leave, a few seconds long: a thin pale one, or the picked trail, wide and glowing with its shapes on it.
   Gives { mesh, lay(t) }. */
function trailOf({ spot, END }, id) {
  const [, colors, bit] = (Object.hasOwn(TRAILS, id || "") && TRAILS[id]) || [null, ["#dff1ff", "#bfe6ff"], null], N = 150, STEP = bit ? 0.055 : 0.045, all = new THREE.Group(), ramp = colors.map((c) => new THREE.Color(c));
  const shade = (u) => {
    const x = cl(u) * (ramp.length - 1), i = Math.min(ramp.length - 2, Math.floor(x));
    return ramp[i].clone().lerp(ramp[i + 1], x - i);
  };
  const strips = (bit ? [[0.15, 0.62, 1], [0.034, 0.95, 0], [0.011, 0.9, 0]] : [[0.013, 0.7, 0]]).map(([wide, strong, soft], n) => {
    const g = new THREE.BufferGeometry(), idx = [], pos = new Float32Array(N * 6), a = new Float32Array(N * 2), side = new Float32Array(N * 2), col = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) {
      if (i < N - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      side.set([-1, 1], i * 2);
      const c = bit && n === 2 ? new THREE.Color("#ffffff") : shade(1 - i / (N * 0.75)); // its deepest color by the blade: the ice is pale
      col.set([c.r, c.g, c.b, c.r, c.g, c.b], i * 6);
    }
    g.setIndex(idx);
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("a", new THREE.BufferAttribute(a, 1));
    g.setAttribute("side", new THREE.BufferAttribute(side, 1));
    g.setAttribute("col", new THREE.BufferAttribute(col, 3));
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: "attribute float a; attribute float side; attribute vec3 col; varying float v; varying float w; varying vec3 c; void main() { v = a; w = side; c = col; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `varying float v; varying float w; varying vec3 c; void main() { float e = ${soft ? "1.0 - smoothstep(0.1, 1.0, abs(w))" : "1.0"}; gl_FragColor = vec4(c, v * e);\n#include <colorspace_fragment>\n}`,
    }));
    mesh.frustumCulled = false;
    mesh.position.y = 0.006 + n * 0.002;
    all.add(mesh);
    return { pos, a, g, wide, strong };
  });
  const bits = bit ? Array.from({ length: 16 }, (_, i) => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: speck(bit), color: shade(0.45 + 0.55 * ((i % 4) / 3)), transparent: true, depthWrite: false }));
    all.add(m);
    return m;
  }) : [];
  const lay = (t) => {
    const fade = ease((END - 0.3 - t) / 2);
    for (let i = 0; i < N; i++) {
      const age = i * STEP, b = spot(Math.max(0, t - age)), c = Math.cos(b.ry), n = Math.sin(b.ry), off = t - age < 1.3 || b.air || b.still, k = off ? 0 : Math.min(1, i / 6) * (1 - i / (N - 1)) ** (bit ? 0.8 : 1.4) * fade;
      for (const s of strips) {
        s.pos.set([b.p.x - c * s.wide, 0, b.p.z + n * s.wide, b.p.x + c * s.wide, 0, b.p.z - n * s.wide], i * 6);
        s.a[i * 2] = s.a[i * 2 + 1] = s.strong * k;
      }
    }
    for (const s of strips) s.g.attributes.position.needsUpdate = s.g.attributes.a.needsUpdate = true;
    /* Every half second or so one of the shapes is left behind, drifts up a little and is gone. */
    bits.forEach((m, i) => {
      const every = 0.42, n = Math.floor(t / every) - i, born = n * every, age = t - born, b = spot(Math.max(0, born)), j = Math.sin(n * 12.9) * 0.5, life = bits.length * every;
      m.visible = born > 1.4 && b.v > 0.12 && !b.air;
      if (!m.visible) return;
      m.position.set(b.p.x + j * 0.44, 0.06 + 0.022 * age, b.p.z + Math.cos(n * 7.7) * 0.12);
      m.material.rotation = n + age * 0.12;
      m.scale.setScalar(0.125 + 0.035 * Math.sin(n * 3.1));
      m.material.opacity = ease(age / 0.6) * ease((life - age) / 2.6) * 0.95 * fade;
    });
  };
  return { mesh: all, lay };
}

/* What they do with a stuffed animal along that way, second by second: held as in the still picture; shown to you in both hands; up in the
   air, and round twice; a hug; swung by its ear; shown again; and as the picture. The picked move is done holding it close. */
function toyTale(H, way, stand, move, toy) {
  const S = H.holdFor(stand), D = way.move ? way.move[1] : 0, own = way.move && (move === "spiral" ? "one" : "hug");
  const keys = [[0, S], [1.6, "two"], ...(own ? [[way.move[0] - 1.6, own]] : []), [8.4 + D, "up"], [17.6 + D, "hug"], [23.8 + D, "down"], [29.8 + D, "two"], [32 + D, S]];
  const span = (t, a, b, s) => ease((t - a) / s) * ease((b - t) / s);
  /* Gives the hold, and changes the body to suit it. */
  return (t, a) => {
    const q = a.q, h = H.fitted(H.holdAt(keys, t), toy), up = span(t, 8.4 + D, 18.2 + D, 1.7), hug = span(t, 17.8 + D, 24.4 + D, 1.7), down = span(t, 24.6 + D, 30.6 + D, 1.4);
    const ends = Math.max(1 - ease(t / 1.5), ease((t - 32.4 - D) / 1.8)), wave = stand === "wave" ? ends : 0, busy = Math.max(way.move ? hold(t, way.move[0], way.move[0] + D, 1.3) : 0, stand === "wave" ? 0 : ends);
    const was = Object.fromEntries(["lua", "lfa", "lhand", "rua", "rfa", "rhand"].map((k) => [k, q[k] || [0, 0, 0]]));
    H.arms(q, wave, Math.sin(t * 4.2) * 0.16);
    for (const k in was) q[k] = [0, 1, 2].map((i) => mix(q[k][i], was[k][i] || 0, busy));
    q.head = [0, 1, 2].map((i) => mix(mix(q.head[i], [-0.03, 0, 0][i], Math.max(up, hug * 0.8)), [-0.06, 0.05, -0.08][i], wave));
    q.torso = [q.torso[0], mix(q.torso[1], 0, Math.max(up, hug * 0.7)), q.torso[2] + Math.sin(t * 1.5) * 0.05 * hug];
    q.laugh = [up > 0.5 || wave > 0.5 ? 1 : 0];
    h.head = [h.head[0], h.head[1], h.head[2] + Math.sin(t * 1.5 + 0.5) * 0.04 * hug];
    a.ry = a.ry * (1 - hug * 0.5) + 4 * Math.PI * ease((t - 10.2 - D) / 7);
    a.lean *= 1 - up;
    return { ...h, shut: h.shut * hug, hug, sway: Math.sin(t * 2.2) * 0.14 * down + Math.sin(t * 1.5) * 0.03 };
  };
}

/* Everything on the canvas. outfit.toy: the stuffed animal they hold. over: the whole picture the canvas is a part of, as [width, height, left, top] in the page's pixels.
   Gives { draw(t), fit(), stop(), END }. */
export async function lap(canvas, { outfit, plate: eyes_ = PLATE.home, stand = "wave", pal = null, trail = null, move = null, dpr = 2, over: whole = null } = {}) {
  const plate = outfit.toy && eyes_ === PLATE.hall ? { ...eyes_, near: [0.66, 4.5] } : eyes_; // held up high, it needs room above
  const [model, , H] = await Promise.all([loadModel(), looksReady(outfit), outfit.toy ? import("../toy/hold.js").catch(() => null) : null]);
  if (!model) throw new Error("no skater"); // before a 3-D context is made
  const r = quick(new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })), s = new THREE.Scene(), all = new THREE.Group(), way = story({ plate, stand, move });
  r.setPixelRatio(dpr);
  r.autoClear = false;
  r.setClearColor(0, 0); // without it the first clear is solid black
  s.add(new THREE.HemisphereLight("#9fb0ff", "#3a43b0", 0.92), all);
  for (const [c, n, at] of [["#ffeedd", 1.05, [5, 7, 10]], ["#6fa8ff", 1.5, [-9, 7, -7]], ["#a26bff", 1.4, [10, 5, -8]]]) {
    const l = new THREE.DirectionalLight(c, n);
    l.position.set(...at);
    s.add(l);
  }
  const cam = new THREE.PerspectiveCamera(plate.fov, plate.size[0] / plate.size[1], 0.3, 60);
  cam.position.set(...plate.eye);
  cam.lookAt(...plate.look);
  cam.updateMatrixWorld();
  const sk = softSkater(model, outfit), pet = pal && Object.hasOwn(BUDDIES, pal) ? buddy(pal) : null, sh = shadow(0.95), sh2 = pet && shadow(0.55), line = trailOf(way, trail), eyes = [];
  all.add(sk.root);
  s.add(sh, line.mesh);
  if (pet) {
    all.add(pet);
    s.add(sh2);
    pet.traverse((m) => m.isMesh && m.userData.eye && eyes.push([m, m.scale.y]));
  }
  const blink = lids(sk.root), toy = H?.isPlush(outfit.toy) ? H.toyFor(sk, outfit.toy) : null, holds = toy && toyTale(H, way, stand, move, outfit.toy);
  /* What fades the reflection with depth (as in pond/figures.js). */
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { top: { value: 0 }, low: { value: -1 } }, depthTest: false, depthWrite: false, transparent: true,
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor,
    vertexShader: "varying float y; void main() { y = position.y; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: "varying float y; uniform float top; uniform float low; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, 0.42 * smoothstep(low, top, y)); }",
  })), veiled = new THREE.Scene(), v = new THREE.Vector3();
  veil.frustumCulled = false;
  veiled.add(veil);
  const place = (t) => {
    const a = way.at(t), h = holds?.(t, a);
    if (h) H.take(a.q, h, sk.soft.build), toy.place(h, h.sway);
    a.q.root = { ...(a.q.root || {}), ry: a.ry, lean: a.lean };
    poseSoft(sk, a.q);
    sk.root.position.x = sh.position.x = a.x;
    sk.root.position.z = sh.position.z = a.z;
    blink(h ? Math.max(blinkAt(t, 0.4) * (1 - h.hug), h.shut) : blinkAt(t, 0.4));
    if (pet) {
      const [x, z] = way.after(t), side = (way.after(t + 0.2)[0] - way.after(t - 0.2)[0]) / 0.4, w = ease(t / 3) * ease((way.END - t) / 3), look = w * Math.max(hold(t, 4.6, 8.4, 1.4), hold(t, way.END - 15.1, way.END - 11.1, 1.5), way.move ? hold(t, way.move[0] - 0.4, way.move[0] + way.move[1], 1.4) : 0), to = Math.atan2(a.x - x, a.z + 0.5 - z);
      pet.position.set(x, 0, z);
      pet.rotation.set(-0.1 * look, mix(Math.max(-0.4, Math.min(0.4, side * 0.9)) + 0.1 * Math.sin(t * 0.8) * w, Math.max(-0.62, Math.min(0.62, to)), look), Math.sin(t * 1.25) * 0.06 - side * 0.16 + 0.07 * look, "YXZ");
      pet.scale.set(0.56, 0.56 * (1 + 0.014 * Math.sin(t * 2.1)), 0.56);
      const b = blinkAt(t, 0.95);
      for (const [m, y] of eyes) m.scale.y = y * (1 - 0.9 * b);
      sh2.position.x = x;
      sh2.position.z = z;
    }
    line.lay(t);
    return a;
  };
  const flat = [sh, sh2, line.mesh].filter(Boolean);
  const draw = (t) => {
    const a = place(t);
    r.clear();
    for (const m of flat) m.visible = false;
    all.scale.y = -1;
    r.render(s, cam);
    veil.material.uniforms.top.value = v.set(0, 0.02, a.z).project(cam).y;
    veil.material.uniforms.low.value = v.set(0, -0.72, a.z).project(cam).y;
    r.render(veiled, cam);
    r.clearDepth();
    for (const m of flat) m.visible = true;
    all.scale.y = 1;
    r.render(s, cam);
  };
  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight, o = whole?.();
    r.setSize(w, h, false);
    if (o) cam.setViewOffset(o[0], o[1], o[2], o[3], w, h);
  };
  fit();
  place(0);
  await settle(r, s, cam);
  const stop = () => {
    s.traverse((m) => {
      m.geometry?.dispose?.();
      if (m.isInstancedMesh) m.dispose();
      for (const x of [m.material].flat()) x?.map?.dispose?.(), x?.dispose?.();
    });
    r.dispose();
    r.forceContextLoss();
  };
  return { draw, fit, stop, END: way.END };
}

/* Plays it once over the still pictures in box (Home's pond, or the night rink), then rests on them. on(true) once it's
   drawn, on(false) when it's done. Gives a way to stop it at once. */
export async function skate(box, { rink = false, wide = false, aside = false, on = () => {}, ...what }) {
  const canvas = document.createElement("canvas"), inside = box.querySelector(".pn-in"), low = box.clientWidth > 700, eyes = rink ? (low ? PLATE.hall : PLATE.rink) : wide ? PLATE.wide : PLATE.home;
  /* Beside a headline two lines tall, they go straight out and back, so a face is never behind the words. */
  const plate = aside && !low ? { ...eyes, far: [0.94 - (MOVES[what.move]?.go || 0) * 0.6, eyes.far[1]], turn: [0.04, 0.1, -0.26] } : eyes;
  canvas.className = "hm-lap";
  canvas.setAttribute("aria-hidden", "true");
  box.append(canvas);
  /* On the rink there's no picture to stand on: the phone's is laid so its place for the skater falls on theirs. */
  const whole = () => {
    const c = canvas.getBoundingClientRect(), i = inside.getBoundingClientRect();
    if (!rink) return [i.width, i.height, c.left - i.left, c.top - i.top];
    const you = box.querySelector("#hm-you").getBoundingClientRect(), tall = parseFloat(getComputedStyle(box.querySelector("#hm-you")).getPropertyValue("--tall")) || 1.94, h = you.height / tall / 0.2365, w = (h * plate.size[0]) / plate.size[1];
    return [w, h, 0.816 * w - (you.left + you.width / 2 - c.left), 0.951 * h - (you.bottom - c.top)];
  };
  let L = null, over_ = false, raf = 0, t = 0, last = 0, slow = 0, n = 0, seen = true, wide_ = box.clientWidth;
  const area = box.clientWidth * box.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.4e6 / Math.max(1, area)));
  const sees = new IntersectionObserver((e) => (seen = e.at(-1).isIntersecting)), sizes = new ResizeObserver(() => box.clientWidth !== wide_ && end());
  const end = () => {
    if (over_) return;
    over_ = true;
    cancelAnimationFrame(raf);
    sees.disconnect();
    sizes.disconnect();
    on(false);
    canvas.classList.remove("is-in");
    setTimeout(() => (L?.stop(), canvas.remove()), 700);
  };
  try {
    L = await lap(canvas, { ...what, plate, dpr, over: whole });
  } catch {
    end();
    return end;
  }
  if (over_) {
    if (!canvas.isConnected) L.stop(); // stopped while it was getting ready
    return end;
  }
  sees.observe(box);
  const tick = (now) => {
    if (over_) return;
    raf = requestAnimationFrame(tick);
    const gap = now - last;
    if (gap < 15) return; // 60 pictures a second is plenty
    last = now;
    if (!seen || document.hidden || document.querySelector("dialog[open]")) return;
    if (n > 5 && gap < 1000) slow = slow * 0.95 + gap * 0.05;
    t += Math.min(0.05, gap / 1000);
    L.draw(Math.min(t, L.END));
    if (++n === 2) {
      canvas.classList.add("is-in");
      on(true);
      sizes.observe(box);
      slow = 20;
    }
    if (t >= L.END || slow > 55) end(); // fewer than 18 a second isn't gliding: the still picture is better
  };
  raf = requestAnimationFrame(tick);
  return end;
}
