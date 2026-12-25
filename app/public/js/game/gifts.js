/* Everything a level can give, in words and as a picture (design/level-road.jpg, the owner's yes 2026-12-24): blade buddies,
   outfits, moves, trails, ring colors, sticker packs, titles, foil, gold blades and Double XP. The level road, the sheet that
   opens from it and the saved session's new level all draw them from here. Your own skater wears the outfits and does the
   moves, drawn on this device (skill/pictures.js). DOM calls only. */
import { setOf } from "../skill/setlist.js";
import { NAMES, picOf } from "../buddy/list.js";
import { PACKS } from "../pond/stickers.js";
import { el } from "../messages/el.js";

const NS = "http://www.w3.org/2000/svg";
export const S = (tag, a = {}, ...kids) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(a)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
};
export const picture = (src, cls = null) => {
  const i = el("img", cls);
  i.alt = "";
  i.decoding = "async";
  i.src = src;
  return i;
};
export const DOUBLE_PIC = "/img/trophies/double.webp";

const bare = (r) => r.name.replace(/^[^:]+: /, "");
/* What it's called, what kind it is, how it's named after another one of the same level, and how big its picture may be: 3 leads
   a level, 1 rides along, 0 has no picture worth a place on the road. what: a few words for the sheet. */
export function wordsOf(r) {
  switch (r.kind) {
    case "buddy": return { name: NAMES[r.value] || bare(r), kind: "Blade buddy", big: 3, what: "Skates with you on Home" };
    case "set": return { name: setOf(r.value)?.name || bare(r), kind: "Outfit", big: 2, what: "An outfit for your skater" };
    case "move": return { name: bare(r), kind: "Move for your skater", big: 2, what: "Your skater does it on Home" };
    case "trail": return { name: bare(r), kind: "Ice trail", big: 2, what: "The line your blades leave on Home" };
    case "blades": return { name: "Gold blades", kind: "Skates", big: 1, what: "Your skater's blades turn gold" };
    case "colour": return { name: bare(r), kind: "Ring color", also: `${bare(r)} ring`, big: 1, what: "A color for your ring" };
    case "stickers": return { name: bare(r), kind: "Stickers", also: `${bare(r)} stickers`, big: 1, what: "Stickers to leave on friends' ponds" };
    case "foil": return { name: "Foil stamps", kind: "Passport", big: 1, what: "Your passport stamps shine" };
    case "title": return { name: `“${r.value}”`, kind: "Title", big: 0, what: "A title under your name" };
    case "token": return { name: "Double XP", kind: "One day counts twice", big: 1, what: "One day of practice counts twice" };
    default: return { name: "Your skater", kind: "Where you started", big: 2, what: "Where everyone starts" };
  }
}

/* ---------- trails: the line the blade leaves, in its own colors ---------- */

