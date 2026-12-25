/* Putting Skate Lodge on a phone's Home Screen: what this phone's browser is, where its button sits, and whether the steps
   have been shown (design/add-to-home.jpg, the owner's yes 2026-12-24). Plain functions, so the tests need no page.

   Kept on this phone only, under the name the old guide used, so nobody who saw that one gets the first screen again:
   nothing: never shown. "seen": shown, so Home keeps its card. "added": the skater said it's on their phone. The old
   guide's "again" and "done" count as seen: it never said an icon could be chosen, so they get the card too. */

export const GUIDE_KEY = "skatelodge.hsguide.v1";

export function guideState(store = globalThis.localStorage) {
  try {
    const v = store.getItem(GUIDE_KEY);
    return v === "added" ? "added" : v ? "seen" : null;
  } catch {
    return "added"; // a private window that keeps nothing: not shown, rather than shown on every page
  }
}
export function keepState(v, store = globalThis.localStorage) {
  try {
    store.setItem(GUIDE_KEY, v);
    return true;
  } catch {
    return false;
  }
}

/* Which browser this is, as far as where to tap goes; null where there is nothing to add (a computer) or nothing left to
   add (opened from its icon). An app's own browser can't add anything: it has to be opened in Safari first. */
const IN_APP = /FBA[NV]|Instagram|Line\/|Snapchat|musical_ly|TikTok|Twitter|LinkedInApp|GSA\//;
export function placeOf(nav = navigator, mm = (q) => matchMedia(q)) {
  const ua = nav.userAgent || "";
  if (nav.standalone === true || mm("(display-mode: standalone)").matches) return null;
  if (/iPhone|iPad|iPod/.test(ua)) {
    if (IN_APP.test(ua)) return "inapp";
    if (/CriOS|FxiOS|EdgiOS|OPT\//.test(ua)) return "other";
    const v = Number(/Version\/(\d+)/.exec(ua)?.[1] || 0);
    if (!v) return "inapp";
    if (/iPad/.test(ua)) return "ipad";
    return v >= 27 ? "lines" : v === 26 ? "dots" : "share";
  }
  if (/Macintosh/.test(ua) && nav.maxTouchPoints > 1) return "ipad"; // an iPad calls itself a Mac
  if (!/Android/.test(ua)) return null;
  return /; wv\)/.test(ua) || IN_APP.test(ua) ? "inapp" : /SamsungBrowser/.test(ua) ? "samsung" : "android";
}

/* The steps: a title, a few words, and a picture; then where the arrow points. iOS 27's four were walked through in Safari
   on a simulated iPhone (27.3, 2026-12-24): its Share sheet hides Add to Home Screen until View More is tapped. iOS 26's dots are from MacRumors' and Tapsmart's guides (read 2026-12-24); the rest is from memory. */
const ADD = "Add to Home Screen";
export const STEPS = {
  lines: { at: "bl", list: [["Three lines", "At the bottom left", "lines"], ["Share", "At the top of the list", "share"], ["View More", "At the bottom right", "more"], [ADD, "Then Add", "add"]] },
  dots: { at: "br", list: [["Three dots", "At the bottom right", "dots"], ["Share", "", "share"], [ADD, "Scroll down to find it, then Add", "add"]] },
  share: { at: "bc", list: [["Share", "At the bottom, in the middle", "share"], [ADD, "Scroll down to find it, then Add", "add"]] },
  ipad: { list: [["Share", "At the top right", "share"], ["View More", "If you see it", "more"], [ADD, "Then Add", "add"]] },
  other: { list: [["Share", "Beside the address", "share"], [ADD, "Scroll down to find it, then Add", "add"]] },
  android: { at: "tr", list: [["Three dots", "At the top right", "updots"], ["Add to Home screen", "Then Install", "add"]] },
  samsung: { list: [["Three lines", "At the bottom right", "lines"], ["Add page to", "Then Home screen", "add"]] },
  inapp: { list: [["Three dots", "In a corner of this screen", "dots"], ["Open in your browser", "Safari, or Chrome on Android", "out"], ["Then come back here", "It asks again there", "add"]] },
};

/* The first screen opens by itself once, on the way in, and only where nothing would be lost: a link that carries
   something (a club's invitation, a friend's code) is used first. */
const DOORS = ["/", "/home", "/account"];
export function opensHere(loc = location, from = document.referrer) {
  if (from && from.startsWith(`${loc.origin}/`)) return false; // in the middle of something, such as starting a club
  const path = loc.pathname.replace(/\.html$/, "").replace(/\/index$/, "/").replace(/(.)\/$/, "$1");
  return DOORS.includes(path) && !loc.hash && !loc.search;
}
export const isDue = ({ place, state, here }) => Boolean(place && state === null && here);
export const cardShows = ({ place, state }) => Boolean(place && state !== "added");
