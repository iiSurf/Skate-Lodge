/* Session history (the owner, 2026-12-12; the drawing design/session-history.html, approved 2026-12-13): the practice
   log's sessions grouped by week, a week, month or year summary, everything recorded in one session, and "Your ice
   time". Pure, with no page or storage in it, so it can be tested. A session's start and end times are the skater's
   own (0039): only their own Sessions page shows them. */

import { firstSavedAt } from "../practice/log.js";

/* ---------- days and times, read as the calendar day they are ---------- */

const pad = (n) => String(n).padStart(2, "0");
const asDate = (day) => new Date(`${day}T12:00:00`);
export const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function addDays(day, n) {
  const d = asDate(day);
  d.setDate(d.getDate() + n);
  return isoDay(d);
}
/* The Monday of a day's week. */
export function weekOf(day) {
  const d = asDate(day);
  return addDays(day, -((d.getDay() + 6) % 7));
}

/* "1h 25m", "45m", "13h 40m", "1h 00m". */
export function hm(min) {
  const m = Math.max(0, Math.round(min || 0));
  return m >= 60 ? `${Math.floor(m / 60)}h ${pad(m % 60)}m` : `${m}m`;
}
/* Totals in the stats: "26h" from 10 hours on, "1h 25m" under that, "45m" under an hour. */
export const hours = (min) => (min >= 600 ? `${Math.round(min / 60)}h` : hm(min));

/* "7:15 pm" in the phone's own time. */
export const clockTime = (iso) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase().replace(/\s+/g, " ");
/* "7:15 to 8:40 pm", or "11:30 am to 1:00 pm" across noon. Empty without times. */
export function timeRange(s) {
  if (!s?.startedAt || !s?.endedAt) return "";
  const a = clockTime(s.startedAt), b = clockTime(s.endedAt);
  const half = (t) => t.slice(-2);
  return half(a) === half(b) ? `${a.slice(0, -3)} to ${b}` : `${a} to ${b}`;
}
/* A row's first line: its times, or why there are none. A session counted by New ice session keeps no times when the
   clock ran under a minute or was left on, so it never says "Logged, no times" beside "timed" (simulator run, 2026-12-13). */
export function whenLine(s) {
  const range = timeRange(s);
  if (range) return range;
  if (!s?.timed) return "Logged, no times";
  return s.minutes < 1 ? "Under a minute on the clock" : "Timed with New ice session";
}

export const dayParts = (day) => {
  const d = asDate(day);
  return { wd: d.toLocaleDateString("en-US", { weekday: "short" }), n: d.getDate() };
};
/* "Saturday, Dec 12", with the year when it isn't this one. */
export function titleDay(day, today) {
  const d = asDate(day);
  const t = d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
  return day.slice(0, 4) === today.slice(0, 4) ? t : `${t}, ${day.slice(0, 4)}`;
}
export const shortDate = (day) => asDate(day).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/* ---------- the list ---------- */

/* Newest first: by day, then when it started (or was first saved: an edit doesn't make it that day's last). */
const when = (s) => s.startedAt || firstSavedAt(s) || "";
export const newestFirst = (sessions) => [...sessions].sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : when(a) < when(b) ? 1 : when(a) > when(b) ? -1 : 0));

/* Weeks, newest first, each with its sessions newest first, how many and the minutes. */
export function byWeek(sessions, today) {
  const weeks = new Map();
  for (const s of newestFirst(sessions)) {
    const w = weekOf(s.date);
    if (!weeks.has(w)) weeks.set(w, { start: w, sessions: [], minutes: 0 });
    const g = weeks.get(w);
    g.sessions.push(s);
    g.minutes += s.minutes;
  }
  const now = weekOf(today), last = addDays(now, -7);
  return [...weeks.values()].map((g) => ({ ...g, label: g.start === now ? "This week" : g.start === last ? "Last week" : `Week of ${shortDate(g.start)}${g.start.slice(0, 4) === today.slice(0, 4) ? "" : `, ${g.start.slice(0, 4)}`}` }));
}
export const countWords = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/* ---------- the days skated ---------- */

