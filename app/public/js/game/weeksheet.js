/* The week sheet as a party (the owner, 2026-12-13: "Lets do all of them. Each screen is selected each rotating week.",
   design/week-sheet-party.html). Four looks, one a week in turn by the week's Monday, so a week always shows the same
   one, even reopened from Sessions:
     A your own podium: the arena dims, spotlights find your skater on a podium of one, the goal ring is the medal on
       the block, and flowers and plush land on the ice, one per session;
     B lantern night on your pond: the goal ring is the moon, one lantern per week in a row (a pale frost lantern for a
       week a freeze held), snowflakes for the freezes left, one firework per session;
     C You did it!: a sunset, the ring throwing off sparkles and ribbons, stickers landing at a slant;
     D scores are in: the rink's board rolls up row by row, then only the stamps earned slam down under it.
   Each has its kind small-week version, and the line under the headline comes from one table for all four, by the kind
   of week. Every scene is drawn here in code, our own look. A tap skips to the finished scene; with Reduce Motion the
   finished scene is simply there. Nothing is put on the page as markup, and no style attribute is written (the page's
   rules allow only its own style files): delays and lengths go in as CSS variables. */

import { hours } from "../season/model.js";
import { DEFAULT_GOAL } from "../season/week.js";

const NS = "http://www.w3.org/2000/svg";
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
/* An SVG element with its attributes, put in parent. */
const s = (parent, tag, attrs = {}, cls) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  if (cls) n.setAttribute("class", cls);
  parent?.append(n);
  return n;
};
const vars = (n, o) => {
  for (const [k, v] of Object.entries(o)) n.style.setProperty(`--${k}`, v);
  return n;
};
const at = (n, delay) => vars(n, { d: `${delay.toFixed(2)}s` });
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
/* "2 hours 15 minutes", for a screen reader, where the screen shows "2h 15m". */
const spokenTime = (min) => [Math.floor(min / 60) && many(Math.floor(min / 60), "hour"), min % 60 && many(min % 60, "minute")].filter(Boolean).join(" ") || "0 minutes";
const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen",
  "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const word = (n) => (n >= 0 && n <= 20 ? WORDS[n] : String(n));
const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);

/* ---------- which look, and what kind of week (pure, tested) ---------- */

export const LOOKS = ["podium", "lanterns", "didit", "scores"];
/* A fixed Monday the turn counts from. */
const FIRST_MONDAY = "2024-01-01";
const DAY = 86400000;

/* The look for a week, from its Monday: weeks since a fixed Monday, in turn A, B, C, D. Any day of the week gives its
   week's look. */
export function lookFor(monday) {
  const days = Math.floor((Date.parse(`${monday}T00:00:00Z`) - Date.parse(`${FIRST_MONDAY}T00:00:00Z`)) / DAY);
  const n = Math.floor(days / 7);
  return LOOKS[((n % 4) + 4) % 4];
}

/* What the sheet needs to know about the week. ring: season/week.js's ringFor(), or null (signed out, or the account
   can't be reached), when the ring counts the log's sessions against the usual goal of 3 and the run is weeks in a row
   with a session. kind is one of: closed, first (one closed ring in a row: the first ever or a run starting again,
   so its words suit both), close (two or more, not closed), one, freeze (no sessions, a freeze held the run), none,
   sofar (this week, not closed yet). */
export function weekFacts(t, ring) {
  const goal = Math.max(1, ring?.goal || DEFAULT_GOAL);
  const count = Math.max(0, ring ? ring.count ?? t.sessions : t.sessions);
  const met = ring ? Boolean(ring.met) : count >= goal;
  let streak = Math.max(0, (ring ? ring.streak : t.inARow) || 0);
  if (met) streak = Math.max(1, streak);
  const freezes = ring && ring.freezes != null ? ring.freezes : null;
  /* A week gone by with the ring not closed and the run still going: a freeze was used on it. */
  const held = Boolean(ring) && !met && !t.thisWeek && streak > 0;
  const kind = met ? (streak <= 1 ? "first" : "closed") : t.thisWeek ? "sofar" : count === 0 ? (held ? "freeze" : "none") : count === 1 ? "one" : "close";
  return { goal, count, met, streak, freezes, held, kind, fill: met ? 1 : Math.min(1, count / goal),
    ringText: met && ring && ring.count == null ? "✓" : `${count}/${goal}` };
}

const NTH = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth",
  "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth"];
