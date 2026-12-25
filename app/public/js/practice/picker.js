/* Choosing a level (the owner, 2026-12-24: all fourteen programs in Practice). First the program, a picture that opens all
   of them in their two groups, then the level as a number. The same small part in Practice, the first-day setup, the skill
   cards, a coach's homework and videos, and a session report. DOM calls only, never HTML strings. */

import { skillPic } from "../home/tiles.js";
import { yourPictures } from "../skill/pictures.js";
import { icon } from "../frame/icons.js";
import { choices } from "../skates/ui.js";

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const button = (cls, onClick) => {
  const b = el("button", cls);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
};

/* The skill each program's picture shows; the program's first skill if it isn't named here. */
const FACE = {
  "snowplow-sam": "sam-1.march-in-place", "lts-basic": "basic-3.fwd-stroking", hockey: "hockey-1.stance", "lts-adult": "adult-5.fwd-swing-rolls",
  adaptive: "adaptive-7.fwd-swizzles", "adaptive-badges": "badge-9.bunny-hop", "lts-freeskate": "pre-free-skate.waltz-jump", speed: "speed-1.basic-position",
  axel: "axel-on.standstill", synchro: "synchro-1.circle", dance: "dance-1.kilian", pairs: "pairs-3.spirals", theatre: "theatre-2.canon", artistry: "artistry-1.levels",
};
/* A level on its button: its number, or the words that tell it from the others. */
export const levelShort = (name) => /(\d+)$/.exec(name)?.[1] || (name.includes(", ") ? name.split(", ")[1].replace(/^./, (c) => c.toUpperCase()) : name.replace(/ Skating$/, ""));

/* The lists' levels put together by program, in the lists' own order. */
export function programsOf(levels) {
  const out = new Map();
  for (const l of levels) {
    const id = l.key.split("/")[0];
    if (!out.has(id)) out.set(id, { id, name: l.list, group: l.group, levels: [] });
    out.get(id).levels.push(l);
  }
  return [...out.values()];
}

/* levels: from skills.js; key: the one to start on; onPick(level): a tap chose another. Returns { box, level(), focus() }. */
export function levelPicker(levels, key, onPick) {
  const programs = programsOf(levels), last = new Map();
  let level = levels.find((l) => l.key === key) || levels[0];
  const mine = () => programs.find((p) => p.levels.includes(level));
  const faceOf = (p) => (p.levels.some((l) => l.skillIds.includes(FACE[p.id])) ? FACE[p.id] : p.levels[0].skillIds[0]);
  const at = (p) => programs.indexOf(p);

  const box = el("div", "lp"), open = button("lp-prog", () => sheet());
  open.setAttribute("aria-haspopup", "dialog");
  const take = (l) => {
    level = l;
    last.set(mine().id, l);
    onPick?.(l);
  };
  function draw() {
    const p = mine(), pic = skillPic(faceOf(p), at(p)), g = choices("Level", p.levels.map((l) => [l.key, levelShort(l.name)]), level.key, (k) => take(p.levels.find((l) => l.key === k))).g;
    open.replaceChildren(pic.pic, el("b", null, p.name), icon("open"));
    open.setAttribute("aria-label", `Program: ${p.name}. Change it`);
    g.className = "lp-nums";
    g.dataset.n = p.levels.length === 4 ? "4" : "6";
    p.levels.forEach((l, i) => {
      const words = levelShort(l.name);
      g.children[i].setAttribute("aria-label", l.name);
      if (!/^\d+$/.test(words)) g.children[i].dataset.w = p.levels.length === 2 ? "3" : words.length < 8 ? "2" : "6";
    });
    box.replaceChildren(open, g);
    yourPictures([pic]);
  }
  /* Every program, as your own skater doing something from it. */
  function sheet() {
    const d = el("dialog", "bell-sheet lp-sheet"), in_ = el("div", "bell-in"), h = el("h2", null, "Programs"), pics = [];
    d.setAttribute("aria-label", "Programs");
    h.tabIndex = -1;
    h.autofocus = true;
    in_.append(h);
    for (const group of [...new Set(programs.map((p) => p.group))]) {
      const grid = el("div", "lp-grid");
      grid.setAttribute("role", "group");
      grid.setAttribute("aria-label", group);
      for (const p of programs.filter((x) => x.group === group)) {
        const pic = skillPic(faceOf(p), at(p)), b = button("lp-tile", () => {
          d.close();
          if (p !== mine()) {
            level = last.get(p.id) || p.levels[0];
            draw();
            take(level);
          }
        });
        b.setAttribute("aria-pressed", String(p === mine()));
        b.append(pic.pic, el("b", null, p.name));
        pics.push(pic);
        grid.append(b);
      }
      in_.append(el("h3", "lk-h", group), grid);
    }
    const shut = button("btn btn--card", () => d.close());
    shut.textContent = "Close";
    in_.append(shut);
    d.append(in_);
    d.addEventListener("click", (e) => e.target === d && d.close());
    d.addEventListener("close", () => {
      d.remove();
      open.focus({ preventScroll: true });
    });
    document.body.append(d);
    d.showModal();
    yourPictures(pics);
  }
  last.set(mine().id, level);
  draw();
  return { box, level: () => level, focus: () => open.focus({ preventScroll: true }) };
}