/* The longest run of days in a row, up to today, and its last day. */
export function bestRun(sessions, today) {
  let best = { days: 0, end: "" }, run = 0, last = "";
  for (const day of [...new Set(sessions.map((s) => s.date))].filter((d) => d <= today).sort()) {
    run = last && addDays(last, 1) === day ? run + 1 : 1;
    last = day;
    if (run >= best.days) best = { days: run, end: day };
  }
  return best;
}
/* One month ("2026-12") as weeks from Monday: each cell null outside the month, or its day, its minutes and its newest
   session (null on a day with none). */
export function monthDays(sessions, month, today) {
  const on = new Map();
  for (const s of newestFirst(sessions)) {
    if (s.date.slice(0, 7) !== month || s.date > today) continue;
    if (!on.has(s.date)) on.set(s.date, { minutes: 0, id: s.id });
    on.get(s.date).minutes += s.minutes;
  }
  const weeks = [];
  for (let day = weekOf(`${month}-01`); day.slice(0, 7) <= month; ) {
    const week = [];
    for (let k = 0; k < 7; k++, day = addDays(day, 1)) week.push(day.slice(0, 7) === month ? { day, n: Number(day.slice(8)), today: day === today, minutes: on.get(day)?.minutes || 0, id: on.get(day)?.id ?? null } : null);
    weeks.push(week);
  }
  return { weeks, skated: on.size };
}
export function addMonths(month, n) {
  const at = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + n;
  return `${String(Math.floor(at / 12)).padStart(4, "0")}-${pad((at % 12) + 1)}`;
}
export const monthName = (month) => asDate(`${month}-01`).toLocaleDateString("en-US", { month: "long", year: "numeric" });

/* This week, this month or this year: how many sessions, the minutes on the ice, and the rink skated most. */
export const PERIODS = [["week", "Week"], ["month", "Month"], ["year", "Year"]];
export function summary(sessions, period, today) {
  const from = period === "week" ? weekOf(today) : period === "month" ? `${today.slice(0, 7)}-01` : `${today.slice(0, 4)}-01-01`;
  const these = sessions.filter((s) => s.date >= from && s.date <= today);
  const rinks = new Map();
  for (const s of these) if (s.rink?.name) rinks.set(s.rink.name, (rinks.get(s.rink.name) || 0) + 1);
  const top = [...rinks].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
  return { count: these.length, minutes: these.reduce((n, s) => n + s.minutes, 0), rink: top ? { name: top[0], count: top[1] } : null };
}

