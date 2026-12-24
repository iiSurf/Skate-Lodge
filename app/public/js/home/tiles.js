/* Skills as pictures: tonight's plan, and a new skater's "Start here" (design/new-look-mix-home.jpg, the owner's yes
   2026-12-23). Your own skater does each one (skill/pictures.js), with a small ring for how far it is. DOM calls only. */

import { rings } from "../frame/ring.js";
import { tonightWords } from "../practice/tonight.js";
import { picturesFor } from "../skill/pictures.js";

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
export const nameOf = (s, id) => (s ? s.name.split(" (")[0] : id);

/* A picture on its own soft colour, with a ring in the corner when there's something to count. */
export function skillPic(id, i, x = null) {
  const pic = el("span", "sk-pic"), img = el("img");
  pic.dataset.t = String(i % 5);
  img.alt = "";
  img.decoding = "async";
  pic.append(img);
  if (x) {
    const r = rings(26, [{ r: 10.5, w: 4, c: x.done ? "done" : "blue", v: x.part }]);
    pic.append(r.svg);
  }
  return { pic, img, id };
}
function tile({ id, i, href, name, words, x }) {
  const li = el("li"), a = el("a", "hm-tile"), p = skillPic(id, i, x);
  a.href = href;
  a.append(p.pic, el("b", null, name));
  if (words) a.append(el("small", null, words));
  li.append(a);
  return { li, img: p.img, id };
}
/* Fills a list with tiles, then their pictures. outfit: what your skater wears. */
export function showTiles(list, tiles, outfit) {
  const made = tiles.map((t, i) => tile({ i, ...t }));
  list.replaceChildren(...made.map((m) => m.li));
  return picturesFor(made, outfit).catch(() => {});
}
export const planTiles = (lines, skills) => lines.map((x) => ({ id: x.skillId, x, href: `/skill#id=${encodeURIComponent(x.skillId)}`, name: nameOf(skills.get(x.skillId), x.skillId), words: tonightWords(x) }));

/* What a new skater can start with, each until it's done: the setup's own three steps, then their skater's clothes and a
   club. steps: the ones left (firstday/model.js). */
const START = {
  skills: ["pre-free-skate.waltz-jump", "/first-day#skills", "Pick skills"],
  rinks: ["basic-5.fo-three-turn", "/first-day#rinks", "Pick your rinks"],
  skates: ["basic-3.fwd-stroking", "/first-day#skates", "Add your skates"],
  dress: ["sit", "/wardrobe", "Dress up"],
  club: ["land", "/club", "Join a club"],
};
export const startTiles = (steps, { dressed = false, inClub = false } = {}) => [...["skills", "rinks", "skates"].filter((s) => steps.includes(s)), ...(dressed ? [] : ["dress"]), ...(inClub ? [] : ["club"])]
  .map((k) => ({ id: START[k][0], href: START[k][1], name: START[k][2] }));
