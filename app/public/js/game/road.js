/* The level road (design/level-road.jpg, the owner's yes 2026-12-24): a frozen stream, lit gold as far as you've come. Every
   level's gift stands at a bend with its card beside it, saying what it is and how much XP you have of what it takes. You and
   your friends stand on the ice at your levels. It winds down a phone, and back and forth across a computer like a board
   game. DOM calls only. */
import { ROAD, LAST_REWARD, levelXp } from "./rewards.js";
import { wordsOf, artOf, drawMine, inOrder, S } from "./gifts.js";
import { el } from "../messages/el.js";

const num = (n) => Math.round(n).toLocaleString("en-US");
export const END = LAST_REWARD;

/* One stop a level, from 1, its biggest gift first. */
export function stops(road = ROAD) {
  const by = new Map([[1, [{ level: 1, kind: "start", name: "Your skater", value: "" }]]]);
  for (const r of road) by.set(r.level, [...(by.get(r.level) || []), r]);
  return [...by].sort((a, b) => a[0] - b[0]).map(([level, gives]) => ({ level, gives: inOrder(gives) }));
}
/* The levels on the page: the one you've just passed and what's next, or all of them. Across a computer, whole rows of five. */
export function windowOf(level, { whole, cols = 0 } = {}) {
  if (whole) return [1, END];
  const at = Math.min(level, END - 1);
  if (cols) {
    const from = Math.floor((at - 1) / cols) * cols + 1;
    return [Math.max(1, Math.min(from, END - 2 * cols + 1)), Math.min(END, Math.max(from, 1) + 2 * cols - 1)];
  }
  const from = Math.max(1, at - 1);
  return [from, Math.min(END, from + 8)];
}
/* Who stands where: everyone at a level together, on the ice just after its stop. */
export function whoStands(friends, level, [from, to]) {
  const by = new Map();
  for (const f of friends) {
    const at = Math.min(Math.max(1, Math.floor(f.level) || 1), END);
    if (at < from || at > to) continue;
    by.set(at, [...(by.get(at) || []), f]);
  }
  const mine = Math.min(level, END);
  return [...by.keys(), ...(by.has(mine) || mine < from || mine > to ? [] : [mine])].sort((a, b) => a - b).map((l) => ({ level: l, friends: by.get(l) || [], you: l === mine }));
}

/* ---------- the shape of the stream ---------- */

const on = ([a, b, c, d], t) => [0, 1].map((k) => (1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * b[k] + 3 * (1 - t) * t * t * c[k] + t ** 3 * d[k]);
const cut = ([a, b, c, d], t) => {
  const m = (p, q) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], ab = m(a, b), bc = m(b, c), cd = m(c, d), x = m(ab, bc);
  return [a, ab, x, m(x, m(bc, cd))];
};
const path = (cs) => cs.map((c, i) => `${i ? "" : `M${c[0].map(Math.round)}`}C${c[1].map(Math.round)} ${c[2].map(Math.round)} ${c[3].map(Math.round)}`).join("");
const STEP = 216, ROW = 372;
/* Where each stop is, and the bend that leads to it. width: what there is room for. */
export function layout(n, { width, cols }) {
  const at = [], bends = [];
  if (cols) {
    const L = 92, col = Math.min(210, (width - 2 * L - 34) / (cols - 1)), side = (width - (cols - 1) * col) / 2;
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / cols), c = i % cols, k = r % 2 ? cols - 1 - c : c;
      at.push([side + k * col, 96 + r * ROW + (c % 2 ? 22 : 0)]);
    }
    bends.push([[-90, 110], [-30, 110], [side - 60, at[0][1]], at[0]]);
    for (let i = 1; i < n; i++) {
      const a = at[i - 1], b = at[i], h = (b[0] - a[0]) * 0.5, out = Math.floor((i - 1) / cols) % 2 ? -178 : 178;
      bends.push(i % cols ? [a, [a[0] + h, a[1]], [b[0] - h, b[1]], b] : [a, [a[0] + out, a[1] + 6], [b[0] + out, b[1] - 6], b]);
    }
    const z = at.at(-1), way = Math.floor((n - 1) / cols) % 2 ? -1 : 1;
    bends.push([z, [z[0] + 70 * way, z[1]], [z[0] + 90 * way, z[1] + 10], [z[0] + 150 * way, z[1] + 10]]);
    return { at, bends, tall: z[1] + 270 };
  }
  const left = Math.max(80, Math.round(width * 0.246)), right = width - left;
  for (let i = 0; i < n; i++) at.push([i % 2 ? right : left, 96 + i * STEP]);
  bends.push([[width / 2, -44], [width / 2, 10], [left, 10], at[0]]);
  for (let i = 1; i < n; i++) bends.push([at[i - 1], [at[i - 1][0], at[i - 1][1] + STEP * 0.52], [at[i][0], at[i][1] - STEP * 0.52], at[i]]);
  const z = at.at(-1), to = z[0] < width / 2 ? 1 : -1;
  bends.push([z, [z[0], z[1] + 90], [z[0] + 30 * to, z[1] + 120], [z[0] + 100 * to, z[1] + 170]]);
  return { at, bends, tall: z[1] + 150 };
}

