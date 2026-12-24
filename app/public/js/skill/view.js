/* One skater on a small stage of ice, in an outfit (as drawn in design/outfit.html): the editor's turning skater, and the
   head and shoulders in a profile's ring. It turns slowly only when asked, and stands still with Reduce Motion. */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { skater, pose, POSES } from "./skater.js";
import { loadModel, softSkater, poseSoft } from "./soft.js";

const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function skaterView(canvas, outfit, { stance = POSES.stand, cam = [0, 1.0, 4.3], look = [0, 0.9, 0], spin = false, drag = false, ry = 0.5, ice = true } = {}) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const s = new THREE.Scene();
  s.add(new THREE.HemisphereLight(0xffffff, 0xaac0d6, 1.5));
  const key = new THREE.DirectionalLight(0xffffff, 1.7);
  key.position.set(2, 4, 3);
  s.add(key);
  if (ice) {
    const floor = new THREE.Mesh(new THREE.CircleGeometry(3, 48), new THREE.MeshStandardMaterial({ color: 0xeaf4fb, roughness: 0.3 }));
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);
  }
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
  camera.position.set(...cam);
  camera.lookAt(...look);
  let sk = null, turn = ry, facing = 0, held = null, running = false, model, wearing = outfit;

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
    if (sk) sk.root.rotation.y = turn + facing;
    r.render(s, camera);
  };
  const dress = (o) => {
    wearing = o;
    if (model === undefined) return; // still being fetched: dressed as soon as it's here
    if (sk) {
      s.remove(sk.root);
      // The new skater's shapes are kept for the next outfit; only its colours and joints are made again.
      sk.root.traverse((m) => { if (!m.isSkinnedMesh) m.geometry?.dispose(); m.material?.dispose?.(); m.skeleton?.dispose(); });
    }
    sk = model ? softSkater(model, o) : skater(o);
    if (model) poseSoft(sk, stance);
    else pose(sk, stance);
    s.add(sk.root);
    draw();
  };
  /* A moment of a skill: its joints, and which way it faces before the skater was turned by hand. */
  const show = (q) => {
    stance = q;
    facing = q.root?.ry || 0;
    if (!sk) return;
    if (model) poseSoft(sk, q);
    else pose(sk, q);
    draw();
  };
  const tick = () => {
    if (!running) return;
    if (!held && !document.hidden && canvas.clientWidth) { // not while its tab or sheet is closed
      turn += 0.006;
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
  loadModel().then((m) => { model = m; dress(wearing); });
  if (spin && !reduce()) {
    running = true;
    tick();
  }
  /* A browser keeps only a few 3-D pictures at once, so one that's done with is given back. */
  const close = () => {
    running = false;
    removeEventListener("resize", resized);
    r.dispose();
    r.forceContextLoss();
  };
  return { dress, draw, fit, show, close };
}

/* Head and shoulders, for the ring on a profile. */
export function headView(canvas, outfit) {
  return skaterView(canvas, outfit, { cam: [0, 1.74, 1.45], look: [0, 1.7, 0], ry: 0.2, ice: false });
}