const nth = (n) => NTH[n] || `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;
/* A closed ring's line fits its look's scene: only B has lanterns. */
const CLOSED = {
  podium: (n) => `${cap(word(n))} weeks in a row. The flowers are yours.`,
  lanterns: (n) => `${cap(word(n))} weeks in a row. Every lantern is a week you showed up.`,
  didit: (n) => `Ring closed for the ${nth(n)} week running. Future you is going to love this.`,
  scores: (n) => `${cap(word(n))} weeks in a row on the board. Same again next week?`,
};
/* The line under the headline (the drawing's "lines for each kind of week"): the same in all four looks, except a
   closed ring's, which fits each scene. */
export function weekLine(f, look = "lanterns") {
  switch (f.kind) {
    case "closed": return (CLOSED[look] || CLOSED.lanterns)(f.streak);
    case "first": return "Ring closed. This is how streaks start.";
    case "close": return `So close. ${cap(word(f.count))} sessions is a real week of skating.`;
    case "one": return "One session still counts. Next week, two?";
    case "freeze": return `Your freeze kept your ${many(f.streak, "week")} safe. Back at it Monday?`;
    case "none": return "Rest weeks happen. The pond will be here.";
    default: {
      const left = Math.max(1, f.goal - f.count);
      return `${cap(word(left))} more ${left === 1 ? "session" : "sessions"} to close your ring this week.`;
    }
  }
}

/* Each look's own headline, by the kind of week. "\n" is a line break as drawn. */
const HEADS = {
  podium: { closed: "Take a bow", first: "Take a bow", close: "Flowers for you", one: "You earned a rose", freeze: "Your spot is saved", none: "Take a breath", sofar: "Warming up" },
  lanterns: { closed: "The whole pond\ncame out for you", first: "Your lantern\nis lit", close: "The pond\nis glowing", one: "You still\nlit a lantern",
    freeze: "A frost lantern\nsaved your streak", none: "A quiet night\non the pond", sofar: "The lanterns\nare going up" },
  didit: { closed: "You did\nit!", first: "You did\nit!", close: "So\nclose!", one: "You showed\nup!", freeze: "Still\ngoing!", none: "Rest\ncounts!", sofar: "Keep\ngoing!" },
  scores: { closed: "The scores are in", first: "The scores are in", close: "Every score counts", one: "Every score counts", freeze: "Your streak is safe", none: "A rest week on the board", sofar: "The scores so far" },
};
export const headline = (look, kind) => HEADS[look][kind];

/* The longer list behind "Whole week": counts only. */
export function wholeWeek(t, ring) {
  const rows = [
    ["Days on the ice", String(t.days)],
    ["Rinks", String(t.rinks), t.topRink && t.rinks > 1 ? `mostly at ${t.topRink.name}` : t.topRink ? t.topRink.name : null],
    ["Skills practiced", String(t.skills)],
    ["Jumps and moves landed", String(t.landed)],
  ];
  if (t.ratedUp.length) rows.push(["Skills rated higher", String(t.ratedUp.length)]);
  if (t.firsts.length) rows.push(["First landings", String(t.firsts.length)]);
  if (t.runs.all) rows.push(["Program runs", String(t.runs.all), `${t.runs.clean} clean`]);
  if (ring?.offIce) rows.push(["Off the ice", String(ring.offIce)]);
  if (t.longest) rows.push(["Longest session", hours(t.longest.minutes)]);
  return rows;
}

const SHORT = (day, year) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" });
/* "30 Nov to 6 Dec"; across two years, both years. */
export function shortSpan(week) {
  const two = week.start.slice(0, 4) !== week.end.slice(0, 4);
  return `${SHORT(week.start, two)} to ${SHORT(week.end, two)}`;
}
/* The week's number in its year, as a rink's board would show it (ISO: the year of its Thursday). */
export function weekNumber(monday) {
  const thu = new Date(Date.parse(`${monday}T00:00:00Z`) + 3 * DAY);
  const jan1 = Date.UTC(thu.getUTCFullYear(), 0, 1);
  return Math.floor((thu - jan1) / DAY / 7) + 1;
}
const clock = (min) => {
  const m = Math.max(0, Math.round(min || 0));
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
};

/* Reduce Motion asked for on this phone. */
export const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- drawn pieces ---------- */

/* Our own shapes, once per sheet: the flame, the snowflake, a sparkle, a rose, Puddle the pond seal, a star plush, a
   firework, and the gradients. */
function defs(root) {
  const d = s(root, "defs");
  const sym = (id, box, parts) => {
    const y = s(d, "symbol", { id: `wk-${id}`, viewBox: box });
    for (const [tag, a] of parts) s(y, tag, a);
    return y;
  };
  sym("flame", "0 0 24 24", [["path", { d: "M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-6 1-9z", fill: "#ff7a3a" }],
    ["path", { d: "M12 12c1 2 3 3 3 5a3 3 0 0 1-6 0c0-1 1-2 1.5-2.5.2 1 .8 1.5 1.5 1.5 0-1.5-.5-2.5 0-4z", fill: "#ffd36b" }]]);
  const flake = sym("flake", "0 0 24 24", []);
  const fg = s(flake, "g", { stroke: "#bfe6ff", "stroke-width": 2.2, "stroke-linecap": "round", fill: "none" });
  s(fg, "path", { d: "M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7" });
  s(fg, "path", { d: "M9 4l3 3 3-3M9 20l3-3 3 3M4 10.5l4 .5-1.5 3.5M20 13.5l-4-.5 1.5-3.5M4 13.5l4-.5-1.5-3.5M20 10.5l-4 .5 1.5 3.5" });
  sym("spark", "0 0 20 20", [["path", { d: "M10 0 C11 7 13 9 20 10 C13 11 11 13 10 20 C9 13 7 11 0 10 C7 9 9 7 10 0Z" }]]);
  sym("rose", "0 0 30 40", [["path", { d: "M15 40 L13 18", stroke: "#3f8a4a", "stroke-width": 2 }], ["path", { d: "M14 28 q-7 -2 -8 -7 q6 0 8 5z", fill: "#4fa35a" }],
    ["path", { d: "M6 14 L15 38 L24 14z", fill: "#f2efe6" }], ["circle", { cx: 10, cy: 11, r: 5, fill: "#e0475a" }], ["circle", { cx: 20, cy: 11, r: 5, fill: "#f08aa0" }],
    ["circle", { cx: 15, cy: 7, r: 5.5, fill: "#d93a4f" }], ["circle", { cx: 15, cy: 7, r: 2, fill: "#a8233a" }]]);
  sym("seal", "0 0 40 32", [["ellipse", { cx: 20, cy: 20, rx: 17, ry: 12, fill: "#cfd8e6" }], ["ellipse", { cx: 20, cy: 23, rx: 10, ry: 6, fill: "#eef2f8" }],
    ["circle", { cx: 14, cy: 16, r: 2, fill: "#1b2235" }], ["circle", { cx: 26, cy: 16, r: 2, fill: "#1b2235" }], ["ellipse", { cx: 20, cy: 20, rx: 2.4, ry: 1.6, fill: "#1b2235" }],
    ["path", { d: "M4 26 q-3 4 2 5 q3 -2 3 -4z M36 26 q3 4 -2 5 q-3 -2 -3 -4z", fill: "#b5c1d3" }],
    ["circle", { cx: 11, cy: 20, r: 2, fill: "#f4a3b4", opacity: 0.7 }], ["circle", { cx: 29, cy: 20, r: 2, fill: "#f4a3b4", opacity: 0.7 }]]);
  sym("star", "0 0 40 40", [["path", { d: "M20 2 L25 14 L38 15 L28 24 L31 37 L20 30 L9 37 L12 24 L2 15 L15 14Z", fill: "#ffd36b", stroke: "#d99a2b", "stroke-width": 2, "stroke-linejoin": "round" }],
    ["circle", { cx: 16, cy: 19, r: 1.8, fill: "#3a2410" }], ["circle", { cx: 24, cy: 19, r: 1.8, fill: "#3a2410" }],
    ["path", { d: "M17 23 q3 3 6 0", stroke: "#3a2410", "stroke-width": 1.6, fill: "none", "stroke-linecap": "round" }]]);
  const burst = sym("burst", "-42 -42 84 84", []);
  s(s(burst, "g", { "stroke-width": 3, "stroke-linecap": "round" }), "path", { d: "M0 -10 V-40 M0 10 V40 M-10 0 H-40 M10 0 H40 M7 -7 L28 -28 M-7 -7 L-28 -28 M7 7 L28 28 M-7 7 L-28 28" });
  s(s(burst, "g", { "stroke-width": 2, "stroke-linecap": "round", opacity: 0.7 }), "path", { d: "M4 -16 L13 -38 M-4 16 L-13 38 M16 4 L38 13 M-16 -4 L-38 -13 M-4 -16 L-13 -38 M4 16 L13 38 M16 -4 L38 -13 M-16 4 L-38 13" });
  const grad = (tag, id, a, stops) => {
    const g = s(d, tag, { id: `wk-${id}`, ...a });
    for (const [o, c, op = 1] of stops) s(g, "stop", { offset: o, "stop-color": c, "stop-opacity": op });
  };
  grad("radialGradient", "gold", { cx: "35%", cy: "30%" }, [[0, "#fff6d0"], [0.45, "#f4c04e"], [1, "#b9862a"]]);
  grad("linearGradient", "beam", { x1: 0, y1: 0, x2: 0, y2: 1 }, [[0, "#fff8dc", 0.55], [1, "#fff8dc", 0]]);
  grad("radialGradient", "aBg", { cx: "50%", cy: "38%", r: "70%" }, [[0, "#1d2a5c"], [0.5, "#0d1533"], [1, "#05081a"]]);
  grad("radialGradient", "aIce", { cx: "50%", cy: "50%" }, [[0, "#e9f5ff", 0.9], [0.6, "#9fc8ea", 0.45], [1, "#5d7fb0", 0]]);
  grad("linearGradient", "bSky", { x1: 0, y1: 0, x2: 0, y2: 1 }, [[0, "#0f0b2e"], [0.45, "#2b1a55"], [0.7, "#7a3a6a"], [1, "#c8664e"]]);
  grad("linearGradient", "bSkySmall", { x1: 0, y1: 0, x2: 0, y2: 1 }, [[0, "#0f0b2e"], [0.5, "#231a4d"], [0.75, "#4b3068"], [1, "#8a5060"]]);
  grad("radialGradient", "bMoon", {}, [[0, "#fff9e6"], [0.7, "#fbe6b0"], [1, "#f4c04e"]]);
  grad("radialGradient", "bGlow", {}, [[0, "#ffcf7a", 0.9], [1, "#ffcf7a", 0]]);
  grad("linearGradient", "bPond", { x1: 0, y1: 0, x2: 0, y2: 1 }, [[0, "#b9d9f0"], [1, "#6e8fc0"]]);
  grad("radialGradient", "cGlow", {}, [[0, "#fff2c4", 0.95], [0.5, "#ffd36b", 0.35], [1, "#ffd36b", 0]]);
  grad("linearGradient", "cRing", { x1: 0, y1: 0, x2: 1, y2: 1 }, [[0, "#fff1b0"], [0.5, "#ffc94a"], [1, "#ff8a3a"]]);
  grad("radialGradient", "dBg", { cx: "50%", cy: "25%", r: "80%" }, [[0, "#2a1d3a"], [0.6, "#120d1c"], [1, "#07060b"]]);
}
const use = (p, id, x, y, w, h, a = {}, cls) => s(p, "use", { href: `#wk-${id}`, x, y, width: w, height: h, ...a }, cls);
/* A small drawn icon for the words (the flame, a snowflake). */
const icon = (id) => {
  const i = s(null, "svg", { class: "wk-ico", viewBox: "0 0 24 24", "aria-hidden": "true", focusable: "false" });
  use(i, id, 0, 0, 24, 24);
  return i;
};

