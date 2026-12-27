/* The app icon picker in Look: five 3-D ones (the owner's picks, 2026-12-24, design/app-icons.jpg; made by design/appicons).
   Somebody who had picked one of the eight before them gets the white skate. The choice is kept on this phone only: each
   phone's Home Screen has its own icon, taken at the moment Skate Lodge is added there. js/look.js reads the same name
   before every page is drawn and points the page's icon links at the chosen icon. Only an icon from ICONS is stored.
   On a computer (the owner, 2026-12-23) the words are about the Dock or taskbar, and the page has to open again after
   a choice: Safari there reads which icon to use only once for each opening. */

export const ICON_KEY = "skatelodge.icon.v1";
export const DEFAULT_ICON = "skate";
export const ICONS = [
  { id: "skate", name: "White skate" },
  { id: "black", name: "Black skate" },
  { id: "lodge", name: "Lodge" },
  { id: "eight", name: "Figure eight" },
  { id: "uwfs", name: "UW Figure Skating" },
];
const byId = new Map(ICONS.map((i) => [i.id, i]));

/* The icon chosen on this phone, or the default. */
export function iconOf(store = localStorage) {
  try {
    const id = store.getItem(ICON_KEY);
    return byId.has(id) ? id : DEFAULT_ICON;
  } catch {
    return DEFAULT_ICON;
  }
}

export const iconWords = (id) => (byId.get(id) || byId.get(DEFAULT_ICON)).name;
/* Its picture on the app's own pages. */
export const iconPic = (id) => `/icons/${byId.has(id) ? id : DEFAULT_ICON}.webp`;

/* The page's own icon links, pointed at an icon: the same three js/look.js sets before the page is drawn. */
export function pointLinks(id, doc = document) {
  const own = id === DEFAULT_ICON;
  const set = (rel, href) => doc.querySelector(`link[rel="${rel}"]`)?.setAttribute("href", href);
  set("apple-touch-icon", own ? "/apple-touch-icon.png" : `/icons/${id}-180.png`);
  set("manifest", own ? "/manifest.webmanifest" : `/icons/${id}.webmanifest`);
  set("icon", own ? "/icon-192.png" : `/icons/${id}-192.png`);
}

export function pickIcon(id, doc = document, store = localStorage) {
  if (!byId.has(id)) return false;
  try {
    if (id === DEFAULT_ICON) store.removeItem(ICON_KEY);
    else store.setItem(ICON_KEY, id);
  } catch { /* a private window may refuse; this page still changes */ }
  pointLinks(id, doc);
  return true;
}

/* Every place on the page that shows the chosen icon: its picture and its name. */
function drawChosen(id, doc = document) {
  for (const img of doc.querySelectorAll("img[data-chosen-icon]")) img.setAttribute("src", iconPic(id));
  for (const el of doc.querySelectorAll("[data-chosen-icon-name]")) el.textContent = iconWords(id);
  for (const a of doc.querySelectorAll("a[data-chosen-icon-save]")) a.setAttribute("href", `/icons/${id}-512.png`);
}

/* A computer: a mouse or trackpad, and not an iPhone, an iPad (which calls itself a Mac) or an Android phone. */
export const onComputer = (nav = navigator, mm = matchMedia) =>
  mm("(hover: hover) and (pointer: fine)").matches && !/iPhone|iPad|iPod|Android/.test(nav.userAgent || "") && !(/Mac/.test(nav.userAgent || "") && nav.maxTouchPoints > 1);

