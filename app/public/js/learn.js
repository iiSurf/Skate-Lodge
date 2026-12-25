/* Learn the app (design/tour-try.jpg, the owner's yes 2026-12-24): the ten small things to try, what you haven't yet first,
   and the whole tour. Which you've tried is kept on this device and with your settings in the account (tour/plan.js). */

import { LESSONS, readLearned, nextLesson, startTour } from "./tour/plan.js";
import { openPreview } from "./tour/preview.js";
import { el } from "./tour/bits.js";
import { autoSync } from "./account/auto.js";
import { icon } from "./frame/icons.js";
import { isWide, WIDE } from "./frame/side.js";
import { yourPictures } from "./skill/pictures.js";

const $ = (id) => document.getElementById(id);

function line(l, done) {
  const li = el("li"), b = el("button", "lk-ln ln-one"), j = el("span", "jelly jelly--s"), w = el("span", "lk-words"), end = el("span", done ? "ln-ok" : "ln-try", done ? null : "Try");
  b.type = "button";
  b.dataset.try = l.id;
  j.dataset.c = l.color;
  j.append(icon(l.icon));
  w.append(el("b", null, l.name), el("small", null, l.page));
  if (done) end.append(icon("check"), el("span", "sr", "Tried"));
  b.append(j, w, end);
  b.addEventListener("click", () => open(l.id));
  li.append(b);
  return li;
}
const list = (some, had) => {
  const u = el("ul", "lk-card ln-list");
  u.append(...some.map((l) => line(l, had.includes(l.id))));
  return u;
};
function draw() {
  const had = readLearned(), left = LESSONS.filter((l) => !had.includes(l.id)), done = LESSONS.filter((l) => had.includes(l.id));
  $("ln-n").replaceChildren(el("b", null, String(done.length)), el("span", null, `of ${LESSONS.length}`));
  /* One list on a phone, what's left first; on a computer what's left on one side and what's done on the other. */
  if (!isWide()) return $("ln-all").replaceChildren(list([...left, ...done], had));
  const part = (name, some) => {
    const s = el("section");
    s.append(el("h2", null, name), list(some, had));
    return s;
  };
  if (left.length && done.length) return $("ln-all").replaceChildren(part("Not tried yet", left), part("Done", done));
  const half = part(left.length ? "Ten small things" : "Done", LESSONS.slice(0, 5)), rest = el("section", "ln-rest");
  rest.append(list(LESSONS.slice(5), had));
  $("ln-all").replaceChildren(half, rest);
}
function open(id) {
  openPreview(id, {
    next: () => {
      const n = nextLesson(id, readLearned());
      return n && { label: `Next: ${n.name}`, go: () => open(n.id) };
    },
    closed: () => {
      draw();
      document.querySelector(`[data-try="${id}"]`)?.focus({ preventScroll: true });
    },
  });
}

for (const b of document.querySelectorAll("[data-tour]")) b.addEventListener("click", startTour);
draw();
matchMedia(WIDE).addEventListener?.("change", draw);
/* A new phone hears which you've tried from your account. */
autoSync({ onChanged: draw });
yourPictures([{ img: $("ln-you"), id: "rink-hips" }]);