/* The goal ring: its track and the arc, which fills from nothing at delay unless the scene is finished. */
function ring(p, { cx, cy, r, w, track, color, fill, delay, extra = {} }) {
  s(p, "circle", { cx, cy, r, fill: "none", stroke: track, "stroke-width": w });
  if (fill <= 0) return;
  const C = 2 * Math.PI * r, len = Math.min(1, fill) * C;
  const a = s(p, "circle", { cx, cy, r, fill: "none", stroke: color, "stroke-width": w, "stroke-linecap": "round", "stroke-dasharray": `${len.toFixed(1)} ${(C + 1).toFixed(1)}`,
    transform: `rotate(-90 ${cx} ${cy})`, ...extra }, "wk-e wk-fill");
  vars(at(a, delay), { len: `${len.toFixed(1)}px` });
}

/* Our skater: round face, bun, scarf, arms up. lift: the arms rise at that delay. */
function skater(p, x, y, w, lift) {
  const g = s(p, "g", { transform: `translate(${x} ${y}) scale(${(w / 60).toFixed(4)})` });
  const arm = (d, side) => {
    const a = s(g, "path", { d, stroke: "#f1c7a0", "stroke-width": 6, "stroke-linecap": "round", fill: "none" }, lift != null ? `wk-e wk-arm-${side}` : null);
    if (lift != null) at(a, lift);
  };
  arm("M22 38 L6 10", "l");
  arm("M38 38 L54 10", "r");
  const parts = [["M20 34 h20 l6 34 h-32z", "#1f8f88"], ["M14 68 h32 l3 6 h-38z", "#26a79e"], ["M20 34 h20 v6 h-20z", "#e8604a"], ["M36 38 l6 12 l-5 1 l-4 -11z", "#e8604a"]];
  for (const [d, fill] of parts) s(g, "path", { d, fill });
  s(g, "path", { d: "M25 74 v24 M35 74 v24", stroke: "#2b2f45", "stroke-width": 6, "stroke-linecap": "round" });
  s(g, "path", { d: "M19 99 h11 v5 h-11z M31 99 h11 v5 h-11z", fill: "#fff" });
  s(g, "path", { d: "M18 106 h13 M30 106 h13", stroke: "#c9d3df", "stroke-width": 2 });
  s(g, "circle", { cx: 30, cy: 22, r: 11, fill: "#f1c7a0" });
  s(g, "path", { d: "M19 21 q1 -12 11 -12 q10 0 11 12 q-4 -6 -11 -6 q-7 0 -11 6z", fill: "#3a2418" });
  s(g, "circle", { cx: 30, cy: 8, r: 5, fill: "#3a2418" });
  s(g, "circle", { cx: 26, cy: 23, r: 1.4, fill: "#2b1b12" });
  s(g, "circle", { cx: 34, cy: 23, r: 1.4, fill: "#2b1b12" });
  s(g, "path", { d: "M26 27 q4 4 8 0", stroke: "#2b1b12", "stroke-width": 1.6, fill: "none", "stroke-linecap": "round" });
  s(g, "circle", { cx: 23, cy: 26, r: 2, fill: "#f19a8a", opacity: 0.6 });
  s(g, "circle", { cx: 37, cy: 26, r: 2, fill: "#f19a8a", opacity: 0.6 });
  return g;
}
const stars = (p, pts) => {
  const g = s(p, "g", { fill: "#fff" });
  pts.forEach(([cx, cy, r], i) => s(g, "circle", { cx, cy, r }, i % 2 ? "wk-tw2" : "wk-tw"));
};
const sparks = (p, fill, pts, cls = (i) => (i % 2 ? "wk-tw2" : "wk-tw")) => {
  const g = s(p, "g", { fill });
  pts.forEach(([x, y, w], i) => use(g, "spark", x, y, w, w, {}, cls(i)));
  return g;
};

/* ---------- A: your own podium ---------- */
const GIFTS = [["rose", 58, 368, 30, 40, -25], ["seal", 282, 390, 46, 36, 0], ["rose", 312, 348, 26, 36, 30], ["star", 86, 414, 34, 34, 0], ["rose", 248, 418, 24, 32, 70],
  ["rose", 136, 426, 22, 30, -60], ["seal", 30, 418, 36, 28, 0], ["rose", 204, 440, 22, 30, 20], ["star", 322, 426, 28, 28, 0]];

