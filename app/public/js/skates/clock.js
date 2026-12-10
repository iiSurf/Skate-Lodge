/* New ice session (the owner, 2026-12-09: "the ice blade time is recorded and added at the end of each ice session. With
   the option to subtract or add minutes at the end"). Pure, so it can be tested.

   Tapping New ice session keeps one thing on this phone: when it was tapped. Nothing runs while you skate, and the time
   is worked out from that moment when you tap End session, so a locked phone or a closed app changes nothing. The
   moment itself never leaves the phone: the session saved keeps its day and minutes, as every session does. Like every
   session it also keeps when it was saved, which, less the minutes, is near when it started; only the skater reads their
   own sessions (a coach sees days and totals), so that is accepted (the review of 2026-12-09, LOG.md). */

export const CLOCK_KEY = "skatelodge.clock.v1";
/* Past 4 hours, the clock was probably left on. */
export const FORGOT_AFTER_MIN = 240;
/* The practice log keeps up to 600 minutes a session. */
export const MAX_MIN = 600;

const isStamp = (v) => typeof v === "string" && v.length <= 40 && Number.isFinite(Date.parse(v));
const localDay = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/* What's kept: when it was started, and on which pair (the pair you skate in then, changeable at the end). */
export function cleanClock(raw, now = Date.now()) {
  if (!raw || typeof raw !== "object" || !isStamp(raw.startedAt)) return null;
  const t = Date.parse(raw.startedAt);
  /* A start in the future (a phone whose clock was changed) or more than 2 days ago is no use. */
  if (t > now + 60000 || now - t > 2 * 86400000) return null;
  return { startedAt: new Date(t).toISOString(), pairId: typeof raw.pairId === "string" && /^[A-Za-z0-9-]{1,64}$/.test(raw.pairId) ? raw.pairId : "" };
}

export const startClock = (pairId, now = Date.now()) => ({ startedAt: new Date(now).toISOString(), pairId: pairId || "" });

/* Whole minutes since the start. */
export const elapsedMin = (clock, now = Date.now()) => Math.max(0, Math.round((now - Date.parse(clock.startedAt)) / 60000));

/* What End session offers: the minutes counted, or, when the clock was probably left on (past 4 hours, or started on an
   earlier day), tonight's booked minutes instead, said plainly. The day is the one the session started on. */
export function ending(clock, bookedMin, now = Date.now()) {
  const counted = elapsedMin(clock, now);
  const day = localDay(Date.parse(clock.startedAt));
  const overnight = day !== localDay(now);
  const forgot = counted > FORGOT_AFTER_MIN || overnight;
  const booked = Math.max(5, Math.min(MAX_MIN, Math.round(bookedMin) || 60));
  return { day, counted, forgot, overnight, min: forgot ? booked : Math.min(MAX_MIN, counted) };
}

/* The − and + buttons: 5 minutes a tap, never below 0 or above 600. */
export const STEP_MIN = 5;
export const nudge = (min, by) => Math.max(0, Math.min(MAX_MIN, Math.round(min) + by));

/* "On the ice since 7:15 pm". */
export function sinceWords(clock) {
  const d = new Date(Date.parse(clock.startedAt));
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase().replace(/\s/g, " ");
}
