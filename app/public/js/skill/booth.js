/* Draws one still picture of a skater at a time, cut to the skater, on a clear background: lit like a studio, or like an
   arena at night (skill/pictures.js, which keeps them). One 3-D surface for all of them, given back when it's done. */

import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { loadModel, softSkater, poseSoft } from "./soft.js";
import { looksReady } from "./looks.js";
import { behindOf } from "./lookbook.js";
import { skater, pose as poseHard } from "./skater.js";
import { poseOn, poseOf } from "./poses.js";
import { headShot } from "./heads.js";
import { CARDS } from "./cards.js";

const LIGHTS = {
  day: [["#ffffff", "#c3d2ea", 1.35], ["#fff6ec", 2.1, [2.6, 4, 3.4]], ["#bcd4ff", 1.5, [-3.5, 2.5, -2.5]]],
  night: [["#9fb0ff", "#2a2360", 0.9], ["#fff3e4", 2.2, [2.4, 3.6, 3.4]], ["#58d5ff", 4, [-3, 2.6, -3]], ["#a26bff", 4, [3.4, 1.2, -2.6]]],
};
/* Both arms up, over the finish line (design/new-look-mix-hours.jpg). */
const CHEER = { from: "stand", lua: [0, 0, 2.45], lfa: [-0.35], rua: [0, 0, -2.45], rfa: [-0.35], head: [-0.22, 0], torso: [-0.08, 0], root: { y: 0 } };
const BIG = 1100, WHOLE = { fov: 27, cam: [0, 0.9, 6.4], look: [0, 1, 0] };

const blobOf = (c) => new Promise((done, no) => c.toBlob((b) => (b ? done(b) : no(new Error("no picture"))), "image/webp", 0.9));
let one = null;
export async function drawer() {
  const model = await loadModel();
  if (one) return one;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1);
  const draw = (o, outfit, size, eye) => {
    const s = new THREE.Scene(), [sky, ...rest] = LIGHTS[o.light || "day"];
    s.add(new THREE.HemisphereLight(...sky));
    for (const [colour, n, at] of rest) {
      const l = new THREE.DirectionalLight(colour, n);
      l.position.set(...at);
      s.add(l);
    }
    const sk = model ? softSkater(model, outfit) : skater(outfit), q = { root: { y: 0 }, ...(o.cheer ? poseOf(CHEER) : o.card ? poseOn(CARDS[o.card], o.t).q : poseOf(o.pose || "stand")) };
    (model ? poseSoft : poseHard)(sk, q);
    sk.root.rotation.y = o.ry || 0;
    s.add(sk.root);
    const cam = new THREE.PerspectiveCamera(eye.fov, 1, 0.05, 50);
    cam.position.set(...eye.cam);
    cam.lookAt(...eye.look);
    r.setSize(size, size, false);
    r.render(s, cam);
    sk.root.traverse((m) => { if (!m.isSkinnedMesh) m.geometry?.dispose(); m.material?.dispose?.(); m.skeleton?.dispose(); });
  };
  one = {
    async take(o, outfit) {
      await looksReady(outfit);
      if (o.head) {
        const { pose, ry, cam, look } = headShot({ look: { pose: o.head } });
        draw({ pose, ry }, outfit, 240, { fov: 30, cam, look });
        return blobOf(r.domElement);
      }
      draw(o, outfit, BIG, WHOLE);
      const t = document.createElement("canvas");
      t.width = t.height = BIG;
      const g = t.getContext("2d", { willReadFrequently: true });
      g.drawImage(r.domElement, 0, 0);
      const [x, y, w, h] = edges(g.getImageData(0, 0, BIG, BIG).data, BIG), k = Math.min(1, (o.max || 500) / Math.max(w, h)), u = document.createElement("canvas");
      u.width = Math.max(1, Math.round(w * k));
      u.height = Math.max(1, Math.round(h * k));
      const c = u.getContext("2d");
      c.imageSmoothingQuality = "high";
      c.drawImage(t, x, y, w, h, 0, 0, u.width, u.height);
      const blob = await blobOf(u);
      await new Promise((done) => setTimeout(done)); // a long list never holds up a tap
      return blob;
    },
    async face(outfit) {
      await looksReady(outfit);
      const { pose, ry, cam, look } = headShot(outfit);
      draw({ pose, ry }, outfit, 176, { fov: 30, cam, look });
      const u = document.createElement("canvas"), c = u.getContext("2d");
      u.width = u.height = 176;
      c.fillStyle = behindOf(outfit);
      c.fillRect(0, 0, 176, 176);
      c.drawImage(r.domElement, 0, 0);
      return u.toDataURL("image/png");
    },
    rest() {
      r.dispose();
      r.forceContextLoss();
      one = null;
    },
  };
  return one;
}
/* The box round everything drawn. */
export function edges(a, size) {
  let x0 = size, y0 = size, x1 = 0, y1 = 0;
  for (let y = 0; y < size; y += 2) for (let x = 0; x < size; x += 2) if (a[(y * size + x) * 4 + 3] > 8) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  if (x1 < x0) return [0, 0, size, size];
  x0 = Math.max(0, x0 - 4);
  y0 = Math.max(0, y0 - 4);
  return [x0, y0, Math.min(size, x1 + 6) - x0, Math.min(size, y1 + 6) - y0];
}