/* Which steps to show for changing the icon of one that's already in the Dock or taskbar: each browser has its own way. */
export function browserOf(ua = navigator.userAgent || "") {
  if (/Edg\//.test(ua)) return "edge";
  if (/OPR\/|Firefox\//.test(ua)) return "other";
  if (/Chrome\//.test(ua)) return "chrome";
  return /Macintosh/.test(ua) && /Safari\//.test(ua) ? "safari" : "other";
}

/* Opened from the Home Screen: that copy keeps its own storage, apart from Safari, and the icon it was added with
   (seen on the simulated iPhone, 2026-12-11), so a choice made in it would change nothing. It says how to change it. */
export const fromHomeScreen = (nav = navigator, mm = matchMedia) =>
  nav.standalone === true || mm("(display-mode: standalone)").matches;

/* Whether opening the page again would lose something: a form with something typed or ticked, or a step of signing in that
   starts over (two-step codes, a new password). */
const STEPS = ["newpw", "mail", "setup", "code", "reset"];
export const wouldLose = (doc = document) =>
  STEPS.some((id) => doc.getElementById(id)?.hidden === false) ||
  [...doc.querySelectorAll("form :is(input, textarea)")].some((i) => (["radio", "checkbox"].includes(i.type) ? i.checked !== i.defaultChecked : i.value !== i.defaultValue));

const PICKED = "skatelodge.icon.picked";
const $ = (id) => document.getElementById(id);
const say = (words, button = false) => {
  $("icon-ready").hidden = false;
  $("icon-ready").textContent = words;
  $("icon-again").hidden = !button;
};
function openAgain() {
  try { sessionStorage.setItem(PICKED, "1"); } catch { /* the page then opens at its top */ }
  location.reload();
}
/* A pick on a computer. After a click the page opens again by itself, unless that would lose something. With the keyboard
   there's a button instead: the arrow keys pick every icon they pass (the separate review, 2026-12-23). */
let clicked = false, again = 0;
function picked() {
  clearTimeout(again);
  const lose = wouldLose();
  if (clicked && !lose) {
    again = setTimeout(() => (wouldLose() ? say(LATER, true) : openAgain()), 400);
    return;
  }
  say(lose ? LATER : "One more step before you add it: open this page again, so your browser sees the new icon.", true);
}
const LATER = "Before you add it: finish what you're doing here, then open this page again, so your browser sees the new icon.";
/* Back at the choice after that, once the Look card shows (it waits for the account), unless the skater has moved on. */
function backToChoice() {
  try {
    if (!sessionStorage.getItem(PICKED)) return;
    sessionStorage.removeItem(PICKED);
  } catch { return; }
  let moved = false;
  for (const e of ["pointerdown", "keydown", "wheel"]) addEventListener(e, () => (moved = true), { once: true, passive: true });
  const until = Date.now() + 8000;
  const go = () => {
    const r = document.querySelector('input[name="icon"]:checked');
    if (!r?.getClientRects().length) return Date.now() < until && setTimeout(go, 100);
    say(`Ready: add Skate Lodge now and it gets ${iconWords(iconOf())}. One that's already there keeps its old icon: follow the steps below.`);
    if (moved || document.activeElement !== document.body) return;
    r.focus({ preventScroll: true });
    r.closest("label").scrollIntoView({ block: "center" });
  };
  go();
}

if (typeof document !== "undefined") {
  const computer = onComputer(), added = fromHomeScreen();
  for (const el of document.querySelectorAll("[data-on]")) el.hidden = (el.dataset.on === "computer") !== computer;
  if (added && !computer) {
    for (const [id, off] of [["icon-pick", true], ["icon-change", true], ["icon-here", false]]) {
      const el = document.getElementById(id);
      if (el) el.hidden = off;
    }
  }
  /* Opened from the Dock: it's added already, so only the steps for changing it are true. */
  if (added && computer && $("icon-before")) $("icon-before").textContent = "Picking one here doesn't change your Dock or taskbar by itself. Follow the steps under the icons.";
  const mine = browserOf();
  for (const el of document.querySelectorAll("[data-browser]")) el.hidden = el.dataset.browser !== mine;
  if (added) for (const el of document.querySelectorAll("[data-not-added]")) el.remove();
  const now = iconOf();
  for (const r of document.querySelectorAll('input[name="icon"]')) {
    r.checked = r.value === now;
    r.addEventListener("change", () => {
      if (!r.checked || !pickIcon(r.value)) return;
      drawChosen(r.value);
      if (computer && !added && iconOf() === r.value) picked();
    });
  }
  drawChosen(now);
  if (computer && !added) {
    $("icon-pick")?.addEventListener("pointerdown", () => (clicked = true));
    $("icon-pick")?.addEventListener("keydown", () => (clicked = false));
    $("icon-again")?.addEventListener("click", openAgain);
    backToChoice();
  }
}
