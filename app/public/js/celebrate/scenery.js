/* The drawn places the week's sheet happens in, which your 3-D skater stands in front of (the mix of the old and the new sheets,
   the owner's pick 2027-01-01, design/celebrations-mix.jpg): the arena, lantern night's sky, the sunburst, and the lit-up board
   with its badges. Each is an "art" box in its own units, so everything in it grows and shrinks together, and the drawing goes on
   past the box's sides on a wide screen. Our own shapes, in elements and text only. */

import { el, s, after, ring } from "./party.js";

const svg = (box, cls) => s(null, "svg", { viewBox: box, "aria-hidden": "true", focusable: "false" }, cls);
const shade = (d, tag, id, a, stops) => {
  const g = s(d, tag, { id: `pt-${id}`, ...a });
  for (const [offset, c, o = 1] of stops) s(g, "stop", { offset, "stop-color": c, "stop-opacity": o });
};
const SPARK = "M10 0C11 7 13 9 20 10 13 11 11 13 10 20 9 13 7 11 0 10 7 9 9 7 10 0Z";
const spark = (p, x, y, w, fill, cls) => s(s(p, "g", { transform: `translate(${x} ${y}) scale(${w / 20})` }), "path", { d: SPARK, fill }, cls);
/* The goal ring as part of a drawing. */
function hoop(p, { x, y, r, w, track, color, fill, delay }) {
  const all = 2 * Math.PI * r, len = Math.min(1, fill) * all;
  s(p, "circle", { cx: x, cy: y, r, fill: "none", stroke: track, "stroke-width": w });
  if (len > 0) after(s(p, "circle", { cx: x, cy: y, r, fill: "none", stroke: color, "stroke-width": w, "stroke-linecap": "round", "stroke-dasharray": `${len.toFixed(1)} ${(all + 1).toFixed(1)}`, transform: `rotate(-90 ${x} ${y})` }, "pt-e pt-fill"), delay).style.setProperty("--len", `${len.toFixed(1)}px`);
}
const words = (p, x, y, size, fill, text, more = {}) => (s(p, "text", { x, y, "text-anchor": "middle", "font-size": size, "font-weight": 780, fill, ...more }).textContent = text);
/* "11/3" in the room "3/3" has. */
const fit = (text, size) => (text.length > 3 ? size * 0.76 : size);

/* A box w by h units: the drawing, with room for pictures in front of it. */
function art(w, h, cls) {
  const box = el("div", `pt-art ${cls}`), g = svg(`0 0 ${w} ${h}`);
  box.append(g);
  return { box, g, d: s(g, "defs") };
}

