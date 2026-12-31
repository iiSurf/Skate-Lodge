/* Asks before something is done that can't be taken back lightly, in the app's own sheet. Every page asks this way: the browser's
   own question can stay away without a word, and then the button does nothing (seen on the simulated iPhone, 2026-12-30). A test
   keeps that one out (tests/ask-first.test.js). */
import { el, button, sheetOf } from "../messages/el.js";

let asking = null, n = 0; // the question that's up now
/* The second tap of a double tap lands on the sheet as it comes up, maybe right on yes: for this long, in ms, taps don't count. */
const SOON = 350;

/* Gives true for yes, and false for the other button, Escape, a tap outside, or the page moving on behind it. One question at a
   time: a second one, from a double tap, is a no. text may be null. By the time the answer comes, the sheet is gone and the focus
   is back on opener, so what follows may move it. */
export function askFirst(opener, title, text, yes, no = "Cancel") {
  if (asking?.open && asking.isConnected) return Promise.resolve(false);
  return new Promise((done) => {
    const w = sheetOf(null, title), box = el("div", "stack"), why = text ? el("p", "note", text) : null, moved = new AbortController();
    let up = 0, over = false;
    /* Chrome says "close" only with its next picture of the page, so a tap doesn't wait for that. */
    const end = (v) => {
      if (over) return;
      over = true;
      moved.abort();
      w.close();
      d.remove();
      opener?.focus?.({ preventScroll: true });
      done(v);
    };
    const answer = (v) => (e) => e.timeStamp - up < SOON || end(v);
    box.append(button(yes, "btn sf-wide", answer(true)), button(no, "btn btn--plain sf-wide", answer(false)));
    w.fill(el("h2", null, title), why, box);
    const d = (asking = box.closest("dialog"));
    up = performance.now();
    w.hold(true);
    setTimeout(() => w.hold(false), SOON);
    d.classList.add("ask-sheet");
    if (why) d.setAttribute("aria-describedby", (why.id = `ask-why-${++n}`));
    d.addEventListener("close", () => end(false));
    for (const t of ["popstate", "hashchange"]) addEventListener(t, () => end(false), { signal: moved.signal });
  });
}
