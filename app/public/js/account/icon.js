/* The app icon picker in Look (the owner, 2026-12-11: build the icons approved 2026-12-03, design/icons-2.html; the
   default is icon 7, the chimney smoke curling into the S, in Night ice). The choice is kept on this phone only: each
   phone's Home Screen has its own icon, taken at the moment Skate Lodge is added there. js/look.js reads the same name
   before every page is drawn and points the page's icon links at the chosen icon. Only an icon from ICONS is stored. */

export const ICON_KEY = "skatelodge.icon.v1";
export const DEFAULT_ICON = "smoke-night";
export const ICONS = [
  { id: "smoke-night", name: "Smoke into the S", way: "Night ice" },
  { id: "smoke-seattle", name: "Smoke into the S", way: "Seattle" },
  { id: "roof-night", name: "Roof on the S", way: "Night ice" },
  { id: "roof-seattle", name: "Roof on the S", way: "Seattle" },
  { id: "rink-night", name: "S on a rink", way: "Night ice" },
  { id: "rink-seattle", name: "S on a rink", way: "Seattle" },
  { id: "snow-night", name: "Snowy S", way: "Night ice" },
  { id: "snow-seattle", name: "Snowy S", way: "Seattle" },
  { id: "uwfs", name: "UW Figure Skating", way: "" },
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

/* "Smoke into the S, in Night ice" */
export const iconWords = (id) => {
  const i = byId.get(id) || byId.get(DEFAULT_ICON);
  return i.way ? `${i.name}, in ${i.way}` : i.name;
};

/* The page's own icon links, pointed at an icon: the same three js/look.js sets before the page is drawn. */
export function pointLinks(id, doc = document) {
  const own = id === DEFAULT_ICON;
  const set = (rel, href) => doc.querySelector(`link[rel="${rel}"]`)?.setAttribute("href", href);
  set("apple-touch-icon", own ? "/apple-touch-icon.png" : `/icons/${id}-180.png`);
  set("manifest", own ? "/manifest.webmanifest" : `/icons/${id}.webmanifest`);
  set("icon", own ? "/icon.svg" : `/icons/${id}.svg`);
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
  for (const img of doc.querySelectorAll("img[data-chosen-icon]")) img.setAttribute("src", `/icons/${id}.svg`);
  for (const el of doc.querySelectorAll("[data-chosen-icon-name]")) el.textContent = iconWords(id);
}

/* Opened from the Home Screen: that copy keeps its own storage, apart from Safari, and the icon it was added with
   (seen on the simulated iPhone, 2026-12-11), so a choice made in it would change nothing. It says how to change it. */
export const fromHomeScreen = (nav = navigator, mm = matchMedia) =>
  nav.standalone === true || mm("(display-mode: standalone)").matches;

if (typeof document !== "undefined") {
  if (fromHomeScreen()) {
    for (const [id, off] of [["icon-pick", true], ["icon-change", true], ["icon-here", false]]) {
      const el = document.getElementById(id);
      if (el) el.hidden = off;
    }
  }
  const now = iconOf();
  for (const r of document.querySelectorAll('input[name="icon"]')) {
    r.checked = r.value === now;
    r.addEventListener("change", () => {
      if (r.checked && pickIcon(r.value)) drawChosen(r.value);
    });
  }
  drawChosen(now);
}
