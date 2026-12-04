/* The one Supabase client for the page, made from /api/config (the project's address and publishable key). Passwords go
   from the page straight to Supabase's sign-in service; our own server never sees one (SECURITY.md section 2).
   Resolves to null when accounts aren't switched on here, or the library isn't on the page. */

let made = null;

export function getClient() {
  if (!made) {
    made = (async () => {
      if (!window.supabase?.createClient) return null;
      let config;
      try {
        config = await (await fetch("/api/config")).json();
      } catch {
        /* No signal: ask again next time, so a save can still go out on this page when the signal comes back. */
        made = null;
        return null;
      }
      if (!config.accounts) return null;
      /* PKCE: a link from our emails carries a one-time code that works only in the browser that asked for it, so nobody
         can sign a skater's phone into their own account by sending a link (the review of 2026-11-29). Links are read
         only on the account page; every other page ignores the address. */
      return window.supabase.createClient(config.supabaseUrl, config.publishableKey, {
        auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: location.pathname === "/account" },
      });
    })();
  }
  return made;
}

/* The signed-in user, or null. */
export async function currentUser() {
  const sb = await getClient();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session?.user || null;
}
