/* Skaters on a pond, and small portraits of friends (the owner's approved drawing, 2026-12-22, design/friends-pond-chat.jpg).
   A clear drawing surface over the pond's picture. Skaters glide slowly round their own part of the ice; with Reduce
   Motion they hold a glide. It rests while it's off the screen or the app is behind another. */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { loadModel, softSkater, poseSoft } from "../skill/soft.js";
import { looksReady, hasLook } from "../skill/looks.js";
import { skater, pose, POSES } from "../skill/skater.js";
import { poseOn, poseOf } from "../skill/poses.js";
import { headShot } from "../skill/heads.js";
import { CARDS } from "../skill/cards.js";

const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const STROKE = CARDS["basic-3.fwd-stroking"];

function lights(s) {
  s.add(new THREE.HemisphereLight(0xffffff, 0xaac0d6, 1.5));
  const key = new THREE.DirectionalLight(0xffffff, 1.7);
  key.position.set(2, 4, 3);
  s.add(key);
}
const make = (model, outfit) => (model ? softSkater(model, outfit) : skater(outfit));
const put = (model, sk, q) => (model ? poseSoft(sk, q) : pose(sk, q));
function drop(sk) {
  /* The model's shapes are kept for the next skater; only colours and joints were made for this one. */
  sk.root.traverse((m) => { if (!m.isSkinnedMesh) m.geometry?.dispose(); m.material?.dispose?.(); m.skeleton?.dispose(); });
}

/* A soft round shadow, so a skater stands on the ice and not in front of it. */
function shadow() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d"), f = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  f.addColorStop(0, "rgba(27,53,90,0.42)");
  f.addColorStop(1, "rgba(27,53,90,0)");
  g.fillStyle = f;
  g.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.004;
  return m;
}

/* people: [{ outfit, x, z, rx, rz, still, turn, from }]: the middle and size of the oval each glides round, or a pose
   (still) held while turning a little. cam: how far back the eye is. Gives { dress(i, outfit) }. */
export function pondView(canvas, people, { far = 5, eye = 1.35, look = 0.72 } = {}) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const s = new THREE.Scene();
  lights(s);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
  camera.position.set(0, eye, far);
  camera.lookAt(0, look, 0);
  const on = people.map((p) => {
    const sh = shadow();
    sh.visible = false;
    s.add(sh);
    return { ...p, sk: null, sh };
  });
  let model, seen = true, running = false, last = 0, clock = 0;

  const place = (p) => {
    if (!p.sk) return;
    const moving = !reduce.matches, w = clock / 11 + (p.from || 0);
    let x = p.x || 0, z = p.z || 0, ry, q;
    if (p.still) {
      q = p.still;
      ry = (p.turn || 0) + (moving ? Math.sin(clock / 2.6) * 0.22 : 0);
    } else {
      const a = (moving ? w : p.rest ?? 0.75) * Math.PI * 2, rx = p.rx ?? 0.5, rz = p.rz ?? 0.3;
      x += Math.cos(a) * rx;
      z += Math.sin(a) * rz;
      q = moving ? poseOn(STROKE, (clock / 3.4) % 1).q : POSES.glide;
      ry = Math.atan2(-Math.sin(a) * rx, Math.cos(a) * rz) + (moving ? q.root?.ry || 0 : 0);
    }
    put(model, p.sk, q);
    p.sk.root.rotation.y = ry;
    p.sk.root.position.x = x;
    p.sk.root.position.z = z;
    p.sh.position.x = x;
    p.sh.position.z = z;
    p.sh.visible = true;
  };
  const draw = () => {
    on.forEach(place);
    r.render(s, camera);
  };
  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    r.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    draw();
  };
  const dress = (i, outfit, tried = false) => {
    const p = on[i];
    if (!p) return; // drawn for one, in a window made wide since: the next visit draws both
    p.outfit = outfit;
    if (model === undefined) return;
    if (model && outfit && !tried && !hasLook(outfit)) return void looksReady(outfit).then(() => p.outfit === outfit && dress(i, outfit, true));
    if (p.sk) {
      s.remove(p.sk.root);
      drop(p.sk);
    }
    /* No outfit: nobody there (yet). */
    p.sk = outfit === undefined ? null : make(model, outfit);
    if (p.sk) s.add(p.sk.root);
    else p.sh.visible = false;
    draw();
  };
  /* About 30 pictures a second: smooth for a slow glide, and kind to the battery. */
  const tick = (t) => {
    if (!running) return;
    if (t - last > 31) {
      clock += Math.min(0.1, (t - last) / 1000);
      last = t;
      draw();
    }
    requestAnimationFrame(tick);
  };
  const decide = () => {
    const go = seen && !document.hidden && !reduce.matches && model !== undefined;
    if (go && !running) {
      running = true;
      last = performance.now();
      requestAnimationFrame(tick);
    } else if (!go) {
      running = false;
      if (model !== undefined) draw();
    }
  };
  new IntersectionObserver((e) => { seen = e[e.length - 1].isIntersecting; decide(); }).observe(canvas);
  new ResizeObserver(fit).observe(canvas);
  document.addEventListener("visibilitychange", decide);
  reduce.addEventListener("change", decide);
  fit();
  loadModel().then((m) => {
    model = m;
    on.forEach((p, i) => dress(i, p.outfit));
    canvas.classList.add("is-in");
    decide();
  });
  return { dress };
}

