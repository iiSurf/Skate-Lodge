/* The bell's inbox, kept for 2 minutes in this tab (sessionStorage), so moving between pages doesn't ask the server each
   time (the review of 2026-11-30). Kept with the account it belongs to, and given back only to that same account: after
   signing out, or signing in as someone else in this tab, the last account's inbox was shown for up to 2 minutes, even
   with no one signed in (bug hunt, 2026-12-03). Pure apart from the storage it's given, so it can be tested. */

export const CACHE = "skatelodge.bell.cache.v1";
export const FRESH_MS = 2 * 60 * 1000;

export function cachedInbox(user, { storage = globalThis.sessionStorage, now = Date.now() } = {}) {
  if (!user) return null;
  try {
    const c = JSON.parse(storage.getItem(CACHE) || "null");
    const fresh = c && typeof c.at === "number" && c.at <= now && now - c.at < FRESH_MS;
    return fresh && c.user === user && c.data && Array.isArray(c.data.items) ? c.data : null;
  } catch {
    return null;
  }
}

/* With no account (or nothing to keep), what was kept goes. */
export function rememberInbox(user, data, { storage = globalThis.sessionStorage, now = Date.now() } = {}) {
  try {
    if (user && data) storage.setItem(CACHE, JSON.stringify({ at: now, user, data }));
    else storage.removeItem(CACHE);
  } catch {}
}
