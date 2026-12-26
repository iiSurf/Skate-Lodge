/* A journal for each program (design/program-journal.html, approved by the owner 2026-12-12; the plan in LOG.md the
   same day). One page per program per day: a face for the day, each element marked good, shaky or not today, the
   skater's own words, and a note to next time. Pure: everything a page is made of is cleaned here, the same way whether
   it comes from the skater's taps, this phone's store, or the account (where 0033 checks the same shapes again). */

import { later } from "../account/stamps.js";
import { firstSavedAt } from "../practice/log.js";

export const LIMITS = { words: 2000, next: 120, marks: 30, pages: 3000 };

/* Five faces of our own, from 1 (Hard) to 5 (Great). 0 is "not answered". */
export const FEELS = [
  { n: 1, word: "Tough" },
  { n: 2, word: "Meh" },
  { n: 3, word: "Okay" },
  { n: 4, word: "Good" },
  { n: 5, word: "Great" },
];
export const MARKS = [
  { id: "good", word: "Good" },
  { id: "shaky", word: "Shaky" },
  { id: "not", word: "Not today" },
];
/* Starting lines for the days a skater doesn't know what to write. */
export const STARTS = ["What went well", "What felt off", "What I'll try next", "What my coach said"];

const ID = /^[A-Za-z0-9-]{1,64}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MARK_IDS = new Set(MARKS.map((m) => m.id));

export const pageId = (program, day) => `${program}|${day}`;
export const splitId = (id) => {
  const i = String(id).lastIndexOf("|");
  return i < 0 ? null : { program: id.slice(0, i), day: id.slice(i + 1) };
};

