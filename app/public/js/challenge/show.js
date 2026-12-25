/* The scene behind the club challenge's end (challenge/ends.js; design/club-challenge.jpg): your skater on the pond at night, arms up as
   one stuffed animal lands on the ice for each who skated; then up close, lifting theirs and hugging it; or beside a giant one that
   drops in, which they lean into. Everything is worked out from the time alone. A clear drawing surface over the pond's own picture
   (css/challenge.css, .ch-scene), so it's seen through the eye that picture was drawn with. */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { loadModel, softSkater, poseSoft } from "../skill/soft.js";
import { looksReady } from "../skill/looks.js";
import { poseOf } from "../skill/poses.js";
import { STAND } from "../skill/heads.js";
import { lids } from "../skill/lids.js";
import { PLATES } from "../pond/figures.js";
import { LIGHT, shadow, lakeVeil } from "../pond/lake.js";
import { plush, crowd, dropPlush } from "../toy/plush.js";
import { TALL, HOLDS, holdAt, fitted, take, arms, toyFor } from "../toy/hold.js";

const mix = (a, b, t) => a + (b - a) * t, cl = (t) => Math.min(1, Math.max(0, t)), ease = (t) => ((t = cl(t)), t * t * (3 - 2 * t)), rnd = (i, k = 0) => { const x = Math.sin(i * 127.1 + k * 311.7 + 31.7) * 43758.5453; return x - Math.floor(x); };
const G = 9.8;
export const MOST = 28; // on the ice at once
/* Where each one lands: the nine nearest as drawn (two of them on their backs), the rest further out behind the skater. [x, z, turn] */
const NEAR = [[-1.02, 6.5, 0.5], [-0.98, 5.0, 0.4], [0.98, 6.3, -0.5], [1.22, 4.9, -0.3], [-0.4, 7.1, 0.2], [0.42, 6.9, -0.2], [-1.6, 4.0, 0.6], [0.62, 3.6, 0], [-0.55, 3.3, 0.1]], BACKS = { 2: 0.5, 6: -0.4 };
export function landings(many) {
  const out = NEAR.slice(0, many);
  for (let i = 0; out.length < many && i < 900; i++) {
    const z = mix(4.6, -0.8, (out.length - 9 + rnd(i)) / Math.max(4, many - 9)), x = (rnd(i, 1) - 0.5) * (12.6 - z) * 0.4;
    if (out.every(([a, b]) => Math.hypot(a - x, (b - z) * 0.8) > 0.44) && Math.hypot(x, z - 5.2) > 0.6) out.push([x, z, -x * 0.3 + (rnd(i, 2) - 0.5) * 0.5]);
  }
  return out;
}
/* When each lands: a few, then many, then the last. */
export const lands = (i, many) => 1.1 + ((i * 7) % many) / Math.max(1, many - 1) * 2.7 + 0.25 * rnd(i, 5);

