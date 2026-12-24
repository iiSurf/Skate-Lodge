/* What stands on the rink map's picture, from what rink_map() sent (design/rink-map-night.jpg, the owner's yes 2026-12-24):
   each rink's name with a rough count, the faces of the friends who are there, and the plain list for use at the rink.
   Text only: names go on the page with textContent, never as markup. */

import { mapName, sides, statusWords } from "./layout.js";
import { headOf } from "../pond/heads.js";
import { icon } from "../frame/icons.js";

export const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const MOST = 3;
const howMany = (n) => (n === 1 ? "1 friend" : `${n} friends`);

/* The rinks as buttons over the picture. place(places, moving) puts them where the picture says each rink is; a name only
   changes sides once the picture is still. */
export function spotsOn(box, onRink, onKeys) {
  const all = new Map();
  let last = null;
  const put = () => {
    if (!last) return;
    const list = [];
    for (const [id, s] of all) {
      const p = last.get(id);
      s.b.hidden = !p;
      if (!p) continue;
      for (const [k, v] of Object.entries({ "--x": p.x, "--y": p.y, "--low": p.low - p.y, "--half": p.half })) s.b.style.setProperty(k, `${v.toFixed(1)}px`);
      list.push({ id, ...p, w: s.w, h: s.h, pin: s.pin });
    }
    return list;
  };
  const settle = () => {
    for (const [id, side] of sides(put() || [])) all.get(id).b.dataset.side = side;
    /* A name never sits on the big count at the top. */
    const c = document.getElementById("rm-count")?.getBoundingClientRect();
    for (const s of all.values()) {
      const r = s.words.getBoundingClientRect();
      s.words.classList.toggle("is-under", Boolean(c?.width) && r.top < c.bottom && r.bottom > c.top && r.left < c.right && r.right > c.left);
    }
  };
  return {
    /* rinks: [{ id, name, crowd, people }]; the button a finger or the keyboard is on is never made again. */
    draw(rinks) {
      for (const r of rinks) {
        let s = all.get(r.id);
        if (!s) {
          const b = el("button", "rm-spot"), hit = el("i"), words = el("span", "rm-words");
          b.type = "button";
          b.dataset.side = "below";
          b.append(hit, words);
          b.addEventListener("click", () => onRink(r.id, b));
          /* Reached with the keyboard, a rink comes to the middle, so it's never off the edge. */
          b.addEventListener("focus", () => b.matches(":focus-visible") && onKeys?.(r.id));
          box.append(b);
          all.set(r.id, (s = { b, words, pin: null }));
        }
        const people = r.people.slice(0, MOST), more = r.people.length - people.length;
        s.words.replaceChildren(el("b", null, mapName(r.name)), ...(r.crowd ? [el("small", null, r.crowd.short)] : []));
        s.b.setAttribute("aria-label", [r.name, r.crowd?.say, r.people.length ? `${howMany(r.people.length)} here` : ""].filter(Boolean).join(", "));
        s.b.querySelector(".rm-pin")?.remove();
        s.pin = null;
        if (people.length) {
          const pin = el("span", "rm-pin");
          pin.append(...people.map((p) => headOf(p)), ...(more > 0 ? [el("span", "rm-more", `+${more}`)] : []));
          s.b.append(pin);
          s.pin = { w: pin.offsetWidth, h: pin.offsetHeight + 10 };
        }
        [s.w, s.h] = [s.words.offsetWidth, s.words.offsetHeight];
      }
      for (const [id, s] of all) if (!rinks.some((r) => r.id === id)) s.b.remove(), all.delete(id);
      settle();
    },
    place(places, moving) {
      last = places;
      if (moving) put();
      else settle();
    },
    focus: (id) => all.get(id)?.b.focus({ preventScroll: true }),
  };
}

/* The plain list: big type, nothing moving. rinks as above, your rink first. */
export function listOf(rinks, { here, onRink }) {
  return rinks.map((r) => {
    const b = el("button", "lk-ln rm-line"), words = el("span", "rm-g"), faces = el("span", "lk-faces");
    b.type = "button";
    b.dataset.rink = r.id;
    words.append(el("b", null, r.name), el("small", null, r.id === here ? "You're here" : r.people.length ? r.people.map((p) => p.username).join(", ") : [r.session && `${r.session.kind} ${r.session.when[0].toLowerCase()}${r.session.when.slice(1)}`, r.crowd?.short].filter(Boolean).join(" · ")));
    faces.append(...r.people.slice(0, MOST).map((p) => headOf(p)));
    b.append(words, ...(r.people.length ? [faces] : []), icon("go"));
    b.addEventListener("click", () => onRink(r.id, b));
    return b;
  });
}

/* A friend at a rink: their face and name open Block and Report, and the bubble a message to them. */
export function personRow(p, { since, onPerson }) {
  const row = el("div", "lk-ln rm-who"), b = el("button", "rm-him"), words = el("span", "rm-g"), say = el("a", "rm-say");
  const doing = [statusWords(p.status), since && `since ${since}`].filter(Boolean);
  b.type = "button";
  row.dataset.who = p.username;
  words.append(el("b", null, p.username), el("small", null, doing.join(" · ")));
  b.append(headOf(p), words);
  b.setAttribute("aria-label", `${p.username}, ${doing.join(", ")}. Block or report`);
  b.addEventListener("click", () => onPerson(p, b));
  row.append(b);
  if (p.friend) {
    say.href = `/messages#u=${p.username}`;
    say.setAttribute("aria-label", `Message ${p.username}`);
    say.append(icon("bubble"));
    row.append(say);
  }
  return row;
}
