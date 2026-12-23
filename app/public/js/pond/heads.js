/* A friend's round picture: their skater's head in their own colours, with a green dot when they're on; the first letter of
   their name until it's drawn, or when they haven't dressed a skater. */
import { dressedAs } from "../skill/outfit.js";

const hex = (c) => (/^#[0-9a-f]{6}$/.test(c || "") ? c : null);
let waiting = [];
export function headOf(p, on = false) {
  const a = document.createElement("span");
  a.className = "pd-head";
  a.setAttribute("aria-hidden", "true");
  const letter = document.createElement("span");
  letter.className = "sf-av";
  letter.textContent = String(p.username || "?").slice(0, 1).toUpperCase();
  if (hex(p.colour)) {
    letter.style.setProperty("--c", p.colour);
    if (["#9fd3f5", "#c9b8ff", "#f4c04e", "#ffb3a7"].includes(p.colour)) letter.style.setProperty("color", "#0e2347");
  }
  a.append(letter);
  const outfit = dressedAs(p.outfit, p.wearing);
  if (outfit) {
    const c = document.createElement("canvas");
    a.append(c);
    if (!waiting.length) setTimeout(drawAll);
    waiting.push({ canvas: c, outfit });
  }
  if (on) {
    const dot = document.createElement("span");
    dot.className = "pd-dot";
    a.append(dot);
  }
  return a;
}
function drawAll() {
  const list = waiting;
  waiting = [];
  import("./figures.js").then((m) => m.portraits(list)).catch(() => {}); // the letters stay
}