function podium(sc, f, t) {
  s(sc, "rect", { width: 390, height: 844, fill: "url(#wk-aBg)" });
  const crowd = s(sc, "g", { fill: "#2a3870", opacity: 0.8 });
  [[0, 0, 1], [-10, -20, 0.8], [0, -40, 0.6], [-10, -60, 0.45]].forEach(([dx, dy, op]) => {
    const row = s(crowd, "g", { transform: `translate(${dx} ${dy})`, opacity: op });
    for (let i = 0; i < 20; i++) s(row, "circle", { cx: 10 + i * 20, cy: i % 2 ? 176 + (i % 4 === 1 ? 0 : 1) : 180 + (i % 4 === 2 ? 1 : 0), r: 7 });
  });
  stars(sc, [[44, 150, 2], [300, 128, 2], [182, 140, 1.6], [350, 160, 2], [96, 124, 1.5]]);
  s(sc, "rect", { x: 0, y: 196, width: 390, height: 10, fill: "#1a2250" });
  /* the lights fade up */
  const lights = at(s(sc, "g", {}, "wk-e wk-fade"), 0.1);
  s(lights, "polygon", { points: "40,0 80,0 230,520 110,520", fill: "url(#wk-beam)", opacity: f.met ? 0.55 : 0.4 }, "wk-beam wk-beam-l wk-sway");
  s(lights, "polygon", { points: "310,0 350,0 280,520 160,520", fill: "url(#wk-beam)", opacity: f.met ? 0.55 : 0.4 }, "wk-beam wk-beam-r wk-sway2");
  s(lights, "polygon", { points: "175,0 215,0 260,520 130,520", fill: "url(#wk-beam)", opacity: 0.7 }, "wk-beam");
  /* the ice and the podium of one: yours */
  s(sc, "ellipse", { cx: 195, cy: 408, rx: 240, ry: 90, fill: "#24386e" });
  s(lights, "ellipse", { cx: 195, cy: 400, rx: 200, ry: 60, fill: "url(#wk-aIce)" });
  s(sc, "path", { d: "M128 310 h134 l10 10 v74 h-154 v-74z", fill: "#f4f1ea" });
  s(sc, "path", { d: "M128 310 h134 l10 10 h-154z", fill: "#fff" });
  s(sc, "rect", { x: 118, y: 320, width: 154, height: 74, fill: "url(#wk-gold)", opacity: 0.18 });
  /* the goal ring is the medal on the block */
  ring(sc, { cx: 195, cy: 357, r: 30, w: 8, track: "#e5ddc8", color: "#e0a92e", fill: f.fill, delay: 0.6 });
  s(sc, "text", { x: 195, y: 364, "text-anchor": "middle", "font-size": 20, "font-weight": 800, fill: "#0e2347" }).textContent = f.ringText;
  /* the skater lifts their arms; a gold medal on a closed week */
  skater(sc, 160, 200, 70, 1.4);
  if (f.met) {
    const m = at(s(sc, "g", {}, "wk-e wk-pop"), 1.6);
    s(m, "path", { d: "M187 238 L195 256 L203 238", stroke: "#d9382c", "stroke-width": 3, fill: "none" });
    s(m, "circle", { cx: 195, cy: 259, r: 6, fill: "url(#wk-gold)" });
  }
  /* flowers and plush thrown onto the ice, one per session (a rose first) */
  const n = Math.min(GIFTS.length, Math.max(0, t.sessions));
  GIFTS.slice(0, n).forEach(([id, x, y, w, h, rot], i) => {
    const holder = s(sc, "g", rot ? { transform: `rotate(${rot} ${x + w / 2} ${y + h / 2})` } : {});
    at(use(holder, id, x, y, w, h, {}, "wk-e wk-gift"), 1.9 + i * 0.15);
  });
  if (f.met) sparks(sc, "#f4c04e", [[110, 238, 14], [262, 224, 18], [236, 288, 10], [140, 280, 10]]);
  else if (n) sparks(sc, "#f4c04e", [[262, 224, 14]]);
}

