/* The season sheet (ROADMAP, Decided, the kiss and cry: "A longer sheet at the end of each week and each season. Each
   skater picks the month their season starts, July by default", the owner, 2026-12-13). Pure, with no page or storage
   in it, so it can be tested: which season a day is in, and the season's totals from the skater's own records. */

import { totalTries, firstSavedAt } from "../practice/log.js";
import { oneOf } from "../celebrate/stamps.js";

/* The month a season starts: 1 (January) to 12 (December). Kept on the phone under SEASON_KEY and in the account
   (phone_settings.season_month, 0041). None means July. */
export const SEASON_KEY = "skatelodge.season.v1";
/* The season whose sheet this phone has already shown by itself (its first day). Only a note on this phone. */
export const SEEN_KEY = "skatelodge.season.seen.v1";
export const DEFAULT_MONTH = 7;
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/* A whole number from 1 to 12, or null. */
export function cleanMonth(v) {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d{1,2}$/.test(v.trim()) ? Number(v.trim()) : NaN;
  return Number.isInteger(n) && n >= 1 && n <= 12 ? n : null;
}
export const monthOrDefault = (v) => cleanMonth(v) ?? DEFAULT_MONTH;

/* ---------- days ---------- */

const pad = (n) => String(n).padStart(2, "0");
const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
/* A calendar day as a UTC date, so no clock change or time zone moves it. */
const utc = (day) => new Date(`${day}T00:00:00Z`);
const iso = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export function addDays(day, n) {
  const d = utc(day);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
}
/* The Monday of a day's week. */
export function weekOf(day) {
  const d = utc(day);
  return addDays(day, -((d.getUTCDay() + 6) % 7));
}

/* ---------- seasons ---------- */

/* The season a day is in, for a season starting in month m: its first and last day, and its name. A July season that
   starts in 2025 is "2025 to 2026", from July 1, 2025 to June 30, 2026; a January season is just "2026". The last day is the
   day before the next season's first, so February's 28th or 29th comes out right. */
export function seasonOf(day, month = DEFAULT_MONTH) {
  const m = monthOrDefault(month);
  const y = Number(day.slice(0, 4)), dm = Number(day.slice(5, 7));
  const year = dm >= m ? y : y - 1;
  const start = `${year}-${pad(m)}-01`;
  const next = `${year + 1}-${pad(m)}-01`;
  return {
    start, end: addDays(next, -1), month: m, year,
    name: m === 1 ? String(year) : `${year} to ${year + 1}`,
    span: `${MONTHS[m - 1]} ${year} to ${MONTHS[(m + 10) % 12]} ${m === 1 ? year : year + 1}`,
  };
}
/* The season before the one a day is in. */
export const seasonBefore = (day, month) => seasonOf(addDays(seasonOf(day, month).start, -1), month);

/* Every season with a session in it, newest first, from the one today is in. */
export function seasonsWithSessions(sessions, month, today) {
  const out = new Map();
  for (const s of sessions) {
    if (!isDay(s?.date) || s.date > today) continue;
    const se = seasonOf(s.date, month);
    if (!out.has(se.start)) out.set(se.start, se);
  }
  return [...out.values()].sort((a, b) => (a.start < b.start ? 1 : -1));
}

/* The season whose sheet should open by itself on Home or Practice: the one just finished, once, when it has a
   session in it. seen: the first day of the season last shown on this phone. */
export function dueSeason(sessions, month, today, seen) {
  const prev = seasonBefore(today, month);
  if (seen === prev.start) return null;
  return sessions.some((s) => s.date >= prev.start && s.date <= prev.end) ? prev : null;
}

/* ---------- the totals ---------- */

const skated = (a, b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : firstSavedAt(a) < firstSavedAt(b) ? -1 : firstSavedAt(a) > firstSavedAt(b) ? 1 : 0);

/* The longest run of weeks in a row, from a list of Mondays. */
export function longestRun(mondays) {
  const set = [...new Set(mondays.filter(isDay))].sort();
  let best = 0, run = 0, last = null;
  for (const w of set) {
    run = last && addDays(last, 7) === w ? run + 1 : 1;
    best = Math.max(best, run);
    last = w;
  }
  return best;
}

/* A season's totals from the skater's own log (cleanLog().sessions) and programs (with their runs, [[day, clean,
   mostly, stopped]]). Up to today when the season isn't over. A skill is rated up when a session in the season gives
   it more stars than every earlier rating of it (as the kiss and cry's personal best); a jump is first landed when a
   session in the season lands it and no earlier one did. */
