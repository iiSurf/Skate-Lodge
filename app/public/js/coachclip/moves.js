/* The coach's movement, taken from their own video on their own phone for the 3-D skater (skill/follow.js): 19 points of the
   body in three dimensions, 30 times a second, as whole millimetres from the hips. Only these numbers are sent, never a
   picture. The body tracker is Jump Lab's (jump/tracker.js); the air time is counted the same way as Jump Lab's jumps. */

import { countJump } from "../jump/turns.js";

/* The tracker's points that are kept, in this order: nose, ears, shoulders, elbows, wrists, hips, knees, ankles, heels, toes. */
export const KEPT = [0, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];
export const PER_SECOND = 30, MOST = 640;

/* Fails when Stop is pressed, to race against anything that has no way to be stopped itself. */
export const whenStopped = (signal) => {
  const p = new Promise((_, no) => {
    const end = () => no(new DOMException("Stopped", "AbortError"));
    signal.aborted ? end() : signal.addEventListener("abort", end, { once: true });
  });
  p.catch(() => {});
  return p;
};

/* The moment a video's still picture is from: mid-air, or a little before the middle. The page that shows it starts there. */
export const stillTime = (moves, seconds) => (moves?.air ? (moves.air[0] + moves.air[1]) / 2 / moves.fps : seconds * 0.4);

const size = (f) => (f.box[2] - f.box[0]) * (f.box[3] - f.box[1]);
const hips = (p) => [(p[23][0] + p[24][0]) / 2, (p[23][1] + p[24][1]) / 2];

/* Collects the movement picture by picture. look(canvas) resolves to the people in it. The one followed is the biggest in the
   first picture with anyone in it, then whoever is nearest to where that person just was. */
export function moveMaker(look, { w, h }) {
  const frames = [], flat = [];
  let where = null, lost = 0, looked = 0, seen = 0;
  return {
    /* By the clock, not by counting pictures: a phone films fewer a second in poor light, and the skater would drift away
       from the video. A moment with no picture of its own is left empty, and the skater moves through it. */
    async add(canvas, t) {
      const slot = Math.floor(t * PER_SECOND + 0.25);
      if (slot < frames.length || slot >= MOST) return;
      while (frames.length < slot) (flat.push({ i: frames.length, p: null }), frames.push(null));
      looked++;
      const found = (await look(canvas)).filter((f) => f.body.length === 33);
      let pick = null, far = Infinity;
      for (const f of found) {
        const c = hips(f.p), d = where ? Math.hypot(c[0] - where[0], c[1] - where[1]) : -size(f);
        if (d < far) (pick = f), (far = d);
      }
      /* Nobody near where the coach just was: an empty picture, not someone else's body. After a second, the biggest again. */
      if (pick && where && far > 0.25) pick = null;
      if (!pick && ++lost > PER_SECOND) where = null;
      if (pick) (where = hips(pick.p)), (lost = 0), seen++;
      flat.push({ i: frames.length, p: pick ? pick.p : null });
      frames.push(pick ? KEPT.flatMap((k) => [pick.body[k][0], -pick.body[k][1], -pick.body[k][2]].map((v) => Math.max(-3000, Math.min(3000, Math.round(v * 1000) || 0)))) : null);
    },
    /* { fps, air, frames }, or null when the body was found in too few pictures to be worth showing. */
    done() {
      if (seen < 10 || seen < looked * 0.6) return null;
      let air = null;
      try {
        const jump = countJump(flat, { w, h, fps: PER_SECOND });
        if (jump?.clear && jump.to > jump.from && (jump.to - jump.from) / PER_SECOND <= 0.9) air = [Math.round(jump.from), Math.round(jump.to)];
      } catch {}
      return { fps: PER_SECOND, air: air && air[0] < air[1] ? air : null, frames };
    },
  };
}

/* The video and its movement, made in one pass. The body tracker is fetched first (about 24 MB, once); without it, or where
   the video can only be cut, the video goes with no movement and the skill card's own skater plays beside it. */
export async function makeMoves({ file, track, part, redraws, makeShow, signal, say }) {
  let maker = null;
  if (redraws) {
    try {
      say("Getting body tracking ready…");
      const T = await import("../jump/tracker.js");
      /* Stop is answered at once, not after 24 MB on a weak signal. */
      await Promise.race([T.loadTracker({ onProgress: (done, all) => !signal.aborted && done < all && say("Getting body tracking ready, the first time only…", done / all) }), whenStopped(signal)]);
      maker = moveMaker((canvas) => T.bodiesIn(canvas), { w: track.turn % 180 ? track.height : track.width, h: track.turn % 180 ? track.width : track.height });
    } catch {}
    if (signal.aborted) throw new DOMException("Stopped", "AbortError");
  }
  const made = await makeShow(file, track, {
    ...part, signal, onProgress: (f) => say(maker ? "Making it smaller and reading your moves…" : "Making it smaller…", f),
    onPicture: maker && ((canvas, n, t) => maker?.add(canvas, t).catch(() => (maker = null))),
  });
  return { made, moves: maker?.done() || null };
}
