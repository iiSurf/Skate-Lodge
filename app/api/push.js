/* POST /api/push: "a change may have gone live; send what's due." The page that confirmed a change calls it, the week
   calls it on each signed-in visit (so a closed tab doesn't hold alerts back), and the Account page after turning alerts
   on. It takes nothing from the caller but proof they're signed in: no names, addresses, or words. The database decides
   what's due (public.push_due in 0020_push.sql: claimed once, one per skater, at most 10 a day, only sessions they
   picked), and the words on the phone are fixed. So calling it can only send alerts that were already owed, and calling
   it again sends nothing new. */

import { send } from "../server/http.js";
import { checkKey } from "../server/store.js";
import { vapidKeys, sendPush, sharpenMessage } from "../server/webpush.js";

/* Asked with the caller's own sign-in: only a ready account (two-step sign-in, a profile, not closed) may ring, and the
   database lets a flush through at most once every 5 seconds, whoever rings (public.push_ring, 0020). */
async function mayRing(env, token) {
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token || "")) return "no";
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/push_ring`, {
    method: "POST",
    headers: { apikey: checkKey(env.SUPABASE_PUBLISHABLE_KEY, "publishable"), authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: "{}",
    signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) return "no";
  return (await r.json()) === true ? "go" : "wait";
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
  /* Session changes (0020), then full blades with their minutes (0030). Each claimed once by the database. */
  const ice = await rpc(env, "push_due");
  const sharpen = await rpc(env, "push_due_sharpen").catch(() => []);
  const phones = [...(Array.isArray(ice) ? ice : []), ...(Array.isArray(sharpen) ? sharpen.map((p) => ({ ...p, message: sharpenMessage(p.minutes) })) : [])];
  if (!phones.length) return { sent: 0 };
  let sent = 0, gone = 0, failed = 0;
  /* Ten at a time, so a slow push service can't hold up the rest for long. */
  for (let i = 0; i < phones.length; i += 10) {
    const results = await Promise.all(phones.slice(i, i + 10).map((p) => sendPush(p, keys, p.message ? { ...opts, message: p.message } : opts)));
    for (const [j, r] of results.entries()) {
      if (r === "sent") sent++;
      else if (r === "gone") {
        gone++;
        await rpc(env, "forget_dead_phone", { p_endpoint: phones[i + j].endpoint }).catch(() => {});
      } else failed++;
    }
  }
  /* Counts only: never an address, a key or who. */
  console.log(`push: ${phones.length} phones, ${sent} sent, ${gone} gone, ${failed} failed`);
  return { sent };
}

/* How long a ring that was told "wait" should wait before the page rings once more: a little over the database's 5
   seconds. The page waits, not this function: a function held open for the gap on every call could be made to run up
   server time (the separate review, 2026-12-04). */
export const ringGap = { ms: 5500 };

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Use POST." }, { allow: "POST" });
  const env = process.env;
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return send(res, 200, { ok: true });
  try {
    const token = String(req.headers.authorization || "").replace(/^Bearer /, "");
    const may = await mayRing(env, token);
    if (may === "no") return send(res, 401, { error: "Sign in first." });
    /* Another ring flushed under 5 seconds ago, maybe just before this caller's change went live: it waited for the next
       visit to the week, which may never come (bug hunt, 2026-12-04). The answer asks the page to ring once more after
       the gap (push.js ringPush). */
    if (may === "wait") return send(res, 200, { ok: true, again: ringGap.ms }, { "cache-control": "no-store" });
    await flush(env);
    /* The answer says nothing about who was sent what. */
    return send(res, 200, { ok: true }, { "cache-control": "no-store" });
  } catch (err) {
    console.log(`push: stopped (${err && err.name ? err.name : "error"}: ${String((err && err.message) || "").slice(0, 80)})`);
    return send(res, 200, { ok: true }, { "cache-control": "no-store" });
  }
}
