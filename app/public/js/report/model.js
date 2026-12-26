/* The weekly report card (the owner, 2026-12-22: "Weekly progress report card of session, times, what was worked on, and
   what the skater wants to work on next or continuing to work on that still needs improvement"; the drawing
   design/last-notes.html, approved the same day). Pure, with no page or storage in it: one week's sessions, each skill
   worked on beside the time before, what still needs work, and how last week's picks went. Everything comes from the
   skater's own log, ratings and targets. It never grades: it only says what they wrote down. */

import { addDays, weekOf } from "../season/model.js";
import { totalTries, targetMet, targetText, firstSavedAt } from "../practice/log.js";
import { picksFor } from "./picks.js";

const order = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.startedAt || firstSavedAt(a)) < (b.startedAt || firstSavedAt(b)) ? -1 : 1);
const worked = (e) => totalTries(e.tries) > 0 || e.stars > 0;

/* One skill over some sessions: tries and landings together, the last rating, and the last target with how it went: met once
   any of these sessions met that same target, with the most landed while it was the target (the sweep, 2026-12-25). */
function gather(sessions) {
  const by = new Map();
  for (const s of sessions) {
    for (const e of s.entries || []) {
      if (!worked(e)) continue;
      const k = by.get(e.skillId) || { skillId: e.skillId, landed: 0, tries: 0, stars: 0, target: null, met: null, lastMet: null, best: 0, of: 0, sessions: 0 };
      const n = totalTries(e.tries);
      k.tries += n;
      k.landed += e.tries?.landed || 0;
      if (e.stars) k.stars = e.stars;
      if (e.target) {
        if (targetText(e.target) !== targetText(k.target)) (k.met = k.lastMet = null), (k.best = k.of = 0);
        k.target = e.target;
        const met = targetMet(e), landed = e.tries?.landed || 0;
        k.met = k.met || (met ?? k.met);
        k.lastMet = met ?? k.lastMet;
        if (landed > k.best || (landed === k.best && n < k.of) || !k.of) (k.best = landed), (k.of = n);
      }
      k.sessions++;
      by.set(e.skillId, k);
    }
  }
  return by;
}

const rate = (k) => (k.tries ? k.landed / k.tries : 0);

/* week: { start, end } (season/week.js weekFrom); sessions: cleanLog().sessions; picks: cleanWeekPicks(). */
export function reportCard(week, { sessions = [], picks = { weeks: [] }, today = week.end } = {}) {
  const to = today < week.end ? today : week.end;
  const all = sessions.filter((s) => s.date <= to).sort(order);
  const these = all.filter((s) => s.date >= week.start);
  const now = gather(these);
  /* Each earlier week with a skill in it, newest first, so "the time before" is a whole week too. */
  const weeks = new Map();
  for (const s of all) {
    if (s.date >= week.start) continue;
    const w = weekOf(s.date);
    weeks.set(w, [...(weeks.get(w) || []), s]);
  }
  const past = [...weeks].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([w, list]) => ({ week: w, skills: gather(list) }));

  const skills = [...now.values()].map((k) => {
    const before = past.find((p) => p.skills.has(k.skillId))?.skills.get(k.skillId) || null;
    /* Up only when it is: a higher rating, or a bigger share landed. Down is never pointed at. */
    const up = !before ? null
      : k.stars && before.stars && k.stars > before.stars ? { from: "★".repeat(before.stars), words: `up from ${before.stars} ${before.stars === 1 ? "star" : "stars"}` }
        : k.tries && before.tries && rate(k) > rate(before) ? { from: `${before.landed} of ${before.tries}`, words: `up from ${before.landed} of ${before.tries}` } : null;
    return { ...k, first: !before, up };
  }).sort((a, b) => b.sessions - a.sessions || b.tries - a.tries || (a.skillId < b.skillId ? -1 : 1));

  /* Still needs work: a target not met yet, or a last rating of 1 or 2 stars. The reason is the skater's own numbers. */
  const needs = [];
  for (const k of skills) {
    if (k.target && k.met === false) {
      needs.push({ skillId: k.skillId, why: "of" in k.target ? `target ${targetText(k.target)}, best ${k.best}${k.best >= k.target.landed ? ` of ${k.of}` : ""}` : `target ${targetText(k.target)}` });
    } else if (k.stars > 0 && k.stars <= 2 && k.lastMet !== true) {
      let n = 1;
      for (let w = addDays(week.start, -7); ; w = addDays(w, -7)) {
        const s = past.find((p) => p.week === w)?.skills.get(k.skillId)?.stars;
        if (!s || s > 2) break;
        n++;
      }
      const word = k.stars === 1 ? "just trying" : "rough";
      needs.push({ skillId: k.skillId, why: n > 1 ? `${word}, ${n} weeks in a row` : `${word} this week` });
    }
  }

  const next = addDays(week.start, 7);
  return {
    sessions: these,
    count: these.length,
    minutes: these.reduce((n, s) => n + (s.minutes || 0), 0),
    skills,
    needs,
    next: { week: next, picked: picksFor(picks, next) },
    /* What was picked for this week, and whether it came up. */
    said: picksFor(picks, week.start).map((skillId) => ({ skillId, done: now.has(skillId) })),
    soFar: today >= week.start && today <= week.end,
  };
}

/* The skills to offer for next week: what still needs work first, then the rest worked on, up to 6. */
export const keepOptions = (card) => [...new Set([...card.needs, ...card.skills].map((k) => k.skillId))].slice(0, 6);
