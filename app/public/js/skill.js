/* The skill card (the owner approved the drawing, 2026-12-01, design/skill-card.html): /skill#id=<skill>. The skater
   does the skill with play/pause, a slider and slow motion; drag to turn the camera; the edge in use glows on the blade
   and is named. The path from above moves with it; drills are ticked on this phone. A card shows to skaters only once
   a coach has checked it; until then only to the owner and coaches. Text goes on the page as text only. */

import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { skater, pose } from "./skill/skater.js";
import { loadModel, softSkater, poseSoft } from "./skill/soft.js";
import { myOutfit, localOutfit, DEFAULT } from "./skill/outfit.js";
import { poseOf } from "./skill/poses.js";
import { CARDS, cardFromHash } from "./skill/cards.js";
import { gameCall, autoSync, syncSoon } from "./account/auto.js";
import { loadVideos, videosFor, videoLinks } from "./videos.js";
import { stamp } from "./account/stamps.js";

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
// The skater's own colours (My skater on the profile): this phone's copy at once, the account's once it answers.
let outfit = localOutfit() || { ...DEFAULT };

/* The new skater (skill/soft.js), one card first for the owner to try (2026-12-22). null: today's skater is drawn. */
const NEW_SKATER = new Set(["pre-free-skate.waltz-jump"]);
let model = null;
const makeSkater = (opts) => (model ? softSkater(model, outfit, opts) : skater(outfit, opts));
const put = (p, q) => (p.soft ? poseSoft(p, q) : pose(p, q));

/* Coach videos show with or without a checked card: they are the coaches' own lessons, not ours. */
async function videos() {
  const want = /^#id=([a-z0-9.-]{3,80})$/.exec(location.hash)?.[1];
  const list = want ? videosFor(await loadVideos(), want) : [];
  if (!list.length) return;
  $("videos-list").replaceChildren(videoLinks(list));
  $("videos").hidden = false;
}

async function start() {
  videos();
  id = cardFromHash(location.hash);
  if (!id) {
    $("loading").hidden = true;
    return ($("none").hidden = false);
  }
  card = CARDS[id];
  $("sk-title").textContent = card.name;
  document.title = `Skate Lodge: ${card.name}`;
  if (!card.checked) {
    // Not checked by a coach yet: only the owner and coaches see it. A coach is someone who coaches in a club (a coach or
    // an admin, who may coach there too), with or without students yet (second look, 2026-12-05).
    const [owner, mine] = await Promise.all([gameCall("am_i_owner"), gameCall("my_clubs")]);
    const coach = Array.isArray(mine?.clubs) && mine.clubs.some((c) => c && (c.role === "coach" || c.role === "admin"));
    if (owner !== true && !coach) {
      $("loading").hidden = true;
      return ($("waiting").hidden = false);
    }
    $("unchecked").hidden = false;
  } else {
    $("sk-sub").textContent = `Checked by ${card.checked.by}`;
  }
  [{ outfit }, model] = await Promise.all([myOutfit(gameCall), NEW_SKATER.has(id) ? loadModel() : null]);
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

/* The skater at time t: joints blended between the keys around it; place, facing and height blended too. */
const smooth = (f) => f * f * (3 - 2 * f);
function poseAt(t) {
  const K = card.keys;
  let i = 0;
  while (i < K.length - 2 && t > K[i + 1][0]) i++;
  const [t0, p0, x0, z0, r0, h0, l0] = K[i], [t1, p1, x1, z1, r1, h1, l1] = K[i + 1];
  const f = Math.min(1, Math.max(0, (t - t0) / (t1 - t0 || 1)));
  const e = smooth(f);
  const A = poseOf(p0), B = poseOf(p1), q = {};
  for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
    if (k === "root") continue;
    const a = A[k] || [], b = B[k] || [];
    q[k] = [0, 1, 2].map((j) => lerp(a[j] || 0, b[j] || 0, e));
  }
  // Facing turns at an even pace between keys (a spin keeps spinning); height and crouch ease in and out.
  q.root = { y: lerp((A.root || {}).y || 0, (B.root || {}).y || 0, e) + lerp(h0 || 0, h1 || 0, e), ry: lerp(r0, r1, f), lean: lerp(l0 || 0, l1 || 0, e) };
  return { q, x: lerp(x0, x1, e), z: lerp(z0, z1, e) };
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
  // The tracing on the ice, in its own colours: outside blue, inside coral, flat navy, the air dashed, toe picks as dots.
  const COL = { out: 0x2a7fc1, in: 0xc8402f, flat: 0x0e2347, air: 0x51677f, pick: 0x0e2347 };
  for (const [kind, pts] of card.path) {
    const m = new THREE.MeshBasicMaterial({ color: COL[kind] });
    if (kind === "pick") {
      for (const [x, z] of pts) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.03, 16), m); d.rotation.x = -Math.PI / 2; d.position.set(x, 0.004, z); s.add(d); }
      continue;
    }
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0.003, z)));
    if (kind === "air") {
      for (let i = 0; i < 10; i += 2) s.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(curve.getPoint(i / 10), curve.getPoint((i + 1) / 10)), 2, 0.01, 6), m));
    } else s.add(new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(20, pts.length * 3), 0.012, 6), m));
  }
  const p = makeSkater({ edges: true });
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
    const { q, x, z } = poseAt(now);
    put(p, q);
    p.root.position.x = x;
    p.root.position.z = z;
    const st = stepAt(now);
    for (const side of ["l", "r"]) for (const m of edges[side]) m.visible = !!st[3] && st[3].includes(side) && m.userData.edge === st[2];
    // The new skater has a bigger head and hat: a step back keeps the hat clear of the words at the top.
    const d = p.soft ? 5 : 4.4, cy = (p.soft ? 0.98 : 0.92) + (q.root.y || 0);
    camera.position.set(x + Math.sin(yaw) * Math.cos(pitch) * d, cy + Math.sin(pitch) * d, z + Math.cos(yaw) * Math.cos(pitch) * d);
    camera.lookAt(x, cy, z);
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
  $("edge").textContent = st[4] || "";
  $("edge").classList.toggle("is-in", st[2] === "in");
  $("edge").classList.toggle("is-flat", !st[2]);
  // Turns since the take-off (a jump) or since the spin began, in halves.
  $("turns").hidden = !card.turns;
  if (card.turns) {
    const from = poseAt(card.turnFrom || 0).q.root.ry;
    const turned = Math.max(0, Math.round(((poseAt(now).q.root.ry - from) / (2 * Math.PI)) * 2) / 2);
    $("turns").textContent = `${turned === 0.5 ? "½" : turned} turn${turned === 1 || turned === 0.5 ? "" : "s"}`;
  }
  $("callout").textContent = st[6];
  if (st !== lastStep) {
    lastStep = st;
    $("cue-h").textContent = st[1];
    $("cue").textContent = st[5];
    // A step that only changes the foot or edge has no button of its own: the button of the step it belongs to stays lit
    // (bug hunt, 2026-12-04).
    for (const b of $("steps").children) {
      if (b.dataset.t === String(st[7] ?? st[0])) {
        b.setAttribute("aria-current", "step");
        // A long sequence scrolls its step bar sideways: keep the current step in view without moving the page.
        const bar = $("steps");
        if (bar.scrollWidth > bar.clientWidth) bar.scrollLeft = b.offsetLeft - (bar.clientWidth - b.offsetWidth) / 2;
      } else b.removeAttribute("aria-current");
    }
  }
  dot();
}

