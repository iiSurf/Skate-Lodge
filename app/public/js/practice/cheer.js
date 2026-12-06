/* The short line after saving a session: the second of the three places for the words of encouragement (the owner,
   2026-12-03: "All three places", design/journal.html). Which group fits, in this order:
   - a win: the session brought a first (a first landed jump, or a skill newly Solid);
   - a tough session: every rated skill was 1 or 2 stars;
   - coming back: the skater's last session before this one was 14 or more days earlier (gentle on purpose, so a
     December nudge never goes to someone returning);
   - December: a December session, for someone who skated in the last two weeks;
   - otherwise any day's lines.
   The pick is fixed for a session (from its id), so the line doesn't change if the page redraws. */
import { WORDS } from "../words.js";

const DAY = 86400000;
const daysBetween = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / DAY);

function pick(lines, seed) {
  let h = 0;
  for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return lines[h % lines.length];
}

export function cheerGroup(session, before = [], firsts = []) {
  if (firsts.length) return "win";
  const rated = (session.entries || []).filter((e) => e.stars > 0);
  if (rated.length && rated.every((e) => e.stars <= 2)) return "tough";
  const earlier = before.map((s) => s.date).filter((d) => d && d < session.date).sort();
  const last = earlier[earlier.length - 1];
  if (last && daysBetween(last, session.date) >= 14) return "back";
  if (session.date.slice(5, 7) === "12" && last) return "december";
  return "any";
}

export function cheerFor(session, before = [], firsts = []) {
  const group = cheerGroup(session, before, firsts);
  return { group, line: pick(WORDS[group].lines, session.id || session.date) };
}
