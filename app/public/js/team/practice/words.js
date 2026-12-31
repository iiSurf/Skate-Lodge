/* Practice hours in words (0102; design/practice-leaderboard.jpg, the owner's yes 2026-12-30). No page code, so it can be tested. */
import { dayShort, dayBrief, clock, placeInTime, minutesIn } from "../model.js";

export const OFF = { sick: "Sick", hurt: "Hurt", exams: "Exams", away: "Away", other: "Something else" };
/* The board's reasons for changing a time, as the board picks them and as the skater reads them. */
export const WHY = { left: ["They left earlier", "You left earlier."], longer: ["They skated longer", "You skated longer."], noice: ["There was no ice then", "There was no ice then."], away: ["They weren't there", "It says you weren't there."], mistake: ["It was a mistake", "It was a mistake."] };
export const ICE = { freestyle: "Freestyle", public: "Public skate", collegiate: "Collegiate", adult: "Adult skate", team: "Team practice" };
export const MEDALS = ["bronze", "silver", "gold"];
export const MEDAL = { bronze: "Bronze", silver: "Silver", gold: "Gold" };
/* What each medal takes of a goal: half, three quarters, all of it (medal_marks in the database). */
export const markOf = (goal, medal) => Math.ceil(goal * { bronze: 0.5, silver: 0.75, gold: 1 }[medal]);
export const medalPic = (term, medal) => `/img/trophies/medal-${term}-${medal}.webp`;
export function nextMedal(goal, done) {
  const m = goal > 0 && MEDALS.find((x) => done < markOf(goal, x));
  return m ? { medal: m, left: markOf(goal, m) - done } : null;
}
/* The quarter the board is looking at, the same on the leaderboard and on Goal and skaters: a goal saved for autumn opened winter's
   leaderboard, which said there was no goal (seen in Safari, 2026-12-30). club: another club starts at its own. */
const seen = { club: null, term: null };
export const seenTerm = (club) => (seen.club === club ? seen.term : null);
export const seeTerm = (club, term) => void Object.assign(seen, { club, term });
/* Once a quarter is over nobody can catch up any more: "behind an even pace" and "to go" were still said then (the sweep, 2026-12-30). */
export const isOver = (q, today) => Boolean(q) && q.ends < today;
/* The minutes someone is late by: behind an even pace while the quarter runs, all that's missing once it's over. The leaderboard counted
   someone 20 h short as "got there", because they had started too late to be behind a pace (seen in Safari, 2026-12-30). */
export const lateBy = (s, over) => (!s ? 0 : over ? Math.max(0, s.goal - s.done) : s.behind || 0);
export const paceWords = (over) => (over ? { on: "got there", behind: "fell short", list: "Fell short", late: "short" } : { on: "on pace", behind: "falling behind", list: "Falling behind", late: "behind" });
export const spanOfDays = (a, b) => (a === b ? dayBrief(a) : a.slice(0, 7) === b.slice(0, 7) ? `${dayShort(a)} to ${+b.slice(8)}` : `${dayShort(a)} to ${dayShort(b)}`);
/* "2 h 14 m", "45 m", "20 h": hours and minutes as the drawings write them. */
export const hAndM = (min) => {
  const h = Math.floor(min / 60), m = min % 60;
  return [h || !m ? `${h} h` : null, m ? `${m} m` : null].filter(Boolean).join(" ");
};
export const timeOf = (moment) => clock(placeInTime(moment).time);
/* "7:05 to 8:20 pm", with both halves when they differ. */
export const between = (a, b) => {
  const x = timeOf(a), y = timeOf(b);
  return x.slice(-2) === y.slice(-2) ? `${x.slice(0, -3)} to ${y}` : `${x} to ${y}`;
};
export const betweenTimes = (a, b) => {
  const x = clock(a), y = clock(b);
  return x.slice(-2) === y.slice(-2) ? `${x.slice(0, -3)} to ${y}` : `${x} to ${y}`;
};
/* Ice times that follow on from each other, joined: freestyle from 6:15 to 9:45 is one line, not seven. */
export function joined(slots) {
  const out = [];
  for (const s of [...(slots || [])].sort((a, b) => minutesIn(a.from) - minutesIn(b.from))) {
    const last = out.at(-1);
    if (last && last.kind === s.kind && minutesIn(s.from) <= minutesIn(last.to)) last.to = minutesIn(s.to) > minutesIn(last.to) ? s.to : last.to;
    else out.push({ ...s });
  }
  return out;
}
export const iceWords = (slots) => joined(slots).map((s) => `${ICE[s.kind] || "Ice"}, ${betweenTimes(s.from, s.to)}`).join("; ");
/* The minutes practiced in each week of a quarter, for the bars. */
export function weeksOf(times, starts, ends) {
  const day = 86400000, a = Date.parse(starts), n = Math.max(1, Math.ceil((Date.parse(ends) - a + day) / (7 * day))), out = Array(n).fill(0);
  for (const t of times) if (t.state === "yes") out[Math.min(n - 1, Math.max(0, Math.floor((Date.parse(t.day) - a) / (7 * day))))] += t.minutes;
  return out;
}
