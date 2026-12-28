/* The top and the lines of the Profile page (design/new-look-rest-you.jpg and -desk.jpg, the owner's yes 2026-12-23): your
   skater on the picture you chose, your card, one short line for each setting, and the parts a line opens (#v=...). What
   each setting does stays in account.js, coaches.js, season.js, look.js and icon.js. */
import { gameCall } from "./auto.js";
import { myOutfit, localWorn } from "../skill/outfit.js";
import { setOf } from "../skill/setlist.js";
import { yourPictures } from "../skill/pictures.js";
import { PICTURES, CHARMS, artNode } from "../profile/art.js";
import { icon } from "../frame/icons.js";
import { ICONS, iconOf, iconPic, onComputer } from "./icon.js";
import { LESSONS, readLearned } from "../tour/plan.js";
import { rings } from "../frame/ring.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
for (const n of document.querySelectorAll("[data-ic]")) n.append(icon(n.dataset.ic));

/* ---------- the top ---------- */

/* you: your skater on your picture. in: signing in, on the night rink. band: a step or a part of the page. */
const TOPS = { in: "Back to the ice", up: "New here?", you: "Profile", band: "Profile" };
/* words: a step's own big title, on the night rink. size: how small its top is drawn (css/codes.css). */
let said = "", size = "";
let top = ["in", "up", "you"].includes(document.body.dataset.top) ? document.body.dataset.top : "band"; // account/room.js, before this ran
export function topOf(kind, words = "", small = "") {
  top = kind;
  said = words;
  size = small;
  if (!viewNow()) paint();
}
export function titled(words) {
  TOPS.band = words;
  if (!viewNow()) paint();
}
function paint() {
  document.body.dataset.top = top;
  document.body.dataset.size = size;
  $("ac-h").textContent = said || TOPS[top];
  $("ac-acts").hidden = top !== "you";
  $("ac-back").hidden = true;
  const scene = { in: "night-land", up: "night-stroke" }[top];
  if (scene) yourPictures([{ img: $("ac-you"), id: scene }]).catch(() => {});
}

/* Learn the app: how many of the ten small things you've tried (/learn). */
export function showLearned() {
  const n = readLearned().length, all = LESSONS.length;
  $("v-learn").textContent = n === all ? "All ten tried" : n ? `${n} of ${all} tried` : "Ten small things to try";
  $("learn-ring").replaceChildren(...(n ? [rings(40, [{ r: 15.5, w: 6, c: "blue", v: n / all }]).svg] : []));
}
showLearned();
addEventListener("pageshow", showLearned);

/* ---------- the parts a line opens ---------- */

const VIEWS = { colors: "Themes", who: "Who can add me", blocked: "Blocked", codes: "Recovery codes", coach: "My coach", season: "Season starts", install: onComputer() ? "Add to Dock" : "Add to Home Screen" };
const viewNow = () => {
  if (location.hash === "#app-icon") return "colors";
  const v = /^#v=([a-z]+)$/.exec(location.hash)?.[1];
  return v && Object.hasOwn(VIEWS, v) ? v : null;
};
let opened = 0, from = 0, was = null;
function view() {
  const v = viewNow();
  if (v && !was) from = scrollY;
  if (v) document.body.dataset.v = v;
  else delete document.body.dataset.v;
  for (const s of document.querySelectorAll("[data-view]")) s.classList.toggle("is-open", s.dataset.view === v);
  if (v) {
    document.body.dataset.top = "band";
    $("ac-h").textContent = VIEWS[v];
    $("ac-acts").hidden = true;
    $("ac-back").hidden = false;
    if (location.hash === "#app-icon") $("app-icon").scrollIntoView();
    else scrollTo(0, 0);
    if (opened) $("ac-h").focus({ preventScroll: true });
  } else {
    paint();
    if (was) {
      scrollTo(0, from);
      document.querySelector(`#home a[href="#v=${was}"]`)?.focus({ preventScroll: true });
    }
  }
  was = v;
}
export function toHome() {
  if (!viewNow()) return;
  history.replaceState(history.state, "", location.pathname + location.search);
  view();
}
$("ac-back").append(icon("back"));
$("ac-back").addEventListener("click", () => (opened ? history.back() : toHome()));
addEventListener("hashchange", () => {
  if (viewNow() && !was) opened++;
  else if (!viewNow() && opened) opened--;
  view();
});

/* ---------- your card and your lines ---------- */

