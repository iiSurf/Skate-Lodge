/* The club challenge's own page, /club#challenge (design/club-challenge.jpg and club-challenge-computer.jpg, the owner's yes
   2026-12-25): the lanterns over the pond with this week's stuffed animal, how far the club is, your part, the prize, and every one
   the club has won. Counts only, never who. Words only ever go on the page as text. */
import { el } from "../messages/el.js";
import { rings } from "../frame/ring.js";
import { nameOfToy, toyOf, weekAfter } from "../toy/list.js";
import { lanterns, oneLantern } from "./lanterns.js";
import { picture, bar, dayWords } from "./card.js";
import { tell, count, boostOf, times, moreFor, dayOf } from "./logic.js";

const card = (cls, ...kids) => {
  const s = el("section", `lk-card ${cls}`.trim());
  s.append(...kids.filter(Boolean));
  return s;
};
const lines = (cls, ...kids) => {
  const p = el("p", cls);
  p.append(...kids);
  return p;
};
/* How far: "1,424 XP to go", "3 days left", and the bar. */
function toGo(t) {
  const row = el("div", "ch-row"), xp = el("p", "ch-xp"), days = el("p", "ch-days");
  if (t.at === "soon") xp.append(t.big, el("small", "is-under", "the first one starts"));
  else if (t.at === "small") xp.append(t.big, el("small", null, "skaters to start"));
  else if (t.at === "giant") xp.append(t.big, el("small", "is-under", "All of it, together"));
  else xp.append(count(t.toGo), t.at === "won" ? el("small", "is-under", "XP to a giant one") : el("small", null, "XP to go"));
  xp.dataset.long = String(t.big.length > 6 && t.bar == null);
  row.append(xp);
  if (t.days) (days.append(el("b", null, String(t.days)), dayWords(t.days)), row.append(days));
  return card("ch-to", row, t.bar == null ? null : bar(t));
}
/* How many skated, what that does to everyone's XP, and what you put in. */
function two(t, r) {
  const next = moreFor(r.skaters, r.usual), box = el("div", "ch-two"), ring = rings(36, [{ r: 15, w: 6, c: "blue", v: r.mine.xp / 150 }]).svg, boost = lines("ch-note", el("b", null, times(boostOf(r.skaters, r.usual))));
  boost.append(next ? `${next.n} more ${next.to === 2 ? `${next.n === 1 ? "makes" : "make"} it` : "for"} ${times(next.to)}` : "The most there is"); // "for ×2.5" keeps to two lines on a phone
  const you = lines(`ch-note${r.mine.skated ? " is-in" : ""}`, el("b", null, r.mine.skated ? "✓" : "0"), r.mine.skated ? "You're in" : "Skate to get in");
  if (!r.mine.skated) you.firstChild.remove();
  box.append(
    card("", lines("ch-h", oneLantern(), el("b", null, String(r.skaters))), el("p", "ch-w", "skated this week"), boost),
    card("", lines("ch-h", ring, el("b", null, String(r.mine.xp))), el("p", "ch-w", "XP from you"), you),
  );
  return box;
}
function prize(t, r) {
  const w = el("div"), get = t.at === "won" || t.at === "giant" ? (r.mine?.skated ? "It's yours, in the Wardrobe." : "Skate by Sunday to get one.") : r.mine?.skated ? "You get one if we win." : "Skate this week to get one if we win.";
  w.append(el("p", "ch-k", "The prize"), el("h2", null, nameOfToy(t.toy)), el("p", null, `Your skater holds it, hugs it and spins with it. ${t.at === "soon" || t.at === "small" ? "If the club gets there, everyone who skated gets one." : get}`));
  return card("ch-prize", picture(t.toy, false, 420), w);
}
/* The ones they've won, newest first; a wide window has room for next week's too. */
function shelf(t, r, wide) {
  const wins = (r.wins || []).filter((w) => toyOf(w.week)), next = wide && r.week && t.at !== "small" ? toyOf(weekAfter(r.week)) : null;
  if (!wins.length && !next) return null;
  const s = el("section", "ch-all"), h = el("div", "lk-h"), g = el("div", "ch-shelf");
  const one = (id, words, cls) => {
    const d = el("div", cls);
    d.append(picture(id, false, 420), el("b", null, words));
    return d;
  };
  h.append(el("h2", null, wins.length ? "Our stuffed animals" : "Next week"), ...(wins.length ? [el("b", "ch-n", `${wins.length} won`)] : []));
  g.append(...(next ? [one(next, wins.length ? "Next week" : nameOfToy(next), "is-next")] : []), ...wins.map((w) => one(toyOf(w.week), `${w.giant ? "Giant, " : ""}${dayOf(w.week)}`, w.giant ? "is-gold" : null)));
  s.append(h, g);
  return s;
}
export function drawPage(box, r, wide) {
  const t = tell(r);
  if (!t) return false;
  const stage = el("div", "ch-stage"), body = el("div", "ch-body"), hero = picture(t.toy, true, 720), snow = el("div", "ch-snow");
  snow.setAttribute("aria-hidden", "true");
  hero.className = "ch-hero";
  stage.append(snow, lanterns(t, wide ? { wide: 1128, tall: 120, big: 12 } : { wide: 390, tall: 96, big: 9 }), hero);
  const counts = t.skaters == null ? null : two(t, r), all = shelf(t, r, wide);
  if (wide && counts) {
    const a = el("div", "ch-col"), b = el("div", "ch-col");
    a.append(toGo(t), prize(t, r));
    b.append(counts);
    body.append(a, b, ...(all ? [all] : []));
  } else body.append(...[toGo(t), counts, prize(t, r), all].filter(Boolean));
  box.replaceChildren(stage, body);
  return true;
}