/* A real day from 2000 to 2100, as the account takes. */
export function realDay(d) {
  if (typeof d !== "string" || !DAY.test(d) || d < "2000-01-01" || d > "2100-01-01") return false;
  const t = new Date(`${d}T12:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
}

const ms = (iso) => {
  const t = Date.parse(iso || "");
  return Number.isFinite(t) ? t : 0;
};
const inRange = (t) => t >= Date.UTC(2000, 0, 1) && t <= Date.UTC(2100, 0, 1);
const safeTime = (iso) => (inRange(ms(iso)) ? new Date(ms(iso)).toISOString() : "2000-01-02T00:00:00.000Z");
/* At most n characters, counted as the account counts them (so an emoji is never cut in half). */
const upTo = (s, n) => {
  const chars = Array.from(s);
  return chars.length > n ? chars.slice(0, n).join("") : s;
};

/* The words: line breaks and tabs stay, other control characters go, at most 2,000 characters. */
export function cleanWords(v) {
  if (typeof v !== "string") return "";
  const s = v.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");
  return upTo(s, LIMITS.words);
}
/* The note to next time: one line, at most 120 characters. Every control character goes, the U+0080 to U+009F ones
   too, which the account counts as control characters (the separate review, 2026-12-12), as the planner's names do. */
export function cleanNext(v) {
  if (typeof v !== "string") return "";
  return upTo(v.replace(/[\p{Cc}\u2028\u2029]+/gu, " ").replace(/\s+/g, " ").trim(), LIMITS.next);
}
export function cleanMarks(m) {
  const out = {};
  if (!m || typeof m !== "object" || Array.isArray(m)) return out;
  let n = 0;
  for (const [k, v] of Object.entries(m)) {
    if (n >= LIMITS.marks) break;
    if (ID.test(k) && MARK_IDS.has(v)) (out[k] = v), n++;
  }
  return out;
}

/* A page, or null when it can't be one. acct: the account it was saved to (null when only on this phone). */
export function cleanPage(p) {
  if (!p || typeof p !== "object") return null;
  const program = typeof p.program === "string" ? p.program : "";
  if (!ID.test(program) || !realDay(p.day)) return null;
  const feel = Number.isInteger(p.feel) && p.feel >= 0 && p.feel <= 5 ? p.feel : 0;
  return {
    id: pageId(program, p.day),
    program,
    day: p.day,
    feel,
    marks: cleanMarks(p.marks),
    words: cleanWords(p.words),
    next: cleanNext(p.next),
    updated: safeTime(p.updated),
    acct: typeof p.acct === "string" && p.acct ? p.acct : null,
    /* The time of the copy that account has, as far as this phone knows. The same as `updated`: not changed here since. */
    ...(typeof p.synced === "string" && p.synced ? { synced: safeTime(p.synced) } : {}),
    /* The practice session it was written for, when one is clearly the one (0039; sessionFor below). */
    ...(typeof p.session === "string" && SESSION_ID.test(p.session) ? { session: p.session } : {}),
  };
}

/* Which practice session a page written on a day belongs to: the only session that day, or, with several, the one
   saved last if that was within the last 6 hours (the session just skated). Otherwise none, and the session's history
   matches the page by its day. sessions: the practice log's, cleaned. */
export const SESSION_ID = /^[A-Za-z0-9_.:-]{1,80}$/;
export function sessionFor(sessions, day, now = Date.now()) {
  const that = (Array.isArray(sessions) ? sessions : []).filter((s) => s && s.date === day && SESSION_ID.test(String(s.id)));
  if (that.length === 1) return that[0].id;
  const last = that.sort((a, b) => (firstSavedAt(a) < firstSavedAt(b) ? 1 : -1))[0], at = last && Date.parse(firstSavedAt(last)); // an old one changed since isn't the one just skated
  return last && now - at <= 6 * 3600000 && at <= now + 60000 ? last.id : null;
}
export const cleanPages = (list) => (Array.isArray(list) ? list.map(cleanPage).filter(Boolean) : []);

/* Nothing answered and nothing written: such a page isn't kept. */
export const isEmpty = (p) => !p || (!p.feel && !Object.keys(p.marks || {}).length && !String(p.words || "").trim() && !String(p.next || "").trim());

/* One page changed in two places since `base`, the copy both began from: every change from both is kept. Words changed in
   both are put one after the other, never one over the other. Null when they are too long to keep together. */
export function mergePage(base, ours, theirs) {
  const pick = (a, b, c) => (b !== a ? b : c), marks = {};
  for (const id of new Set([...Object.keys(theirs.marks), ...Object.keys(ours.marks)])) {
    const m = pick(base.marks[id], ours.marks[id], theirs.marks[id]);
    if (m) marks[id] = m;
  }
  const words = joined(base.words, ours.words, theirs.words, "\n"), next = joined(base.next, ours.next, theirs.next, " ");
  if (Array.from(words).length > LIMITS.words || Array.from(next).length > LIMITS.next) return null;
  return cleanPage({ ...theirs, feel: pick(base.feel, ours.feel, theirs.feel), marks, words, next, updated: later(ours.updated > theirs.updated ? ours.updated : theirs.updated) });
}
function joined(base, ours, theirs, gap) {
  if (ours === base || ours === theirs) return theirs;
  if (theirs === base) return ours;
  /* Words added after the same beginning: the beginning is kept once. */
  const more = ours.startsWith(base) ? ours.slice(base.length) : ours;
  return [theirs, more.trim()].filter(Boolean).join(gap);
}

/* One program's pages, newest day first. */
export const pagesOf = (pages, program) => pages.filter((p) => p.program === program).sort((a, b) => b.day.localeCompare(a.day));

/* The newest note to next time for a program: { next, day } or null. */
export function lastNote(pages, program) {
  const p = pagesOf(pages, program).find((x) => x.next);
  return p ? { next: p.next, day: p.day } : null;
}
/* Every program's newest note: Map of program id to { next, day }. */
export function lastNotes(pages) {
  const out = new Map();
  for (const p of [...pages].sort((a, b) => b.day.localeCompare(a.day))) if (p.next && !out.has(p.program)) out.set(p.program, { next: p.next, day: p.day });
  return out;
}

/* How many elements were good, shaky and not today on a page. ids: the program's elements now, so a mark for an
   element since removed isn't counted. */
export function tally(page, ids) {
  const out = { good: 0, shaky: 0, not: 0 };
  for (const id of ids) if (page.marks[id]) out[page.marks[id]]++;
  return out;
}

/* One element over time: the last n pages that marked it, oldest first, and how many of them were good. */
export function history(pages, program, element, n = 8) {
  const marked = pagesOf(pages, program).filter((p) => p.marks[element]).slice(0, n).reverse();
  return { days: marked.map((p) => ({ day: p.day, mark: p.marks[element] })), good: marked.filter((p) => p.marks[element] === "good").length };
}

/* The skater's own lines that name something (an element's name), newest first: each sentence or line of the words
   (or the note to next time) that holds it, whatever the case. */
export function linesAbout(pages, program, name, { field = "words", max = 10 } = {}) {
  const needle = String(name || "").trim().toLowerCase();
  if (needle.length < 3) return [];
  const out = [];
  for (const p of pagesOf(pages, program)) {
    /* Sentences, without a look-behind (older iPhones can't read one, and the whole page would stop). */
    const lines = String(p[field] || "").split("\n").flatMap((l) => l.match(/[^.!?]+[.!?]*/g) || []);
    for (const line of lines) {
      const t = line.trim();
      if (t && t.toLowerCase().includes(needle)) out.push({ day: p.day, line: t });
      if (out.length >= max) return out;
    }
  }
  return out;
}

/* Which words of encouragement fit a page just saved (js/words.js): "tough" after one of the two low faces (as the
   owner's list says), "win" when an element is good for the first time in this program's journal, and "any" the rest
   of the time. earlier: the program's other pages. */
export function cheerFor(page, earlier) {
  if (page.feel === 1 || page.feel === 2) return "tough";
  const before = earlier.filter((p) => p.day < page.day);
  if (before.length) {
    for (const [id, m] of Object.entries(page.marks)) if (m === "good" && !before.some((p) => p.marks[id] === "good")) return "win";
  }
  return "any";
}

/* A day's run-throughs from the music room: { clean, mostly, stopped, all } or null. runs: [[day, clean, mostly, stopped]]. */
export function runsOn(runs, day) {
  const r = (Array.isArray(runs) ? runs : []).find((x) => x[0] === day);
  if (!r) return null;
  const [, clean, mostly, stopped] = r;
  return { clean, mostly, stopped, all: clean + mostly + stopped };
}
/* "1 clean, 1 mostly, 1 stopped partway" */
export function runsDetail(r) {
  if (!r || !r.all) return "";
  const parts = [];
  if (r.clean) parts.push(`${r.clean} clean`);
  if (r.mostly) parts.push(`${r.mostly} mostly clean`);
  if (r.stopped) parts.push(`${r.stopped} stopped partway`);
  return parts.join(", ");
}
/* "3 runs · 1 clean, 2 mostly" */
export const runsWords = (r) => (r && r.all ? `${r.all} ${r.all === 1 ? "run" : "runs"} · ${runsDetail(r)}` : "");

/* Days in words, read as the calendar day they are (never shifted by the phone's time zone). */
const asDate = (day) => new Date(`${day}T12:00:00Z`);
export const longDay = (day) => asDate(day).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
export const cardDay = (day) => asDate(day).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });
export const shortDay = (day) => asDate(day).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
export const monthDay = (day) => asDate(day).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
/* "Since October", or "Since October 2025" when it's another year. */
export function sinceWords(day, today) {
  const m = asDate(day).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
  return day.slice(0, 4) === today.slice(0, 4) ? `Since ${m}` : `Since ${m} ${day.slice(0, 4)}`;
}
export const feelWord = (n) => FEELS.find((f) => f.n === n)?.word || "";
