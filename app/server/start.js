/* Starting a club without an account yet (CLUBS.md): Cloudflare Turnstile says it's a person, then the database gives a ticket that
   opens one account within the hour (0058_start_a_club.sql). The page never talks to the database about tickets, and what
   Cloudflare says is only ever checked here. Nothing about the visitor is kept, logged or sent on: Cloudflare gets its own
   token back and nothing else. */

import { checkKey } from "./store.js";

export const CHECK_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/* Cloudflare's own test keys pass anyone, so the live site never takes them. */
const TEST_KEY = /^[123]x0{8}/;

/* { site, secret }, or null while the two settings aren't both here. */
export function robotKeys(env = process.env) {
  const site = env.TURNSTILE_SITE_KEY || "", secret = env.TURNSTILE_SECRET_KEY || "";
  if (!/^[0-9]x[A-Za-z0-9_-]{10,80}$/.test(site) || !/^[0-9]x[A-Za-z0-9_-]{10,100}$/.test(secret)) return null;
  if (env.VERCEL_ENV === "production" && (TEST_KEY.test(site) || TEST_KEY.test(secret))) return null;
  return { site, secret };
}

/* { ok, ticket } or { ok: false, why }: "robot" (the check wasn't passed), "full" (switched off, or the day's are used up),
   "off" (not set up here). */
export async function startTicket(env, token, fetcher = fetch) {
  const keys = robotKeys(env);
  if (!keys || !env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return { ok: false, why: "off" };
  if (typeof token !== "string" || !token || token.length > 2048) return { ok: false, why: "robot" };
  const r = await fetcher(CHECK_URL, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(6000),
    headers: { "content-type": "application/json" }, body: JSON.stringify({ secret: keys.secret, response: token }),
  });
  /* A token that isn't good can come back as a 4xx with the same shape. */
  const said = await r.json().catch(() => null);
  if (typeof said?.success !== "boolean") throw new Error(`turnstile ${r.status}`);
  /* A pass from another of our checks, if there ever is one, isn't for this. Cloudflare's test keys name no action. */
  if (said.success && !TEST_KEY.test(keys.secret) && said.action !== "start-club") return { ok: false, why: "robot" };
  if (!said.success) return { ok: false, why: "robot" };
  const key = checkKey(env.SUPABASE_SECRET_KEY, "secret");
  const t = await fetcher(`${env.SUPABASE_URL}/rest/v1/rpc/make_start_ticket`, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(5000),
    headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" }, body: "{}",
  });
  if (!t.ok) throw new Error(`ticket ${t.status}`);
  const ticket = await t.json();
  return /^[0-9A-F]{32}$/.test(ticket || "") ? { ok: true, ticket } : { ok: false, why: "full" };
}
