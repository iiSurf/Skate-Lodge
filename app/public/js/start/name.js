/* The name of a club being started, kept on this phone while its president's new account is finished: sign-up is on /start,
   two-step sign-in and the username on the account page. It belongs to the account it was typed for, so nobody else who
   signs in here can start it, and any sign-out forgets it. */

export const START_WAIT = "skatelodge.startclub.v1";
const WEEK = 7 * 86400000;
export const CLUB_NAME = /^[A-Za-z0-9][A-Za-z0-9 '&.-]{1,59}$/;
export const tidyName = (v) => String(v ?? "").trim().replace(/\s+/g, " ").replace(/[‘’]/g, "'");

/* Storage switched off throws when it's asked for, so it's only asked for inside try. */
/* mail: before the account's own id is known, when the answer to signing up gets lost, by a short number made from its email (never
   the email itself). */
const mark = (email) => {
  let h = 2166136261;
  for (const c of String(email).trim().toLowerCase()) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  return `mail:${h}`;
};
export function keepStart(name, user, { phone, now = Date.now(), email = "" } = {}) {
  const whose = user || (email && mark(email));
  if (!CLUB_NAME.test(name || "") || !whose) return;
  try {
    (phone || localStorage).setItem(START_WAIT, JSON.stringify({ name, user: whose, at: now }));
  } catch {}
}
/* The name waiting for this account, or null. */
export function waitingStart(user, { phone, now = Date.now(), email = "" } = {}) {
  try {
    const w = JSON.parse((phone || localStorage).getItem(START_WAIT) || "null");
    return w && user && (w.user === user || (email && w.user === mark(email))) && CLUB_NAME.test(w.name || "") && now - w.at >= 0 && now - w.at < WEEK ? w.name : null;
  } catch {
    return null;
  }
}
export function forgetStart({ phone } = {}) {
  try {
    (phone || localStorage).removeItem(START_WAIT);
  } catch {}
}
