/* Tonight's plan as a list of pictures (design/new-look-mix-pages.jpg, the owner's yes 2026-12-23): your skater doing each
   skill, a dot a try or gold stars, and how far it is. Every skill of a level as rows to add. DOM calls only. */

import { skillPic, nameOf } from "../home/tiles.js";
import { tonightWords } from "./tonight.js";
import { icon, playIcon } from "../frame/icons.js";
import { cardHref } from "../skill/link.js";
import { STAR_NAMES } from "./log.js";

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const playDot = () => {
  const d = el("span", "pl-play");
  d.append(playIcon());
  return d;
};
const hide = (n) => (n.setAttribute("aria-hidden", "true"), n);

/* { dots: [on, of] }, { stars: n } or null, and what's at the end of the line. */
export function howFar(x) {
  const t = x.target, count = t && "of" in t ? Math.max(t.of, x.tries) : x.tries;
  if (count) return { dots: [x.landed, count], end: x.done && t ? "Done" : `${x.landed}/${count}` };
  if (x.stars || t?.stars) return { stars: x.stars, end: x.done && t ? "Done" : "" };
  return { end: "" };
}
/* The same, in words for a screen reader. */
export function sayFar(x) {
  const h = howFar(x), done = h.end === "Done" ? ", done" : "";
  if (h.dots) return `${h.dots[0]} of ${h.dots[1]} landed${done}`;
  if (h.stars != null) return h.stars ? `${h.stars} of 5 stars, ${STAR_NAMES[h.stars].toLowerCase()}${done}` : `aim for ${x.target.stars} ${x.target.stars === 1 ? "star" : "stars"}`;
  return tonightWords(x);
}
function marks(x) {
  const h = howFar(x);
  if (h.dots) {
    const [on, of] = h.dots;
    if (of > 12) {
      const m = hide(el("span", "lk-meter pl-meter")), i = el("i");
      i.style.setProperty("--p", `${Math.round((on / of) * 100)}%`);
      m.append(i);
      return m;
    }
    const box = hide(el("span", "pl-dots"));
    for (let i = 0; i < of; i++) box.append(el("i", i < on ? "is-on" : null));
    return box;
  }
  if (h.stars != null) {
    const box = hide(el("span", "pl-stars"));
    for (let i = 0; i < 5; i++) box.append(el("i", i < h.stars ? "is-on" : null, i < h.stars ? "★" : "☆"));
    return box;
  }
  return el("small", null, x.fresh ? "New tonight" : tonightWords(x));
}

/* One line. x: from tonight(); s: the skill; item: the plan's own; coach: whose video there is, or null. Returns the line
   and its picture's <img>. */
export function planLine(x, i, { s, item = null, coach = null }) {
  const a = el("a", "lk-ln pl-ln"), p = skillPic(x.skillId, i), words = el("span", "lk-words"), h = howFar(x), name = nameOf(s, x.skillId);
  a.href = `${cardHref(x.skillId)}${coach ? "&at=videos" : ""}`;
  a.dataset.skill = x.skillId;
  a.dataset.focus = `line|${x.skillId}`;
  a.setAttribute("aria-label", [name, sayFar(x), coach && `with a video from ${coach}`, item?.cues?.length && `${item.coach || "Your coach"} says: ${item.cues.join(", ")}`].filter(Boolean).join(". "));
  if (coach) p.pic.append(hide(playDot()));
  words.append(el("b", null, name));
  if (!item?.cues?.length || howFar(x).dots || howFar(x).stars != null) words.append(marks(x));
  if (item?.cues?.length) words.append(el("small", "pl-cues", `${item.coach ? `${item.coach}: ` : ""}${item.cues.join(", ")}`));
  a.append(p.pic, words);
  if (h.end) a.append(el("span", `lk-end${h.end === "Done" ? " is-done" : ""}`, h.end));
  return { row: a, img: p.img, id: x.skillId };
}
/* With nothing planned: one picture and one button. */
export function noPlan(onPick) {
  const box = el("div", "pl-none"), p = skillPic("glide", 0), b = el("button", "btn", "Pick skills");
  b.type = "button";
  b.addEventListener("click", onPick);
  box.append(p.pic, el("h3", null, "What are you working on?"), b);
  return { box, img: p.img, id: "glide" };
}

/* A skill of the level: its picture and name open it, and + puts it in tonight's plan. Pressed again, the same button
   takes it back off (the owner, 2026-12-24). said: how it's going, or nothing. */
export function skillLine(s, i, { said = "", planned = false, onAdd, focus }) {
  const row = el("div", "pl-add"), a = el("a", "lk-ln"), p = skillPic(s.id, i), words = el("span", "lk-words"), b = el("button", "pl-plus");
  a.href = cardHref(s.id);
  a.dataset.skill = s.id;
  const more = [s.bonus && "Optional", said].filter(Boolean).join(", ");
  words.append(el("b", null, nameOf(s, s.id)));
  if (more) words.append(el("small", null, more));
  a.setAttribute("aria-label", `${s.name}${more ? `. ${more}` : ""}: open its skill card`);
  a.append(p.pic, words);
  b.type = "button";
  b.dataset.focus = focus;
  b.setAttribute("aria-pressed", String(planned));
  b.setAttribute("aria-label", `${s.name}, in tonight's plan`);
  b.append(icon(planned ? "check" : "plus"));
  b.addEventListener("click", onAdd);
  row.append(a, b);
  return { row, img: p.img, id: s.id };
}

/* The last day skated before today: a date, where, and how much. */
export function lastLine(sessions, today) {
  const s = [...(sessions || [])].filter((x) => x.date < today).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  if (!s) return null;
  const d = new Date(s.date + "T12:00:00"), date = el("span", "lk-date"), bar = el("span", "lk-bar"), words = el("span", "lk-words"), h = Math.floor(s.minutes / 60), m = s.minutes % 60;
  date.append(el("small", null, d.toLocaleDateString(undefined, { weekday: "short" })), String(d.getDate()));
  bar.dataset.k = "last";
  words.append(el("b", null, "Last session"), el("small", null, [s.rink?.name, [h && `${h} h`, m && `${m} min`].filter(Boolean).join(" ")].filter(Boolean).join(", ")));
  const n = s.entries.length, parts = [date, bar, words];
  if (n) parts.push(el("span", "lk-end", `${n} ${n === 1 ? "skill" : "skills"}`));
  return parts;
}
