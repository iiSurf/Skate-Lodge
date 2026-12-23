/* POST /api/start { token }: after the robot check, a ticket for one new account (server/start.js). */

import { send } from "../server/http.js";
import { startTicket } from "../server/start.js";

const MAX_BODY = 4096;

async function readToken(req) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) return req.body.token;
  let text = "";
  for await (const c of req) if ((text += c).length > MAX_BODY) return null;
  try {
    return JSON.parse(text || "{}")?.token;
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  const noStore = { "cache-control": "no-store" };
  if (req.method !== "POST") return send(res, 405, { error: "Use POST." }, { allow: "POST" });
  try {
    return send(res, 200, await startTicket(process.env, await readToken(req)), noStore);
  } catch (err) {
    /* The kind of trouble only: never a token, a key or who. */
    console.log(`start: stopped (${err && err.name ? err.name : "error"}: ${String((err && err.message) || "").slice(0, 60)})`);
    return send(res, 503, { ok: false, why: "server" }, noStore);
  }
}
