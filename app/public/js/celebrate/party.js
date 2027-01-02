/* The parts every celebration is made of (design/week-sheet-new.jpg and celebrations-new.jpg, the owner's pick 2027-01-01): your
   own 3-D skater under a spotlight, a big headline, and white cards for the numbers. The week's sheet, the scoreboard after a
   session and a new level all use them. The skater is drawn by the app's own 3-D skater and kept on this device
   (skill/pictures.js), so most visits only show a picture. Elements and text only, never markup, and no style attributes. */

const NS = "http://www.w3.org/2000/svg";
export const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
/* An SVG element with its attributes, put in parent. */
export const s = (parent, tag, attrs = {}, cls) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  if (cls) n.setAttribute("class", cls);
  parent?.append(n);
  return n;
};
/* How long after the sheet opens a piece comes in, in seconds. */
export const after = (n, delay) => (n.style.setProperty("--d", `${delay.toFixed(2)}s`), n);
/* Reduce Motion asked for on this phone. */
export const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

const picture = (src, cls) => {
  const i = el("img", cls);
  i.alt = "";
  i.decoding = "async";
  if (src) i.src = src;
  return i;
};
/* A small picture standing in the scene: a stuffed animal or a blade buddy. */
export const friend = (src, cls) => picture(src, `pt-pal ${cls} pt-e pt-drop`);

/* The small line and the headline at the top. */
export function topOf(small, title, id) {
  const top = el("header", "pt-top"), h = el("h2", null, title);
  h.id = id;
  if (small) top.append(el("p", "pt-small", small));
  top.append(h);
  return top;
}
/* The light from above, which the skater stands in. */
export const beams = () => {
  const b = el("div", "pt-beams");
  b.setAttribute("aria-hidden", "true");
  b.append(el("i"), el("i"), el("i"));
  return b;
};
/* Numbers side by side on one card: [["3", "sessions"], ...]. */
export function stats(list) {
  const c = el("div", "pt-card pt-stats");
  for (const [big, small] of list) {
    const d = el("div");
    d.append(el("b", null, big), el("small", null, small));
    c.append(d);
  }
  return c;
}
/* A card with a picture beside two short lines. pic: an <img>, or any element from game/gifts.js. */
export function note(pic, title, sub) {
  const c = el("div", "pt-card pt-note"), box = el("span", "pt-pic"), words = el("div");
  box.setAttribute("aria-hidden", "true");
  box.append(pic);
  words.append(el("b", null, title));
  if (sub) words.append(typeof sub === "string" ? el("small", null, sub) : sub);
  c.append(box, words);
  return c;
}
/* Stars as one thing to read: "3 stars", not "black star black star black star". */
export function starsOf(n) {
  const v = el("span", "pt-stars", "★".repeat(n));
  v.setAttribute("role", "img");
  v.setAttribute("aria-label", `${n} ${n === 1 ? "star" : "stars"}`);
  return v;
}
/* The goal ring: its track, and the arc that fills. */
export function ring({ size, r, w, fill, color, track, delay = 0.3, text = null, cls = "" }) {
  const g = s(null, "svg", { viewBox: `0 0 ${size} ${size}`, "aria-hidden": "true", focusable: "false" }, `pt-ring ${cls}`.trim()), c = size / 2, all = 2 * Math.PI * r, len = Math.min(1, fill) * all;
  s(g, "circle", { cx: c, cy: c, r, fill: "none", stroke: track, "stroke-width": w });
  if (len > 0) {
    const a = s(g, "circle", { cx: c, cy: c, r, fill: "none", stroke: color, "stroke-width": w, "stroke-linecap": "round", "stroke-dasharray": `${len.toFixed(1)} ${(all + 1).toFixed(1)}`, transform: `rotate(-90 ${c} ${c})` }, "pt-e pt-fill");
    after(a, delay).style.setProperty("--len", `${len.toFixed(1)}px`);
  }
  if (text) s(g, "text", { x: c, y: c, dy: "0.36em", "text-anchor": "middle" }).textContent = text;
  return g;
}
/* Confetti that flies out from the middle and stays in the air. The same pieces in the same places every time. */
const COLORS = ["#ffd15c", "#ffffff", "#ff8fa9", "#7fe3cf", "#b9a5ff"];
export function confettiBits(many = 34) {
  const g = s(null, "svg", { viewBox: "0 0 390 440", "aria-hidden": "true", focusable: "false", preserveAspectRatio: "xMidYMid slice" }, "pt-bits");
  for (let i = 0; i < many; i++) {
    /* The golden angle spreads them evenly without lining up. */
    const a = i * 2.39996, far = 92 + 122 * Math.sqrt((i + 0.5) / many), x = 195 + Math.cos(a) * far * 0.94, y = 212 + Math.sin(a) * far * 0.98, w = 7 + (i % 4) * 1.8, h = i % 3 ? 6 : 9;
    const spin = s(g, "g", { transform: `rotate(${(i * 47) % 180} ${x.toFixed(1)} ${y.toFixed(1)})` });
    const bit = s(spin, "rect", { x: (x - w / 2).toFixed(1), y: (y - h / 2).toFixed(1), width: w, height: h, rx: 2, fill: COLORS[i % COLORS.length] }, "pt-e pt-fly");
    after(bit, 0.35 + (i % 7) * 0.05);
  }
  return g;
}

/* Your skater in the scene. id: one of the "party-" poses in skill/scenes.js. They come in once they're drawn: at once when this
   phone has them already. list, for draw(): every picture of you on the sheet. */
export function you(id, list, cls = "") {
  const img = picture(null, `pt-you ${cls}`.trim());
  list.push({ img, id });
  return img;
}
export const drawYou = (list) => import("../skill/pictures.js").then((m) => m.yourPictures(list)).catch(() => {});

/* The sheet itself, filling the screen: a dialog named by its headline. */
export function partyDialog(cls, titleId) {
  const dialog = el("dialog", `pt ${cls}${still() ? " pt-still" : ""}`);
  dialog.setAttribute("aria-labelledby", titleId);
  const sheet = el("div", "pt-sheet");
  dialog.append(sheet);
  return { dialog, sheet };
}
