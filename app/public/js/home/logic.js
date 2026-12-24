/* Home's sums (the redesign, approved by the owner 2026-12-03, design/looks.html): the greeting, the note of the day,
   your next picked ice, and three small counts from the practice log. Pure, with no page code, so it can be tested. */

import { addDays, parseISODate } from "../util.js";
import { toMin, isTime } from "../ice.js";

/* "Good morning" before noon, "Good afternoon" before five, "Good evening" after. With a username: "Morning, mika". */
export function greeting(hour, name = null) {
  const part = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
  return name ? `${part[0].toUpperCase()}${part.slice(1)}, ${name}` : `Good ${part}`;
}

/* The same note all day, a different one the next day, going round the whole list before any repeats. Days are counted
   by the calendar date itself, never by this phone's clock time, which skips or repeats a note where the clocks change
   (New Zealand, for one) (second look, 2026-12-05). */
export function noteOfDay(dayISO, lines) {
  if (!Array.isArray(lines) || !lines.length) return "";
  const [y, m, d] = String(dayISO).split("-").map(Number);
  const days = Number.isInteger(y + m + d) ? Date.UTC(y, m - 1, d) / 86400000 : 0;
  return lines[((days % lines.length) + lines.length) % lines.length];
}

/* The notes that fit today: the ones about having shown up ("You showed up…") only once a session is logged for today,
   so a skater who hasn't skated isn't told they did (simulator test, 2026-12-05). */
export const SHOWED_UP = /show(ed|ing) up\b/i;
export function notesForToday(lines, skatedToday) {
  const all = Array.isArray(lines) ? lines : [];
  return skatedToday ? all : all.filter((l) => !SHOWED_UP.test(l));
}

/* A session's key in My picks, the same as the week page's: shared sessions by id, calendar ones by what they are. */
export const keyOf = (s) => (s.shared ? `shared:${s.shared}` : [s.rinkId, s.date, s.start, s.end, s.kind].join("|"));

/* The first picked session that hasn't ended: later today, or a later day. Cancelled ones never count. chosen: My ice's
   choices ("<rink>|<kind>"), whose sessions count as picked too (the first-day setup fills Your next ice with them). */
export function nextPicked(sessions, isPick, today, nowMin, chosen = null) {
  const mine = (s) => isPick(keyOf(s)) || Boolean(chosen && chosen.has(`${s.rinkId}|${s.kind}`));
  const ahead = (sessions || []).filter(
    (s) => s && !s.cancelled && isTime(s.start) && isTime(s.end) && typeof s.date === "string" &&
      (s.date > today || (s.date === today && toMin(s.end) > nowMin)) && mine(s),
  );
  ahead.sort((a, b) => (a.date === b.date ? a.start.localeCompare(b.start) : a.date < b.date ? -1 : 1));
  return ahead[0] || null;
}

/* "Today", "Tomorrow", or the short weekday ("Fri") for the next six days, else "Fri Dec 11". */
export function dayWord(dayISO, today) {
  if (dayISO === today) return "Today";
  if (dayISO === addDays(today, 1)) return "Tomorrow";
  const d = parseISODate(dayISO);
  const soon = dayISO <= addDays(today, 6);
  return d.toLocaleDateString("en-US", soon ? { weekday: "short" } : { weekday: "short", month: "short", day: "numeric" }).replace(",", "");
}

/* Home's one word over the big time (the new look, 2026-12-23): when your ice is close, how close; else which day, and
   "Tonight" from five on. */
export function whenWord(next, today, nowMin) {
  if (next.date !== today) {
    const day = dayWord(next.date, today);
    return next.date > addDays(today, 1) && next.date <= addDays(today, 6) ? parseISODate(next.date).toLocaleDateString("en-US", { weekday: "long" }) : day;
  }
  const mins = toMin(next.start) - nowMin;
  if (mins <= 0) return "On now";
  if (mins <= 90) return `In ${mins} ${mins === 1 ? "minute" : "minutes"}`;
  return toMin(next.start) >= 17 * 60 ? "Tonight" : "Today";
}
/* "45 min", "1 h", "1 h 15 min"; nothing when the times make no sense. */
export function lasts(s) {
  const m = toMin(s.end) - toMin(s.start), h = Math.floor(m / 60);
  return !(m > 0) ? "" : !h ? `${m} min` : m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}
