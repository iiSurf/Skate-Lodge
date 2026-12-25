/* The new skater (the owner, 2026-12-22: "we need much better 3-D blender models"; "B, cuter"), sculpted by the scripts in
   design/blender/ and packed into one small file of shapes. It has the joints and angles of the skater in skater.js, so
   every pose works on both. The colours are the skater's own outfit. */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { setOf, inSet } from "./setlist.js";
import { printOn } from "./prints.js";
import { putLook } from "./looks.js";

const FILE = "/models/skater-1.bin";
const UP = { torso: "hips", neck: "torso", head: "neck" };
for (const n of ["l", "r"]) Object.assign(UP, { [`${n}ua`]: "torso", [`${n}fa`]: `${n}ua`, [`${n}hand`]: `${n}fa`, [`${n}th`]: "hips", [`${n}shn`]: `${n}th`, [`${n}ft`]: `${n}shn` });

/* ---------- the file ---------- */

/* A header (how the skater is built, its joints, its parts), then each part's numbers. Throws if it isn't whole. */
export function readModel(buf) {
  const len = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
  let at = 4 + len;
  const take = (T, n) => {
    const a = new T(buf, at, n);
    at += Math.ceil(a.byteLength / 4) * 4;
    return a;
  };
  const parts = head.parts.map((p) => {
    const q = take(Uint16Array, p.n * 3), pos = new Float32Array(p.n * 3), g = new THREE.BufferGeometry();
    for (let i = 0; i < pos.length; i++) pos[i] = p.lo[i % 3] + (q[i] / 65535) * p.size[i % 3];
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(take(Int8Array, p.n * 3), 3, true));
    g.setAttribute("skinIndex", new THREE.BufferAttribute(take(Uint8Array, p.n * 4), 4));
    g.setAttribute("skinWeight", new THREE.BufferAttribute(take(Uint8Array, p.n * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(take(Uint16Array, p.t * 3), 1));
    /* A mitten follows its own wrist, so a wave shows the palm; the file ties it to the forearm. */
    if (p.name.startsWith("mitten.")) g.attributes.skinIndex.array.fill(head.bones.indexOf(`${p.name.at(-1)}hand`));
    if (p.fade) { // the blush fades out at its edge
      const f = take(Uint8Array, p.n), c = new Uint8Array(p.n * 4).fill(255);
      for (let i = 0; i < p.n; i++) c[i * 4 + 3] = f[i];
      g.setAttribute("color", new THREE.BufferAttribute(c, 4, true));
    } else if (p.mat === "sclera") { // the white of an eye, in the lid's own soft shade at the top
      const c = new Uint8Array(p.n * 3);
      for (let i = 0; i < p.n; i++) { const t = ((pos[i * 3 + 1] - p.lo[1]) / p.size[1]) ** 3; c.set([255 - 70 * t, 255 - 78 * t, 255 - 62 * t], i * 3); }
      g.setAttribute("color", new THREE.BufferAttribute(c, 3, true));
    } else if (p.mat === "iris") { // darker under the lid and lighter below, so any color of eyes stays soft
      const c = new Uint8Array(p.n * 3);
      for (let i = 0; i < p.n; i++) c.fill(Math.round(255 - 165 * ((pos[i * 3 + 1] - p.lo[1]) / p.size[1]) ** 1.3), i * 3, i * 3 + 3);
      g.setAttribute("color", new THREE.BufferAttribute(c, 3, true));
    }
    if (p.fix) { // the coat's shape for each place an arm can point (design/blender/shoulders.py), left and right in turn
      const far = head.arms.far / 32767, shapes = { position: [], normal: [] };
      for (const n of p.fix) {
        const i = take(Uint16Array, n), d = take(Int16Array, n * 3), t = take(Int8Array, n * 3), move = new Float32Array(p.n * 3), tilt = new Float32Array(p.n * 3);
        i.forEach((v, j) => { for (let a = 0; a < 3; a++) [move[v * 3 + a], tilt[v * 3 + a]] = [d[j * 3 + a] * far, t[j * 3 + a] / 63]; });
        shapes.position.push(new THREE.BufferAttribute(move, 3));
        shapes.normal.push(new THREE.BufferAttribute(tilt, 3));
      }
      g.morphAttributes = shapes;
      g.morphTargetsRelative = true;
    }
    return { name: p.name, mat: p.mat, g };
  });
  return { head, parts, under: undersides(head, parts) };
}

/* The points of each skate that can touch the ice, seen from its ankle: the furthest ones in a spread of directions. */
function undersides(head, parts) {
  const out = {}, v = new THREE.Vector3();
  for (const n of ["l", "r"]) {
    const from = new THREE.Matrix4().fromArray(head.bind[`${n}ft`]).invert(), foot = head.bones.indexOf(`${n}ft`), pts = [];
    for (const { name, g } of parts) {
      if (!name.endsWith(`.${n}`)) continue;
      const { position: p, skinIndex: b, skinWeight: w } = g.attributes;
      for (let i = 0; i < p.count; i++) if (b.getX(i) === foot && w.getX(i) > 0.9) pts.push(v.fromBufferAttribute(p, i).applyMatrix4(from).clone());
    }
    const keep = new Set();
    for (let i = 0; i < 90 && pts.length; i++) { // directions evenly over the ball, all but the ones straight up
      const y = 0.6 - (1.6 * (i + 0.5)) / 90, r = Math.sqrt(1 - y * y), a = i * 2.39996;
      v.set(r * Math.cos(a), y, r * Math.sin(a));
      keep.add(pts.reduce((x, p) => (p.dot(v) > x.dot(v) ? p : x)));
    }
    out[n] = [...keep];
  }
  return out;
}

let loading = null;
/* The skater's shapes, fetched once. null if they can't be had in time: the page then shows the skater in skater.js. */
export function loadModel(ms = 8000) {
  loading ||= fetch(FILE, { signal: AbortSignal.timeout(ms) })
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then(readModel)
    .catch(() => (loading = null));
  return loading;
}

/* ---------- colours ---------- */

const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
const light = (c) => new THREE.Color(c).getHSL({}, THREE.SRGBColorSpace).l;
function materials(o) {
  const m = (color, roughness = 0.8, metalness = 0, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });
  const paleBoot = light(o.skates) > 0.5, deep = light(o.skin) < 0.42;
  return {
    skin: m(o.skin, 0.72, 0, { emissive: mix(o.skin, "#ff8f70", 0.4), emissiveIntensity: deep ? 0.26 : 0.18 }), hair: m(o.hair, 0.55), brow: m(mix(o.hair, "#1b1210", 0.35), 0.9),
    laugh: m("#7a2a2c", 1), teeth: m("#fffaf3", 0.7, 0, { emissive: "#fff3e6", emissiveIntensity: 0.25 }), tongue: m("#e8736d", 0.9), sclera: m("#fffaf3", 0.7, 0, { vertexColors: true, emissive: "#fff3e6", emissiveIntensity: 0.18 }), eye: m("#2c1a17", 1), iris: m("#96603a", 1, 0, { vertexColors: true, emissive: "#96603a", emissiveIntensity: 0.12 }), white: new THREE.MeshBasicMaterial({ color: "#ffffff" }), glow: m("#ffd9a8", 1, 0, { transparent: true, vertexColors: true, depthWrite: false, opacity: 0.6 }), mouth: deep ? m("#e58d7e", 0.9, 0, { emissive: "#c8604f", emissiveIntensity: 0.35 }) : m(mix(o.skin, "#9c342e", 0.72), 0.8),
    blush: m(mix(o.skin, "#f4695a", deep ? 0.6 : 0.7), 0.8, 0, { emissive: "#f4695a", emissiveIntensity: 0.12, transparent: true, vertexColors: true, depthWrite: false }),
    toque: m(o.toque, 0.95), pompom: m("#fff4e6", 1), top: m(o.jacket), zip: m(light(o.jacket) > 0.75 ? "#8a939c" : "#fbf6ec", 0.5, 0.2),
    legs: m(o.pants, 0.82), gloves: m(o.gloves, 0.95), boot: m(o.skates, 0.38), lace: m(paleBoot ? "#cfd5db" : "#c9ced6", 0.9),
    sole: m("#3a2a22", 0.5), steel: o.blades === "gold" ? m("#f3c04a", 0.34, 0.45) : m("#b9c2cc", 0.4, 0.5), blade: o.blades === "gold" ? m("#f0b52f", 0.3, 0.5) : m("#b4bfcb", 0.38, 0.55), // gold from level 50
  };
}

