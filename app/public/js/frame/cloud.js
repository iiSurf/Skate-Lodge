/* The cloud beside You (the owner, 2026-12-03: "I love the cloud icon idea", "one single snowflake with the cloud",
   "Snowflake in the cloud"; design/save-cloud.html). It shows only while something on this phone hasn't reached the
   skater's account; when everything is there, nothing shows. Reads this phone's storage only: no network, no page,
   so every page can ask for the cost of reading a few stored values, and tests can ask without a browser. */

export const WAITING_KEY = "skatelodge.waiting.v1"; // account/waiting.js
export const SYNC_KEY = "skatelodge.sync.v1"; // account/sync.js
export const PRACTICE_KEY = "skatelodge.practice.v1"; // practice.js
/* The skater said "No" to moving this phone's log into their account: the cloud doesn't ask again for that account. */
export const SAID_NO_KEY = "skatelodge.movein.no";
/* The event waiting.js sends on this page whenever what's waiting changes. */
export const CHANGED = "skatelodge:waiting";
/* A save normally reaches the account a second or two after Save. Waiting this long first means the cloud never flickers
   after a save that goes through. */
export const QUIET_MS = 10000;

const read = (storage, key) => {
  try {
    return JSON.parse(storage.getItem(key) || "null");
  } catch {
    return null;
  }
};

/* Who is signed in on this phone, and whether two-step sign-in is finished, from the session the Supabase library keeps
   under "sb-<project>-auth-token" (the user, and the access token, whose middle part says "aal2" once the code was
   given). Read here only; never sent anywhere. Null when nobody is signed in or it can't be read. */
export function storedSession(storage = globalThis.localStorage) {
  try {
    for (const key of Object.keys(storage)) {
      if (!/^sb-[a-z0-9]+-auth-token$/.test(key)) continue;
      const s = read(storage, key);
      const user = s?.user?.id;
      if (typeof user !== "string" || !user) continue;
      let aal = null;
      try {
        const part = String(s.access_token || "").split(".")[1] || "";
        aal = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "="))).aal || null;
      } catch {
        /* can't tell: not finished */
      }
      return { user, ready: aal === "aal2" };
    }
  } catch {
    /* no storage */
  }
  return null;
}

/* What the cloud says, from plain facts: "waiting" (it goes when there's signal), "ask" (signed in, but this phone's log
   was never moved into the account), or null (nothing shows). recheckAt is when a quiet change becomes worth showing.
   - user: who is signed in with two-step sign-in finished, or null.
   - lastUser: the account this phone last synced with.
   - at: when the newest change not yet sent was made (waiting.js).
   - hasLog: whether this phone has a practice log or jumps of its own.
   - saidNo: the account that said "No" to moving them in. */
export function cloudState({ user, lastUser, at, hasLog, saidNo, now = Date.now() }) {
  if (!user) return { state: null };
  if (lastUser !== user) return { state: hasLog && saidNo !== user ? "ask" : null };
  if (!at) return { state: null };
  const due = Date.parse(at) + QUIET_MS;
  if (!Number.isFinite(due) || now >= due) return { state: "waiting" };
  return { state: null, recheckAt: due };
}

/* The same facts, read from this phone. hasLog covers the practice log; jumps (kept in IndexedDB) are counted by the
   page only when that's the one thing left to know. */
export function phoneFacts(storage = globalThis.localStorage, now = Date.now()) {
  const session = storedSession(storage);
  const log = read(storage, PRACTICE_KEY);
  let saidNo = null;
  try {
    saidNo = storage.getItem(SAID_NO_KEY);
  } catch {}
  return {
    user: session?.ready ? session.user : null,
    lastUser: read(storage, SYNC_KEY)?.user ?? null,
    at: read(storage, WAITING_KEY)?.at ?? null,
    hasLog: Boolean(log && ((Array.isArray(log.sessions) && log.sessions.length) || (Array.isArray(log.plan?.items) && log.plan.items.length))),
    saidNo,
    now,
  };
}

/* The words, the same on the sheet and above Your sessions and Your jumps. */
export const WORDS = {
  waiting: { title: "On this phone for now", line: "It goes to your account when you have signal." },
  ask: { title: "On this phone for now", line: "To keep it in your account too, say yes on the You page." },
};

/* "2 sessions and 1 jump haven't reached your account yet." Changes with nothing to count (a plan, a deletion) get the
   plain sentence. */
export function waitingSentence(sessions, jumps) {
  const n = (k, one) => `${k} ${one}${k === 1 ? "" : "s"}`;
  const parts = [sessions ? n(sessions, "session") : "", jumps ? n(jumps, "jump") : ""].filter(Boolean);
  if (!parts.length) return "Your latest changes haven't reached your account yet.";
  return `${parts.join(" and ")} ${sessions + jumps === 1 ? "hasn't" : "haven't"} reached your account yet.`;
}
