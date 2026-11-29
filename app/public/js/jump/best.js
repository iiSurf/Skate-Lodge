/* Picking your best saved jump of each kind, for the ghost. Pure, so it can be tested. */

/* Your best of each jump and level: a landed one first; then one whose count was clear and closest to what you tried;
   then the newest. */
export function bestOfEach(jumps) {
  const best = new Map();
  const rank = (j) => [j.outcome === "landed" ? 0 : 1, j.measured?.clear ? 0 : 1, j.measured?.turns != null ? Math.abs(j.measured.turns - j.tried) : 9];
  for (const j of jumps) {
    if (!j.points?.frames?.some(Boolean)) continue;
    const key = `${j.jump}-${j.level}`, cur = best.get(key);
    const a = rank(j), b = cur && rank(cur);
    const better = !cur || a[0] < b[0] || (a[0] === b[0] && (a[1] < b[1] || (a[1] === b[1] && (a[2] < b[2] || (a[2] === b[2] && j.savedAt > cur.savedAt)))));
    if (better) best.set(key, j);
  }
  return [...best.values()];
}
