/* Reads a packed skater (pack.py) into Three.js, on the same joints as the app's skater, so the app's poses move it. */
import * as THREE from "three";
const LOOK = { skin: [0.6], top: [0.8], legs: [0.82], hair: [0.55], accent: [0.6], eye: [1], iris: [1], white: [1], brow: [0.9], blush: [0.8], mouth: [0.8], boot: [0.35], sole: [0.5], lace: [0.9], steel: [0.35, 0.7], blade: [0.35, 0.7], zip: [0.5, 0.2], skirt: [0.8], sheer: [0.6], toque: [0.95], pompom: [1], gloves: [0.95] };
const PARENT = { torso: "hips", neck: "torso", head: "neck", lua: "torso", lfa: "lua", lhand: "lfa", rua: "torso", rfa: "rua", rhand: "rfa", lth: "hips", lshn: "lth", lft: "lshn", rth: "hips", rshn: "rth", rft: "rshn" };

export function readSkater(buf, colours) {
  const dv = new DataView(buf), hl = dv.getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
  let at = 4 + hl;
  const take = (T, n) => { const a = new T(buf, at, n); at += Math.ceil(a.byteLength / 4) * 4; return a; };
  const root = new THREE.Group(), J = { root }, b = head.build;
  const place = { hips: [0, 1, 0], torso: [0, 0.04, 0], neck: [0, 0.5, -0.008], head: [0, b.neck, 0.012] };
  for (const [n, s] of [["l", 1], ["r", -1]]) Object.assign(place, { [n + "ua"]: [b.shx * s, b.shy, -0.006], [n + "fa"]: [0, -0.27, 0], [n + "hand"]: [0, -0.245, 0], [n + "th"]: [0.075 * s, -0.04, 0], [n + "shn"]: [0, -0.43, 0], [n + "ft"]: [0, -0.33, 0] });
  for (const n of head.bones) { J[n] = new THREE.Bone(); J[n].position.set(...place[n]); }
  for (const n of head.bones) (J[PARENT[n]] || root).add(J[n]);
  const skeleton = new THREE.Skeleton(head.bones.map((n) => J[n]), head.bones.map((n) => new THREE.Matrix4().fromArray(head.bind[n]).invert()));
  const mats = {};
  for (const p of head.parts) {
    const q = take(Uint16Array, p.n * 3), nrm = take(Int8Array, p.n * 3), si = take(Uint8Array, p.n * 4), sw = take(Uint8Array, p.n * 4), ix = take(Uint16Array, p.t * 3);
    const g = new THREE.BufferGeometry(), pos = new Float32Array(p.n * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = p.lo[i % 3] + (q[i] / 65535) * p.size[i % 3];
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3, true));
    g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4, true)); g.setIndex(new THREE.BufferAttribute(ix, 1));
    if (p.fade) { const f = take(Uint8Array, p.n), c = new Uint8Array(p.n * 4).fill(255); for (let i = 0; i < p.n; i++) c[i * 4 + 3] = f[i]; g.setAttribute("color", new THREE.BufferAttribute(c, 4, true)); }
    const [r, m = 0] = LOOK[p.mat];
    mats[p.mat] ||= new THREE.MeshStandardMaterial({ color: colours[p.mat] || "#fff", roughness: r, metalness: m, side: /skirt|sheer/.test(p.mat) ? THREE.DoubleSide : THREE.FrontSide, ...(p.mat === "blush" ? { transparent: true, vertexColors: true, depthWrite: false } : p.mat === "sheer" ? { transparent: true, opacity: 0.42, depthWrite: false } : {}) });
    const mesh = new THREE.SkinnedMesh(g, mats[p.mat]); mesh.bind(skeleton, new THREE.Matrix4()); mesh.castShadow = !/blush|sheer|eye|iris|white|mouth|brow/.test(p.mat); mesh.receiveShadow = true; mesh.frustumCulled = false; root.add(mesh);
  }
  return { ...J, mats };
}
