/* The blade picture that is also the progress bar (draft 12, "The studio", the owner's pick, 2026-12-09): the bare blade,
   the same blade filled all the way shown only up to the fill's edge, and a bright line where it ends. At the limit, the
   coral "time to sharpen" blade (draft 19). Pictures made by tools/blades.mjs; the edge at each percent is in edges.js.
   The fill slides in once; with Reduce Motion it is simply there. Built with DOM calls, never HTML strings. */

import { EDGES } from "./edges.js";
import { KINDS } from "./model.js";

const SVG = "http://www.w3.org/2000/svg";
const W = 1080, H = 336;

/* The part of the filled picture to show at a percent: everything left of the edge, carried up and down to the
   picture's top and bottom along the same slant. */
export function clipAt(kind, pct) {
  const [tx, ty, bx, by] = EDGES[kind][Math.max(0, Math.min(100, Math.round(pct)))];
  const slope = (bx - tx) / (by - ty);
  const top = tx - ty * slope, bottom = tx + (1 - ty) * slope;
  const p = (v) => `${(v * 100).toFixed(2)}%`;
  return `polygon(0 0, ${p(top)} 0, ${p(bottom)} 100%, 0 100%)`;
}

const img = (src, cls) => {
  const i = document.createElement("img");
  i.src = src;
  i.alt = "";
  i.className = cls;
  i.decoding = "async";
  i.draggable = false;
  return i;
};

/* A blade, filled to pct (0 to 100). due: the time-to-sharpen blade instead. The picture is for the eyes only: the
   hours and minutes beside it are the words. */
export function bladePicture(kind, pct, { due = false } = {}) {
  const k = KINDS.includes(kind) ? kind : "classic";
  const box = document.createElement("div");
  box.className = "blade";
  box.setAttribute("aria-hidden", "true");
  if (due) {
    box.append(img(`/img/blades/${k}-due.webp`, "blade-due"));
    return box;
  }
  const full = img(`/img/blades/${k}-full.webp`, "blade-full");
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("preserveAspectRatio", "none");
  svg.classList.add("blade-edge");
  const glow = document.createElementNS(SVG, "line"), line = document.createElementNS(SVG, "line");
  glow.setAttribute("class", "blade-glow");
  line.setAttribute("class", "blade-line");
  svg.append(glow, line);
  box.append(img(`/img/blades/${k}-bare.webp`, "blade-bare"), full, svg);

  const show = (p) => {
    const on = p > 0;
    full.hidden = !on;
    svg.style.display = on && p < 100 ? "" : "none";
    if (!on) return;
    full.style.clipPath = full.style.webkitClipPath = clipAt(k, p);
    const [tx, ty, bx, by] = EDGES[k][Math.round(p)];
    for (const l of [glow, line]) {
      l.setAttribute("x1", (tx * W).toFixed(1));
      l.setAttribute("y1", (ty * H).toFixed(1));
      l.setAttribute("x2", (bx * W).toFixed(1));
      l.setAttribute("y2", (by * H).toFixed(1));
    }
  };
  const target = Math.max(0, Math.min(100, Math.round(pct)));
  const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still || target === 0) show(target);
  else {
    /* From empty to the time on them, easing out, in about a second. */
    show(0);
    const t0 = performance.now(), ms = 300 + target * 8;
    const step = (t) => {
      const u = Math.min(1, (t - t0) / ms);
      show(Math.round(target * (1 - Math.pow(1 - u, 3))));
      if (u < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  return box;
}
