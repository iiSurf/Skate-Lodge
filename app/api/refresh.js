/* POST or GET /api/refresh: run the schedule job. Only a caller with the job's secret gets in (the scheduler: a scheduled
   GitHub Actions workflow, sending "Authorization: Bearer <secret>"). Everyone else gets 401 and nothing runs.
   After the calendars, the gate's housekeeping (server/housekeeping.js): old logs cleared and spike alerts to the owner.
   It runs even if the calendars fail, and the answer says only whether it ran, never a count (the job's log is public). */

import { createStore } from "../server/store.js";
import { runRefresh } from "../server/refresh.js";
import { runHousekeeping } from "../server/housekeeping.js";
import { send, hasSecret } from "../server/http.js";

export default async function handler(req, res) {
  if (req.method !== "POST" && req.method !== "GET") return send(res, 405, { error: "Use POST." }, { allow: "POST, GET" });
  if (!hasSecret(req, process.env.JOB_SECRET)) return send(res, 401, { error: "Not allowed." }, { "cache-control": "no-store" });
  let store, result, failed = false;
  try {
    store = createStore();
    result = await runRefresh({ store });
  } catch (err) {
    console.error("refresh failed:", err && err.message);
    failed = true;
  }
  let housekeeping = { ran: false };
  if (store) {
    try {
      const h = await runHousekeeping({ store });
      housekeeping = { ran: h.ran === true, tidied: h.tidied === true };
    } catch (err) {
      console.error("housekeeping failed:", err && err.message);
    }
  }
  if (failed) return send(res, 500, { error: "The job failed.", housekeeping }, { "cache-control": "no-store" });
  return send(res, 200, { ...result, housekeeping }, { "cache-control": "no-store" });
}
