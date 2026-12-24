/* Picking your best saved jump of each kind, for the ghost. Pure, so it can be tested. */

/* The level a saved jump counts under. A waltz jump has no single or double, so it is one jump whatever the level picker
   was left on, including jumps already saved under another level (second look, 2026-12-05). */
export const NO_LEVELS = new Set(["waltz"]);
export const levelOf = (jump, level) => (NO_LEVELS.has(jump) ? 1 : level);
export const sameJump = (a, b) => a.jump === b.jump && levelOf(a.jump, a.level) === levelOf(b.jump, b.level);

/* In how many frames a body was found: a head has only the number, a whole jump has its points (jump/history.js). */
export const bodiesIn = (j) => j.bodyFrames ?? (j.points?.frames?.filter((f) => f?.length).length || 0);

/* How good a jump is, smallest first: landed, then counted clearly, then how close to what was tried. */
const rank = (j) => [j.outcome === "landed" ? 0 : 1, j.measured?.clear ? 0 : 1, j.measured?.turns != null ? Math.abs(j.measured.turns - j.tried) : 9];
const order = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
/* Whether a jump beats every one of the others outright: "Your best yet". */
export const betterThan = (j, others) => others.every((o) => order(rank(j), rank(o)) < 0);

/* Your best of each jump and level: a landed one first; then one whose count was clear and closest to what you tried;
   then the newest. */
export function bestOfEach(jumps) {
  const best = new Map();
  for (const j of jumps) {
    if (!bodiesIn(j)) continue;
    const key = `${j.jump}-${levelOf(j.jump, j.level)}`, cur = best.get(key);
    const by = cur ? order(rank(j), rank(cur)) : -1;
    if (by < 0 || (by === 0 && j.savedAt > cur.savedAt)) best.set(key, j);
  }
  return [...best.values()];
}