/* ---------- B: lantern night on your pond ---------- */
const FIREWORKS = [[64, 290, 1, "#ffcf6b"], [328, 250, 1, "#ff8aa6"], [330, 350, 0.6, "#8fe3d6"], [112, 222, 0.6, "#b8a6ff"], [276, 196, 0.6, "#ffcf6b"], [40, 372, 0.55, "#ff8aa6"]];
const stringY = (x) => {
  const u = (x + 5) / 400;
  return 392 + 116 * u * (1 - u);
};
function lanterns(sc, f, t) {
  const small = !f.met;
  s(sc, "rect", { width: 390, height: 844, fill: `url(#wk-${small ? "bSkySmall" : "bSky"})` });
  stars(sc, [[30, 70, 1.5], [360, 60, 1.8], [250, 40, 1.2], [120, 200, 1.3], [370, 220, 1.5], [16, 250, 1.2], [60, 280, 1.4]]);
  /* fireworks over the ice, one per session, after the lanterns */
  const lit = Math.min(8, f.streak);
  const fwAt = 1.2 + lit * 0.25;
  FIREWORKS.slice(0, Math.min(FIREWORKS.length, t.sessions)).forEach(([x, y, k, color], i) => {
    const g = s(sc, "g", { transform: `translate(${x} ${y}) scale(${k})`, stroke: color });
    at(use(g, "burst", -42, -42, 84, 84, {}, "wk-e wk-fw"), fwAt + i * 0.5);
  });
  if (t.sessions) sparks(sc, "#ffe7a8", small ? [[300, 250, 10]] : [[40, 300, 10], [300, 250, 12], [230, 300, 8]]);
  /* the goal ring is the moon */
  s(sc, "circle", { cx: 195, cy: 278, r: 66, fill: "url(#wk-bGlow)", opacity: small ? 0.35 : 0.6 });
  s(sc, "circle", { cx: 195, cy: 278, r: 44, fill: "url(#wk-bMoon)" });
  ring(sc, { cx: 195, cy: 278, r: 52, w: 7, track: "rgba(255,255,255,0.18)", color: "#ffd36b", fill: f.fill, delay: 0.3 });
  s(sc, "circle", { cx: 181, cy: 266, r: 5, fill: "#f2dca0", opacity: 0.6 });
  s(sc, "circle", { cx: 209, cy: 294, r: 4, fill: "#f2dca0", opacity: 0.5 });
  s(sc, "text", { x: 195, y: 285, "text-anchor": "middle", "font-size": 22, "font-weight": 800, fill: "#4a2a10" }).textContent = f.ringText;
  const third = { "1/3": "A THIRD OF THE WAY", "2/3": "TWO THIRDS THERE", "1/2": "HALFWAY THERE" };
  s(sc, "text", { x: 195, y: 352, "text-anchor": "middle", "font-size": 13, "font-weight": 800, fill: "#ffe2a8", "letter-spacing": 1.5 }).textContent =
    f.met ? "RING CLOSED" : third[`${f.count}/${f.goal}`] || `${f.count} OF ${f.goal}`;
  /* the string: a lantern per week in a row (the last one pale frost if a freeze held it), then the freezes left */
  s(sc, "path", { d: "M-5 392 Q195 450 395 392", stroke: "#3a2140", "stroke-width": 2, fill: "none" });
  const flakes = Math.min(3, Math.max(0, f.freezes || 0));
  const slots = lit + flakes;
  const xs = Array.from({ length: slots }, (_, i) => (slots === 1 ? 195 : 40 + (i * 310) / Math.max(1, slots - 1)));
  for (let i = 0; i < lit; i++) {
    const x = xs[i], y = stringY(x) + 18, last = i === lit - 1;
    const bob = vars(s(sc, "g", {}, "wk-bob"), { d: `${(-0.5 * i).toFixed(1)}s` });
    s(bob, "path", { d: `M${x} ${stringY(x)} V${y - 10}`, stroke: "#3a2140", "stroke-width": 1.5 });
    if (last && f.held) {
      s(bob, "circle", { cx: x, cy: y, r: 18, fill: "#9fd3f5", opacity: 0.25 });
      s(bob, "rect", { x: x - 9, y: y - 11, width: 18, height: 23, rx: 7, fill: "#bfe6ff" });
      use(bob, "flake", x - 7, y - 8, 14, 14);
      continue;
    }
    const g = at(s(bob, "g", {}, "wk-e wk-lit"), 1.2 + i * 0.25);
    const big = last && f.met;
    s(g, "circle", { cx: x, cy: y, r: big ? 18 : 16, fill: "url(#wk-bGlow)" });
    s(g, "rect", { x: x - (big ? 9 : 8), y: y - (big ? 11 : 10), width: big ? 18 : 16, height: big ? 23 : 20, rx: big ? 7 : 6, fill: big ? "#ffd36b" : i % 3 === 2 ? "#ff8f5a" : "#ffb24a" });
  }
  for (let i = lit; i < slots; i++) use(sc, "flake", xs[i] - 9, stringY(xs[i]) + 8, 18, 18);
  const bits = [f.streak ? `${many(f.streak, "week")} in a row${f.held ? ", kept" : ""}` : "Your lantern is waiting",
    f.held ? "a freeze held it" : f.freezes ? `${many(f.freezes, "freeze")} left` : null].filter(Boolean);
  s(sc, "text", { x: 195, y: 478, "text-anchor": "middle", "font-size": 13, "font-weight": 800, fill: "#ffe2a8" }).textContent = bits.join(" · ");
  /* the village: lit windows, quieter on a small week but still lit */
  s(sc, "path", { d: "M0 560 Q100 520 200 548 T390 536 V600 H0z", fill: "#2a1a3e" });
  const pines = s(sc, "g", { fill: "#1f1530" });
  for (const d of ["M18 560 l14 -40 l14 40z", "M350 552 l16 -48 l16 48z", "M332 560 l10 -30 l10 30z"]) s(pines, "path", { d });
  const win = small ? "#5a4060" : "#ffcf6b";
  s(sc, "path", { d: "M60 556 v-34 l26 -22 l26 22 v34z", fill: "#4a2c3e" });
  s(sc, "path", { d: "M54 524 l32 -28 l32 28 l-4 3 l-28 -24 l-28 24z", fill: "#f3f0ff" });
  s(sc, "rect", { x: 72, y: 530, width: 10, height: 12, fill: "#ffcf6b" });
  s(sc, "rect", { x: 90, y: 530, width: 10, height: 12, fill: win });
  s(sc, "path", { d: "M250 552 v-28 l22 -18 l22 18 v28z", fill: "#55304a" });
  s(sc, "path", { d: "M245 526 l27 -23 l27 23 l-4 3 l-23 -19 l-23 19z", fill: "#f3f0ff" });
  s(sc, "rect", { x: 264, y: 530, width: 16, height: 14, rx: 7, fill: "#ffcf6b" });
  s(sc, "path", { d: "M150 556 v-22 l18 -14 l18 14 v22z", fill: "#3e2640" });
  s(sc, "path", { d: "M146 536 l22 -18 l22 18 l-3 3 l-19 -15 l-19 15z", fill: "#f3f0ff" });
  s(sc, "rect", { x: 162, y: 540, width: 12, height: 10, fill: win });
  if (!small) for (const [cx, cy] of [[86, 536], [272, 536]]) s(sc, "circle", { cx, cy, r: 22, fill: "url(#wk-bGlow)", opacity: 0.4 });
  /* the pond, your skater on it, and Puddle */
  s(sc, "ellipse", { cx: 195, cy: 612, rx: 210, ry: 56, fill: "url(#wk-bPond)" });
  s(sc, "ellipse", { cx: 195, cy: 606, rx: 170, ry: 38, fill: "#d9ecfa", opacity: small ? 0.3 : 0.35 });
  s(sc, "path", { d: small ? "M150 616 c15 -14 45 -14 60 0" : "M120 612 c20 -18 60 -18 75 0 c15 18 55 18 75 0 c-20 -18 -60 -18 -75 0 c-15 18 -55 18 -75 0z",
    stroke: "#fff", "stroke-width": 1.6, fill: "none", opacity: 0.7 });
  if (!small) {
    const glow = s(sc, "g", { fill: "#ffcf6b", opacity: 0.55 });
    for (const [x, y, w, h] of [[78, 600, 6, 22], [270, 602, 7, 22], [164, 604, 5, 16]]) s(glow, "rect", { x, y, width: w, height: h, rx: 3 });
  }
  skater(sc, 200, 560, 30);
  use(sc, "seal", small ? 150 : 96, 600, 26, 20);
}

