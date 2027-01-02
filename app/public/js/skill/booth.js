/* Draws one still picture of a skater at a time, cut to the skater, on a clear background: lit like a studio, or like an
   arena at night (skill/pictures.js, which keeps them). One 3-D surface for all of them, given back when it's done. */

import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { quick } from "./quick.js";
import { loadModel, softSkater, poseSoft } from "./soft.js";
import { looksReady } from "./looks.js";
import { behindOf } from "./lookbook.js";
import { skater, pose as poseHard } from "./skater.js";
import { poseOn, poseOf } from "./poses.js";
import { headShot, PALMS } from "./heads.js";
import { CARDS } from "./cards.js";
import { matesOn, mateOutfit } from "./mates.js";

const LIGHTS = {
  day: [["#ffffff", "#c3d2ea", 1.35], ["#fff6ec", 2.1, [2.6, 4, 3.4]], ["#bcd4ff", 1.5, [-3.5, 2.5, -2.5]]],
  /* The pond's own light (design/new-look/pond3d.js), so a skater belongs on it. */
  pond: [["#9fb0ff", "#3a43b0", 0.92], ["#ffeedd", 1.05, [5, 7, 10]], ["#6fa8ff", 1.5, [-9, 7, -7]], ["#a26bff", 1.4, [10, 5, -8]]],
  /* The blue from behind is pale: any greener and light trousers look mint where it falls (2026-12-25). */
  night: [["#9fb0ff", "#2a2360", 0.9], ["#fff3e4", 2.2, [2.4, 3.6, 3.4]], ["#a9c4ff", 2.8, [-3, 2.6, -3]], ["#a26bff", 4, [3.4, 1.2, -2.6]]],
};
/* Both arms up, over the finish line (design/new-look-mix-hours.jpg). */
const CHEER = { from: "stand", laugh: [1], lua: [0, 0, 2.45], lfa: [-0.35], rua: [0, 0, -2.45], rfa: [-0.35], ...PALMS, head: [-0.22, 0], torso: [-0.08, 0], root: { y: 0 } };
const BIG = 1100, WHOLE = { fov: 27, cam: [0, 0.9, 6.4], look: [0, 1, 0] };

/* The skeleton's lines over a moving skater, joint to joint, as Jump Lab draws them over you. */
const BONES = [["neck", "hips"], ["neck", "lua", "lfa", "lhand"], ["neck", "rua", "rfa", "rhand"], ["hips", "lth", "lshn", "lft"], ["hips", "rth", "rshn", "rft"]], JOINTS = [...new Set(BONES.flat())];

