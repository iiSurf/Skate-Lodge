/* What a skater said they'd work on in a week (the weekly report card; the owner, 2026-12-22): up to 5 skills from the
   lists for each week, by its Monday. Choices only, never typed. Kept on this phone and in the skater's account
   (account/records.js, 0050); nobody else can read it. Pure, so it can be tested. */

export const WEEK_PICKS_KEY = "skatelodge.weekpicks.v1";
export const MAX_PICKS = 5;
const MAX_WEEKS = 160;
const SKILL = /^[a-z0-9.-]{1,120}$/;

const isMonday = (v) => {
  if (typeof v !== "string" || !/^2\d{3}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v && d.getUTCDay() === 1;
};

/* Read back from the phone or brought down from the account: anything unexpected is dropped, newest weeks kept. */
export function cleanWeekPicks(raw) {
  const out = new Map();
  for (const w of Array.isArray(raw?.weeks) ? raw.weeks : []) {
    if (!w || !isMonday(w.week) || out.has(w.week)) continue;
    const skills = [...new Set((Array.isArray(w.skills) ? w.skills : []).filter((s) => typeof s === "string" && SKILL.test(s)))].slice(0, MAX_PICKS);
    if (skills.length) out.set(w.week, { week: w.week, skills });
  }
  return { weeks: [...out.values()].sort((a, b) => (a.week < b.week ? 1 : -1)).slice(0, MAX_WEEKS) };
}

export const picksFor = (picks, week) => picks.weeks.find((w) => w.week === week)?.skills || [];
/* The same record with one week's picks replaced (none takes the week away). */
export const withPicks = (picks, week, skills) => cleanWeekPicks({ weeks: [{ week, skills }, ...picks.weeks.filter((w) => w.week !== week)] });

/* Two copies with neither known to be the later one: every week from both, this phone's where both have it. */
export const mergeWeekPicks = (mine, theirs) => cleanWeekPicks({ weeks: [...mine.weeks, ...theirs.weeks] });
export const weekPicksRow = (v) => ({ weeks: v.weeks });
export const weekPicksFromRow = (r) => cleanWeekPicks({ weeks: r.weeks });
