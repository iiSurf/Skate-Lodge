/* The videos a skater's coaches have shown them (0066): asked for once a page, and the words about them. With no account, no
   coach, or nothing shown, it's an empty list and nothing about it is on the page. */

import { gameCall } from "../account/auto.js";

let asked = null;
/* No signal isn't "nothing shown": asked for again the next time (2026-12-26). */
export const shownFailed = () => !asked;
export const shownToMe = () => (asked ||= gameCall("shows_for_me").catch(() => ({ error: true })).then((r) => (r?.error && (asked = null), Array.isArray(r) ? r : [])));

/* "today", "on Tuesday", "on Dec 3". */
export function whenShown(iso, now = new Date()) {
  const d = new Date(iso), days = Math.round((new Date(now).setHours(12, 0, 0, 0) - new Date(d).setHours(12, 0, 0, 0)) / 864e5);
  return days <= 0 ? "today" : days < 7 ? `on ${d.toLocaleDateString(undefined, { weekday: "long" })}` : `on ${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
}
export const secondsOf = (s) => { const n = Math.max(1, Math.round(Number(s) || 0)); return `${n} ${n === 1 ? "second" : "seconds"}`; };

/* "showed you a waltz jump"; a name that is long, a list or a plural follows a colon as it is written in the list. */
const NAMES = /^(Axel|Lutz|Salchow|Biellmann|Ina|Mohawk|Choctaw|Mazurka)\b/;
export function shownWords(coach, skill) {
  const name = String(skill).replace(/\s*\([^)]*\)\s*$/, "");
  const plain = /^[A-Za-z' -]+$/.test(name) && name.split(" ").length <= 4 && !/[^s]s$/i.test(name) && !/\b(and|or|to|with)\b/i.test(name);
  if (!plain) return `${coach} showed you: ${name}`;
  const word = NAMES.test(name) || /^[A-Z][A-Z-]/.test(name) ? name : name[0].toLowerCase() + name.slice(1);
  return `${coach} showed you ${/^[aeiou]/i.test(word) ? "an" : "a"} ${word}`;
}

/* The small still picture of a video, or a plain square of ice. */
export function thumb(show) {
  const box = document.createElement("span");
  box.className = "cs-thumb";
  if (typeof show.still === "string" && /^[A-Za-z0-9+/=]+$/.test(show.still)) {
    const i = new Image();
    i.alt = "";
    i.src = `data:image/jpeg;base64,${show.still}`;
    box.append(i);
  }
  return box;
}