const blobOf = (c) => new Promise((done, no) => c.toBlob((b) => (b ? done(b) : no(new Error("no picture"))), "image/webp", 0.9));
let one = null;
export async function drawer() {
  const model = await loadModel();
  if (one) return one;
  const r = quick(new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }));
  r.setPixelRatio(1);
  const room = (light) => {
    const s = new THREE.Scene(), [sky, ...rest] = LIGHTS[light || "day"];
    s.add(new THREE.HemisphereLight(...sky));
    for (const [colour, n, at] of rest) {
      const l = new THREE.DirectionalLight(colour, n);
      l.position.set(...at);
      s.add(l);
    }
    return s;
  };
  let before = [];
  const undo = (sk) => sk.root.traverse((m) => { if (m.isInstancedMesh) m.dispose(); if (!m.isSkinnedMesh) m.geometry?.dispose(); m.material?.dispose?.(); m.skeleton?.dispose(); });
  /* toy: toy/hold.js, when they hold a stuffed animal in this picture. */
  const draw = (o, outfit, size, eye, toy = null) => {
    const s = room(o.light);
    const sk = model ? softSkater(model, outfit) : skater(outfit), q = { root: { y: 0 }, ...(o.cheer ? poseOf(CHEER) : o.card ? poseOn(CARDS[o.card], o.t).q : poseOf(o.pose || "stand")) };
    const held = toy && toy.standing(q, o.stand, outfit.toy, sk.soft.build);
    (model ? poseSoft : poseHard)(sk, q);
    if (held) toy.toyFor(sk, outfit.toy).place(held);
    const turned = new THREE.Group();
    turned.rotation.y = (o.ry || 0) + (o.box ? q.root?.ry || 0 : 0); // a frame of a moving skill turns as the skill does
    turned.position.x = o.along || 0;
    sk.root.rotation.y = 0;
    if (o.tip) sk.root.rotation.x = -o.tip; // lying back, or down on the floor
    /* The two nearest of the others on a partner or team card, where they'd be beside the skater. */
    const card = CARDS[o.card], all = [];
    if (card?.mates) {
      const { x, z } = poseOn(card, o.t), f = q.root.ry || 0, c = Math.cos(f), n = Math.sin(f);
      const near = matesOn(card, o.t).map((m, i) => ({ ...m, i, far: Math.hypot(m.x - x, m.z - z) })).sort((a, b) => a.far - b.far).slice(0, 2);
      for (const m of near) {
        const wears = mateOutfit(m.i, outfit), mate = model ? softSkater(model, wears) : skater(wears), dx = m.x - x, dz = m.z - z;
        (model ? poseSoft : poseHard)(mate, m.q);
        mate.root.position.x = dx * c - dz * n;
        mate.root.position.z = dx * n + dz * c;
        mate.root.rotation.y = m.q.root.ry - f;
        all.push(mate);
        turned.add(mate.root);
      }
      if (!o.box) turned.rotation.y = apart([[0, 0], ...all.map((k) => [k.root.position.x, k.root.position.z])], turned.rotation.y);
      const far = Math.max(...near.map((m) => m.far));
      /* Everyone in the middle, and the camera far enough back for the widest of them, arms and all. */
      const xs = [0, ...all.map((k) => k.root.position.x * Math.cos(turned.rotation.y) + k.root.position.z * Math.sin(turned.rotation.y))], low = Math.min(...xs), high = Math.max(...xs);
      if (!o.box) turned.position.x = -(low + high) / 2;
      eye = { ...eye, cam: [0, eye.cam[1] + far * 0.35, Math.max(eye.cam[2] + far * 2.4, ((high - low) / 2 + 1) / 0.22)] };
    }
    /* A program's cover (covers.js): the others stand where the picture says. */
    for (const [i, m] of (o.with || []).entries()) {
      const wears = mateOutfit(i, outfit), mate = model ? softSkater(model, wears) : skater(wears);
      (model ? poseSoft : poseHard)(mate, { root: { y: 0 }, ...poseOf(m.pose) });
      mate.root.position.x = m.at[0];
      mate.root.position.z = m.at[1];
      mate.root.rotation.y = m.ry || 0;
      all.push(mate);
      turned.add(mate.root);
    }
    if (o.with) {
      sk.root.position.x = o.at[0];
      sk.root.position.z = o.at[1];
      sk.root.rotation.y = o.own || 0;
      eye = { ...eye, cam: [0, eye.cam[1] + 0.1, o.far || 9] };
    }
    if (o.boots || card?.floor) sk.root.traverse((m) => { if (m.userData.mat === "steel" || m.userData.mat === "blade") m.visible = false; }); // off the ice
    s.add(turned.add(sk.root));
    const cam = new THREE.PerspectiveCamera(eye.fov, 1, 0.05, 50);
    cam.position.set(...eye.cam);
    cam.lookAt(...eye.look);
    r.setSize(size, size, false);
    r.render(s, cam);
    /* The ones before go only now: with nobody left, the chip would forget how to draw them and start over each time. */
    before.forEach(undo);
    before = [sk, ...all];
  };
  one = {
    async take(o, outfit) {
      await looksReady(outfit);
      if (o.head) {
        const { pose, ry, cam, look } = headShot({ look: { pose: o.head } });
        draw({ pose, ry }, outfit, 240, { fov: 30, cam, look });
        return blobOf(r.domElement);
      }
      const t = document.createElement("canvas");
      t.width = t.height = BIG;
      const g = t.getContext("2d", { willReadFrequently: true }), round = () => (g.clearRect(0, 0, BIG, BIG), g.drawImage(r.domElement, 0, 0), edges(g.getImageData(0, 0, BIG, BIG).data, BIG));
      const toy = model && o.stand && outfit.toy ? await import("../toy/hold.js").catch(() => null) : null;
      draw(o, outfit, BIG, WHOLE);
      let box = o.box || round(); // a box of its own: frames that stay in line with each other
      /* The page places these by their middle and their height, so with a toy the picture keeps the middle and the foot it has without one. */
      if (toy?.isPlush(outfit.toy)) {
        draw(o, outfit, BIG, WHOLE, toy);
        box = around(box, round());
      } else if (o.box) g.drawImage(r.domElement, 0, 0);
      const [x, y, w, h] = box,
        k = Math.min(1, (o.max || 500) / Math.max(w, h)), u = document.createElement("canvas");
      u.width = Math.max(1, Math.round(w * k));
      u.height = Math.max(1, Math.round(h * k));
      const c = u.getContext("2d");
      c.imageSmoothingQuality = "high";
      c.drawImage(t, x, y, w, h, 0, 0, u.width, u.height);
      const blob = await blobOf(u);
      if (blob && model && o.stand && outfit.toy && !toy) blob.plain = true; // the animal didn't load: shown now, drawn again next time
      await new Promise((done) => setTimeout(done)); // a long list never holds up a tap
      return blob;
    },
    /* A whole jump as one sheet of small pictures, in rows (skill/moving.js plays them). o: { card, w, h, n, across, light,
       bones, turn (which side it's seen from) }. */
    async sheet({ card, w, h, n, across, light, bones, turn = 0.5 }, outfit) {
      await looksReady(outfit);
      const s = room(light), sk = model ? softSkater(model, outfit) : skater(outfit), cam = new THREE.PerspectiveCamera(29, w / h, 0.05, 50), at = new THREE.Vector3();
      const u = document.createElement("canvas"), g = u.getContext("2d");
      u.width = w * across;
      u.height = h * Math.ceil(n / across);
      s.add(sk.root);
      cam.position.set(0, 1.28, 5.25);
      cam.lookAt(0, 1.27, 0);
      g.lineCap = g.lineJoin = "round";
      g.lineWidth = Math.max(2, h / 88);
      for (let i = 0; i < n; i++) {
        const { q } = poseOn(CARDS[card], i / (n - 1)), x = (i % across) * w, y = Math.floor(i / across) * h;
        (model ? poseSoft : poseHard)(sk, q);
        sk.root.rotation.y = turn + (q.root?.ry || 0);
        sk.root.updateMatrixWorld(true);
        r.setSize(w, h, false);
        r.render(s, cam);
        g.drawImage(r.domElement, x, y);
        if (bones && model) {
          const to = Object.fromEntries(JOINTS.map((k) => (sk[k].getWorldPosition(at).project(cam), [k, [x + ((at.x + 1) / 2) * w, y + ((1 - at.y) / 2) * h]])));
          g.strokeStyle = "#5ff0cc";
          for (const line of BONES) {
            g.beginPath();
            line.forEach((k, j) => g[j ? "lineTo" : "moveTo"](...to[k]));
            g.stroke();
          }
          g.fillStyle = "#fff";
          for (const k of JOINTS) {
            g.beginPath();
            g.arc(...to[k], Math.max(2, h / 84), 0, 7);
            g.fill();
          }
        }
        if (i % 4 === 3) await new Promise((done) => setTimeout(done)); // never holds up a tap
      }
      undo(sk);
      return blobOf(u);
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
/* How far to turn a picture of a few skaters so nobody stands in front of anybody: the way it was, if there's room between
   them all, or else the nearest turn that gives the most. at: [[right, toward you], ...] in metres. */
export function apart(at, ry) {
  const gap = (r) => {
    const x = at.map(([a, b]) => a * Math.cos(r) + b * Math.sin(r)).sort((a, b) => a - b);
    return Math.min(...x.slice(1).map((v, i) => v - x[i]));
  };
  if (gap(ry) >= 0.5) return ry;
  let best = ry, most = -9;
  for (let r = -1.3; r <= 1.31; r += 0.1) {
    const good = Math.min(0.6, gap(r)) - 0.08 * Math.abs(r - ry);
    if (good > most + 1e-9) [best, most] = [r, good];
  }
  return best;
}
/* The box that holds b and keeps a's middle, foot and height, both [left, top, width, height]. With a toy up over the head it's UP
   times as tall, whichever toy it is, which the page's own sizes go by (rink.css, --tall). */
export const UP = 1.16;
export function around(a, b) {
  const mid = a[0] + a[2] / 2, half = Math.max(a[2] / 2, mid - b[0], b[0] + b[2] - mid), tall = Math.round(a[3] * (a[1] - b[1] > a[3] * 0.04 ? UP : 1));
  return [Math.floor(mid - half), a[1] + a[3] - tall, Math.ceil(half * 2), tall];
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