/* ---------- A: the arena ---------- */
const ROSES = [[66, 396, 24, -28], [292, 372, 24, 30], [150, 430, 22, -62], [196, 438, 22, 68], [110, 418, 20, 20], [252, 428, 20, -35]];
function rose(p, [x, y, w, turn]) {
  const g = s(p, "g", { transform: `translate(${x} ${y}) rotate(${turn} ${w / 2} ${w * 0.66}) scale(${w / 30})` });
  for (const [d, fill] of [["M12 18h2l2 22h-2z", "#3f8a4a"], ["M14 28q-7-2-8-7 6 0 8 5z", "#4fa35a"], ["M6 14L15 38 24 14z", "#f2efe6"]]) s(g, "path", { d, fill });
  for (const [cx, cy, r, fill] of [[10, 11, 5, "#e0475a"], [20, 11, 5, "#f08aa0"], [15, 7, 5.5, "#d93a4f"], [15, 7, 2, "#a8233a"]]) s(g, "circle", { cx, cy, r, fill });
  return g;
}
export function arena(f, sessions) {
  const { box, g, d } = art(390, 448, "pt-arena"), all = s(g, "g", { transform: "translate(-22 -77) scale(1.1286)" });
  shade(d, "linearGradient", "beam", { gradientUnits: "userSpaceOnUse", x1: 0, y1: 0, x2: 0, y2: 520 }, [[0, "#fff8dc", 0.55], [1, "#fff8dc", 0]]);
  shade(d, "radialGradient", "ice", {}, [[0, "#e9f5ff", 0.9], [0.6, "#9fc8ea", 0.45], [1, "#5d7fb0", 0]]);
  /* The crowd: one small piece, over and over, as wide as any screen. */
  const crowd = s(d, "pattern", { id: "pt-crowd", width: 20, height: 84, patternUnits: "userSpaceOnUse", y: 108 });
  [[10, 11, 0.36], [0, 31, 0.48], [20, 31, 0.48], [10, 51, 0.64], [0, 71, 0.8], [20, 71, 0.8]].forEach(([cx, cy, opacity]) => s(crowd, "circle", { cx, cy, r: 7, opacity, fill: "#2a3870" }));
  s(all, "rect", { x: -900, y: 108, width: 2200, height: 84, fill: "url(#pt-crowd)" });
  s(all, "rect", { x: -900, y: 196, width: 2200, height: 10, fill: "#1a2250" });
  [[44, 150, 2], [300, 128, 2], [350, 160, 2], [96, 124, 1.5]].forEach(([cx, cy, r], i) => s(all, "circle", { cx, cy, r, fill: "#fff" }, i % 2 ? "pt-tw pt-tw2" : "pt-tw"));
  s(all, "ellipse", { cx: 195, cy: 408, rx: 240, ry: 90, fill: "#24386e" });
  const lights = s(all, "g", { opacity: f.met ? 1 : 0.7 }, "pt-e pt-glow");
  for (const [points, opacity, cls] of [["13,-200 22,-200 230,520 110,520", 0.55, "pt-sway"], ["368,-200 377,-200 280,520 160,520", 0.55, "pt-sway pt-sway2"], ["192,-200 198,-200 260,520 130,520", 0.7, null]]) s(lights, "polygon", { points, opacity, fill: "url(#pt-beam)" }, cls);
  s(lights, "ellipse", { cx: 195, cy: 400, rx: 200, ry: 60, fill: "url(#pt-ice)" });
  s(all, "path", { d: "M128 310h134l10 10v74h-154v-74z", fill: "#efe9da" });
  s(all, "path", { d: "M128 310h134l10 10h-154z", fill: "#fff" });
  hoop(all, { x: 195, y: 357, r: 30, w: 8, track: "#ddd3ba", color: "#e0a92e", fill: f.fill, delay: 0.5 });
  words(all, 195, 364, fit(f.ringText, 20), "#0e2347", f.ringText);
  ROSES.slice(0, sessions ? Math.min(ROSES.length, sessions + 1) : 0).forEach((r, i) => after(s(s(all, "g"), "g", {}, "pt-e pt-toss"), 1 + i * 0.13).append(rose(null, r)));
  if (sessions) [[110, 238, 14], [262, 224, 18], [236, 288, 10], [140, 280, 10]].slice(0, f.met ? 4 : 2).forEach(([x, y, w], i) => spark(all, x, y, w, "#f4c04e", i % 2 ? "pt-tw pt-tw2" : "pt-tw"));
  return box;
}

