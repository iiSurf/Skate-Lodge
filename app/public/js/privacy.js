/* Privacy: the four pictures, your skater, and the part a link points at, opened. */
import { icon } from "./frame/icons.js";

for (const n of document.querySelectorAll("[data-ic]")) n.append(icon(n.dataset.ic));
import("./skill/pictures.js").then((m) => m.yourPictures([{ img: document.getElementById("pv-you"), id: "night-stand" }])).catch(() => {});

function openPart() {
  const part = /^#[a-z]+$/.test(location.hash) && document.getElementById(location.hash.slice(1));
  if (!(part instanceof HTMLDetailsElement)) return;
  part.open = true;
  part.scrollIntoView();
}
window.addEventListener("hashchange", openPart);
openPart();
/* On paper, every part is open. */
window.addEventListener("beforeprint", () => document.querySelectorAll("details").forEach((d) => (d.open = true)));