/* The same week, month or year as bars: a day each, a week each (named by its first day in the month), or a month each. */
export function bars(sessions, period, today) {
  const sum = (from, to) => sessions.reduce((n, s) => n + (s.date >= from && s.date <= to && s.date <= today ? s.minutes : 0), 0);
  if (period === "week") {
    return ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((name, i) => {
      const day = addDays(weekOf(today), i);
      return { label: name[0], name, minutes: sum(day, day) };
    });
  }
  if (period === "year") {
    return Array.from({ length: 12 }, (_, i) => {
      const m = `${today.slice(0, 4)}-${pad(i + 1)}`, name = asDate(`${m}-01`).toLocaleDateString("en-US", { month: "long" });
      return { label: name[0], name, minutes: sum(`${m}-01`, `${m}-31`) };
    });
  }
  const month = today.slice(0, 7), out = [];
  for (let from = `${month}-01`; from.slice(0, 7) === month; from = addDays(weekOf(from), 7)) {
    const end = addDays(weekOf(from), 6), to = end.slice(0, 7) === month ? end : `${month}-31`;
    out.push({ label: String(Number(from.slice(8))), name: `From ${shortDate(from)}`, minutes: sum(from, to) });
  }
  return out;
}
/* Time on the ice as one big number and its words: ["2:55", "on the ice"], ["45", "minutes on the ice"]. */
export function bigTime(min) {
  const m = Math.max(0, Math.round(min || 0));
  if (m < 60) return [String(m), m === 1 ? "minute on the ice" : "minutes on the ice"];
  return m >= 6000 ? [String(Math.round(m / 60)), "hours on the ice"] : [`${Math.floor(m / 60)}:${pad(m % 60)}`, "on the ice"];
}
/* "1h", "1h 10m", "45m": the end of a row. */
export const brief = (min) => hm(min).replace(/ 00m$/, "").replace(/ 0(\dm)$/, " $1");
/* A colour for each rink, the most skated first, from a fixed set of our own (the drawing's blue, orange and green). */
export const RINK_COLORS = ["#2f7fe0", "#e08a2f", "#3aa55b", "#8a5ad6", "#d6457a", "#2aa3a3", "#9a7b4f"];
export function rinkColors(sessions) {
  const n = new Map();
  for (const s of sessions) if (s.rink?.name) n.set(s.rink.name, (n.get(s.rink.name) || 0) + s.minutes + 1);
  const out = new Map();
  [...n].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).forEach(([name], i) => out.set(name, RINK_COLORS[i % RINK_COLORS.length]));
  return out;
}

/* ---------- what was recorded in a session ---------- */

/* Each sore spot, journal page and day's run-throughs, given to the session it belongs to: the one it names (0039), or
   else, matched by its day, that day's last session. sessions: the practice log's; aches: cleanAches().aches; pages:
   journal pages; programs: with their runs ([[day, clean, mostly, stopped]]). Answers a Map of session id to
   { aches, pages, runs }. */
export function recorded(sessions, { aches = [], pages = [], programs = [] } = {}) {
  const out = new Map(sessions.map((s) => [s.id, { aches: [], pages: [], runs: { clean: 0, mostly: 0, stopped: 0, all: 0 } }]));
  const lastOn = new Map();
  for (const s of sessions) {
    const was = lastOn.get(s.date);
    if (!was || when(s) > when(was)) lastOn.set(s.date, s);
  }
  const home = (x, day) => (x.session && out.has(x.session) ? x.session : lastOn.get(day)?.id);
  for (const a of aches) {
    const id = home(a, a.date);
    if (id) out.get(id).aches.push(a);
  }
  for (const p of pages) {
    const id = home(p, p.day);
    if (id) out.get(id).pages.push(p);
  }
  for (const prog of programs) {
    for (const r of Array.isArray(prog?.runs) ? prog.runs : []) {
      const id = lastOn.get(r?.[0])?.id;
      if (!id) continue;
      const t = out.get(id).runs;
      t.clean += r[1] || 0;
      t.mostly += r[2] || 0;
      t.stopped += r[3] || 0;
      t.all = t.clean + t.mostly + t.stopped;
    }
  }
  return out;
}

/* A jump's tries as three parts of one bar: landed, nearly (two-footed, stepped out, under-rotated), and not (popped,
   fell). Percent widths, whole numbers that add up to 100. */
export function triesBar(tries) {
  if (!tries) return null;
  const landed = tries.landed || 0, nearly = (tries["two-footed"] || 0) + (tries["stepped-out"] || 0) + (tries["under-rotated"] || 0), not = (tries.popped || 0) + (tries.fell || 0);
  const all = landed + nearly + not;
  if (!all) return null;
  /* Rounded where each part ends, so the three parts are never below 0 and always add to 100 (sweep, 2026-12-13). */
  const a = Math.round((100 * landed) / all), ab = Math.round((100 * (landed + nearly)) / all);
  return { landed: a, nearly: ab - a, not: 100 - ab, all, count: landed };
}

/* ---------- blade time ---------- */

