/* Skaters on a pond, and small portraits of friends (the owner's approved drawing, 2026-12-22, design/friends-pond-chat.jpg).
   A clear drawing surface over the pond's own picture (design/pond-new.jpg, 2026-12-24): each stands the way they picked, breathing
   and waving; with Reduce Motion they hold still. It rests while it's off the screen or the app is behind another. */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { quick, settle } from "../skill/quick.js";
import { loadModel, softSkater, poseSoft } from "../skill/soft.js";
import { looksReady, hasLook } from "../skill/looks.js";
import { skater, pose, POSES } from "../skill/skater.js";
import { poseOn, poseOf } from "../skill/poses.js";
import { headShot, STAND } from "../skill/heads.js";
import { CARDS } from "../skill/cards.js";
import { lids } from "../skill/lids.js";
import { LIGHT, shadow, lakeVeil } from "./lake.js";

const reduce = matchMedia("(prefers-reduced-motion: reduce)");

function lights(s) {
  s.add(new THREE.HemisphereLight(0xffffff, 0xaac0d6, 1.5));
  for (const [c, n, at] of [[0xffffff, 1.55, [2, 4, 3]], ["#ffe4d2", 0.45, [-0.7, 1.9, 4]]]) { // the second is warm, for the face (skill/view.js)
    const l = new THREE.DirectionalLight(c, n);
    l.position.set(...at);
    s.add(l);
  }
}
const make = (model, outfit) => (model ? softSkater(model, outfit) : skater(outfit));
const put = (model, sk, q) => (model ? poseSoft(sk, q) : pose(sk, q));
function drop(sk) {
  /* The model's shapes are kept for the next skater; only colours and joints were made for this one. */
  sk.root.traverse((m) => { if (m.isInstancedMesh) m.dispose(); if (!m.isSkinnedMesh) m.geometry?.dispose(); m.material?.dispose?.(); m.skeleton?.dispose(); });
}

/* The eyes the pond's two pictures were drawn with (design/new-look/pond3d.js), so a skater stands on their ice: in metres,
   the way the camera sees it. at: where you stand, and a friend beside you. */
export const PLATES = {
  page: { size: [786, 1300], fov: 36, eye: [0, 1.7, 12.6], look: [0, 2.12, 0], alone: [0.1, 5.6], you: [-0.62, 5.2], friend: [0.62, 5.7], giant: [0.93, 4.7], behind: [0, 3.3] },
  wide: { size: [2428, 800], fov: 18.5, eye: [-3.9, 1.5, 16.5], look: [-3.9, 1.66, 0], alone: [-1.35, 5.2], you: [-1.35, 5.2], friend: [0.35, 4.2], giant: [-0.12, 4.6], behind: [0.08, 2.6] },
};

/* people: [{ outfit, at: [x, z], stand, buddy }]: where each stands, the blade buddy beside them (buddy/models.js), and how (heads.js, STAND). They breathe, turn a little and wave, with a
   faint reflection in the ice; with Reduce Motion they hold still. The canvas can be any part of the picture (.pn-in, css/rink.css):
   it shows that part. outfit.toy: the stuffed animal they hold (toy/hold.js). Gives { dress(i, outfit), stand(i, id), pet(i, id),
   giant(id) }: the last sits a giant one on the ice, from a really big week of the club challenge. */
