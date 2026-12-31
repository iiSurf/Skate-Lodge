/* What the practice hours' screens share: a big time on the night rink, the medal line, what the app knows about a time, and
   whole skaters under the lights (design/practice-leaderboard.jpg, -2.jpg and -3.jpg, the owner's yes 2026-12-30). */
import { icon } from "../../frame/icons.js";
import { el, button, hidden } from "../../messages/el.js";
import { dressedAs } from "../../skill/outfit.js";
import { hAndM, MEDALS, MEDAL, medalPic, markOf, nextMedal, iceWords, timeOf } from "./words.js";
import { many } from "../model.js";

/* "5 h 40 m" with small letters. */
export function bigTime(min, cls = "pr-big") {
  const b = el("b", cls), said = hAndM(min);
  for (const [i, x] of said.split(" ").entries()) b.append(i % 2 ? el("small", null, x) : `${i ? " " : ""}${x}`);
  b.dataset.long = said.length > 5 ? "y" : "n";
  return b;
}
export function medalImg(term, medal, alt = "") {
  const i = el("img", "pr-medal");
  i.alt = alt;
  i.decoding = "async";
  i.src = medalPic(term, medal);
  return i;
}
/* Bronze, silver and gold on the way to the goal. */
export function medalLine({ term, goal, done, won = [], over = false }) {
  const c = el("section", "lk-card pr-track-card"), next = nextMedal(goal, done), t = el("div", "pr-track"), fill = el("i", "pr-fill");
  const first = !next ? "All three medals" : over ? (won.length ? `You won ${MEDAL[won.at(-1)].toLowerCase()}` : "No medal this time") : `${MEDAL[next.medal]} in ${hAndM(next.left)}`;
  fill.style.setProperty("--p", `${Math.min(100, goal ? (done / goal) * 100 : 0)}%`);
  t.append(fill, ...MEDALS.map((m) => {
    const at = el("span", `pr-at${won.includes(m) ? " is-won" : ""}`);
    at.dataset.m = m;
    at.append(medalImg(term, m), el("small", null, hAndM(markOf(goal, m))));
    return at;
  }));
  t.setAttribute("role", "img");
  t.setAttribute("aria-label", `${hAndM(done)} of ${hAndM(goal)}. ${MEDALS.map((m) => `${MEDAL[m]} at ${hAndM(markOf(goal, m))}${won.includes(m) ? ", won" : ""}`).join(". ")}.`);
  c.append(el("b", "pr-h", first), t);
  return c;
}
/* One thing the app knows: good, to look at, or bad. */
export function fact(state, title, sub) {
  const f = el("div", "pr-fact"), w = el("span", "lk-words");
  f.dataset.s = state;
  w.append(el("b", null, title), ...(sub ? [el("small", null, sub)] : []));
  f.append(icon({ good: "check", look: "find", bad: "close" }[state]), w);
  return f;
}
/* What backs up a time, for the skater before it goes (you) and for the board. */
export function facts(x, { you = false, who = "", rink = "", names = (l) => l.join(", "), requests = null } = {}) {
  const out = [];
  out.push(x.seen ?? x.seen_in ? fact("good", you ? "You checked in" : "Checked in at the rink", [rink, x.seen_in && timeOf(x.seen_in)].filter(Boolean).join(", ") || null)
    : fact(you ? "look" : "bad", you ? "You didn't check in" : "No check in that day", you ? "Checking in at the rink helps your board say yes" : `Nothing shows ${who} was there`));
  if (x.ice) out.push(x.ice === "yes" ? fact("good", "There was ice", iceWords(x.slots) || null) : x.ice === "none" ? fact(you ? "look" : "bad", "No ice then", iceWords(x.slots) || "Nothing on the rink's schedule at that time") : fact("look", "Ice times not known", "This rink's times for that day aren't kept"));
  if (x.mates) out.push(x.mates.n ? fact("good", `${many(x.mates.n, "teammate")} skated then`, x.mates.names?.length ? names(x.mates.names) : null) : fact("look", "No teammates skated then", "None who counted their time"));
  if (x.tracked !== undefined) out.push(x.tracked ? fact("good", you ? "In your log" : "In their log", "A session was tracked that day") : fact("look", you ? "Not in your log" : "No session tracked", requests ? requests : you ? "No session was tracked" : null));
  return out;
}
export const nth = (n) => `${["First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth"][n - 1] || `Request ${n}`}${n <= 10 ? " request" : ""} this quarter`;

/* Whole skaters on the ice, each doing something else. A friend with no skater dressed yet stands as the usual one. */
const SCENES = ["night-cheer", "out-2", "out-1", "out-4", "out-3", "out-0"];
export function onIce(t, people, { sub = null, href = null, shelf = "ready" } = {}) {
  const box = el("ul", "pr-line"), pics = [];
  box.dataset.n = people.length > 6 ? "many" : people.length;
  box.append(...people.map((p, i) => {
    const li = el("li"), a = el(href ? "a" : "div", "pr-sk"), pic = hidden("", "pr-pic"), img = el("img"), { name, user } = t.short(p.username), tag = el("span", "pr-tag", name), outfit = dressedAs(p.outfit, p.wearing) || {};
    if (href) a.href = href(p);
    if (p.me) tag.classList.add("is-me");
    img.alt = "";
    img.decoding = "async";
    pic.append(img);
    if (user) tag.append(el("small", null, user));
    if (sub) tag.append(el("small", null, sub(p)));
    a.append(pic, tag);
    li.append(a);
    pics.push({ img, id: SCENES[i % SCENES.length], outfit });
    return li;
  }));
  if (pics.length) import("../../skill/pictures.js").then((m) => m.picturesIn(shelf, pics)).catch(() => {});
  return box;
}
/* An empty spot in the light, for the skater who isn't there yet. Only they are ever sent it. */
export function mySpot(min) {
  const li = el("li"), s = el("div", "pr-sk is-spot"), tag = el("span", "pr-tag is-gold", "Your spot");
  tag.append(el("small", null, min ? `${hAndM(min)} to go` : "Skate once to fill it"));
  s.append(hidden("", "pr-light"), tag);
  li.append(s);
  return li;
}
export const stepper = (value, { step, min, max, say, label, change = () => {} }) => {
  const s = el("div", "pr-step"), out = el("output"), set = (v) => {
    value = Math.max(min(), Math.min(max(), v));
    out.replaceChildren(say(value));
    less.disabled = value <= min();
    more.disabled = value >= max();
    change(value);
  };
  const b = (name, way, text) => {
    const x = button(null, "tm-step", () => set(way > 0 ? (Math.floor(value / step) + 1) * step : (Math.ceil(value / step) - 1) * step), text);
    x.append(icon(name));
    return x;
  }, less = b("minus", -1, `${label}: less`), more = b("plus", 1, `${label}: more`);
  out.setAttribute("aria-live", "polite");
  s.append(less, out, more);
  set(value);
  return { box: s, get: () => value, set };
};
