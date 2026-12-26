/* Home's small card for the club challenge, above the newest message (design/club-challenge.jpg), and what a week ended with, shown
   once by itself (challenge/ends.js). r: the database's answer. redo: asks again, once something was picked up. */
import { fillMini } from "./card.js";
import { tell, endsOf } from "./logic.js";
import { showEnds, mayShow, wasShown } from "./ends.js";

let ends = [];
export async function open(opener, redo) {
  const now = ends;
  wasShown(now);
  const { held } = await showEnds(now, opener);
  if (held || now[0]?.kind !== "toss") redo(held);
}
/* Gives whether there is a card. */
export function drawMini(a, r, redo) {
  const t = tell(r);
  ends = endsOf(r);
  const won = ends[0]?.kind === "toss" ? ends[0].toy : null;
  a.hidden = !t || (t.at === "small" && !won);
  if (a.hidden) return a.replaceChildren(), false;
  fillMini(a, t, won);
  a.onclick = won ? (e) => (e.preventDefault(), open(a, redo)) : null;
  return true;
}
export const showNow = (a, redo) => mayShow(ends) && void open(a, redo);
