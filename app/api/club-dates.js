/* GET /api/club-dates?k=<key>: one member's own link to their club's calendar, for the calendar on their phone (0060). A phone's
   calendar can't sign in, so the key is the only proof: 43 letters no one can guess, made by the database, for one member and
   one club, which they can replace or turn off, and which stops when they leave.

   It gives the club's name, and what, when and where, never who signed up. A key that isn't one, was replaced, or whose member has left gets an empty
   calendar, the same for all of them: nobody learns which it was, and the phone clears what it had. If the database can't be
   reached the answer is an error, so the phone keeps what it has. The key is never logged here. */

import { send, query } from "../server/http.js";
import { checkKey, DB_TIMEOUT_MS } from "../server/store.js";
import { clubIcs } from "../public/js/team/ics.js";

const KEY = /^[A-Za-z0-9_-]{43}$/;

export default async function handler(req, res) {
  const never = { "cache-control": "private, no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" };
  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, { error: "Use GET." }, { allow: "GET, HEAD" });
  const k = query(req).get("k") || "", env = process.env;
  if (!KEY.test(k)) return send(res, 404, { error: "Not found." }, never);
  try {
    const key = checkKey(env.SUPABASE_SECRET_KEY, "secret");
    const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/club_feed`, {
      method: "POST", headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify({ p_key: k }), signal: AbortSignal.timeout(DB_TIMEOUT_MS),
    });
    if (!r.ok) throw new Error(`club_feed answered ${r.status}`);
    const got = await r.json(), text = clubIcs(got?.name || "Skate Lodge club", got?.days || []);
    res.statusCode = 200;
    for (const [n, v] of Object.entries({ ...never, "content-type": "text/calendar; charset=utf-8", "content-disposition": 'inline; filename="club.ics"', "x-content-type-options": "nosniff" })) res.setHeader(n, v);
    return res.end(req.method === "HEAD" ? undefined : text);
  } catch (err) {
    console.error("club-dates failed:", err && err.name, String((err && err.message) || "").replaceAll(k, "").slice(0, 80));
    return send(res, 503, { error: "Not available right now." }, never);
  }
}
