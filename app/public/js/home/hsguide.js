/* The Home Screen guide (ROADMAP: "Show each new skater how to add Skate Lodge to the Home Screen, so lock-screen alerts can
   work: on first use, or the first time they sign in"; drawn in design/screens.html, "The Home Screen guide"). A sheet over
   Home, on an iPhone in Safari only, never inside the Home Screen copy. Shown once on first use, and once more on the next
   Home after the first sign-in on this phone. The steps are the You page's (the owner, 2026-12-11: newer Safari keeps Share
   in the menu at the left of the address bar). Kept on this phone only; nothing is sent. */

import { iconOf } from "../account/icon.js";

export const GUIDE_KEY = "skatelodge.hsguide.v1";
/* null: never shown. "seen": shown once. "again": signed in since, so show it once more. "done": never again. */
const STATES = ["seen", "again", "done"];

export function guideState(store = localStorage) {
  try {
    const v = store.getItem(GUIDE_KEY);
    return STATES.includes(v) ? v : null;
  } catch {
    return "done";
  }
}

/* An iPhone (or iPad, or iPod) in its browser: the only place adding to the Home Screen is what alerts need. */
export function inBrowserOnIphone(nav = navigator, mm = (q) => matchMedia(q)) {
  const iphone = /iPhone|iPad|iPod/.test(nav.userAgent || "");
  const standalone = nav.standalone === true || mm("(display-mode: standalone)").matches;
  return iphone && !standalone;
}

export const shouldShow = (state, inBrowser) => inBrowser && (state === null || state === "again");

/* What the state becomes once the sheet has been shown, whichever button closed it. */
export const afterShown = (state) => (state === "again" ? "done" : "seen");

/* A sign-in that finished on this phone (the code was accepted): the guide comes back once, if it was only seen once. */
export function afterSignIn(store = localStorage) {
  try {
    if (store.getItem(GUIDE_KEY) === "seen") store.setItem(GUIDE_KEY, "again");
  } catch {
    /* Private browsing that can't keep anything: the You page's card is still there. */
  }
}

/* Safari's Share (a box with an arrow out of it) and Add to Home Screen (a plus in a rounded square), drawn as lines. */
const SHARE = ["M12 15V3M8 7l4-4 4 4", "M7 10H5v11h14V10h-2"];
const ADD = ["M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z", "M12 8v8M8 12h8"];
const NS = "http://www.w3.org/2000/svg";
function glyph(paths) {
  const svg = document.createElementNS(NS, "svg");
  for (const [k, v] of [["viewBox", "0 0 24 24"], ["width", "22"], ["height", "22"], ["aria-hidden", "true"], ["fill", "none"],
    ["stroke", "currentColor"], ["stroke-width", "2"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"]]) svg.setAttribute(k, v);
  for (const d of paths) {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d);
    svg.append(p);
  }
  return svg;
}

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

function step(n, title, sub, icon) {
  const li = el("li", "hsg-step");
  li.append(el("span", "hsg-n", String(n)));
  const words = el("span", "hsg-words");
  words.append(el("b", null, title), el("span", "hsg-sub", sub));
  li.append(words);
  if (Array.isArray(icon)) {
    const i = el("span", "hsg-ic");
    i.append(glyph(icon));
    li.append(i);
  } else if (icon) li.append(icon);
  return li;
}

/* Opens the sheet if it's due. The state is moved on as it opens, so a page closed without a tap doesn't show it forever. */
export function maybeGuide({ doc = document, store = localStorage, inBrowser = inBrowserOnIphone() } = {}) {
  const state = guideState(store);
  if (!shouldShow(state, inBrowser)) return false;
  try {
    store.setItem(GUIDE_KEY, afterShown(state));
  } catch {
    return false;
  }
  if (doc.getElementById("hs-guide")) return false;
  const d = el("dialog", "sg-dlg");
  d.id = "hs-guide";
  d.setAttribute("aria-labelledby", "hsg-h");
  const box = el("div", "sg hsg");
  const h = el("h2", null, "Get alerts on your lock screen");
  h.id = "hsg-h";
  h.tabIndex = -1;
  const icon = el("img", "hsg-app");
  icon.src = `/icons/${iconOf(store)}.svg`;
  icon.alt = "";
  icon.width = icon.height = 40;
  const steps = el("ol", "hsg-steps");
  steps.append(
    step(1, "Tap Share", "If you don't see it, tap the button with three lines at the left of the address bar, then Share.", SHARE),
    step(2, "Tap Add to Home Screen, then Add", "If it isn't in the list, tap View More to find it.", ADD),
    step(3, "Open Skate Lodge from its icon", "Sign in there, then turn alerts on in Profile.", icon),
  );
  const why = el("p", "sg-sub", "An iPhone shows alerts only from apps on the Home Screen: when a session you picked changes, or your blades are due for sharpening. It takes three taps.");
  const acts = el("div", "hsg-acts");
  const later = el("button", "btn btn--plain", "Later");
  const ok = el("button", "btn", "Got it");
  later.type = ok.type = "button";
  later.addEventListener("click", () => d.close());
  ok.addEventListener("click", () => d.close());
  acts.append(later, ok);
  box.append(h, why, steps, acts);
  d.append(box);
  d.addEventListener("click", (e) => e.target === d && d.close());
  doc.body.append(d);
  d.showModal();
  h.focus();
  return true;
}
