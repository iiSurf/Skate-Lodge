/* A rink's first stamp (the owner, 2026-12-22: "More excitement is needed", then "Even bigger" and "Yes, build it"; the
   approved drawing: design/rink-moment-big.html). Full screen: rink lights meet, a giant rubber stamp breaks the ice, the
   stamp comes up as a spinning gold medal, NEW RINK!, fireworks, the count and the XP, and a button puts it in the
   passport. Only for a rink's first stamp; later visits keep the short one.

   A tap or a key skips to the finished screen. With Reduce Motion that screen is simply there: nothing is animated, and
   the button closes it. It draws only what it is given and sends nothing. */

import { html } from "../util.js";

const W = 390, H = 844, X = 195, Y = 385, HIT = 2.8, START = 0.85, DONE = 7.9, LEAVE = 0.95;
const c01 = (v) => Math.max(0, Math.min(1, v)), k = (t, a, b) => c01((t - a) / (b - a)), mix = (a, b, x) => a + (b - a) * x;
const io = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2), out = (x) => 1 - (1 - x) ** 3;
const back = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2);
/* The same "random" numbers every time, so a frame can be drawn again exactly. */
const rnd = (n) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

/* How far the screen shakes at a moment: each jolt is [when, how much, how fast it dies]. */
const JOLTS = [[HIT, 22, 5], [4.15, 7, 9], [4.4, 7, 9], [4.75, 6, 9], [4.95, 6, 9], [5.15, 9, 8]];
export function shakeAt(t) {
  let x = 0, y = 0;
  for (const [a, p, q] of JOLTS) {
    const e = t - a;
    if (e <= 0 || e >= 1.2) continue;
    x += Math.sin(e * 80) * p * Math.exp(-q * e);
    y += Math.cos(e * 67) * p * Math.exp(-q * e);
  }
  return { x, y };
}

/* The words a screen reader gets, at once. xp: null when it isn't known. */
export function momentWords(name, count, xp) {
  return `New rink: ${name}. ${count} ${count === 1 ? "rink" : "rinks"} in your passport.${xp > 0 ? ` ${xp} XP.` : ""}`;
}

/* ---------- the canvases: x and y as in the drawing, 390 by 844, reaching past it on a wider or taller screen ---------- */

const CRACKS = Array.from({ length: 17 }, (_, i) => {
  let a = (i / 17) * 6.283 + rnd(i) * 0.3, x = X, y = Y;
  const p = [[x, y]];
  for (let j = 0; j < 13; j++) {
    a += (rnd(i * 13 + j) - 0.5) * 0.8;
    const l = 26 + rnd(i * 7 + j) * 40;
    x += Math.cos(a) * l;
    y += Math.sin(a) * l;
    p.push([x, y]);
  }
  return p;
});
const AURORA = [["127,227,196", 190, 0], ["143,176,255", 270, 2], ["230,150,255", 130, 4], ["255,214,120", 330, 5]];
const FIREWORKS = [[1.2, 80, 150, "255,210,110"], [1.55, 315, 190, "127,227,220"], [2.1, 200, 90, "255,140,170"], [2.8, 60, 330, "150,190,255"], [3.3, 335, 360, "255,210,110"], [4, 110, 110, "127,227,220"], [4.7, 300, 120, "255,140,170"], [5.5, 190, 80, "255,210,110"]];
const PAPERS = ["#f4c04e", "#ffd98a", "#7fd0ff", "#ffffff", "#ff6f61", "#7fe3c4", "#c9b8ff"];

