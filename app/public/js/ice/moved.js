/* Starred times that moved or went from a rink's own calendar (0105_ice_moved.sql), for the Ice page. The calendar no longer
   has the old time, so its card is made here and shown crossed out; a star that followed its ice to the new time says what it
   was. Only what the skater still stars, and never a word beyond what the calendar says: "off the calendar", not "canceled". */

import { fmtRange } from "../ice.js";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/, DAY = /^\d{4}-\d{2}-\d{2}$/;
const keyOf = (s) => [s.rinkId, s.date, s.start, s.end, s.kind].join("|");
const fine = (m) => m && typeof m.rink === "string" && DAY.test(m.date) && TIME.test(m.start) && TIME.test(m.end) && m.start < m.end && typeof m.kind === "string"
  && (m.now === null || (Array.isArray(m.now) && m.now.length === 2 && m.now.every((t) => TIME.test(t)) && m.now[0] < m.now[1]));

/* moves: my_ice_moves' answer. blocks: the rinks' own sessions, joined. Returns { gone, was }: sessions to add to the list, and
   a Map of a block's key to what its time was. */
export function movedIce(moves, blocks, isPick) {
  const gone = [], was = new Map();
  for (const m of Array.isArray(moves) ? moves.filter(fine) : []) {
    const old = { rinkId: m.rink, date: m.date, start: m.start, end: m.end, kind: m.kind }, key = keyOf(old);
    const same = blocks.filter((b) => b.rinkId === m.rink && b.date === m.date && b.kind === m.kind);
    /* The calendar has it again, and the account's part is a little behind. */
    if (same.some((b) => b.start <= m.start && b.end >= m.end)) continue;
    if (isPick(key)) gone.push({ ...old, title: "", parts: [], cancelled: true, offCalendar: true, now: m.now });
    else if (m.now) {
      const at = same.find((b) => b.start < m.now[1] && b.end > m.now[0] && isPick(keyOf(b)));
      if (at) was.set(keyOf(at), `Was ${fmtRange(m.start, m.end)}`);
    }
  }
  return { gone, was };
}

/* Under a crossed out time: where it went, if the calendar shows one. */
export const goneWords = (s) => (s.now ? `Now ${fmtRange(s.now[0], s.now[1])}` : "The rink's calendar doesn't show it anymore");
