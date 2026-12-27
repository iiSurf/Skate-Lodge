/* The practice log's rules, with no page or storage in them, so they can be tested: cleaning what is stored, tonight's plan
   and its targets, a logged session, the stats, and the spreadsheet download. Ported from MySkate (Artifact 2), with the six
   outcomes and plan targets decided for Skate Lodge (ROADMAP.md, "Refinements learned from other apps"). */

import { cleanPlace } from "../place.js";

export const OUTCOMES = ["landed", "two-footed", "stepped-out", "under-rotated", "popped", "fell"];
export const OUTCOME_NAMES = { landed: "Landed", "two-footed": "Two footed", "stepped-out": "Stepped out", "under-rotated": "Under rotated", popped: "Popped", fell: "Fell" };
export const STAR_NAMES = ["", "Just trying", "Rough", "Getting there", "Solid", "Consistent"];

const LIMIT = { id: 80, skillId: 120, note: 500, sessionNote: 1000, planItems: 30, entries: 60, sessions: 2000, tries: 999 };

/* How many sessions the log keeps. The page refuses a save past it rather than drop one (bug hunt, 2026-12-04). */
export const MAX_SESSIONS = LIMIT.sessions;

/* The first day a session can be dated: the account keeps sessions dated after 1 January 2000, and one dated before
   would stop every sync after it. The page refuses an earlier date when saving; sessions already kept are not touched
   (bug hunt, 2026-12-04). */
export const FIRST_DAY = "2000-01-02";

/* Cut at max without leaving half of an emoji (a lone surrogate makes the account refuse the row), and any lone half
   already there becomes a plain replacement mark (sweep, 2026-12-13). */
export const cut = (v, max) => {
  const s = v.slice(0, max).replace(/[\ud800-\udbff]$/, "");
  if (typeof s.toWellFormed === "function") return s.toWellFormed();
  return Array.from(s, (c) => (c.length === 1 && c >= "\ud800" && c <= "\udfff" ? "\ufffd" : c)).join("");
};
const str = (v, max) => (typeof v === "string" ? cut(v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ""), max) : "");
const int = (v, lo, hi, dflt) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.round(+v))) : dflt);
/* A day that exists: 2026-02-31 reads as a date, so it must also come back as itself (second look, 2026-12-05). */
const isDay = (v) => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = Date.parse(v + "T12:00:00Z");
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
};
const isStamp = (v) => typeof v === "string" && v.length <= 40 && !Number.isNaN(Date.parse(v));

export const emptyLog = () => ({ schema: 1, plan: { bookedMin: 60, items: [] }, sessions: [] });

/* A target is either "land L of N" (jumps) or "at least S stars" (anything else), or nothing. */
function cleanTarget(t) {
  if (!t || typeof t !== "object") return null;
  if ("of" in t) {
    const of = int(t.of, 1, 99, 0), landed = int(t.landed, 0, of, 0);
    return of && landed ? { landed, of } : null;
  }
  if ("stars" in t) {
    const stars = int(t.stars, 1, 5, 0);
    return stars ? { stars } : null;
  }
  return null;
}

function cleanTries(t) {
  if (!t || typeof t !== "object") return null;
  const out = {};
  for (const k of OUTCOMES) out[k] = int(t[k], 0, LIMIT.tries, 0);
  return out;
}

function cleanEntry(e) {
  if (!e || typeof e !== "object") return null;
  const skillId = str(e.skillId, LIMIT.skillId);
  if (!skillId) return null;
  return { skillId, tries: cleanTries(e.tries), stars: int(e.stars, 0, 5, 0), target: cleanTarget(e.target), note: str(e.note, LIMIT.note) };
}

function cleanSession(s) {
  if (!s || typeof s !== "object") return null;
  const id = str(s.id, LIMIT.id);
  if (!id || !isDay(s.date)) return null;
  return {
    id, date: s.date, savedAt: isStamp(s.savedAt) ? new Date(s.savedAt).toISOString() : `${s.date}T12:00:00.000Z`,
    minutes: int(s.minutes, 0, 600, 0),
    entries: (Array.isArray(s.entries) ? s.entries : []).map(cleanEntry).filter(Boolean).slice(0, LIMIT.entries),
    note: str(s.note, LIMIT.sessionNote),
    rink: cleanPlace(s.rink),
    /* Which pair of skates it was skated in (skates/model.js), and whether New ice session counted its minutes (the owner,
       2026-12-09). Empty and false for sessions from before. */
    skates: typeof s.skates === "string" && /^[A-Za-z0-9-]{1,64}$/.test(s.skates) ? s.skates : "",
    timed: s.timed === true,
    /* When a timed session started and ended (the owner, 2026-12-12: "Yes, save them"). The skater's own: shown on
       their own Sessions page only, never to a coach, friend or club (0039). Both or neither. */
    ...cleanTimes(s.startedAt, s.endedAt),
    /* When it was first saved, for one changed since: an edit moves savedAt, and the blades' time still needs to know
       which side of a sharpening it was skated on (skates/model.js; the sweep, 2026-12-25). */
    ...(isStamp(s.firstSaved) && isStamp(s.savedAt) && Date.parse(s.firstSaved) < Date.parse(s.savedAt) ? { firstSaved: new Date(s.firstSaved).toISOString() } : {}),
  };
}
/* When a session was first saved, to carry along when it's saved again. */
export const firstSavedAt = (s) => s.firstSaved || s.savedAt;

