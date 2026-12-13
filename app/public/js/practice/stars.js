/* The five-star rating, shared by Practice's log and Home's After skating sheet (2026-12-13). DOM calls only. */

import { STAR_NAMES } from "./log.js";

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const button = (text, cls, onClick, label) => {
  const b = el("button", cls, text);
  b.type = "button";
  if (label) b.setAttribute("aria-label", label);
  b.addEventListener("click", onClick);
  return b;
};

/* A row of five stars, each its own button (the owner, 2026-12-06): tapping the third lights the first three, and
   tapping the lit star you're on clears it. A screen reader hears it as five choices with their names. */
export const starRow = (value, onPick, label, small = false) => {
  const row = el("div", small ? "stars stars--small" : "stars");
  row.setAttribute("role", "radiogroup");
  row.setAttribute("aria-label", label);
  const show = (v) => row.querySelectorAll("button").forEach((b, i) => {
    b.classList.toggle("on", i < v);
    b.setAttribute("aria-checked", String(i + 1 === v));
  });
  for (let n = 1; n <= 5; n++) {
    const b = button("★", "star", () => { const v = value === n ? 0 : n; value = v; show(v); onPick(v); }, `${n} ${n === 1 ? "star" : "stars"}: ${STAR_NAMES[n]}`);
    b.setAttribute("role", "radio");
    row.append(b);
  }
  show(value);
  return row;
};