/* Behind everything: the night, the rink lights, the aurora and the snow. box: the part of the drawing on screen. */
function drawBack(g, t, box) {
  const d = t - HIT, live = k(d, 0, 0.8), pre = k(t, 0.8, 1.5);
  const night = g.createLinearGradient(0, box.y, 0, box.y + box.h);
  night.addColorStop(0, "#050c1c");
  night.addColorStop(0.55, d > 0 ? "#103a70" : "#0a1c3a");
  night.addColorStop(1, d > 0 ? "#2f74b0" : "#16375f");
  g.fillStyle = night;
  g.fillRect(box.x, box.y, box.w, box.h);
  g.globalCompositeOperation = "lighter";
  if (d < 0.3 && pre > 0) {
    for (const [sx, sg] of [[-20, 1], [410, -1]]) {
      const tx = X + sg * (1 - io(k(t, 1, 2.3))) * 190 * Math.cos(t * 3), beam = g.createLinearGradient(sx, 0, tx, Y), on = pre * (1 - k(d, 0, 0.3));
      beam.addColorStop(0, `rgba(200,228,255,${0.5 * on})`);
      beam.addColorStop(1, `rgba(200,228,255,${0.12 * on})`);
      g.fillStyle = beam;
      g.beginPath();
      g.moveTo(sx, Math.min(-20, box.y));
      g.lineTo(tx - 120, Y + 30);
      g.lineTo(tx + 120, Y + 30);
      g.fill();
    }
  }
  const glow = 0.05 + 0.3 * live, step = Math.max(8, box.w / 60);
  for (const [c, y, p] of AURORA) {
    for (let x = box.x; x < box.x + box.w; x += step) {
      const yy = y + Math.sin(x / 60 + t * 1.3 + p) * 44, h = 150 + 110 * live + 50 * Math.sin(x / 37 + p + t * 1.8), l = g.createLinearGradient(0, yy - h, 0, yy + 40);
      l.addColorStop(0, `rgba(${c},0)`);
      l.addColorStop(0.8, `rgba(${c},${glow * 0.55})`);
      l.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = l;
      g.fillRect(x, yy - h, step, h + 40);
    }
  }
  /* The snow is pulled in, then thrown out. */
  for (let i = 0; i < 90; i++) {
    const a = rnd(i) * 6.283 + t * 0.8, far = 120 + rnd(i + 3) * 420, r = d < 0 ? far * (1 - 0.8 * io(k(t, 1, 2.7))) : far * 0.2 + out(k(d, 0, 1.2)) * far * 1.3;
    g.fillStyle = `rgba(255,255,255,${0.3 + rnd(i + 5) * 0.6})`;
    g.beginPath();
    g.arc(X + Math.cos(a) * r, Y + Math.sin(a) * r, 1 + rnd(i + 7) * 2, 0, 7);
    g.fill();
  }
  for (const p of [1.25, 1.75, 2.15, 2.45]) {
    const q = k(t, p, p + 0.45);
    if (q <= 0 || q >= 1) continue;
    g.strokeStyle = `rgba(160,215,255,${1 - q})`;
    g.lineWidth = 5;
    g.beginPath();
    g.ellipse(X, Y, 30 + out(q) * 200, 12 + out(q) * 80, 0, 0, 7);
    g.stroke();
  }
  g.globalCompositeOperation = "source-over";
}

/* Behind the words and the medal: cracks, rings, fireworks and confetti, so none of it covers what there is to read. */
function drawMiddle(g, t) {
  const d = t - HIT;
  if (d < 0) return;
  const f = 1 - k(d, 2.2, 3.4), n = out(k(d, 0, 0.3));
  if (f > 0) {
    for (const [w, c] of [[9, `rgba(120,210,255,${0.35 * f})`], [3, `rgba(240,250,255,${f})`]]) {
      g.strokeStyle = c;
      g.lineWidth = w;
      for (const p of CRACKS) {
        g.beginPath();
        p.slice(0, 1 + Math.ceil(n * 13)).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.stroke();
      }
    }
  }
  for (const [late, w, c] of [[0, 26, "255,244,200"], [0.12, 12, "127,220,255"], [0.3, 7, "255,214,110"]]) {
    const q = k(d, late, late + 0.8);
    if (q <= 0 || q >= 1) continue;
    g.strokeStyle = `rgba(${c},${1 - q})`;
    g.lineWidth = w * (1 - q) + 1;
    g.beginPath();
    g.arc(X, Y, out(q) * 560, 0, 7);
    g.stroke();
  }
  g.globalCompositeOperation = "lighter";
  for (const [s, x, y, c] of FIREWORKS) {
    const e = d - s;
    if (e < -0.35 || e > 1.7) continue;
    if (e < 0) {
      const q = 1 + e / 0.35;
      g.strokeStyle = `rgba(${c},.8)`;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x, mix(H, y, q));
      g.lineTo(x, mix(H, y, q) + 40);
      g.stroke();
      continue;
    }
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * 6.283, r = out(c01(e / 1.1)) * (70 + (i % 3) * 32), px = x + Math.cos(a) * r, py = y + Math.sin(a) * r + 38 * e * e, tail = 15 * (1 - e / 1.7);
      g.strokeStyle = `rgba(${c},${c01(1.6 - e)})`;
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(px - Math.cos(a) * tail, py - Math.sin(a) * tail);
      g.stroke();
    }
  }
  g.globalCompositeOperation = "source-over";
  for (const s0 of [1.15, 2.9]) {
    const e = d - s0;
    if (e < 0 || e > 4.6) continue;
    for (let i = 0; i < 150; i++) {
      const s = i % 2 ? 1 : -1, vx = -s * (70 + rnd(i + s0) * 420), vy = -(560 + rnd(i + 40 + s0) * 760), q = (1 - Math.exp(-1.5 * e)) / 1.5;
      const x = X + s * 210 + vx * q, y = 800 + vy * q + 105 * e * e, z = 6 + rnd(i + 6) * 8;
      if (y > H + 40) continue;
      g.save();
      g.translate(x + 14 * Math.sin(e * 3 + i), y);
      g.rotate(i + e * (rnd(i + 9) - 0.5) * 10);
      g.fillStyle = PAPERS[i % 7];
      if (i % 5 === 0) {
        g.beginPath();
        for (let j = 0; j < 10; j++) g.lineTo(Math.cos(j * 0.628) * (j % 2 ? z * 0.5 : z), Math.sin(j * 0.628) * (j % 2 ? z * 0.5 : z));
        g.fill();
      } else g.fillRect(-z / 2, -z / 4, z, (z / 2) * Math.abs(Math.cos(e * 5 + i)) + 1);
      g.restore();
    }
  }
}

