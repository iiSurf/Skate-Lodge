/* The welcome page (design/desktop/8-welcome-signed-out.jpg, the owner's yes 2026-12-22): what a wide window shows a
   visitor who is signed out and has nothing set up yet. A phone goes to the first-day setup as before, and so does
   "Look around without an account" here. It is words and links: it asks nothing and shows nobody's data. */

import { icon } from "../frame/icons.js";
import { WIDE } from "../frame/side.js";

export const SEEN = "skatelodge.welcomed"; // this tab has shown it, so Ice doesn't bring you back (week.js)
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const link = (text, href, cls) => {
  const a = el("a", cls, text);
  a.href = href;
  return a;
};
const FEATURES = [
  ["ice", "cal", "Every rink, one week", "See your rinks side by side, and hear when your ice time changes.", "/"],
  ["practice", "book", "A plan for tonight", "Pick your skills, log them after, and watch them add up.", "/practice"],
  ["jumplab", "clip", "Measure a jump", "Count your turns from a video that stays on your device.", "/jumplab"],
  ["club", "flag", "Your club's home", "Channels, members and one link that invites everyone.", "/club"],
];
const picture = (file, w, h, cls) => {
  const i = el("img", cls);
  i.src = `/img/${file}`;
  i.alt = "";
  i.width = w;
  i.height = h;
  return i;
};

export function showWelcome() {
  try {
    sessionStorage.setItem(SEEN, "1");
  } catch {}
  const box = el("div", "wel"), nav = el("nav", "wel-nav"), brand = el("span", "wel-brand"), mark = picture("../icon.svg", 40, 40);
  nav.setAttribute("aria-label", "Skate Lodge");
  brand.append(mark, "Skate Lodge");
  nav.append(brand, link("Ice times", "/"), link("Jump Lab", "/jumplab"), link("Clubs", "/club"), link("Sign in", "/account", "wel-btn"));
  const words = el("div", "wel-words"), h1 = el("h1"), acts = el("div", "wel-acts"), own = el("p", "wel-own", "On your own? ");
  h1.append("Your skating,", el("br"), "all in one lodge");
  acts.append(link("Start a club", "/start", "wel-btn wel-btn--go"), link("I have a club's code", "/account#code", "wel-btn"));
  own.append(link("Look around without an account", "/first-day"));
  words.append(h1, el("p", null, "Ice times, practice, jumps and your club, on your phone and your computer. Free."), acts, own);
  const cards = el("div", "wel-cards");
  cards.append(...FEATURES.map(([id, ic, name, text, href]) => {
    const a = link("", href, "wel-card"), i = el("span", "jelly");
    i.dataset.c = id;
    i.append(icon(ic));
    a.append(i, el("h2", null, name), el("p", null, text));
    return a;
  }));
  /* The pond at night, as at the top of Home (css/rink.css, .pn), with two of our skaters on it. */
  const lake = el("div", "pn"), ice = el("span", "pn-in");
  lake.setAttribute("aria-hidden", "true");
  ice.append(el("i", "pn-snow"), picture("welcome-stroke.webp", 280, 480, "wel-skater wel-skater--1"), picture("welcome-spiral.webp", 480, 420, "wel-skater wel-skater--2"));
  lake.append(ice);
  box.append(lake, nav, words, cards);
  document.getElementById("main").prepend(box);
  document.body.classList.add("is-welcome");
  document.title = "Skate Lodge";
  /* Narrowed to a phone's width, it hands over to the setup a phone gets. */
  matchMedia(WIDE).addEventListener?.("change", (e) => !e.matches && location.replace("/first-day"));
}
