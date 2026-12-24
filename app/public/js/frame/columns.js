/* Two columns in a wide window (design/desktop, 2026-12-22). A page says where its parts go: data-cols on the box that
   holds them, data-col="right" on a part for the second column, data-col="full" on one that stays across the top; the
   rest are the first column. The parts are moved into two boxes, so each column has its own length and reading order
   stays left, then right. Narrow again, they go back exactly where they were. A phone never runs this.
   data-cols="still": a page with one part in each column, laid out by desktop.css alone. Nothing is moved, because moving
   a video that's playing starts it over (the skill card; the separate review, 2026-12-23). */

import { WIDE } from "./side.js";

export function columns(root) {
  const kids = [...root.children].filter((n) => !["SCRIPT", "DIALOG"].includes(n.tagName) && !n.matches("[data-col='full'], .print-only"));
  if (!kids.length) return null;
  const was = kids.map((n) => {
    const mark = document.createComment("");
    n.before(mark);
    return [mark, n];
  });
  const [a, b] = ["left", "right"].map((side) => {
    const d = document.createElement("div");
    d.className = `cols-${side}`;
    return d;
  });
  kids[0].before(a, b);
  for (const n of kids) (n.dataset.col === "right" ? b : a).append(n);
  root.classList.add("is-cols");
  return () => {
    for (const [mark, n] of was) mark.replaceWith(n);
    for (const d of [a, b]) {
      /* Anything added while it was wide belongs to the wide layout. */
      d.remove();
    }
    root.classList.remove("is-cols");
  };
}

export function columnsWhenWide() {
  const roots = [...document.querySelectorAll("[data-cols]")];
  if (!roots.length || typeof matchMedia !== "function") return;
  const wide = matchMedia(WIDE);
  let undo = [];
  const go = () => {
    const at = document.activeElement;
    undo.forEach((f) => f?.());
    undo = wide.matches ? roots.filter((r) => r.dataset.cols !== "still").map(columns) : [];
    for (const r of roots) if (r.dataset.cols === "still") r.classList.toggle("is-cols", wide.matches);
    if (at && at !== document.body && at.isConnected) at.focus({ preventScroll: true });
  };
  go();
  wide.addEventListener?.("change", go);
}
