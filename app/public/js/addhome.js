/* Make it your app (design/add-to-home.jpg, the owner's yes 2026-12-24): pick an icon, then an arrow to the browser's own
   button, then a card on Home until it's done. A friend of the owner's used the site for days and was never told: the old
   guide was a page of small text about alerts, shown once, that never said an icon could be chosen. Where each phone's
   button is, and when this shows, are in addhome/model.js. Nothing is sent anywhere. Built with DOM calls, never HTML. */

import { ICONS, iconOf, iconWords, pickIcon } from "./account/icon.js";
import { storedSession } from "./frame/cloud.js";
import { GUIDE_KEY, STEPS, guideState, keepState, placeOf, opensHere, isDue, cardShows } from "./addhome/model.js";

const NS = "http://www.w3.org/2000/svg";
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const button = (cls, text, onTap) => {
  const b = el("button", cls, text);
  b.type = "button";
  b.addEventListener("click", onTap);
  return b;
};
function draw(cls, box, ...paths) {
  const s = document.createElementNS(NS, "svg");
  for (const [k, v] of [["viewBox", box], ["class", cls], ["aria-hidden", "true"]]) s.setAttribute(k, v);
  for (const d of paths) {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d);
    s.append(p);
  }
  return s;
}
/* What each button looks like: a line that is only a dot is a dot, since the ends are round. */
const SIGNS = {
  lines: ["M4 6.5h16M4 12h16M4 17.500h9"], dots: ["M5 12h.01M12 12h.01M19 12h.01"], updots: ["M12 5v.01M12 12v.01M12 19v.01"], share: ["M12 15V3M8 7l4-4 4 4", "M7 10H5v11h14V10h-2"],
  more: ["M5 9l7 7 7-7"],
  add: ["M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z", "M12 8v8M8 12h8"], out: ["M13 4h7v7M20 4l-9 9", "M10 6H5v13h13v-5"],
};
const app = (cls, id = iconOf()) => Object.assign(el("img", cls), { src: `/icons/${id}.svg`, alt: "" });

/* Chrome on Android offers a one tap install, but only once someone has tapped the page and stayed half a minute
   (web.dev, read 2026-12-24). js/early.js keeps the offer until it's wanted here. */
const offer = () => globalThis.skateLodgeInstall || null;
async function install() {
  const e = offer();
  if (!e) return false;
  globalThis.skateLodgeInstall = null; // an offer can be used once
  try {
    await e.prompt();
    return (await e.userChoice)?.outcome === "accepted";
  } catch {
    return false;
  }
}

const sheet = () => document.querySelector('link[href="/css/addhome.css"]') ? null : new Promise((done) => {
  document.head.append(Object.assign(el("link"), { rel: "stylesheet", href: "/css/addhome.css", onload: done, onerror: done }));
});

