/* The dark bar at the bottom of "Run the club": what was just answered, with Undo while it hasn't been sent (holding.js). */
import { icon } from "../frame/icons.js";
import { el, button, hidden } from "../messages/el.js";
import { storedSession } from "../frame/cloud.js";
import { holder } from "./holding.js";

let box = null, said = null, hush = null;
const user = () => storedSession()?.user || "";
function place() {
  if (box?.isConnected) return;
  box = el("div", "rc-bar");
  said = el("p");
  said.setAttribute("role", "status");
  const undo = button("Undo", "rc-undo", () => line.undo());
  box.append(hidden(""), said, undo);
  box.firstChild.append(icon("check"));
  box.hidden = true;
  for (const [on, off] of [["pointerenter", "pointerleave"], ["focusin", "focusout"]]) box.addEventListener(on, () => line.pause(true)), box.addEventListener(off, () => line.pause(false));
  document.querySelector("main").after(box);
}
function show(words, undo) {
  place();
  clearTimeout(hush);
  box.hidden = !words;
  box.classList.toggle("is-told", !undo);
  box.lastChild.hidden = !undo;
  said.textContent = words || "";
}
/* Said with nothing to undo: what the account answered. */
export function tell(words) {
  if (!words) return;
  show(words, false);
  hush = setTimeout(() => show(null), 7000);
}
const line = holder({ changed: (a) => show(a?.words, Boolean(a)) });
/* Never sent for someone else: another account may have signed in on this device meanwhile. */
export const hold = (a) => {
  const who = user();
  line.hold({ ...a, send: () => (user() === who ? a.send() : null) });
};
export const forget = line.forget;

/* Leaving sends it: a link waits for that, a moment at most, so the page it opens is up to date. */
const PATIENCE = 2500;
document.addEventListener("click", (e) => {
  const a = e.target.closest?.("a[href]");
  if (!a || !line.busy() || a.closest("[data-stay]") || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  const to = a.href;
  Promise.race([line.send(), new Promise((r) => setTimeout(r, PATIENCE))]).then(() => location.assign(to));
}, true);
document.addEventListener("visibilitychange", () => document.hidden && line.send());
for (const x of ["pagehide", "popstate", "hashchange"]) addEventListener(x, () => line.send());