export const TRAILS = {
  frost: ["Frost", ["#e9f7ff", "#8fd0ff", "#4aa8f5"], "flake"], aurora: ["Aurora", ["#6ff5c8", "#4fb8ff", "#a77bff"], "dot"], petals: ["Petals", ["#ffd6e4", "#ff9cc0", "#f56fa0"], "petal"],
  "gold-dust": ["Gold dust", ["#fff3c4", "#ffcf4d", "#f09a1f"], "spark"], fireflies: ["Fireflies", ["#f4ffb8", "#c8f05a", "#7fc93a"], "dot"], snowstorm: ["Snowstorm", ["#ffffff", "#d8e6fa", "#a9c2ea"], "flake"],
  rainbow: ["Rainbow", ["#ff7f8e", "#ffd24a", "#5ad0a0", "#5aa8ff", "#a77bff"], "dot"], starlight: ["Starlight", ["#ffffff", "#ffe9a8", "#b7a4ff"], "spark"],
};
const BIT = {
  flake: () => S("path", { d: "M0-6V6M-5-3L5 3M-5 3L5-3", fill: "none", stroke: "#fff", "stroke-width": 1.7, "stroke-linecap": "round" }), dot: () => S("circle", { r: 3, fill: "#fff", opacity: 0.9 }),
  petal: () => S("path", { d: "M0-6C5-3 4 4 0 6-4 4-5-3 0-6z", fill: "#ffe3ec" }), spark: () => S("path", { d: "M0-7L1.600-1.600 7 0 1.600 1.600 0 7-1.600 1.600-7 0-1.600-1.600z", fill: "#fff8dc" }),
};
const LINE = "M8 92C40 98 66 82 58 62 50 44 24 52 30 34 36 16 66 12 94 14", AT = [[20, 74, 1], [74, 74, 0.9], [76, 40, 1.1], [14, 40, 0.8], [48, 24, 0.7], [90, 30, 0.8], [40, 88, 0.7]];
const box = (...kids) => S("svg", { viewBox: "0 0 104 104", "aria-hidden": "true" }, ...kids);
const shades = (id, colors, a) => S("linearGradient", { id, ...a }, ...colors.map((c, i) => S("stop", { offset: i / (colors.length - 1), "stop-color": c })));
let ids = 0;
export function trailArt(id) {
  const [, colors, bit] = TRAILS[id] || TRAILS.frost, g = `gf${++ids}`, line = { d: LINE, fill: "none", "stroke-linecap": "round" };
  return box(S("defs", {}, shades(g, colors, { x1: 0, y1: 1, x2: 1, y2: 0 })), S("path", { ...line, stroke: `url(#${g})`, "stroke-width": 24, opacity: 0.26 }), S("path", { ...line, stroke: `url(#${g})`, "stroke-width": 11 }), S("path", { ...line, stroke: "#fff", "stroke-width": 2.6, opacity: 0.85 }),
    ...AT.map(([x, y, k], i) => S("g", { transform: `translate(${x} ${y}) scale(${k * 1.15}) rotate(${i * 37})` }, BIT[bit]())));
}
/* Three stickers from the pack. */
function packArt(id) {
  return box(...[[30, 60, -14], [74, 62, 13], [52, 40, -2]].map(([x, y, a], i) => {
    const t = S("text", { y: 10, "text-anchor": "middle", "font-size": 28 });
    t.textContent = (PACKS[id] || PACKS.snowflakes)[i][1];
    return S("g", { transform: `translate(${x} ${y}) rotate(${a})` }, S("circle", { r: 26.5, cy: 1.5, fill: "#1b2550", opacity: 0.14 }), S("circle", { r: 25, fill: "#fff" }), S("circle", { r: 21, fill: ["#dcebff", "#ffe6ee", "#fff1cf"][i] }), t);
  }));
}
function foilArt() {
  const g = `gf${++ids}`;
  return box(S("defs", {}, shades(g, ["#ffd0ea", "#c6d8ff", "#c9ffe9", "#fff3b8", "#e3c6ff"], { x1: 0, y1: 0, x2: 1, y2: 1 })), S("g", { transform: "rotate(-8 52 52)" }, S("rect", { x: 18, y: 18, width: 68, height: 68, rx: 16, fill: `url(#${g})`, stroke: "#fff", "stroke-width": 5 }), S("path", { d: "M52 32l6 13 14 2-10 10 2 14-12-7-12 7 2-14-10-10 14-2z", fill: "#fff", opacity: 0.92 }), S("path", { d: "M26 70L70 22", stroke: "#fff", "stroke-width": 7, opacity: 0.5 })));
}

/* ---------- its picture ---------- */

/* Your skater's pictures are gathered in mine, [{ img, id, outfit }], and drawn together by drawMine. */
export function artOf(r, outfit, mine) {
  const you = (id, more = {}) => {
    const img = el("img", "gf-you");
    img.alt = "";
    mine.push({ img, id, outfit: { ...outfit, ...more } });
    return img;
  };
  switch (r.kind) {
    case "buddy": return picture(picOf(r.value));
    case "set": return you("front", { set: r.value });
    case "move": return you(`move-${r.value}`);
    case "trail": return trailArt(r.value);
    case "stickers": return packArt(r.value);
    case "foil": return foilArt();
    case "token": return picture(DOUBLE_PIC);
    case "blades": return you("front", { blades: "gold" });
    case "colour": {
      const ring = el("i", "gf-ring"), img = el("img");
      img.alt = "";
      if (/^#[0-9a-f]{6}$/.test(r.value)) ring.style.setProperty("--c", r.value);
      mine.push({ img, face: true });
      ring.append(img);
      return ring;
    }
    case "title": return el("b", "gf-title", r.value);
    default: return you("front");
  }
}
export function drawMine(mine, shelf = "gifts") {
  if (!mine.length) return;
  import("../skill/pictures.js").then((m) => {
    for (const x of mine) if (x.face) m.yourFace(x.img).catch(() => {});
    const rest = mine.filter((x) => !x.face);
    return rest.length && m.picturesIn(shelf, rest);
  }).catch(() => {});
}
/* A level's gifts, the biggest first. */
export const inOrder = (gives) => [...gives].sort((a, b) => (a.kind === "token") - (b.kind === "token") || wordsOf(b).big - wordsOf(a).big);