/* ---------- the skater ---------- */

/* A skater from the shapes, with the same named joints as skater() in skater.js. Changing a joint's turn moves it. Their
   hair and makeup are files of their own: wait for looksReady() (looks.js) first, or they're drawn without. */
export function softSkater(model, outfit, { edges = false } = {}) {
  const { head, parts } = model, b = head.build, k = b.legs, a = b.arms;
  const root = new THREE.Group(), p = { root, soft: { legs: k, build: b, helpers: [], under: model.under, arms: head.arms, coat: [] } };
  const place = { hips: [0, 1 - 0.76 * (1 - k), 0], torso: [0, 0.04, 0], neck: [0, 0.5, -0.008], head: [0, b.neck, 0.012] };
  for (const [n, s] of [["l", 1], ["r", -1]]) Object.assign(place, {
    [`${n}ua`]: [b.shx * s, b.shy, -0.006], [`${n}fa`]: [0, -0.27 * a, 0], [`${n}hand`]: [0, -0.245 * a, 0],
    [`${n}th`]: [0.075 * s, -0.04, 0], [`${n}shn`]: [0, -0.43 * k, 0], [`${n}ft`]: [0, -0.33 * k, 0],
  });
  const bind = Object.fromEntries(head.bones.map((n) => [n, new THREE.Matrix4().fromArray(head.bind[n])]));
  const turnOf = (n) => new THREE.Quaternion().setFromRotationMatrix(bind[UP[n]].clone().invert().multiply(bind[n]));
  for (const n of head.bones) {
    const j = new THREE.Bone(), of = n.endsWith("H") ? n.slice(0, -1) : null;
    j.position.set(...place[of || n]);
    (p[UP[of || n]] || root).add(j);
    // A halfway joint turns half as far as the joint it helps, so a bend is round and not pinched.
    if (of) p.soft.helpers.push([j, of, turnOf(of)]);
    p[n] = j;
  }
  const skeleton = new THREE.Skeleton(head.bones.map((n) => p[n]), head.bones.map((n) => bind[n].clone().invert()));
  const M = materials(inSet(outfit)), set = setOf(outfit.set);
  if (set) printOn(set.id, M.top, M.legs);
  for (const { name, mat, g } of parts) {
    const mesh = new THREE.SkinnedMesh(g, M[mat] || M.top);
    mesh.name = name;
    mesh.userData.mat = mat;
    if (/^shut\./.test(name)) mesh.visible = false; // the closed eyes, for a blink (home/lap.js)
    if (set && (name === "zip" || name === "pull")) mesh.visible = false;
    mesh.bind(skeleton, new THREE.Matrix4());
    if (mesh.morphTargetInfluences) p.soft.coat.push(mesh);
    mesh.frustumCulled = false; // its box is the sculpting pose's, not this one's
    root.add(mesh);
  }
  if (outfit.look) putLook(root, skeleton, outfit);
  /* Two mouths: a smile, and a laugh for the poses that say so (heads.js). Only one shows (poseSoft). */
  p.soft.mouth = root.children.filter((m) => m.visible && /^(mouth|lip|laugh|teeth|tongue|look-(lips|smile|laughlips))$/.test(m.name)).map((m) => [m, /laugh|teeth|tongue/.test(m.name)]);
  for (const [m, laughs] of p.soft.mouth) m.visible = !laughs;
  if (edges) for (const [n, s] of [["l", 1], ["r", -1]]) for (const [kind, side, color] of [["out", s, 0x2a7fc1], ["in", -s, 0xc8402f]]) {
    const at = [];
    for (let u = -0.11; u < 0.19; u += 0.012) at.push(new THREE.Vector3(side * 0.0036, -0.19 + 0.75 * (u - 0.04) ** 2 + 0.0015, u));
    const line = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(at), 40, 0.0024, 5), new THREE.MeshBasicMaterial({ color }));
    line.userData.edge = kind;
    p[`${n}ft`].add(line);
  }
  return p;
}

