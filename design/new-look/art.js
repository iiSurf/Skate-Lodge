/* Pictures of our own 3-D skater for the drawings, on a clear background, lit like a studio (day) or an arena (night). */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { loadModel, softSkater, poseSoft } from "/js/skill/soft.js";
import { poseOn, poseOf } from "/js/skill/poses.js";
import { CARDS } from "/js/skill/cards.js";
const c = document.getElementById("c"), r = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setPixelRatio(1); r.setSize(1400, 1400, false);
const model = await loadModel();
const L = { day: [["#ffffff", "#c3d2ea", 1.35], ["#fff6ec", 2.1, [2.6, 4, 3.4]], ["#bcd4ff", 1.5, [-3.5, 2.5, -2.5]]], night: [["#9fb0ff", "#2a2360", 0.9], ["#fff3e4", 2.2, [2.4, 3.6, 3.4]], ["#58d5ff", 4, [-3, 2.6, -3]], ["#a26bff", 4, [3.4, 1.2, -2.6]]] };
window.take = (o) => {
  const s = new THREE.Scene(), [h, ...d] = L[o.light || "day"]; s.add(new THREE.HemisphereLight(...h));
  for (const [col, n, at] of d) { const l = new THREE.DirectionalLight(col, n); l.position.set(...at); s.add(l); }
  const p = softSkater(model, o.outfit), q = o.pose ? poseOf(o.pose) : poseOn(CARDS[o.card], o.t).q;
  poseSoft(p, { root: { y: 0 }, ...q }); p.root.rotation.y = o.ry ?? 0; if (o.shoes) p.root.traverse((n) => { for (const m of [n.material].flat()) if (m && ["b9c2cc", "b4bfcb"].includes(m.color?.getHexString())) m.visible = false; }); s.add(p.root); p.root.updateMatrixWorld(true);
  const cam = new THREE.PerspectiveCamera(o.fov || 22, 1, 0.05, 50); cam.position.set(...(o.cam || [0, 0.9, 6.4])); cam.lookAt(...(o.look || [0, 0.88, 0])); r.render(s, cam);
  if (o.sq) { const u = document.createElement("canvas"); u.width = u.height = o.sq; const g = u.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(c, 0, 0, o.sq, o.sq); return u.toDataURL("image/webp", 0.92); } // a headshot: the camera chooses the cut
  // cut to the skater
  const t = document.createElement("canvas"); t.width = t.height = 1400; const g = t.getContext("2d", { willReadFrequently: true }); g.drawImage(c, 0, 0);
  const a = g.getImageData(0, 0, 1400, 1400).data; let x0 = 1400, y0 = 1400, x1 = 0, y1 = 0; for (let y = 0; y < 1400; y += 2) for (let x = 0; x < 1400; x += 2) if (a[(y * 1400 + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  x0 = Math.max(0, x0 - 4); y0 = Math.max(0, y0 - 4); x1 = Math.min(1400, x1 + 6); y1 = Math.min(1400, y1 + 6);
  const k = Math.min(1, (o.max || 1000) / Math.max(x1 - x0, y1 - y0)), u = document.createElement("canvas"); u.width = Math.round((x1 - x0) * k); u.height = Math.round((y1 - y0) * k);
  const w = u.getContext("2d"); w.imageSmoothingQuality = "high"; w.drawImage(t, x0, y0, x1 - x0, y1 - y0, 0, 0, u.width, u.height);
  if (o.bones) { const at = (n) => { const v = new THREE.Vector3(); p[n].getWorldPosition(v).project(cam); return [((v.x + 1) * 700 - x0) * k / u.width, ((1 - v.y) * 700 - y0) * k / u.height]; }; return { url: u.toDataURL("image/webp", 0.92), at: Object.fromEntries(["head", "neck", "hips", ...["l", "r"].flatMap((q) => ["ua", "fa", "hand", "th", "shn", "ft"].map((b) => q + b))].map((n) => [n, at(n)])) }; }
  return u.toDataURL("image/webp", 0.92);
};
document.title = "ready";
