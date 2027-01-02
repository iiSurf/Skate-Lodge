/* My ice (design/my-ice.html, the owner's yes 2026-12-06): the ice a skater chose to follow, per rink and per kind of ice,
   shown a day at a time. Plain functions, so the tests can check them without a page. The choices are kept on this
   phone and, signed in, in the account (my_ice_choices, 0028, through account/records.js). The Ice page's Choose my ice
   and the first-day setup's step 1 both read and keep them here. */

import { KINDS } from "./ice.js";
import { addDays } from "./util.js";
import { stamp } from "./account/stamps.js";

export const MY_ICE = "skatelodge.myice.v1";
/* Kinds offered at a rink nobody has listed anything for yet: the ones a figure skater is likely to follow. */
const USUAL = ["freestyle", "public", "collegiate", "adult"];
const KIND_ORDER = KINDS.map((k) => k.id);

export const choiceKey = (rinkId, kind) => `${rinkId}|${kind}`;

/* The choices kept on this phone, cleaned against the rinks there are. Nothing kept, or something unreadable: none. */
export function readChoices(rinkIds, storage = globalThis.localStorage) {
  let kept = [];
  try {
    kept = JSON.parse(storage.getItem(MY_ICE) || "[]");
  } catch {
    /* start with nothing chosen */
  }
  return cleanChoices(kept, rinkIds);
}

/* Keeps the choices on this phone, notes the change for the account (stamps.js), and syncs a moment later. Throws when
   the phone can't keep anything (a private window), so the page can say so. */
export function saveChoices(chosen, storage = globalThis.localStorage) {
  storage.setItem(MY_ICE, JSON.stringify([...chosen]));
  stamp("myice", undefined, storage);
  import("./account/auto.js").then((m) => m.syncSoon()).catch(() => {});
}

/* Only well-formed choices for rinks and kinds that exist, at most 200, no repeats. */
export function cleanChoices(list, rinkIds) {
  const ok = new Set(rinkIds);
  const out = new Set();
  for (const v of Array.isArray(list) ? list : []) {
    if (typeof v !== "string" || v.length > 80) continue;
    const [rink, kind, extra] = v.split("|");
    if (extra !== undefined || !ok.has(rink) || !KIND_ORDER.includes(kind)) continue;
    out.add(v);
    if (out.size >= 200) break;
  }
  return out;
}

/* The rinks whose own calendar Skate Lodge reads (an approved source), first; the rest after, each group in list order. */
export function rinksByCalendar(rinks, sources) {
  const read = new Set((sources || []).map((s) => s.rinkId));
  const withCal = rinks.filter((r) => read.has(r.id)).map((r) => ({ ...r, calendar: true }));
  const rest = rinks.filter((r) => !read.has(r.id)).map((r) => ({ ...r, calendar: false }));
  return [...withCal, ...rest];
}

/* The kinds of ice to offer at a rink: what its calendar or skaters actually list, plus anything already chosen there.
   A rink with nothing listed yet offers the usual figure skating kinds. */
export function kindsAt(rinkId, sessions, chosen) {
  const seen = new Set();
  for (const s of sessions) if (s.rinkId === rinkId && !s.cancelled) seen.add(s.kind);
  for (const c of chosen) {
    const [rink, kind] = c.split("|");
    if (rink === rinkId) seen.add(kind);
  }
  seen.delete("other");
  const list = seen.size ? [...seen] : USUAL;
  return KIND_ORDER.filter((k) => list.includes(k));
}

const isMine = (s, chosen) => chosen.has(choiceKey(s.rinkId, s.kind));

/* One day's chosen ice, in time order, and whatever starred says is starred. Cancelled sessions stay, so a skater sees what was
   called off. */
export function iceOn(sessions, chosen, date, starred = () => false) {
  return sessions
    .filter((s) => s.date === date && (isMine(s, chosen) || starred(s)))
    .sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end) || a.rinkId.localeCompare(b.rinkId));
}

/* Seven days from today, each with how many chosen or starred sessions it has (cancelled ones don't count). */
export function dayStrip(sessions, chosen, today, starred = () => false) {
  const days = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(today, i);
    days.push({ date, count: sessions.filter((s) => s.date === date && !s.cancelled && (isMine(s, chosen) || starred(s))).length });
  }
  return days;
}

/* "In 40 min" or "Now" for the next session today that hasn't finished; null otherwise. Times are "HH:MM". */
export function soonWords(s, today, nowMin) {
  if (s.date !== today || s.cancelled) return null;
  const [sh, sm] = s.start.split(":").map(Number);
  const [eh, em] = s.end.split(":").map(Number);
  const start = sh * 60 + sm;
  const end = eh * 60 + em;
  if (nowMin >= end) return null;
  if (nowMin >= start) return "Now";
  const wait = start - nowMin;
  if (wait < 60) return `In ${wait} min`;
  if (wait < 180) return `In ${Math.floor(wait / 60)} h ${wait % 60 ? `${wait % 60} min` : ""}`.trim();
  return null;
}

/* Some calendars title a session with nothing but its times ("10:30 AM -1:00 PM", Pierce County's Ice Lights). Returns
   "same" when the title only repeats the session's own start and end (nothing to show), "differs" when it is only times
   but other ones (Sprinker's Sundays, 2026-12-06: titled "11:30 AM - 9:00 PM" with the event at 6 to 9 pm; worth showing,
   since the rink's own calendar disagrees with itself), and "" for any other title. start and end are "HH:MM". */
export function titleTimes(title, start, end) {
  const t = String(title || "").trim();
  if (!t || !/^[\d\s:.,apm–—-]+$/i.test(t) || !/\d/.test(t)) return "";
  const parts = [...t.matchAll(/(\d{1,2})(?::(\d{2}))?\s*([ap])?\.?\s*m?\.?/gi)];
  if (parts.length !== 2) return "differs";
  const later = (parts[1][3] || parts[0][3] || "").toLowerCase();
  const toMin = (p, fallback) => {
    let h = Number(p[1]);
    const m = Number(p[2] || 0);
    const ap = (p[3] || fallback).toLowerCase();
    if (h > 12 || m > 59) return -1;
    if (ap === "p" && h < 12) h += 12;
    if (ap === "a" && h === 12) h = 0;
    return h * 60 + m;
  };
  const hm = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  /* "6:00 - 9:00 PM": the first time takes the second's am or pm, unless that would put it after the end. */
  let a = toMin(parts[0], later);
  const b = toMin(parts[1], later);
  if (!parts[0][3] && a > b && later === "p") a -= 12 * 60;
  return a === hm(start) && b === hm(end) ? "same" : "differs";
}
