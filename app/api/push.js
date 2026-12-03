/* POST /api/push: "a change may have gone live; send what's due." The page that confirmed a change calls it (and the
   Account page after turning alerts on). It takes nothing from the caller but proof they're signed in: no names, addresses,
   or words. The database decides what's due (public.push_due in 0020_push.sql: claimed once, one per skater, at most 10 a
   day, only sessions they picked), and the words on the phone are fixed. So calling it can only send alerts that were
   already owed, and calling it again sends nothing new. */

import { send } from "../server/http.js";
import { checkKey } from "../server/store.js";
import { vapidKeys, sendPush } from "../server/webpush.js";

async function signedIn(env, token) {
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token || "")) return false;
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: checkKey(env.SUPABASE_PUBLISHABLE_KEY, "publishable"), authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(5000),
  });
  return r.ok;
}

async function rpc(env, name, body) {
  const key = checkKey(env.SUPABASE_SECRET_KEY, "secret");
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify(body || {}),
    signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) throw new Error(`${name} answered ${r.status}`);
  const text = await r.text();
  return text ? JSON.parse(text) : null;
}

export async function flush(env = process.env, opts = {}) {
  const keys = vapidKeys(env);
  if (!keys) return { sent: 0, off: true };
  const phones = await rpc(env, "push_due");
  if (!Array.isArray(phones) || !phones.length) return { sent: 0 };
  let sent = 0;
  /* Ten at a time, so a slow push service can't hold up the rest for long. */
  for (let i = 0; i < phones.length; i += 10) {
    const results = await Promise.all(phones.slice(i, i + 10).map((p) => sendPush(p, keys, opts)));
    for (const [j, r] of results.entries()) {
      if (r === "sent") sent++;
      else if (r === "gone") await rpc(env, "forget_dead_phone", { p_endpoint: phones[i + j].endpoint }).catch(() => {});
    }
  }
  return { sent };
}

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Use POST." }, { allow: "POST" });
  const env = process.env;
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return send(res, 200, { ok: true });
  try {
    const token = String(req.headers.authorization || "").replace(/^Bearer /, "");
    if (!(await signedIn(env, token))) return send(res, 401, { error: "Sign in first." });
    await flush(env);
    /* The answer says nothing about who was sent what. */
    return send(res, 200, { ok: true }, { "cache-control": "no-store" });
  } catch {
    return send(res, 200, { ok: true }, { "cache-control": "no-store" });
  }
}