export function pondView(canvas, people, plate = PLATES.page) {
  const r = quick(new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }));
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  r.autoClear = false;
  const s = new THREE.Scene(), all = new THREE.Group();
  s.add(new THREE.HemisphereLight("#9fb0ff", "#3a43b0", 0.92), all);
  for (const [colour, n, at] of LIGHT) {
    const l = new THREE.DirectionalLight(colour, n);
    l.position.set(...at);
    s.add(l);
  }
  const camera = new THREE.PerspectiveCamera(plate.fov, plate.size[0] / plate.size[1], 0.3, 60);
  camera.position.set(...plate.eye);
  camera.lookAt(...plate.look);
  camera.updateMatrixWorld();
  const veil = lakeVeil();
  const on = people.map((p) => {
    const sh = shadow();
    sh.visible = false;
    s.add(sh);
    return { ...p, sk: null, sh, pet: null, psh: null, toy: null, lid: null };
  });
  /* A blade buddy: beside them, a little nearer you, on the side with room. */
  const pet = async (i, id) => {
    const p = on[i];
    if (!p || (p.buddy === id && p.pet) || (!id && !p.pet)) return void (p && (p.buddy = id));
    p.buddy = id;
    const m = id ? await import("../buddy/models.js").catch(() => null) : null;
    if (p.buddy !== id) return; // another one since
    if (p.pet) all.remove(p.pet);
    if (p.psh) s.remove(p.psh);
    p.pet = p.psh = null;
    if (m && Object.hasOwn(m.BUDDIES, id)) {
      const g = m.buddy(id), box = new THREE.Group(), two = on.length > 1, side = two ? (i ? 1 : -1) : -1, near = two && plate === PLATES.page; // on a phone, in front of the two of you: a little smaller, so even the widest two fit side by side
      const size = near ? 0.52 : 0.62;
      g.scale.setScalar(size);
      box.add(g);
      box.position.set(near ? side * 0.285 : p.at[0] + side * 0.62, 0, near ? 6.3 : p.at[1] + 0.42);
      box.rotation.y = -box.position.x * 0.09;
      p.pet = box;
      p.psh = shadow();
      p.psh.scale.multiplyScalar(size);
      p.psh.position.x = box.position.x;
      p.psh.position.z = box.position.z;
      all.add(box);
      s.add(p.psh);
    }
    if (model !== undefined) draw();
  };
  let model, warm = false, H = null, big = null, seen = true, running = false, last = 0, clock = 0;
  /* As tall as they are, sitting beside you, or behind the two of you. */
  const giant = async (id) => {
    const m = id ? await import("../toy/plush.js").catch(() => null) : null;
    if (big) (all.remove(big.g), s.remove(big.sh), m?.dropPlush(big.g));
    big = null;
    if (m?.isPlush(id)) {
      const g = m.plush(id, { fine: true }), sh = shadow(), [x, z] = on.length > 1 ? plate.behind : plate.giant;
      g.scale.setScalar(1.45);
      g.position.set(x, 0, z);
      g.rotation.y = on.length > 1 ? 0 : -0.22;
      sh.scale.multiplyScalar(1.7);
      sh.position.x = x;
      sh.position.z = z;
      big = { g, sh };
      all.add(g);
      s.add(sh);
    }
    if (model !== undefined) draw();
  };

  const place = (p, i) => {
    /* Buddies glide about softly on their one blade. */
    if (p.pet && !reduce.matches) {
      const t = clock + i * 2.3, g = p.pet.children[0];
      p.pet.rotation.z = Math.sin(t * 0.9) * 0.035;
      g.position.set(Math.sin(t * 0.45) * 0.05, 0, Math.cos(t * 0.45) * 0.04);
      g.rotation.y = Math.sin(t * 0.45) * 0.16;
      p.psh.position.x = p.pet.position.x + g.position.x;
    }
    if (!p.sk) return;
    const held = p.toy;
    const st = STAND[p.stand] || STAND.wave, t = reduce.matches ? 0 : clock + i * 1.7, q = { ...(st.card ? poseOn(CARDS[st.card], st.t).q : poseOf(st.pose)) };
    if (!reduce.matches) {
      const bend = (k, axis, by) => ((q[k] = [...(q[k] || [0, 0, 0])]), (q[k][axis] = (q[k][axis] || 0) + by));
      bend("torso", 0, Math.sin(t * 1.5) * 0.012);
      bend("head", 1, Math.sin(t * 0.55) * 0.09);
      /* The wave: a few beats, then a rest. */
      if (!held && (p.stand || "wave") === "wave" && t % 7 < 2.8) {
        const u = t % 7, much = Math.sin((u / 2.8) * Math.PI);
        bend("lfa", 2, Math.sin(u * 6.6) * 0.26 * much);
        bend("lhand", 2, Math.sin(u * 6.6 - 0.7) * 0.22 * much); // the hand a little behind the arm
      }
      if (!held && p.stand === "cheer") for (const k of ["lua", "rua"]) bend(k, 2, Math.sin(t * 2.2) * 0.07 * (k === "lua" ? 1 : -1));
    }
    if (held) {
      const id = p.outfit.toy, b = p.sk.soft.build, h = (p.stand || "wave") === "wave" ? H.around(q, t, id, b) : H.standing(q, p.stand, id, b);
      held.place(h, h.sway || 0);
      p.lid(h.shut);
    }
    put(model, p.sk, q);
    const [x, z] = p.at;
    p.sk.root.rotation.y = (st.ry || 0) - x * 0.07 + Math.sin(t / 2.4) * 0.1;
    p.sk.root.position.x = p.sh.position.x = x + (reduce.matches ? 0 : Math.sin(t / 3.1) * 0.035);
    p.sk.root.position.z = p.sh.position.z = z;
    p.sh.visible = true;
  };
  const show = (mirror) => {
    all.scale.y = mirror ? -1 : 1;
    for (const p of on) {
      p.sh.visible = !mirror && Boolean(p.sk);
      if (p.psh) p.psh.visible = !mirror;
    }
    if (big) big.sh.visible = !mirror;
    r.render(s, camera);
  };
  const draw = () => {
    if (!warm) return;
    on.forEach(place);
    r.clear();
    if (on.some((p) => p.sk)) {
      show(true);
      veil(r, camera, on[0].at[1]);
      r.clearDepth();
    }
    show(false);
  };
  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight, whole = canvas.parentElement;
    if (!w || !h) return;
    r.setSize(w, h, false);
    camera.setViewOffset(whole.clientWidth, whole.clientHeight, canvas.offsetLeft, canvas.offsetTop, w, h);
    draw();
  };
  const dress = (i, outfit, tried = false) => {
    const p = on[i];
    if (!p) return; // drawn for one, in a window made wide since: the next visit draws both
    p.outfit = outfit;
    if (model === undefined) return;
    if (model && outfit && !tried && (!hasLook(outfit) || (outfit.toy && !H))) return void Promise.all([looksReady(outfit), outfit.toy ? import("../toy/hold.js").then((m) => (H = m), () => null) : null]).then(() => p.outfit === outfit && dress(i, outfit, true)).catch(() => {});
    if (p.sk) {
      all.remove(p.sk.root);
      drop(p.sk);
    }
    /* No outfit: nobody there (yet). */
    p.sk = outfit === undefined ? null : make(model, outfit);
    p.toy = p.sk && model && H?.isPlush(outfit?.toy) ? H.toyFor(p.sk, outfit.toy) : null;
    p.lid = p.toy && lids(p.sk.root);
    if (p.sk) all.add(p.sk.root);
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
    settle(r, s, camera).then(() => {
      warm = true;
      draw();
      canvas.classList.add("is-in");
      decide();
    });
  });
  const stand = (i, id) => {
    if (on[i]) on[i].stand = id;
    if (model !== undefined) draw();
  };
  on.forEach((p, i) => p.buddy && pet(i, p.buddy));
  return { dress, stand, pet, giant };
}

