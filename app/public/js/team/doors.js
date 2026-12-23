/* The Club page's four doors and Coming up (design/club-life.jpg, screen 1). Until the database answers, or while club life is
   switched off, there is nothing here. */
import { gameCall } from "../account/auto.js";
import { el } from "../messages/el.js";
import { placeOf, placeInTime, weekday, dayMonth, daysTo, hm, many } from "./model.js";
import { dateLine } from "./calendar.js";

const $ = (id) => document.getElementById(id);
export function clearLife() {
  for (const id of ["doors", "coming"]) {
    $(id).hidden = true;
    $(id).replaceChildren();
  }
}
let last = null;
export async function drawLife(club, still) {
  if (last !== club) clearLife();
  last = club;
  const r = await gameCall("club_life", { p_club: club }).catch(() => null);
  if (!still()) return;
  if (!r?.ok) return clearLife();
  const near = (d) => (d === r.today ? "today" : daysTo(r.today, d) < 7 ? weekday(d) : dayMonth(d)), next = r.coming[0], h = r.hours, left = h && Math.max(0, h.needed - h.served);
  const door = (icon, name, sub, view, n = 0) => {
    const a = el("a", "card tm-door"), i = el("i", null, icon);
    a.href = `/team${placeOf({ club, view })}`;
    i.setAttribute("aria-hidden", "true");
    a.append(i, name, el("small", null, sub));
    if (n) {
      const b = el("span", "cl-n", String(n));
      b.append(el("span", "sr", " to approve"));
      a.append(b);
    }
    return a;
  };
  $("doors").replaceChildren(
    door("🗓️", "Calendar", next ? `Next: ${next.title}, ${near(next.day < r.today ? r.today : next.day)}` : "Nothing coming up", "calendar"),
    door("🙌", "Fundraisers", r.open ? `${many(r.open, "place")} still open` : r.fundraisers ? "Every place is taken" : "None coming up", "fundraisers"),
    door("⏱️", "My hours", !h ? "Volunteer hours" : r.on_team ? (left ? `${hm(left)} left this quarter` : "Done this quarter") : `${hm(h.served)} this quarter`, "hours", r.to_approve),
    door("🧥", "Team orders", r.order ? `Closes ${dayMonth(placeInTime(r.order.closes).day)}` : "None open", "orders"));
  $("coming").replaceChildren(el("h2", "cl-small", "Coming up"), ...r.coming.map((d) => dateLine(club, d, true)));
  $("doors").hidden = false;
  $("coming").hidden = !r.coming.length;
}
