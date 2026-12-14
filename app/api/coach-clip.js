/* POST /api/coach-clip: send a jump to your coach (server/clips.js has the steps and the reasons). The body is JSON,
   { do: "...", ... }, at most 1.5 MB (a jump's skeleton points); the caller's sign-in comes as "Authorization: Bearer".
   "sweep" needs no sign-in: it only deletes files already on the list to delete, at most every 10 seconds, so a page
   can ask for it right after an unlink, a block or deleting an account.

   On this computer only, with no Supabase settings, GET and PUT here are the local stand-ins for Storage's signed
   links (server/clips.js, localClips). With Supabase set, they are refused. */

import { send } from "../server/http.js";
import { act, clipsFor, drainTrash, Refused } from "../server/clips.js";

const MAX_BODY = 1.5 * 1024 * 1024;

async function readJson(req) {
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

/* Each server copy asks the database at most once every 10 seconds, before anything else, so a stranger repeating
   "sweep" costs one small database write per copy per 10 seconds, not one per request (security review, 2026-12-13). */
let lastSweep = 0;
async function sweep(clips) {
  if (Date.now() - lastSweep < 10000) return;
  lastSweep = Date.now();
  if (clips.kind === "supabase") {
    const go = await clips.admin.rpc("claim_job", { p_name: "clip-sweep", p_every: "10 seconds" }).catch(() => false);
    if (go !== true) return;
  }
  await drainTrash(clips);
}

/* The local stand-in for a signed link: a PUT to upload, a GET to watch (with ranges, so a video can seek). */
async function localLink(req, res, clips) {
  const q = new URL(req.url, "http://local").searchParams;
  if (req.method === "PUT") {
    const path = clips.allowed(q, "put");
    if (!path) return send(res, 403, { error: "This link has run out." });
    const status = await clips.put(path, req);
    return send(res, status, { ok: status === 200 });
  }
  const path = clips.allowed(q, "get");
  const size = path ? clips.size(path) : null;
  if (size == null) return send(res, 403, { error: "This link has run out." });
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ""));
  let start = 0, end = size - 1;
  if (m && (m[1] || m[2])) {
    if (m[1]) (start = Number(m[1])), (end = m[2] ? Math.min(size - 1, Number(m[2])) : size - 1);
    else (start = Math.max(0, size - Number(m[2]))), (end = size - 1);
    if (start > end) return send(res, 416, { error: "range" });
    res.statusCode = 206;
    res.setHeader("content-range", `bytes ${start}-${end}/${size}`);
  } else res.statusCode = 200;
  res.setHeader("content-type", "video/mp4");
  res.setHeader("accept-ranges", "bytes");
  res.setHeader("content-length", String(end - start + 1));
  res.setHeader("cache-control", "no-store");
  res.setHeader("content-disposition", "inline");
  clips.stream(path, start, end).pipe(res);
}

export default async function handler(req, res) {
  let clips;
  try {
    clips = clipsFor();
  } catch {
    return send(res, 503, { error: "Not available here." });
  }
  if ((req.method === "GET" || req.method === "PUT") && clips.kind === "local") {
    try {
      return await localLink(req, res, clips);
    } catch {
      return send(res, 500, { error: "That didn't work." });
    }
  }
  if (req.method !== "POST") return send(res, 405, { error: "Use POST." }, { allow: "POST" });
  const noStore = { "cache-control": "no-store" };
  try {
    /* A sweep is the 14 bytes {"do":"sweep"}: anything that says it's bigger than a skeleton is refused unread. */
    if (Number(req.headers["content-length"]) > MAX_BODY) throw new Refused(413, "big");
    const body = await readJson(req);
    if (body?.do === "sweep") {
      await sweep(clips).catch(() => {});
      return send(res, 200, { ok: true }, noStore);
    }
    const token = String(req.headers.authorization || "").replace(/^Bearer /, "");
    const out = await act(clips, token, body);
    return send(res, 200, out ?? { ok: false }, noStore);
  } catch (err) {
    if (err instanceof Refused) return send(res, err.status, { ok: false, why: err.why }, noStore);
    /* The kind of step only: never a path, a link, a token or a name. */
    console.log(`coach-clip: stopped (${err && err.name ? err.name : "error"}: ${String((err && err.message) || "").slice(0, 60)})`);
    return send(res, 500, { ok: false, why: "server" }, noStore);
  }
}
