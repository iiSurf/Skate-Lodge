/* The weekly club challenge as a card: big at the top of the Club page, small on Home (design/club-challenge.jpg and
   club-challenge-computer.jpg, the owner's yes 2026-12-25). Words only ever go on the page as text. */
import { el } from "../messages/el.js";
import { meter } from "../frame/meter.js";
import { picOfToy } from "../toy/list.js";
import { lanterns } from "./lanterns.js";
import { count, boostOf, times } from "./logic.js";

export const picture = (id, on, size) => {
  const i = el("img");
  i.src = picOfToy(id, on);
  i.alt = "";
  i.decoding = "async";
  i.width = i.height = size;
  return i;
};
export const bar = (t) => {
  const m = meter(t.bar, t.gold ? "toy-gold" : "toy");
  m.classList.add("ch-bar");
  return m;
};
/* "14 skated", the number strong. */
export const pair = (n, word, tag = "span") => {
  const p = el(tag);
  p.append(el("b", null, n), ` ${word}`);
  return p;
};
export const dayWords = (n) => (n === 1 ? "day left" : "days left");
const big = (t) => {
  const p = el("p", "ch-big", t.big);
  if (t.unit) p.append(el("small", null, t.unit));
  p.dataset.long = String(t.big.length > 4);
  return p;
};

/* t: from logic.js, tell(). r: the database's own answer. */
export function bigCard(t, r, href, wide) {
  const a = el("a", "ch-card"), in_ = el("div", "ch-in"), l = el("div", "ch-l"), pic = el("div", "ch-pic"), on = t.bar != null;
  a.href = href;
  a.dataset.at = t.at;
  l.append(el("p", "ch-k", "Club challenge"), big(t), el("p", "ch-t", t.title));
  pic.append(picture(t.toy, true, 720));
  in_.append(l, pic);
  a.append(lanterns(t, wide ? { wide: 1068, tall: 84, big: 9 } : { wide: 358, tall: 74, big: 7.4 }), in_);
  if (on && wide) {
    const mid = el("div", "ch-mid"), left = el("p", "ch-s");
    left.append(...(t.toGo ? [el("b", null, `${count(t.toGo)} XP`), " to go"] : ["You did it together"]));
    l.append(bar(t), left);
    mid.append(pair(String(t.skaters), "skated", "div"), pair(times(boostOf(r.skaters, r.usual)), "boost", "div"), pair(String(t.days), dayWords(t.days), "div"));
    pic.before(mid);
  } else if (on) {
    const foot = el("div", "ch-foot"), p = el("p");
    p.append(pair(String(t.skaters), "skated"), pair(String(t.days), dayWords(t.days)));
    foot.append(bar(t), p);
    a.append(foot);
  } else in_.classList.add("is-low");
  return a;
}
/* Home's: ready is when something won is waiting to be picked up. */
export function fillMini(a, t, ready) {
  const w = el("span"), on = t.bar != null;
  w.append(el("small", null, ready ? "We did it!" : "Club challenge"), el("b", null, ready ? "Pick yours up" : t.at === "soon" ? `Starts ${t.big.replace("Tomorrow", "tomorrow")}` : `${t.big}${t.unit}`));
  if (on && !ready) w.append(bar(t));
  w.dataset.long = String(ready || t.at === "soon");
  a.dataset.at = ready ? "ready" : t.at;
  a.replaceChildren(picture(ready || t.toy, false, 420), w);
  if (on && !ready) a.append(pair(String(t.skaters), "skated", "i"));
}
