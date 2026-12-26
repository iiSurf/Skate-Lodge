/* The rink map's picture: our own small Puget Sound at night in 3-D, each rink lit where it really is (design/
   rink-map-night.jpg, the owner's yes 2026-12-24). It draws rinks only. Who is where is put over it by the page
   (view.js), from what the database sent. Drag to look round, pinch or scroll to come closer. It's drawn only while
   something moves, so it rests the battery; with Reduce Motion nothing moves by itself. */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { quick } from "../skill/quick.js";
import { GRID, spot, bend, hash, noise, fbm, ss, standing, unpack, heightAt } from "./ground.js";
import { glowTex, glow, beam, round, band, sky, drop } from "./shapes.js";

const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
let coming = null;
export const ground = () => (coming ||= fetch("/models/sound.bin", { signal: AbortSignal.timeout(12000) })
  .then(async (r) => {
    if (!r.ok) throw new Error(String(r.status));
    const b = await r.arrayBuffer(), h = new Uint8Array(b);
    return unpack(h[0] === 0x1f && h[1] === 0x8b ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer() : b);
  })
  .catch((e) => { coming = null; throw e; }));

function land({ heights, trees, lights }) {
  const G = new THREE.Group(), across = GRID.NX + 1, n = GRID.NX * GRID.NZ * 2, pos = new Float32Array(n * 9), col = new Float32Array(n * 9);
  const t = new THREE.Color(), [snow, wood, shore, rock, peak] = ["#aebcf5", "#4a62b4", "#8fb0ff", "#3c4a96", "#e6ecff"].map((c) => new THREE.Color(c));
  const xz = Array.from(heights, (_, i) => spot(i));
  let o = 0;
  const tri = (a, b, c) => {
    const [p, q, s] = [a, b, c].map((i) => [xz[i][0], heights[i], xz[i][1]]), at = o * 9;
    [p, q, s].forEach((v, i) => pos.set([v[0], v[1] + bend(v[2]), v[2]], at + i * 3));
    /* How flat it lies: the up part of the direction it faces. */
    const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = s[0] - p[0], vy = s[1] - p[1], vz = s[2] - p[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, up = Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1);
    const [x, z] = xz[a], y = (p[1] + q[1] + s[1]) / 3, w = ss(0.42, 0.62, fbm(x * 0.22 + 9, z * 0.22)) * ss(0.7, 1.3, y) * (1 - ss(5, 9, y));
    t.copy(snow).lerp(wood, w * 0.85);
    if (y < 0.45) t.copy(shore);
    if (up < 0.72) t.lerp(rock, 0.6);
    if (y > 9) t.lerp(peak, 0.6);
    t.offsetHSL(0, 0, (hash(o, 7) - 0.5) * 0.035);
    for (let j = 0; j < 3; j++) t.toArray(col, at + j * 3);
    o++;
  };
  for (let r = 0; r < GRID.NZ; r++) for (let c = 0; c < GRID.NX; c++) {
    const i = r * across + c;
    tri(i, i + across, i + 1);
    tri(i + across, i + across + 1, i + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  G.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true })));

  const w = new THREE.PlaneGeometry(400, 400, 1, 160);
  w.rotateX(-Math.PI / 2);
  const wp = w.attributes.position;
  for (let i = 0; i < wp.count; i++) wp.setY(i, bend(wp.getZ(i)));
  w.computeVertexNormals();
  const sea = new THREE.Mesh(w, new THREE.MeshStandardMaterial({ color: "#0d2480", roughness: 0.3, metalness: 0.3, emissive: "#0a1f7a", emissiveIntensity: 0.55 }));
  sea.position.y = 0.12;
  G.add(sea);

  const M = new THREE.Matrix4(), part = (r, h, y, more) => new THREE.InstancedMesh(new THREE.ConeGeometry(r, h, 6).translate(0, y, 0), new THREE.MeshStandardMaterial({ roughness: 1, ...more }), trees.length);
  const tree = part(0.62, 2.1, 1, { color: "#1f4a72", flatShading: true }), cap = part(0.36, 0.95, 1.65, { color: "#cdd9ff" });
  trees.forEach(([x, y, z, k], i) => {
    M.makeScale(k, k, k).setPosition(x, y - 0.15, z);
    tree.setMatrixAt(i, M);
    cap.setMatrixAt(i, M);
  });
  const lg = new THREE.BufferGeometry();
  lg.setAttribute("position", new THREE.Float32BufferAttribute(lights.flat(), 3));
  G.add(tree, cap, new THREE.Points(lg, new THREE.PointsMaterial({ map: glowTex, color: "#ffb84d", size: 2.5, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  return G;
}

/* The ferries, crossing slowly while the picture moves. */
const BOATS = [[-12, -6.1, 1], [-13.2, -36.1, -1], [-10.2, 14.4, 1]];
function boat([x, z, dir]) {
  const g = new THREE.Group(), up = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.5, 0.6), new THREE.MeshBasicMaterial({ color: "#ffe3a3" }));
  const wake = new THREE.Mesh(new THREE.PlaneGeometry(6, 0.5), new THREE.MeshBasicMaterial({ color: "#bcd6ff", transparent: true, opacity: 0.4 }));
  up.position.y = 0.5;
  wake.rotation.x = -Math.PI / 2;
  wake.position.set(-4 * dir, -0.18, 0);
  g.add(new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.55, 0.8), new THREE.MeshStandardMaterial({ color: "#fff" })), up, glow("#ffd48a", 5, 0.7), wake);
  g.position.set(x, 0.4, z);
  return g;
}
function rinkOf(color, p, y) {
  const g = new THREE.Group(), W = 9.2, H = 4.9, q = 2, col = new THREE.Color(color), flat = (m, up) => {
    m.rotation.x = -Math.PI / 2;
    m.position.y = up;
    g.add(m);
    return m;
  }, plain = (c) => new THREE.MeshBasicMaterial({ color: c });
  flat(new THREE.Mesh(new THREE.ExtrudeGeometry(round(W + 1.5, H + 1.5, q + 0.75), { depth: 0.55, bevelEnabled: true, bevelSize: 0.35, bevelThickness: 0.25, bevelSegments: 3 }), new THREE.MeshStandardMaterial({ color: "#eef4ff", roughness: 0.9 })), -0.2);
  flat(new THREE.Mesh(new THREE.ShapeGeometry(round(W, H, q), 14), plain(new THREE.Color("#f4fbff").lerp(col, 0.22))), 0.86);
  flat(new THREE.Mesh(new THREE.ExtrudeGeometry(band(W, H, q, 0.25, 0, 14), { depth: 0.62, bevelEnabled: false, curveSegments: 14 }), plain(col)), 0.72);
  for (const [x, c] of [[0, "#ff7b8f"], [-1.7, "#6f9bff"], [1.7, "#6f9bff"]]) flat(new THREE.Mesh(new THREE.PlaneGeometry(0.13, H), plain(c)), 0.885).position.x = x;
  flat(new THREE.Mesh(new THREE.RingGeometry(0.78, 0.92, 28), plain("#6f9bff")), 0.89);
  const h = glow(color, 19, 0.38), lit = new THREE.Group();
  h.position.y = 1.2;
  for (const [w, o] of [[9, 0.34], [4.5, 0.3]]) {
    const b = beam(color, w, 24, o);
    b.position.y = 1;
    lit.add(b);
  }
  lit.visible = false;
  g.add(h, lit);
  g.position.set(p[0], Math.max(0.3, y) + 0.15 + bend(p[1]), p[1]);
  g.rotation.y = (hash(p[0], 3) - 0.5) * 0.7;
  g.userData = { halo: h, lit };
  return g;
}
function aurora() {
  const u = document.createElement("canvas"), g = u.getContext("2d");
  u.width = 1024;
  u.height = 256;
  for (let x = 0; x < 1024; x++) {
    const c0 = 200 + Math.sin(x * 0.0085) * 26 + Math.sin(x * 0.021 + 1) * 9, len = 140 + 30 * Math.sin(x * 0.006 + 2) + 10 * Math.sin(x * 0.19) + 14 * noise(x * 0.07, 3);
    const k = Math.sin((x / 1023) * Math.PI) ** 0.8 * (0.55 + 0.2 * Math.sin(x * 0.021) + 0.25 * noise(x * 0.09, 8)), q = g.createLinearGradient(0, c0, 0, c0 - len);
    for (const [a, c] of [[0, "rgba(94,224,193,0)"], [0.12, `rgba(94,240,193,${0.75 * k})`], [0.5, `rgba(120,150,255,${0.36 * k})`], [1, "rgba(177,120,255,0)"]]) q.addColorStop(a, c);
    g.fillStyle = q;
    g.fillRect(x, c0 - len, 1, len);
  }
  return new THREE.Mesh(new THREE.PlaneGeometry(1, 0.25), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(u), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
}

/* Where the eye stands: a phone held upright, and a wide window. */
const TALL = { fov: 43, cam: [2, 96, 94], look: [2, -2, -20], north: [230, -14] }, WIDE = { fov: 34, cam: [3, 72, 98], look: [3, -2, -10], north: [300, -10] };
const MOST = { x: [-34, 36], z: [-24, 60], k: [0.5, 1.35] }, keep = (v, [a, b]) => Math.max(a, Math.min(b, v));

/* rinks: [{ id, lat, lng, color }]. onMove(places, moving) is called with where each rink is on the picture, in CSS pixels:
   Map(id -> { x, y, top }). Gives { light(ids), go(id), fly(id, at), back(), fit(), close() }. */
export async function soundView(canvas, rinks, { onMove, start = null } = {}) {
  const data = await ground(), r = quick(new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }));
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(43, 1, 1, 600), stand = standing(rinks), places = new Map(), sheet = aurora();
  s.background = sky([[0, "#04061c"], [0.08, "#0a1040"], [0.2, "#1c2b84"], [0.34, "#3550c4"], [1, "#3550c4"]]);
  s.fog = new THREE.Fog("#1d2b86", 118, 235);
  s.add(new THREE.HemisphereLight("#8fa2ff", "#131a58", 0.78));
  for (const [c, n, p] of [["#cfdcff", 1.45, [-40, 60, -10]], ["#9a5cff", 1, [60, 20, 20]]]) {
    const l = new THREE.DirectionalLight(c, n);
    l.position.set(...p);
    s.add(l);
  }
  const boats = BOATS.map(boat), on = new Map();
  s.add(land(data), sheet, ...boats);
  for (const k of rinks) {
    const p = stand.get(k.id);
    if (!p) continue;
    const g = rinkOf(k.color, p, heightAt(data.heights, p[0], p[1]));
    on.set(k.id, g);
    s.add(g);
  }

  /* x and z: how far the eye has been moved; k: how close (1 is as drawn); near: 0 is the map, 1 is right over a rink. */
  const eye = { x: 0, z: 0, k: 1, near: 0 }, V = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3();
  let shape = TALL, w = 1, h = 1, over = null, move = null, slide = null, waiting = false, shut = false, t0 = performance.now();
  if (start && stand.has(start)) Object.assign(eye, centred(start));
  function centred(id) {
    const p = stand.get(id);
    return { x: keep(p[0] - shape.look[0], MOST.x), z: keep(p[1] - shape.look[2] - 8, MOST.z) };
  }
  const see = () => {
    const L = shape.look, C = shape.cam;
    A.set(L[0] + (C[0] - L[0]) * eye.k + eye.x, L[1] + (C[1] - L[1]) * eye.k, L[2] + (C[2] - L[2]) * eye.k + eye.z);
    B.set(L[0] + eye.x, L[1], L[2] + eye.z);
    if (eye.near && over) {
      const q = over.position;
      A.lerp(V.set(q.x, q.y + 5, q.z + 12), eye.near);
      B.lerp(V.set(q.x, q.y + 1.5, q.z), eye.near);
    }
    cam.position.copy(A);
    cam.lookAt(B);
    sheet.scale.set(shape.north[0], shape.north[0], 1);
    sheet.position.set(6 + eye.x, shape.north[1], -120 + eye.z * 0.35);
    cam.updateMatrixWorld();
  };
  const draw = (moving = false) => {
    see();
    r.render(s, cam);
    for (const [id, g] of on) {
      V.copy(g.position).project(cam);
      const y = ((1 - V.y) / 2) * h, x = ((V.x + 1) / 2) * w;
      V.copy(g.position);
      V.z += 3.6;
      const low = ((1 - V.project(cam).y) / 2) * h;
      V.copy(g.position);
      V.x += 5;
      places.set(id, { x, y, low, half: Math.abs(((V.project(cam).x + 1) / 2) * w - x) });
    }
    onMove?.(places, moving);
  };
  const ask = () => {
    if (waiting || shut) return;
    waiting = true;
    requestAnimationFrame(step);
  };
  const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
  function step(now) {
    waiting = false;
    if (shut) return;
    if (move) {
      const t = Math.min(1, (now - move.at) / move.ms), k = ease(t);
      for (const i of Object.keys(move.to)) eye[i] = move.from[i] + (move.to[i] - move.from[i]) * k;
      if (t >= 1) {
        const done = move.done;
        move = null;
        done?.();
      }
    } else if (slide) {
      eye.x = keep(eye.x + slide.x, MOST.x);
      eye.z = keep(eye.z + slide.z, MOST.z);
      slide.x *= 0.88;
      slide.z *= 0.88;
      if (Math.hypot(slide.x, slide.z) < 0.02) slide = null;
    }
    boats.forEach((b, i) => (b.position.x = BOATS[i][0] + Math.sin((now - t0) / 9000 + i) * 1.6 * BOATS[i][2]));
    draw(Boolean(move || slide || held.size));
    if (move || slide) ask();
  }
  /* To a place, smoothly; at once with Reduce Motion. */
  const glide = (to, ms = 700) => new Promise((done) => {
    slide = null;
    if (reduce() || document.hidden) {
      move = null;
      Object.assign(eye, to);
      draw();
      return done();
    }
    move?.done?.();
    move = { from: { ...eye }, to, at: performance.now(), ms, done };
    ask();
  });

  /* ---------- by hand ---------- */
  const held = new Map();
  let was = null, moved = 0;
  const perPx = () => (2 * Math.tan((cam.fov * Math.PI) / 360) * cam.position.distanceTo(B)) / h;
  const zoom = (k) => { eye.k = keep(eye.k * k, MOST.k); ask(); };
  const middle = () => {
    const p = [...held.values()];
    return { x: p.reduce((n, q) => n + q.x, 0) / p.length, y: p.reduce((n, q) => n + q.y, 0) / p.length, d: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 };
  };
  const box = canvas.parentElement;
  const down = (e) => {
    if (eye.near || e.button > 0 || e.target.closest("[data-still]")) return;
    held.set(e.pointerId, { x: e.clientX, y: e.clientY });
    was = middle();
    if (held.size === 1) moved = 0;
    move?.done?.();
    move = slide = null;
  };
  const drag = (e) => {
    if (!held.has(e.pointerId)) return;
    held.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const now = middle(), dx = now.x - was.x, dy = now.y - was.y, u = perPx();
    moved += Math.hypot(dx, dy);
    if (moved > 7 && !box.hasPointerCapture(e.pointerId)) box.setPointerCapture(e.pointerId);
    const by = { x: -dx * u, z: -dy * u * 1.35 };
    eye.x = keep(eye.x + by.x, MOST.x);
    eye.z = keep(eye.z + by.z, MOST.z);
    if (was.d && now.d) eye.k = keep(eye.k * (was.d / now.d), MOST.k);
    slide = reduce() ? null : by;
    was = now;
    slideAt = performance.now();
    ask();
  };
  let slideAt = 0;
  const up = (e) => {
    if (!held.delete(e.pointerId)) return;
    if (held.size) was = middle();
    else if (moved < 8 || performance.now() - slideAt > 60) slide = null;
    ask();
  };
  /* A tap that ended a drag isn't a tap on the rink under it. */
  const tap = (e) => {
    if (moved <= 7) return;
    moved = 0;
    e.preventDefault();
    e.stopPropagation();
  };
  const wheel = (e) => {
    if (eye.near || e.target.closest("[data-still]")) return;
    e.preventDefault();
    zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022));
  };
  box.addEventListener("pointerdown", down);
  box.addEventListener("pointermove", drag);
  for (const n of ["pointerup", "pointercancel"]) box.addEventListener(n, up);
  box.addEventListener("click", tap, true);
  box.addEventListener("wheel", wheel, { passive: false });

  /* A phone can take the picture's memory back while the page is away; it's drawn again when that's given back. */
  canvas.addEventListener("webglcontextrestored", () => setTimeout(ask));

  const fit = () => {
    const nw = canvas.clientWidth, nh = canvas.clientHeight;
    if (!nw || !nh || shut) return;
    [w, h] = [nw, nh];
    shape = w > h * 1.05 ? WIDE : TALL;
    r.setSize(w, h, false);
    cam.aspect = w / h;
    cam.fov = shape.fov;
    cam.updateProjectionMatrix();
    draw();
  };
  const watch = new ResizeObserver(fit);
  watch.observe(canvas);
  fit();
  if (!reduce()) {
    eye.k = 1.22;
    glide({ k: 1 }, 1300);
  }
  return {
    light(ids) {
      for (const [id, g] of on) {
        const yes = ids.has(id);
        g.userData.lit.visible = yes;
        g.userData.halo.scale.set(yes ? 26 : 19, yes ? 20.8 : 15.2, 1);
        g.userData.halo.material.opacity = yes ? 0.55 : 0.38;
      }
      ask();
    },
    /* Brings a rink to the middle: chosen from the keyboard, or beside the card on a computer. */
    go: (id, by = 0) => (stand.has(id) && !eye.near ? glide({ x: keep(centred(id).x + by, MOST.x), z: centred(id).z }) : Promise.resolve()),
    fly(id) {
      if (!on.has(id)) return Promise.resolve();
      over = on.get(id);
      return glide({ near: 1 }, 950);
    },
    back: () => glide({ near: 0 }, 800),
    zoom,
    near: () => eye.near > 0,
    close() {
      shut = true;
      watch.disconnect();
      drop(s);
      r.dispose();
      r.forceContextLoss();
    },
  };
}
