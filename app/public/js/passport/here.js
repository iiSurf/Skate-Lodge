/* After a check-in (the owner, 2026-12-22): "about how many are on the ice?", one tap that everyone sees as a number with
   no name; and letting friends, or friends and clubmates, see you're here and since when. That second one is off until
   the skater picks it, at every check-in, ends by itself after 3 hours, and has an End button. The database decides
   everything (0050): a check-in at that rink first, and clubmates only for 18 and over. DOM calls only. */

import { getClient } from "../account/client.js";
import { gameCall } from "../account/auto.js";
import { BANDS, sinceWords } from "../crowd.js";

const KEY = "skatelodge.herenow";
const FOUR_HOURS = 4 * 3600000;
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const button = (text, cls, run) => {
  const b = el("button", cls, text);
  b.type = "button";
  b.addEventListener("click", run);
  return b;
};

/* The check-in this tab made in the last 4 hours, so leaving the page and coming back keeps the card. */
let uid = null;
export function lastCheckIn() {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) || "null");
    return v && typeof v.id === "string" && typeof v.name === "string" && uid && v.uid === uid && Date.now() - v.at < FOUR_HOURS ? v : null;
  } catch {
    return null;
  }
}
export function rememberCheckIn(rink, band = 0, at = Date.now()) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ id: rink.id, name: rink.name, at, band, uid }));
  } catch {}
}

const WHY = {
  checkin: "That needs a recent check in. Check in again first.",
  limit: "That's all the counts you can add today. Thank you!",
  age: "Letting clubmates see is for accounts of 18 and over. You can still let friends see.",
  off: "This is switched off right now.",
};
const wentWrong = (r) => WHY[r?.why] || "That didn't go through. Try again in a minute.";

/* Fills the card for a check-in, or hides it when there is none and nothing is shared. known: what a tap here just changed. With no
   answer the last one stands: "Stop showing me" went away while friends could still see them (bug hunt, 2026-12-26). */
let heard = null; // { uid, seen }
export async function showHere(box, rinkName, fresh = null, known = null) {
  /* Whose check-in it is: the next skater to sign in on a shared phone never sees the last one's. */
  uid = (await (await getClient())?.auth.getSession())?.data?.session?.user?.id || null;
  const got = await gameCall("who_checked_in").catch(() => null), was = heard?.uid === uid ? heard.seen : null;
  const seen = got && !got.error ? got : known ? { ...was, on: true, me: known.me } : was;
  heard = { uid, seen };
  if (fresh) rememberCheckIn(fresh);
  const last = lastCheckIn();
  const me = seen?.me && !(Date.parse(seen.me.until) < Date.now()) ? seen.me : null;
  if (!last && !me) return void (box.hidden = true);
  const parts = [];
  if (last) parts.push(...countPart(last));
  if (seen?.on && (last || me)) parts.push(...sharePart(box, rinkName, last, me, seen.adult === true));
  box.replaceChildren(el("h2", null, `You're at ${last ? last.name : rinkName(me.rink)}`), ...parts);
  box.hidden = !parts.length;
}

function countPart(rink) {
  const msg = el("p", "note");
  msg.setAttribute("aria-live", "polite");
  const g = el("div", "cr-g");
  g.setAttribute("role", "group");
  g.setAttribute("aria-label", "About how many are on the ice?");
  BANDS.forEach((b, i) => {
    if (!b) return;
    const x = button("", "cr-b", async () => {
      for (const o of g.children) o.disabled = true;
      const r = await gameCall("report_crowd", { p_rink: rink.id, p_band: i }).catch(() => null);
      for (const o of g.children) {
        o.disabled = false;
        if (r?.ok) o.setAttribute("aria-pressed", String(o === x));
      }
      if (r?.ok) rememberCheckIn(rink, i, rink.at);
      msg.textContent = r?.ok ? "Thank you! Other skaters can see it in about 10 minutes. Tap another if it changes." : wentWrong(r);
    });
    x.setAttribute("aria-pressed", String(rink.band === i));
    x.append(el("b", null, b.name), el("small", null, b.feel));
    g.append(x);
  });
  return [el("h3", null, "About how many are on the ice?"), el("p", "note", "A guess is fine. Everyone sees the number, never your name."), g, msg];
}

function sharePart(box, rinkName, last, me, adult) {
  const msg = el("p", "note");
  msg.setAttribute("aria-live", "polite");
  const again = (now) => showHere(box, rinkName, null, { me: now });
  const head = el("h3", null, "Let people know you're here?");
  if (me) {
    const end = button("Stop showing me", "btn btn--plain", async () => {
      end.disabled = true;
      const r = await gameCall("end_checkin_share").catch(() => null);
      if (r?.ok) return again(null);
      end.disabled = false;
      msg.textContent = wentWrong(r);
    });
    return [el("h3", null, me.clubs ? "Friends and clubmates can see you're here" : "Friends can see you're here"),
      el("p", "note", `At ${rinkName(me.rink)} since ${sinceWords(me.at)}. It ends by itself at ${sinceWords(me.until)}.`), end, msg];
  }
  const go = (who) => async (e) => {
    e.currentTarget.disabled = true;
    const r = await gameCall("share_checkin", { p_rink: last.id, p_who: who }).catch(() => null);
    if (r?.ok) return again({ rink: last.id, clubs: who === "both", at: new Date(last.at).toISOString(), until: r.until || new Date(last.at + 3 * 3600000).toISOString() });
    for (const b of row.children) b.disabled = false;
    msg.textContent = wentWrong(r);
  };
  const row = el("div", "cluster");
  row.append(button("Let friends see", "btn btn--small", go("friends")));
  if (adult) row.append(button("Let friends and clubmates see", "btn btn--small btn--plain", go("both")));
  return [head, el("p", "note", `They'd see your username, this rink and the time you checked in, for up to 3 hours.${adult ? "" : " Only friends you've said yes to."} Nobody sees it unless you tap.`), row, msg];
}