/* ---------- C: You did it! ---------- */
const SPARKS = [[98, 250, 26], [270, 248, 30], [286, 388, 20], [86, 392, 18], [186, 234, 16]];
const GOLD_SPARKS = [[60, 300, 14], [320, 320, 14], [300, 418, 12]];
function didit(sc, f) {
  const big = f.met, pop = 1.4;
  const rays = s(sc, "g", { opacity: big ? 0.22 : 0.12 }, "wk-rays");
  const rg = s(rays, "g", { fill: "#fff" });
  for (let a = 0; a < 360; a += 30) s(rg, "path", { d: "M195 340 L180 0 L210 0z", transform: `rotate(${a} 195 340)` });
  s(sc, "circle", { cx: 195, cy: 340, r: 150, fill: "url(#wk-cGlow)", opacity: big ? 1 : 0.6 });
  /* ribbons curl out of the ring when it pops */
  if (big) {
    const rb = s(sc, "g", { fill: "none", "stroke-width": 7, "stroke-linecap": "round" });
    [["M120 300 C80 260 60 290 40 250 C24 220 50 200 30 170", "#8fe3d6"], ["M268 296 C310 250 330 290 350 240 C362 210 340 196 360 160", "#ff8aa6"],
      ["M130 404 C96 428 66 396 34 420", "#ffd36b"], ["M262 404 C296 428 326 396 358 420", "#b8a6ff"]]
      .forEach(([d, stroke], i) => at(s(rb, "path", { d, stroke, pathLength: 1 }, "wk-e wk-unfurl"), pop + i * 0.1));
    const conf = at(s(sc, "g", {}, "wk-e wk-fade"), pop);
    for (const [x, y, c, r] of [[60, 130, "#ffd36b", 30], [320, 120, "#8fe3d6", -20], [90, 380, "#fff", 60], [300, 380, "#ffd36b", -50], [40, 340, "#ff8aa6", 15], [346, 330, "#fff", 75]])
      s(conf, "rect", { x, y, width: 10, height: 5, fill: c, transform: `rotate(${r} ${x + 5} ${y + 2})` });
    for (const [cx, cy, r, c] of [[160, 230, 4, "#fff"], [240, 236, 3.5, "#8fe3d6"], [110, 460, 3.5, "#fff"], [286, 462, 4, "#ff8aa6"]]) s(conf, "circle", { cx, cy, r, fill: c });
  }
  /* the ring fills, holds a beat, then pops */
  s(sc, "circle", { cx: 195, cy: 340, r: 82, fill: "#3b1554", opacity: 0.35 });
  ring(sc, { cx: 195, cy: 340, r: 72, w: 20, track: "rgba(255,255,255,0.2)", color: "url(#wk-cRing)", fill: f.fill, delay: 0.2 });
  s(sc, "circle", { cx: 195, cy: 340, r: 58, fill: "#fff8ea" });
  s(sc, "text", { x: 195, y: 356, "text-anchor": "middle", "font-size": 44, "font-weight": 900, fill: "#3b1554" }).textContent = f.ringText;
  s(sc, "text", { x: 195, y: 378, "text-anchor": "middle", "font-size": 12, "font-weight": 800, fill: "#8a2c5c", "letter-spacing": 1.5 }).textContent = "GOAL RING";
  /* sparkles burst outward from it: all of them on a closed ring, a few at a third */
  const out = (pts, fill, from) => {
    const g = s(sc, "g", { fill });
    pts.forEach(([x, y, w], i) => {
      const holder = s(g, "g", {}, i % 2 ? "wk-tw2" : "wk-tw");
      const sp = use(holder, "spark", x, y, w, w, {}, "wk-e wk-out");
      vars(at(sp, from + i * 0.06), { dx: `${(195 - x - w / 2).toFixed(0)}px`, dy: `${(340 - y - w / 2).toFixed(0)}px` });
    });
  };
  out(big ? SPARKS : SPARKS.slice(0, 2), "#fff", pop);
  out(big ? GOLD_SPARKS : GOLD_SPARKS.slice(0, 1), "#ffe27a", pop + 0.2);
}

/* ---------- D: scores are in ---------- */
function scoresScene(sc) {
  s(sc, "rect", { width: 390, height: 844, fill: "url(#wk-dBg)" });
  /* the board's two lights, hung from the roof, shining down on it */
  for (const x of [34, 356]) {
    s(sc, "path", { d: `M${x - 26} 64 L${x + 26} 64 L${x + 70} 260 L${x - 70} 260z`, fill: "url(#wk-beam)", opacity: 0.35 }, "wk-beam");
    s(sc, "path", { d: `M${x} 0 V44`, stroke: "#3a3046", "stroke-width": 4 });
    s(sc, "path", { d: `M${x - 16} 44 h32 l-6 18 h-20z`, fill: "#2e2836", stroke: "#4a3f55", "stroke-width": 2 });
    s(sc, "ellipse", { cx: x, cy: 63, rx: 9, ry: 4, fill: "#ffe7a8" });
  }
  sparks(sc, "#ffcf6b", [[20, 470, 14], [356, 480, 12]]);
}
/* The stamps, only for what was earned, at most three: the ring closed (or, on a small week, showed up), the weeks in
   a row, a first landing, a freeze that held. */
export function stampsFor(f, best) {
  const out = [];
  if (f.met) out.push({ id: "ring" });
  else if (f.count > 0) out.push({ id: "showed" });
  if (f.streak >= 2 && (f.met || f.held)) out.push({ id: "streak", n: f.streak });
  if (best?.kind === "first" && best.skill) out.push({ id: "first", skill: best.skill });
  if (f.held) out.push({ id: "freeze" });
  return out.slice(0, 3);
}
function stampPic(st) {
  const box = { ring: "0 0 124 124", showed: "0 0 124 124", freeze: "0 0 124 124", streak: "0 0 116 136", first: "0 0 110 120" }[st.id];
  const p = s(null, "svg", { viewBox: box, "aria-hidden": "true", focusable: "false" });
  const txt = (x, y, size, fill, text, extra = {}) => (s(p, "text", { x, y, "text-anchor": "middle", "font-size": size, "font-weight": 800, fill, ...extra }).textContent = text);
  if (st.id === "ring" || st.id === "showed" || st.id === "freeze") {
    const c = st.id === "freeze" ? "#8fd0ff" : "#e8463a";
    s(p, "circle", { cx: 62, cy: 62, r: 56, fill: "none", stroke: c, "stroke-width": 5 });
    s(p, "circle", { cx: 62, cy: 62, r: 46, fill: "none", stroke: c, "stroke-width": 2 });
    const [a, b] = { ring: ["RING", "CLOSED"], showed: ["SHOWED", "UP"], freeze: ["FREEZE", "HELD"] }[st.id];
    txt(62, 56, 16, c, a, { "letter-spacing": 1 });
    txt(62, 76, 16, c, b, { "letter-spacing": 1 });
    s(p, "path", { d: "M30 86 h64", stroke: c, "stroke-width": 2 });
  } else if (st.id === "streak") {
    s(p, "path", { d: "M58 4 L108 22 V70 C108 102 84 122 58 132 C32 122 8 102 8 70 V22z", fill: "#2a1d3a", stroke: "#ffb347", "stroke-width": 4 });
    use(p, "flame", 36, 22, 44, 44);
    txt(58, 90, 22, "#ffcf6b", String(st.n), { "font-weight": 900 });
    txt(58, 108, 11, "#ffcf6b", "IN A ROW", { "letter-spacing": 0.5 });
  } else {
    s(p, "path", { d: "M55 4 l12 10 l15 -3 l4 15 l14 7 l-6 14 l6 14 l-14 7 l-4 15 l-15 -3 l-12 10 l-12 -10 l-15 3 l-4 -15 l-14 -7 l6 -14 l-6 -14 l14 -7 l4 -15 l15 3z", fill: "#f4c04e" });
    s(p, "circle", { cx: 55, cy: 55, r: 32, fill: "#fff4d0" });
    txt(55, 50, 11, "#7a4a10", "FIRST");
    const name = st.skill.toUpperCase();
    txt(55, 66, name.length > 9 ? Math.max(6, Math.floor(86 / name.length)) : 13, "#3a2410", name, { "font-weight": 900 });
    s(p, "path", { d: "M30 92 l-8 24 l14 -6 l6 10 l6 -24z M80 92 l8 24 l-14 -6 l-6 10 l-6 -24z", fill: "#d9382c" });
  }
  return p;
}

