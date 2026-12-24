/* The level road on the Trophies page (design/new-look-rest-play.jpg and -desk.jpg, the owner's yes 2026-12-23): a path of ice
   with you on it and what each level gives, one round picture a level. It winds down a phone and runs across a computer. The
   sets are worn by your own skater, drawn on this device. DOM calls only. */

import { ROAD, LAST_REWARD, xpTo } from "./rewards.js";
import { setOf } from "../skill/setlist.js";
import { el, hidden } from "../messages/el.js";

const NS = "http://www.w3.org/2000/svg";
const S = (tag, a = {}, ...kids) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(a)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
};
const many = (d, a) => d.map((x) => S("path", { ...a, d: x }));

/* Our own small drawings, on an 80 by 80 square. */
const PACKS = {
  snowflakes: () => [...many(["M32 16v36M16.400 25l31.200 18M16.400 43l31.200-18M26 20l6 5 6-5M26 48l6-5 6 5"], { stroke: "#3f8ff0", "stroke-width": 4.5 }), ...many(["M58 46v20M49.500 51l17 10M49.500 61l17-10"], { stroke: "#9b7bf0", "stroke-width": 3.6 })],
  tracings: () => [...many(["M16 52C26 22 52 60 64 28"], { stroke: "#5b9dff", "stroke-width": 5 }), ...many(["M18 64c14-6 30 4 46-10"], { stroke: "#b693ff", "stroke-width": 5 }), S("path", { d: "m58 12 3 7 7 3-7 3-3 7-3-7-7-3 7-3z", fill: "#f7b731" })],
  "lodge-lights": () => [...many(["M10 26c14 18 46 18 60 0"], { stroke: "#26365e", "stroke-width": 3 }), ...[[19, 37, "#ff7aa0"], [33, 43, "#f7b731"], [48, 43, "#19b38f"], [61, 37, "#5b9dff"]].map(([x, y, c]) => S("path", { d: `M${x} ${y - 3}c6 7 6 15 0 17c-6-2-6-10 0-17z`, fill: c }))],
  "winter-lodge": () => [S("path", { d: "M20 40h40v24H20z", fill: "#c98a55" }), S("path", { d: "M12 42 40 16l28 26z", fill: "#8a4f2e" }), S("path", { d: "M12 42 40 16l28 26-9-2-8-7-7 4-8-5-9 4z", fill: "#dcebff" }), S("path", { d: "M35 64V52a5 5 0 0 1 10 0v12z", fill: "#f7b731" })],
  "pond-friends": () => [S("path", { d: "M40 14c13 0 18 11 18 27S52 68 40 68 22 57 22 41s5-27 18-27z", fill: "#26365e" }), S("path", { d: "M40 30c8 0 11 8 11 18s-4 17-11 17-11-7-11-17 3-18 11-18z", fill: "#eef4ff" }), S("circle", { cx: 34, cy: 28, r: 2.6, fill: "#fff" }), S("circle", { cx: 46, cy: 28, r: 2.6, fill: "#fff" }), S("path", { d: "m35 34 5 6 5-6z", fill: "#f7b731" })],
  aurora: () => [S("circle", { cx: 40, cy: 40, r: 30, fill: "#12183f" }), ...many(["M16 46c10-18 18 4 26-10s14-10 20-8"], { stroke: "#5ff2c9", "stroke-width": 6 }), ...many(["M20 56c10-14 20 2 28-8s8-8 12-8"], { stroke: "#b58cff", "stroke-width": 5 })],
};
const art80 = (...kids) => S("svg", { viewBox: "0 0 80 80", class: "tr-art80", "aria-hidden": "true", fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" }, ...kids);
const ART = {
  stickers: (r) => art80(...(PACKS[r.value] || PACKS.snowflakes)()),
  foil: () => art80(S("circle", { cx: 40, cy: 40, r: 27, fill: "#2a7fc1" }), S("circle", { cx: 40, cy: 40, r: 21, stroke: "#fff", "stroke-width": 2.4, "stroke-dasharray": "3 5" }), S("path", { d: "M22 52 48 22l9 8-26 30z", fill: "#fff", opacity: 0.62 })),
  title: () => art80(S("path", { d: "m28 44-7 24 11-5 6 9 5-24zM52 44l7 24-11-5-6 9-5-24z", fill: "#7a4fd6" }), S("circle", { cx: 40, cy: 33, r: 22, fill: "#f7b731" }), S("path", { d: "m40 19 4 9 10 1-7.500 6.500 2.200 9.800L40 40l-8.700 5.300 2.200-9.800L26 29l10-1z", fill: "#fff" })),
  colour(r) {
    const d = hidden("", "tr-dot");
    if (/^#[0-9a-f]{6}$/.test(r.value)) d.style.setProperty("--c", r.value);
    return d;
  },
};

/* A reward in words: its name, what it is, and the few words that follow another one of the same level. */
const bare = (r) => r.name.replace(/^[^:]+: /, "");
export function wordsOf(r) {
  if (r.kind === "set") return { name: setOf(r.value)?.name || bare(r), what: "An outfit for your skater", and: bare(r) };
  if (r.kind === "colour") return { name: bare(r), what: "A color for your ring", short: "Ring color", and: `${/^[aeiou]/i.test(bare(r)) ? "an" : "a"} ${bare(r).toLowerCase()} ring` };
  if (r.kind === "title") return { name: `“${r.value}”`, what: "A title under your name", short: "Title", and: `“${r.value}”` };
  if (r.kind === "foil") return { name: "Shiny stamps", what: "Your passport stamps shine", short: "Passport", and: "shiny stamps" };
  return { name: bare(r), what: "Stickers for your pond. They come later.", short: "Stickers, coming later", and: `${bare(r)} stickers` };
}
/* One stop for each level that gives something, the outfit first where there is one. */
export function stops(road = ROAD) {
  const by = new Map();
  for (const r of road) by.set(r.level, [...(by.get(r.level) || []), r].sort((a, b) => (b.kind === "set") - (a.kind === "set")));
  return [...by].map(([level, gives]) => ({ level, gives }));
}
/* What a stop says beside its picture. */
export function sayOf({ level, gives }, prog) {
  const [first, ...rest] = gives.map(wordsOf), yours = level <= prog.level;
  return { name: first.name, small: yours ? "Yours" : rest.length ? `and ${rest.map((w) => w.and).join(", ")}` : first.short || "Outfit" };
}

/* The path through the middles of the pictures: straight down a phone, or straight across a computer, at each one. */
export function pathOf(points, across) {
  let d = `M${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1], [u, v] = points[i], h = across ? (u - x) * 0.45 : (v - y) * 0.56;
    d += across ? `C${x + h} ${y} ${u - h} ${v} ${u} ${v}` : `C${x} ${y + h} ${u} ${v - h} ${u} ${v}`;
  }
  return d;
}

/* Fills box. prog: { level, into, need }; whole: every level, not only the next few; across: the computer's; pick(stop, button):
   a tap on one. outfit: what your skater has on under the sets. Gives the stop you're at. */
export function drawRoad(box, prog, { whole, across, pick, outfit }) {
  const all = stops(), past = all.filter((s) => s.level <= prog.level), next = all.filter((s) => s.level > prog.level);
  const you = { you: true, level: prog.level }, more = prog.level >= LAST_REWARD ? [{ more: true, level: prog.level + 1 }] : [];
  const list = whole || across ? [...past, you, ...next, ...more] : [you, ...next.slice(0, 3), ...more];
  const STEP = across ? 186 : 140, wide = across ? list.length * STEP + 24 : 393, tall = across ? 236 : list.length * STEP + 16;
  const at = list.map((_, i) => (across ? [78 + i * STEP, [70, 84, 74, 66, 80, 62][i % 6]] : [i % 2 ? 311 : 82, 64 + i * STEP]));
  const ends = across ? [[-60, at[0][1]], ...at, [wide + 60, at.at(-1)[1]]] : [...at, ...(next.length > 3 && !whole ? [[at.at(-1)[0], tall + 40]] : [])];
  const line = pathOf(ends, across), svg = S("svg", { viewBox: `0 0 ${wide} ${tall}`, preserveAspectRatio: "none", class: "tr-ice", "aria-hidden": "true" }, ...["snow", "ice", "cut", "in"].map((c) => S("path", { d: line, class: `tr-ice-${c}` })));
  const ol = el("ol", "tr-stops"), sets = [];
  let mine = null;
  for (const [i, s] of list.entries()) {
    const li = el("li", `tr-stop${s.you ? " is-you" : s.level <= prog.level ? " is-yours" : ""}${!across && i % 2 ? " is-right" : ""}`), pic = hidden("", "tr-pic"), w = el("span", "tr-says");
    li.style.setProperty("--x", `${at[i][0]}px`);
    li.style.setProperty("--y", `${at[i][1]}px`);
    if (s.you) {
      const img = el("img");
      img.alt = "";
      pic.append(img);
      import("../skill/pictures.js").then((m) => m.yourFace(img)).catch(() => {});
      w.append(el("b", null, "You"), el("span", null, `Level ${s.level}`));
      li.setAttribute("aria-current", "step");
      li.append(pic, w);
      mine = li;
    } else if (s.more) {
      pic.append(ART.stickers({ value: "snowflakes" }));
      w.append(el("b", null, String(s.level)), el("span", null, "More to come"), el("small", null, `Rewards stop at ${LAST_REWARD} for now`));
      li.append(pic, w);
    } else {
      const say = sayOf(s, prog), b = el("button", "tr-tap");
      b.type = "button";
      b.setAttribute("aria-label", `Level ${s.level}: ${s.gives.map((r) => wordsOf(r).name).join(", ")}. ${s.level <= prog.level ? "Yours" : `${xpTo(s.level, prog).toLocaleString()} XP to go`}`);
      pic.append(artOf(s.gives[0], outfit, sets));
      w.append(el("b", null, String(s.level)), el("span", null, say.name), el("small", null, say.small));
      b.append(pic, w);
      b.dataset.level = String(s.level);
      b.addEventListener("click", () => pick(s, b));
      li.append(b);
    }
    ol.append(li);
  }
  const strip = el("div", "tr-strip");
  strip.style.setProperty("--wide", `${wide}px`);
  strip.style.setProperty("--tall", `${tall}px`);
  strip.append(svg, ol);
  box.replaceChildren(strip);
  if (sets.length) import("../skill/pictures.js").then((m) => m.picturesIn("sets", sets)).catch(() => {});
  return { you: mine, all: list.length };
}
/* A reward's picture. A set's is your skater wearing it: put in sets, to be drawn together. */
export function artOf(r, outfit, sets) {
  if (r.kind !== "set") return ART[r.kind](r);
  const img = el("img", "tr-worn");
  img.alt = "";
  sets.push({ img, id: "front", outfit: { ...outfit, set: r.value } });
  return img;
}
