/* Test-only (tools/demo, this computer only): every skill card's steps side by side, for checking poses quickly. */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { skater, pose, OUTFITS } from "/js/skill/skater.js";
import { poseOf } from "/js/skill/poses.js";
import { CARDS } from "/js/skill/cards.js";
const lerp = (a, b, t) => a + (b - a) * t, sm = (f) => f * f * (3 - 2 * f);
function at(card, t) {
  const K = card.keys; let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
  const [t0, p0, x0, z0, r0, h0, l0] = K[i], [t1, p1, x1, z1, r1, h1, l1] = K[i + 1];
  const f = Math.min(1, Math.max(0, (t - t0) / (t1 - t0 || 1))), e = sm(f);
  const A = poseOf(p0), B = poseOf(p1), q = {};
  for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) { if (k === "root") continue; const a = A[k] || [], b = B[k] || []; q[k] = [0, 1, 2].map((j) => lerp(a[j] || 0, b[j] || 0, e)); }
  q.root = { y: lerp((A.root || {}).y || 0, (B.root || {}).y || 0, e) + lerp(h0 || 0, h1 || 0, e), ry: lerp(r0, r1, f), lean: lerp(l0 || 0, l1 || 0, e) };
  return { q, x: lerp(x0, x1, e), z: lerp(z0, z1, e) };
}
// One renderer for all (browsers allow only a few WebGL views at once); each frame is copied into a plain canvas.
const gl = document.createElement("canvas"); gl.width = 440; gl.height = 520;
const r = new THREE.WebGLRenderer({ canvas: gl, antialias: true, preserveDrawingBuffer: true });
Object.assign(document.body.style, { margin: "0", font: "14px system-ui", background: "#e6edf4", color: "#0e2347" });
// ?only=basic-4 draws only the cards whose id contains it (one tall page of every card is too big to capture).
const only = new URLSearchParams(location.search).get("only") || "";
for (const [id, card] of Object.entries(CARDS).filter(([k]) => k.includes(only))) {
  const h = document.createElement("h2"); h.textContent = `${card.name} (${id})`; Object.assign(h.style, { margin: "10px 12px 4px", fontSize: "16px" }); document.body.append(h);
  const row = document.createElement("div"); Object.assign(row.style, { display: "flex", gap: "6px", padding: "0 12px" }); document.body.append(row);
  for (const st of card.steps) {
    const t = Math.min(1, st[0] + 0.06);
    const f = document.createElement("figure"); const c = document.createElement("canvas"); c.width = 440; c.height = 520;
    Object.assign(f.style, { margin: "0", background: "#fff", borderRadius: "10px", overflow: "hidden", width: "220px" }); Object.assign(c.style, { display: "block", width: "220px", height: "260px" });
    const cap = document.createElement("figcaption"); cap.textContent = `${st[1]} · ${st[4]}`; Object.assign(cap.style, { fontSize: "11px", padding: "4px 6px" }); f.append(c, cap); row.append(f);
    const s = new THREE.Scene(); s.background = new THREE.Color(0xf4f8fc);
    s.add(new THREE.HemisphereLight(0xffffff, 0xaac0d6, 1.4)); const k = new THREE.DirectionalLight(0xffffff, 1.8); k.position.set(2.5, 4.5, 3.5); s.add(k);
    const ice = new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.MeshStandardMaterial({ color: 0xeaf4fb })); ice.rotation.x = -Math.PI / 2; s.add(ice);
    const p = skater(OUTFITS[0], { edges: true }); const a = at(card, t); pose(p, a.q); p.root.position.set(a.x, a.q.root.y || 0, a.z); s.add(p.root);
    for (const side of ["l", "r"]) p[side + "ft"].traverse((o) => { if (o.userData.edge) o.visible = !!st[3] && st[3].includes(side) && o.userData.edge === st[2]; });
    const cam = new THREE.PerspectiveCamera(30, 440 / 520, 0.05, 50); const cy = 0.92 + (a.q.root.y || 0);
    cam.position.set(a.x + 3.6, cy + 0.6, a.z + 2.4); cam.lookAt(a.x, cy, a.z); r.render(s, cam);
    c.getContext("2d").drawImage(gl, 0, 0);
  }
}
document.body.dataset.done = "1";