/* ---------- posing ---------- */

const E = new THREE.Euler();
const turn = (v = []) => new THREE.Quaternion().setFromEuler(E.set(v[0] || 0, v[1] || 0, v[2] || 0));
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/* One leg in a pose, with legs k times the full length: how high its ankle is, and how its skate is turned. The hip and
   knee can bend a little more (dh, dk) than the pose says. */
function leg(q, n, k, dh = 0, dk = 0) {
  const s = n === "l" ? 1 : -1, t = q[`${n}th`] || [], c = q[`${n}shn`] || [], v = new THREE.Vector3();
  const R = turn([0, 0, -(q.root?.lean || 0)]); // which way the skater faces doesn't change a height
  let y = (q.root?.y || 0) * k + v.set(0, 1 - 0.76 * (1 - k), 0).applyQuaternion(R).y;
  y += v.set(0.075 * s, -0.04, 0).applyQuaternion(R.multiply(turn(q.hips))).y;
  R.multiply(turn([(t[0] || 0) + dh, t[1], t[2]]));
  y += v.set(0, -0.43 * k, 0).applyQuaternion(R).y;
  R.multiply(turn([(c[0] || 0) + dk, c[1], c[2]]));
  y += v.set(0, -0.33 * k, 0).applyQuaternion(R).y;
  return { y, shin: R };
}
/* How far a skate turned like this goes through the ice, its ankle at height y: 0 when it doesn't. */
function sunk(foot, y, pts) {
  const v = new THREE.Vector3();
  return -pts.reduce((low, p) => Math.min(low, y + v.copy(p).applyQuaternion(foot).y), 0);
}

