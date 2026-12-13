/* The server's only way to fetch something from the internet (SECURITY.md section 5).

   - https only, on its normal port, checked by checkUrl before anything is sent.
   - The name is resolved and every address it resolves to must be public; the connection is made to the address that was
     checked, so a name cannot pass the check and then point somewhere private (DNS rebinding).
   - At most three redirects, each one checked again the same way.
   - A time limit for the whole fetch, a size limit counted as the bytes arrive, and only the content types asked for.
   - No cookies, no sign-in, and a plain client name.
   - onlyHosts (optional): exact host names the first address and every redirect must stay on (the page reader).

   The network part (transport) is passed in so the tests can check the rules without the internet. */

import https from "node:https";
import { lookup as dnsLookup } from "node:dns";
import { isIP } from "node:net";
import { checkUrl, isPublicAddress } from "./net.js";

export const FETCH_DEFAULTS = {
  timeoutMs: 20000,
  /* Bremerton's whole calendar was 5.6 MB on 2026-11-15, so the limit leaves room for it to grow. */
  maxBytes: 8 * 1024 * 1024,
  maxRedirects: 3,
  accept: ["text/calendar", "text/plain"],
  userAgent: "SkateLodge-schedule-reader/0.1",
};

/* A lookup for node's https that refuses any name resolving to a non-public address. */
export function guardedLookup(hostname, options, callback) {
  dnsLookup(hostname, { all: true }, (err, addresses) => {
    if (err) return callback(err);
    const list = Array.isArray(addresses) ? addresses : [{ address: addresses, family: isIP(addresses) }];
    if (!list.length || list.some((a) => !isPublicAddress(a.address))) {
      const e = new Error("That address points inside a private network.");
      e.code = "EPRIVATE";
      return callback(e);
    }
    if (options && options.all) return callback(null, list);
    callback(null, list[0].address, list[0].family);
  });
}

/* The real network: one GET, no redirect following (safeFetch does that), the body handed over as it arrives. */
export function httpsTransport(url, { headers, signal }) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method: "GET", headers, lookup: guardedLookup, signal, agent: false }, (res) => {
      resolve({ status: res.statusCode, headers: res.headers, body: res });
    });
    req.on("error", reject);
    req.end();
  });
}

/* Fetches a checked address and returns { url, status, contentType, text }. Throws an Error with a plain reason otherwise. */
export async function safeFetch(rawUrl, opts = {}) {
  const o = { ...FETCH_DEFAULTS, ...opts };
  const transport = o.transport || httpsTransport;
  const controller = new AbortController();
  /* The body being read, closed on every way out (redirect, refusal, error, timeout) so nothing keeps reading after we have
     stopped (the page reader's review, 2026-12-13). */
  let body = null;
  let finished = false;
  const timer = setTimeout(() => {
    controller.abort();
    close(body);
  }, o.timeoutMs);
  /* Made once, before anything is awaited, so it cannot miss the abort: every wait below races it, and a transport or body
     that ignores the abort cannot hold the fetch past the time limit (second review, 2026-12-13). */
  const stopped = new Promise((_, reject) => {
    if (controller.signal.aborted) reject(new Error("aborted"));
    else controller.signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
  });
  stopped.catch(() => {});
  try {
    if (o.onlyHosts !== undefined && !Array.isArray(o.onlyHosts)) throw new Error("The list of sites that may be read is not a list.");
    let url = checkUrl(rawUrl);
    const origin = url.origin;
    for (let hop = 0; ; hop++) {
      /* The page reader passes the one host it may visit: the first address and every redirect must stay on it. */
      if (Array.isArray(o.onlyHosts) && !o.onlyHosts.includes(url.hostname.toLowerCase())) throw new Error("That address is not on the list of sites that may be read.");
      /* The extra headers (the Google key) go only to the address first asked for: a redirect to another scheme, host or port
         gets none, so a redirect can never carry the key somewhere else (second look, 2026-12-05). */
      const extra = url.origin === origin ? o.headers || {} : {};
      if (controller.signal.aborted) throw new Error("aborted");
      const asked = Promise.resolve(transport(url.href, {
        /* Extra headers (an API key) go in headers, never in the address, so they cannot end up in a log. */
        headers: { ...extra, "user-agent": o.userAgent, accept: o.accept.join(", "), "accept-encoding": "identity" },
        signal: controller.signal,
      }));
      /* An answer that arrives after the time limit is closed unread. */
      asked.then((late) => controller.signal.aborted && late && close(late.body), () => {});
      const res = await Promise.race([stopped, asked]);
      body = res.body;
      if (res.status >= 300 && res.status < 400 && res.headers.location) {
        close(body);
        if (hop >= o.maxRedirects) throw new Error(`More than ${o.maxRedirects} redirects.`);
        url = checkUrl(new URL(res.headers.location, url).href);
        continue;
      }
      if (res.status !== 200) {
        close(body);
        const status = Number(res.status);
        throw new Error(Number.isInteger(status) && status >= 100 && status <= 599 ? `The server answered ${status}.` : "The server's answer was not readable.");
      }
      const type = String(res.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
      if (!o.accept.includes(type)) {
        close(body);
        /* Only a type that looks like a type is echoed: the header is the site's own text (the page reader's review). */
        throw new Error(/^[a-z]+\/[a-z0-9.+-]{1,30}$/i.test(type) ? `Not the kind of file expected (the server sent ${type}).` : "Not the kind of file expected.");
      }
      const declared = Number(res.headers["content-length"]);
      if (declared > o.maxBytes) {
        close(body);
        throw new Error("The file is too big.");
      }
      /* A body that stalls is not waited on past the time limit, whatever kind of body it is. */
      const text = await Promise.race([readLimited(body, o.maxBytes), stopped]);
      finished = true;
      return { url: url.href, status: 200, contentType: type, cacheControl: String(res.headers["cache-control"] || ""), text };
    }
  } catch (err) {
    if (controller.signal.aborted) throw new Error("The fetch took too long.");
    throw err;
  } finally {
    clearTimeout(timer);
    if (!finished) close(body);
  }
}

/* Stops a body for good: a stream is destroyed, an async generator is returned. Never throws. */
function close(body) {
  try {
    if (!body) return;
    if (typeof body.destroy === "function") body.destroy();
    else if (typeof body.return === "function") body.return().catch(() => {});
  } catch {
    /* already closed */
  }
}

/* Reads a body (an async iterable of chunks) as UTF-8, stopping as soon as it passes the limit. */
async function readLimited(body, maxBytes) {
  const chunks = [];
  let size = 0;
  for await (const chunk of body) {
    const buf = typeof chunk === "string" ? Buffer.from(chunk) : Buffer.from(chunk);
    size += buf.length;
    if (size > maxBytes) {
      if (typeof body.destroy === "function") body.destroy();
      throw new Error("The file is too big.");
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString("utf8");
}