/* A session's start and end, as the account takes them (0039): two real times from 2000 to 2100, the end after the
   start and at most 600 minutes later. Anything else is no times at all. */
export const MAX_SPAN_MIN = 600;
export function cleanTimes(start, end) {
  if (!isStamp(start) || !isStamp(end)) return {};
  const a = Date.parse(start), b = Date.parse(end);
  if (!(a >= Date.UTC(2000, 0, 1) && b <= Date.UTC(2100, 0, 1) && b > a && b - a <= MAX_SPAN_MIN * 60000)) return {};
  return { startedAt: new Date(a).toISOString(), endedAt: new Date(b).toISOString() };
}

/* A coach's cues on a plan line, from Add to tonight's plan on their note (coachclip/send.js): up to 3 lines of 80
   characters, and the coach's username. Text only. */
function cleanCues(it) {
  const cues = (Array.isArray(it.cues) ? it.cues : []).map((c) => str(c, 80).trim()).filter(Boolean).slice(0, 3);
  if (!cues.length) return {};
  const coach = str(it.coach, 20);
  return coach ? { cues, coach } : { cues };
}

/* Everything read back from the phone goes through here first, every time, so a damaged or edited store can't put
   anything unexpected on the page. Unknown fields are dropped. */
export function cleanLog(raw) {
  const log = emptyLog();
  if (!raw || typeof raw !== "object" || raw.schema !== 1) return log;
  const plan = raw.plan && typeof raw.plan === "object" ? raw.plan : {};
  log.plan.bookedMin = int(plan.bookedMin, 5, 300, 60);
  const seen = new Set();
  for (const it of Array.isArray(plan.items) ? plan.items : []) {
    const skillId = str(it && it.skillId, LIMIT.skillId);
    if (!skillId || seen.has(skillId) || log.plan.items.length >= LIMIT.planItems) continue;
    seen.add(skillId);
    log.plan.items.push({ skillId, target: cleanTarget(it.target), ...cleanCues(it) });
  }
  const ids = new Set();
  for (const s of (Array.isArray(raw.sessions) ? raw.sessions : []).map(cleanSession)) {
    if (!s || ids.has(s.id) || log.sessions.length >= LIMIT.sessions) continue;
    ids.add(s.id);
    log.sessions.push(s);
  }
  log.sessions.sort(bySkated);
  return log;
}

/* Sessions are kept in the order they were skated (by date, then the time first saved, so fixing a note doesn't make a
   morning session the day's last), not the order saved: a session logged late for an earlier day goes in its place, as in
   the account (bug hunt, 2026-12-04). Only the order changes, after
   the limit is applied, so the same sessions are kept as before. */
