/* GET /api/pwned?prefix=ABCDE: the breached-password check for signing up, without ever seeing a password.

   The page works out the password's SHA-1 itself and sends only its first 5 characters. This asks the public Pwned
   Passwords service (Have I Been Pwned's "range" method) for every breached password whose SHA-1 starts with those 5 and
   returns the list; the page compares the rest on the phone. The password, and its full fingerprint, never leave the phone.
   Supabase's own check is on the paid plan only (LOG.md, 2026-11-29). The fetch goes through the safe fetcher
   (SECURITY.md section 5), to one fixed address, with padding so the answer's size says nothing.

   Nothing is cached, here, at Vercel or in the browser (the review of 2026-11-29): with few sign-ups, a cached answer
   would tell anyone who asks for every prefix which one was checked today, and so 5 characters of a new skater's
   password fingerprint. */

import { safeFetch } from "../server/fetcher.js";
import { send } from "../server/http.js";

export const RANGE_URL = "https://api.pwnedpasswords.com/range/";

/* Only five hex characters: anything else is refused before any fetch. Checked before upper-casing, because some
   characters become hex letters when upper-cased (the ligature "ﬀ" becomes "FF"). */
export function cleanPrefix(v) {
  const p = String(v ?? "");
  return /^[0-9A-Fa-f]{5}$/.test(p) ? p.toUpperCase() : null;
}

/* The whole question must be exactly prefix=XXXXX, nothing added. */
export function prefixFromUrl(url) {
  const q = new URL(url, "http://local").search;
  const m = /^\?prefix=([0-9A-Fa-f]{5})$/.exec(q);
  return m ? m[1].toUpperCase() : null;
}

/* A padded answer has 800 to 1,000 lines (Have I Been Pwned's docs, read 2026-11-29). Far fewer means something is
   wrong, and passing it on would let every password through. */
export const MIN_LINES = 100;

export async function rangeFor(prefix, fetcher = safeFetch) {
  const r = await fetcher(RANGE_URL + prefix, {
    accept: ["text/plain"],
    maxBytes: 256 * 1024,
    timeoutMs: 8000,
    maxRedirects: 0,
    headers: { "add-padding": "true" },
    userAgent: "SkateLodge-password-check/0.1",
  });
  /* Each line is SUFFIX:COUNT. Only lines of that shape are passed on; padding lines (count 0) are kept, as they should be. */
  const lines = r.text.split(/\r?\n/).filter((line) => /^[0-9A-F]{35}:\d{1,10}$/.test(line));
  if (lines.length < MIN_LINES) throw new Error("The answer didn't look like a list of breached passwords.");
  return lines.join("\n");
}

export default async function handler(req, res) {
  if (req.method !== "GET") return send(res, 405, { error: "Use GET." }, { allow: "GET" });
  const prefix = prefixFromUrl(req.url);
  if (!prefix) return send(res, 400, { error: "Send five hex characters." }, { "cache-control": "no-store" });
  try {
    const text = await rangeFor(prefix);
    res.statusCode = 200;
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.setHeader("cache-control", "no-store");
    res.end(text);
  } catch (err) {
    console.error("pwned range failed:", err && err.message);
    send(res, 503, { error: "The password check isn't available right now." }, { "cache-control": "no-store" });
  }
}
