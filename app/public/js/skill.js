/* The skill card (the owner approved the drawing, 2026-12-01, design/skill-card.html): /skill#id=<skill>. The skater
   does the skill with play/pause, a slider and slow motion; drag to turn the camera; the edge in use glows on the blade
   and is named. The path from above moves with it; drills are ticked on this phone. A card shows to skaters only once
   a coach has checked it; until then only to the owner and coaches. Text goes on the page as text only. */

import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { skater, pose, POSES, OUTFITS } from "./skill/skater.js";
import { CARDS, cardFromHash } from "./skill/cards.js";
import { gameCall } from "./account/auto.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const lerp = (a, b, t) => a + (b - a) * t;

let card = null, id = null;

async function start() {
  id = cardFromHash(location.hash);
  if (!id) {
    $("loading").hidden = true;
    return ($("none").hidden = false);
  }
  card = CARDS[id];
  $("sk-title").textContent = card.name;
  document.title = `Skate Lodge: ${card.name}`;
  if (!card.checked) {
    // Not checked by a coach yet: only the owner and coaches see it.
    const [owner, students] = await Promise.all([gameCall("am_i_owner"), gameCall("my_students")]);
    if (owner !== true && !(Array.isArray(students) && students.length)) {
      $("loading").hidden = true;
      return ($("waiting").hidden = false);
    }
    $("unchecked").hidden = false;
  } else {
    $("sk-sub").textContent = `Checked by ${card.checked.by}`;
  }
  $("loading").hidden = true;
  $("page").hidden = false;
  tabs();
  stage();
  rink();
  mistakes();
  drills();
}

/* ---------- tabs ---------- */

function tabs() {
  const all = ["skill", "ice", "video", "drills"];
  const show = (w) => {
    for (const t of all) {
      const on = t === w;
      $(`t-${t}`).setAttribute("aria-selected", String(on));
      $(`t-${t}`).tabIndex = on ? 0 : -1;
      $(`p-${t}`).hidden = !on;
    }
    if (w === "ice") rink();
  };
  for (const t of all) $(`t-${t}`).addEventListener("click", () => show(t));
  $("t-skill").parentElement.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const i = all.findIndex((t) => $(`t-${t}`).getAttribute("aria-selected") === "true");
    const n = all[(i + (e.key === "ArrowRight" ? 1 : all.length - 1)) % all.length];
    show(n);
    $(`t-${n}`).focus();
  });
}

/* ---------- the skater ---------- */

function poseAt(t) {
  const K = card.keys;
  let i = 0;
  while (i < K.length - 2 && t > K[i + 1][0]) i++;
  const [t0, p0, z0] = K[i], [t1, p1, z1] = K[i + 1];
  const f = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
  const e = f * f * (3 - 2 * f);
  const A = POSES[p0], B = POSES[p1], q = {};
  for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
    if (k === "root") continue;
    const a = A[k] || [], b = B[k] || [];
    q[k] = [0, 1, 2].map((j) => lerp(a[j] || 0, b[j] || 0, e));
  }
  const ra = A.root || {}, rb = B.root || {};
  const [a0, a1, h] = card.air;
  const inAir = t > a0 && t < a1;
  q.root = { y: inAir ? Math.sin((Math.PI * (t - a0)) / (a1 - a0)) * h : lerp(ra.y || 0, rb.y || 0, e), ry: lerp(ra.ry || 0, rb.ry || 0, e) };
  return { q, z: lerp(z0, z1, e) };
}
const stepAt = (t) => [...card.steps].reverse().find((s) => t >= s[0]);
let now = 0;
let drawFrame = () => {};

