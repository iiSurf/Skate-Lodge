/* 10 XP the first time a skater opens each page (the owner, 2026-12-24). The database holds the list of pages and the 10
   (0070_pages_opened.sql); this only says which page is on the screen, once, for a signed-in skater. What the account has
   opened so far is noted here for the day, so moving about asks nothing twice, and a fresh start on another device is
   noticed by the next day. */
import { storedSession } from "./cloud.js";
import { pageForPath } from "./pages.js";
import { dayHere } from "./visits.js";

export const OPENED_KEY = "skatelodge.opened.v1";
/* Every page that counts, as the database names them, with the words and address for each. */
export const OPENED = [
  ["home", "Home", "/home"], ["ice", "Ice", "/"], ["practice", "Practice", "/practice"], ["messages", "Messages", "/messages"], ["club", "Club", "/club"],
  ["trophies", "Trophies", "/trophies"], ["jumplab", "Jump Lab", "/jumplab"], ["skill", "Skill cards", "/skill"], ["warmup", "Warm up", "/warmup"],
  ["sessions", "Sessions", "/sessions"], ["friends", "Friends", "/friends"], ["passport", "Passport", "/passport"], ["map", "Rink map", "/map"],
  ["music", "Music room", "/music"], ["programs", "Programs", "/programs"], ["journal", "Journal", "/journal"], ["coach", "Coach", "/coach"],
  ["skates", "My skates", "/skates"], ["shops", "Shops", "/shops"], ["pond", "The pond", "/pond"], ["wardrobe", "Wardrobe", "/wardrobe"],
  ["account", "Profile", "/account"], ["privacy", "Privacy", "/privacy"],
];
const IDS = new Set(OPENED.map(([id]) => id));
/* Pages the menu lights another for, but which count as themselves; and the ones that aren't for looking around. */
const OWN = { "/skill": "skill", "/programs": "programs", "/journal": "journal", "/shops": "shops", "/messages": "messages", "/pond": "pond", "/wardrobe": "wardrobe", "/team": "club", "/review": null, "/learn": null, "/start": null, "/first-day": null, "/probe": null };

export function openedName(path) {
  const p = String(path || "/").split(/[?#]/)[0].replace(/\.html$/, "").replace(/\/+$/, "") || "/";
  const id = Object.hasOwn(OWN, p) ? OWN[p] : pageForPath(path);
  return IDS.has(id) ? id : null;
}

export function cleanOpened(raw, { user, day }) {
  if (!raw || typeof raw !== "object" || raw.user !== user || raw.day !== day || !Array.isArray(raw.pages)) return null;
  return raw.pages.filter((p) => IDS.has(p));
}
const read = (storage, who) => {
  try {
    return cleanOpened(JSON.parse(storage.getItem(OPENED_KEY)), who);
  } catch {
    return null;
  }
};
/* Resolves to { page, isNew, pages }, or null when there was nothing to ask or no answer: then the next opening tries again. */
export async function sayOpened(path, { storage = globalThis.localStorage, session = storedSession(), day = dayHere(), ask } = {}) {
  const page = openedName(path);
  if (!page || !session?.ready || !session.user) return null;
  const who = { user: session.user, day };
  if (read(storage, who)?.includes(page)) return null;
  const call = ask || (await import("../account/auto.js")).gameCall;
  const r = await call("page_opened", { p_page: page }).catch(() => null);
  if (!r?.ok || !r.pages) return null;
  const pages = Object.keys(r.pages).filter((p) => IDS.has(p));
  try {
    storage.setItem(OPENED_KEY, JSON.stringify({ ...who, pages }));
  } catch {
    /* Nothing is kept here: asked again next time, and paid once all the same. */
  }
  return { page, isNew: r.new === true, pages };
}
/* The tour's stop as the page opened. A page the tour brought you to isn't one you found yourself: it counts the next time
   you open it (the owner, 2026-12-24). Read at once, since Skip clears it. */
const TOUR_AT = "skatelodge.tour.at"; // the same name as in tour/plan.js
async function byTour(at, path) {
  return at != null && (await import("../tour/plan.js")).stopHere(at, path) != null;
}
/* A page that is really on the screen, a moment after it opens. */
export function thankForOpening() {
  let at = null;
  try {
    at = sessionStorage.getItem(TOUR_AT);
  } catch {
    /* nothing is kept here */
  }
  const look = () => {
    if (document.visibilityState !== "visible") return document.addEventListener("visibilitychange", look, { once: true });
    byTour(at, location.pathname)
      .then((led) => (led ? null : sayOpened(location.pathname + location.hash)))
      .then((r) => {
        if (r?.isNew) import("./plusxp.js").then((m) => m.showXp()).catch(() => {});
        /* A new account's first look at Home: the tour says hello, once (tour/plan.js). */
        if (r?.page === "home") import("../tour/plan.js").then((t) => t.isNewHere(r.pages) && !t.tourOffered() && import("../tour.js").then((m) => m.hello())).catch(() => {});
      })
      .catch(() => {});
  };
  setTimeout(look, 1200);
}