/* A small snowy tree, in the page's own blues so it sits back. */
const tree = (x, y, k) => S("g", { transform: `translate(${Math.round(x)} ${Math.round(y)}) scale(${k})`, class: "wy-tree" }, S("ellipse", { cy: 3, rx: 24, ry: 6, class: "a" }), S("rect", { x: -3, y: -8, width: 6, height: 12, rx: 2, class: "b" }), S("path", { d: "M0-58L20-28H11L25-6H-25L-11-28H-20Z", class: "c" }), S("path", { d: "M0-58L20-28C12-33 8-24 0-29-8-24-12-33-20-28ZM-15-21L-25-6C-16-11-9-3 0-8 9-3 16-11 25-6L15-21C8-15 5-21 0-18-5-21-8-15-15-21Z", class: "d" }));

/* ---------- one stop ---------- */

function stopOf(s, { xp, level }, { outfit, mine, pick, side, at }) {
  const done = s.level <= level, li = el("li", `wy-stop is-${side}${done ? " is-done" : ""}${s.level % 5 ? "" : " is-five"}${s.level === level + 1 ? " is-next" : ""}`), b = el("button", "wy-tap"), w = s.gives.map(wordsOf), rest = [...(s.gives.some((g) => g.kind === "token") ? ["Double XP"] : []), ...s.gives.slice(1).filter((g) => g.kind !== "token").map((g) => wordsOf(g).also || wordsOf(g).name)];
  li.style.setProperty("--x", `${at[0]}px`);
  li.style.setProperty("--y", `${at[1]}px`);
  const disc = el("span", "wy-disc"), big = el("span", "wy-big"), card = el("span", "wy-card"), ride = s.gives.find((g) => g.kind === "token") || s.gives.slice(1).find((g) => wordsOf(g).big);
  disc.setAttribute("aria-hidden", "true");
  big.append(artOf(s.gives[0], outfit, mine));
  disc.append(big);
  if (ride) {
    const small = el("span", "wy-small");
    small.append(artOf(ride, outfit, mine));
    disc.append(small);
  }
  disc.append(el("b", "wy-n", String(s.level)));
  card.append(el("b", "wy-name", w[0].name), el("small", null, w[0].kind));
  if (rest.length) card.append(el("small", "also", `+ ${rest.join(", ")}`));
  if (done) card.append(el("span", "wy-yours", "Yours"));
  else {
    const bar = el("span", "tr-bar"), fill = el("i"), line = el("span", "wy-xp"), need = levelXp(s.level);
    fill.style.setProperty("--w", `${Math.max(4, Math.min(100, (xp / need) * 100))}%`);
    bar.append(fill);
    line.append(el("b", null, num(xp)), el("span", null, `${num(need)} XP`));
    card.append(bar, line);
  }
  b.type = "button";
  b.dataset.level = String(s.level);
  b.setAttribute("aria-label", `Level ${s.level}: ${[w[0].name, ...rest].join(", ")}. ${done ? "Yours" : `${num(xp)} of ${num(levelXp(s.level))} XP`}`);
  b.append(disc, card);
  b.addEventListener("click", () => pick(s, b));
  li.append(b);
  return li;
}
/* You, your friends, or both, on the ice. face(friend): their headshot. */
function peopleOf({ friends, you, level }, [x, y], { xp, face, meet, across }) {
  const li = el("li", `wy-who${you ? " is-me" : ""}`), who = friends.length === 1 ? friends[0].username : `${friends.length} friends`, b = el(friends.length ? "button" : "span", "wy-pill"), says = el("span", "wy-says", you ? "You" : who);
  li.style.setProperty("--x", `${Math.round(x)}px`);
  li.style.setProperty("--y", `${Math.round(y)}px`);
  if (you) {
    const img = el("img", "wy-me");
    img.alt = "";
    import("../skill/pictures.js").then((m) => m.yourFace(img)).catch(() => {});
    b.append(img);
    li.setAttribute("aria-current", "step");
    if (friends.length || !across) says.append(el("small", null, friends.length ? (across ? `+ ${friends.length}` : `and ${who}`) : `${num(xp)} XP`));
  }
  b.append(...friends.slice(0, you ? 2 : 3).map(face), says);
  if (friends.length) {
    b.type = "button";
    b.setAttribute("aria-label", `Level ${level}: ${you ? `you and ${who}` : who}`);
    b.addEventListener("click", () => meet(friends, level, b));
  }
  li.append(b);
  return li;
}