/* ---------- the sheet ---------- */

function ensureStyles() {
  if ([...document.styleSheets].some((x) => (x.href || "").endsWith("/css/week.css"))) return Promise.resolve();
  return new Promise((ok) => {
    const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: "/css/week.css" });
    link.addEventListener("load", ok);
    link.addEventListener("error", ok);
    document.head.append(link);
  });
}

/* A heading with "\n" as line breaks. */
function heading(tag, cls, text) {
  const h = el(tag, cls);
  text.split("\n").forEach((part, i) => {
    if (i) h.append(el("br"));
    h.append(part);
  });
  return h;
}

/* week: season/week.js's weekFrom(); totals: weekTotals(); best: momentWords() or null, with kind ("first", "rated",
   "longest") and, for a first landing, skill (its short name); ring: ringFor() or null; xp: the week's XP signed in, or
   null; look: one of LOOKS to show another week's look (pictures), else the week's own. first:
   waited for just before it opens. Resolves when closed. */
export async function showWeekSheet({ week, totals: t, best, ring: r, xp, look = lookFor(week.start), first = null }) {
  await ensureStyles();
  await first?.(); // right before it opens, so nothing can come between
  const f = weekFacts(t, r);
  const letter = { podium: "a", lanterns: "b", didit: "c", scores: "d" }[look] || "a";
  return new Promise((resolve) => {
    const dialog = el("dialog", `wk wk-${letter}${f.met ? "" : " wk-small"}${still() ? " wk-still" : ""}`);
    dialog.setAttribute("aria-labelledby", "wk-title");
    dialog.dataset.look = look;
    dialog.dataset.kind = f.kind;
    const sheet = el("div", "wk-sheet");
    const body = el("div", "wk-body");
    const top = el("div", "wk-top");
    const span = shortSpan(week);

    /* The scene, behind the words. */
    const sc = s(null, "svg", { class: "wk-scene", viewBox: "0 0 390 844", "aria-hidden": "true", focusable: "false" });
    defs(sc);
    if (look === "podium") podium(sc, f, t);
    else if (look === "lanterns") lanterns(sc, f, t);
    else if (look === "didit") didit(sc, f);
    else scoresScene(sc);

    const rise = (n, delay) => {
      n.classList.add("wk-e", "wk-rise");
      return at(n, delay);
    };
    const line = el("p", "wk-line", weekLine(f, look));
    const tiles = el("div", "wk-tiles");
    const tile = (big, small) => {
      const d = el("div");
      d.append(el("b", null, big), el("small", null, small));
      tiles.append(d);
      return d;
    };
    tile(String(t.sessions), t.sessions === 1 ? "Session" : "Sessions");
    tile(hours(t.minutes), "On the ice");
    if (xp != null) tile(`+${xp}`, "XP");
    else tile(String(t.skills), t.skills === 1 ? "Skill" : "Skills");
    const facts = el("div", "wk-facts");
    if (f.streak) {
      const a = el("span");
      a.append(icon("flame"), ` ${many(f.streak, "week")} in a row${f.held ? ", kept" : ""}`);
      facts.append(a);
    }
    if (f.freezes != null) {
      const b = el("span");
      for (let i = 0; i < Math.min(3, f.freezes); i++) b.append(icon("flake"));
      b.append(` ${many(f.freezes, "freeze")} left`);
      facts.append(b);
    }
    let bestEl = null;
    if (best) {
      bestEl = el("div", "wk-best");
      bestEl.append(el("b", null, "Best moment:"), ` ${best.title[0].toLowerCase()}${best.title.slice(1)}, ${best.sub}`);
    }
    const h = (text) => {
      const n = heading("h2", null, text);
      n.id = "wk-title";
      return n;
    };
    const head = headline(look, f.kind);

    const rolls = [];
    if (look === "podium") {
      top.append(el("p", "wk-kicker", t.thisWeek ? `This week · ${span}` : `Week of ${span}`), h(head));
      body.append(rise(line, 0.3), rise(tiles, 0.5));
      if (facts.childNodes.length) body.append(rise(facts, 0.7));
      if (bestEl) body.append(rise(bestEl, 0.9));
    } else if (look === "lanterns") {
      top.append(el("p", "wk-kicker", `Your pond · ${span}`), h(head), rise(line, 0.2));
      if (!f.met) [...tiles.children].slice(1).forEach((x) => x.classList.add("wk-dim"));
      body.append(rise(tiles, 0.4));
      if (bestEl) body.append(rise(bestEl, 0.6));
    } else if (look === "didit") {
      const big = h(head);
      big.classList.add("wk-e", "wk-pop");
      at(big, 1.4);
      top.append(big, el("p", "wk-kicker", `${t.thisWeek ? "This week" : "Your week"} · ${span}`));
      [...tiles.children].forEach((x, i) => at(x, 1.9 + i * 0.15).classList.add("wk-e", "wk-stick"));
      body.append(rise(line, 1.6), tiles);
      if (facts.childNodes.length) body.append(rise(facts, 2.4));
      if (bestEl) body.append(rise(bestEl, 2.6));
    } else {
      const k = h(head);
      k.classList.add("wk-kicker");
      const board = el("div", "wk-board");
      const bh = el("div", "wk-bhead");
      bh.append(el("span", "wk-led", `WEEK ${weekNumber(week.start)}`), el("span", "wk-led", span.toUpperCase()));
      const br = el("div", "wk-bring");
      const pic = s(null, "svg", { viewBox: "0 0 76 76", role: "img", "aria-label": `${f.count} of ${f.goal} sessions` });
      ring(pic, { cx: 38, cy: 38, r: 30, w: 9, track: "rgba(255,179,71,0.18)", color: "#ffb347", fill: f.fill, delay: 0.2 });
      s(pic, "text", { x: 38, y: 45, "text-anchor": "middle", "font-size": 20, "font-weight": 800, fill: "#ffe27a", "font-family": "Menlo, monospace" }).textContent = f.ringText;
      const bw = el("div", "wk-led");
      bw.append("GOAL RING", el("br"), f.met ? el("span", "wk-green", "CLOSED") : el("span", null, `${f.count} OF ${f.goal}`));
      br.append(pic, bw);
      board.append(bh, br);
      const row = (k2, value, show) => {
        const d = el("div", "wk-brow");
        const v = el("span", "wk-led", show(value));
        d.append(el("span", "wk-led", k2), v);
        board.append(d);
        rolls.push({ v, value, show });
      };
      row("SESSIONS", t.sessions, String);
      row("ON THE ICE", t.minutes, clock);
      row("WEEKS IN A ROW", f.streak, String);
      const tot = el("div", "wk-total");
      const tv = el("b", "wk-led");
      tot.append(el("span", "wk-led", xp != null ? "XP THIS WEEK" : "SKILLS PRACTICED"), tv);
      board.append(tot);
      rolls.push(xp != null ? { v: tv, value: xp, show: (n) => `+${n}` } : { v: tv, value: t.skills, show: String });
      for (const x of rolls) x.v.textContent = x.show(x.value);
      const stamps = el("div", "wk-stamps");
      const earned = stampsFor(f, best);
      const slamAt = 0.4 + rolls.length * 0.35 + 0.5;
      earned.forEach((st, i) => {
        const w = el("div", "wk-stamp");
        vars(w, { r: ["-12deg", "6deg", "-4deg"][i] });
        const inner = at(el("div", "wk-e wk-slam"), slamAt + i * 0.3);
        inner.append(stampPic(st));
        w.append(inner);
        stamps.append(w);
      });
      stamps.dataset.slams = String(earned.length);
      stamps.dataset.slamAt = String(slamAt);
      const frz = el("p", "wk-frz");
      if (f.held) frz.append(icon("flake"), " A freeze held your streak");
      else if (f.freezes) {
        for (let i = 0; i < Math.min(3, f.freezes); i++) frz.append(icon("flake"));
        frz.append(` ${many(f.freezes, "freeze")} left in your pocket`);
      }
      body.append(k, board);
      if (earned.length) body.append(stamps);
      if (frz.childNodes.length) body.append(frz);
      body.append(rise(line, slamAt + earned.length * 0.3));
      if (bestEl) body.append(rise(bestEl, slamAt + earned.length * 0.3 + 0.2));
    }

    const more = el("ul", "wk-more");
    more.id = "wk-more";
    more.hidden = true;
    for (const [k, v, small] of wholeWeek(t, r)) {
      const li = el("li");
      const val = el("b", null, v);
      if (small) val.append(" ", el("small", null, small));
      li.append(el("span", null, k), val);
      more.append(li);
    }
    const acts = el("div", "wk-acts");
    const whole = el("button", "btn wk-quiet", "Whole week");
    whole.type = "button";
    whole.setAttribute("aria-expanded", "false");
    whole.setAttribute("aria-controls", "wk-more");
    const done = el("button", "btn wk-done", "Done");
    done.type = "button";
    /* The report card for the same week: each session, each skill, and what's next (the owner, 2026-12-22). */
    const card = el("a", "btn wk-quiet", "Report card");
    card.href = `/sessions#report=${week.start}`;
    card.addEventListener("click", () => document.querySelector("dialog.wk-dialog[open], dialog[open]")?.close());
    acts.append(whole, card, done);
    body.append(more, acts);
    /* Said once to a screen reader as the sheet opens, with the final numbers: the scene is hidden from it, and the board's
       numbers count up on screen only (the screen-reader pass, 2026-12-13). */
    const said = el("p", "sr-only");
    said.setAttribute("role", "status");
    const sayWords = [
      head.replace(/\n/g, " ").replace(/([^!?.])$/, "$1."),
      weekLine(f, look),
      `${t.sessions} ${t.sessions === 1 ? "session" : "sessions"}, ${spokenTime(t.minutes)} on the ice${xp != null ? `, ${xp} XP` : `, ${t.skills} ${t.skills === 1 ? "skill" : "skills"}`}.`,
      f.streak ? `${many(f.streak, "week")} in a row.` : "",
      best ? `Best moment: ${best.title[0].toLowerCase()}${best.title.slice(1)}, ${best.sub}.` : "",
    ].filter(Boolean).join(" ").replace(/\.(\s*\.)+/g, ".");
    sheet.append(sc, top, body, said);
    dialog.append(sheet);
    document.body.append(dialog);

    /* D: the board rolls up row by row, then each stamp lands with a small buzz where the phone allows it. */
    const timers = [], frames = [];
    let finished = still();
    const finish = () => {
      finished = true;
      dialog.classList.add("wk-now");
      timers.forEach(clearTimeout);
      frames.forEach(cancelAnimationFrame);
      for (const x of rolls) x.v.textContent = x.show(x.value);
    };
    if (!finished && rolls.length) {
      rolls.forEach((x, i) => {
        x.v.textContent = x.show(0);
        timers.push(setTimeout(() => {
          const t0 = performance.now();
          const step = (now) => {
            const k = Math.min(1, (now - t0) / 700);
            x.v.textContent = x.show(Math.round(x.value * (1 - (1 - k) ** 3)));
            if (k < 1 && !finished) frames.push(requestAnimationFrame(step));
          };
          frames.push(requestAnimationFrame(step));
        }, 400 + i * 350));
      });
      const stampsEl = body.querySelector(".wk-stamps");
      const n = Number(stampsEl?.dataset.slams || 0), t0 = Number(stampsEl?.dataset.slamAt || 0);
      for (let i = 0; i < n; i++)
        timers.push(setTimeout(() => {
          /* Only where the browser allows it: a phone that buzzes, after a tap on the page. */
          if (!finished && !still() && typeof navigator.vibrate === "function" && navigator.userActivation?.hasBeenActive) navigator.vibrate(18);
        }, (t0 + i * 0.3 + 0.3) * 1000));
    }
    sheet.addEventListener("click", (e) => {
      if (!e.target.closest("button, a")) finish();
    });
    whole.addEventListener("click", () => {
      finish();
      more.hidden = !more.hidden;
      whole.textContent = more.hidden ? "Whole week" : "Show less";
      whole.setAttribute("aria-expanded", String(!more.hidden));
    });
    done.addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => {
      finished = true;
      timers.forEach(clearTimeout);
      frames.forEach(cancelAnimationFrame);
      dialog.remove();
      resolve();
    });
    dialog.showModal();
    done.focus({ preventScroll: true });
    dialog.scrollTop = 0; // opening scrolls to its first button on a small phone: the scene comes first
    const sayAt = setTimeout(() => (said.textContent = sayWords), 400); // not in timers: a tap to finish keeps it
    dialog.addEventListener("close", () => clearTimeout(sayAt));
  });
}