function controls() {
  $("steps").replaceChildren(...card.steps.filter((st) => st[7] == null).map((st) => {
    const b = el("button", null, st[1]);
    b.type = "button";
    b.dataset.t = String(st[0]);
    b.addEventListener("click", () => go(st[0] + 0.001));
    return b;
  }));
  const scrub = $("scrub"), play = $("play"), speed = $("speed");
  const SPEEDS = [["1×", 1, "full"], ["½×", 0.5, "half"], ["¼×", 0.25, "quarter"]];
  let sp = 1, playing = false, last = 0;
  /* A screen reader hears the speed in words ("Speed: half"), not "one half times". */
  const showSpeed = () => {
    speed.textContent = SPEEDS[sp][0];
    speed.setAttribute("aria-label", `Speed: ${SPEEDS[sp][2]}`);
  };
  showSpeed();
  speed.addEventListener("click", () => { sp = (sp + 1) % SPEEDS.length; showSpeed(); });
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
      // The first frame's clock can be a little before the tap: never step back below the start (2026-12-22).
      now = Math.min(1, now + (Math.max(0, t - last) / 2600) * SPEEDS[sp][1]);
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
  // Many cards have no right-and-wrong pictures: none is shown, and the drills still are (bug hunt, 2026-12-04).
  $("mistakes").replaceChildren(...(card.mistakes || []).map(([title, text, good, bad]) => {
    const box = el("section", "card stack");
    const why = el("div", "sk-why");
    for (const [[label, change, view], cls, mark] of [[good, "sk-ok", "✓"], [bad, "sk-bad", "✕"]]) {
      const f = el("figure", cls);
      const c = el("canvas");
      c.width = 300;
      c.height = 360;
      c.setAttribute("role", "img");
      c.setAttribute("aria-label", label);
      /* The mark says right or wrong in words to a screen reader, which would read "✕" as "multiplication". */
      const cap = el("figcaption");
      const m = el("span", null, `${mark} `);
      m.setAttribute("aria-hidden", "true");
      cap.append(m, el("span", "sr", cls === "sk-ok" ? "Right: " : "Wrong: "), label);
      f.append(c, cap);
      why.append(f);
      still(c, change, view);
    }
    box.append(el("h2", null, title), why, el("p", "note", text));
    return box;
  }));
}
function still(c, change, view) {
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
  const p = makeSkater();
  const q = poseOf(change);
  put(p, { ...q, root: { y: (q.root || {}).y || 0, ry: 0 } });
  s.add(p.root);
  const cam = new THREE.PerspectiveCamera(30, c.width / c.height, 0.05, 50);
  // From the side by default; "back" from a little behind; "front" face on, for pictures about the arms.
  const back = view === "back";
  if (view === "front") cam.position.set(0.5, 1.15, 4.6);
  else cam.position.set(4.6, back ? 1.05 : 1.15, back ? -0.6 : 0.4);
  cam.lookAt(0, back ? 0.85 : 1.0, 0);
  r.render(s, cam);
}

