/* The week sheet (ROADMAP, Decided, the kiss and cry: "A longer sheet at the end of each week and each season"; drawn
   and approved 2026-11-29, design/kiss-and-cry.html part 3). Pure, with no page or storage in it, so it can be tested:
   which week a day is in (Monday to Sunday, as the weekly goal ring counts them), the week's totals from the skater's
   own records, and when the sheet opens by itself. The totals and the best moment are the season sheet's own
   (season/model.js), worked out over seven days, so one place picks the best moment for both. */

import { addDays, weekOf, seasonTotals, bestMoment, longestRun } from "./model.js";
import { totalTries } from "../practice/log.js";

export { bestMoment };
/* The Monday of the week whose sheet this phone has already shown by itself. Only a note on this phone. */
export const WEEK_SEEN_KEY = "skatelodge.week.seen.v1";
/* The goal ring a skater has until they pick one (0007's weekly_goals default). */
export const DEFAULT_GOAL = 3;

const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const utc = (day) => new Date(`${day}T00:00:00Z`);
const part = (day, o) => utc(day).toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });

/* A week from any day in it: its Monday and Sunday, and its name as drawn, "Monday 9 to Sunday 15 November". A week
   across two months names both; across two years, or in a year that isn't this one, the year too. */
export function weekFrom(day, today = day) {
  const start = weekOf(day), end = addDays(start, 6);
  const month = (d) => part(d, { month: "long" });
  const year = (d) => d.slice(0, 4);
  const showYear = year(start) !== year(end) || year(end) !== today.slice(0, 4);
  const first = `Monday ${Number(start.slice(8))}${month(start) !== month(end) || year(start) !== year(end) ? ` ${month(start)}` : ""}${year(start) !== year(end) ? ` ${year(start)}` : ""}`;
  const last = `Sunday ${Number(end.slice(8))} ${month(end)}${showYear ? ` ${year(end)}` : ""}`;
  return { start, end, span: `${first} to ${last}` };
}
/* The week before the one a day is in. */
export const weekBefore = (day) => weekFrom(addDays(weekOf(day), -7));

/* A short name for a button on Sessions: "This week", "Last week", "9–15 Nov", "29 Dec – 4 Jan 2026". */
export function weekLabel(week, today) {
  const now = weekOf(today);
  if (week.start === now) return "This week";
  if (week.start === addDays(now, -7)) return "Last week";
  const mon = (d) => part(d, { month: "short" });
  const d = (x) => Number(x.slice(8));
  const yr = week.end.slice(0, 4) === today.slice(0, 4) && week.start.slice(0, 4) === week.end.slice(0, 4) ? "" : ` ${week.end.slice(0, 4)}`;
  return mon(week.start) === mon(week.end) ? `${d(week.start)}–${d(week.end)} ${mon(week.end)}${yr}` : `${d(week.start)} ${mon(week.start)} – ${d(week.end)} ${mon(week.end)}${yr}`;
}

/* Every week with a session in it, newest first, up to today's. */
export function weeksWithSessions(sessions, today) {
  const out = new Map();
  for (const s of sessions) {
    if (!isDay(s?.date) || s.date > today) continue;
    const w = weekOf(s.date);
    if (!out.has(w)) out.set(w, weekFrom(w, today));
  }
  return [...out.values()].sort((a, b) => (a.start < b.start ? 1 : -1));
}

/* The week whose sheet opens by itself on Home or Practice: the one just finished, once, if it had a session in it.
   seen: the Monday of the week last shown on this phone. A week further back is never brought up again. */
export function dueWeek(sessions, today, seen) {
  const prev = weekBefore(today);
  if (seen === prev.start) return null;
  return sessions.some((s) => isDay(s?.date) && s.date >= prev.start && s.date <= prev.end) ? prev : null;
}

/* How many weeks in a row, ending with this one, from a list of Mondays (weeks with a session, or signed in, weeks
   whose goal ring closed). 0 when this week isn't in the list. */
export function runEndingAt(mondays, monday) {
  const set = new Set(mondays.filter(isDay));
  let n = 0;
  for (let w = monday; set.has(w); w = addDays(w, -7)) n++;
  return n;
}

/* A week's totals from the skater's own log (cleanLog().sessions) and programs: the season sheet's totals over seven
   days (sessions, minutes, rinks, skills rated up, first landed jumps, run-throughs, the longest session), and also the
   days on the ice, the skills practiced, the jumps landed, and the run of weeks with a session ending at this one. */
export function weekTotals(week, { sessions = [], programs = [], today = week.end } = {}) {
  const t = seasonTotals(week, { sessions, programs, today });
  const to = today < week.end ? today : week.end;
  const these = sessions.filter((s) => isDay(s?.date) && s.date >= week.start && s.date <= to);
  const skills = new Set();
  let landed = 0;
  for (const s of these) {
    for (const e of s.entries || []) {
      if (totalTries(e.tries) > 0 || e.stars > 0) skills.add(e.skillId);
      landed += Math.max(0, e.tries?.landed || 0);
    }
  }
  const withSessions = sessions.filter((s) => isDay(s?.date) && s.date <= to).map((s) => weekOf(s.date));
  return {
    ...t,
    days: new Set(these.map((s) => s.date)).size,
    skills: skills.size,
    landed,
    inARow: runEndingAt(withSessions, week.start),
    thisWeek: week.start <= today && today <= week.end,
  };
}

/* The goal ring for the sheet, from the database's answers (account/auto.js), or null to use the log's own count.
   progress: my_progress (this week and last, with the goal, the streak and the freezes); rings: my_season's Mondays of
   weeks whose ring closed, up to this week. Only this week and last carry their goal and freezes; an older week says
   whether its ring closed and how many weeks in a row it had, without freezes. */
export function ringFor(week, progress, rings) {
  const ok = progress && progress.signedIn !== false && !progress.error;
  const n = (v) => (Number.isFinite(+v) && +v >= 0 ? Math.floor(+v) : 0);
  for (const [key, now] of [["week", true], ["last_week", false]]) {
    const w = ok ? progress[key] : null;
    if (w?.start !== week.start) continue;
    const goal = Math.max(1, n(w.goal) || DEFAULT_GOAL);
    const count = n(w.sessions) + n(w.off_ice);
    /* The streak is the database's as of today: this week, if its ring already closed, isn't part of last week's. */
    const streak = Math.max(0, n(progress.streak) - (!now && progress.week?.met ? 1 : 0));
    return { count, goal, met: Boolean(w.met) || count >= goal, streak, freezes: n(progress.freezes), offIce: n(w.off_ice), xp: n(w.xp), signedIn: true };
  }
  if (!ok || !Array.isArray(rings)) return null;
  const met = rings.includes(week.start);
  return { count: null, goal: Math.max(1, n(progress.goal) || DEFAULT_GOAL), met, streak: runEndingAt(rings, week.start), freezes: null, offIce: null, xp: null, signedIn: true };
}