/* Pictures of many skaters, drawn one after another by one surface (a phone allows only a few 3-D surfaces at once): head
   and shoulders, or the whole skater. list: [{ outfit }]; done(item, picture, good) as each is ready: good is false
   when the model, their hair or their face couldn't be fetched, so that picture is never kept. Pages ask faces.js, which keeps them. */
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
/* From the waist up, as they stand on their pond: the executive board on its steps of ice (design/our-board-2.jpg). */
for (const [id, p] of [["wave", STAND.wave.pose], ["hips", STAND.hips.pose], ["still", "stand"]]) SHOTS[`up-${id}`] = { w: 330, h: 330, eye: [0, 1.42, 2.72], look: 1.37, turn: 0.12, pose: poseOf(p) };
let booth = null;
export async function drawFaces(list, how, done) {
  if (!list.length) return;
  const coming = list.map((x) => looksReady(x.outfit)), model = await loadModel();
  if (!booth) {
    const r = quick(new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }));
    const s = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
    lights(s);
    booth = { r, s, camera, kept: new Map(), last: null };
  }
  const { r, s, camera, kept } = booth;
  for (const [i, { outfit }] of list.entries()) {
    const key = how + JSON.stringify(outfit), shot = SHOTS[how] || headOf(outfit, how === "big" ? 420 : 200);
    let pic = kept.get(key), good = true;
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
      /* The one before goes only now: with nobody left, the chip would forget how to draw them and start over each time. */
      if (booth.last) drop(booth.last);
      booth.last = sk;
      pic = document.createElement("canvas");
      pic.width = shot.w;
      pic.height = shot.h;
      pic.getContext("2d").drawImage(r.domElement, 0, 0);
      good = Boolean(model) && hasLook(outfit);
      if (good) kept.set(key, pic);
      await new Promise((done) => setTimeout(done)); // a long list never holds up a tap
    }
    done(list[i], pic, good);
  }
}