/* Fills box. me: { xp, level, into, need }; friends: [{ username, level, ... }]; whole: every level; cols: how many across a
   computer, 0 on a phone. pick(stop, button), meet(friends, level, button) and face(friend) are the page's. Gives where you stand. */
export function drawRoad(box, me, { friends = [], whole = false, cols = 0, width = 390, outfit, pick, meet, face }) {
  const [from, to] = windowOf(me.level, { whole, cols }), list = stops().filter((s) => s.level >= from && s.level <= to), { at, bends, tall } = layout(list.length, { width, cols }), mine = [];
  /* Your place between two levels, but never on top of a stop. On a computer's end bend everyone stands low, past the card there. */
  const here = Math.min(me.level, END) - from + 1, bend = (i) => cols && i % cols === cols - 1 && i < at.length - 1, part = me.level >= END ? 0.62 : bend(here - 1) ? 0.68 : Math.min(cols ? 0.52 : 0.48, Math.max(0.42, me.into / me.need)), stream = path(bends), gold = path([...bends.slice(0, here), cut(bends[here], part)]);
  const line = (d, cls) => S("path", { d, class: cls }), grad = S("linearGradient", { id: "wyg", x1: 0, y1: 0, x2: 0, y2: 1 }, S("stop", { offset: 0, "stop-color": "#ffe49a" }), S("stop", { offset: 1, "stop-color": "#f7b731" }));
  const trees = cols ? at.flatMap(([x, y], i) => (i % 2 ? [[x + (i % 4 > 1 ? 92 : -92), y - (i % cols ? 62 : 40), 0.66]] : [])).filter(([x]) => x > 24 && x < width - 24) : at.slice(0, -1).flatMap(([, y], i) => (i % 2 ? [[width - 18, y + 116, 0.62], [width - 44, y + 128, 0.42]] : [[20, y + 112, 0.62], [46, y + 126, 0.42]]));
  const wy = el("div", `wy${cols ? " wy-w" : ""}`), ol = el("ol", "wy-list");
  wy.style.setProperty("--wide", `${width}px`);
  wy.style.setProperty("--tall", `${tall}px`);
  if (!cols) wy.style.setProperty("--cw", `${Math.min(200, width - at[0][0] - 86 - 14)}px`);
  else wy.style.setProperty("--cw", `${Math.min(178, Math.round((at[1]?.[0] ?? 180) - at[0][0]) - 14)}px`);
  const people = new Map(whoStands(friends, me.level, [from, to]).map((p) => [p.level, p]));
  for (const [i, s] of list.entries()) {
    ol.append(stopOf(s, me, { outfit, mine, pick, side: cols ? "under" : i % 2 ? "right" : "left", at: at[i] }));
    const p = people.get(s.level);
    const [x, y] = p ? on(bends[i + 1], p.you ? part : bend(i) ? 0.68 : 0.5) : [];
    if (p) ol.append(peopleOf(p, [cols ? Math.min(width - 60, Math.max(60, x)) : x, y], { xp: me.xp, face, meet, across: Boolean(cols) }));
  }
  wy.append(S("svg", { viewBox: `0 0 ${width} ${tall}`, class: "wy-ice", "aria-hidden": "true" }, S("defs", {}, grad), ...trees.map((t) => tree(...t)), line(stream, "wy-shade"), line(stream, "wy-snow"), line(stream, "wy-edge"), line(stream, "wy-in"), line(stream, "wy-cut"), line(stream, "wy-mid"), line(gold, "wy-glow"), line(gold, "wy-gold"), line(gold, "wy-dots")), ol);
  box.replaceChildren(wy);
  drawMine(mine, "road");
  return { you: ol.querySelector(".is-me"), from, to };
}
