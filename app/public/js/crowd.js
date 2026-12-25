/* About how many are on the ice (the owner, 2026-12-22: "let them know if it is crowded or not ... show past skater count
   on a session at a particular date"; the drawing design/last-notes.html, approved the same day). The server sends only
   numbers: a rough count at each rink now, and past counts by day and part of the day. No skater is in any of it. Pure. */

import { partOf, dowOf } from "./reports.js";
import { addDays } from "./util.js";

export const BANDS = [null,
  { name: "Under 10", say: "under 10 skaters", short: "under 10", feel: "lots of room", dots: 2 },
  { name: "10 to 20", say: "10 to 20 skaters", short: "10 to 20", feel: "comfortable", dots: 4 },
  { name: "20 to 35", say: "20 to 35 skaters", short: "20 to 35", feel: "getting full", dots: 7 },
  { name: "Over 35", say: "over 35 skaters", short: "over 35", feel: "crowded", dots: 10 }];
export const LIVE_MIN = 90;
const DAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/* What anyone said about this rink in the last 90 minutes, or null: { band, words, by }. */
export function nowAt(crowd, rinkId, ms = Date.now()) {
  const c = (crowd?.now || []).find((x) => x.rinkId === rinkId);
  const b = c && BANDS[c.band];
  const min = c ? Math.floor((ms - Date.parse(c.at)) / 60000) : NaN;
  if (!b || !(min > -10 && min < LIVE_MIN)) return null;
  const ago = min < 5 ? "just now" : `${Math.round(min / 5) * 5} min ago`;
  return { band: c.band, dots: b.dots, words: `${c.band === 1 || c.band === 4 ? b.say[0].toUpperCase() + b.say.slice(1) : `About ${b.say}`}`, by: `${b.feel} · ${c.reports === 1 ? "1 skater" : `${c.reports} skaters`} said so · ${ago}` };
}

/* A session's own slot on earlier dates: the same rink, day of the week and part of the day, newest first, up to 4; and
   the same week last year, when there is one. */
export function pastFor(crowd, rinkId, day, start) {
  const dow = dowOf(day), part = partOf(start);
  const same = (crowd?.past || []).filter((x) => x.rinkId === rinkId && x.part === part && x.day < day && dowOf(x.day) === dow && BANDS[x.band]);
  const rows = same.filter((x) => x.day >= addDays(day, -49)).sort((a, b) => (a.day < b.day ? 1 : -1)).slice(0, 4);
  const year = same.find((x) => x.day === addDays(day, -364)) || null;
  return rows.length || year ? { title: `${DAYS[dow]} ${part}s here`, rows, year, last: rows[0] ? `Last time: ${BANDS[rows[0].band].say}` : `This week last year: ${BANDS[year.band].say}` } : null;
}

/* Whether a session is on now, or about to start: from 30 minutes before to its end. */
export const isOnNow = (s, today, nowMin, toMin) => s.date === today && !s.cancelled && nowMin >= toMin(s.start) - 30 && nowMin < toMin(s.end);

/* A time from the server ("2026-12-22T17:12:00Z") on this phone's clock: "5:12 pm". */
export const sinceWords = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(" AM", " am").replace(" PM", " pm");
};
