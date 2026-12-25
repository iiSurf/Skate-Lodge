/* The little "+10 XP" the first time a skater opens a page (the owner, 2026-12-24). Only that: it pops, throws a few
   sparks and floats away (the owner, the same day: "Saying Thanks for looking is too much"). It takes no taps and says
   itself once to a screen reader. With Reduce Motion it only fades. */
const HOLD = 1500, OUT = 520, SPARKS = 12;
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let up = false;
export async function showXp(n = 10) {
  if (up) return;
  up = true;
  /* Never under or over something the skater has open: it waits for that to close, a minute at most. The tour's hello
     on Home is the one thing it shows on top of: opening Home is what brought it. */
  const busy = () => document.querySelector("dialog[open]:not(.tour)") || document.visibilityState !== "visible";
  for (let i = 0; i < 120 && busy(); i++) await wait(500);
  if (busy()) return void (up = false);
  const box = el("div", "xp10"), said = el("p", "sr-only"), pop = el("div", "xp10-pop", `+${n} XP`);
  said.setAttribute("role", "status");
  pop.setAttribute("aria-hidden", "true");
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) for (let i = 0; i < SPARKS; i++) pop.append(el("i", "xp10-spark"));
  box.append(said, pop);
  (document.querySelector("dialog.tour[open]") || document.body).append(box);
  await wait(80);
  said.textContent = `${n} XP earned.`;
  await wait(HOLD);
  pop.classList.add("is-going");
  await wait(OUT);
  box.remove();
  up = false;
}
