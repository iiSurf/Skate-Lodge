/* "Sign out and clear this phone" (SECURITY.md section 12). The page used to say "this phone is cleared" even when
   something couldn't be removed, which on a shared phone leaves a skater's log or jumps behind while saying they're gone
   (found by the separate review, 2026-12-03). Now it signs out first, so nothing syncs back down, then removes each part
   and says plainly what was left and how to remove it. Pure apart from what it's given, so it can be tested. */

import { forgetPages } from "../frame/visits.js";

/* What this phone keeps of a skater outside Jump Lab: the practice log, its draft and damaged copy, the last rink, where
   the last sync got to and which sessions the account had then (sync.js), what was still waiting to be sent (waiting.js), a "No" to moving the log in (frame/cloud.js), and
   the switch to be asked again (movein.js). Also the sessions starred on the Ice page, the avatar's outfit and name, the bell's
   last count, the planned programs (programs.js; a signed-in skater's are in the account too), when each small record last changed
   here (stamps.js), and each skill's ticked drills, which it used to leave behind while saying "cleared" (bug hunt,
   2026-12-03). Kept on purpose: the colour theme, the app icon chosen for this phone's Home Screen (icon.v1, 2026-12-11),
   the menu's order, the rink list (the same for everyone), and the
   under-13 marker (young.v1), which must stay. Program music chosen in the music room (music/store.js) is removed too:
   it's the skater's own file, and their programs leave with them. So is each program's journal (journal/store.js), the
   skater's own words. Sore spots and planned rest days (practice/aches.js, aches.v1; a signed-in skater's are in the account too, 0038) go too, and so do
   punch cards and passes (practice/punch.js, punch.v1) and warm-up routines and the ones finished (warmup/model.js,
   warmup.v1; both in the account too, 0040), with a routine left running (warmup.run.v1). Which pages were opened here
   today goes too, but not the day this device was last counted (frame/visits.js, visits.v1). */
export const PHONE_KEYS = ["skatelodge.clubhours.v1", "skatelodge.medal.v1", "skatelodge.calview.v1", "skatelodge.homecal.v1", "skatelodge.codeset.v1", "skatelodge.codes.later.v1", "skatelodge.alerts.v1", "skatelodge.shopstars.v1", "skatelodge.toy.v1", "skatelodge.chal.v1", "skatelodge.homeseat.v1", "skatelodge.opened.v1", "skatelodge.learned.v1", "skatelodge.hoursline.v1", "skatelodge.startclub.v1", "skatelodge.practice.v1", "skatelodge.on.v1", "skatelodge.wearing.v1", "skatelodge.practice.v1.draft", "skatelodge.practice.v1.damaged", "skatelodge.lastRink.v1", "skatelodge.sync.v1", "skatelodge.known.v1", "skatelodge.waiting.v1", "skatelodge.movein.no", "skatelodge.movein.ask", "skatelodge.picks.v1", "skatelodge.myice.v1", "skatelodge.outfit.v1", "skatelodge.outfitof.v1", "skatelodge.skatername.v1", "skatelodge.bell.v1", "skatelodge.programs.v1", "skatelodge.programs.refreshed.v1", "skatelodge.stamps.v1", "skatelodge.skates.v1", "skatelodge.clock.v1", "skatelodge.aches.v1", "skatelodge.punch.v1", "skatelodge.warmup.v1", "skatelodge.warmup.run.v1", "skatelodge.season.seen.v1", "skatelodge.week.seen.v1", "skatelodge.after.v1", "skatelodge.firstday.v1", "skatelodge.weekpicks.v1", "skatelodge.clubcode.v1", "skatelodge.face.v3", "skatelodge.face.v2", "skatelodge.face.v1", "skatelodge.tour.v1", "skatelodge.minutes.v1"];
/* One key per skill (skill.js): every key that starts with one of these. */
export const PHONE_PREFIXES = ["skatelodge.drills.v1."];
/* The pictures of your own skater, drawn on this phone (skill/pictures.js keeps them under this name). */
export const PICTURES = "skater-pictures-v1";
/* In this tab only (sessionStorage): the bell's inbox, and a friend's or club's code waiting for a sign-in, which the next
   person to sign in here would otherwise be sent on with; and the rink checked in at (passport/here.js). */
export const TAB_KEYS = ["skatelodge.toss.v1", "skatelodge.setup", "skatelodge.side.v2", "skatelodge.inclub.v1", "skatelodge.side.v1", "skatelodge.welcomed", "skatelodge.bell.cache.v1", "skatelodge.friendcode.v1", "skatelodge.clubcode.v1", "skatelodge.clubcode.sent", "skatelodge.startclub.sent", "skatelodge.clubpick", "skatelodge.herenow", "skatelodge.newpw", "skatelodge.homeclub.v1", "skatelodge.nextice.v1", "skatelodge.tour.at"];

/* What Home keeps of your clubs in this tab: their names and the month's events. It goes at every sign-out, the plain one too
   (the separate review, 2026-12-29). Nobody else is shown it, but it could be found in the tab. */
export function forgetClub(tab) {
  try {
    (tab || sessionStorage).removeItem("skatelodge.homeclub.v1");
  } catch {
    /* nothing kept */
  }
}

