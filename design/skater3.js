/* Our skater, a fourth try (2026-12-05). The owner liked a smooth, sculpted character (feeling only, from their screen
   recording of another app): one soft body with natural curves, a large head with a simple drawn face and blush.
   Stacking shapes never got there, so here the body is one blended surface, the way a sculpt is: soft shapes (the
   chest, the hips, a thigh, a calf...) melt into each other where they meet, and the surface is traced from that
   blend. It is traced in the pose itself, so a bent knee is as smooth as a straight one. The joints and poses are the
   approved skater's (skater.js), and so are its skates. */
import * as THREE from "three";
import { skater as rig, pose, POSES } from "./skater.js";
export { POSES };

/* ---- Distances to soft shapes (after Inigo Quilez's well-known formulas) ---- */
function ell(x, y, z, rx, ry, rz) {
  const k0 = Math.hypot(x / rx, y / ry, z / rz), k1 = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return k1 === 0 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
}
function cone(px, py, pz, a, b, r1, r2) { // a rounded cone from a (radius r1) to b (radius r2)
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
  const l2 = bax * bax + bay * bay + baz * baz, rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  const pax = px - a[0], pay = py - a[1], paz = pz - a[2];
  const y = pax * bax + pay * bay + paz * baz, z = y - l2;
  const xx = pax * l2 - bax * y, xy = pay * l2 - bay * y, xz = paz * l2 - baz * y;
  const x2 = xx * xx + xy * xy + xz * xz, y2 = y * y * l2, z2 = z * z * l2, k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

/* A shape set: each shape has a distance function in world space, a blend width, a label (what it's made of) and a
   rough bounding sphere so far-away shapes cost almost nothing. */
class Shapes {
  constructor() { this.list = []; }
  add(label, k, c, r, f) { this.list.push({ label, k, c, r, f }); }
  ellAt(label, k, frame, [cx, cy, cz], [rx, ry, rz]) { // an ellipsoid in a joint's own frame
    const inv = new THREE.Matrix4().copy(frame.matrixWorld).invert().elements;
    const c = new THREE.Vector3(cx, cy, cz).applyMatrix4(frame.matrixWorld);
    this.add(label, k, c.toArray(), Math.max(rx, ry, rz), (x, y, z) => {
      const lx = inv[0] * x + inv[4] * y + inv[8] * z + inv[12], ly = inv[1] * x + inv[5] * y + inv[9] * z + inv[13], lz = inv[2] * x + inv[6] * y + inv[10] * z + inv[14];
      return ell(lx - cx, ly - cy, lz - cz, rx, ry, rz);
    });
  }
  coneW(label, k, a, b, r1, r2) {
    const c = a.map((v, i) => (v + b[i]) / 2), r = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2 + Math.max(r1, r2);
    this.add(label, k, c, r, (x, y, z) => cone(x, y, z, a, b, r1, r2));
  }
  eval(x, y, z) {
    let d = 1e9, best = 1e9, label = null;
    for (const s of this.list) {
      const far = Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r;
      const di = far > 0.08 ? far : s.f(x, y, z);
      d = d === 1e9 ? di : smin(d, di, s.k);
      if (di < best) { best = di; label = s.label; }
    }
    return [d, label];
  }
  bounds(pad = 0.03) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const s of this.list) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], s.c[i] - s.r - pad); hi[i] = Math.max(hi[i], s.c[i] + s.r + pad); }
    return [lo, hi];
  }
}

/* Trace the surface of a shape set (surface nets): a vertex in every small cube the surface passes through, joined
   into a mesh, then each vertex pulled exactly onto the surface, with its direction taken from the blend itself. */
