/* The card a page shows when it can't show the skater's own things (#need: "Friends need an account", with a link to the
   You page). It used to show for a skater who is signed in but has no signal, telling them they need an account, or on
   Passport that accounts aren't switched on (bug hunt, 2026-12-03). Now, signed in, it says the account can't be
   reached, with Try again in place of the link. Signed in means a finished sign-in (with the 6-digit code) kept on this
   phone, read without the network (frame/cloud.js). */

import { storedSession } from "../frame/cloud.js";
import { clientTrouble } from "./client.js";

export const AWAY = {
  title: "Can't reach your account",
  text: "You're signed in, but your account can't be reached right now. Check your signal and try again.",
};

/* "away" when a finished sign-in is on this phone and the account couldn't be reached: no signal for the client, the
   phone says it's offline, or the account was asked and didn't answer (failed). Otherwise "account": the page's own
   words, which send the skater to sign in. */
export function needWhy({ session = storedSession(), trouble = clientTrouble(), online = globalThis.navigator?.onLine !== false, failed = false } = {}) {
  const signedIn = Boolean(session?.user && session.ready);
  return signedIn && (trouble === "signal" || !online || failed) ? "away" : "account";
}

/* Shows the page's #need card, with the "away" words when that's why. */
export function showNeed(why = needWhy(), card = document.getElementById("need")) {
  if (!card) return;
  if (why === "away" && !card.dataset.away) {
    card.dataset.away = "1";
    const h = card.querySelector("h2");
    if (h) h.textContent = AWAY.title;
    let p = card.querySelector("p");
    if (!p) {
      p = document.createElement("p");
      if (h) h.after(p);
      else card.prepend(p);
    }
    p.textContent = AWAY.text;
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "btn";
    retry.textContent = "Try again";
    retry.addEventListener("click", () => location.reload());
    const go = card.querySelector('a[href="/account"]');
    if (go) go.replaceWith(retry);
    else card.append(retry);
  }
  card.hidden = false;
}