function stage() {
  const canvas = $("stage");
  const r = new THREE.WebGLRenderer({ canvas, antialias: true });
  r.setPixelRatio(Math.min(2, devicePixelRatio));
  r.toneMapping = THREE.ACESFilmicToneMapping;
  const fit = () => {
    const w = canvas.clientWidth || 360;
    r.setSize(w, w * 0.92, false);
    camera.aspect = 1 / 0.92;
    camera.updateProjectionMatrix();
  };
  const s = new THREE.Scene();
  s.background = new THREE.Color(0xf4f8fc);
  s.add(new THREE.HemisphereLight(0xffffff, 0xaac0d6, 1.4));
  const key = new THREE.DirectionalLight(0xfff3e6, 2.0);
  key.position.set(2.5, 4.5, 3.5);
  s.add(key);
  const ice = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.MeshStandardMaterial({ color: 0xeaf4fb, roughness: 0.25 }));
  ice.rotation.x = -Math.PI / 2;
  s.add(ice);
  // The path on the ice beside the skater, in the edges' colours. The 3-D path runs along z; the overhead x becomes x.
  // On the ice beside the skater, the path runs right under the blades: the glide in to the take-off, the air, the
  // landing out, on the side of the foot that skates each part.
  const K = card.keys, zt = poseAt(card.air[0]).z, zl = poseAt(card.air[1]).z;
  const near = [["out", [[0.075, K[0][2] - 1.3], [0.075, zt]]], ["air", [[0.075, zt], [-0.075, zl]]], ["out", [[-0.075, zl], [-0.075, K[K.length - 1][2] + 1.3]]]];
  for (const [kind, pts] of near) {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0.003, z)));
    if (kind === "air") {
      for (let i = 0; i < 10; i += 2) s.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(curve.getPoint(i / 10), curve.getPoint((i + 1) / 10)), 2, 0.01, 6), new THREE.MeshBasicMaterial({ color: 0x51677f })));
    } else s.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.014, 6), new THREE.MeshBasicMaterial({ color: kind === "in" ? 0xc8402f : 0x2a7fc1 })));
  }
  const p = skater(OUTFITS[0], { edges: true });
  s.add(p.root);
  const edges = { l: [], r: [] };
  for (const side of ["l", "r"]) p[side + "ft"].traverse((o) => o.userData.edge && edges[side].push(o));
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
  // Drag to turn the camera around the skater (left and right, up and down).
  let yaw = 0.95, pitch = 0.18, drag = null;
  canvas.addEventListener("pointerdown", (e) => { drag = [e.clientX, e.clientY, yaw, pitch]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    yaw = drag[2] - (e.clientX - drag[0]) * 0.01;
    pitch = Math.max(-0.05, Math.min(1.2, drag[3] + (e.clientY - drag[1]) * 0.006));
    drawFrame();
  });
  canvas.addEventListener("pointerup", () => (drag = null));
  canvas.addEventListener("pointercancel", () => (drag = null));
  drawFrame = () => {
    const { q, z } = poseAt(now);
    pose(p, q);
    p.root.position.z = z;
    const st = stepAt(now);
    for (const side of ["l", "r"]) for (const m of edges[side]) m.visible = st[3] === side && m.userData.edge === st[2];
    const d = 4.4, cy = 0.92 + (q.root.y || 0);
    camera.position.set(Math.sin(yaw) * Math.cos(pitch) * d, cy + Math.sin(pitch) * d, z + Math.cos(yaw) * Math.cos(pitch) * d);
    camera.lookAt(0, cy, z);
    r.render(s, camera);
    words(st);
  };
  fit();
  addEventListener("resize", () => { fit(); drawFrame(); });
  controls();
  drawFrame();
}

