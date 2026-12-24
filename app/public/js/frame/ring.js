/* Rings that close as something gets done (the new look, 2026-12-23): Home's three, the small one on a skill's picture, and
   the one round your club hours. Drawn for the eyes only: the numbers beside them are the words. They sweep round once as
   they're drawn (css/frame.css, .rg), and are simply there with Reduce Motion. DOM calls only. */

const NS = "http://www.w3.org/2000/svg";
const part = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

/* parts: [{ r, w, c }] from the outside in: how far from the middle, how thick, and its colour's name ("a", "b", "c", "blue"
   or "done"). size is the drawing's own width. Gives { svg, set(i, value from 0 to 1) }. */
export function rings(size, parts) {
  const svg = document.createElementNS(NS, "svg"), arcs = [];
  svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
  svg.setAttribute("class", "rg");
  svg.setAttribute("aria-hidden", "true");
  for (const p of parts) {
    for (const cls of ["rg-t", "rg-v"]) {
      const c = document.createElementNS(NS, "circle");
      for (const [k, v] of Object.entries({ cx: size / 2, cy: size / 2, r: p.r, "stroke-width": p.w, pathLength: 100, class: cls, "data-c": p.c, transform: `rotate(-90 ${size / 2} ${size / 2})` })) c.setAttribute(k, String(v));
      if (cls === "rg-v") arcs.push(c);
      svg.append(c);
    }
  }
  /* A ring just begun is a dot. A closed one has no gap where its round ends meet. */
  const set = (i, v, c) => {
    const n = 100 * part(v);
    arcs[i].style.setProperty("stroke-dasharray", n >= 100 ? "100 0" : `${Math.max(0.01, n).toFixed(2)} 101`);
    if (c) for (const x of [arcs[i], arcs[i].previousSibling]) x.setAttribute("data-c", c);
  };
  parts.forEach((p, i) => set(i, p.v || 0));
  return { svg, set };
}
