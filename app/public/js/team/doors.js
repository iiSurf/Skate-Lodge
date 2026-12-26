/* The Club page's own part of club life (design/new-look-mix-pages.jpg, the owner's yes 2026-12-23): your hours in gold, four
   tiles that each say what's next, and the club's next dates. Until the database answers, or while club life is switched off,
   only the Team tile is there. */
import { gameCall } from "../account/auto.js";
import { meter } from "../frame/meter.js";
import { el } from "../messages/el.js";
import { placeOf, placeInTime, dayNear, dayShort, clock, hm, hoursBig, hoursShort, termWord, daysTo, weekday, many } from "./model.js";
import { thing } from "../frame/icons.js";
import { jelly, words, ends, solid, part, list, dayRow, row, go } from "./parts.js";

const $ = (id) => document.getElementById(id);
const PARTS = ["life-hours", "doors", "coming"];
export function clearLife() {
  for (const id of PARTS) {
    $(id).hidden = true;
    $(id).replaceChildren();
  }
}
const at = (club, view, id = null) => `/team${placeOf({ club, view, id })}`;
const tile = ([what, color, name, one, two, href]) => {
  const a = el("a", "lk-card tm-door");
  a.href = href;
  a.append(thing(what, { color }), el("b", null, name), el("small", null, one), ...(two ? [el("small", null, two)] : []));
  return a;
};
/* "Closes today", "Closes Friday", "Closes Jan 9". */
export function closes(moment, today) {
  const day = placeInTime(moment).day, n = daysTo(today, day);
  return `Closes ${n <= 0 ? "today" : n === 1 ? "tomorrow" : n < 7 ? weekday(day) : dayShort(day)}`;
}
/* The four tiles as words: [object, its square, name, first line, second, where]. people: how many are in the club. */
export function tiles(r, club, people) {
  const team = ["friends", "music", "Team", many(people, "member"), r?.on_board ? `${r.on_board} on the board` : null, "#roster"];
  if (!r) return [team];
  const when = (day, time) => [dayNear(day < r.today ? r.today : day, r.today), time && clock(time)].filter(Boolean).join(" "), next = r.coming.find((d) => d.what === "date") || r.coming[0], f = r.next;
  return [
    ["ice", "ice", "Calendar", next ? next.title : "Nothing yet", next ? when(next.day, next.what === "order" ? null : next.at) : null, at(club, "calendar")],
    /* Before script 0068 the next one isn't said, only how many places are open. */
    ["bake", "friends", "Fundraisers", f ? f.name : r.fundraisers ? many(r.fundraisers, "coming up", "coming up") : "None coming up", f ? when(f.day, f.at) : r.open ? many(r.open, "open spot") : null, at(club, "fundraisers")],
    ["wardrobe", "map", "Orders", r.order ? r.order.name : "None open", r.order ? closes(r.order.closes, r.today) : null, at(club, "orders")],
    team,
  ];
}
/* Your volunteer hours in one card, saying what they are before how many (the owner, 2026-12-25: "that doesnt explain at a
   glance"): what's left this winter (true in the break before it too) and its gold line, all done, or what you've given, for someone with none to do. */
function hoursCard(club, r) {
  const h = r.hours, a = el("a", "lk-card cl-hours"), top = el("span", "cl-hours-top");
  a.href = at(club, "hours");
  if (!h || !r.on_team || !h.needed) {
    a.className = "lk-card lk-ln";
    a.append(thing("sessions", { small: true }), words("Volunteer hours", h?.served ? `${hoursShort(h.served)} this ${h.term}` : "Add yours"));
    return a;
  }
  const left = Math.max(0, h.needed - h.served), big = el("b", "cl-hours-big", left ? hoursShort(left) : "All done");
  big.append(el("small", null, `${left ? " left" : ""} this ${h.term}`));
  top.append(el("b", null, "Your volunteer hours"), el("span", null, left ? `Due ${dayShort(h.ends)}` : termWord(h.term)));
  a.append(top, big, meter((h.served / h.needed) * 100, left ? "gold" : "done", `${hm(h.served)} of ${hm(h.needed)} approved`), el("span", "cl-hours-of", `${h.served < 60 ? hoursShort(h.served) : hoursBig(h.served)[0]} of ${hoursShort(h.needed)} done`));
  return a;
}
/* The executive board's own page, for everyone in the club: gold, over the four tiles' own colors. */
function drawBoardDoor(club) {
  const a = row(thing("star", { small: true, color: "skill" }), words("Executive board", "Who to ask"), go(), { href: at(club, "board") });
  a.classList.add("lk-card", "tm-boarddoor");
  $("life-hours").append(a);
}
let last = null;
/* again: drawn already, for a new day, so with no answer it stays as it is. */
export async function drawLife(club, still, people, { again = false } = {}) {
  if (last !== club) clearLife();
  last = club;
  const r = await gameCall("club_life", { p_club: club }).catch(() => null);
  if (!still()) return;
  if (again && !r?.ok) return false;
  const on = r?.ok ? r : null;
  $("doors").replaceChildren(...tiles(on, club, people).map(tile));
  $("doors").hidden = false;
  if (!on) {
    for (const id of ["life-hours", "coming"]) ($(id).hidden = true), $(id).replaceChildren();
    return;
  }
  const hours = [hoursCard(club, on)];
  if (on.to_approve) hours.push(row(jelly("check", "map"), words("Hours to approve", many(on.to_approve, "waiting", "waiting")), solid("Look"), { href: at(club, "approve") }));
  hours.at(1)?.classList.add("lk-card");
  $("life-hours").replaceChildren(...hours);
  $("life-hours").hidden = false;
  drawBoardDoor(club);
  const more = el("a", null, "Calendar");
  more.href = at(club, "calendar");
  $("coming").replaceChildren(part("Coming up", more, list(...on.coming.map((d) => dayRow({ day: d.day < on.today ? on.today : d.day, kind: d.what === "order" ? "order" : d.kind, title: d.title, sub: d.place || (d.what === "order" ? "Team order" : null), href: at(club, d.what, d.ref),
    end: d.at ? ends(clock(d.at)) : null })))));
  $("coming").hidden = !on.coming.length;
}
