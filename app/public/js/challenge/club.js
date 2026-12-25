/* The club challenge on the Club page: the card at the top, its own page at #challenge, and what a week ended with. club.js says which
   club, and when. */
import { gameCall } from "../account/auto.js";
import { isWide } from "../frame/side.js";
import { bigCard } from "./card.js";
import { drawPage } from "./page.js";
import { tell, endsOf } from "./logic.js";

let r = null, whose = null;
const $ = (id) => document.getElementById(id);
export function clearChallenge() {
  r = whose = null;
  $("challenge-card").hidden = true;
  $("challenge-card").replaceChildren();
  $("challenge").replaceChildren();
}
/* Gives whether there's a challenge to open. */
export async function drawChallenge(club, still, { fresh = true } = {}) {
  if (whose !== club) clearChallenge();
  whose = club;
  if (fresh || !r) {
    const got = await gameCall("club_challenge", { p_club: club }).catch(() => null);
    if (!still() || whose !== club) return false;
    if (got?.error && r) return true; // no signal: what's here stays
    r = got;
  }
  const t = tell(r), box = $("challenge-card");
  box.hidden = !t;
  if (!t) return box.replaceChildren(), false;
  box.replaceChildren(bigCard(t, r, "#challenge", isWide()));
  drawPage($("challenge"), r, isWide());
  const ends = endsOf(r);
  if (ends.length) import("./ends.js").then(async (m) => {
    if (!still() || !m.mayShow(ends)) return;
    m.wasShown(ends);
    await m.showEnds(ends, $("club-h"));
    if (still()) drawChallenge(club, still);
  }).catch(() => {});
  return true;
}
