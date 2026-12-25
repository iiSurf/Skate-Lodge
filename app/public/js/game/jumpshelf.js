/* The trophy room's Jump Lab shelf (design/new-look-more-jump.jpg, the owner's yes 2026-12-24): every jump you've landed on
   film, in gold, with your own skater doing it, and the ones still to come. Each opens: a landed one plays your own clip or
   skeleton in Jump Lab, the others open the jump's skill card. "Landed" is what you tapped when you saved it. Read from what
   Jump Lab keeps on this device, which your account keeps up to date; nothing new is asked or sent. DOM calls only. */
import { listJumpHeads } from "../jump/history.js";
import { shelfOf, cardFor, JUMPS } from "../jump/tiles.js";
import { moving } from "../skill/moving.js";
import { yourPictures, wornNow } from "../skill/pictures.js";
import { cardHref } from "../skill/link.js";

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
let playing = [], shown = "";

function tile({ jump, id, at }, i, stills, moves) {
  const li = el("li"), a = el("a", `tr-jump${at ? "" : " is-next"}`), pic = el("span", "tr-jp"), y = at && new Date(at);
  a.href = at ? `/jumplab#jump=${encodeURIComponent(id)}` : cardHref(cardFor(jump));
  if (at) {
    const c = el("canvas");
    c.setAttribute("aria-hidden", "true");
    pic.append(c);
    moves.push([c, { card: cardFor(jump), off: (i * 0.29) % 1 }]);
  } else {
    const img = el("img");
    img.alt = "";
    pic.append(img);
    stills.push({ img, id: cardFor(jump) });
  }
  a.append(pic, el("b", null, JUMPS[jump]), el("small", null, at ? y.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(y.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) }) : "Not yet"));
  li.append(a);
  return li;
}

/* Puts the shelf in its place among the cases (cases.js), or draws it again when a jump has come from the account since. */
export async function jumpShelf(room) {
  const jumps = await listJumpHeads().catch(() => null);
  if (!jumps) return;
  const shelf = shelfOf(jumps), now = JSON.stringify(shelf), old = room.querySelector(".tr-jumps");
  if (old && now === shown) return;
  shown = now;
  for (const p of playing) p?.stop();
  playing = [];
  const s = el("section", "tr-cab tr-jumps"), h = el("div", "tr-cab-h"), h2 = el("h2", null, "Jump Lab"), ul = el("ul", "tr-jl"), stills = [], moves = [];
  h.append(h2, el("span", null, `${shelf.filter((x) => x.at).length} of ${shelf.length}`));
  ul.append(...shelf.map((x, i) => tile(x, i, stills, moves)));
  s.append(h, ul);
  (old || room.querySelector("[data-jumps]"))?.replaceWith(s);
  if (!globalThis.caches) return;
  yourPictures(stills).catch(() => {});
  const outfit = await wornNow();
  if (shown !== now) return;
  playing = await Promise.all(moves.map(([c, o]) => moving(c, { ...o, outfit }).catch(() => null)));
}
