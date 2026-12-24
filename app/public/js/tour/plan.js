/* The tour's plan (design/first-tour.jpg, the owner's yes 2026-12-24): the stops, which page each is on, and what's kept.
   It walks through the real pages: which stop you're at is kept in this tab only, so closing the tab ends it. That it was
   offered is kept on this device, so nobody is asked twice; it's always on the Explore page. Plain functions, so the tests
   can check them without a page. */

export const TOUR_KEY = "skatelodge.tour.v1"; // offered here before
export const AT_KEY = "skatelodge.tour.at"; // this tab: the stop you're at

/* on: the first of these that's on the screen is lit. wide: what a computer lights instead. try: a skill to tap, drawn by
   the tour itself, so nothing is saved. */
export const STOPS = [
  { path: "/home", face: "wave", on: ["#hm-next", ".hm-now"], title: "Your next ice", words: "It's the first thing you see." },
  { path: "/home", face: "hello", on: [".tab-all"], wide: [".side"], title: "Everything's here", words: "Every page, one tap away.", wideWords: "Every page, one click away." },
  { path: "/", face: "back", on: [".ir-star", "main > *"], wide: [".iw-s", ".iw-choose", "main > *"], title: "Star your ice times", words: "Hear about it if one changes." },
  { path: "/practice", face: "cheer", try: true, on: ["#plan-list"], title: "Landed one? Tap it", words: "Go on, try." },
  { path: "/practice", face: "land", on: [".go-btn"], wide: [".top-go", ".side"], title: "Start a session", words: "It adds up your ice time and blade time." },
  { path: "/jumplab", face: "spin", on: ["#step-pick", "main > *"], title: "Film a jump", words: "Watch it slowly and count your turns." },
  { path: "/club", face: "snow", on: ["#doors", "#need", "#join", "main > :not([hidden])"], title: "Your team", words: "Chat, events and sign ups." },
  { path: "/trophies", face: "cheer", on: ["#tr-lv", "main > :not([hidden])"], wide: ["#road", "main > :not([hidden])"], title: "Every skate counts", words: "XP, levels and clothes to earn." },
];
export const END = "/explore";

const clean = (p) => String(p || "/").split(/[?#]/)[0].replace(/\.html$/, "").replace(/\/+$/, "").replace(/^\/index$/, "") || "/";
/* The stop to show on this page: the one kept, if it's here; after the browser's Back, the last one here before it; null
   when the skater has left the tour. */
export function stopHere(kept, path) {
  const n = Number(kept), here = clean(path);
  if (kept == null || kept === "" || !Number.isInteger(n) || n < 0 || n >= STOPS.length) return null;
  for (let i = n; i >= 0; i--) if (STOPS[i].path === here) return i;
  return null;
}

export function readAt(storage = globalThis.sessionStorage) {
  try {
    return storage.getItem(AT_KEY);
  } catch {
    return null;
  }
}
export function keepAt(n, storage = globalThis.sessionStorage) {
  try {
    n == null ? storage.removeItem(AT_KEY) : storage.setItem(AT_KEY, String(n));
    return true;
  } catch {
    return false;
  }
}
/* Offered on this device already, or not kept because the browser keeps nothing: then it's never offered by itself. */
export function tourOffered(storage = globalThis.localStorage) {
  try {
    return storage.getItem(TOUR_KEY) != null;
  } catch {
    return true;
  }
}
export function keepTour(storage = globalThis.localStorage) {
  try {
    storage.setItem(TOUR_KEY, "1");
  } catch {
    /* nothing is kept here */
  }
}
export function startTour() {
  keepTour();
  keepAt(0);
  location.href = STOPS[0].path;
}
/* "After you sign up, once": an account that has hardly looked around yet. pages: the ones it has opened. */
export const isNewHere = (pages) => Array.isArray(pages) && pages.length > 0 && pages.length <= 3;
