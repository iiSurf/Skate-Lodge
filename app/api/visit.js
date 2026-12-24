/* POST /api/visit { what: ["day", "page:home"], account: false }: adds one opening to the owner's counts (0064). Nothing
   about the visitor is read, kept, logged or sent on: only words from a fixed list (public/js/frame/visits.js) and whether
   an account was signed in. It takes requests from this site's own pages, and the database limits how many count. */

import { send } from "../server/http.js";
import { checkKey } from "../server/store.js";
import { COUNTED } from "../public/js/frame/visits.js";

const MAX_BODY = 1024;

async function readBody(req) {
  /* Vercel reads a JSON body itself, and may throw at one it can't read. */
  try {
    if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) return req.body;
    let text = "";
    for await (const c of req) if ((text += c).length > MAX_BODY) return null;
    return JSON.parse(text || "null");
  } catch {
    return null;
  }
}

/* The words worth counting, or null when it isn't one of our pages' openings. */
export function visitOf(body) {
  if (!body || typeof body !== "object" || !Array.isArray(body.what) || typeof body.account !== "boolean") return null;
  if (!body.what.length || body.what.length > 6 || !body.what.every((w) => typeof w === "string" && COUNTED.has(w))) return null;
  return { what: [...new Set(body.what)], account: body.account };
}
/* A browser says which site a POST comes from. Another site's page, or no site at all, isn't counted. */
export function fromHere(headers) {
  try {
    return new URL(headers.origin).host === headers.host;
  } catch {
    return false;
  }
}

export async function addVisit(env, visit, fetcher = fetch) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return false;
  const key = checkKey(env.SUPABASE_SECRET_KEY, "secret");
  const r = await fetcher(`${env.SUPABASE_URL}/rest/v1/rpc/count_visit`, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(5000),
    headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify({ p_what: visit.what, p_account: visit.account }),
  });
  if (!r.ok) throw new Error(`count ${r.status}`);
  return true;
}

export default async function handler(req, res) {
  const noStore = { "cache-control": "no-store" };
  if (req.method !== "POST") return send(res, 405, { error: "Use POST." }, { allow: "POST" });
  if (!fromHere(req.headers)) return send(res, 403, { ok: false }, noStore);
  const visit = visitOf(await readBody(req));
  if (!visit) return send(res, 400, { ok: false }, noStore);
  try {
    await addVisit(process.env, visit);
  } catch (err) {
    /* The kind of trouble only. */
    console.log(`visit: stopped (${err && err.name ? err.name : "error"}: ${String((err && err.message) || "").slice(0, 40)})`);
  }
  return send(res, 200, { ok: true }, noStore);
}
