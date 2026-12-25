/* The tour's plan (design/first-tour.jpg, the owner's yes 2026-12-24): the stops, which page each is on, and what's kept.
   It walks through the real pages: which stop you're at is kept in this tab only, so closing the tab ends it. That it was
   offered is kept on this device, so nobody is asked twice; it's always on Learn and Explore. Plain functions, so the tests
   can check them without a page. */

export const TOUR_KEY = "skatelodge.tour.v1"; // offered here before
export const AT_KEY = "skatelodge.tour.at"; // this tab: the stop you're at

/* on: the first of these that's on the screen is lit. wide: what a computer lights instead. try: the small thing to do there
   (LESSONS), for a skater who'd rather learn by doing; Next goes on without it. */
export const STOPS = [
  { path: "/home", name: "Home", face: "wave", on: ["#hm-next", ".hm-now"], try: "session", title: "Your next ice", words: "Tap Start when you're on it.", wideWords: "Click Start when you're on it." },
  { path: "/", name: "Ice", face: "back", on: [".ir-star", "main > *"], wide: [".iw-s", ".iw-choose", "main > *"], try: "star", title: "Star your ice times", words: "Hear about it if one changes." },
  { path: "/practice", name: "Practice", face: "cheer", on: ["#plan-list > *", "#plan-list"], try: "landed", title: "Practice", words: "Tonight's skills, one tap each.", wideWords: "Tonight's skills, one click each." },
  { path: "/jumplab", name: "Jump Lab", face: "spin", on: ["#step-pick", "main > *"], try: "takeoff", title: "Film a jump", words: "Watch it slowly and count your turns." },
  { path: "/club", name: "Club", face: "snow", on: ["#doors", "#need", "#join", "main > :not([hidden])"], try: "bake", title: "Your team", words: "Chat, events and sign ups." },
  { path: "/club", name: "All pages", face: "hello", on: [".tab-all"], wide: [".side"], title: "Everything's here", words: "Every page, one tap away.", wideWords: "Every page, one click away." },
];
export const END = "/learn";

/* Learn the app (design/tour-try.jpg, the owner's yes 2026-12-24): ten small things to do in a preview, about 20 seconds
   each. The tour offers five of them on the way; all ten are on the Learn page, from Profile and the All menu. What happens
   in one is in tour/tries.js. */
export const LESSONS = [
  { id: "landed", name: "Log a waltz jump", page: "Practice", color: "practice", icon: "book" },
  { id: "star", name: "Star tonight's ice", page: "Ice", color: "ice", icon: "cal" },
  { id: "takeoff", name: "Find the takeoff", page: "Jump Lab", color: "jumplab", icon: "clip" },
  { id: "friend", name: "Answer a friend", page: "Messages", color: "messages", icon: "bubble" },
  { id: "bake", name: "Take a bake sale spot", page: "Club", color: "club", icon: "flag" },
  { id: "dress", name: "Dress your skater", page: "Wardrobe", color: "wardrobe", icon: "shirt" },
  { id: "session", name: "Run a session", page: "Sessions", color: "sessions", icon: "sessions" },
  { id: "move", name: "Follow one move", page: "Warm up", color: "warmup", icon: "warm" },
  { id: "stamp", name: "Stamp a page", page: "Passport", color: "passport", icon: "pass" },
  { id: "here", name: "Say you're here", page: "Rink map", color: "map", icon: "rinkmap" },
];
export const lesson = (id) => LESSONS.find((l) => l.id === id) || null;
/* Which of the ten you've tried: kept here and with your settings in the account (records.js, 0076), so a new phone knows. */
export const LEARNED_KEY = "skatelodge.learned.v1";
export const cleanLearned = (list) => LESSONS.map((l) => l.id).filter((id) => Array.isArray(list) && list.includes(id));
export function readLearned(storage = globalThis.localStorage) {
  try {
    return cleanLearned(JSON.parse(storage.getItem(LEARNED_KEY)));
  } catch {
    return [];
  }
}
/* true when it's the first time. */
export function keepLearned(id, storage = globalThis.localStorage) {
  const had = readLearned(storage);
  if (!lesson(id) || had.includes(id)) return false;
  try {
    storage.setItem(LEARNED_KEY, JSON.stringify(cleanLearned([...had, id])));
    return true;
  } catch {
    return false;
  }
}
/* The next one to try after this one: down the list, then round to the top; null once all ten are done. */
export function nextLesson(id, learned) {
  const at = LESSONS.findIndex((l) => l.id === id);
  return [...LESSONS.slice(at + 1), ...LESSONS.slice(0, Math.max(at, 0))].find((l) => !learned.includes(l.id)) || null;
}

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
