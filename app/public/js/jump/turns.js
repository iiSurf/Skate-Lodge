/* Counting a jump's turns from the body points, the same way as the Jump Lab test (spikes/jump-lab/check.mjs).

   How: seen from the side, the shoulders look wide, then narrow, then wide the other way round as the body turns. Each time
   the shoulder line passes "edge on" is half a turn. The jump is the stretch where the feet are together and the legs long
   (in the air), and the half turns inside it are counted, plus the part turns before the first and after the last.

   Being tested: on nine clips with a known answer, 3 were within half a turn, the average miss was 0.65 of a turn, and six
   of nine counted too few. So the answer is shown as a range that leans high, and never as a verdict. */

export const L_SH = 11, R_SH = 12, L_HIP = 23, R_HIP = 24, L_ANK = 27, R_ANK = 28;

/* One row per frame where a body was found: the shoulder width (signed, in torso lengths), how far apart the feet are,
   how long the legs look, and how tall the skater is in the picture (nose to lowest foot, 0 to 1). */
export function rowsFrom(frames, aspect) {
  const rows = [];
  for (const f of frames) {
    if (!f || !f.p) continue;
    const p = f.p, mid = (a, b, k) => (p[a][k] + p[b][k]) / 2;
    const torso = Math.hypot(mid(L_SH, R_SH, 0) - mid(L_HIP, R_HIP, 0), (mid(L_SH, R_SH, 1) - mid(L_HIP, R_HIP, 1)) * aspect);
    if (!(torso > 0.005)) continue;
    rows.push({
      i: f.i,
      shW: (p[R_SH][0] - p[L_SH][0]) / torso,
      feetApart: Math.hypot(p[L_ANK][0] - p[R_ANK][0], (p[L_ANK][1] - p[R_ANK][1]) * aspect) / torso,
      legLen: ((Math.max(p[L_ANK][1], p[R_ANK][1]) - mid(L_HIP, R_HIP, 1)) * aspect) / torso,
      size: Math.max(p[L_ANK][1], p[R_ANK][1]) - p[0][1],
    });
  }
  return rows;
}

/* The frames (with a fraction) where the shoulder line passed edge on, counted only once it has gone clearly to the other
   side, so a wobble near edge on is not counted twice. */
export function halfTurns(rows) {
  const cross = [];
  let side = 0, lastK = -1;
  for (let k = 0; k < rows.length; k++) {
    const s = rows[k].shW > 0.2 ? 1 : rows[k].shW < -0.2 ? -1 : 0;
    if (!s) continue;
    if (side && s !== side) {
      for (let j = lastK + 1; j <= k; j++) {
        const a = rows[j - 1], b = rows[j];
        if (a.shW * b.shW <= 0 && a.shW !== b.shW) {
          cross.push(a.i + (a.shW / (a.shW - b.shW)) * (b.i - a.i));
          break;
        }
      }
    }
    side = s;
    lastK = k;
  }
  return cross;
}

/* Stretches of frames that look like the air: feet together, legs long. Gaps of up to two frames are joined. */
export function airRuns(rows) {
  const runs = [];
  for (const r of rows) {
    if (!(r.feetApart < 0.7 && r.legLen > 1.25)) continue;
    const last = runs[runs.length - 1];
    if (last && r.i - last[1] <= 2) last[1] = r.i;
    else runs.push([r.i, r.i]);
  }
  return runs;
}

const half = (x) => Math.round(x * 2) / 2;

/* The jump in a tracked clip: the air stretch with the most half turns in it. Returns null when no jump is found. */
export function countJump(frames, { w, h, fps }) {
  const rows = rowsFrom(frames, h / w);
  if (rows.length < 10) return null;
  const cross = halfTurns(rows);
  let best = null;
  for (const [a, b] of airRuns(rows)) {
    const inAir = cross.filter((c) => c >= a && c <= b);
    if (!best || inAir.length > best.inAir.length) best = { a, b, inAir };
  }
  if (!best || best.inAir.length < 2) return null;
  const { a, b, inAir } = best;
  const gaps = inAir.slice(1).map((c, k) => c - inAir[k]);
  const whole = (inAir.length - 1) / 2;
  const turns = whole + (inAir[0] - a) / gaps[0] / 2 + (b - inAir[inAir.length - 1]) / gaps[gaps.length - 1] / 2;
  const span = (inAir[inAir.length - 1] - inAir[0]) / fps;
  /* The tests counted too few more often than too many, so the range reaches further up than down. */
  const low = Math.max(0.5, half(turns - 0.25)), high = Math.max(low + 0.5, half(turns + 0.75));
  return { turns, low, high, halfTurns: inAir.length, from: a, to: b, turnsPerSecond: span > 0 ? whole / span : null };
}

/* How tall the skater is in the picture, as a share of its height, at the middle of the clip's frames. */
export function skaterShare(frames, { w, h }) {
  const sizes = rowsFrom(frames, h / w).map((r) => r.size).sort((x, y) => x - y);
  return sizes.length ? sizes[Math.floor(sizes.length / 2)] : null;
}

/* 2.5 becomes "2½", 3 stays "3". */
export function turnsText(n) {
  const whole = Math.floor(n), part = n - whole;
  if (part < 0.25) return String(whole);
  return whole === 0 ? "½" : `${whole}½`;
}
