/* When someone asked to join, and what waits, in words. On its own, so the Club page and Home need nothing else of the board's screens. */
import { daysTo, placeInTime } from "./model.js";
export const asked = (at, today) => {
  const n = daysTo(placeInTime(at).day, today);
  return n <= 0 ? "asked today" : n === 1 ? "asked yesterday" : `asked ${n} days ago`;
};
/* How many things wait for this person, for the Club page and Home. */
export const waitingCount = (life) => (life?.to_approve || 0) + (life?.practice_waits || 0) + (life?.asking || 0);
/* The same, short enough for the gold bar on Home: "3 to join, 6 to approve". */
export const waitingShort = (life) => [life.asking && `${life.asking} to join`, (life.practice_waits || life.to_approve) && `${(life.practice_waits || 0) + (life.to_approve || 0)} to approve`].filter(Boolean).join(", ");
export const waitingWords = (life) => [life.asking && `${life.asking} asked to join`, life.practice_waits && `${life.practice_waits} for practice`, life.to_approve && `${life.to_approve} for volunteer hours`].filter(Boolean).join(", ");