/* The poses were made for longer legs, and some pushed a skate up to 5 cm through the ice. Here a skate near the ice is
   as high as its pose means, and never in the ice. Both legs share the lift, the straighter one more, since it can bend
   the least; what is left is made up at the hip and knee, and the skate keeps its angle. Skates well off the ice are left
   alone. Every step is smooth, so nothing jerks as a skill plays. */
export function plant(q, k, under) {
  const out = { ...q, root: { ...(q.root || {}) } }, feet = [];
  let sum = 0, all = 0, most = 0;
  for (const n of ["l", "r"]) {
    const full = leg(q, n, 1), foot = full.shin.clone().multiply(turn(q[`${n}ft`])), want = full.y + sunk(foot, full.y, under[n]);
    const pull = clamp((0.46 - full.y) / 0.14, 0, 1), now = leg(q, n, k), slope = (leg(q, n, k, 0.01).y - now.y) / 0.01;
    const w = pull / (slope * slope + 0.01);
    feet.push({ n, foot, want, pull });
    sum += w * (want - now.y);
    all += w;
    most = Math.max(most, pull);
  }
  if (!most) return out;
  out.root.y = (out.root.y || 0) + ((sum / all) * most) / k;
  let deepest = 0;
  for (const f of feet) {
    let dh = 0, dk = 0;
    for (let i = 0; f.pull && i < 6; i++) {
      const y = leg(out, f.n, k, dh, dk).y, gap = f.want - y;
      const a = (leg(out, f.n, k, dh + 0.01, dk).y - y) / 0.01, b = (leg(out, f.n, k, dh, dk + 0.01).y - y) / 0.01;
      const step = gap / (a * a + b * b + 0.004);
      dh = clamp(dh + step * a, -0.6, 0.6);
      dk = clamp(dk + step * b, -Math.max(0, out[`${f.n}shn`]?.[0] || 0), 0.9); // a knee never bends backwards
    }
    dh *= f.pull;
    dk *= f.pull;
    const t = q[`${f.n}th`] || [], c = q[`${f.n}shn`] || [], end = leg(out, f.n, k, dh, dk);
    out[`${f.n}th`] = [(t[0] || 0) + dh, t[1] || 0, t[2] || 0];
    out[`${f.n}shn`] = [(c[0] || 0) + dk, c[1] || 0, c[2] || 0];
    if (f.pull) {
      // The skate keeps the angle its pose gives it.
      const own = turn(q[`${f.n}ft`]), kept = end.shin.clone().invert().multiply(f.foot);
      E.setFromQuaternion(own.slerp(kept, f.pull));
      out[`${f.n}ft`] = [E.x, E.y, E.z];
    }
    const now = end.shin.clone().multiply(turn(out[`${f.n}ft`]));
    deepest = Math.max(deepest, sunk(now, end.y, under[f.n]));
  }
  out.root.y += deepest / k;
  return out;
}

/* Put a soft skater in a pose; the root's height and turn too. */
export function poseSoft(p, pose) {
  const k = p.soft.legs, q = pose.root?.free ? pose : plant(pose, k, p.soft.under); // "free": off its feet, on the floor
  for (const n of Object.keys(q)) if (n !== "root" && p[n]) p[n].rotation.set(q[n][0] || 0, q[n][1] || 0, q[n][2] || 0);
  for (const n of ["lhand", "rhand"]) if (!q[n]) p[n].rotation.set(0, 0, 0); // few poses say, and the last one's wrist isn't this one's
  p.root.position.y = q.root.y * k;
  p.root.rotation.set(0, q.root.ry || 0, -(q.root.lean || 0));
  /* An arm that goes up takes its shoulder with it, a little up and in, as yours does; and the coat takes the shape that was
     sculpted for where the arm points. */
  const { shx, shy, rise } = p.soft.build, { arms, coat } = p.soft, d = new THREE.Vector3();
  for (const [i, [n, s]] of [["l", 1], ["r", -1]].entries()) {
    d.set(0, -1, 0).applyQuaternion(p[`${n}ua`].quaternion);
    const up = THREE.MathUtils.smoothstep(d.y, -0.1, 0.95);
    for (const j of [p[`${n}ua`], p[`${n}uaH`]]) j.position.set((shx - rise[0] * up) * s, shy + rise[1] * up, -0.006);
    const far = arms.at.map(([x, y, z]) => Math.hypot(d.x * s - x, d.y - y, d.z - z));
    arms.mix.forEach((m, k) => {
      const much = far.reduce((t, r, j) => t + m[j] * r, m[far.length]);
      for (const c of coat) c.morphTargetInfluences[k * 2 + i] = much;
    });
  }
  const laughing = (pose.laugh?.[0] || 0) > 0.5;
  for (const [m, laughs] of p.soft.mouth) m.visible = laughs === laughing;
  for (const [j, of, bound] of p.soft.helpers) j.quaternion.slerpQuaternions(bound, p[of].quaternion, 0.5);
}
