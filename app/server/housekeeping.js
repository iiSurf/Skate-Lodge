/* The gate's two jobs (BUILD.md phase 6), run from /api/refresh after the calendars, which GitHub calls four times a day
   with JOB_SECRET: no new scheduler, no new secret.

   1. Old logs cleared (SECURITY.md section 12): public.tidy_logs (0043) deletes each trace past its own stated period.
   2. Alerts for spikes (section 13): server/spikes.js.

   At most once an hour however often the address is called (its own claim, "housekeeping"), and not tied to the calendar
   job's switch: turning the calendars off doesn't stop the clean-up. Each part runs even if the other fails, and the answer
   says only whether it ran: never a count, which would land in the job's public log. */

import { runSpikes } from "./spikes.js";
import { vapidKeys, sendPush } from "./webpush.js";

export const JOB = "housekeeping";
export const MIN_GAP_MS = 60 * 60 * 1000;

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

export async function runHousekeeping({ store, env = process.env, send = sendPush, now = () => new Date() }) {
  if (!(await claim(store, now))) return { ran: false };
  let tidied = false;
  try {
    await store.tidyLogs();
    tidied = true;
  } catch (err) {
    console.log(`housekeeping: tidy stopped (${String((err && err.message) || "error").slice(0, 80)})`);
  }
  let alerts = 0;
  try {
    let keys = null;
    try {
      keys = vapidKeys(env);
    } catch {
      keys = null;
    }
    ({ alerts } = await runSpikes({ store, keys, send, now }));
  } catch (err) {
    console.log(`housekeeping: spikes stopped (${String((err && err.message) || "error").slice(0, 80)})`);
  }
  return { ran: true, tidied, alerts };
}
