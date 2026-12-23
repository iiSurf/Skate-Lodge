/* What Practice adds in a wide window (design/desktop/5-practice.jpg, 2026-12-22): New ice session in the header, This
   week, your last eight weeks, and Coach with the other rooms. From the log this browser keeps and your own progress. */

import { icon } from "../frame/icons.js";
import { WIDE } from "../frame/side.js";
import { readClock, writeClock, readSkates } from "../skates/store.js";
import { startClock } from "../skates/clock.js";
import { weekBody, eightBody } from "./weekcard.js";

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
let week = null, eight = null, progress = null;
function build() {
  const right = document.querySelector(".cols-right");
  if (!right) return false;
  if (!week) {
    week = el("section", "card stack");
    eight = el("section", "card stack");
    const go = el("button", "btn btn--small top-go", readClock() ? "On the ice now" : "New ice session"), li = el("li"), a = el("a", "all-tile"), ic = el("span", "all-ic");
    go.type = "button";
    /* The clock runs on Home, where it's ended too (home/skates.js). */
    go.addEventListener("click", () => {
      if (!readClock()) writeClock(startClock(readSkates().current));
      location.href = "/home";
    });
    document.querySelector(".top-acts").prepend(go);
    a.href = "/coach";
    a.dataset.page = "coach";
    ic.append(icon("whistle"));
    a.append(ic, el("span", "all-name", "Coach"));
    li.className = "is-wide";
    li.append(a);
    document.querySelector(".pr-tiles ul").append(li);
  }
  if (!week.isConnected) right.prepend(week, eight);
  return true;
}
/* sessions: the log's; p: myProgress's answer once it's here. */
export function showWide(sessions, today, p) {
  if (p !== undefined) progress = p && !p.error && p.signedIn !== false ? p : null;
  if (!matchMedia(WIDE).matches || !build()) return;
  week.replaceChildren(el("h2", null, "This week"), weekBody(sessions, today, progress));
  eight.replaceChildren(el("h2", null, "Your last eight weeks"), eightBody(sessions, today), el("p", "note", "Sessions a week"));
}
