/* A string of lanterns, one lit for each who skated this week (design/club-challenge.jpg). A picture only: the number beside it is
   the words. They light up one after another as they're drawn (css/challenge.css), and are simply lit with Reduce Motion. */
const NS = "http://www.w3.org/2000/svg";
const put = (into, tag, at, cls) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(at)) n.setAttribute(k, typeof v === "number" ? String(Math.round(v * 100) / 100) : v);
  if (cls) n.setAttribute("class", cls);
  into.append(n);
  return n;
};
let made = 0;
/* wide by tall in its own units: the picture fills the width it's given. big: how big a lantern is, at most. */
export function lanterns({ lit, all }, { wide = 390, tall = 92, big = 9 } = {}) {
  const svg = document.createElementNS(NS, "svg"), id = `ch${(made += 1)}`, r = Math.min(big, (wide / Math.max(1, all)) * 0.42), sag = (t) => 12 + Math.sin(Math.PI * ((t * 3) % 1)) * tall * 0.32;
  svg.setAttribute("viewBox", `0 0 ${wide} ${tall}`);
  svg.setAttribute("class", "ch-lan");
  svg.setAttribute("aria-hidden", "true");
  const defs = put(svg, "defs", {}), glow = put(defs, "radialGradient", { id: `${id}g` }), fire = put(defs, "linearGradient", { id: `${id}l`, x1: 0, y1: 0, x2: 0, y2: 1 });
  for (const [to, stops] of [[glow, [["0", "#ffc24a", ".75"], ["1", "#ffb02e", "0"]]], [fire, [["0", "#ffd873", "1"], ["1", "#ff9a2e", "1"]]]]) for (const [offset, c, o] of stops) put(to, "stop", { offset, "stop-color": c, "stop-opacity": o });
  let line = `M0 ${sag(0)}`;
  for (let i = 1; i <= 90; i++) line += ` L${((i / 90) * wide).toFixed(1)} ${sag(i / 90).toFixed(1)}`;
  put(svg, "path", { d: line, fill: "none", stroke: "#1a1f45", "stroke-width": 2 });
  for (let i = 0; i < all; i++) {
    const t = (i + 0.5) / all, x = t * wide, y = sag(t), on = i < lit, g = put(svg, "g", {}, on ? "ch-lamp is-lit" : "ch-lamp");
    if (on) g.style.setProperty("--i", String(i));
    if (on) put(g, "circle", { cx: x, cy: y + 7 + r * 0.95, r: r * 2.6, fill: `url(#${id}g)` });
    put(g, "path", { d: `M${x.toFixed(1)} ${y.toFixed(1)}v6`, stroke: "#1a1f45", "stroke-width": 1.6 });
    put(g, "rect", { x: x - r * 0.42, y: y + 4, width: r * 0.84, height: 3.4, rx: 1.4, fill: on ? "#7a3d12" : "#3b4478" });
    put(g, "ellipse", { cx: x, cy: y + 7 + r * 0.95, rx: r * 0.82, ry: r, fill: on ? `url(#${id}l)` : "rgba(190,205,255,.2)", stroke: on ? "#ffdf8e" : "rgba(210,222,255,.55)", "stroke-width": 1.2 });
    if (on) put(g, "ellipse", { cx: x, cy: y + 7 + r * 0.95, rx: r * 0.3, ry: r * 0.62, fill: "#fff6d0", opacity: 0.9 });
  }
  return svg;
}
/* One, beside how many skated. */
export function oneLantern() {
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("viewBox", "0 0 26 34");
  s.setAttribute("class", "ch-one");
  s.setAttribute("aria-hidden", "true");
  put(s, "path", { d: "M13 0v6", stroke: "#7a3d12", "stroke-width": 2 });
  put(s, "rect", { x: 8.5, y: 5, width: 9, height: 4, rx: 1.6, fill: "#7a3d12" });
  put(s, "ellipse", { cx: 13, cy: 20, rx: 9.5, ry: 11.5, fill: "#ffab38", stroke: "#ffcf6b", "stroke-width": 1.5 });
  put(s, "ellipse", { cx: 13, cy: 20, rx: 3.6, ry: 7.5, fill: "#fff1bd" });
  put(s, "rect", { x: 9.5, y: 30, width: 7, height: 3, rx: 1.3, fill: "#7a3d12" });
  return s;
}