/* ---------- B: lantern night ---------- */
const BURSTS = [[62, 139, 0.95, "#ffcf6b"], [338, 123, 0.9, "#ff8aa6"], [306, 207, 0.55, "#8fe3d6"], [100, 219, 0.5, "#b8a6ff"]];
/* One lantern for each week in a row, seven at most, on a string that goes on past both sides. */
export const MOST = 7;
const hang = (x) => 12 + 118 * (x / 390) * (1 - x / 390);
export function lanternSky(f, sessions) {
  const { box, g, d } = art(390, 402, "pt-sky");
  shade(d, "linearGradient", "warm", {}, [[0, "#f29a2e"], [0.5, "#ffe08a"], [1, "#f08a22"]]);
  shade(d, "linearGradient", "frost", {}, [[0, "#8fc4ee"], [0.5, "#f2fbff"], [1, "#7fb2e4"]]);
  shade(d, "radialGradient", "glow", {}, [[0, "#ffc766", 0.75], [1, "#ffb04a", 0]]);
  shade(d, "radialGradient", "moon", {}, [[0, "#fff9e6"], [0.7, "#fbe6b0"], [1, "#f4c04e"]]);
  /* Fireworks, more of them the more you skated. */
  BURSTS.slice(0, sessions ? Math.min(4, sessions + 1) : 0).forEach(([x, y, k, stroke], i) => {
    const b = after(s(s(g, "g", { transform: `translate(${x} ${y}) scale(${k})`, stroke, "stroke-linecap": "round" }), "g", {}, "pt-e pt-burst"), 1.3 + i * 0.35);
    s(b, "path", { d: "M0-10V-40M0 10V40M-10 0H-40M10 0H40M7-7L28-28M-7-7L-28-28M7 7L28 28M-7 7L-28 28", "stroke-width": 3 });
    s(b, "path", { d: "M4-16L13-38M-4 16L-13 38M16 4L38 13M-16-4L-38-13M-4-16L-13-38M4 16L13 38M16-4L38-13M-16 4L-38 13", "stroke-width": 2, opacity: 0.7 });
  });
  /* The goal ring is the moon. */
  s(g, "circle", { cx: 195, cy: 131, r: 70, fill: "url(#pt-glow)", opacity: f.met ? 0.8 : 0.45 });
  s(g, "circle", { cx: 195, cy: 131, r: 38, fill: "url(#pt-moon)" });
  hoop(g, { x: 195, y: 131, r: 45, w: 7, track: "rgba(255, 255, 255, 0.24)", color: "#ffd36b", fill: f.fill, delay: 0.3 });
  words(g, 195, 139, fit(f.ringText, 23), "#4a2a10", f.ringText);
  const a = -390, z = 780, slope = (118 / 390) * (1 - (2 * a) / 390);
  s(g, "path", { d: `M${a} ${hang(a)}Q195 ${(hang(a) + (slope * (z - a)) / 2).toFixed(1)} ${z} ${hang(z)}`, fill: "none", stroke: "#c9a877", "stroke-width": 1.6 });
  const lit = Math.min(MOST, f.streak), gap = Math.min(73, 320 / Math.max(1, lit - 1));
  for (let i = 0; i < lit; i++) {
    const x = 195 + (i - (lit - 1) / 2) * gap, cold = f.held && i === lit - 1, b = after(s(s(g, "g", { transform: `translate(${x.toFixed(1)} ${hang(x).toFixed(1)})` }), "g", {}, "pt-e pt-light"), 0.4 + i * 0.16), cap = cold ? "#47688f" : "#8a4b1c";
    if (!cold) s(b, "circle", { cx: 0, cy: 27, r: 32, fill: "url(#pt-glow)" });
    for (const r of [{ x: -12, y: 11, width: 24, height: 32, rx: 9, fill: `url(#pt-${cold ? "frost" : "warm"})` }, { x: -0.8, y: 0, width: 1.6, height: 9, fill: "#e9d3a6" }, { x: -7.5, y: 8, width: 15, height: 5, rx: 2, fill: cap }, { x: -7.5, y: 41, width: 15, height: 4.5, rx: 2, fill: cap },
      { x: -6, y: 17, width: 4, height: 19, rx: 2, fill: "#fff", opacity: 0.55 }]) s(b, "rect", r);
  }
  return box;
}

