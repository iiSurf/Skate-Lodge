/* POST /api/messages: read a chat, send a message, your own copy, or (the owner) a reported message. server/messages.js
   has the steps and the reasons. The body is JSON, { do: "...", ... }; the caller's sign-in comes as "Authorization:
   Bearer", and the database decides everything with it. */

import { send } from "../server/http.js";
import { act, Refused } from "../server/messages.js";

const MAX_BODY = 900 * 1024; // a photo; words are held to 2000 letters in server/messages.js

async function readJson(req) {
  if (Number(req.headers["content-length"]) > MAX_BODY) throw new Refused(413, "big");
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) return req.body;
  const chunks = [];
  let n = 0;
  for await (const c of req) {
    n += c.length;
    if (n > MAX_BODY) throw new Refused(413, "big");
    chunks.push(c);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    throw new Refused(400, "json");
  }
}

export default async function handler(req, res) {
  const noStore = { "cache-control": "no-store" };
  if (req.method !== "POST") return send(res, 405, { error: "Use POST." }, { allow: "POST" });
  if (!process.env.SUPABASE_URL) return send(res, 503, { ok: false, why: "server" }, noStore);
  try {
    const token = String(req.headers.authorization || "").replace(/^Bearer /, "");
    if (!token) throw new Refused(401, "signin");
    return send(res, 200, await act(process.env, token, await readJson(req)), noStore);
  } catch (err) {
    if (err instanceof Refused) return send(res, err.status, { ok: false, why: err.why }, noStore);
    /* The kind of trouble only: never a word, a name or a token. */
    console.log(`messages: stopped (${err && err.name ? err.name : "error"}: ${String((err && err.message) || "").slice(0, 60)})`);
    return send(res, 500, { ok: false, why: "server" }, noStore);
  }
}
