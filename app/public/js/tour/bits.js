/* The small pieces the tour and its previews are made of. DOM calls only. */
export const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
export const button = (text, cls, onTap) => {
  const b = el("button", cls, text);
  b.type = "button";
  b.addEventListener("click", onTap);
  return b;
};
export const pic = (cls) => Object.assign(el("img", cls), { alt: "" });
/* The tour's styles, on a page that doesn't have them. */
const sheet = (href) => document.querySelector(`link[href="${href}"]`) ? null : new Promise((done) => {
  const l = Object.assign(el("link"), { rel: "stylesheet", href, onload: done, onerror: done });
  document.head.append(l);
});
export const styled = () => Promise.all([sheet("/css/rink.css"), sheet("/css/tour.css")]);
/* The night rink (css/rink.css). */
const NS = "http://www.w3.org/2000/svg";
export const svg = (tag, attrs = {}, ...kids) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
};
export function rink() {
  const r = el("div", "hm-rink");
  r.setAttribute("aria-hidden", "true");
  r.append(...Array.from({ length: 3 }, () => el("i", "hm-beam")), el("i", "hm-floor"), svg("svg", { class: "hm-edge", viewBox: "0 0 390 60", preserveAspectRatio: "none", "aria-hidden": "true" }, svg("path", { d: "M0 50C90 8 210-2 300 24s70 8 90 4" })));
  return r;
}
export const stillNow = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
