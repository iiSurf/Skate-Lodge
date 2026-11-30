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
        return null;
      }
      if (!config.accounts) return null;
      return window.supabase.createClient(config.supabaseUrl, config.publishableKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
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