/* In front of everything, for a second and a half: pieces of ice fly past the glass. */
function drawFront(g, t) {
  const d = t - HIT;
  if (d < 0 || d >= 1.5) return;
  for (let i = 0; i < 46; i++) {
    const a = rnd(i + 2) * 6.283, v = 0.5 + rnd(i + 11) * 1.4, r = 40 + out(k(d, 0, 1.5)) * 430 * v, z = (7 + rnd(i + 4) * 17) * (1 + d * d * 3.2 * v);
    g.save();
    g.translate(X + Math.cos(a) * r, Y + Math.sin(a) * r + 260 * d * d);
    g.rotate(i + d * (rnd(i) - 0.5) * 12);
    g.globalAlpha = 0.85 * (1 - k(d, 0.8, 1.5));
    const ice = g.createLinearGradient(-z, -z, z, z);
    ice.addColorStop(0, "#fff");
    ice.addColorStop(0.5, "#a9dcfb");
    ice.addColorStop(1, "#5fa9de");
    g.fillStyle = ice;
    g.beginPath();
    g.moveTo(-z, z * 0.3);
    g.lineTo(z * 0.1, -z);
    g.lineTo(z * 0.9, z * 0.1);
    g.lineTo(z * 0.1, z * 0.8);
    g.fill();
    g.restore();
  }
}

/* ---------- the moment ---------- */

/* dlg: the page's #moment dialog. name: the rink's. face: the stamp, as stampSvg gives it (plain text would be escaped).
   before: up to two earlier stamps, then mini, the new one again, small. count: rinks now. xp: a promise of the XP it earned, null when
   it isn't known. target(): the stamp's place on the page underneath, as a rectangle on screen, or null.
   Resolves once it has landed, or was closed. */