let open = null;
/* The three screens in one dialog. from: "pick" or "steps". Resolves when it's closed. */
export async function showAdd({ from = "pick", place = placeOf() } = {}) {
  if (!place || open) return;
  await sheet();
  if (open || document.querySelector("dialog[open]")) return;
  const d = (open = el("dialog", "ah"));
  d.id = "add-home";
  d.setAttribute("aria-labelledby", "ah-h");
  const show = (cls, ...kids) => {
    d.className = `ah ${cls}`;
    d.replaceChildren(...kids);
    d.scrollTop = 0;
    const h = d.querySelector("h1");
    h.id = "ah-h";
    h.tabIndex = -1;
    if (d.open) h.focus();
  };
  const two = (a, b) => {
    const h = el("h1");
    h.append(`${a} `, el("br"), b);
    return h;
  };
  const added = () => {
    keepState("added");
    drawCard();
    show("ah-done", app("ah-big"), two("Open it", "from its icon"), el("p", "ah-sub", storedSession()?.user ? "Sign in there too." : "Sign up there, so it's only once."), button("ah-not", "Stay here", () => d.close()));
  };
  const go = async () => {
    if (!offer()) return steps();
    if (!(await install())) return;
    keepState("added"); // said here too: the page moves on before Chrome's own "appinstalled" can arrive
    drawCard();
    d.close();
  };
  const pick = () => {
    const big = app("ah-big"), said = el("p", "sr-only"), grid = el("fieldset", "ah-pick");
    said.setAttribute("aria-live", "polite");
    grid.append(el("legend", "sr-only", "Your icon"));
    for (const { id } of [ICONS.at(-1), ...ICONS.slice(0, -1)]) {
      const l = el("label"), r = Object.assign(el("input", "sr-only"), { type: "radio", name: "ah-icon", value: id, checked: id === iconOf() });
      r.setAttribute("aria-label", iconWords(id));
      r.addEventListener("change", () => {
        if (!pickIcon(id)) return;
        big.src = `/icons/${id}.svg`;
        drawCard();
      });
      l.append(r, app("", id));
      grid.append(l);
    }
    const low = el("div", "ah-low");
    low.append(grid, button("ah-go", "Put it on my phone", go), button("ah-not", "Not now", () => d.close()));
    show("ah-first", two("Make it", "your app"), el("p", "ah-sub", "Pick your icon"), big, said, low);
  };
  const steps = () => {
    const { at, list } = STEPS[place], top = el("div", "ah-top"), ol = el("ol", "ah-steps"), x = button("ah-x", "", () => d.close());
    x.setAttribute("aria-label", "Close");
    x.append(draw("ah-line", "0 0 24 24", "M6 6l12 12M18 6L6 18"));
    top.append(app("ah-app"), at ? two("Follow", "the arrow") : two("Put it on", "your phone"), x);
    for (const [title, words, sign] of list) {
      const li = el("li"), w = el("div"), s = el("span", "ah-sign");
      w.append(el("h2", null, title));
      if (words) w.append(el("p", null, words));
      s.append(draw(`ah-line${/dots/.test(sign) ? " is-dots" : ""}`, "0 0 24 24", ...SIGNS[sign]));
      li.append(w, s);
      ol.append(li);
    }
    const kids = [top, ol];
    if (place !== "inapp") kids.push(button("ah-did", "It's on my phone", added));
    if (at) {
      const a = el("div", `ah-arrow is-${at}`);
      a.setAttribute("aria-hidden", "true");
      a.append(draw("ah-line", "0 0 52 96", "M26 6v78M7 64l19 21 19-21"), el("b", null, "Start here"));
      kids.push(a);
    }
    show("ah-how", ...kids);
  };
  if (from === "steps") steps();
  else pick();
  document.body.append(d);
  d.showModal();
  d.querySelector("h1").focus();
  return new Promise((done) => d.addEventListener("close", () => {
    open = null;
    d.remove();
    done();
  }, { once: true }));
}

/* The first screen, once, on the way in. True when it opened; it's noted as shown before it's drawn, so a page closed
   without a tap doesn't bring it back. */
export function firstTime() {
  if (!isDue({ place: placeOf(), state: guideState(), here: opensHere() })) return null;
  if (!keepState("seen")) return null;
  return showAdd();
}

/* Home's card, until it's on the phone. */
export function drawCard(main = document.getElementById("main")) {
  const was = document.getElementById("hm-add"), place = placeOf();
  if (!main || !document.getElementById("hm-join")) return; // only Home
  if (!cardShows({ place, state: guideState() })) return was?.remove();
  const card = el("section", "hm-add"), w = el("div");
  card.id = "hm-add";
  card.setAttribute("aria-label", "Put Skate Lodge on your phone");
  w.append(el("h2", null, "Put it on your phone"), el("p", null, "Takes a moment"));
  card.append(app("ah-app"), w, button("", "Show me", () => showAdd()));
  if (was) was.replaceWith(card);
  else main.prepend(card);
}

if (typeof window !== "undefined") {
  window.addEventListener("appinstalled", () => {
    keepState("added");
    drawCard();
    open?.close();
  });
  window.addEventListener("storage", (e) => e.key === GUIDE_KEY && drawCard());
}