/* What comes after your next ice: the sessions you starred, and one a day of the kinds you follow in My ice. */
export function laterIce(sessions, isPick, next, chosen = null, most = 3) {
  if (!next) return [];
  const after = (sessions || []).filter((s) => s && !s.cancelled && isTime(s.start) && isTime(s.end) && typeof s.date === "string" && (s.date > next.date || (s.date === next.date && s.start > next.start)))
    .sort((a, b) => (a.date === b.date ? a.start.localeCompare(b.start) : a.date < b.date ? -1 : 1));
  const starred = after.filter((s) => isPick(keyOf(s))), days = new Set([next.date, ...starred.map((s) => s.date)]), out = [...starred];
  for (const s of after) if (!days.has(s.date) && chosen?.has(`${s.rinkId}|${s.kind}`)) days.add(s.date), out.push(s);
  return out.sort((a, b) => (a.date === b.date ? a.start.localeCompare(b.start) : a.date < b.date ? -1 : 1)).slice(0, most);
}
/* Minutes as hours with a fraction: 450 is "7½", 60 "1", 440 "7:20", as the club's hours say them. */
export function hoursNice(min) {
  const h = Math.floor(Math.max(0, min) / 60), q = Math.max(0, min) % 60, frac = { 0: "", 15: "¼", 30: "½", 45: "¾" }[q];
  return frac === undefined ? `${h}:${String(q).padStart(2, "0")}` : `${h || !frac ? h : ""}${frac}`;
}

const daysWithPractice = (sessions) => new Set((sessions || []).map((s) => s.date));

/* Days in a row with a logged session, counting back from today, or from yesterday when today has none yet (so a streak
   isn't shown as broken in the morning before you've skated). */
export function streakDays(sessions, today) {
  const days = daysWithPractice(sessions);
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(d) && n < 3660) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/* Minutes on the ice logged this calendar month. */
export function minutesThisMonth(sessions, today) {
  const month = today.slice(0, 7);
  return (sessions || []).filter((s) => s.date.slice(0, 7) === month && s.date <= today).reduce((n, s) => n + (s.minutes || 0), 0);
}

/* "45m", "1.5h", "12h". */
export function hoursWord(min) {
  if (min < 60) return `${min}m`;
  const h = min / 60;
  return h < 10 ? `${Math.round(h * 10) / 10}h` : `${Math.round(h)}h`;
}

/* Sessions logged this week, Monday to Sunday. */
export function sessionsThisWeek(sessions, today) {
  const back = (parseISODate(today).getDay() + 6) % 7;
  const monday = addDays(today, -back);
  return (sessions || []).filter((s) => s.date >= monday && s.date <= today).length;
}

/* The journal's taped target card (design/journal.html): the first jump target in tonight's plan ("land 6 of 10"), with the
   best number landed for that skill in a session this week (Monday to today). Null when the plan has no jump target. */
export function weekTarget(log, today) {
  const it = (log?.plan?.items || []).find((i) => i.target && i.target.of > 0 && i.target.landed > 0);
  if (!it) return null;
  const back = (parseISODate(today).getDay() + 6) % 7;
  const monday = addDays(today, -back);
  let best = 0;
  for (const s of log.sessions || []) {
    if (s.date < monday || s.date > today) continue;
    const e = (s.entries || []).find((x) => x.skillId === it.skillId);
    if (e?.tries?.landed > best) best = e.tries.landed;
  }
  const want = it.target.landed;
  return { skillId: it.skillId, want, of: it.target.of, best: Math.min(best, want), left: Math.max(0, want - best) };
}
