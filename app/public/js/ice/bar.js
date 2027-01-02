/* One bar that says how an ice time changed (the owner chose it from design/ice-moved-side-by-side.jpg, 2027-01-01): what it was on
   the left, pointing into what it is now on the right. Red when there's no new time, and a single blue part when there's no old one.
   Used by the bell and the Ice page. change: { how, was, now }, with was and now as { day, start, end } or null. */

import { html, fmtDate } from "../util.js";
import { fmtRange } from "../ice.js";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/, DAY = /^\d{4}-\d{2}-\d{2}$/;
const fine = (t) => Boolean(t) && DAY.test(t.day) && TIME.test(t.start) && TIME.test(t.end);
/* What the red part says: only what's known. A rink's calendar says it's gone, never why. */
const OFF = { gone: "Off the calendar", canceled: "Canceled", removed: "Removed" };
const ON = { moved: "Now", back: "Back on", new: "New" };

/* A long time breaks after "to", never before its AM or PM. */
const time = (t) => {
  const [a, b] = fmtRange(t.start, t.end).split(" to ");
  return [`${a} to`, b];
};

/* The bar's parts, [{ cls, small, big }] with big as the pieces that stay together, or null for anything that can't be shown this
   way: the words are used then. */
export function barParts(change) {
  if (!change || typeof change !== "object") return null;
  const { how, was, now } = change, off = Object.hasOwn(OFF, how) ? OFF[how] : "", on = Object.hasOwn(ON, how) ? ON[how] : "";
  if ((!off && !(on && fine(now))) || (off && !fine(was)) || (was && !fine(was))) return null;
  return [
    ...(was ? [{ cls: "mvd-was", small: `Was ${fmtDate(was.day)}`, big: time(was) }] : []),
    off ? { cls: "mvd-now is-off", small: "Now", big: [off] } : { cls: "mvd-now", small: `${on} ${fmtDate(now.day)}`, big: time(now) },
  ];
}
export function iceBar(change) {
  const parts = barParts(change);
  return parts ? html`<span class="mvd">${parts.map((p) => html`<span class="${p.cls}"><small>${p.small}</small> <b>${p.big.map((x) => html`<i>${x}</i> `)}</b></span> `)}</span>` : "";
}
/* Is there no new time? The bell shows a cross then, not a clock. */
export const isOffBar = (change) => Boolean(change) && Object.hasOwn(OFF, change.how);
