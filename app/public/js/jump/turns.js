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
/* The tests counted too few more often than too many, so the range reaches further up than down. */
const range = (turns) => {
  const low = Math.max(0.5, half(turns - 0.25));
  return { low, high: Math.max(low + 0.5, half(turns + 0.75)) };
};

/* Way 1, the Jump Lab test's: the air stretch (feet together, legs long) with the most half turns in it. Stretches of a
   second or less are looked at first, so a spin or a glide later in the window (longer, with more half turns) can't push a
   clear jump aside (bug hunt, 2026-12-04); only when none of them holds two half turns are the longer ones looked at. */
function byAir(rows, cross, fps) {
  const runs = airRuns(rows);
  return mostTurning(runs.filter(([a, b]) => (b - a) / fps <= 1.0), cross, fps) || mostTurning(runs, cross, fps);
}

function mostTurning(runs, cross, fps) {
  let best = null;
  for (const [a, b] of runs) {
    const inAir = cross.filter((c) => c >= a && c <= b);
    if (!best || inAir.length > best.inAir.length) best = { a, b, inAir };
  }
  if (!best || best.inAir.length < 2) return null;
  const { a, b, inAir } = best;
  const gaps = inAir.slice(1).map((c, k) => c - inAir[k]);
  const whole = (inAir.length - 1) / 2;
  /* Before the first edge on and after the last, the body turns only a part turn. In theory under a half turn (more, and
     another edge on would be seen), but on real clips the tracker misses edge ons near takeoff and landing: on the 17
     known and stands jumps, an end reached 0.91 of a turn, and capping at a half turn made the triple Axel read 3 and the
     GPF one 2½. So each end adds at most one turn: standing still with the feet together before takeoff (nearly two
     "turns" before) no longer counts as turning (sweep, 2026-12-13; checked on the real clips the same day). */
  const END = 1;
  const turns = whole + Math.min(END, (inAir[0] - a) / gaps[0] / 2) + Math.min(END, (b - inAir[inAir.length - 1]) / gaps[gaps.length - 1] / 2);
  const span = (inAir[inAir.length - 1] - inAir[0]) / fps;
  return { turns, halfTurns: inAir.length, from: a, to: b, turnsPerSecond: span > 0 ? whole / span : null };
}

/* Way 2, for when the air can't be seen clearly (a small skater, a camera above): the burst of fastest turning. Half turns
   that follow each other within a quarter of a second, lasting under a second (longer is a spin or footwork). The air is
   taken as the burst, stretched through nearby air-like frames, adding at most a quarter turn at each end. */
function byBurst(rows, cross, fps) {
  const maxGap = Math.round(fps * 0.25), bursts = [];
  for (const c of cross) {
    const b = bursts[bursts.length - 1];
    if (b && c - b[b.length - 1] <= maxGap) b.push(c);
    else bursts.push([c]);
  }
  const byI = new Map(rows.map((r) => [r.i, r]));
  const airLike = (i) => {
    const r = byI.get(i);
    return r && r.feetApart < 0.8 && r.legLen > 1.1;
  };
  let best = null;
  for (const b of bursts) {
    if (b.length < 2 || (b[b.length - 1] - b[0]) / fps > 1.0) continue;
    let together = 0, n = 0;
    for (let i = Math.round(b[0]); i <= Math.round(b[b.length - 1]); i++) {
      const r = byI.get(i);
      if (r) (n++, r.feetApart < 0.8 && together++);
    }
    const score = b.length + (n ? (2 * together) / n : 0);
    if (!best || score > best.score) best = { b, score };
  }
  if (!best) return null;
  const { b } = best, gaps = b.slice(1).map((c, k) => c - b[k]), gap = gaps.reduce((x, y) => x + y, 0) / gaps.length;
  const reach = Math.round(fps / 3);
  let a = Math.floor(b[0]), z = Math.ceil(b[b.length - 1]);
  for (let k = 0; k < reach && airLike(a - 1); k++) a--;
  for (let k = 0; k < reach && airLike(z + 1); k++) z++;
  const whole = (b.length - 1) / 2;
  const turns = whole + Math.min(0.25, (b[0] - a) / gap / 2) + Math.min(0.25, (z - b[b.length - 1]) / gap / 2);
  const span = (b[b.length - 1] - b[0]) / fps;
  return { turns, halfTurns: b.length, from: a, to: z, turnsPerSecond: span > 0 ? whole / span : null };
}

/* The jump in a tracked clip, or null. `clear` is true when the air was seen around the fast turning (way 1, which the
   known answers back up at 60 frames a second); false when only the turning was (way 2), so the takeoff and landing are a
   guess and the numbers are rough. Chosen 2026-11-29 against 13 jumps with a known answer: way 1 alone found 6 within half
   a turn, way 2 alone 8, but way 2 alone did worse at 60 frames a second (1 of 4 against 3 of 4), so way 2 only fills in when way 1 finds no
   believable air. `seen` says which it was, so the page can say what was seen: "air" (clear), "turning" (way 2), or
   "long-air" (no fast turning at all, only a stretch of more than a second that looked like the air: maybe a spin or a
   glide), since the page's words for a rough count were true only of way 2 (bug hunt, 2026-12-04). */
/* Faster than any skater turns in the air (the quickest jumps are about six turns a second). Half turns this close together
   are the tracker swapping the left and right shoulders from frame to frame, not turning (sweep, 2026-12-13). */
export const MAX_TURNS_PER_SECOND = 10;
const believable = (pick) => pick && !(pick.turnsPerSecond > MAX_TURNS_PER_SECOND) ? pick : null;

export function countJump(frames, { w, h, fps }) {
  const rows = rowsFrom(frames, h / w);
  if (rows.length < 10) return null;
  const cross = halfTurns(rows);
  const air = believable(byAir(rows, cross, fps));
  let pick = null, clear = false, seen = null;
  /* An air stretch no longer than a second is believable, wherever it is. Longer is a glide misread as air. */
  if (air && (air.to - air.from) / fps <= 1.0) (pick = air), (clear = true), (seen = "air");
  else if ((pick = believable(byBurst(rows, cross, fps)))) seen = "turning";
  else if ((pick = air)) seen = "long-air"; // a long "air" with no fast turning anywhere: kept, but marked rough
  if (!pick) return null;
  return { ...pick, ...range(pick.turns), clear, seen };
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
