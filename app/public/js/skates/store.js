/* Your skates and the session clock on this phone (the owner, 2026-12-09). Reading and writing only, every read cleaned
   (model.js, clock.js). Skates go to the account like the settings (account/records.js); the clock never leaves the
   phone. Saving a timed session writes it into the practice log the way Practice does, so it syncs like any session. */

import { SKATES_KEY, cleanSkates } from "./model.js";
import { CLOCK_KEY, cleanClock, MAX_MIN } from "./clock.js";
import { cleanLog, keepFilled, MAX_SESSIONS } from "../practice/log.js";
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

export const readClock = () => cleanClock(read(CLOCK_KEY));
export const writeClock = (clock) => write(CLOCK_KEY, clock);
export function clearClock() {
  try {
    localStorage.removeItem(CLOCK_KEY);
  } catch {}
}

export const readLog = () => cleanLog(read(PRACTICE_KEY));

/* End session, saved: a session for the day the clock started, with the minutes chosen, on the pair chosen, marked as
   timed. Tonight's half-written log, if it's for that day, becomes this session (anything already logged comes along),
   so Log today adds to it instead of making a second one and counting the minutes twice. Returns the session, or a
   reason it couldn't be saved. */
export function saveTimed({ day, minutes, pairId = "", rink = null }, now = new Date()) {
  const log = readLog();
  if (log.sessions.length >= MAX_SESSIONS) return { error: `Your log is full: it keeps ${MAX_SESSIONS.toLocaleString("en-US")} sessions. Delete an old session in Practice to make room.` };
  const draft = cleanLog({ schema: 1, sessions: [read(DRAFT_KEY)] }).sessions[0];
  const useDraft = draft && draft.date === day && !log.sessions.some((s) => s.id === draft.id);
  const base = useDraft ? draft : { entries: [], note: "" };
  const session = {
    ...base, id: useDraft ? draft.id : uid(), date: day, minutes: Math.max(0, Math.min(MAX_MIN, Math.round(minutes))),
    savedAt: now.toISOString(), skates: pairId, timed: true, rink: rink || base.rink || null,
  };
  const next = cleanLog({ ...log, sessions: [...log.sessions, keepFilled(session)] });
  if (!next.sessions.some((s) => s.id === session.id)) return { error: "This session couldn't be kept." };
  if (!write(PRACTICE_KEY, next)) return { error: "This browser isn't letting the log be kept (a private window does this)." };
  /* Log today carries on with this session, with every line of tonight's plan still there to fill in. */
  write(DRAFT_KEY, session);
  if (session.rink) rememberPlace(session.rink);
  syncSoon();
  return { session };
}

/* Log today, saved: the pair you skate in, when the session doesn't say. */
export const withPair = (session, skates) => (session.skates ? session : { ...session, skates: skates.current || "" });