/* What a session added to its pair's blades, and the blade's time now. bladeMinutes and after come from
   skates/model.js. Answers null when the session wasn't on a pair. */
export function bladeAdded(session, skates, { bladeMinutes, bladeCut, after }, sessions) {
  if (!session.skates) return null;
  const pair = skates.pairs.find((p) => p.id === session.skates);
  if (!pair) return { removed: true, min: session.minutes };
  const cut = bladeCut(skates, pair), counts = after(session, cut);
  return { min: session.minutes, counts, sharpened: Boolean(cut.sharpened), now: bladeMinutes(skates, pair, sessions), limit: pair.limitMin };
}

/* ---------- "Your ice time" ---------- */

/* Session lengths in six groups, as drawn. */
export const LENGTHS = [
  { label: "<45m", words: "under 45m", upTo: 44 },
  { label: "1h", words: "1h", upTo: 67 },
  { label: "1h 15", words: "1h 15m", upTo: 82 },
  { label: "1h 30", words: "1h 30m", upTo: 104 },
  { label: "2h", words: "2h", upTo: 134 },
  { label: "2h+", words: "over 2h", upTo: Infinity },
];
const lengthGroup = (min) => LENGTHS.findIndex((g) => min <= g.upTo);

export function iceStats(sessions, today, { weeks = 12, pairName = (id) => id } = {}) {
  const on = sessions.filter((s) => s.minutes > 0);
  const total = on.reduce((n, s) => n + s.minutes, 0);
  const sorted = on.map((s) => s.minutes).sort((a, b) => a - b);
  const at = (q) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1) + 0.5))] : 0);
  const usual = sorted.length ? Math.round(at(0.5) / 5) * 5 : 0;
  /* Hours a week, oldest first, this week last. */
  const thisWeek = weekOf(today);
  const week = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = addDays(thisWeek, -7 * i);
    week.push({ start, minutes: on.filter((s) => weekOf(s.date) === start).reduce((n, s) => n + s.minutes, 0) });
  }
  const tally = (key) => {
    const m = new Map();
    for (const s of on) {
      const k = key(s);
      if (k) m.set(k, (m.get(k) || 0) + s.minutes);
    }
    return [...m].map(([name, minutes]) => ({ name, minutes })).sort((a, b) => b.minutes - a.minutes || (a.name < b.name ? -1 : 1));
  };
  const lengths = LENGTHS.map((g) => ({ label: g.label, count: 0 }));
  for (const s of on) lengths[lengthGroup(s.minutes)].count++;
  /* The usual range: the groups from the quarter mark to the three-quarter mark. */
  const lo = sorted.length ? lengthGroup(at(0.25)) : -1, hi = sorted.length ? lengthGroup(at(0.75)) : -1;
  lengths.forEach((g, i) => (g.usual = i >= lo && i <= hi && lo >= 0));
  return {
    total, count: on.length, since: on.map((s) => s.date).sort()[0] || null, usual, week,
    byRink: tally((s) => s.rink?.name || ""),
    bySkates: tally((s) => (s.skates ? pairName(s.skates) : "")),
    lengths, usualWords: lo < 0 ? "" : lo === hi ? `usually ${LENGTHS[lo].words}` : `usually ${LENGTHS[lo].words} to ${LENGTHS[hi].words}`,
  };
}

/* A chart's top line: the next even number of hours above the busiest week, at least 2. */
export const chartTop = (week) => Math.max(2, Math.ceil(Math.max(0, ...week.map((w) => w.minutes)) / 120) * 2);
/* The lines across it, one to three, in even steps from the ice up: thirds, rounded, read "8h, 5h, 3h" (2026-12-26). */
export const chartLines = (top) => {
  const step = [1, 2, 4, 5, 10, 20, 50].find((n) => top / n <= 3) || Math.ceil(top / 3);
  return Array.from({ length: Math.floor(top / step) }, (_, i) => (i + 1) * step).reverse();
};
