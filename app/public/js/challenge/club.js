/* The club challenge on the Club page: the card at the top, its own page at #challenge, and what a week ended with. club.js says which
   club, and when. */
import { gameCall } from "../account/auto.js";
import { el } from "../messages/el.js";
import { isWide } from "../frame/side.js";
import { bigCard } from "./card.js";
import { drawPage } from "./page.js";
import { tell, endsOf } from "./logic.js";

let r = null, whose = null, askedAt = 0, again = null;
const $ = (id) => document.getElementById(id);
export function clearChallenge() {
  r = whose = null;
  $("challenge-card").hidden = true;
  $("challenge-card").replaceChildren();
  $("challenge").replaceChildren(sky());
}
/* Back on a page left open: asked again after ten minutes, as the database counts. */
document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && whose && Date.now() - askedAt > 600000 && again?.());
/* The pond at night behind the title, which is white: there while it loads, and when it can't. */
const sky = () => {
  const s = el("div", "ch-stage");
  s.setAttribute("aria-hidden", "true");
  return s;
};
function noAnswer() {
  const box = el("div", "ch-body"), s = el("section", "lk-card is-empty ch-all"), b = el("button", "btn", "Try again");
  b.type = "button";
  b.addEventListener("click", () => ((b.disabled = true), again?.()));
  s.append(el("p", null, "The challenge couldn't be loaded."), b);
  box.append(s);
  return box;
}
/* Gives whether there's a challenge to open. none: run when there isn't, or no longer. */
export async function drawChallenge(club, still, { fresh = true, none } = {}) {
  if (whose !== club) clearChallenge();
  whose = club;
  again = () => still() && whose === club && drawChallenge(club, still, { none });
  if (fresh || !r) {
    askedAt = Date.now();
    const got = await gameCall("club_challenge", { p_club: club }).catch(() => null);
    if (!still() || whose !== club) return false;
    if (got?.error && r) return true; // no signal: what's here stays
    /* No signal and nothing here yet: asked again the next time the page is looked at, and its own page says so, where it went to
       the club with no word (2026-12-26). */
    if (got?.error) return (askedAt = 0), $("challenge").replaceChildren(sky(), noAnswer()), true;
    r = got;
  }
  const t = tell(r), box = $("challenge-card");
  box.hidden = !t;
  if (!t) return box.replaceChildren(), none?.(), false;
  box.replaceChildren(bigCard(t, r, "#challenge", isWide()));
  drawPage($("challenge"), r, isWide());
  const ends = endsOf(r);
  if (ends.length) import("./ends.js").then(async (m) => {
    if (!still() || !m.mayShow(ends)) return;
    m.wasShown(ends);
    await m.showEnds(ends, $("club-h"));
    if (still()) drawChallenge(club, still, { none });
  }).catch(() => {});
  return true;
}
