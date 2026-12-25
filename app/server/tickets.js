/* The database's own timer starts a job with a ticket that works once, for 2 minutes, and only for that job
   (0082_ice_timer.sql). True only if the request carries one, which is then spent. One of the wrong shape never reaches the
   database, and one that can't be checked is refused. */

import { checkKey } from "./store.js";

export async function takeTicket(req, job, env = process.env) {
  const m = /^Ticket ([0-9a-f]{64})$/.exec(String(req.headers.authorization || ""));
  if (!m || !env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return false;
  try {
    const key = checkKey(env.SUPABASE_SECRET_KEY, "secret");
    const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/take_job_ticket`, {
      method: "POST",
      headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ p_job: job, p_ticket: m[1] }),
      signal: AbortSignal.timeout(3000),
    });
    return r.ok && (await r.json()) === true;
  } catch (err) {
    console.log(`ticket: couldn't be checked (${err && err.name ? err.name : "error"})`);
    return false;
  }
}
