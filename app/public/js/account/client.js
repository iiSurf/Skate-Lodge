/* The one Supabase client for the page, made from /api/config (the project's address and publishable key). Passwords go
   from the page straight to Supabase's sign-in service; our own server never sees one (SECURITY.md section 2).
   Resolves to null when accounts aren't switched on here, or the library isn't on the page. */

let made = null;
let trouble = null;

/* Why the last getClient() gave null: "signal" (its settings couldn't be fetched), "off" (accounts aren't switched on
   here, or the library isn't on the page), or null. So a page can tell a signed-in skater with no signal apart from a
   site with no accounts (bug hunt, 2026-12-03). */
export const clientTrouble = () => trouble;

export function getClient() {
  if (!made) {
    made = (async () => {
      if (!window.supabase?.createClient) {
        /* Asked before the library ran: not an answer to keep for as long as the page is open (2026-12-26). */
        made = null;
        trouble = "off";
        return null;
      }
      let config;
      try {
        config = await (await fetch("/api/config")).json();
      } catch {
        /* No signal: ask again next time, so a save can still go out on this page when the signal comes back. */
        made = null;
        trouble = "signal";
        return null;
      }
      if (!config.accounts) {
        trouble = "off";
        return null;
      }
      /* PKCE: a link from our emails carries a one-time code that works only in the browser that asked for it, so nobody
         can sign a skater's phone into their own account by sending a link (the review of 2026-11-29). Links are read
         only on the account page; every other page ignores the address. */
      /* Said only now: a new try mustn't take back "no signal" while a page is still about to read it (2026-12-26). */
      trouble = null;
      return window.supabase.createClient(config.supabaseUrl, config.publishableKey, {
        auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: location.pathname === "/account" },
      });
    })();
  }
  return made;
}

