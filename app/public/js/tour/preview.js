/* A preview: one small thing to do, on its own make-believe page (design/tour-try.jpg, the owner's yes 2026-12-24). The bar at
   the top says nothing is saved, and Exit is always there, as is Esc. When it's done your skater cheers, and the way on is
   one tap. No XP is earned here: that's for finding the pages on your own. What happens on the page is in tries.js. */

import { TRIES } from "./tries.js";
import { keepLearned } from "./plan.js";
import { el, button, pic, rink, styled } from "./bits.js";
import { yourPictures, picturesIn } from "../skill/pictures.js";
import { icon } from "../frame/icons.js";

/* The only thing kept: that this one's been tried, with your settings (account/records.js). */
async function tried(id) {
  if (!keepLearned(id)) return;
  try {
    const [{ stamp }, { syncSoon }] = await Promise.all([import("../account/stamps.js"), import("../account/auto.js")]);
    stamp("settings");
    syncSoon();
  } catch {
    /* sent with the next change */
  }
}

/* next: { label, go }, or a function that gives it once this one's done. skip: goes on without finishing (the tour).
   closed: after Exit or Esc. */
export async function openPreview(id, { next, skip, closed } = {}) {
  await styled();
  const d = el("dialog", "tour pv");
  d.setAttribute("aria-labelledby", "pv-h");
  let gone = false;
  const leave = (then) => {
    gone = true;
    d.close();
    then?.();
  };
  d.addEventListener("close", () => {
    d.remove();
    if (!gone) closed?.();
  });
  document.body.append(d);

  const start = () => {
    const what = TRIES[id], bar = el("header", "pv-bar"), says = el("b"), stage = el("div", "pv-stage"), say = el("section", "tour-say pv-say"), top = el("div", "tour-top"), face = el("span", "tour-face"), img = pic(), text = el("div"), h = el("h2"), p = el("p");
    says.append(icon("eye"), "Preview, nothing is saved");
    bar.append(says, button("Exit", "pv-exit", () => d.close()));
    h.id = "pv-h";
    h.tabIndex = -1;
    text.setAttribute("aria-live", "polite");
    text.append(h, p);
    face.dataset.b = "wave";
    face.append(img);
    top.append(face, text);
    if (skip) top.append(button("Skip", "btn tour-next", () => leave(skip)));
    say.append(top);
    const tell = (a, b) => {
      h.textContent = a;
      p.textContent = b;
    };
    d.classList.remove("tr-hi");
    d.replaceChildren(bar, stage, say);
    tell(...what.say);
    let over = false;
    what.build(stage, {
      tell,
      done: (how) => {
        if (over || !stage.isConnected) return;
        over = true;
        tried(id);
        finish(what, how);
      },
    });
    yourPictures([{ img, id: "head-wave" }]);
    h.focus({ preventScroll: true }); // what to do is read out first, and no button looks picked
  };
  const finish = (what, how) => {
    const h = el("h2", null, typeof what.done === "function" ? what.done(how) : what.done), you = el("span", "tr-you"), a = pic(), b = pic("tr-under"), go = el("div", "tr-go"), on = typeof next === "function" ? next() : next;
    h.id = "pv-h";
    h.tabIndex = -1;
    you.setAttribute("aria-hidden", "true");
    you.append(a, b);
    go.append(on ? button(on.label, "btn", () => leave(on.go)) : button("Done", "btn", () => d.close()), button("Try it again", "btn btn--card", start));
    d.classList.add("tr-hi");
    d.replaceChildren(rink(), you, h, go, button("Exit", "tr-skip", () => d.close()));
    /* In the jacket just picked, after dressing up. */
    const both = [a, b].map((img) => ({ img, id: "rink-star" }));
    how && typeof how === "object" ? picturesIn("try", both.map((x) => ({ ...x, outfit: how }))) : yourPictures(both);
    h.focus({ preventScroll: true });
  };
  start();
  d.showModal();
  d.querySelector("#pv-h").focus({ preventScroll: true });
}