/* Pictures of many skaters, drawn one after another by one surface (a phone allows only a few 3-D surfaces at once): head
   and shoulders, or the whole skater. list: [{ canvas, outfit }]; each canvas gets a plain picture and the class "is-in". */
const headOf = (outfit, size) => {
  const { pose: q, ry, cam, look } = headShot(outfit);
  return { w: size, h: size, eye: cam, at: look, turn: ry, pose: poseOf(q) };
};
const SHOTS = {
  whole: { w: 260, h: 330, eye: [0, 1.05, 4], look: 0.98, turn: 0.45 },
  set: { w: 260, h: 340, eye: [0, 1.06, 4.15], look: 1.0, turn: -0.4, pose: poseOf("glideL") },
  near: { w: 240, h: 240, eye: [0, 1.735, 1.62], look: 1.665, turn: 0.22 },
  close: { w: 240, h: 240, eye: [0, 1.7, 1.15], look: 1.665, turn: 0.12 },
};
let booth = null;
export async function portraits(list, how = "head") {
  if (!list.length) return;
  const coming = list.map((x) => looksReady(x.outfit)), model = await loadModel();
  if (!booth) {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    const s = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
    lights(s);
    booth = { r, s, camera, kept: new Map() };
  }
  const { r, s, camera, kept } = booth;
  for (const [i, { canvas, outfit }] of list.entries()) {
    const key = how + JSON.stringify(outfit), shot = SHOTS[how] || headOf(outfit, how === "big" ? 420 : 200);
    let pic = kept.get(key);
    if (!pic) {
      await coming[i]; // each as soon as its own hair is here
      const sk = make(model, outfit);
      put(model, sk, shot.pose || POSES.stand);
      sk.root.rotation.y = shot.turn;
      r.setSize(shot.w, shot.h, false);
      camera.aspect = shot.w / shot.h;
      camera.position.set(...shot.eye);
      camera.lookAt(...(shot.at || [0, shot.look, 0]));
      camera.updateProjectionMatrix();
      s.add(sk.root);
      r.render(s, camera);
      s.remove(sk.root);
      drop(sk);
      pic = document.createElement("canvas");
      pic.width = shot.w;
      pic.height = shot.h;
      pic.getContext("2d").drawImage(r.domElement, 0, 0);
      kept.set(key, pic);
      await new Promise((done) => setTimeout(done)); // a long list never holds up a tap
    }
    canvas.width = shot.w;
    canvas.height = shot.h;
    canvas.getContext("2d").drawImage(pic, 0, 0);
    canvas.classList.add("is-in");
  }
}
