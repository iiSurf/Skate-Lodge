/* How a saved jump looks and is named wherever it's shown: Jump Lab's own tiles, Home's last jump, the trophy room and a
   friend's page (design/new-look-more-train.jpg and -jump.jpg). Pure, so it can be tested. */

import { turnsText } from "./turns.js";
import { JUMP_SKILL } from "../celebrate/stamps.js";

export const JUMPS = { waltz: "Waltz jump", "toe-loop": "Toe loop", salchow: "Salchow", loop: "Loop", flip: "Flip", lutz: "Lutz", axel: "Axel", other: "Another jump" };
export const LEVELS = { 1: "Single", 2: "Double", 3: "Triple", 4: "Quad" };
export const OUTCOMES = { landed: "Landed", "two-footed": "Two footed", "stepped-out": "Stepped out", "under-rotated": "Under rotated", popped: "Popped", fell: "Fell" };

/* "Salchow", "Double salchow". "Another jump" is named as "Other double jump", not "Double another jump" (bug hunt,
   2026-12-04). */
export function shortName({ jump, level }) {
  if (jump === "waltz") return JUMPS.waltz;
  if (jump === "other") return level > 1 ? `Other ${LEVELS[level].toLowerCase()} jump` : "Another jump";
  return level > 1 ? `${LEVELS[level]} ${JUMPS[jump].toLowerCase()}` : JUMPS[jump];
}

/* The single jumps in the order they're learned: the trophy room's shelf. */
export const SHELF = ["waltz", "salchow", "toe-loop", "loop", "flip", "lutz", "axel"];
/* That shelf for a skater's saved jumps: { jump, id, at } for the first time each was landed on film, oldest first, then the
   ones still to come as { jump }. */
export function shelfOf(jumps) {
  const first = new Map();
  for (const j of jumps) {
    const at = Date.parse(j.when || j.savedAt);
    if (j.outcome !== "landed" || !SHELF.includes(j.jump) || !Number.isFinite(at)) continue;
    if (!(first.get(j.jump)?.at <= at)) first.set(j.jump, { jump: j.jump, id: j.id, at });
  }
  return [...[...first.values()].sort((a, b) => a.at - b.at), ...SHELF.filter((k) => !first.has(k)).map((jump) => ({ jump }))];
}
/* "Today", "Yesterday", "Friday", "Dec 12", "Dec 12, 2025", by this device's own days. */
export function dayWord(at, now = new Date()) {
  const d = new Date(at), noon = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate(), 12).getTime(), n = Math.round((noon(now) - noon(d)) / 864e5);
  if (Number.isNaN(d.getTime())) return "";
  if (n === 0 || n === 1) return n ? "Yesterday" : "Today";
  if (n > 1 && n < 7) return d.toLocaleDateString(undefined, { weekday: "long" });
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(d.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) });
}

/* The skill card whose picture stands for a jump: doubles and up look like their single. */
export const cardFor = (jump) => JUMP_SKILL[jump] || JUMP_SKILL.waltz;

/* A dot beside a jump: 1 landed, 2 almost, 3 popped or fell. */
export const dotOf = (outcome) => (outcome === "landed" ? 1 : outcome === "popped" || outcome === "fell" ? 3 : 2);

/* A jump that is always the same number of turns: once it's named, that is its number, whatever was counted (the owner, 2026-12-26). */
export const KNOWN_TURNS = Object.freeze({ __proto__: null, waltz: 0.5 });
/* The one number for a jump: what it is known to be, or what Jump Lab counted, to the nearest half turn, or null when it found no jump. */
export function turnsOf(m, jump = null) {
  if (KNOWN_TURNS[jump]) return KNOWN_TURNS[jump];
  if (m?.turnsLow == null) return null;
  const n = m.turns ?? (m.turnsLow + m.turnsHigh) / 2;
  return Math.max(0.5, Math.round(n * 2) / 2);
}
export const turnWord = (n) => (n > 1 ? "turns" : "turn");
export const turnWords = (m, jump = null) => {
  const n = turnsOf(m, jump);
  return n == null ? null : `${turnsText(n)} ${turnWord(n)}`;
};
/* "1 to 1½ turns", for a clip sent to a coach: only the range comes with it, and its middle isn't what was counted. */
export function rangeWords(low, high) {
  const [a, b] = [turnsText(low), turnsText(high)];
  return `${a === b ? "" : `${a} to `}${b} ${b === "½" || b === "1" ? "turn" : "turns"}`;
}