let lastStep = null;
function words(st) {
  $("edge").textContent = st[2] ? st[4] : "";
  $("edge").classList.toggle("is-in", st[2] === "in");
  const [a0, a1] = card.air;
  const turned = now <= a0 ? 0 : now >= a1 ? card.turns : (card.turns * (now - a0)) / (a1 - a0);
  $("turns").textContent = turned === 0 ? "0 turns" : `${Math.round(turned * 10) / 10} turn${turned > 1 ? "s" : ""}`;
  $("callout").textContent = st[6];
  if (st !== lastStep) {
    lastStep = st;
    $("cue-h").textContent = st[1];
    $("cue").textContent = st[5];
    for (const b of $("steps").children) {
      if (b.dataset.t === String(st[0])) b.setAttribute("aria-current", "step");
      else b.removeAttribute("aria-current");
    }
  }
  dot();
}

function controls() {
  $("steps").replaceChildren(...card.steps.map((st) => {
    const b = el("button", null, st[1]);
    b.type = "button";
    b.dataset.t = String(st[0]);
    b.addEventListener("click", () => go(st[0] + 0.001));
    return b;
  }));
  const scrub = $("scrub"), play = $("play"), speed = $("speed");
  const SPEEDS = [["1×", 1], ["½×", 0.5], ["¼×", 0.25]];
  let sp = 1, playing = false, last = 0;
  speed.textContent = SPEEDS[sp][0];
  speed.addEventListener("click", () => { sp = (sp + 1) % SPEEDS.length; speed.textContent = SPEEDS[sp][0]; });
  scrub.addEventListener("input", () => go(scrub.value / 1000, true));
  const stop = () => { playing = false; play.textContent = "▶"; play.setAttribute("aria-label", "Play"); };
  play.addEventListener("click", () => {
    if (reduce) {
      // With Reduce Motion, Play steps to the next step instead of moving.
      const next = card.steps.find((st) => st[0] > now + 0.002);
      return go(next ? next[0] + 0.001 : 0);
    }
    if (playing) return stop();
    playing = true;
    play.textContent = "❚❚";
    play.setAttribute("aria-label", "Pause");
    if (now >= 0.999) now = 0;
    last = performance.now();
    const tick = (t) => {
      if (!playing) return;
      now = Math.min(1, now + ((t - last) / 2600) * SPEEDS[sp][1]);
      last = t;
      scrub.value = String(Math.round(now * 1000));
      drawFrame();
      if (now >= 1) return stop();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  function go(t, fromSlider) {
    now = Math.max(0, Math.min(1, t));
    if (!fromSlider) scrub.value = String(Math.round(now * 1000));
    drawFrame();
  }
}

/* ---------- right and wrong ---------- */

function mistakes() {
  $("mistakes").replaceChildren(...card.mistakes.map(([title, text, good, bad]) => {
    const box = el("section", "card stack");
    const why = el("div", "sk-why");
    for (const [label, change, cls, mark] of [[...good, "sk-ok", "✓"], [...bad, "sk-bad", "✕"]]) {
      const f = el("figure", cls);
      const c = el("canvas");
      c.width = 300;
      c.height = 360;
      c.setAttribute("role", "img");
      c.setAttribute("aria-label", label);
      f.append(c, el("figcaption", null, `${mark} ${label}`));
      why.append(f);
      still(c, change);
    }
    box.append(el("h2", null, title), why, el("p", "note", text));
    return box;
  }));
}
function still(c, change) {
  const r = new THREE.WebGLRenderer({ canvas: c, antialias: true });
  const s = new THREE.Scene();
  s.background = new THREE.Color(0xffffff);
  s.add(new THREE.HemisphereLight(0xffffff, 0xaac0d6, 1.5));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(2, 4, 3);
  s.add(key);
  const ice = new THREE.Mesh(new THREE.CircleGeometry(4, 32), new THREE.MeshStandardMaterial({ color: 0xeaf4fb }));
  ice.rotation.x = -Math.PI / 2;
  s.add(ice);
  const { from, ...q } = change;
  const p = skater(OUTFITS[0]);
  pose(p, { ...POSES[from], ...q });
  s.add(p.root);
  const cam = new THREE.PerspectiveCamera(30, c.width / c.height, 0.05, 50);
  const back = from === "land";
  cam.position.set(4.6, back ? 1.05 : 1.15, back ? -0.6 : 0.4);
  cam.lookAt(0, back ? 0.85 : 1.0, 0);
  r.render(s, cam);
}

/* ---------- from above ---------- */

let rinkReady = null;
function rink() {
  const c = $("rink"), x = c.getContext("2d"), w = c.width, h = c.height;
  const P = (u, v) => [w / 2 + u * 120, h - 90 - v * 120];
  rinkReady = () => {
    x.clearRect(0, 0, w, h);
    x.fillStyle = "#eef5fb";
    x.fillRect(0, 0, w, h);
    x.strokeStyle = "#c9d8e4";
    x.lineWidth = 3;
    x.beginPath();
    x.roundRect(20, 20, w - 40, h - 40, 120);
    x.stroke();
    x.strokeStyle = "#e3a19a";
    x.lineWidth = 4;
    x.beginPath();
    x.moveTo(20, h / 2);
    x.lineTo(w - 20, h / 2);
    x.stroke();
    x.strokeStyle = "#9fc3e3";
    x.beginPath();
    x.arc(w / 2, h / 2, 70, 0, Math.PI * 2);
    x.stroke();
    x.lineCap = "round";
    for (const [kind, pts] of card.path) {
      x.setLineDash(kind === "air" ? [14, 12] : []);
      x.strokeStyle = kind === "air" ? "#51677f" : kind === "in" ? "#c8402f" : "#2a7fc1";
      x.lineWidth = 9;
      x.beginPath();
      const curve = new THREE.CatmullRomCurve3(pts.map(([u, v]) => new THREE.Vector3(u, v, 0)));
      curve.getPoints(30).forEach((p, i) => { const [a, b] = P(p.x, p.y); i ? x.lineTo(a, b) : x.moveTo(a, b); });
      x.stroke();
    }
    x.setLineDash([]);
    x.font = "800 24px system-ui, sans-serif";
    for (const [t, u, v] of card.labels) {
      const [a, b] = P(u, v);
      x.fillStyle = "#0e2347";
      x.fillText(t, a, b);
    }
    // The dot: where the skater is now, by distance along the whole path.
    const all = new THREE.CatmullRomCurve3(card.path.flatMap(([, pts], i) => (i ? pts.slice(1) : pts)).map(([u, v]) => new THREE.Vector3(u, v, 0)));
    const z0 = card.keys[0][2], z1 = card.keys[card.keys.length - 1][2];
    const pt = all.getPointAt(Math.max(0, Math.min(1, (poseAt(now).z - z0) / (z1 - z0))));
    const [a, b] = P(pt.x, pt.y);
    x.fillStyle = "#f4c04e";
    x.strokeStyle = "#0e2347";
    x.lineWidth = 4;
    x.beginPath();
    x.arc(a, b, 16, 0, Math.PI * 2);
    x.fill();
    x.stroke();
  };
  rinkReady();
}
function dot() {
  if (rinkReady && !$("p-ice").hidden) rinkReady();
}

/* ---------- drills, ticked on this phone ---------- */

function drills() {
  const KEY = `skatelodge.drills.v1.${id}`;
  let done = [];
  try {
    done = JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {}
  $("drills").replaceChildren(...card.drills.map(([title, sub, where], i) => {
    const row = el("label", "sk-drill");
    const box = el("input");
    box.type = "checkbox";
    box.checked = done.includes(i);
    box.addEventListener("change", () => {
      done = box.checked ? [...new Set([...done, i])] : done.filter((x) => x !== i);
      try {
        localStorage.setItem(KEY, JSON.stringify(done));
      } catch {}
    });
    const words = el("span", null, title);
    words.append(el("small", null, sub));
    row.append(box, words, el("span", "sk-where", where === "off" ? "Off ice" : "On ice"));
    return row;
  }));
}

addEventListener("hashchange", () => location.reload());
start();