export function seasonTotals(season, { sessions = [], programs = [], today = season.end } = {}) {
  const to = today < season.end ? today : season.end;
  const all = [...sessions].filter((s) => isDay(s?.date)).sort(skated);
  const these = all.filter((s) => s.date >= season.start && s.date <= to);
  const rinks = new Map();
  for (const s of these) if (s.rink?.name) rinks.set(s.rink.name, (rinks.get(s.rink.name) || 0) + 1);
  const top = [...rinks].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];

  const stars = new Map(), landedBefore = new Set(), tried = new Map();
  const ratedUp = new Map(), firsts = [];
  let longest = null;
  for (const s of all) {
    if (s.date > to) break;
    const inSeason = s.date >= season.start, now = new Set(); // the same jump from two programs is one session of it
    for (const e of s.entries || []) {
      const t = totalTries(e.tries), jump = oneOf(e.skillId); // a waltz jump is one jump in every program (2026-12-26)
      if (t > 0 && !now.has(jump)) tried.set(jump, (tried.get(jump) || 0) + 1);
      if (t > 0) now.add(jump);
      if (inSeason && (e.tries?.landed || 0) > 0 && !landedBefore.has(jump)) {
        firsts.push({ skillId: e.skillId, date: s.date, rink: s.rink?.name || "", after: tried.get(jump), landed: e.tries.landed });
      }
      if ((e.tries?.landed || 0) > 0) landedBefore.add(jump);
      if (e.stars > 0) {
        const before = stars.get(e.skillId) || 0;
        if (inSeason && before > 0 && e.stars > before) ratedUp.set(e.skillId, { skillId: e.skillId, from: ratedUp.get(e.skillId)?.from ?? before, to: e.stars, date: s.date, rink: s.rink?.name || "" });
        stars.set(e.skillId, Math.max(before, e.stars));
      }
    }
    if (inSeason && s.minutes > 0 && (!longest || s.minutes > longest.minutes)) longest = { minutes: s.minutes, date: s.date, rink: s.rink?.name || "" };
  }

  const runs = { clean: 0, all: 0 };
  for (const p of programs) {
    for (const r of Array.isArray(p?.runs) ? p.runs : []) {
      if (!isDay(r?.[0]) || r[0] < season.start || r[0] > to) continue;
      runs.clean += Math.max(0, r[1] || 0);
      runs.all += Math.max(0, r[1] || 0) + Math.max(0, r[2] || 0) + Math.max(0, r[3] || 0);
    }
  }

  return {
    sessions: these.length,
    minutes: these.reduce((n, s) => n + (s.minutes || 0), 0),
    rinks: rinks.size,
    topRink: top ? { name: top[0], count: top[1] } : null,
    ratedUp: [...ratedUp.values()],
    firsts,
    runs,
    weeks: longestRun(these.map((s) => weekOf(s.date))),
    longest,
    over: today > season.end,
  };
}

/* The season's best moment, picked as the week sheet's drawing does (design/kiss-and-cry.html, "Best moment: first
   landed salchow"): the latest first landed jump; else the latest skill rated up to Solid or more; else the biggest
   rating up; else the longest session. Null for a season with nothing in it. */
export function bestMoment(t) {
  const last = (list) => list[list.length - 1];
  if (t.firsts.length) {
    const f = last(t.firsts);
    return { kind: "first", skillId: f.skillId, date: f.date, rink: f.rink, after: f.after };
  }
  const solid = t.ratedUp.filter((r) => r.to >= 4).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (solid.length) {
    const r = last(solid);
    return { kind: "rated", skillId: r.skillId, date: r.date, rink: r.rink, stars: r.to };
  }
  if (t.ratedUp.length) {
    const r = [...t.ratedUp].sort((a, b) => b.to - b.from - (a.to - a.from) || (a.date < b.date ? 1 : -1))[0];
    return { kind: "rated", skillId: r.skillId, date: r.date, rink: r.rink, stars: r.to };
  }
  if (t.longest) return { kind: "longest", date: t.longest.date, rink: t.longest.rink, minutes: t.longest.minutes };
  return null;
}

/* "1h 25m", "45m", "130h". */
export function hours(min) {
  const m = Math.max(0, Math.round(min || 0));
  if (m >= 6000) return `${Math.round(m / 60)}h`;
  return m >= 60 ? `${Math.floor(m / 60)}h ${pad(m % 60)}m` : `${m}m`;
}
/* "Tuesday 14 October". */
export const longDay = (day) => utc(day).toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/* The best moment in words: "First landed Salchow" and "Tuesday 14 October at Frosty Pond, after 9 sessions trying
   it." The week sheet names only the weekday ("Tuesday at Frosty Pond"), as drawn. */
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
export const weekday = (day) => utc(day).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
export function momentWords(m, skillName = (id) => id, dayName = longDay) {
  if (!m) return null;
  const where = [dayName(m.date), m.rink ? `at ${m.rink}` : ""].filter(Boolean).join(" ");
  if (m.kind === "first") return { title: `First landed ${skillName(m.skillId)}`, sub: m.after > 1 ? `${where}, after ${many(m.after, "session")} trying it.` : `${where}.` };
  if (m.kind === "rated") return { title: `${skillName(m.skillId)} rated ${"★".repeat(m.stars)}`, sub: `${where}.` };
  return { title: `Your longest session: ${hours(m.minutes)}`, sub: `${where}.` };
}
