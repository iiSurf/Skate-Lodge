/* The gate's two jobs (BUILD.md phase 6), run from /api/refresh after the calendars, which the database's timer calls four
   times a day (0082), and GitHub once as the spare.

   1. Old logs cleared (SECURITY.md section 12): public.tidy_logs (0043) deletes each trace past its own stated period,
      and clips sent to a coach after their 30 days (0044), whose files are then deleted from Storage (server/clips.js).
   2. Alerts for spikes (section 13): server/spikes.js.

   At most once an hour however often the address is called (its own claim, "housekeeping"), and not tied to the calendar
   job's switch: turning the calendars off doesn't stop the clean-up. Each part runs even if the other fails, and the answer
   says only whether it ran: never a count, which would land in the job's public log. */

import { runSpikes } from "./spikes.js";
import { vapidKeys, sendPush } from "./webpush.js";
import { clipsFor, drainTrash } from "./clips.js";

export const JOB = "housekeeping";
export const MIN_GAP_MS = 60 * 60 * 1000;
/* The most time the clean-up and the alerts together may take, so /api/refresh (maxDuration 120 s, vercel.json) never runs
   past its limit because of them (the gate's review, 2026-12-13). */
export const BUDGET_MS = 15 * 1000;

/* The promise's answer, or a "took too long" error once the time left runs out. */
function within(promise, ms) {
  let timer;
  const late = new Promise((_, reject) => (timer = setTimeout(() => reject(new Error("took too long")), Math.max(0, ms))));
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

async function claim(store, now) {
  if (store.claimRun) {
    const got = await store.claimRun(JOB, MIN_GAP_MS).catch(() => null);
    if (got === true || got === false) return got;
  }
  const last = await store.lastRun(JOB);
  if (last && now() - new Date(last) < MIN_GAP_MS) return false;
  await store.setLastRun(JOB, now().toISOString());
  return true;
}

/* The clips' files on the list to delete: the clean-up just added the old ones, and any an earlier step missed are there. */
function clipsOf(env) {
  try {
    return clipsFor(env);
  } catch {
    return null;
  }
}

export async function runHousekeeping({ store, env = process.env, send = sendPush, now = () => new Date(), budgetMs = BUDGET_MS, clock = Date.now, clips = clipsOf(env) }) {
  const deadline = clock() + budgetMs;
  if (!(await within(claim(store, now), deadline - clock()))) return { ran: false };
  let tidied = false;
  try {
    await within(store.tidyLogs(), deadline - clock());
    tidied = true;
  } catch (err) {
    console.log(`housekeeping: tidy stopped (${String((err && err.message) || "error").slice(0, 80)})`);
  }
  if (clips) {
    try {
      /* Its own trouble never stops the files from being deleted. */
      if (clips.tidy) await within(clips.tidy(), deadline - clock()).catch((err) => console.log(`housekeeping: clip rows stopped (${String((err && err.message) || "error").slice(0, 80)})`));
      await within(drainTrash(clips), deadline - clock());
    } catch (err) {
      console.log(`housekeeping: clip files stopped (${String((err && err.message) || "error").slice(0, 80)})`);
    }
  }
  let alerts = 0;
  try {
    let keys = null;
    try {
      keys = vapidKeys(env);
    } catch {
      keys = null;
    }
    ({ alerts } = await within(runSpikes({ store, keys, send, now, deadline, clock }), deadline - clock()));
  } catch (err) {
    console.log(`housekeeping: spikes stopped (${String((err && err.message) || "error").slice(0, 80)})`);
  }
  return { ran: true, tidied, alerts };
}
