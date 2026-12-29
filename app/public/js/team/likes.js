/* How you like the club's calendar shown on this device: the view, the kinds left out, and whether your own ice is on it. Choices only:
   nothing from the club is ever kept here. Cleared at sign-out with the rest (account/clear.js). */
import { isKind, VIEW_NAMES } from "./caldays.js";

const KEY = "skatelodge.calview.v1";
export function likes() {
  try {
    const k = JSON.parse(localStorage.getItem(KEY) || "null");
    return { view: VIEW_NAMES.some(([v]) => v === k?.view) ? k.view : "month", off: new Set((Array.isArray(k?.off) ? k.off : []).filter(isKind)), ice: k?.ice === true };
  } catch {
    return { view: "month", off: new Set(), ice: false };
  }
}
export function keepLikes({ view, off, ice }) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ view, off: [...off], ice }));
  } catch {
    /* as usual next time */
  }
}