function trace(S, step, colour) {
  const [lo, hi] = S.bounds();
  const nx = Math.ceil((hi[0] - lo[0]) / step) + 1, ny = Math.ceil((hi[1] - lo[1]) / step) + 1, nz = Math.ceil((hi[2] - lo[2]) / step) + 1;
  const F = new Float32Array(nx * ny * nz);
  const at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[at(i, j, k)] = S.eval(lo[0] + i * step, lo[1] + j * step, lo[2] + k * step)[0];
  const cell = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cat = (i, j, k) => i + (nx - 1) * (j + (ny - 1) * k);
  const pos = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) { v[c] = F[at(i + C[c][0], j + C[c][1], k + C[c][2])]; if (v[c] < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) {
      if ((v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      sx += C[a][0] + t * (C[b][0] - C[a][0]); sy += C[a][1] + t * (C[b][1] - C[a][1]); sz += C[a][2] + t * (C[b][2] - C[a][2]); n++;
    }
    cell[cat(i, j, k)] = pos.length / 3;
    pos.push(lo[0] + (i + sx / n) * step, lo[1] + (j + sy / n) * step, lo[2] + (k + sz / n) * step);
  }
  const idx = [];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const f0 = F[at(i, j, k)] < 0;
    if (f0 !== (F[at(i + 1, j, k)] < 0)) quad(cell[cat(i, j - 1, k - 1)], cell[cat(i, j, k - 1)], cell[cat(i, j, k)], cell[cat(i, j - 1, k)], f0);
    if (f0 !== (F[at(i, j + 1, k)] < 0)) quad(cell[cat(i - 1, j, k - 1)], cell[cat(i - 1, j, k)], cell[cat(i, j, k)], cell[cat(i, j, k - 1)], f0);
    if (f0 !== (F[at(i, j, k + 1)] < 0)) quad(cell[cat(i - 1, j - 1, k)], cell[cat(i, j - 1, k)], cell[cat(i, j, k)], cell[cat(i - 1, j, k)], f0);
  }
  // Pull each vertex onto the surface and take its direction from the blend; colour it by what it's made of.
  const nrm = new Float32Array(pos.length), col = new Float32Array(pos.length), e = step * 0.5;
  for (let p = 0; p < pos.length; p += 3) {
    let x = pos[p], y = pos[p + 1], z = pos[p + 2];
    for (let it = 0; it < 2; it++) {
      const d = S.eval(x, y, z)[0];
      const gx = S.eval(x + e, y, z)[0] - S.eval(x - e, y, z)[0], gy = S.eval(x, y + e, z)[0] - S.eval(x, y - e, z)[0], gz = S.eval(x, y, z + e)[0] - S.eval(x, y, z - e)[0];
      const gl = Math.hypot(gx, gy, gz) || 1;
      x -= (gx / gl) * d; y -= (gy / gl) * d; z -= (gz / gl) * d;
      nrm[p] = gx / gl; nrm[p + 1] = gy / gl; nrm[p + 2] = gz / gl;
    }
    pos[p] = x; pos[p + 1] = y; pos[p + 2] = z;
    const c = colour(S.eval(x, y, z)[1], x, y, z);
    col[p] = c.r; col[p + 1] = c.g; col[p + 2] = c.b;
  }
  // Wind every triangle to face outward.
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], wx = pos[c] - pos[a], wy = pos[c + 1] - pos[a + 1], wz = pos[c + 2] - pos[a + 2];
    const fx = uy * wz - uz * wy, fy = uz * wx - ux * wz, fz = ux * wy - uy * wx;
    if (fx * nrm[a] + fy * nrm[a + 1] + fz * nrm[a + 2] < 0) { const s = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = s; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

export const LOOKS = {
  girl: { style: "girl", skin: "#f2cdb4", hair: "#3d322d", top: "#bcd6f2", legs: "#2d3b60", skates: "#f7f7f2", blush: "#f19a8c" },
  girl2: { style: "girl", skin: "#a8714f", hair: "#2a201c", top: "#f2d36b", legs: "#3b2f5c", skates: "#f7f7f2", blush: "#e0806e", dress: "#e88aa8" },
  guy: { style: "guy", skin: "#e8bf9f", hair: "#4a3021", top: "#2f6f8f", legs: "#27304a", skates: "#1b1d22", blush: "#ec9a88" },
  guy2: { style: "guy", skin: "#6e4630", hair: "#241b17", top: "#f4f1ea", legs: "#22355a", skates: "#1b1d22", blush: "#c8705c" },
};

const W = (o) => o.getWorldPosition(new THREE.Vector3()).toArray();

export function makeSkater(o, q = POSES.stand, { step = 0.0085 } = {}) {
  const guy = o.style === "guy";
  // The approved skeleton and skates, posed; its own body shapes are taken away.
  const p = rig({ toque: "#000", jacket: "#000", pants: "#000", gloves: "#000", skates: o.skates, skin: o.skin, hair: o.hair });
  p.head.position.y = 0.135; // a shorter neck than the old skater's
  pose(p, q);
  const keep = new Set();
  for (const s of ["l", "r"]) p[s + "ft"].traverse((m) => keep.add(m));
  const drop = []; p.root.traverse((m) => { if (m.isMesh && !keep.has(m)) drop.push(m); });
  for (const m of drop) m.parent.remove(m);
  p.root.updateMatrixWorld(true);

  // The body as soft shapes.
  const S = new Shapes();
  const hipW = guy ? 0.118 : 0.13, chestW = guy ? 0.14 : 0.122, shW = guy ? 0.145 : 0.13;
  S.ellAt("legs", 0.05, p.hips, [0, -0.01, -0.005], [hipW, 0.1, 0.092]);
  for (const s of [-1, 1]) S.ellAt("legs", 0.05, p.hips, [0.055 * s, -0.045, -0.045], [guy ? 0.058 : 0.066, 0.072, 0.062]);
  S.ellAt("top", 0.07, p.torso, [0, 0.1, 0], [guy ? 0.105 : 0.098, 0.11, 0.078]);
  S.ellAt("top", 0.07, p.torso, [0, 0.22, 0.004], [guy ? 0.112 : 0.094, 0.12, 0.08]);
  S.ellAt("top", 0.07, p.torso, [0, 0.35, 0], [chestW, 0.115, 0.088]);
  if (!guy) for (const s of [-1, 1]) S.ellAt("top", 0.05, p.torso, [0.048 * s, 0.33, 0.052], [0.048, 0.044, 0.04]);
  for (const s of [-1, 1]) S.ellAt("top", 0.06, p.torso, [(shW - 0.012) * s, 0.415, -0.005], [0.045, 0.038, 0.045]);
  // The neck, and the head: a big round skull, soft cheeks, a small chin, a button nose, ears.
  const neckA = new THREE.Vector3(0, 0.42, -0.008).applyMatrix4(p.torso.matrixWorld).toArray();
  const neckB = new THREE.Vector3(0, -0.08, -0.01).applyMatrix4(p.head.matrixWorld).toArray();
  S.coneW("skin", 0.03, neckA, neckB, 0.046, 0.042);
  S.ellAt("skin", 0.03, p.head, [0, 0.035, -0.005], [0.12, 0.13, 0.118]);
  S.ellAt("skin", 0.04, p.head, [0, -0.035, 0.022], [0.092, 0.082, 0.088]);
  S.ellAt("skin", 0.03, p.head, [0, -0.085, 0.045], [0.04, 0.03, 0.036]);
  S.ellAt("skin", 0.012, p.head, [0, -0.025, 0.113], [0.011, 0.013, 0.012]);
  for (const s of [-1, 1]) S.ellAt("skin", 0.012, p.head, [0.106 * s, -0.01, -0.005], [0.013, 0.024, 0.017]);
  // Arms: a round shoulder into a slim upper arm, a soft elbow, a narrow wrist, a simple hand and thumb.
  for (const s of ["l", "r"]) {
    const sg = s === "l" ? 1 : -1;
    const sh = W(p[s + "sh"]), el = W(p[s + "fa"]);
    const wr = new THREE.Vector3(0, -0.245, 0).applyMatrix4(p[s + "fa"].matrixWorld).toArray();
    S.coneW("top", 0.03, sh, el, guy ? 0.047 : 0.043, 0.033);
    S.coneW("top", 0.02, el, wr, 0.033, 0.024);
    S.ellAt("skin", 0.02, p[s + "fa"], [0, -0.3, 0.004], [0.024, 0.048, 0.013]);
    const t0 = new THREE.Vector3(-0.016 * sg, -0.27, 0.01).applyMatrix4(p[s + "fa"].matrixWorld).toArray();
    const t1 = new THREE.Vector3(-0.03 * sg, -0.305, 0.022).applyMatrix4(p[s + "fa"].matrixWorld).toArray();
    S.coneW("skin", 0.012, t0, t1, 0.01, 0.008);
    // Legs: a full thigh, a slim knee, a calf that swells at the back, a fine ankle into the boot.
    const hp = W(p[s + "th"]), kn = W(p[s + "shn"]), an = W(p[s + "ft"]);
    S.coneW("legs", 0.04, hp, kn, guy ? 0.08 : 0.084, 0.047);
    S.coneW("legs", 0.02, kn, an, 0.045, 0.031);
    S.ellAt("legs", 0.045, p[s + "shn"], [0, -0.12, -0.014], [guy ? 0.046 : 0.048, 0.09, 0.05]);
  }
  const C = { top: new THREE.Color(o.top), legs: new THREE.Color(o.legs), skin: new THREE.Color(o.skin) };
  const inv = (j) => new THREE.Matrix4().copy(j.matrixWorld).invert();
  const Hi = inv(p.hips), Ti = inv(p.torso), v = new THREE.Vector3(), out = new THREE.Color();
  const ss = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
  const colour = (label, x, y, z) => {
    if (label === "skin") {
      // Only the neck can meet the top: below the neckline it is the top.
      v.set(x, y, z).applyMatrix4(Ti);
      if (v.y < 0.47 && v.y > 0.3) return out.copy(C.top).lerp(C.skin, ss(0.445, 0.455, v.y));
      return C.skin;
    }
    v.set(x, y, z).applyMatrix4(Ti);
    if (v.y > 0.4 && Math.hypot(v.x, v.z) < 0.075) return out.copy(C.top).lerp(C.skin, ss(0.445, 0.455, v.y)); // the neckline
    v.set(x, y, z).applyMatrix4(Hi);
    if (Math.abs(v.x) < 0.17 && v.y > -0.02 && v.y < 0.16) return out.copy(C.legs).lerp(C.top, ss(0.068, 0.076, v.y)); // the hem
    return C[label];
  };
  const geo = trace(S, step, colour);
  const body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }));
  body.castShadow = true;

  // The face, drawn simply on the head: dark eyes with a glint, lashes, brows, blush and a small smile.
  const H = p.head, dark = new THREE.MeshBasicMaterial({ color: "#2a2022" });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), dark); eye.scale.set(0.0115, 0.017, 0.006); eye.position.set(0.043 * s, -0.006, 0.112); eye.rotation.y = 0.35 * s; H.add(eye);
    const gl = new THREE.Mesh(new THREE.SphereGeometry(0.0038, 10, 8), new THREE.MeshBasicMaterial({ color: "#ffffff" })); gl.position.set(0.046 * s, 0.001, 0.1175); H.add(gl);
    if (false) { const lash = new THREE.Mesh(new THREE.CapsuleGeometry(0.0022, 0.012, 3, 6), dark); lash.position.set(0.056 * s, 0.004, 0.098); lash.rotation.set(0, 0.4 * s, -1.0 * s); H.add(lash); }
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(guy ? 0.0032 : 0.0022, 0.024, 3, 6), new THREE.MeshBasicMaterial({ color: o.hair }));
    brow.position.set(0.045 * s, 0.037, 0.113); brow.rotation.set(0, 0.35 * s, Math.PI / 2 + 0.12 * s); H.add(brow);
    const blush = new THREE.Mesh(new THREE.CircleGeometry(0.017, 24), new THREE.MeshBasicMaterial({ color: o.blush, transparent: true, opacity: 0.55 }));
    blush.position.set(0.068 * s, -0.038, 0.1); blush.rotation.y = 0.62 * s; H.add(blush);
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0022, 6, 16, Math.PI * 0.8), new THREE.MeshBasicMaterial({ color: "#8c3b36" }));
  smile.position.set(0, -0.062, 0.106); smile.rotation.z = Math.PI + 0.3; H.add(smile);

  // Hair, its own blend in the head's frame: a cap to a hairline, soft side locks, and a messy bun (or short hair).
  const HS = new Shapes();
  const id = new THREE.Object3D(); id.updateMatrixWorld(true);
  const cut = (x, y, z) => {
    const line = -0.075 + 0.13 * THREE.MathUtils.smoothstep(z, -0.03, 0.09) + (guy ? 0.0 : 0.02 * Math.exp(-(((x - 0.03) / 0.04) ** 2)) * THREE.MathUtils.smoothstep(z, 0.04, 0.1));
    return line - y; // inside where y is above the line
  };
  HS.add("hair", 0.02, [0, 0.03, -0.005], 0.14, (x, y, z) => Math.max(ell(x, y - 0.04, z + 0.008, 0.13, 0.138, 0.128), cut(x, y, z)));
  if (!guy) {
    HS.ellAt("hair", 0.025, id, [0, 0.16, -0.08], [0.05, 0.045, 0.048]);
    for (const [bx, by, bz, r] of [[0.03, 0.18, -0.065, 0.032], [-0.034, 0.175, -0.09, 0.033], [0.01, 0.2, -0.095, 0.03], [-0.012, 0.19, -0.05, 0.028], [0.037, 0.155, -0.105, 0.027]]) HS.ellAt("hair", 0.02, id, [bx, by, bz], [r, r * 0.9, r]);
    for (const s of [-1, 1]) HS.coneW("hair", 0.01, [0.108 * s, 0.05, 0.035], [0.106 * s, -0.035, 0.055], 0.014, 0.006);
  } else {
    HS.ellAt("hair", 0.03, id, [0.0, 0.11, 0.03], [0.11, 0.055, 0.1]);
  }
  const hairGeo = trace(HS, 0.0045, () => new THREE.Color(o.hair));
  const hair = new THREE.Mesh(hairGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }));
  H.add(hair);

  // A dress, if the look has one: a soft skirt from the hips with a wavy hem and a sheer layer.
  if (o.dress) {
    const sk = (r0, r1, len, y, m, waves) => {
      const g = new THREE.CylinderGeometry(r0, r1, len, 96, 10, true), a = g.attributes.position;
      for (let i = 0; i < a.count; i++) {
        const t = (len / 2 - a.getY(i)) / len, ang = Math.atan2(a.getX(i), a.getZ(i)), w = 1 + t * t * 0.1 * Math.sin(ang * waves);
        a.setX(i, a.getX(i) * w); a.setZ(i, a.getZ(i) * 0.82 * w); a.setY(i, a.getY(i) - t * t * 0.02 * Math.cos(ang * waves));
      }
      g.computeVertexNormals();
      const m2 = new THREE.Mesh(g, m); m2.position.y = y; p.hips.add(m2);
    };
    sk(0.128, 0.25, 0.22, -0.05, new THREE.MeshStandardMaterial({ color: o.dress, roughness: 0.6, side: THREE.DoubleSide }), 7);
    sk(0.13, 0.28, 0.19, -0.06, new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.4, transparent: true, opacity: 0.35, side: THREE.DoubleSide }), 9);
  }
  const g = new THREE.Group(); g.add(p.root, body); g.userData.parts = p;
  return g;
}