export async function stage(canvas, { outfit, wide = false, many = 9, still }) {
  const [model] = await Promise.all([loadModel(), looksReady(outfit)]);
  if (!model) throw new Error("no model");
  const plate = wide ? PLATES.wide : PLATES.page, n = Math.max(3, Math.min(MOST, many)), r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  r.autoClear = false;
  r.setClearColor(0, 0);
  const s = new THREE.Scene(), all = new THREE.Group(), flat = new THREE.Group();
  /* In the wide picture everything happens in its middle. */
  all.position.x = flat.position.x = wide ? plate.eye[0] : 0;
  s.add(new THREE.HemisphereLight("#b9c4ff", "#4a53b8", 1.15), all, flat);
  for (const [c, k, at] of LIGHT) {
    const l = new THREE.DirectionalLight(c, k * 1.12);
    l.position.set(...at);
    s.add(l);
  }
  const cam = new THREE.PerspectiveCamera(plate.fov, plate.size[0] / plate.size[1], 0.3, 60), veil = lakeVeil();
  cam.position.set(...plate.eye);
  cam.lookAt(...plate.look);
  cam.updateMatrixWorld();
  const sk = softSkater(model, outfit), lid = lids(sk.root), under = shadow(), spots = landings(n), m4 = new THREE.Matrix4(), box = new THREE.Object3D(), toy3 = new THREE.Object3D();
  all.add(sk.root);
  flat.add(under);
  box.add(toy3);
  toy3.scale.setScalar(TALL);
  toy3.position.y = -0.45 * TALL;
  let name = "", id = "", t = 0, held = null, big = null, lot = null, spotted = [], running = false, last = 0, over = false, slow = 0, plainer = 0;

  /* One of the many at a moment: falling and tumbling, a hop as it lands, and then where it lies. */
  const fall = (i, time, gone) => {
    const [x, z, turn] = spots[i], T = lands(i, n), back = BACKS[i], d = T - time, lie = back == null ? [0, turn, 0] : [-1.22, 0, back], out = Math.sign(x || 1) * (0.5 + rnd(i, 3));
    let y = 0, spin = 0, dx = 0;
    if (d > 0) (y = 1.1 * d * d + 1.2 * d), (spin = d), (dx = out * 0.34 * d); // softly, as something thrown from high up seems to
    else if (-d < 0.42) y = 0.17 * Math.sin((Math.PI * -d) / 0.42);
    const w = [(rnd(i, 6) - 0.4) * 2.6, (rnd(i, 7) - 0.5) * 2.4, (rnd(i, 8) - 0.5) * 3.4], flatDown = back == null ? 0 : 0.17 * TALL * (1 - cl(spin * 3));
    box.position.set(x + dx, y + 0.45 * TALL - flatDown, z);
    box.rotation.set(lie[0] + w[0] * spin, lie[1] + w[1] * spin, lie[2] + w[2] * spin);
    /* It gives a little as it lands. */
    const give = d <= 0 ? 0.16 * Math.exp(d * 9) * Math.cos(d * 22) : 0;
    box.scale.set(1 + give * 0.5, 1 - give, 1 + give * 0.5);
    if (gone || y > 7) box.scale.setScalar(0);
    box.updateMatrixWorld(true);
    m4.copy(toy3.matrixWorld);
    lot.put(i, m4);
    const sh = spotted[i];
    sh.position.x = box.position.x;
    sh.position.z = z;
    sh.scale.setScalar(gone ? 0.001 : (0.62 * TALL * 1.4) / (1 + y * 1.4));
  };
  /* The rest of the animals make room for the hug, up close. */
  const ROOM = ([x, z]) => z > 4.4 || Math.abs(x) < 0.34;

  const place = (time) => {
    const q = poseOf(name === "toss" ? { from: "stand", ...STAND.cheer.pose } : { from: "stand", head: [-0.03, 0, 0] }), sway = Math.sin(time * 1.5);
    let at = [0, 5.2], ry = Math.sin(time / 2.2) * 0.07, shut = 0, hold = null;
    if (name === "toss") {
      const up = ease(time / 0.6), look = 1 - ease((time - 3.2) / 0.9);
      for (const k of ["lua", "rua"]) q[k] = [q[k][0], q[k][1], q[k][2] * mix(0.35, 1, up) + Math.sin(time * 3.1) * 0.07 * (k === "lua" ? 1 : -1)];
      q.head = [q.head[0] - 0.1 * look, Math.sin(time * 1.3) * 0.16, 0];
    } else if (name === "hug") {
      /* Up to you with it, up in the air once, and into a hug. */
      at = [0, mix(5.6, 7.3, ease(time / 1.6))];
      hold = fitted(holdAt([[0, "two"], [0.7, "up"], [2.5, "hug"]], time, 1.15), id);
      const hug = ease((time - 2.7) / 1);
      arms(q);
      q.laugh = [1 - hug];
      hold.head = [hold.head[0], hold.head[1], hold.head[2] + sway * 0.04 * hug];
      q.torso = [0, 0, sway * 0.045 * hug];
      shut = hold.shut;
      ry *= 0.6;
    } else {
      const drop = ease((time - 0.95) / 0.7), squeeze = name === "squeeze" ? ease(time / 1.1) : 0;
      at = [mix(-0.42, -0.3, squeeze), mix(5.3, 5.42, squeeze)];
      arms(q, name === "giant" ? drop : 1 - squeeze, Math.sin(time * 4.2) * 0.16 * (1 - squeeze));
      /* A hand on its shoulder, then both arms round it. */
      hold = { ...HOLDS.one, l: [0.42, mix(0.4, 0.36, squeeze), mix(0.27, 0.3, squeeze)], lw: name === "giant" ? drop : 1, el: [0.5, -1, -0.4], head: [mix(0, 0.1, squeeze), mix(0.1, 0.22, squeeze), mix(-0.12, -0.3, squeeze)], chest: [0, 0, 0], r: [0.3, 0.12, 0.34], rw: squeeze, er: [-0.5, -1, 0.5] };
      q.laugh = [1 - squeeze];
      q.torso = [0, mix(0, 0.34, squeeze), mix(0, -0.13, squeeze) + sway * 0.02 * squeeze];
      shut = squeeze;
      ry = mix(ry * 0.6, 0.22, squeeze);
    }
    if (hold) take(q, hold, sk.soft.build);
    q.root = { ...(q.root || {}), ry };
    poseSoft(sk, q);
    lid(shut);
    sk.root.position.x = under.position.x = at[0];
    sk.root.position.z = under.position.z = at[1];
    if (held) (held.g.visible = name === "hug"), name === "hug" && held.place(hold, sway * 0.03);
    if (lot) {
      lot.g.visible = name === "toss" || name === "hug";
      for (let i = 0; i < n; i++) (spotted[i].visible = lot.g.visible), lot.g.visible && fall(i, name === "toss" ? time : 99, name === "hug" && ROOM(spots[i]));
    }
    if (big) {
      /* It drops, squashes, and sits. */
      const on = name === "giant" || name === "squeeze", T = 0.75, d = name === "giant" ? T - time : -9, y = d > 0 ? 0.5 * G * d * d + d : 0, give = d <= 0 ? 0.2 * Math.exp(d * 5) * Math.cos(d * 15) : 0, lean = name === "squeeze" ? 0.05 * ease(time) : 0;
      big.g.visible = big.sh.visible = on;
      big.g.position.set(0.32, y, 5.5);
      big.g.scale.set(1.55 * (1 + give * 0.5), 1.55 * (1 - give), 1.55 * (1 + give * 0.5));
      big.g.rotation.set(0, -0.16, lean + sway * 0.012);
      big.sh.scale.setScalar(1.9 / (1 + y * 0.5));
    }
    return at[1];
  };
  const draw = () => {
    if (over || !name) return;
    const z = place(t);
    r.clear();
    flat.visible = false;
    all.scale.y = -1;
    lot?.thin(true);
    r.render(s, cam);
    veil(r, cam, z);
    r.clearDepth();
    flat.visible = true;
    all.scale.y = 1;
    lot?.thin(plainer > 1);
    r.render(s, cam);
  };
  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || over) return;
    r.setSize(w, h, false);
    draw();
  };
  const tick = (now) => {
    if (!running) return;
    if (now - last > 30) {
      const took = now - last;
      t += Math.min(0.08, took / 1000);
      last = now;
      /* Under 14 pictures a second over twelve of them, a phone draws it coarser, and then with less fur. */
      slow += took > 70 ? 1 : -1;
      slow = Math.max(0, slow);
      if (slow > 12 && plainer < 2) {
        slow = 0;
        plainer += 1;
        r.setPixelRatio(1);
        fit();
      }
      draw();
    }
    /* A minute on, it holds still, so a phone left open doesn't work all night. */
    if (t < 60) requestAnimationFrame(tick);
    else running = false;
  };
  /* The moment each still picture shows: some in the air and some down; the hug; both arms round the giant one. */
  const REST = { toss: 1.9, hug: 6, giant: 4, squeeze: 4 };
  const run = (go) => {
    if (go && !running && name && !over) {
      running = true;
      last = performance.now();
      requestAnimationFrame(tick);
    } else if (!go) {
      running = false;
      if (still()) (t = REST[name] || 0), draw();
    }
  };
  return {
    step(to, e) {
      if (over || to === name) return;
      if (e.toy !== id) {
        id = e.toy;
        for (const g of [lot?.g, big?.g]) g && (all.remove(g), dropPlush(g));
        for (const x of [...spotted, big?.sh]) x && flat.remove(x);
        if (held) held.g.removeFromParent();
        lot = big = held = null;
        spotted = [];
      }
      if ((to === "toss" || to === "hug") && !lot) {
        lot = crowd(id, n);
        all.add(lot.g);
        spotted = spots.map(() => shadow());
        flat.add(...spotted);
        held = toyFor(sk, id);
      }
      if ((to === "giant" || to === "squeeze") && !big) {
        big = { g: plush(id, { fine: true }), sh: shadow() };
        big.sh.position.x = 0.32;
        big.sh.position.z = 5.5;
        all.add(big.g);
        flat.add(big.sh);
      }
      name = to;
      t = still() ? REST[to] : 0;
      fit();
      run(!still() && document.visibilityState === "visible");
    },
    fit,
    run,
    at: (time) => ((running = false), (t = time), draw()), // for looking at one moment (design/)
    stop() {
      over = true;
      running = false;
      for (const g of [lot?.g, big?.g]) g && dropPlush(g);
      sk.root.traverse((m) => { if (m.isInstancedMesh) m.dispose(); if (!m.isSkinnedMesh) m.geometry?.dispose(); m.material?.dispose?.(); m.skeleton?.dispose(); });
      r.dispose();
      r.forceContextLoss();
    },
  };
}
