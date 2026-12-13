/* /api/kraken-calendar: the rows the Kraken rink's two calendar pages showed a real browser, sent by the scheduled workflow
   .github/workflows/kraken-calendar.yml. Only a caller with the job's secret gets in ("Authorization: Bearer <secret>", the
   same JOB_SECRET as /api/refresh). Everyone else gets 401 and nothing runs.

   GET:  { on }: whether the browser should visit at all (the page_reader switch is on and a calendar source is approved).
   POST: { calendars: [{ name: "public" | "freestyle", rows: [{ date, time, title }] } or { name, problem }] }, at most
         512 KB. Every row is checked by server/kraken.js before anything is saved; see checkCalendarRows. The answer
         says only whether each calendar was saved, with counts and our own short reasons, never the rows. */

import { createStore } from "../server/store.js";
import { saveCalendarPost, calendarWanted, checkPost, POST_LIMITS } from "../server/kraken.js";
import { send, hasSecret } from "../server/http.js";

const NO_STORE = { "cache-control": "no-store" };

/* The body as JSON, refused past the size limit while it arrives. */
export function readJson(req, limit = POST_LIMITS.bytes) {
  return new Promise((resolve, reject) => {
    if (!/^application\/json\b/i.test(String(req.headers["content-type"] || ""))) return reject(new Error("Send JSON."));
    const declared = Number(req.headers["content-length"]);
    if (Number.isFinite(declared) && declared > limit) return reject(new Error("Too big."));
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) {
        req.destroy();
        return reject(new Error("Too big."));
      }
      chunks.push(c);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new Error("Not JSON."));
      }
    });
    req.on("error", () => reject(new Error("The upload failed.")));
  });
}

export default async function handler(req, res, { store } = {}) {
  if (req.method !== "POST" && req.method !== "GET") return send(res, 405, { error: "Use POST." }, { allow: "POST, GET", ...NO_STORE });
  if (!hasSecret(req, process.env.JOB_SECRET)) return send(res, 401, { error: "Not allowed." }, NO_STORE);
  try {
    const s = store || createStore();
    if (req.method === "GET") return send(res, 200, { on: await calendarWanted(s) }, NO_STORE);
    let body;
    try {
      body = await readJson(req);
    } catch (err) {
      return send(res, 400, { error: err.message }, NO_STORE);
    }
    try {
      checkPost(body);
    } catch (err) {
      return send(res, 400, { error: err.message }, NO_STORE);
    }
    return send(res, 200, await saveCalendarPost({ store: s, body }), NO_STORE);
  } catch (err) {
    console.error("kraken-calendar failed:", err && err.message);
    return send(res, 500, { error: "The job failed." }, NO_STORE);
  }
}
