/* The list of people that opens over a box after an @ (messages/atname.js says who fits), for the chat's box and the one in a
   thread beside it. */

import { el, button } from "./el.js";
import { clubHead } from "../club/faces.js";
import { called, beside } from "../club/names.js";
import { atPart, hitsFor, tagOf } from "./atname.js";
import { roleWords } from "./channel.js";

/* The list over a box. people() answers with who's in the channel, held() with their names, here() with something that
   changes when another chat opens, put(from, to, words) writes in the box. */
export function mentions({ box, list, said, people, held, here, put }) {
  let on = "";
  const hide = () => {
    list.hidden = true;
    on = "";
  };
  async function look() {
    if (atPart(box.value, box.selectionStart) === null) return hide();
    const place = here(), all = await people();
    if (here() !== place) return;
    const part = atPart(box.value, box.selectionStart), hits = part === null ? [] : hitsFor(all, part, held());
    if (!hits.length) {
      said.textContent = "";
      return hide();
    }
    const sign = JSON.stringify(hits.map((p) => [p.username, called(held(), p.username)]));
    said.textContent = `${hits.length} ${hits.length === 1 ? "person" : "people"} to choose from`;
    list.hidden = false;
    if (sign === on) return;
    on = sign;
    list.replaceChildren(...hits.map((p) => {
      const user = beside(held(), p.username);
      const b = button(null, null, () => {
        const at = box.selectionStart, n = atPart(box.value, at);
        if (n === null) return hide(); // the cursor has moved off
        put(at - n.length - 1, at, `@${tagOf(held(), p.username)} `);
        hide();
      }, `@${called(held(), p.username)}, ${user ? `${user}, ` : ""}${roleWords(p)}`);
      const who = el("span", "ms-names-who", called(held(), p.username));
      who.append(el("small", null, [user, roleWords(p)].filter(Boolean).join(" · ")));
      b.append(clubHead(p, held()), who);
      return b;
    }));
    list.scrollTop = 0;
  }
  box.addEventListener("blur", () => setTimeout(() => list.contains(document.activeElement) || hide(), 150));
  list.addEventListener("focusout", (e) => list.contains(e.relatedTarget) || e.relatedTarget === box || hide());
  /* In the list: up and down move by one, up from the first goes back to the box, and Escape shuts it. */
  list.addEventListener("keydown", (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step && e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    const all = [...list.querySelectorAll("button")], to = all.indexOf(document.activeElement) + step;
    if (step && to >= 0) return all[Math.min(to, all.length - 1)]?.focus();
    box.focus({ preventScroll: true });
    if (!step) hide();
  });
  /* True when the key was for the list. */
  const key = (e) => {
    if (list.hidden || e.isComposing) return false;
    if (e.key === "Escape") return hide(), true;
    if (e.key === "ArrowDown") return e.preventDefault(), list.querySelector("button")?.focus(), true;
    if (e.key !== "Enter" || e.shiftKey || !atPart(box.value, box.selectionStart)) return false;
    e.preventDefault();
    list.querySelector("button")?.click();
    return true;
  };
  return { look, hide, key };
}
