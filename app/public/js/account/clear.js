/* "Sign out and clear this phone" (SECURITY.md section 12). The page used to say "this phone is cleared" even when
   something couldn't be removed, which on a shared phone leaves a skater's log or jumps behind while saying they're gone
   (found by the separate review, 2026-12-03). Now it signs out first, so nothing syncs back down, then removes each part
   and says plainly what was left and how to remove it. Pure apart from what it's given, so it can be tested. */

/* What this phone keeps of a skater outside Jump Lab: the practice log, its draft and damaged copy, the last rink, where
   the last sync got to, what was still waiting to be sent (waiting.js), and a "No" to moving the log in (frame/cloud.js). */
export const PHONE_KEYS = ["skatelodge.practice.v1", "skatelodge.practice.v1.draft", "skatelodge.practice.v1.damaged", "skatelodge.lastRink.v1", "skatelodge.sync.v1", "skatelodge.waiting.v1", "skatelodge.movein.no", "skatelodge.movein.ask"];

/* signOut() signs this phone out; signedIn() says whether it still is; storage is localStorage; deleteJumps() removes
   Jump Lab's jumps and clips; sendFirst() sends anything not yet in the account and says whether all of it got there.
   Resolves to { signedOut, left, waiting }, where left lists what couldn't be removed, so may still be on the phone:
   "log", "jumps", both, or nothing. If something couldn't be sent (waiting), or the phone is still signed in, nothing is
   removed: saves that haven't reached the account would otherwise be lost (the separate review, 2026-12-03). */
export async function signOutAndClear({ signOut, signedIn, storage, deleteJumps, sendFirst = async () => true }) {
  let sent = false;
  try {
    sent = await sendFirst();
  } catch {
    /* not sent */
  }
  if (!sent) return { signedOut: false, left: [], waiting: true };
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

  const left = [];
  try {
    for (const k of PHONE_KEYS) storage.removeItem(k);
    if (PHONE_KEYS.some((k) => storage.getItem(k) !== null)) left.push("log");
  } catch {
    left.push("log");
  }
  try {
    await deleteJumps();
  } catch {
    left.push("jumps");
  }
  return { signedOut: true, left };
}

const LOG_STEP = 'open Practice and tap "Delete everything in the practice log"';
const JUMPS_STEP = 'open Jump Lab and tap "Delete everything Jump Lab keeps on this phone"';

/* The words for the result. They name what's left and the button that removes it from this phone only. */
export function clearWords({ signedOut, left, waiting = false }) {
  if (waiting) return "Some of your saves haven't reached your account yet, so you're still signed in and nothing was removed. Try again when you have signal.";
  if (!signedOut) return "That didn't sign you out, so nothing was removed from this phone. Try again in a minute.";
  const log = left.includes("log");
  const jumps = left.includes("jumps");
  if (log && jumps) return `Signed out, but your practice log and Jump Lab results may still be on this phone. To remove them, ${LOG_STEP}, then ${JUMPS_STEP}.`;
  if (log) return `Signed out, but your practice log may still be on this phone. To remove it, ${LOG_STEP}.`;
  if (jumps) return `Signed out, but your Jump Lab results may still be on this phone. To remove them, ${JUMPS_STEP}.`;
  return "Signed out, and this phone is cleared.";
}