/* ---------- C: you did it! ---------- */
const RIBBONS = [["M120 243C80 203 60 233 40 193 24 163 50 143 30 113", "#8fe3d6"], ["M268 239C310 193 330 233 350 183 362 153 340 139 360 103", "#ff8aa6"], ["M130 347C96 371 66 339 34 363", "#ffd36b"], ["M262 347C296 371 326 339 358 363", "#b8a6ff"]];
export function sunburst(f) {
  const { box, g, d } = art(390, 430, "pt-burstbox"), rays = s(s(g, "g", { transform: "translate(195 283)", opacity: f.met ? 0.2 : 0.11 }), "g", {}, "pt-spin");
  shade(d, "radialGradient", "sun", {}, [[0, "#fff2c4", 0.95], [0.5, "#ffd36b", 0.35], [1, "#ffd36b", 0]]);
  shade(d, "linearGradient", "gold", { x1: 0, y1: 0, x2: 1, y2: 1 }, [[0, "#fff1b0"], [0.5, "#ffc94a"], [1, "#ff8a3a"]]);
  for (let a = 0; a < 360; a += 30) s(rays, "path", { d: "M0 0L-44-1000H44z", fill: "#fff", transform: `rotate(${a})` });
  s(g, "circle", { cx: 195, cy: 283, r: 150, fill: "url(#pt-sun)", opacity: f.met ? 1 : 0.55 });
  if (f.met) {
    RIBBONS.forEach(([path, stroke], i) => after(s(g, "path", { d: path, stroke, fill: "none", "stroke-width": 7, "stroke-linecap": "round", pathLength: 1 }, "pt-e pt-unfurl"), 1 + i * 0.1));
    for (const [x, y, fill, r] of [[60, 73, "#ffd36b", 30], [320, 63, "#8fe3d6", -20], [90, 323, "#fff", 60], [300, 323, "#ffd36b", -50], [40, 283, "#ff8aa6", 15], [346, 273, "#fff", 75]]) s(g, "rect", { x, y, width: 10, height: 5, fill, transform: `rotate(${r} ${x + 5} ${y + 2})` });
  }
  s(g, "circle", { cx: 195, cy: 283, r: 82, fill: "#3b1554", opacity: 0.35 });
  hoop(g, { x: 195, y: 283, r: 72, w: 20, track: "rgba(255, 255, 255, 0.24)", color: "url(#pt-gold)", fill: f.fill, delay: 0.2 });
  s(g, "circle", { cx: 195, cy: 283, r: 58, fill: "#fff8ea" });
  words(g, 195, 299, fit(f.ringText, 44), "#3b1554", f.ringText, { "font-weight": 860 });
  words(g, 195, 321, 12, "#8a2c5c", "GOAL RING", { "letter-spacing": 1.5 });
  [[98, 193, 26, "#fff"], [270, 191, 30, "#fff"], [286, 331, 20, "#fff"], [86, 335, 18, "#fff"], [60, 243, 14, "#ffe27a"], [320, 263, 14, "#ffe27a"]].slice(0, f.met ? 6 : 2).forEach(([x, y, w, c], i) => spark(g, x, y, w, c, i % 2 ? "pt-tw pt-tw2" : "pt-tw"));
  return box;
}