export function playMoment(dlg, { name, face, before = [], mini, count, xp = Promise.resolve(null), target = () => null, still = false }) {
  const q = (part) => dlg.querySelector(`[data-m="${part}"]`);
  const el = Object.fromEntries(["world", "shake", "back", "mid", "front", "rays", "shadow", "tool", "medal", "spin", "face", "gleam", "new", "name", "stats", "rinks", "rinks-n", "rinks-w", "xp", "xp-n", "row", "go", "flash", "said"].map((p) => [p, q(p)]));
  const T = (e, v) => (e.style.transform = v);
  const O = (e, v) => {
    e.style.opacity = v;
    e.style.visibility = v <= 0.003 ? "hidden" : "visible";
  };
  const words = [...el.new.children];
  el.face.innerHTML = String(html`${face}`);
  /* Each word on its own, for its own landing; a space between them, as in the name. */
  el.name.replaceChildren(...String(name).split(/\s+/).filter(Boolean).flatMap((w) => [Object.assign(document.createElement("span"), { textContent: w }), " "]));
  const named = [...el.name.children];
  el.row.replaceChildren(...[...before, mini].map((svg) => {
    const m = document.createElement("div");
    m.className = "m-mini";
    m.innerHTML = String(html`${svg}`);
    return m;
  }));
  const minis = [...el.row.children];
  el["rinks-w"].textContent = count === 1 ? "rink" : "rinks";
  el.said.textContent = "";
  O(el.xp, 0);
  el.xp.hidden = true;
  let earned = 0;

  el.go.style.visibility = "hidden";
  dlg.showModal();
  dlg.scrollTop = 0;
  /* A long name gets smaller letters, then a second line. */
  for (let size = 46; size >= 22; size -= 2) {
    el.name.style.fontSize = `${size}px`;
    if (el.name.scrollHeight <= 60 && el.name.scrollWidth <= el.name.clientWidth) break;
  }

  /* The drawing's 390 by 844 fits inside the screen, centred; the canvases reach its edges, and a little past them, so a
     shake never shows what's behind. */
  const PAST = 32, layers = [["back", drawBack], ["mid", drawMiddle], ["front", drawFront]];
  let box = null, scale = 1, dpr = 1, left = 0, top = 0;
  const fit = () => {
    const w = dlg.clientWidth, h = dlg.clientHeight;
    scale = Math.min(w / W, h / H);
    dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    left = (w - W * scale) / 2;
    top = (h - H * scale) / 2;
    T(el.world, `translate(${left}px,${top}px) scale(${scale})`);
    box = { x: -left / scale - PAST, y: -top / scale - PAST, w: w / scale + PAST * 2, h: h / scale + PAST * 2 };
    for (const [id] of layers) {
      const c = el[id];
      c.width = Math.round(box.w * scale * dpr);
      c.height = Math.round(box.h * scale * dpr);
      for (const [p, v] of [["left", box.x], ["top", box.y], ["width", box.w], ["height", box.h]]) c.style[p] = `${v}px`;
    }
  };

  /* Any moment, drawn from its time alone. away: seconds since the button, or null. */
  const seek = (t, away) => {
    const d = t - HIT, u = away ?? 0, gone = k(u, 0, 0.3);
    for (const [id, draw] of layers) {
      const g = el[id].getContext("2d");
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, el[id].width, el[id].height);
      g.setTransform(scale * dpr, 0, 0, scale * dpr, -box.x * scale * dpr, -box.y * scale * dpr);
      draw(g, t, box);
    }
    for (const id of ["back", "mid", "front"]) O(el[id], 1 - k(u, 0.1, 0.45));
    const fall = k(t, 2.45, HIT), lift = k(d, 0.35, 0.7);
    O(el.shadow, d < 0 ? 0.9 * k(t, 1.5, 2.7) : 0);
    T(el.shadow, `scale(${mix(0.2, 1.1, k(t, 1.5, HIT))})`);
    O(el.tool, t < 2.44 || lift >= 1 ? 0 : 1);
    T(el.tool, `translateY(${mix(-620, 40, fall ** 3) - 700 * lift ** 2}px) scale(${mix(1.9, 1, fall ** 3)}) scaleY(${1 - 0.1 * k(d, 0, 0.05) * (1 - k(d, 0.1, 0.25))})`);
    const j = still ? { x: 0, y: 0 } : shakeAt(t);
    T(el.shake, `translate(${j.x}px,${j.y}px)`);
    O(el.flash, d > 0 && !still ? 1 - k(d, 0.04, 0.35) : 0);
    O(el.rays, k(d, 0.6, 1) * (1 - gone));
    T(el.rays, `rotate(${t * 22}deg) scale(${1 + 0.06 * Math.sin(t * 5)})`);

    /* The medal comes up out of the ice, spinning; then it flies to its place on the page. */
    const up = k(d, 0.45, 1.45), fly = io(k(u, 0.15, LEAVE)), sway = up * (1 - fly);
    const to = away === null ? null : place;
    const dx = to ? to.x - 195 : 0, dy = to ? to.y - 300 : 0, end = to ? to.size / 300 : 0.3;
    O(el.medal, d > 0.45 ? (to || away === null ? 1 : 1 - fly) : 0);
    T(el.medal, `translate(${dx * fly}px,${mix(130, 0, out(up)) + dy * fly - 90 * Math.sin(Math.PI * fly)}px) scale(${mix(mix(0.1, 1, back(up)), end, fly) * (1 + 0.02 * Math.sin(t * 5) * sway)})`);
    T(el.spin, `rotateY(${1440 * (out(up) - 1) + 14 * Math.sin((t - 4.3) * 1.6) * sway + 360 * fly}deg) rotateZ(${-5 * up}deg)`);
    T(el.gleam, `translateX(${still ? -120 : mix(-120, 120, k((t - 4.3) % 1.9, 0, 0.7))}%)`);

    words.forEach((e, i) => {
      const p = k(t, 3.95 + i * 0.25, 4.15 + i * 0.25);
      O(e, Math.min(1, p * 3) * (1 - gone));
      T(e, `scale(${mix(4, 1, p ** 2) * (1 + (still ? 0 : 0.03 * Math.sin(t * 6 + i)))}) rotate(${mix(i ? 20 : -20, i ? 2 : -3, p)}deg)`);
    });
    named.forEach((e, i) => {
      const at = 4.55 + (i * 0.6) / Math.max(3, named.length), p = k(t, at, at + 0.2);
      O(e, Math.min(1, p * 3) * (1 - gone));
      T(e, `scale(${mix(3.6, 1, p ** 2)})`);
    });
    for (const [e, at, pop] of [[el.rinks, 5.4, 6.8], [el.xp, 5.6, 6.7]]) {
      const p = k(t, at, at + 0.35);
      O(e, Math.min(1, p * 2) * (1 - gone));
      T(e, `translateY(${mix(60, 0, back(p))}px) scale(${1 + 0.2 * Math.sin(Math.PI * k(t, pop, pop + 0.35))})`);
    }
    el["rinks-n"].textContent = t > 6.95 ? count : count - 1;
    el["xp-n"].textContent = `+${Math.round(earned * out(k(t, 5.8, 6.8)))}`;
    minis.forEach((e, i) => {
      const last = i === minis.length - 1, at = last ? 6.75 : 6 + i * 0.15, p = k(t, at, at + 0.45);
      O(e, Math.min(1, p * 2) * (1 - gone));
      T(e, last ? `translateY(${mix(-330, 0, io(p))}px) scale(${mix(2.4, 1, p)}) rotate(${mix(-200, 3, out(p))}deg)` : `translateX(${mix(i ? 260 : -260, 0, back(p))}px) rotate(${mix(i ? 180 : -180, i ? 4 : -5, out(p))}deg)`);
    });
    const b = k(t, 7.4, 7.75);
    O(el.go, b * (1 - gone));
    T(el.go, `translateY(${mix(60, 0, back(b))}px) scale(${1 + (still ? 0 : 0.025 * Math.sin(t * 6) * b)})`);
  };
  let place = null;

  return new Promise((resolve) => {
    let t = still ? 9 : START, away = null, before = 0, frame = 0, ready = false;
    const finish = () => {
      cancelAnimationFrame(frame);
      removeEventListener("resize", refit);
      dlg.removeEventListener("pointerdown", skip);
      dlg.removeEventListener("keydown", skip);
      dlg.removeEventListener("cancel", cancel);
      el.go.removeEventListener("click", leave);
      if (dlg.open) dlg.close();
      /* The big canvases are given back: a phone keeps little room for them. */
      for (const [id] of layers) el[id].width = el[id].height = 0;
      resolve();
    };
    const refit = () => {
      fit();
      seek(t, away);
    };
    /* The first tap or key goes to the finished screen; the button works from then on. */
    const skip = (e) => {
      if (ready || (e.type === "keydown" && (e.key === "Tab" || e.key === "Escape"))) return;
      e.preventDefault();
      t = Math.max(t, DONE);
    };
    const leave = () => {
      if (!ready || away !== null) return;
      if (still) return finish();
      const r = target();
      place = r && { x: (r.left + r.width / 2 - left) / scale, y: (r.top + r.height / 2 - top) / scale, size: r.width / scale };
      away = 0;
    };
    const cancel = (e) => {
      e.preventDefault();
      finish();
    };
    const go = (now) => {
      /* A slow frame slows the moment down instead of jumping past the hit. */
      const step = before ? Math.min(0.06, (now - before) / 1000) : 0;
      before = now;
      t += step;
      if (away !== null && (away += step) >= LEAVE) return finish();
      seek(t, away);
      if (!ready && t >= DONE) {
        ready = true;
        el.go.focus({ preventScroll: true });
      }
      frame = requestAnimationFrame(go);
    };
    xp.then((n) => {
      earned = n > 0 ? n : 0;
      /* Too late to join in without jumping onto the screen: the finished screen keeps what it has. */
      if (away === null && earned && (still || t < 5.6)) el.xp.hidden = false;
      el.said.textContent = momentWords(name, count, earned);
      if (still) refit();
    }, () => (el.said.textContent = momentWords(name, count, 0)));
    addEventListener("resize", refit);
    dlg.addEventListener("pointerdown", skip);
    dlg.addEventListener("keydown", skip);
    dlg.addEventListener("cancel", cancel);
    dlg.addEventListener("close", finish, { once: true });
    el.go.addEventListener("click", leave);
    fit();
    seek(t, null);
    if (still) {
      ready = true;
      el.go.focus({ preventScroll: true });
    } else {
      dlg.focus({ preventScroll: true });
      frame = requestAnimationFrame(go);
    }
  });
}
