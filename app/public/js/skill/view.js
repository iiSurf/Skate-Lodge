/* One skater on a small stage of ice, in an outfit (as drawn in design/outfit.html): the editor's turning skater, and the
   head and shoulders in a profile's ring. It turns slowly only when asked, and stands still with Reduce Motion. */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { quick, settle } from "./quick.js";
import { skater, pose, POSES } from "./skater.js";
import { loadModel, softSkater, poseSoft } from "./soft.js";
import { looksReady, hasLook } from "./looks.js";

const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function skaterView(canvas, outfit, { stance = POSES.stand, cam = [0, 1.0, 4.3], look = [0, 0.9, 0], spin = false, drag = false, ry = 0.5, ice = true, night = false } = {}) {
  const r = quick(new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }));
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const s = new THREE.Scene();
  /* By day, or like the arena at night in booth.js, a little brighter so a color looks like itself. The
     second light is soft and warm, straight at the face, so skin never looks gray. */
  s.add(night ? new THREE.HemisphereLight("#cdd6ff", "#4a4488", 1.25) : new THREE.HemisphereLight(0xffffff, 0xaac0d6, 1.5));
  for (const [c, n, at] of night ? [["#fff3e4", 1.9, [1.6, 3, 3.6]], ["#ffe4d2", 0.75, [-0.7, 1.9, 4]], ["#a9c4ff", 2.2, [-3, 2.6, -3]], ["#a26bff", 2.8, [3.4, 1.2, -2.6]]] : [[0xffffff, 1.55, [2, 4, 3]], ["#ffe4d2", 0.45, [-0.7, 1.9, 4]]]) {
    const l = new THREE.DirectionalLight(c, n);
    l.position.set(...at);
    s.add(l);
  }
  if (ice) {
    const floor = new THREE.Mesh(new THREE.CircleGeometry(3, 48), new THREE.MeshStandardMaterial({ color: 0xeaf4fb, roughness: 0.3 }));
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);
  }
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
  camera.position.set(...cam);
  camera.lookAt(...look);
  let sk = null, toy = null, H = null, turn = ry, facing = 0, held = null, running = false, model, warm = false, closed = false, wearing = outfit;

  /* Hidden, it keeps the size it had: canvas.width is already multiplied for a sharp screen, so going by it again
     doubled the picture at every turn of the phone (the separate review, 2026-12-22). */
  let sized = false;
  const fit = () => {
    if (sized && !canvas.clientWidth) return;
    sized = true;
    const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
    r.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const draw = () => {
    if (!warm) return;
    if (sk) sk.root.rotation.y = turn + facing;
    r.render(s, camera);
  };
  /* o.toy: they hold that stuffed animal in both hands (toy/hold.js), here for the Wardrobe. */
  const posed = () => {
    const h = toy && H.still("two", wearing.toy);
    if (model) poseSoft(sk, h ? H.take({ ...stance }, h, sk.soft.build) : stance);
    else pose(sk, stance);
    if (h) toy.place(h);
  };
  const dress = (o, tried = false) => {
    wearing = o;
    if (model === undefined) return; // still being fetched: dressed as soon as it's here
    /* New hair is fetched first, and only the last one asked for is put on. */
    if (model && !tried && (!hasLook(o) || (o?.toy && !H))) return void Promise.all([looksReady(o), o?.toy ? import("../toy/hold.js").then((m) => (H = m), () => null) : null]).then(() => wearing === o && dress(o, true)).catch(() => {});
    if (sk) {
      s.remove(sk.root);
      // The new skater's shapes are kept for the next outfit; only its colours and joints are made again.
      sk.root.traverse((m) => { if (m.isInstancedMesh) m.dispose(); if (!m.isSkinnedMesh) m.geometry?.dispose(); m.material?.dispose?.(); m.skeleton?.dispose(); });
    }
    sk = model ? softSkater(model, o) : skater(o);
    toy = model && H?.isPlush(o?.toy) ? H.toyFor(sk, o.toy) : null;
    posed();
    s.add(sk.root);
    draw();
  };
  /* A moment of a skill: its joints, and which way it faces before the skater was turned by hand. */
  const show = (q) => {
    stance = q;
    facing = q.root?.ry || 0;
    if (!sk) return;
    posed();
    draw();
  };
  /* Moves the eye closer or back, and turns the skater to face it; at once with Reduce Motion. */
  let eye = { cam, look }, move = null, spinning = spin;
  const see = ({ cam: c, look: l }) => { camera.position.set(...c); camera.lookAt(...l); };
  const aim = (to) => {
    spinning = Boolean(to.spin);
    const near = to.ry + Math.round((turn - to.ry) / (2 * Math.PI)) * 2 * Math.PI, next = { cam: to.cam, look: to.look };
    if (reduce() || !sk) {
      [eye, turn, move] = [next, near, null];
      see(eye);
      draw();
    } else move = { from: eye, to: next, was: turn, ry: near, at: performance.now() };
  };
  const mid = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const tick = (now) => {
    if (!running) return;
    if (!document.hidden && canvas.clientWidth && (move || (spinning && !held))) { // not while its tab or sheet is closed
      if (move) {
        const t = Math.min(1, (now - move.at) / 650), k = 1 - (1 - t) ** 3;
        eye = { cam: mid(move.from.cam, move.to.cam, k), look: mid(move.from.look, move.to.look, k) };
        if (!held) turn = move.was + (move.ry - move.was) * k;
        see(eye);
        if (t === 1) move = null;
      } else turn += 0.006;
      draw();
    }
    requestAnimationFrame(tick);
  };

  if (drag) {
    canvas.addEventListener("pointerdown", (e) => { held = [e.clientX, turn]; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener("pointermove", (e) => {
      if (!held) return;
      turn = held[1] + (e.clientX - held[0]) * 0.012;
      draw();
    });
    for (const ev of ["pointerup", "pointercancel"]) canvas.addEventListener(ev, () => (held = null));
  }
  fit();
  const resized = () => { fit(); draw(); };
  addEventListener("resize", resized);
  loadModel().then(async (m) => {
    model = m;
    dress(wearing);
    await settle(r, s, camera);
    if (closed) return;
    warm = true;
    draw();
  });
  if (spin && !reduce()) {
    running = true;
    requestAnimationFrame(tick);
  }
  /* A browser keeps only a few 3-D pictures at once, so one that's done with is given back. */
  const close = () => {
    running = warm = false;
    closed = true;
    removeEventListener("resize", resized);
    r.dispose();
    r.forceContextLoss();
  };
  return { dress, draw, fit, show, close, aim };
}

/* Head and shoulders, for the ring on a profile. */
export function headView(canvas, outfit) {
  return skaterView(canvas, outfit, { cam: [0, 1.74, 1.45], look: [0, 1.7, 0], ry: 0.2, ice: false });
}
