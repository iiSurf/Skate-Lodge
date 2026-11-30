/* GET /api/pwned?prefix=ABCDE: the breached-password check for signing up, without ever seeing a password.

   The page works out the password's SHA-1 itself and sends only its first 5 characters. This asks the public Pwned
   Passwords service (Have I Been Pwned's "range" method) for every breached password whose SHA-1 starts with those 5 and
   returns the list; the page compares the rest on the phone. The password, and its full fingerprint, never leave the phone.
   Supabase's own check is on the paid plan only (LOG.md, 2026-11-29). The fetch goes through the safe fetcher
   (SECURITY.md section 5), to one fixed address, with padding so the answer's size says nothing. */

import { safeFetch } from "../server/fetcher.js";
import { send, query } from "../server/http.js";

export const RANGE_URL = "https://api.pwnedpasswords.com/range/";

/* Only five hex characters, upper case: anything else is refused before any fetch. */
export function cleanPrefix(v) {
  const p = String(v || "").toUpperCase();
  return /^[0-9A-F]{5}$/.test(p) ? p : null;
}

export async function rangeFor(prefix, fetcher = safeFetch) {
  const r = await fetcher(RANGE_URL + prefix, {
    accept: ["text/plain"],
    maxBytes: 2 * 1024 * 1024,
    timeoutMs: 8000,
    maxRedirects: 0,
    headers: { "add-padding": "true" },
    userAgent: "SkateLodge-password-check/0.1",
  });
  /* Each line is SUFFIX:COUNT. Only lines of that shape are passed on; padding lines (count 0) are kept, as they should be. */
  return r.text
    .split(/\r?\n/)
    .filter((line) => /^[0-9A-F]{35}:\d{1,10}$/.test(line))
    .join("\n");
}

export default async function handler(req, res) {
  if (req.method !== "GET") return send(res, 405, { error: "Use GET." }, { allow: "GET" });
  const prefix = cleanPrefix(query(req).get("prefix"));
  if (!prefix) return send(res, 400, { error: "Send five hex characters." }, { "cache-control": "no-store" });
  try {
    const text = await rangeFor(prefix);
    res.statusCode = 200;
    res.setHeader("content-type", "text/plain; charset=utf-8");
    /* The same 5 characters always give the same list, so it can be kept for a day by the browser and Vercel. */
    res.setHeader("cache-control", "public, max-age=86400, s-maxage=86400");
    res.end(text);
  } catch (err) {
    console.error("pwned range failed:", err && err.message);
    send(res, 503, { error: "The password check isn't available right now." }, { "cache-control": "no-store" });
  }
}