function prefixed(storage) {
  const out = [];
  for (let i = 0; i < (Number(storage.length) || 0); i++) {
    const k = storage.key(i);
    if (typeof k === "string" && PHONE_PREFIXES.some((p) => k.startsWith(p))) out.push(k);
  }
  return out;
}

/* signOut() signs this phone out; signedIn() says whether it still is; storage is localStorage; deleteJumps() removes
   Jump Lab's jumps and clips; sendFirst() sends anything not yet in the account and says whether all of it got there.
   stillClear(), asked after that, may say no, at once or as a promise: then nothing is removed.
   Resolves to { signedOut, left, waiting, kept }, where left lists what couldn't be removed, so may still be on the phone:
   any of "log", "jumps", "music" and "journal", or nothing. deleteMusic() removes the music room's files, and
   deleteJournal() the journal's pages. If something couldn't be sent (waiting), or the phone is still signed in, nothing is
   removed: saves that haven't reached the account would otherwise be lost (the separate review, 2026-12-03). */
export async function signOutAndClear({ signOut, signedIn, storage, tab = null, deleteJumps, deleteMusic = async () => {}, deleteJournal = async () => {}, sendFirst = async () => true, stillClear = null }) {
  let sent = false;
  try {
    sent = await sendFirst();
  } catch {
    /* not sent */
  }
  if (!sent) return { signedOut: false, left: [], waiting: true };
  /* That sync found records the account won't take, and the skater, asked again, chose to keep them (account.js). */
  if (stillClear && !(await stillClear())) return { signedOut: false, left: [], kept: true };
  try {
    await signOut();
  } catch {
    /* checked below */
  }
  let still = true;
  try {
    still = await signedIn();
  } catch {
    /* can't tell, so treat it as still signed in */
  }
  if (still) return { signedOut: false, left: [] };

  return { signedOut: true, left: await clearPhone({ storage, tab, deleteJumps, deleteMusic, deleteJournal }) };
}

/* Removes each part from this phone, whoever is signed in, and resolves to what couldn't be removed. "Delete my data"
   (account/wipe.js) uses it too, after the account's own copy is gone. */
export async function clearPhone({ storage, tab = null, deleteJumps, deleteMusic = async () => {}, deleteJournal = async () => {} }) {
  const left = [];
  try {
    const keys = [...PHONE_KEYS, ...prefixed(storage)];
    for (const k of keys) storage.removeItem(k);
    forgetPages(storage);
    if (keys.some((k) => storage.getItem(k) !== null) || prefixed(storage).length) left.push("log");
  } catch {
    left.push("log");
  }
  try {
    for (const k of TAB_KEYS) tab?.removeItem(k);
  } catch {
    /* this tab's own storage ends with the tab */
  }
  try {
    await globalThis.caches?.delete?.(PICTURES);
  } catch {
    /* only drawings of a skater in their clothes, no name in them; the next sign-in draws its own */
  }
  try {
    await deleteJumps();
  } catch {
    left.push("jumps");
  }
  try {
    await deleteMusic();
  } catch {
    left.push("music");
  }
  try {
    await deleteJournal();
  } catch {
    left.push("journal");
  }
  return left;
}

const LOG_STEP = 'open Practice, then All skills, and tap "Delete it all"';
const JUMPS_STEP = 'open Jump Lab and tap "Delete everything Jump Lab keeps on this device"';
const MUSIC_WORDS = ' Your program music may also still be on this device: to remove it, open the Music room and tap "Remove all music from this device".';
const JOURNAL_WORDS = ' Your journal pages may also still be on this device: to remove them, sign in again and tap "Sign out and clear this device" once more.';

/* The words for the result. They name what's left and the button that removes it from this phone only. */
export function clearWords({ signedOut, left, waiting = false, kept = false }) {
  if (kept) return "You're still signed in, and nothing was removed from this device.";
  if (waiting) return "Some of your saves haven't reached your account yet, so you're still signed in and nothing was removed. Try again when you have signal.";
  if (!signedOut) return "That didn't sign you out, so nothing was removed from this device. Try again in a minute.";
  if (left.includes("journal")) {
    const rest = clearWords({ signedOut, left: left.filter((x) => x !== "journal") });
    return (rest === "Signed out, and this device is cleared." ? "Signed out." : rest) + JOURNAL_WORDS;
  }
  if (left.includes("music")) {
    const rest = clearWords({ signedOut, left: left.filter((x) => x !== "music") });
    return (rest === "Signed out, and this device is cleared." ? "Signed out." : rest) + MUSIC_WORDS;
  }
  const log = left.includes("log");
  const jumps = left.includes("jumps");
  if (log && jumps) return `Signed out, but your practice log and Jump Lab results may still be on this device. To remove them, ${LOG_STEP}, then ${JUMPS_STEP}.`;
  if (log) return `Signed out, but your practice log may still be on this device. To remove it, ${LOG_STEP}.`;
  if (jumps) return `Signed out, but your Jump Lab results may still be on this device. To remove them, ${JUMPS_STEP}.`;
  return "Signed out, and this device is cleared.";
}