function bySkated(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  const x = firstSavedAt(a), y = firstSavedAt(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

export const totalTries = (tries) => (tries ? OUTCOMES.reduce((n, k) => n + tries[k], 0) : 0);

/* Whether an entry met its target. "Land 6 of 10" is met when at least 6 landed and at least 6 in every 10 tries landed
   (so 7 of 12 is not quite, 7 of 10 is). Stars are met at or above the target. Null when there is no target or no tries. */
export function targetMet(entry) {
  const t = entry.target;
  if (!t) return null;
  if ("of" in t) {
    const total = totalTries(entry.tries);
    if (!total) return null;
    const landed = entry.tries.landed;
    return landed >= t.landed && landed * t.of >= t.landed * total;
  }
  return entry.stars ? entry.stars >= t.stars : null;
}

export const targetText = (t) => (!t ? "" : "of" in t ? `land ${t.landed} of ${t.of}` : `${t.stars} ${t.stars === 1 ? "star" : "stars"} or more (${STAR_NAMES[t.stars]})`);

/* A new session from tonight's plan: one empty line per planned skill, carrying its target. */
export function sessionFromPlan(plan, isJump, { id, date, now = new Date() }) {
  return {
    id, date, savedAt: now.toISOString(), minutes: plan.bookedMin, note: "", skates: "", timed: false,
    entries: plan.items.map((it) => ({ skillId: it.skillId, tries: isJump(it.skillId) ? Object.fromEntries(OUTCOMES.map((k) => [k, 0])) : null, stars: 0, target: it.target, note: "" })),
  };
}

/* Only lines with something in them are kept when a session is saved. */
export const keepFilled = (session) => ({ ...session, entries: session.entries.filter((e) => totalTries(e.tries) > 0 || e.stars > 0 || e.note.trim()) });

/* The date for tonight's log. A draft with nothing logged in it yet (the empty one left after the last save) takes today's
   date, so it never offers yesterday's; one with something logged, or its minutes changed by hand, keeps its own date (a skater finishing last night's log). */
export function draftDate(stored, today) {
  if (!stored?.date || stored.date > today) return today;
  const untouched = !keepFilled(stored).entries.length && !String(stored.note || "").trim() && !(stored.minutesHere === true && stored.minutes > 0);
  return untouched ? today : stored.date;
}

/* The date for tonight's log when the plan changes while the page is open. The log already on screen keeps the date it
   shows, even with nothing logged yet: the skater may have picked yesterday's, and adding a skill or changing the
   minutes must not move it back to today (bug hunt, 2026-12-03). Never a future day. Without one on screen, as above. */
export function nextDraftDate(onScreen, stored, today) {
  if (onScreen?.date && onScreen.date <= today) return onScreen.date;
  return draftDate(stored, today);
}

/* Per skill, across every session: tries by outcome, how many sessions, the last stars given, and targets met. */
export function skillStats(sessions) {
  const by = new Map();
  for (const s of sessions) {
    for (const e of s.entries) {
      const st = by.get(e.skillId) || { skillId: e.skillId, sessions: 0, tries: Object.fromEntries(OUTCOMES.map((k) => [k, 0])), lastStars: 0, met: 0, targets: 0, lastDate: "" };
      st.sessions++;
      if (e.tries) for (const k of OUTCOMES) st.tries[k] += e.tries[k];
      if (e.stars) st.lastStars = e.stars;
      const m = targetMet(e);
      if (m !== null) (st.targets++, m && st.met++);
      st.lastDate = s.date;
      by.set(e.skillId, st);
    }
  }
  return [...by.values()];
}

export const landedPercent = (tries) => {
  const total = totalTries(tries);
  return total ? Math.round((100 * tries.landed) / total) : null;
};

/* A spreadsheet cell that can't run anything when the file is opened: anything that starts like a formula (=, +, -, @, a
   tab or a return, also after spaces, and the full-width ＝) gets a leading apostrophe; then it is quoted if it needs to be. */
export function safeCell(v) {
  let text = String(v ?? "");
  if (/^[\s　]*[=＝+\-@\t\r]/.test(text)) text = "'" + text;
  /* Quoted also when it holds a ";", which spreadsheets set to some countries' formats treat as the line between cells. */
  return /[",;\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/* The whole log as a spreadsheet (CSV), one row per skill per session, and one for a session with no skills: those were left out,
   with their minutes and note (2026-12-26). `skill(id)` gives { name, level, list, cat }. */
export function toCSV(log, skill) {
  const head = ["date", "rink", "minutes_on_ice", "list", "level", "skill", "type", ...OUTCOMES.map((k) => k.replace(/-/g, "_")), "tries", "stars", "target", "target_met", "note", "session_note"];
  const rows = [head.join(",")];
  for (const s of log.sessions) {
    if (!s.entries.length) rows.push([s.date, s.rink ? s.rink.name : "", s.minutes, ...Array(head.length - 4).fill(""), s.note].map(safeCell).join(","));
    for (const e of s.entries) {
      const k = skill(e.skillId) || {};
      const met = targetMet(e);
      rows.push([
        s.date, s.rink ? s.rink.name : "", s.minutes, k.list || "", k.level || "", k.name || e.skillId, k.cat || "",
        ...OUTCOMES.map((o) => (e.tries ? e.tries[o] : "")), e.tries ? totalTries(e.tries) : "", e.stars || "",
        targetText(e.target), met === null ? "" : met ? "yes" : "no", e.note, s.note,
      ].map(safeCell).join(","));
    }
  }
  return "﻿" + rows.join("\r\n") + "\r\n";
}

/* The practice log kept on this phone, cleaned. One that can't be read is set aside under ".damaged" first, as Practice
   does, so a page about to write a fresh one never loses it (sweep 2, 2026-12-22). */
export function openLog(key, storage = globalThis.localStorage) {
  let text = null, raw = null;
  try {
    text = storage.getItem(key);
    raw = JSON.parse(text || "null");
  } catch {
    try {
      if (text) storage.setItem(key + ".damaged", text);
    } catch {}
  }
  return cleanLog(raw);
}
