/* The bottom bar shrinks to its icons while you scroll down a page, so the page gets more of the screen, and is full size
   again at the top and when you scroll back up (the owner, 2026-12-03). A tap on it, and the page you arrive at, are
   handled in frame.js. Pure, so it can be tested: from the last state and where the page is now, the next state. */

export const SHRINK_AFTER = 24; // points scrolled down in one go before the bar shrinks
export const GROW_AFTER = 48; // points scrolled back up in one go before it grows, so a small wobble doesn't flicker it
export const TOP = 8; // this close to the top, it's always full size

export const BAR_START = Object.freeze({ small: false, last: 0, travel: 0 });

/* y is how far the page is scrolled; maxY is as far as it can go. The bounce past either end on an iPhone is ignored. */
export function barStep(prev, y, maxY = Infinity) {
  const end = Math.max(0, Number.isFinite(maxY) ? maxY : Infinity);
  const at = Math.min(Math.max(0, Number(y) || 0), end);
  if (at <= TOP) return { small: false, last: at, travel: 0 };
  const dy = at - prev.last;
  if (dy === 0) return prev;
  const sameWay = prev.travel === 0 || Math.sign(dy) === Math.sign(prev.travel);
  const travel = sameWay ? prev.travel + dy : dy;
  const small = travel > SHRINK_AFTER ? true : travel < -GROW_AFTER ? false : prev.small;
  return { small, last: at, travel };
}
