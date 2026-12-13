/* The rink map's pieces, drawn from what rink_map() sent (design/rink-map-final.html, style D in Night ice, approved
   2026-12-12): the big card on top, the rings with tiny rink outlines, the farther chips, and the plain big-type list for
   use at the rink. Text only: names go on the page with textContent, never as markup. Every colour is in css/map.css.
   Nothing moves. */

import { BOX, C, INNER, OUTER, INNER_KM, statusWords, safeColour, mapName } from "./layout.js";

const NS = "http://www.w3.org/2000/svg";

export const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
function s(tag, attrs = {}, ...kids) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, String(v));
  n.append(...kids.filter(Boolean));
  return n;
}

/* A round avatar: the skater's own colour with a figure in the dark ink. */
export function avatar(colour, size, label) {
  const v = s("svg", { width: size, height: size, viewBox: "0 0 40 40", class: "rm-av" });
  if (label) {
    v.setAttribute("role", "img");
    v.setAttribute("aria-label", label);
  } else v.setAttribute("aria-hidden", "true");
  v.append(s("circle", { cx: 20, cy: 20, r: 20, fill: safeColour(colour) }),
    s("circle", { cx: 20, cy: 16, r: 7, class: "rm-av-ink" }),
    s("path", { d: "M7.5 33.5 C9 25 31 25 32.5 33.5 A20 20 0 0 1 7.5 33.5Z", class: "rm-av-ink" }));
  return v;
}

function face(colour, x, y) {
  return s("g", { transform: `translate(${x} ${y})` },
    s("circle", { r: 9, fill: safeColour(colour), class: "rm-face-edge" }),
    s("circle", { cy: -2, r: 3.2, class: "rm-av-ink" }),
    s("path", { d: "M-6 6 C-5 2 5 2 6 6 A9 9 0 0 1 -6 6Z", class: "rm-av-ink" }));
}

function mini(x, y, w, h, mine) {
  return s("g", { transform: `translate(${x} ${y})` },
    s("rect", { x: -w / 2, y: -h / 2, width: w, height: h, rx: h / 2, class: mine ? "rm-rink rm-rink--mine" : "rm-rink" }),
    s("line", { x1: 0, y1: -h / 2 + 2, x2: 0, y2: h / 2 - 2, class: "rm-redline" }),
    s("path", { d: `M${-w / 2 + 6} ${-h / 2 + 4} Q${-w / 4} ${-h / 2 + 1} ${-3} ${-h / 2 + 4}`, class: "rm-shine" }));
}

function count(x, y, n) {
  return s("g", { transform: `translate(${x} ${y})` },
    s("rect", { x: 0, y: -12, width: 26, height: 24, rx: 12, class: n ? "rm-count-bg" : "rm-count-bg is-zero" }),
    s("text", { x: 13, y: 5, "text-anchor": "middle", class: n ? "rm-count" : "rm-count is-zero" }, document.createTextNode(String(n))));
}

const text = (x, y, cls, words, anchor = "middle") => s("text", { x, y, class: cls, "text-anchor": anchor }, document.createTextNode(words));

/* The rings. placed: placeRinks(). mode: "none" | "friends" | "everyone". byRink: peopleByRink(). tags: Map(rinkId ->
   session tag), shown while sharing. here: your rink while sharing. onRink(id, name, opener): a rink was tapped. */
