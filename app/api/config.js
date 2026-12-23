/* GET /api/config: what the page needs to reach this site's Supabase project for signing in: its address and its
   publishable key. Both are meant to be seen (SECURITY.md section 3); the secret key is never sent. The live site gets
   the real project, previews and this computer the testing one (Doppler decides which, per place). */

import { send } from "../server/http.js";
import { checkKey } from "../server/store.js";
import { vapidKeys } from "../server/webpush.js";
import { robotKeys } from "../server/start.js";

export function accountsConfig(env = process.env) {
  /* This computer with no Supabase settings: made-up accounts for sending a jump to a coach (server/clips.js), so the
     feature can be tried here. Never on Vercel, where the server refuses to start without Supabase. */
  if (!env.SUPABASE_URL && !env.VERCEL && !env.VERCEL_ENV && env.SKATE_LODGE_LOCAL === "1") return { accounts: false, localClips: true };
  if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY) return { accounts: false };
  const url = new URL(env.SUPABASE_URL);
  if (url.protocol !== "https:" || !/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname)) return { accounts: false };
  const out = { accounts: true, supabaseUrl: url.origin, publishableKey: checkKey(env.SUPABASE_PUBLISHABLE_KEY, "publishable") };
  /* The robot check on Start a club: the half meant to be seen. */
  const robot = robotKeys(env);
  if (robot) out.robotKey = robot.site;
  /* The public half of the push key pair, for a phone turning on lock-screen alerts. Only when the pair is set and matches. */
  try {
    const keys = vapidKeys(env);
    if (keys) out.pushKey = keys.publicKey;
  } catch {
    /* A broken pair means no lock-screen alerts, not a broken page. */
  }
  return out;
}

export default function handler(req, res) {
  if (req.method !== "GET") return send(res, 405, { error: "Use GET." }, { allow: "GET" });
  try {
    return send(res, 200, accountsConfig(), { "cache-control": "no-store" });
  } catch {
    return send(res, 200, { accounts: false }, { "cache-control": "no-store" });
  }
}