/* ---------- from above ---------- */

let rinkReady = null;
function rink() {
  const c = $("rink"), x = c.getContext("2d"), w = c.width, h = c.height;
  // Fit the whole tracing (at least 5 m each way) on the page, the skater travelling up the page.
  const pts = card.path.flatMap(([, p]) => p).concat(card.labels.map(([, a, b]) => [a, b]));
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const span = Math.max(5, Math.max(...xs) - Math.min(...xs) + 2.4, Math.max(...zs) - Math.min(...zs) + 1.2);
  const k = Math.min(w, h) / span;
  // Seen from above with the skater travelling up the page, +x (the skater's left, as in the 3-D skater) is on the
  // left of the page. It was drawn on the right, a mirror image (bug hunt, 2026-12-04).
  const P = (a, b) => [w / 2 - (a - cx) * k, h / 2 - (b - cz) * k];
  const COL = { out: "#2a7fc1", in: "#c8402f", flat: "#0e2347", air: "#51677f", pick: "#0e2347" };
  rinkReady = () => {
    x.fillStyle = "#eef5fb";
    x.fillRect(0, 0, w, h);
    x.strokeStyle = "#c9d8e4";
    x.lineWidth = 3;
    x.beginPath();
    x.roundRect(14, 14, w - 28, h - 28, 90);
    x.stroke();
    x.lineCap = "round";
    x.lineJoin = "round";
    for (const [kind, p] of card.path) {
      x.fillStyle = x.strokeStyle = COL[kind];
      if (kind === "pick") {
        for (const [a, b] of p) { const [u, v] = P(a, b); x.beginPath(); x.arc(u, v, 10, 0, Math.PI * 2); x.fill(); }
        continue;
      }
      x.setLineDash(kind === "air" ? [14, 12] : []);
      x.lineWidth = 8;
      x.beginPath();
      const curve = new THREE.CatmullRomCurve3(p.map(([a, b]) => new THREE.Vector3(a, b, 0)));
      curve.getPoints(Math.max(30, p.length * 2)).forEach((q, i) => { const [u, v] = P(q.x, q.y); i ? x.lineTo(u, v) : x.moveTo(u, v); });
      x.stroke();
    }
    x.setLineDash([]);
    x.font = "800 22px system-ui, sans-serif";
    x.fillStyle = "#0e2347";
    // Each label ends at its point, so it sits on the same side of the tracing as before the drawing was turned the
    // right way round (bug hunt, 2026-12-04).
    for (const [t, a, b] of card.labels) { const [u, v] = P(a, b), tw = x.measureText(t).width; x.fillText(t, Math.max(20, Math.min(u - tw, w - 20 - tw)), v); }
    // The dot: where the skater is now.
    const at = poseAt(now);
    const [u, v] = P(at.x, at.z);
    x.fillStyle = "#f4c04e";
    x.strokeStyle = "#0e2347";
    x.lineWidth = 4;
    x.beginPath();
    x.arc(u, v, 14, 0, Math.PI * 2);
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
  /* Only the drill numbers this card has: anything else kept under the key ({}, null, 5) stopped the card from opening
     (sweep, 2026-12-13). */
  done = Array.isArray(done) ? done.filter((x) => Number.isInteger(x) && x >= 0 && x < card.drills.length) : [];
  $("drills").replaceChildren(...card.drills.map(([title, sub, where], i) => {
    const row = el("label", "sk-drill");
    const box = el("input");
    box.type = "checkbox";
    box.checked = done.includes(i);
    box.addEventListener("change", () => {
      done = box.checked ? [...new Set([...done, i])] : done.filter((x) => x !== i);
      try {
        localStorage.setItem(KEY, JSON.stringify(done));
        stamp(`drills:${id}`);
        syncSoon();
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
/* Drills ticked on another phone come down (account/records.js), and the list is drawn again. */
autoSync({ onChanged: () => card?.drills && document.getElementById("drills") && drills() });
