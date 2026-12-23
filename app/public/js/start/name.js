/* The name of a club being started, kept on this phone while its president's new account is finished: sign-up is on /start,
   two-step sign-in and the username on the account page. It belongs to the account it was typed for, so nobody else who
   signs in here can start it, and any sign-out forgets it. */

export const START_WAIT = "skatelodge.startclub.v1";
const WEEK = 7 * 86400000;
export const CLUB_NAME = /^[A-Za-z0-9][A-Za-z0-9 '&.-]{1,59}$/;
export const tidyName = (v) => String(v ?? "").trim().replace(/\s+/g, " ").replace(/[‘’]/g, "'");

/* Storage switched off throws when it's asked for, so it's only asked for inside try. */
export function keepStart(name, user, { phone, now = Date.now() } = {}) {
  if (!CLUB_NAME.test(name || "") || !user) return;
  try {
    (phone ?? localStorage).setItem(START_WAIT, JSON.stringify({ name, user, at: now }));
  } catch {}
}
/* The name waiting for this account, or null. */
export function waitingStart(user, { phone, now = Date.now() } = {}) {
  try {
    const w = JSON.parse((phone ?? localStorage).getItem(START_WAIT) || "null");
    return w && user && w.user === user && CLUB_NAME.test(w.name || "") && now - w.at >= 0 && now - w.at < WEEK ? w.name : null;
  } catch {
    return null;
  }
}
export function forgetStart({ phone } = {}) {
  try {
    (phone ?? localStorage).removeItem(START_WAIT);
  } catch {}
}
