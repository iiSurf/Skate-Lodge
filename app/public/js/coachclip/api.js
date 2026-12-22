/* Talking to /api/coach-clip (server/clips.js) for "send a jump to your coach". The page sends its sign-in (two-step
   sign-in only: a sign-in without the code gets nothing) and the database decides. On this computer with no Supabase
   settings, the server has made-up accounts instead (glidepenguin, rowan_edges, sam_stranger): the page signs in as one
   of them, chosen with ?as= in the address, and never anywhere else. */

import { getClient } from "../account/client.js";

let config = null;
async function siteConfig() {
  if (!config) {
    config = fetch("/api/config").then((r) => r.json()).catch(() => {
      config = null;
      return {};
    });
  }
  return config;
}

/* The local made-up account this page plays, on this computer only. */
const LOCAL = new Set(["glidepenguin", "rowan_edges", "sam_stranger"]);
function localAs(fallback) {
  const asked = new URLSearchParams(location.search).get("as");
  return LOCAL.has(asked) ? asked : fallback;
}

/* The sign-in to send, or null: a two-step sign-in's token, or a local made-up account where the site has them. */
export async function clipToken(localFallback) {
  const sb = await getClient();
  if (sb) {
    const { data } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (data?.currentLevel !== "aal2") return null;
    const { data: s } = await sb.auth.getSession();
    return s?.session?.access_token || null;
  }
  const c = await siteConfig();
  return c.localClips ? `local:${localAs(localFallback)}` : null;
}

/* One ask. Resolves to the server's answer, { ok: false, why: "signin" } with no sign-in, or { ok: false, why: "signal" }. */
export async function clipCall(what, body = {}, { as = "glidepenguin" } = {}) {
  const token = await clipToken(as);
  if (!token) return { ok: false, why: "signin" };
  try {
    const r = await fetch("/api/coach-clip", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ ...body, do: what }),
      cache: "no-store",
      /* A send sheet waits for its answer, so an answer that never comes counts as no signal. */
      signal: AbortSignal.timeout(60000),
    });
    const j = await r.json().catch(() => null);
    return j && typeof j === "object" ? j : { ok: false, why: "server" };
  } catch {
    return { ok: false, why: "signal" };
  }
}

/* After an unlink, a block or deleting an account, the files those ended are deleted now rather than at the job's next
   run. Needs no sign-in: the server only deletes what's already on its list. */
export function ringSweep() {
  fetch("/api/coach-clip", { method: "POST", headers: { "content-type": "application/json" }, body: '{"do":"sweep"}', keepalive: true }).catch(() => {});
}

/* Sends the clip to its upload link, with progress (0 to 1). Only to our own site or our Storage (the page's security
   policy allows no other address anyway). */
export function upload(url, blob, onProgress) {
  return new Promise((resolve) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    x.setRequestHeader("content-type", blob.type || "video/mp4");
    x.setRequestHeader("x-upsert", "false");
    x.upload.onprogress = (e) => (alive(), e.lengthComputable && onProgress?.(e.loaded / e.total));
    x.onload = () => resolve(x.status >= 200 && x.status < 300);
    /* Given up on after 30 seconds without any progress. */
    let idle = 0;
    const alive = () => (clearTimeout(idle), (idle = setTimeout(() => x.abort(), 30000)));
    x.onerror = x.onabort = () => resolve(false);
    x.onloadend = () => clearTimeout(idle);
    alive();
    x.send(blob);
  });
}

/* Words for what the server said no to. */
export const SAY = {
  coach: "That coach isn't linked with you any more.",
  kind: "That didn't go through. Try again in a minute.",
  size: "Clips can be up to 50 MB. Trim it in Photos first, around the jump.",
  length: "Clips can be up to 20 seconds. Trim it in Photos first, around the jump.",
  fps: "Only clips filmed at 60 frames a second can be sent.",
  type: "This clip couldn't be read as a video, so it wasn't sent.",
  location: "This clip's location couldn't be removed, so it wasn't sent.",
  dates: "This clip's filming time couldn't be removed, so it wasn't sent.",
  missing: "The clip didn't arrive. Try again with a better signal.",
  kept: "You have 20 clips with your coaches already. Delete one to send another.",
  today: "That's 5 clips today, the most for one day. Try again tomorrow.",
  points: "Jump Lab didn't find you in enough frames of this jump to send it.",
  facts: "That didn't go through. Try again in a minute.",
  signin: "Sign in with your code first.",
  signal: "No signal. Try again when you have one.",
  gone: "That send ran out. Try again.",
  words: "Replies are 1 to 280 characters, in plain words.",
  many: "That's 5 replies on this clip, the most for one.",
  clip: "This clip has been deleted.",
};
export const say = (why) => SAY[why] || "That didn't go through. Try again in a minute.";