export function drawRings({ placed, mode, byRink, tags, here, meColour, onRink }) {
  const sharing = mode === "friends" || mode === "everyone";
  const centre = placed.centre;
  const v = s("svg", { viewBox: `0 0 ${BOX.w} ${BOX.h}`, class: "rm-svg", role: "group",
    "aria-label": centre ? `Rinks near ${centre.name}` : "Rinks" });
  v.append(s("defs", {},
    s("radialGradient", { id: "rm-ice", cx: "45%", cy: "40%", r: "60%" }, s("stop", { offset: 0, class: "rm-ice-a" }), s("stop", { offset: 1, class: "rm-ice-b" })),
    s("radialGradient", { id: "rm-glow" }, s("stop", { offset: 0, class: "rm-glow-a" }), s("stop", { offset: 1, class: "rm-glow-b" })),
    s("radialGradient", { id: "rm-tint", cx: "50%", cy: "50%", r: "50%" }, s("stop", { offset: 0.45, class: "rm-tint-a" }), s("stop", { offset: 1, class: "rm-tint-b" })),
    s("linearGradient", { id: "rm-mtn", x1: 0, y1: 0, x2: 0, y2: 1 }, s("stop", { offset: 0.2, class: "rm-mtn-a" }), s("stop", { offset: 1, class: "rm-mtn-b" })),
    s("filter", { id: "rm-soft" }, s("feGaussianBlur", { stdDeviation: 3 })),
    s("clipPath", { id: "rm-clip" }, s("circle", { cx: C.x, cy: C.y, r: OUTER }))));
  /* The still scene: a mountain line, pines and snowflakes, then the ice with faint blade marks. */
  v.append(s("path", { d: "M0 70 L40 40 L70 58 L110 22 L150 52 L190 30 L236 60 L276 34 L328 66 V110 H0Z", fill: "url(#rm-mtn)", class: "rm-mtn" }));
  v.append(s("g", { class: "rm-pines" }, ...["M8 300 l12 -38 12 38z", "M26 300 l9 -28 9 28z", "M300 300 l11 -36 11 36z", "M286 300 l8 -24 8 24z"].map((d) => s("path", { d }))));
  v.append(s("g", { class: "rm-flakes" }, ...[[20, 110, 1.6], [300, 120, 1.4], [40, 170, 1.2], [314, 200, 1.5], [12, 240, 1.3], [296, 20, 1.2], [30, 18, 1.5]]
    .map(([cx, cy, r]) => s("circle", { cx, cy, r }))));
  v.append(s("circle", { cx: C.x, cy: C.y, r: OUTER, fill: "url(#rm-tint)" }), s("circle", { cx: C.x, cy: C.y, r: OUTER, fill: "url(#rm-ice)", class: "rm-ice" }));
  v.append(s("g", { "clip-path": "url(#rm-clip)", class: "rm-scratch" },
    ...["M70 120 C110 96 160 100 200 126", "M90 230 C130 200 190 210 240 186", "M120 70 C150 90 160 120 150 150",
      "M210 90 c-20 10 -20 30 0 40 c20 10 20 30 0 40", "M60 170 C90 160 100 180 130 176", "M180 250 c10 -12 30 -12 40 0"].map((d) => s("path", { d }))));
  v.append(s("circle", { cx: C.x, cy: C.y, r: OUTER - 4, filter: "url(#rm-soft)", class: "rm-frost" }));
  if (here && centre && here === centre.id) v.append(s("ellipse", { cx: C.x, cy: C.y + 4, rx: 56, ry: 38, fill: "url(#rm-glow)" }));
  v.append(s("circle", { cx: C.x, cy: C.y, r: INNER, class: "rm-ring" }), s("circle", { cx: C.x, cy: C.y, r: OUTER, class: "rm-ring" }));
  v.append(text(C.x + INNER + 4, C.y + 4, "rm-km", `${INNER_KM} km`, "start"));
  if (!centre) return v;

  /* A rink you can tap: a button around its outline and name, named for screen readers. */
  const tappable = (id, name, g, people) => {
    const n = people.length;
    const words = sharing ? `${name}: ${n === 0 ? "no one you can see" : `${n} ${n === 1 ? "skater" : "skaters"}`}` : name;
    const b = s("g", { class: "rm-tap", tabindex: 0, role: "button", "aria-label": words });
    b.append(...g);
    const go = () => onRink?.(id, name, b);
    b.addEventListener("click", go);
    b.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        go();
      }
    });
    return b;
  };

  /* The middle rink. */
  const mine = here === centre.id;
  const mid = [s("rect", { x: C.x - 40, y: C.y - 22, width: 80, height: 76, class: "rm-hit" }), mini(C.x, C.y, 54, 32, mine)];
  if (mine) mid.push(s("g", { transform: `translate(${C.x - 14} ${C.y - 14})` }, avatar(meColour, 28)));
  mid.push(text(C.x, C.y + 34, "rm-name", mapName(centre.name)));
  const midTag = sharing ? tags.get(centre.id) : "";
  if (midTag) mid.push(text(C.x, C.y + 48, "rm-tag", midTag));
  v.append(tappable(centre.id, centre.name, mid, byRink.get(centre.id) || []));

  /* The nearby rinks. */
  for (const r of placed.near) {
    const people = byRink.get(r.id) || [];
    const faces = sharing ? people.slice(0, 3) : [];
    const name = mapName(r.name);
    const tw = name.length * 7.3, cw = mode === "everyone" ? 30 : 0, fw = faces.length ? faces.length * 11 + 10 : 0;
    const x0 = Math.max(4, Math.min(BOX.w - 4 - (tw + cw + fw), r.x - (tw + cw + fw) / 2));
    const tag = sharing ? tags.get(r.id) : "";
    const ny = r.up ? r.y - (tag ? 38 : 25) : r.y + 26;
    const g = [s("rect", { x: Math.min(x0, r.x - 22) - 4, y: Math.min(ny - 12, r.y - 14), width: Math.max(tw + cw + fw, 44) + 8, height: Math.abs(ny - r.y) + 30, class: "rm-hit" }),
      mini(r.x, r.y, 36, 21, false), text(x0, ny + 4.5, "rm-name", name, "start")];
    if (mode === "everyone") g.push(count(x0 + tw + 4, ny, people.length));
    faces.forEach((p, i) => g.push(face(p.colour, x0 + tw + cw + 14 + i * 11, ny)));
    if (tag) g.push(text(r.x, ny + 18, "rm-tag", tag));
    v.append(tappable(r.id, r.name, g, people));
  }
  return v;
}

