/* How a saved jump looks and is named wherever it's shown: Jump Lab's own tiles, Home's last jump, the trophy room and a
   friend's page (design/new-look-more-train.jpg and -jump.jpg). Pure, so it can be tested. */

import { turnsText } from "./turns.js";
import { JUMP_SKILL } from "../celebrate/stamps.js";

export const JUMPS = { waltz: "Waltz jump", "toe-loop": "Toe loop", salchow: "Salchow", loop: "Loop", flip: "Flip", lutz: "Lutz", axel: "Axel", other: "Another jump" };
export const LEVELS = { 1: "Single", 2: "Double", 3: "Triple", 4: "Quad" };
export const OUTCOMES = { landed: "Landed", "two-footed": "Two-footed", "stepped-out": "Stepped out", "under-rotated": "Under-rotated", popped: "Popped", fell: "Fell" };

/* "Salchow", "Double salchow". "Another jump" is named as "Other double jump", not "Double another jump" (bug hunt,
   2026-12-04). */
export function shortName({ jump, level }) {
  if (jump === "waltz") return JUMPS.waltz;
  if (jump === "other") return level > 1 ? `Other ${LEVELS[level].toLowerCase()} jump` : "Another jump";
  return level > 1 ? `${LEVELS[level]} ${JUMPS[jump].toLowerCase()}` : JUMPS[jump];
}

/* The skill card whose picture stands for a jump: doubles and up look like their single. */
export const cardFor = (jump) => JUMP_SKILL[jump] || JUMP_SKILL.waltz;

/* A dot beside a jump: 1 landed, 2 almost, 3 popped or fell. */
export const dotOf = (outcome) => (outcome === "landed" ? 1 : outcome === "popped" || outcome === "fell" ? 3 : 2);

/* The one number for a jump: what Jump Lab counted, to the nearest half turn, or null when it found no jump. */
export function turnsOf(m) {
  if (m?.turnsLow == null) return null;
  const n = m.turns ?? (m.turnsLow + m.turnsHigh) / 2;
  return Math.max(0.5, Math.round(n * 2) / 2);
}
export const turnWord = (n) => (n > 1 ? "turns" : "turn");
export const turnWords = (m) => {
  const n = turnsOf(m);
  return n == null ? null : `${turnsText(n)} ${turnWord(n)}`;
};
