/* One rink up close: its ice and boards in its own color, and the friends who are on it, each in their own clothes, doing
   what they said they're working on (design/rink-map-night.jpg). It draws only the people it's given, which are the ones
   the database let this skater see. Skaters sway gently; with Reduce Motion they hold still. */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { quick } from "../skill/quick.js";
import { loadModel, softSkater, poseSoft } from "../skill/soft.js";
import { looksReady } from "../skill/looks.js";
import { poseOn, poseOf } from "../skill/poses.js";
import { CARDS } from "../skill/cards.js";
import { hash } from "./ground.js";
import { glowTex, beam, round, band, sky, drop } from "./shapes.js";

const reduce = matchMedia("(prefers-reduced-motion: reduce)");
/* What each status looks like: a moment of a skill, which way they face, and how high their name goes. */
const DOING = {
  skating: { card: "basic-3.fwd-stroking", t: 0.55, ry: 0.7, top: 2.08 },
  together: { card: "basic-6.fwd-spiral", t: 0.55, ry: 0.9, top: 1.75 },
  coach: { pose: "stand", ry: 0.3, top: 2.08 },
  jumps: { card: "pre-free-skate.waltz-jump", t: 0.5, ry: 0.5, top: 2.5 },
  spins: { card: "pre-free-skate.one-foot-upright-spin", t: 0.6, ry: 0.4, top: 2.1, turns: true },
  skills: { card: "basic-5.fo-three-turn", t: 0.3, ry: 0.7, top: 2.08 },
  program: { pose: "layback", ry: 1.1, top: 1.95 },
  quiet: { card: "basic-4.fwd-crossovers", t: 0.45, ry: 0.9, top: 2.05 },
};
const YOU = { pose: "glideL", ry: -0.25, top: 2.12 };
const SPOTS = [[4, -2, 1], [-4.1, -2.6, 1], [0.6, -5.4, 1], [-2.3, 0.4, -1], [3.3, 1.6, -1]], BIG = 2.7;

