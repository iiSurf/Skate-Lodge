/* The one Supabase client for the page, made from /api/config (the project's address and publishable key). Passwords go
   from the page straight to Supabase's sign-in service; our own server never sees one (SECURITY.md section 2).
   Resolves to null when accounts aren't switched on here, or the library isn't on the page. */

let made = null;
let trouble = null;

/* Why the last getClient() gave null: "signal" (its settings couldn't be fetched), "off" (accounts aren't switched on
   here, or the library isn't on the page), or null. So a page can tell a signed-in skater with no signal apart from a
   site with no accounts (bug hunt, 2026-12-03). */
export const clientTrouble = () => trouble;

/* The site's settings, asked for once a page: signing in, alerts and messages each asked again (the sweep, 2026-12-30). With no signal
   it's asked for anew next time. */
let settings = null;
export const siteConfig = () => (settings ??= fetch("/api/config").then((r) => r.json()).catch((e) => {
  settings = null;
  throw e;
}));

export function getClient() {
  if (!made) {
    /* Asked before the library ran: not an answer to keep for as long as the page is open (2026-12-26). */
    if (!window.supabase?.createClient) {
      trouble = "off";
      return Promise.resolve(null);
    }
    made = (async () => {
      let config;
      try {
        config = await siteConfig();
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