/* The farther rinks, as chips. Counts only while sharing with everyone. */
export function drawChips(far, { mode, byRink, onRink }) {
  return far.map((r) => {
    const b = el("button", "rm-chip");
    b.type = "button";
    b.append(el("span", null, r.name));
    const n = (byRink.get(r.id) || []).length;
    if (mode === "everyone") {
      const i = el("i", n ? "rm-n" : "rm-n is-zero", String(n));
      i.setAttribute("aria-label", `${n} ${n === 1 ? "skater" : "skaters"}`);
      b.append(i);
    } else if (mode === "friends" && n) {
      const i = el("i", "rm-n", String(n));
      i.setAttribute("aria-label", `${n} ${n === 1 ? "friend" : "friends"}`);
      b.append(i);
    }
    b.addEventListener("click", () => onRink?.(r.id, r.name, b));
    return b;
  });
}

/* The plain list for use at the rink: big type, no decoration. Your rink first, then nearest first. */
export function drawList(placed, { mode, byRink, here, onRink }) {
  const rows = [];
  const all = [...(placed.centre ? [placed.centre] : []), ...placed.near, ...placed.far];
  const order = here ? [...all.filter((r) => r.id === here), ...all.filter((r) => r.id !== here)] : all;
  for (const r of order) {
    const people = byRink.get(r.id) || [];
    const b = el("button", "rm-lrow");
    b.type = "button";
    /* Your own rink counts you too, as the big card does. */
    const n = people.length + (r.id === here ? 1 : 0);
    if (mode === "everyone" || mode === "friends") b.append(el("span", n ? "rm-ln" : "rm-ln is-zero", String(n)));
    const g = el("span", "rm-lg");
    g.append(el("b", null, r.name));
    const sub = r.id === here ? "You're here" : mode === "friends" && people.length ? people.map((p) => p.username).join(", ") : "";
    if (sub) g.append(el("small", null, sub));
    b.append(g);
    b.addEventListener("click", () => onRink?.(r.id, r.name, b));
    rows.push(b);
  }
  return rows;
}

/* One person in the tap-a-rink sheet. */
export function personButton(p, onPick) {
  const b = el("button", "rm-person");
  b.type = "button";
  b.setAttribute("aria-pressed", "false");
  b.append(avatar(p.colour, 56), el("span", "rm-person-name", p.username));
  const st = statusWords(p.status);
  if (st) b.append(el("span", "rm-person-status", st));
  b.addEventListener("click", () => onPick(p, b));
  return b;
}
