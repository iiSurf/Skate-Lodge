/* Friend codes: the exact shapes that are ever accepted (the owner, 2026-11-30). No library here, so tests can load it. */

/* What the database makes: 10 of these 32 letters and digits (no I, O, 0 or 1, which look alike). */
export const CODE = /^[A-HJ-NP-Z2-9]{10}$/;

/* Our own site only: the live address, or this computer while testing. */
const ORIGIN = /^(https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+|http:\/\/(127\.0\.0\.1|localhost)(:\d{2,5})?)$/;

/* The link inside a code. The code goes after #, so it never reaches a server or its logs. */
export function friendLink(code, origin = location.origin) {
  const c = String(code || "");
  if (!CODE.test(c)) throw new Error("not a friend code");
  if (!ORIGIN.test(String(origin))) throw new Error("not our site");
  return `${origin}/friends#add=${c}`;
}

/* The code a scanned link carries, or null: only an exact code is ever taken from the address. */
export function codeFromHash(hash) {
  const m = /^#add=([A-HJ-NP-Z2-9]{10})$/.exec(String(hash || ""));
  return m ? m[1] : null;
}

/* Club invites: the same shape of code, at the Club page (the owner, 2026-11-30). */
export function clubLink(code, origin = location.origin) {
  const c = String(code || "");
  if (!CODE.test(c)) throw new Error("not an invite code");
  if (!ORIGIN.test(String(origin))) throw new Error("not our site");
  return `${origin}/club#join=${c}`;
}
/* A club's code waiting for a sign-in: in this tab, and on this phone for a day, because the email that finishes a new
   account opens another tab. Any sign-out forgets it. */
export const CLUB_WAIT = "skatelodge.clubcode.v1";
/* Where storage is switched off, asking for it throws, so it's only asked for inside try. */
export function keepClubCode(code, { tab, phone, now = Date.now() } = {}) {
  if (!CODE.test(code || "")) return;
  try {
    (tab ?? sessionStorage).setItem(CLUB_WAIT, code);
    (phone ?? localStorage).setItem(CLUB_WAIT, JSON.stringify({ code, at: now }));
  } catch {}
}
/* { code, here }: here is true when it was opened in this very tab. */
export function waitingClubCode({ tab, phone, now = Date.now() } = {}) {
  try {
    const t = (tab ?? sessionStorage).getItem(CLUB_WAIT);
    if (CODE.test(t || "")) return { code: t, here: true };
    const p = JSON.parse((phone ?? localStorage).getItem(CLUB_WAIT) || "null");
    if (CODE.test(p?.code || "") && now - p.at >= 0 && now - p.at < 86400000) return { code: p.code, here: false };
  } catch {}
  return null;
}
export function forgetClubCode({ tab, phone } = {}) {
  try {
    (tab ?? sessionStorage).removeItem(CLUB_WAIT);
    (phone ?? localStorage).removeItem(CLUB_WAIT);
  } catch {}
}
export function joinFromHash(hash) {
  const m = /^#join=([A-HJ-NP-Z2-9]{10})$/.exec(String(hash || ""));
  return m ? m[1] : null;
}
