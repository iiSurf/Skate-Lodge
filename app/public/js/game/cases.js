/* The trophy room (design/trophies-buddies.jpg, the owner's yes 2026-12-24): a lit case for each group, every trophy a real
   one with ×23 beside it when it's been earned 23 times, and the ones to come in the dark with how far they are. Jump Lab's
   shelf (jumpshelf.js) stands between them. Everything comes from the database (my_badges). DOM calls only. */
import { trophyImg, progressText } from "./badges.js";
import { el } from "../messages/el.js";

const short = (day) => {
  const d = new Date(`${day}T12:00:00`);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) });
};
export const isNew = (day) => Boolean(day) && Date.now() - new Date(`${day}T12:00:00`).getTime() < 3 * 86400000;
/* Under its name: how many times is on the trophy itself, so only the day of the others is said. */
export const underName = (x) => (!x.earned ? progressText(x.id, x.progress, x.goal) : x.times > 1 ? "" : short(x.earned));

function trophy(x, open) {
  const b = el("button", `tr-badge${x.earned ? "" : " locked"}${isNew(x.earned) ? " fresh" : ""}`), pic = el("span", "tr-pic"), say = underName(x);
  b.type = "button";
  b.dataset.id = x.id;
  b.setAttribute("aria-label", [x.name, x.earned ? (x.times > 1 ? `earned ${x.times} times` : `earned ${say}`) : progressText(x.id, x.progress, x.goal)].join(", "));
  pic.append(trophyImg(x.id));
  if (x.times > 1) b.append(el("span", "tr-x", `×${x.times > 999 ? "999+" : x.times}`));
  b.append(pic, el("b", null, x.name));
  if (say) b.append(el("small", null, say));
  b.addEventListener("click", () => open(x.id, b));
  return b;
}
export function drawCases(room, badges, open) {
  const groups = [...new Set(badges.map((x) => x.group))], kids = groups.map((g) => {
    const list = badges.filter((x) => x.group === g), s = el("section", "tr-cab"), h = el("div", "tr-cab-h"), shelf = el("div", "tr-shelf");
    h.append(el("h2", null, g), el("span", null, `${list.filter((x) => x.earned).length} of ${list.length}`));
    shelf.append(...list.map((x) => trophy(x, open)));
    s.append(h, shelf);
    return s;
  });
  const jumps = el("div");
  jumps.dataset.jumps = "";
  kids.splice(2, 0, jumps);
  room.replaceChildren(...kids);
}