/* people: [{ id, outfit, status, you }]. onPlace(Map(id -> { x, y })) says where each name goes. */
export function iceView(canvas, { color, onPlace }) {
  const r = quick(new THREE.WebGLRenderer({ canvas, antialias: true }));
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(37, 1, 0.5, 300), W = 30, H = 22, q = 7, col = new THREE.Color(color);
  s.background = sky([[0, "#05071f"], [0.35, "#141c5e"], [0.62, "#2b2f8f"], [1, "#1a1f63"]]);
  s.add(new THREE.HemisphereLight("#c4d2ff", "#3a3f9c", 1.15));
  for (const [k, n, p] of [["#fff3e4", 2.1, [4, 12, 9]], ["#58d5ff", 2.6, [-12, 8, -8]], ["#a26bff", 2.6, [12, 6, -8]]]) {
    const l = new THREE.DirectionalLight(k, n);
    l.position.set(...p);
    s.add(l);
  }
  const flat = (m, y) => {
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    s.add(m);
    return m;
  }, plain = (c, more) => new THREE.MeshBasicMaterial({ color: c, ...more });
  const u = document.createElement("canvas"), g = u.getContext("2d"), X = (x) => (x / W + 0.5) * 2048, Z = (z) => (z / H + 0.5) * 1024;
  u.width = 2048;
  u.height = 1024;
  const base = g.createRadialGradient(1024, 470, 60, 1024, 512, 1150);
  for (const [a, c] of [[0, "#f6fbff"], [0.45, "#cfe2ff"], [1, "#7fa4ee"]]) base.addColorStop(a, c);
  g.fillStyle = base;
  g.fillRect(0, 0, 2048, 1024);
  for (const [x, k, w] of [[0, "#ff7b8fb0", 16], [-4.6, "#5f8dffb0", 16], [4.6, "#5f8dffb0", 16], [-12.4, "#ff7b8f80", 7], [12.4, "#ff7b8f80", 7]]) {
    g.fillStyle = k;
    g.fillRect(X(x) - w / 2, 0, w, 1024);
  }
  g.lineWidth = 9;
  const ring = (x, z, n, c) => { g.strokeStyle = c; g.beginPath(); g.arc(x, z, n, 0, 7); g.stroke(); };
  ring(1024, 512, 150, "#5f8dffb0");
  for (const [x, z] of [[-9, -4], [-9, 4], [9, -4], [9, 4]]) ring(X(x), Z(z), 118, "#ff7b8f80");
  g.lineCap = "round";
  for (let i = 0; i < 46; i++) {
    g.strokeStyle = `rgba(255,255,255,${0.35 + hash(i, 1) * 0.5})`;
    g.lineWidth = 1.5 + hash(i, 2) * 2.5;
    g.beginPath();
    g.arc(hash(i, 3) * 2048, hash(i, 4) * 1024, 60 + hash(i, 5) * 260, hash(i, 6) * 6, hash(i, 6) * 6 + 0.6 + hash(i, 7) * 1.6);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(u), sheet = new THREE.ShapeGeometry(round(W, H, q), 30), uv = sheet.attributes.uv, ps = sheet.attributes.position;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ps.getX(i) / W + 0.5, ps.getY(i) / H + 0.5);
  flat(new THREE.Mesh(sheet, plain("#fff", { map: tex, transparent: true, opacity: 0.86 })), 0);
  flat(new THREE.Mesh(new THREE.PlaneGeometry(200, 200), plain("#10164a")), -4.2);
  const wall = (a, b, d, y, m, seg = 30) => flat(new THREE.Mesh(new THREE.ExtrudeGeometry(band(W, H, q, a, b, seg), { depth: d, bevelEnabled: false, curveSegments: seg }), m), y);
  wall(0.34, 0, 1.15, -0.05, new THREE.MeshStandardMaterial({ color: "#f3f7ff", roughness: 0.5 }));
  wall(0.4, 0, 0.16, 1.1, plain(col));
  wall(0.42, 0, 0.2, -0.02, plain("#ffd166"));
  for (let row = 0; row < 7; row++) wall(3.1 + row * 1.3, 1.9 + row * 1.3, 0.3, 0.1 + row * 0.95, new THREE.MeshStandardMaterial({ color: "#232a78", roughness: 0.9 }), 24);
  /* Little lights in the stands. */
  const pts = [], pc = [], cc = ["#9fb4ff", "#ffd9a0", "#ff9fc8", "#7fe6d0"].map((c) => new THREE.Color(c));
  for (let row = 0; row < 7; row++) for (const v of round(W + 5 + row * 2.6, H + 5 + row * 2.6, q + 2.5 + row * 1.3).getSpacedPoints(130 + row * 8)) {
    const x = v.x, z = -v.y;
    if (z >= 6 || hash(x * 3, z + row) <= 0.22) continue;
    pts.push(x + (hash(x, z) - 0.5) * 0.5, 0.7 + row * 0.95, z);
    cc[Math.floor(hash(x, z + 5) * 4)].toArray(pc, pc.length);
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  pg.setAttribute("color", new THREE.Float32BufferAttribute(pc, 3));
  s.add(new THREE.Points(pg, new THREE.PointsMaterial({ map: glowTex, vertexColors: true, size: 1.05, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })));
  for (const x of [-10, -3.4, 3.4, 10]) {
    const b = beam(x < 0 ? "#9fc4ff" : "#c9b0ff", 5.5, 15, 0.34);
    b.position.set(x, 0, -5.4);
    s.add(b);
  }

  let on = [], shut = false, running = false, last = 0, clock = 0, w = 1, h = 1, asked = 0;
  const V = new THREE.Vector3();
  const place = () => {
    const at = new Map();
    for (const p of on) {
      V.set(p.x, p.how.top * BIG, p.z).project(cam);
      at.set(p.id, { x: ((V.x + 1) / 2) * w, y: ((1 - V.y) / 2) * h });
    }
    onPlace?.(at);
  };
  const draw = () => {
    for (const p of on) for (const o of p.both) o.root.rotation.y = p.how.ry * p.side + (reduce.matches ? 0 : p.how.turns ? clock * 2.4 : Math.sin(clock / 1.9 + p.x) * 0.16);
    r.render(s, cam);
  };
  const fit = () => {
    if (!canvas.clientWidth || shut) return;
    [w, h] = [canvas.clientWidth, canvas.clientHeight];
    r.setSize(w, h, false);
    cam.aspect = w / h;
    /* A wide, short window sees as much of the ice across as a phone does. */
    cam.position.set(0, 11.4, 24);
    cam.lookAt(0, 2.5, 0);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    place();
    draw();
  };
  const tick = (t) => {
    if (!running || shut) return;
    if (t - last > 31) {
      clock += Math.min(0.1, (t - last) / 1000);
      last = t;
      if (!document.hidden && canvas.clientWidth) draw();
    }
    requestAnimationFrame(tick);
  };
  const decide = () => {
    const go = !reduce.matches && on.length > 0;
    if (go && !running) {
      running = true;
      last = performance.now();
      requestAnimationFrame(tick);
    } else if (!go) {
      running = false;
      if (!shut) draw();
    }
  };
  reduce.addEventListener("change", decide);
  const watch = new ResizeObserver(fit);
  watch.observe(canvas);
  fit();

  return {
    async show(people) {
      let left = SPOTS.length; // you have a spot of your own
      const mine = ++asked, some = people.filter((p) => p.you || left-- > 0), model = await loadModel();
      await looksReady(...some.map((p) => p.outfit));
      if (shut || mine !== asked || !model) return;
      for (const p of on) for (const x of p.parts) s.remove(x), drop(x);
      let n = 0;
      on = some.map((p) => {
        const how = p.you ? YOU : DOING[p.status] || DOING.skating, [x, z, side] = p.you ? [0, 3.4, 1] : SPOTS[n++], parts = [], both = [];
        for (const under of [true, false]) {
          const sk = softSkater(model, p.outfit), box = new THREE.Group();
          poseSoft(sk, { root: { y: 0 }, ...(how.pose ? poseOf(how.pose) : poseOn(CARDS[how.card], how.t).q) });
          box.add(sk.root);
          box.scale.set(BIG, under ? -BIG : BIG, BIG);
          box.position.set(x, 0.02, z);
          if (under) box.traverse((m) => {
            if (!m.material) return;
            m.material = m.material.clone();
            Object.assign(m.material, { transparent: true, opacity: m.material.opacity * 0.3, side: THREE.DoubleSide });
          });
          s.add(box);
          both.push(sk);
          parts.push(box);
        }
        const sh = flat(new THREE.Mesh(new THREE.CircleGeometry(1.15, 30), plain("#1b2f86", { map: glowTex, transparent: true, opacity: 0.5, depthWrite: false })), 0.03);
        sh.position.set(x, 0.03, z);
        return { id: p.id, x, z, side, how, both, parts: [...parts, sh] };
      });
      place();
      decide();
      draw();
    },
    close() {
      shut = true;
      watch.disconnect();
      reduce.removeEventListener("change", decide);
      drop(s);
      r.dispose();
      r.forceContextLoss();
    },
  };
}
