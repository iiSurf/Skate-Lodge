/* Your skates and the session clock on this phone (the owner, 2026-12-09). Reading and writing only, every read cleaned
   (model.js, clock.js). Skates go to the account like the settings (account/records.js); the running clock stays on
   the phone. Saving a timed session writes it into the practice log the way Practice does, with when it started and
   ended (the skater's own, 0039), so it syncs like any session. */

import { SKATES_KEY, cleanSkates, settleAlerts } from "./model.js";
import { CLOCK_KEY, cleanClock, MAX_MIN } from "./clock.js";
import { cleanLog, openLog, keepFilled, MAX_SESSIONS, cleanTimes } from "../practice/log.js";
import { rememberPlace } from "../place.js";
import { stamp } from "../account/stamps.js";

export const PRACTICE_KEY = "skatelodge.practice.v1";
export const DRAFT_KEY = "skatelodge.practice.v1.draft";

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || "null");
  } catch {
    return null;
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
const syncSoon = () => import("../account/auto.js").then((m) => m.syncSoon()).catch(() => {});
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export const readSkates = () => cleanSkates(read(SKATES_KEY));

/* Keeps your skates on the phone, notes the change for the account (stamps.js), and syncs a moment later. */
export function writeSkates(skates) {
  if (!write(SKATES_KEY, cleanSkates(skates))) return false;
  stamp("skates");
  syncSoon();
  return true;
}

/* After a session is made shorter or deleted: a pair that isn't full after all gets its alert back (model.js). Kept without a
   new time: nobody changed their skates, and as the newest copy it would wipe out a sharpening added on another device since
   (the separate review, 2026-12-26). */
export function settleSkates() {
  const was = readSkates(), now = settleAlerts(was, readLog().sessions);
  if (now !== was) write(SKATES_KEY, cleanSkates(now));
}

export const readClock = () => cleanClock(read(CLOCK_KEY));
export const writeClock = (clock) => write(CLOCK_KEY, clock);
export function clearClock() {
  try {
    localStorage.removeItem(CLOCK_KEY);
  } catch {}
}

export const readLog = () => openLog(PRACTICE_KEY);

/* End session, saved: a session for the day the clock started, with the minutes chosen, on the pair chosen, marked as
   timed. Tonight's half-written log, if it's for that day, becomes this session (anything already logged comes along),
   so Log today adds to it instead of making a second one and counting the minutes twice. Returns the session, or a
   reason it couldn't be saved. */
export function saveTimed({ day, minutes, pairId = "", rink = null, times = null, entries = null }, now = new Date()) {
  const log = readLog();
  if (log.sessions.length >= MAX_SESSIONS) return { error: `Your log is full: it keeps ${MAX_SESSIONS.toLocaleString("en-US")} sessions. Delete an old session in Practice to make room.` };
  const draft = tonightsDraft(day, log);
  const base = draft || { entries: [], note: "" };
  const session = {
    /* The After skating sheet's skills, when it gives them (the owner, 2026-12-13): tonight's lines as the sheet left them. */
    ...base, ...(Array.isArray(entries) ? { entries } : {}), id: draft ? draft.id : uid(), date: day, minutes: Math.max(0, Math.min(MAX_MIN, Math.round(minutes))),
    savedAt: now.toISOString(), skates: pairId, timed: true, rink: rink || base.rink || null,
    ...(times ? cleanTimes(times.startedAt, times.endedAt) : {}),
  };
  const kept = keepFilled(session);
  /* Started and ended at once: an empty session earned XP and counted for the club's challenge (2026-12-27; the database says so too, 0097). */
  if (!kept.minutes && !kept.entries.length && !String(kept.note || "").trim()) return { empty: true, error: "No minutes yet. Add some at the top, or cancel the session." };
  const next = cleanLog({ ...log, sessions: [...log.sessions, kept] });
  if (!next.sessions.some((s) => s.id === session.id)) return { error: "This session couldn't be saved." };
  if (!write(PRACTICE_KEY, next)) return { error: "This browser isn't saving the log. Are you in a private window?" };
  /* Log today carries on with this session, with every line of tonight's plan still there to fill in. */
  write(DRAFT_KEY, session);
  if (session.rink) rememberPlace(session.rink);
  syncSoon();
  return { session };
}

/* Tonight's half-written log, when it's for that day and not saved yet: what End session turns into the timed session. A
   timed one that isn't in the log was deleted, so it is never used again (sweep 3, 2026-12-23). */
export function tonightsDraft(day, log = readLog()) {
  const draft = cleanLog({ schema: 1, sessions: [read(DRAFT_KEY)] }).sessions[0];
  return draft && !draft.timed && draft.date === day && !log.sessions.some((s) => s.id === draft.id) ? draft : null;
}

/* The session Home's After skating sheet asked about (sore spot, punch card), so Practice doesn't ask again when the
   skater adds more to it there. Only the newest one is kept: one id, on this phone. */
export const AFTER_KEY = "skatelodge.after.v1";
export const markAfter = (id) => write(AFTER_KEY, String(id));
export const afterAsked = (id) => Boolean(id) && read(AFTER_KEY) === id;

/* "+ Add ice time" on My skates (the owner, 2026-12-12: the skater can still add ice time on a blade by hand): a session
   with the minutes, on the pair, for the day given, not timed and with nothing else in it. It counts on the blade like
   any session (model.js) and shows in Sessions. Returns the session, or a reason it couldn't be saved. */
export function addIceTime({ day, minutes, pairId }, now = new Date()) {
  const min = Math.round(Number(minutes));
  if (!Number.isFinite(min) || min < 1 || min > MAX_MIN) return { error: `Add between 1 minute and ${MAX_MIN / 60} hours.` };
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day > today || day < "2000-01-02") return { error: "Pick today or an earlier day." };
  const log = readLog();
  if (log.sessions.length >= MAX_SESSIONS) return { error: `Your log is full: it keeps ${MAX_SESSIONS.toLocaleString("en-US")} sessions. Delete an old session in Practice to make room.` };
  const session = { id: uid(), date: day, minutes: min, savedAt: now.toISOString(), entries: [], note: "", rink: null, skates: pairId || "", timed: false };
  const next = cleanLog({ ...log, sessions: [...log.sessions, session] });
  if (!next.sessions.some((s) => s.id === session.id)) return { error: "This couldn't be saved." };
  if (!write(PRACTICE_KEY, next)) return { error: "This browser isn't saving the log. Are you in a private window?" };
  syncSoon();
  return { session: next.sessions.find((s) => s.id === session.id) };
}

/* Log today, saved: the pair you skate in, when the session doesn't say. */
export const withPair = (session, skates) => (session.skates ? session : { ...session, skates: skates.current || "" });
