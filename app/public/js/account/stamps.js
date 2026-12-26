/* When each small record on this phone was last changed here: the starred calendar sessions ("picks"), Choose my ice
   ("myice"), each skill page's ticked drills ("drills:<skill id>"), the settings ("settings"), your skates ("skates"), aches and rest ("aches"), punch cards ("punch"), warm-ups ("warmup"), the first-day setup ("firstday") and the report card's picks for next week ("weekpicks"). The sync compares this
   time with the account's copy: the later one wins whole (account/records.js). Only names and times, never the record.
   And tonight's plan ("plan"), so the newer of two plans is kept (sync.js).

   The times belong to the account this phone last synced them with (user). For any other account they mean nothing:
   on a shared phone, one person's recent change must never win over another person's records (the separate review,
   2026-12-06). No imports and no network, so any page can note a change for the cost of one write. "Sign out and clear
   this phone" removes it (account/clear.js). */

export const STAMPS_KEY = "skatelodge.stamps.v1";
const NAME = /^(plan|picks|myice|settings|skates|aches|punch|warmup|firstday|weekpicks|shopstars|drills:[a-z0-9.-]{1,120})$/;
const MAX = 600;

function read(storage) {
  try {
    const o = JSON.parse(storage.getItem(STAMPS_KEY) || "null");
    const times = (l) => Object.fromEntries((l && typeof l === "object" && !Array.isArray(l) ? Object.entries(l) : []).slice(-MAX).filter(([k, v]) => NAME.test(k) && typeof v === "string" && Number.isFinite(Date.parse(v))));
    return { user: typeof o?.user === "string" && o.user.length <= 80 ? o.user : null, at: times(o?.at), same: o && !o.same ? null : times(o?.same), sent: times(o?.sent) };
  } catch {
    return { user: null, at: {}, same: {}, sent: {} };
  }
}
function write(s, storage) {
  try {
    storage.setItem(STAMPS_KEY, JSON.stringify(s));
  } catch {
    /* no storage: the record isn't kept either */
  }
}

/* The times, for the account given: none when they belong to another account (or to none). Without an account, the
   phone's own. */
export function readStamps(storage = globalThis.localStorage, user = undefined) {
  const s = read(storage);
  return user === undefined || s.user === user ? s.at : {};
}

/* The account's time when this phone's copy and the account's were last the same, for this account. A list changed on both
   sides since then is put together, never replaced (records.js, 2026-12-26). null: kept by a version from before this. */
export function readSame(storage = globalThis.localStorage, user = undefined) {
  const s = read(storage);
  return s.user === user ? s.same : {};
}

/* The time this phone last sent each list with. An account that holds that time holds this phone's own copy, not another
   device's change, also when the answer was lost or the list changed here on the way. */
export const readSent = (storage = globalThis.localStorage, user = undefined) => (read(storage).user === user ? read(storage).sent : {});
export function noteSent(name, at, storage = globalThis.localStorage) {
  const s = read(storage);
  write({ ...s, sent: { ...s.sent, [name]: at } }, storage);
}

/* The account's time for a list, once this phone knows its own copy arrived; the list here may be newer already. */
export function agree(name, at, storage = globalThis.localStorage) {
  const s = read(storage);
  write({ ...s, same: { ...(s.same ?? s.at), [name]: at } }, storage);
}

/* The account these times were last kept for (null: none yet, a phone never synced). */
export const stampsUser = (storage = globalThis.localStorage) => read(storage).user;

/* The time of a change made now to a copy from `was`: always after it. On a device whose clock is behind the one the copy
   came from, the change looked older than what it changed, and the sync threw it away (sweep 3, 2026-12-23). Up to
   a second after it, seldom the same for two devices changing the same copy (sync.js settles it when it is). */
export function later(was, now = Date.now()) {
  const t = Date.parse(was) || 0;
  return new Date(now > t ? now : t + 1 + Math.floor(Math.random() * 1000)).toISOString();
}

/* Sets one record's time: now (a change made here), or the account's time (a copy brought down or sent). */
export function stamp(name, at = undefined, storage = globalThis.localStorage) {
  if (!NAME.test(name)) return;
  const s = read(storage);
  write({ user: s.user, at: { ...s.at, [name]: at ?? later(s.at[name]) }, same: at ? { ...(s.same ?? s.at), [name]: at } : s.same, sent: s.sent }, storage);
}

/* The sync with this account begins: times kept for another account are forgotten, so this account's records are
   never overwritten by them. */
export function claimStamps(user, storage = globalThis.localStorage) {
  const s = read(storage);
  if (s.user !== user) write({ user, at: {}, same: {}, sent: {} }, storage);
}
