/* "Not now" to moving this phone's log into an account, and the switch "Ask at every sign-in" (the owner, 2026-12-03:
   "Yes it should stop asking but maybe have a option in a menu to turn the ask every sign-in to on or off").

   After "Not now", neither the cloud beside You (frame/cloud.js) nor the You page asks that account again; Sync now on
   the You page asks whenever the skater wants. With the switch on, the "Not now" lasts only until that account next
   signs in on this phone with its code. Both are kept on this phone only, per account, and "Sign out and clear this
   phone" removes them (account/clear.js). No network here.

   A "Not now" also says this phone's log may be that account's: any other account that signs in is warned before it's
   offered (the separate review, 2026-12-03). */

import { SAID_NO_KEY, CHANGED, notNowList } from "../frame/cloud.js";

/* The accounts on this phone that turned "Ask at every sign-in" on. */
export const ASK_EACH_KEY = "skatelodge.movein.ask";
const MAX = 20;

const tell = () => {
  if (typeof dispatchEvent === "function") dispatchEvent(new Event(CHANGED));
};

function keep(key, list, storage) {
  try {
    if (list.length) storage.setItem(key, JSON.stringify(list.slice(-MAX)));
    else storage.removeItem(key);
  } catch {}
}

export const saidNotNow = (user, storage = globalThis.localStorage) => Boolean(user) && notNowList(storage).includes(user);

/* Another account said "Not now" here: the log on this phone may be theirs. */
export const otherAccountsHere = (user, storage = globalThis.localStorage) => notNowList(storage).some((x) => x !== user);

export function rememberNotNow(user, storage = globalThis.localStorage) {
  if (!user) return;
  keep(SAID_NO_KEY, [...notNowList(storage).filter((x) => x !== user), user], storage);
  tell();
}

/* Only this account's: another account's "Not now" on a shared phone stays. */
export function forgetNotNow(user, storage = globalThis.localStorage) {
  if (!saidNotNow(user, storage)) return;
  keep(SAID_NO_KEY, notNowList(storage).filter((x) => x !== user), storage);
  tell();
}

/* This phone's log was moved into an account: every "Not now" was about the log before, so none is kept. An old one
   would otherwise hide the question from that account later, when the log here is someone else's. */
export function forgetAllNotNow(storage = globalThis.localStorage) {
  if (!notNowList(storage).length) return;
  keep(SAID_NO_KEY, [], storage);
  tell();
}

function askList(storage) {
  try {
    const list = JSON.parse(storage.getItem(ASK_EACH_KEY) || "[]");
    return Array.isArray(list) ? list.filter((x) => typeof x === "string" && x && x.length <= 80) : [];
  } catch {
    return [];
  }
}

export const asksEachSignIn = (user, storage = globalThis.localStorage) => Boolean(user) && askList(storage).includes(user);

export function setAskEachSignIn(user, on, storage = globalThis.localStorage) {
  if (!user) return;
  const list = askList(storage).filter((x) => x !== user);
  if (on) list.push(user);
  keep(ASK_EACH_KEY, list, storage);
}

/* The code was accepted at sign-in (or two-step sign-in was set up again): with the switch on, this account is asked
   again. Not when the page comes back on screen, which the sign-in library also reports as "signed in". */
export function signedInAgain(user, storage = globalThis.localStorage) {
  if (asksEachSignIn(user, storage)) forgetNotNow(user, storage);
}

/* What the You page does about this phone's own log, for an account it hasn't been moved into:
   - "sync": nothing here to move (no sessions, jumps or plan), so just bring the account's log down;
   - "quiet": this account said "Not now", and the skater didn't ask with Sync now (asked);
   - "ask": show the question, with warn when the log may be another account's. */
export function moveInStep({ user, lastUser = null, counts, asked = false }, storage = globalThis.localStorage) {
  if (!counts?.sessions && !counts?.jumps && !counts?.plan && !counts?.programs && !counts?.pages && !counts?.choices) return { step: "sync" };
  if (!asked && saidNotNow(user, storage)) return { step: "quiet" };
  return { step: "ask", warn: Boolean(lastUser && lastUser !== user) || otherAccountsHere(user, storage) };
}

/* "3 practice sessions, 1 Jump Lab result, 2 planned programs, 5 journal pages and your starred sessions, drills and
   settings", counting only what's there. choices: how many of the small records (records.js) hold something. */
export function moveInWhat({ sessions = 0, jumps = 0, plan = 0, programs = 0, pages = 0, choices = 0 } = {}) {
  const parts = [];
  if (sessions) parts.push(`${sessions} practice session${sessions === 1 ? "" : "s"}`);
  if (jumps) parts.push(`${jumps} Jump Lab result${jumps === 1 ? "" : "s"}`);
  if (plan) parts.push("a plan for tonight");
  if (programs) parts.push(`${programs} planned program${programs === 1 ? "" : "s"}`);
  if (pages) parts.push(`${pages} journal page${pages === 1 ? "" : "s"}`);
  if (choices) parts.push("your starred sessions, drills and settings");
  const what = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0] || "";
  return { what, them: sessions + jumps + (plan ? 1 : 0) + programs + pages + (choices ? 2 : 0) === 1 ? "it" : "them" };
}

export const QUIET_WORDS = "Sync is off for your account on this device. Tap Sync now when you want to move its log into your account.";