/* ---------- D: the scoreboard ---------- */
/* The two lamps it hangs under. */
export function lamps() {
  const g = svg("0 0 390 300", "pt-lamps"), d = s(g, "defs");
  shade(d, "linearGradient", "lamp", { x1: 0, y1: 0, x2: 0, y2: 1 }, [[0, "#fff8dc", 0.2], [1, "#fff8dc", 0]]);
  for (const x of [34, 356]) {
    s(g, "path", { d: `M${x - 26} 64H${x + 26}L${x + 70} 260H${x - 70}z`, fill: "url(#pt-lamp)" });
    s(g, "path", { d: `M${x}-160V44`, stroke: "#3a3046", "stroke-width": 4 });
    s(g, "path", { d: `M${x - 16} 44h32l-6 18h-20z`, fill: "#2e2836", stroke: "#4a3f55", "stroke-width": 2 });
    s(g, "ellipse", { cx: x, cy: 63, rx: 9, ry: 4, fill: "#ffe7a8" });
  }
  return g;
}
/* rows: [["Sessions", 3, show], ...], the last one big. Gives the board and its numbers, which the sheet rolls up. */
export function board({ head, f, rows }) {
  const b = el("div", "pt-board"), top = el("div", "pt-bhead"), goal = el("div", "pt-bring"), state = el("div"), rolls = [];
  top.append(...head.map((x) => el("span", null, x)));
  state.append(el("span", null, "Goal ring"), el("span", f.met ? "pt-closed" : null, f.met ? "Closed" : f.short ? "Not closed" : `${f.count} of ${f.goal}`));
  goal.append(ring({ size: 76, r: 30, w: 9, fill: f.fill, color: "#ffb347", track: "rgba(255, 179, 71, 0.2)", text: f.ringText, delay: 0.2 }), state);
  b.append(top, goal);
  rows.forEach(([name, value, show], i) => {
    const row = el("div", i === rows.length - 1 ? "pt-sum" : "pt-brow"), v = el("b", null, show(value));
    row.append(el("span", null, name), v);
    rolls.push({ v, value, show });
    b.append(row);
  });
  return { board: b, rolls };
}
/* What was earned, three at most: the ring closed (or, on a small week, showing up), the weeks in a row, a first landing. */
export function badgesFor(f, first) {
  return [f.met ? "ring" : f.count > 0 ? "showed" : null, f.streak >= 2 && (f.met || f.held) ? "streak" : null, first ? "first" : null, f.held ? "freeze" : null].filter(Boolean).slice(0, 3);
}
export function badge(id, f) {
  const g = svg("0 0 124 136", "pt-badge");
  if (id === "streak") {
    s(g, "path", { d: "M62 4L112 22V70C112 102 88 122 62 132 36 122 12 102 12 70V22z", fill: "#2a1d3a", stroke: "#ffb347", "stroke-width": 4 });
    flame(s(g, "g", { transform: "translate(40 20) scale(1.84)" }));
    words(g, 62, 92, 26, "#ffcf6b", String(f.streak));
    words(g, 62, 110, 12.5, "#ffcf6b", "IN A ROW");
  } else if (id === "first") {
    const p = s(g, "g", { transform: "translate(1 4) scale(1.1)" });
    s(p, "path", { d: "M30 88l-8 28 14-6 6 10 8-28zM80 88l8 28-14-6-6 10-8-28z", fill: "#d9382c" });
    s(p, "path", { d: "M55 4l12 10 15-3 4 15 14 7-6 14 6 14-14 7-4 15-15-3-12 10-12-10-15 3-4-15-14-7 6-14-6-14 14-7 4-15 15 3z", fill: "#f4c04e" });
    s(p, "circle", { cx: 55, cy: 46, r: 32, fill: "#fff4d0" });
    words(p, 55, 43, 15, "#7a4a10", "FIRST");
    words(p, 55, 59, 13, "#3a2410", "LANDED");
  } else {
    const c = id === "freeze" ? "#8fd0ff" : "#ff6a5c", [a, b] = { ring: ["RING", "CLOSED"], showed: ["SHOWED", "UP"], freeze: ["FREEZE", "HELD"] }[id];
    s(g, "circle", { cx: 62, cy: 68, r: 56, fill: "none", stroke: c, "stroke-width": 5 });
    s(g, "circle", { cx: 62, cy: 68, r: 47, fill: "none", stroke: c, "stroke-width": 2 });
    words(g, 62, 65, 18, c, a);
    words(g, 62, 85, 18, c, b);
  }
  return g;
}

/* ---------- the two small facts under every look ---------- */
function flame(p) {
  s(p, "path", { d: "M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-6 1-9z", fill: "#ff7a3a" });
  s(p, "path", { d: "M12 12c1 2 3 3 3 5a3 3 0 0 1-6 0c0-1 1-2 1.5-2.5.2 1 .8 1.5 1.5 1.5 0-1.5-.5-2.5 0-4z", fill: "#ffd36b" });
}
function flake(p) {
  s(p, "path", { d: "M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10.5l4 .5-1.5 3.5M20 13.5l-4-.5 1.5-3.5M4 13.5l4-.5-1.5-3.5M20 10.5l-4 .5 1.5 3.5", stroke: "#bfe6ff", "stroke-width": 2.2, "stroke-linecap": "round", fill: "none" });
}
/* list: [["flame" or "flake", "5 weeks in a row"], ...] */
export function pills(list) {
  const p = el("p", "pt-facts");
  for (const [id, text] of list) {
    const one = el("span"), i = svg("0 0 24 24");
    (id === "flame" ? flame : flake)(i);
    one.append(i, text);
    p.append(one);
  }
  return p;
}
