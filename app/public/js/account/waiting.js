/* What this phone still has to send to the account (the owner, 2026-12-03: "nothing waits on the phone longer than it
   must"). Kept on the phone only, and no network here, so every page can check it for the cost of reading one value.

   - at: when the newest change not yet sent was made. Any page sends it at the next chance (frame.js).
   - user: the account this phone last synced with, when a deletion was made here. Deletions are sent only while signed
     in to that same account, and kept until then, so on a shared phone one person's deletions never reach another
     person's account.
   - sessions, jumps, programs, pages: ids deleted here, sent before anything is brought down, so a deletion made with no
     signal is never undone by the next sync. A cleared plan (plan: true) is the same. A journal page's id is its
     program's id and its day (journal/model.js), never what was written.
   - kept: nothing new waits, only records the account wouldn't take at the last sync. The cloud goes on saying so, and
     every sync tries them again, but no page starts a sync only for them. Left out when it isn't so.
   Only ids and times: never what was logged. "Sign out and clear this phone" removes it. */

import { WAITING_KEY, CHANGED } from "../frame/cloud.js";

export { WAITING_KEY };
const MAX = 500;

const ids = (list) => (Array.isArray(list) ? [...new Set(list.filter((x) => typeof x === "string" && x && x.length <= 80))].slice(-MAX) : []);

/* What's waiting, always in the same shape. */
export function clean(w) {
  const o = w && typeof w === "object" ? w : {};
  return {
    at: typeof o.at === "string" ? o.at : null,
    user: typeof o.user === "string" ? o.user : null,
    sessions: ids(o.sessions),
    jumps: ids(o.jumps),
    programs: ids(o.programs),
    pages: ids(o.pages),
    plan: o.plan === true,
    /* Why the last try didn't send it: "signal" (the account couldn't be reached) or "account" (it was reached, and
       didn't take it). The cloud's words say which (frame/cloud.js), so a refusal is never blamed on signal. */
    why: o.why === "signal" || o.why === "account" ? o.why : null,
    ...(o.kept === true && typeof o.at === "string" ? { kept: true } : {}),
  };
}

export function readWaiting(storage = globalThis.localStorage) {
  try {
    return clean(JSON.parse(storage.getItem(WAITING_KEY) || "null"));
  } catch {
    return clean(null);
  }
}

const empty = (w) => !w.at && !w.sessions.length && !w.jumps.length && !w.programs.length && !w.pages.length && !w.plan;

/* A time to compare with: a change dated after this phone's clock (the clock was moved back since) counts as sent once
   a sync succeeds, or it would wait, and be tried, until the clock caught up (the separate review, 2026-12-03). */
const nowIso = () => new Date().toISOString();

function write(w, storage) {
  try {
    if (empty(w)) storage.removeItem(WAITING_KEY);
    else storage.setItem(WAITING_KEY, JSON.stringify(w));
  } catch {
    /* no storage: the regular sync on opening Practice or Jump Lab still sends saves */
  }
  /* The cloud beside You (frame.js) looks again. */
  if (typeof dispatchEvent === "function") dispatchEvent(new Event(CHANGED));
}

/* Whether any page should try sending now. */
export function somethingWaiting(storage = globalThis.localStorage) {
  const w = readWaiting(storage);
  return Boolean(w.at) && !w.kept;
}

/* A change was saved on this phone. A deletion also notes what was deleted, and for which account (`user`: the account
   this phone last synced with). With no such account, nothing of it is in an account, so only the time is noted. A
   deletion for another account than the one already noted replaces those. */
export function noteChange({ session, jump, program, page, plan = false, user = null, now = new Date().toISOString() } = {}, storage = globalThis.localStorage) {
  let w = readWaiting(storage);
  const deleting = Boolean(user && (session || jump || program || page || plan));
  if (deleting && w.user !== user) w = { ...w, user, sessions: [], jumps: [], programs: [], pages: [], plan: false };
  w.at = now;
  delete w.kept;
  if (deleting && session) w.sessions = ids([...w.sessions, session]);
  if (deleting && jump) w.jumps = ids([...w.jumps, jump]);
  if (deleting && program) w.programs = ids([...w.programs, program]);
  if (deleting && page) w.pages = ids([...w.pages, page]);
  if (deleting && plan) w.plan = true;
  write(w, storage);
}

/* Nothing can be sent now (no account here, or the skater hasn't said yes to moving this phone's data in): stop trying
   from every page. Deletions stay until that account syncs, and the regular sync on opening Practice or Jump Lab sends
   any saves then. */
export function stopTrying(storage = globalThis.localStorage) {
  const { kept, ...w } = readWaiting(storage);
  write({ ...w, at: null, why: null }, storage);
}

/* A try that didn't send it, and why ("signal" or "account"). */
export function noteTry(why, storage = globalThis.localStorage) {
  const w = readWaiting(storage);
  if (w.at) write({ ...w, why }, storage);
}

/* A sync that began at `startedAt`, with `sent` (what was waiting when it began) succeeded for `user`. Forgets what it
   sent, and keeps anything changed while it ran. Deletions noted for another account stay for that account. With
   `refused` (the account turned down a deletion), it keeps waiting, so every page tries again and the cloud says the
   account didn't take it. With `kept` (it wouldn't take some records), the cloud says the same, without the trying. */
export function settle({ sent, startedAt, user, refused = false, kept = false }, storage = globalThis.localStorage) {
  const now = readWaiting(storage);
  const changedSince = now.at && now.at > startedAt && now.at <= nowIso();
  const at = changedSince ? now.at : refused || kept ? now.at || startedAt : null;
  const why = changedSince || !at ? null : "account";
  const only = kept && !refused && !changedSince ? { kept: true } : {};
  delete now.kept;
  if (now.user !== user) return write({ ...now, at, why, ...only }, storage);
  const gone = (list, done) => list.filter((x) => !done.includes(x));
  write({
    at,
    user: now.user,
    sessions: gone(now.sessions, sent.sessions),
    jumps: gone(now.jumps, sent.jumps),
    programs: gone(now.programs, sent.programs || []),
    pages: gone(now.pages, sent.pages || []),
    plan: now.plan && !sent.plan,
    why,
    ...only,
  }, storage);
}
