/* The app's own 3-D skater with a hairstyle, eyes, makeup and a beard from design/blender/hair.py, for the drawings. */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { loadModel, softSkater, poseSoft } from "/js/skill/soft.js";
import { poseOn, poseOf } from "/js/skill/poses.js";
import { CARDS } from "/js/skill/cards.js";
const BIG = 1400, c = document.getElementById("c"), r = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setPixelRatio(1); r.setSize(BIG, BIG, false);
export const model = await loadModel(), files = new Map(), draw3d = r, canvas3d = c;
const L = { day: [["#ffffff", "#c3d2ea", 1.35], ["#fff6ec", 2.1, [2.6, 4, 3.4]], ["#bcd4ff", 1.5, [-3.5, 2.5, -2.5]]], night: [["#9fb0ff", "#2a2360", 0.9], ["#fff3e4", 2.2, [2.4, 3.6, 3.4]], ["#58d5ff", 4, [-3, 2.6, -3]], ["#a26bff", 4, [3.4, 1.2, -2.6]]] };
async function part(name) {
  if (!files.has(name)) files.set(name, fetch(`hair/${name}.bin`, { cache: "no-store" }).then((x) => x.arrayBuffer()).then((buf) => {
    const len = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))); let at = 4 + len;
    const take = (T, n) => { const a = new T(buf, at, n); at += Math.ceil(a.byteLength / 4) * 4; return a; };
    return head.parts.map((p) => {
      const q = take(Uint16Array, p.n * 3), pos = new Float32Array(p.n * 3), g = new THREE.BufferGeometry(); for (let i = 0; i < pos.length; i++) pos[i] = p.lo[i % 3] + (q[i] / 65535) * p.size[i % 3];
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(take(Int8Array, p.n * 3), 3, true)); g.setAttribute("skinIndex", new THREE.BufferAttribute(take(Uint8Array, p.n * 4), 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(take(Uint8Array, p.n * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(take(Uint16Array, p.t * 3), 1));
      const f = take(Uint8Array, p.n), k = new Uint8Array(p.n * 4).fill(255); for (let i = 0; i < p.n; i++) if (p.fade) k[i * 4 + 3] = f[i]; else k[i * 4] = k[i * 4 + 1] = k[i * 4 + 2] = f[i];
      g.setAttribute("color", new THREE.BufferAttribute(k, 4, true)); return { name: p.name, mat: p.mat, fade: p.fade, g };
    });
  }));
  return files.get(name);
}
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
/* look: { hair: style, hat: 1|0, eyes: "#", lips: "#", shadow: "#", liner, lashes, blush: "#", freckles, gems, beard, glasses: "#", earrings: "#" } */
export async function dress(p, o) {
  const k = o.look; if (!k) return; const find = (n) => { let m = null; p.root.traverse((x) => { if (x.name === n) m = x; }); return m; }, sk = find("face").skeleton, hc = o.outfit.hair;
  const hide = (...a) => a.forEach((n) => { const m = find(n); if (m) m.visible = false; });
  if (!k.hat) hide("toque", "pompom");
  const add = (q, mat, order = 0) => { const m = new THREE.SkinnedMesh(q.g, mat); m.name = "x-" + q.name; m.bind(sk, new THREE.Matrix4()); m.frustumCulled = false; m.renderOrder = order; p.root.add(m); };
  const M = (color, rough = 0.6, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, vertexColors: true, ...more }), F = (color, rough = 0.7, more = {}) => M(color, rough, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, ...more });
  if (k.hair) { hide("hair"); if (k.hair !== "none") for (const q of await part(k.hair)) if (q.name === (k.hat ? "hat" : "bare")) add(q, M(hc, q.fade ? 0.8 : 0.5, q.fade ? { transparent: true } : {})); }
  if (k.eyes) for (const n of ["l", "r"]) find("iris." + n).material = new THREE.MeshStandardMaterial({ color: k.eyes, roughness: 0.6, emissive: k.eyes, emissiveIntensity: 0.18 });
  const face = await part("face").catch(() => []), is = (n) => face.filter((q) => q.name === n || q.name.startsWith(n + "."));
  if (k.plain) { hide("lid.l", "lid.r"); is("lid").forEach((q) => add(q, M("#1d1517", 1), 3)); }
  if (k.shadow) is("shadow").forEach((q) => add(q, F(k.shadow, 0.5), 1)); if (k.liner) is("liner").forEach((q) => add(q, M(k.liner === true ? "#1a1216" : k.liner, 0.8), 3)); if (k.lashes) is("lash").forEach((q) => add(q, M("#150f12", 0.9, { side: THREE.DoubleSide }), 4));
  if (k.lips) { hide("mouth", "lip"); is("lips").forEach((q) => add(q, M(k.lips, 0.35), 2)); is("smile").forEach((q) => add(q, M(mix(k.lips, "#2a0d10", 0.6), 0.6), 3)); }
  if (k.blush) for (const n of ["blush.l", "blush.r"]) find(n).material = Object.assign(find(n).material.clone(), { color: mix(o.outfit.skin, k.blush, 0.85) });
  if (k.freckles) is("freckles").forEach((q) => add(q, F(mix(o.outfit.skin, "#7a3a1c", 0.62)), 1)); if (k.gems) is("gems").forEach((q) => add(q, M("#ffffff", 0.12, { emissive: "#cfe4ff", emissiveIntensity: 0.35 }), 4));
  if (k.beard) { is("beard-" + k.beard).forEach((q) => add(q, q.fade ? F(mix(hc, o.outfit.skin, 0.12)) : M(mix(hc, "#1b1210", 0.12), 0.7), q.fade ? 1 : 0)); }
  if (k.brows) { hide("brow.l", "brow.r"); is("brow").forEach((q) => add(q, M(mix(hc, "#1b1210", 0.35), 0.9), 2)); }
  if (k.glasses) is("glasses").forEach((q) => add(q, M(k.glasses, 0.3), 0)); if (k.earrings) is("hoops").forEach((q) => add(q, M(k.earrings, 0.25, { metalness: 0.6 }), 0));
}
window.take = async (o) => {
  const s = new THREE.Scene(), [h, ...d] = L[o.light || "day"]; s.add(new THREE.HemisphereLight(...h));
  for (const [col, n, at] of d) { const l = new THREE.DirectionalLight(col, n); l.position.set(...at); s.add(l); }
  const p = softSkater(model, o.outfit), q = o.pose ? poseOf(o.pose) : poseOn(CARDS[o.card], o.t).q; await dress(p, o);
  poseSoft(p, { root: { y: 0 }, ...q }); p.root.rotation.y = o.ry ?? 0; s.add(p.root); p.root.updateMatrixWorld(true);
  const cam = new THREE.PerspectiveCamera(o.fov || 27, 1, 0.05, 50); cam.position.set(...(o.cam || [0, 0.9, 6.4])); cam.lookAt(...(o.look3 || [0, 1, 0])); r.render(s, cam);
  let [x0, y0, x1, y1] = [0, 0, BIG, BIG]; const t = document.createElement("canvas"); t.width = t.height = BIG; const g = t.getContext("2d", { willReadFrequently: true }); g.drawImage(c, 0, 0);
  if (!o.sq) { [x0, y0, x1, y1] = [BIG, BIG, 0, 0]; const a = g.getImageData(0, 0, BIG, BIG).data; for (let y = 0; y < BIG; y += 2) for (let x = 0; x < BIG; x += 2) if (a[(y * BIG + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } x0 = Math.max(0, x0 - 4); y0 = Math.max(0, y0 - 4); x1 = Math.min(BIG, x1 + 6); y1 = Math.min(BIG, y1 + 6); }
  const k = Math.min(1, (o.sq || o.max || 1000) / Math.max(x1 - x0, y1 - y0)), e = document.createElement("canvas"); e.width = Math.round((x1 - x0) * k); e.height = Math.round((y1 - y0) * k); const w = e.getContext("2d"); w.imageSmoothingQuality = "high"; w.drawImage(t, x0, y0, x1 - x0, y1 - y0, 0, 0, e.width, e.height);
  return e.toDataURL("image/webp", 0.92);
};
document.title = "ready";
