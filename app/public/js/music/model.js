/* The music room's logic (design/music-room.html, approved by the owner 2026-12-11): what to mark next, where a
   section starts and ends, what's playing now and next, the week's run-throughs, and whether a file can be used.
   Pure, with no page code, so it can be tested. */

import * as P from "../program/plan.js";
import { addDays, daysBetween, weekKey } from "../util.js";

export const MAX_FILE = 50 * 1024 * 1024;
const AUDIO_EXT = /\.(mp3|m4a|aac|wav|aif|aiff|caf|mp4)$/i;

/* Why a chosen file can't be used, or "" when it can. The browser plays it with its own code; this only keeps out what
   is plainly not music and what would fill the phone. */
export function fileProblem(file) {
  if (!file) return "No file was chosen.";
  const looksAudio = (typeof file.type === "string" && file.type.startsWith("audio/")) || AUDIO_EXT.test(String(file.name || ""));
  if (!looksAudio) return "That isn't a music file. Choose an MP3, M4A or WAV.";
  if (!(file.size > 0)) return "That file is empty.";
  if (file.size > MAX_FILE) return "That file is over 50 MB, too big to keep here. Program cuts are usually under 10 MB.";
  return "";
}

/* A new file's length against the one the marks were made with. */
export function lengthNote(oldSec, newSec) {
  if (!oldSec || !newSec || Math.abs(oldSec - newSec) <= 2) return "";
  return `This file is ${P.fmtTime(newSec)} and the one your marks were made with was ${P.fmtTime(oldSec)}, so check your marks.`;
}

/* The elements in skating order, for marking one after another. */
export const markOrder = (p) => P.ordered(p);

/* Elements and moments that have a time, for a section's ends, in time order. */
export function ends(p) {
  const out = [];
  for (const e of p.elements) {
    const at = P.timeOf(p, e).at;
    if (at !== null) out.push({ ref: `e:${e.id}`, name: e.name, type: e.type, at, end: Math.min(p.lengthSec, at + e.dur) });
  }
  for (const m of p.moments) out.push({ ref: `m:${m.id}`, name: m.text, type: "moment", at: m.at, end: m.at });
  return out.sort((a, b) => a.at - b.at || a.end - b.end);
}

/* Where a section plays: from its first end's start (less the lead-in) to its second end's finish. null when either
   end is gone or the section would be empty. */
export function sectionSpan(p, s) {
  const list = ends(p);
  const a = list.find((x) => x.ref === s.a), b = list.find((x) => x.ref === s.b);
  if (!a || !b) return null;
  const from = Math.max(0, a.at - s.lead), to = Math.min(p.lengthSec, Math.max(b.end, b.at + 1));
  return to - from >= 2 ? { from, to, a, b } : null;
}

/* What's being skated at a second of the music, and what comes next. */
export function nowNext(p, sec) {
  const timed = P.ordered(p).map((e) => ({ e, at: P.timeOf(p, e).at })).filter((x) => x.at !== null && P.timeOf(p, x.e).suggested === false);
  const now = timed.find((x) => sec >= x.at && sec < x.at + x.e.dur) || null;
  const next = timed.find((x) => x.at > sec && x !== now) || null;
  return { now, next };
}

/* Run-throughs this week (Monday to Sunday, the week of today), each day's clean and all, and clean ever. */
export function tally(runs, today) {
  const monday = weekKey(today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const by = new Map(runs.map((r) => [r[0], r]));
  const week = days.map((d) => { const r = by.get(d); return { day: d, clean: r ? r[1] : 0, all: r ? r[1] + r[2] + r[3] : 0 }; });
  const sum = (k) => week.reduce((n, d) => n + d[k], 0);
  const ever = runs.reduce((n, r) => n + r[1], 0);
  const first = runs.length ? runs[runs.length - 1][0] : "";
  return { week, clean: sum("clean"), all: sum("all"), ever, first, today: week.find((d) => d.day === today) || { clean: 0, all: 0 } };
}

/* The same week over every program. */
export function tallyAll(programs, today) {
  const each = programs.map((p) => tally(p.runs, today)), sum = (f) => each.reduce((n, t) => n + f(t), 0);
  const week = tally([], today).week.map((d, i) => ({ day: d.day, clean: sum((t) => t.week[i].clean), all: sum((t) => t.week[i].all) }));
  return { week, clean: sum((t) => t.clean), all: sum((t) => t.all) };
}

/* Whether a run-through counts at all: a stop in the first few seconds was a false start. */
export const counts = (playedSec) => playedSec >= 5;

/* The marks made so far applied to the program: each element given its new time. */
export function applyMarks(p, marks) {
  let next = p;
  for (const [id, at] of marks) next = P.updateElement(next, id, { at: Math.max(0, Math.min(p.lengthSec - 1, Math.round(at))) });
  return next;
}

/* A month name for "since October". */
export function sinceWords(first, today) {
  if (!first) return "";
  const d = new Date(`${first}T12:00:00`);
  const sameYear = first.slice(0, 4) === today.slice(0, 4);
  return d.toLocaleDateString("en-US", sameYear ? { month: "long" } : { month: "long", year: "numeric" });
}

export const daysAgo = (day, today) => daysBetween(day, today);
