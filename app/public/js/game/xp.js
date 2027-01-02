/* What the kiss and cry shows from the phone's own log (the numbers a skater can see straight away), and the level
   arithmetic. XP itself is never worked out here: it comes from the database (my_progress), which replays the skater's
   own synced rows by the rules the owner approved (ROADMAP.md, Decided, 2026-11-29). */

import { totalTries, targetMet, firstSavedAt } from "../practice/log.js";
import { levelCost } from "./rewards.js";

/* Level n to n + 1 costs 100 + 50 x (n - 1), and 1,300 at most, the same as the database. */
export { levelCost };
export function levelFrom(total) {
  let level = 1, rest = Math.max(0, Math.floor(total || 0));
  while (rest >= levelCost(level)) {
    rest -= levelCost(level);
    level += 1;
  }
  return { level, into: rest, need: levelCost(level) };
}

/* The lines of the scoreboard for one saved session, from the phone's log. history is the log's other sessions. */
export function sessionNumbers(session, history = []) {
  const entries = session.entries || [];
  const practiced = entries.filter((e) => totalTries(e.tries) > 0 || e.stars > 0).length;
  const jumps = entries.filter((e) => totalTries(e.tries) > 0);
  const landed = jumps.reduce((n, e) => n + (e.tries.landed || 0), 0), tries = jumps.reduce((n, e) => n + totalTries(e.tries), 0);
  const withTarget = entries.map(targetMet).filter((m) => m !== null);
  /* A personal best: more stars than ever before on that skill (the first rating isn't a best). "Before" is by the day
     skated, as in the database: a session logged late for an earlier day is measured against the days before it, not
     the ones after (bug hunt, 2026-12-04). */
  const later = (s) => s.date > session.date || (s.date === session.date && firstSavedAt(s) > firstSavedAt(session));
  const earlier = history.filter((s) => !later(s));
  let pb = null;
  for (const e of entries) {
    if (!(e.stars > 0)) continue;
    const before = Math.max(0, ...earlier.flatMap((s) => (s.entries || []).filter((x) => x.skillId === e.skillId).map((x) => x.stars || 0)));
    if (before > 0 && e.stars > before && (!pb || e.stars > pb.stars)) pb = { skillId: e.skillId, stars: e.stars };
  }
  return { minutes: Math.max(0, session.minutes || 0), practiced, landed, tries, met: withTarget.filter(Boolean).length, targets: withTarget.length, pb, empty: !(session.minutes > 0) && !entries.length && !String(session.note || "").trim() };
}

/* The XP breakdown for the scoreboard, from the database's parts for that session. */
export function breakdown(parts) {
  if (!parts) return [];
  const p = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const rows = [["Session", 20]];
  if (parts.minutes > 0) rows.push([`${parts.minutes} min on the ice`, parts.minutes]);
  if (parts.practiced > 0) rows.push([p(parts.practiced, "skill", "skills"), 5 * parts.practiced]);
  if (parts.targets > 0) rows.push([p(parts.targets, "target met", "targets met"), 10 * parts.targets]);
  if (parts.pbs > 0) rows.push([p(parts.pbs, "personal best", "personal bests"), 10 * parts.pbs]);
  if (parts.solids > 0) rows.push([`${p(parts.solids, "skill", "skills")} now Solid`, 25 * parts.solids]);
  if (parts.firsts > 0) rows.push([p(parts.firsts, "first landing", "first landings"), 50 * parts.firsts]);
  return rows;
}

/* Added after the check-in bonus, so it's shown on its own line below it. */
export function afterBonus(parts) {
  return parts?.reported ? [["Session report", 5]] : [];
}

/* "Saturday at Cedar Ice Arena" for a session of the last seven days, "December 12 at Cedar Ice Arena" for an older one. */
export function whenWhere(date, rink, today) {
  const at = (d) => Date.parse(`${d}T12:00:00Z`), ago = Math.round((at(today) - at(date)) / 864e5), other = date.slice(0, 4) !== today.slice(0, 4);
  const day = new Date(at(date)).toLocaleDateString("en-US", { timeZone: "UTC", ...(ago >= 0 && ago < 7 ? { weekday: "long" } : { month: "long", day: "numeric", ...(other && { year: "numeric" }) }) });
  return rink ? `${day} at ${rink}` : day;
}
