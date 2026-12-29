/* The club calendar's sums (design/club-calendar.jpg, the owner's yes 2026-12-29): colors, which row of a week each event sits in,
   what each view asks for, and times in words. No page code, so it can be tested. */
import { KINDS, monthDays, plusDays, plusMonths, daysTo, onDay, clock, dayLong, dayBrief, weekday } from "./model.js";

/* The twelve an event may have (0101); css/calendar.css holds what each looks like. */
export const COLOURS = [["red", "Red"], ["pink", "Pink"], ["peach", "Peach"], ["orange", "Orange"], ["yellow", "Yellow"], ["green", "Green"], ["mint", "Mint"], ["teal", "Teal"], ["sky", "Sky blue"], ["blue", "Blue"], ["purple", "Purple"], ["gray", "Gray"]];
/* The key on the team's own sheet. Your own ice is only ever on your page. */
export const KIND_COLOUR = { fundraiser: "blue", bonding: "pink", registration: "teal", collegiate: "purple", practice: "orange", competition: "green", other: "peach", ice: "mint" };
export const colourOf = (d) => (COLOURS.some(([c]) => c === d.colour) ? d.colour : KIND_COLOUR[d.kind] || "peach");
export const VIEW_NAMES = [["week", "Week"], ["month", "Month"], ["schedule", "Schedule"]];
export const isKind = (k) => KINDS.some(([id]) => id === k);

const end = (d) => d.last_day || d.day;
/* Longer than a day first, then all day, then by the clock. */
export const inOrder = (a, b) => Number(Boolean(b.last_day)) - Number(Boolean(a.last_day)) || (a.last_day ? a.day.localeCompare(b.day) || end(b).localeCompare(end(a)) : 0) || (a.at || "").localeCompare(b.at || "") || a.title.localeCompare(b.title);
export const dayList = (rows, day) => onDay(rows, day).sort(inOrder);

/* One week: each event with the days it covers (0 to 6) and its row, so nothing sits on top of anything else. begins and ends: whether
   it does so in this week, or carries on from the one before or into the next. */
export function lanes(week, rows) {
  const taken = [];
  return rows.filter((d) => d.day <= week[6] && end(d) >= week[0]).sort(inOrder).map((d) => {
    const from = Math.max(0, daysTo(week[0], d.day)), to = Math.min(6, daysTo(week[0], end(d))), days = Array.from({ length: to - from + 1 }, (_, i) => from + i);
    let lane = 0;
    while (days.some((i) => taken[lane]?.has(i))) lane++;
    taken[lane] ||= new Set();
    for (const i of days) taken[lane].add(i);
    return { d, from, to, lane, begins: d.day >= week[0], ends: end(d) <= week[6] };
  });
}
/* How many of a day's events there is no row for, for each day of the week. */
export const leftOver = (placed, most) => Array.from({ length: 7 }, (_, i) => placed.filter((p) => p.lane >= most && p.from <= i && p.to >= i).length);

/* ---------- where it is, and what that needs ---------- */

export const weekOf = (day) => {
  const start = plusDays(day, -new Date(`${day}T12:00:00Z`).getUTCDay());
  return Array.from({ length: 7 }, (_, i) => plusDays(start, i));
};
/* The days to ask for. This month looks past its end too, so what's coming up isn't empty on the 30th. The database answers for 62. */
export function rangeOf(view, day, today) {
  const month = day.slice(0, 7), days = monthDays(month), now = month === today.slice(0, 7);
  if (view === "week") return [weekOf(day)[0], weekOf(day)[6]];
  return [days[0], now ? [[days.at(-1), plusDays(today, 30)].sort().at(-1), plusDays(days[0], 62)].sort()[0] : days.at(-1)];
}
/* A step back or on: a week, or a month (its first day, or today in this month). */
export function step(view, day, n, today) {
  if (view === "week") return plusDays(day, 7 * n);
  const month = plusMonths(day.slice(0, 7), n);
  return month === today.slice(0, 7) ? today : `${month}-01`;
}
/* The Schedule's days: from today on in this month, or the whole of another one. An event already under way is on today. */
export function scheduleDays(rows, day, today) {
  const month = day.slice(0, 7), now = month === today.slice(0, 7), days = new Map();
  for (const d of [...rows].sort((a, b) => a.day.localeCompare(b.day) || inOrder(a, b))) {
    if (now ? end(d) < today : end(d) < `${month}-01` || d.day.slice(0, 7) > month) continue;
    const on = now ? (d.day < today ? today : d.day) : d.day < `${month}-01` ? `${month}-01` : d.day;
    if (!days.has(on)) days.set(on, []);
    days.get(on).push(d);
  }
  return [...days].sort(([a], [b]) => (a < b ? -1 : 1));
}

/* ---------- words ---------- */

/* "3:15", beside a title in the month. */
export const timeShort = (t) => clock(t, { full: true, half: false });
/* "3:15 to 4:15 pm", "11:30 am to 12:30 pm", "6 pm". */
export function fromTo(at, until) {
  if (!at) return "All day";
  if (!until) return clock(at);
  const [a, b] = [clock(at), clock(until)];
  return `${a.slice(-2) === b.slice(-2) ? a.slice(0, -3) : a} to ${b}`;
}
/* The day and the time, on two lines. */
export function whenLines(d) {
  if (d.last_day) return [`${dayBrief(d.day)} to ${dayBrief(d.last_day)}`, d.at ? `Starts ${clock(d.at)}${d.until ? `, ends ${clock(d.until)}` : ""}` : `${daysTo(d.day, d.last_day) + 1} days`];
  return [dayLong(d.day), d.what === "order" ? `Closes ${clock(d.at)}` : fromTo(d.at, d.until)];
}
/* Under a title in a list: when, then where. brief: "Until Wed", for a week's narrow columns. */
export function underLine(d, day = d.day, brief = false) {
  const when = d.what === "ice" ? `Your ice, ${clock(d.at)}` : d.last_day ? (day === d.last_day ? "Last day" : `Until ${daysTo(day, d.last_day) < 7 ? weekday(d.last_day).slice(0, brief ? 3 : undefined) : dayBrief(d.last_day)}`) : d.what === "order" ? `Closes ${clock(d.at)}` : fromTo(d.at, d.until);
  return [when, d.place].filter(Boolean).join(", ");
}
/* All of it, for a screen reader and when pointed at. */
export const inFull = (d) => `${d.title}, ${whenLines(d).join(", ")}`;
