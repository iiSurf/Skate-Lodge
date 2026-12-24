/* The little "+10 XP" that drops in the first time a skater opens a page (the owner, 2026-12-24, from design/first-tour.jpg):
   your skater's face, a thank-you, how many of the pages you've seen, and the 10 counting up with a few sparks. It takes no
   taps, says itself once to a screen reader, and goes by itself. With Reduce Motion it only fades. */
import { keptFace } from "./face.js";

const HOLD = 3400, OUT = 380, SPARKS = 12;

export function thanksWords(n, total) {
  const seen = Math.max(1, Math.min(total, Math.floor(Number(n) || 1))), all = seen === total;
  const title = all ? "You've seen it all!" : "Thanks for looking", count = `${seen} of ${total} pages`;
  return { seen, title, count, say: `${title} ${count}. 10 XP earned.`.replace("looking ", "looking. ") };
}

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let up = false;
export async function showThanks(n, total) {
  if (up) return;
  up = true;
  /* Never under or over something the skater has open: it waits for that to close, a minute at most. */
  for (let i = 0; i < 120 && (document.querySelector("dialog[open]") || document.visibilityState !== "visible"); i++) await wait(500);
  if (document.querySelector("dialog[open]")) return void (up = false);
  const w = thanksWords(n, total), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const box = el("div", "xp10"), said = el("p", "sr-only"), card = el("div", "xp10-card");
  said.setAttribute("role", "status");
  card.setAttribute("aria-hidden", "true");
  card.style.setProperty("--was", (w.seen - 1) / total);
  card.style.setProperty("--now", w.seen / total);
  const face = keptFace(), pic = el("span", "xp10-face");
  if (face) {
    const img = el("img");
    img.alt = "";
    img.src = face;
    pic.append(img);
  } else pic.textContent = "⛸️";
  const words = el("span", "xp10-words"), pill = el("span", "xp10-pill"), num = el("b", "", still ? "10" : "1");
  words.append(el("b", "", w.title), el("small", "", w.count), el("i", "xp10-bar"));
  pill.append("+", num, " XP");
  if (!still) for (let i = 0; i < SPARKS; i++) pill.append(el("i", "xp10-spark"));
  card.append(pic, words, pill);
  box.append(said, card);
  document.body.append(box);
  await wait(80);
  said.textContent = w.say;
  if (!still) {
    await wait(420);
    for (let i = 2; i <= 10; i++) {
      num.textContent = String(i);
      await wait(45);
    }
  }
  await wait(HOLD);
  card.classList.add("is-going");
  await wait(OUT);
  box.remove();
  up = false;
}
