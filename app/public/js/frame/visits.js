/* How many people open Skate Lodge (the owner, 2026-12-23), so the owner can see a day's numbers. Counts, never who: this
   device works out by itself whether it's new, back this week or back today, and which pages it hasn't opened yet today,
   and sends only those words, with whether an account is signed in. No name, number, address or place in them, and
   nothing at all from a browser that can't remember it has been counted. The server adds them up (api/visit.js, 0064). */
import { PAGES, pageForPath } from "./pages.js";
import { storedSession } from "./cloud.js";

export const VISITS_KEY = "skatelodge.visits.v1";
/* The pages counted by a name of their own, though the menu lights another for them. */
const OWN = { "/messages": "messages", "/team": "team", "/pond": "pond", "/first-day": "setup", "/start": "start" };
export const PAGE_NAMES = [...PAGES.map((p) => p.id), ...Object.values(OWN)];
export const STEPS = ["first", "week", "day", "signup"];
/* Only words from this list are ever counted. */
export const COUNTED = new Set([...STEPS, ...PAGE_NAMES.map((p) => `page:${p}`)]);

export function pageName(path) {
  const p = String(path || "/").split(/[?#]/)[0].replace(/\.html$/, "").replace(/\/+$/, "") || "/";
  return OWN[p] || pageForPath(p);
}
/* The rinks' own days and weeks: a week starts on Monday. */
export const dayHere = (now = Date.now()) => new Date(now).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
export function weekOf(day) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
export function cleanVisits(raw) {
  if (!raw || typeof raw !== "object" || !isDay(raw.day)) return null;
  return { day: raw.day, pages: Array.isArray(raw.pages) ? raw.pages.filter((p) => PAGE_NAMES.includes(p)) : [], signup: raw.signup === true };
}
/* What this opening adds to the counts, and what to remember. step: something done, such as opening the sign-up form. */
export function newVisit(had, { page = null, step = null, day = dayHere(), account = false } = {}) {
  const what = [], today = had?.day === day, next = { day, pages: today ? [...had.pages] : [], signup: Boolean(had?.signup) };
  if (!had && !account) what.push("first"); // signed in and never counted: here since before the counting began
  if (!had || weekOf(had.day) !== weekOf(day)) what.push("week");
  if (!today) what.push("day");
  if (page && PAGE_NAMES.includes(page) && !next.pages.includes(page)) {
    next.pages.push(page);
    what.push(`page:${page}`);
  }
  if (step === "signup" && !next.signup) {
    next.signup = true;
    what.push("signup");
  }
  return { what, next };
}

const read = (storage) => {
  try {
    return cleanVisits(JSON.parse(storage.getItem(VISITS_KEY)));
  } catch {
    return null;
  }
};
/* "Sign out and clear this device": which pages were opened goes. The day stays, which is about the device and not the skater,
   or the same phone would count again as someone new without an account (the separate review, 2026-12-23). */
export function forgetPages(storage) {
  const had = read(storage);
  if (had) storage.setItem(VISITS_KEY, JSON.stringify({ ...had, pages: [] }));
}
let line = Promise.resolve();
/* Remembered before it's sent, so a slow answer never counts one opening twice. Missing one matters less. */
export function countVisit(did = {}, { storage = globalThis.localStorage, send = globalThis.fetch, account = Boolean(storedSession()) } = {}) {
  return (line = line.then(async () => {
    const { what, next } = newVisit(read(storage), { ...did, account });
    if (!what.length) return null;
    storage.setItem(VISITS_KEY, JSON.stringify(next));
    if (!read(storage)) return null;
    await send("/api/visit", { method: "POST", credentials: "omit", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ what, account }) });
    return what;
  }).catch(() => null));
}
/* Something done, not a page opened: the sign-up form. */
export const countStep = (step) => (navigator.webdriver ? null : countVisit({ step }));
/* A page that is really on the screen, a moment after it opens. */
export function countThisPage() {
  if (navigator.webdriver) return; // a program driving a browser isn't a visitor
  const look = () => {
    if (document.visibilityState !== "visible") return document.addEventListener("visibilitychange", look, { once: true });
    countVisit({ page: pageName(location.pathname) });
  };
  setTimeout(look, 1500);
}
