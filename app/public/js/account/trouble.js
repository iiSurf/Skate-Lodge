/* Why Supabase didn't answer a sign-in, when it's nothing the skater typed (sweep 4, 2026-12-25). A whole club joining on
   one rink's Wi-Fi shares one address, and Supabase lets only so many sign in from one address in a few minutes; those
   refused were told their password or code was wrong.

   signUp: a plain 500 is left out there, because it's also what a sign-up refused by our own database looks like. */

export const BUSY = "Too many people are signing in from this Wi-Fi right now. Nothing you typed is wrong. Wait a few minutes, or use mobile data.";
export const AWAY = "Can't reach Skate Lodge right now. Check your signal and try again.";
export function trouble(error, signUp = false) {
  if (!error) return null;
  const s = Number(error.status) || 0;
  if (s === 429) return BUSY;
  if (s > 500 || (s === 500 && !signUp) || (!s && error.name === "AuthRetryableFetchError")) return AWAY;
  return null;
}
