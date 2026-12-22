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

/* Whether the phone's keyboard is up: a box you type in has the focus and the keyboard covers part of the page. On an
   iPhone the bar would then be lifted to the middle of the screen as you scroll, over the page (the owner, 2026-12-22),
   so frame.js hides it until the keyboard goes. seen: the height still in view, times the zoom, so zooming in isn't
   taken for a keyboard; full: the page's own height. */
export const KEYBOARD = 120; // points: more than Safari's own bars take, less than any keyboard
export const keyboardUp = ({ typing, seen, full }) => Boolean(typing) && Number.isFinite(seen) && full - seen > KEYBOARD;
const NOT_TYPED = new Set(["button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit"]);
export const takesTyping = (x) => Boolean(x) && (x.isContentEditable === true || x.tagName === "TEXTAREA" || (x.tagName === "INPUT" && !NOT_TYPED.has(x.type)));