/* Someone signed out or changed: nothing of the last skater stays on the page, and none of their parts stays open. */
export function forgetYou() {
  if (!$("ac-name").textContent) return;
  for (const id of ["ac-name", "ac-title", "v-wardrobe", "v-who", "v-blocked", "v-codes", "rc-msg", "v-coach", "blocked-msg", "my-coaches-msg"]) $(id).textContent = "";
  for (const id of ["ac-nums", "ac-pic", "ac-charm", "blocked-list", "my-coaches-list", "rc-pass"]) $(id).replaceChildren();
  for (const r of document.querySelectorAll('input[name="who"]')) r.checked = false;
  $("ac-you").removeAttribute("src");
  $("ac-you").classList.remove("is-in");
  toHome();
}

/* still(): the same skater is still signed in. */
export async function drawYou(name, { still, stamps }, left = 2) {
  $("ac-name").textContent = name;
  const nums = (list) => $("ac-nums").replaceChildren(...list.map(([n, words]) => {
    const d = el("div");
    d.append(el("b", null, n == null ? "–" : String(n)), el("small", null, words));
    return d;
  }));
  if (!$("ac-nums").firstChild) nums([[null, "level"], [null, "badges"], [null, "rinks"]]);
  const before = JSON.stringify(localWorn());
  yourPictures([{ img: $("ac-you"), id: "night-stand" }]).catch(() => {});
  const [look, worn, badges, rinks] = await Promise.all([gameCall("my_look"), myOutfit(gameCall), gameCall("my_badges"), stamps()].map((x) => Promise.resolve(x).catch(() => null)));
  if (!still()) return;
  /* Changed on another device: drawn again in what the account says. */
  if (worn && JSON.stringify(localWorn()) !== before) yourPictures([{ img: $("ac-you"), id: "night-stand" }]).catch(() => {});
  if (worn) $("v-wardrobe").textContent = setOf(worn.wearing)?.name || "";
  /* It didn't come: asked for again in a moment, twice at most (2026-12-27). */
  if (!look || look.error) return void (left > 0 && setTimeout(() => still() && drawYou(name, { still, stamps }, left - 1), 2500));
  $("ac-title").textContent = look.title || "";
  $("ac-title").hidden = !look.title;
  $("ac-pic").replaceChildren(...(PICTURES[look.picture] ? [artNode(PICTURES[look.picture].svg, "")] : []));
  $("ac-charm").replaceChildren(...(CHARMS[look.charm] ? [artNode(CHARMS[look.charm].svg, "")] : []));
  if (badges?.error && left > 0) setTimeout(() => still() && drawYou(name, { still, stamps }, left - 1), 2500);
  const won = Array.isArray(badges) ? badges.filter((b) => b.earned).length : null;
  nums([[look.level, "level"], [won, won === 1 ? "badge" : "badges"], [rinks, rinks === 1 ? "rink" : "rinks"]]);
}

/* A wide window has room for nine colours and every icon on the page itself; the rest are behind "All 15". */
function wideCards() {
  const head = (words, more) => {
    const h = el("div", "lk-h");
    h.append(el("h2", null, words));
    if (more) h.append(Object.assign(el("a", null, more), { href: "#v=colors" }));
    return h;
  };
  const radios = [...document.querySelectorAll('input[name="look"]')], tiles = el("div", "ac-tiles"), icons = el("div", "ac-tiles ac-tiles--i");
  const mark = () => {
    for (const b of tiles.children) b.setAttribute("aria-pressed", String(radios.find((r) => r.checked)?.value === b.dataset.look));
    for (const b of icons.children) b.setAttribute("aria-pressed", String(iconOf() === b.dataset.id));
  };
  tiles.append(...radios.slice(0, 9).map((r) => {
    const b = el("button", "look-tile"), o = r.closest("label");
    b.type = "button";
    b.dataset.look = r.value;
    b.append(o.querySelector(".look-sw").cloneNode(true), el("span", null, o.lastElementChild.textContent));
    b.addEventListener("click", () => r.click());
    return b;
  }));
  /* The words about which icon a phone or a Dock really gets are beside the choice itself. */
  icons.append(...ICONS.map((i) => {
    const b = el("button", "ac-ib"), img = el("img");
    b.type = "button";
    b.dataset.id = i.id;
    img.src = iconPic(i.id);
    img.alt = i.name;
    b.append(img);
    b.addEventListener("click", () => {
      location.hash = "app-icon";
      document.querySelector(`input[name="icon"][value="${i.id}"]`)?.click();
    });
    return b;
  }));
  $("home-colors").append(head("Themes", "All 15"), tiles);
  $("home-icons").append(head("App icon"), icons);
  mark();
  $("look").addEventListener("change", mark);
}
wideCards();
view();
