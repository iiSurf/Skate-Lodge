/* New ice session (the owner, 2026-12-09: "the ice blade time is recorded and added at the end of each ice session. With
   the option to subtract or add minutes at the end"). Pure, so it can be tested.

   Tapping New ice session keeps one thing on this phone while you skate: when it was tapped. Nothing runs while you
   skate, and the time is worked out from that moment when you tap End session, so a locked phone or a closed app
   changes nothing. The session saved keeps its day and minutes, and also when it started and ended (the owner,
   2026-12-12: "Yes, save them"; 0039). Those times say when you were at a rink, so they are yours alone: in your
   practice log and your account, shown on your own Sessions page, and never to a coach, friend or club (the coach's
   view reads days and totals only). A clock left on (past 4 hours) keeps no times: they wouldn't be
   true. */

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

/* What End session offers: the minutes counted, or, when the clock was probably left on (past 4 hours; late ice that
   crosses midnight is a session like any other, 2026-12-26), tonight's booked minutes instead, said plainly. The day is the one the session started on. */
export function ending(clock, bookedMin, now = Date.now()) {
  const counted = elapsedMin(clock, now);
  const day = localDay(Date.parse(clock.startedAt));
  const overnight = day !== localDay(now);
  const forgot = counted > FORGOT_AFTER_MIN;
  const booked = Math.max(5, Math.min(MAX_MIN, Math.round(bookedMin) || 60));
  /* The start and the end, when they are true: not for a clock left on, and not under a minute. */
  const times = !forgot && counted >= 1 ? { startedAt: clock.startedAt, endedAt: new Date(now).toISOString() } : null;
  return { day, counted, forgot, overnight, min: forgot ? booked : Math.min(MAX_MIN, counted), times };
}

/* The − and + buttons: 5 minutes a tap, never below 0 or above 600. */
export const STEP_MIN = 5;
export const nudge = (min, by) => Math.max(0, Math.min(MAX_MIN, Math.round(min) + by));

/* "On the ice since 7:15 pm". */
export function sinceWords(clock) {
  const d = new Date(Date.parse(clock.startedAt));
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase().replace(/\s/g, " ");
}
