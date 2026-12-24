/* What a journal page looks like in a list, shared by the journal page (journal.js) and the planner's Journal tab
   (programs.js): five faces, a dot for each element, and the note to next time. Everything that came from the
   skater goes through the html tag; only the faces' own drawing (fixed here) is raw. */

import { html, raw } from "../util.js";
import * as P from "../program/plan.js";
import * as J from "./model.js";
import { iconText } from "../frame/icons.js";

/* One of the frame's line icons. */
export const ic = (name) => raw(iconText(name));

/* The five faces, from Hard (1) to Great (5), as the drawing has them (design/new-look-more-gear.jpg, the owner's yes
   2026-12-24): the phone's own emoji, always beside its word for a screen reader. */
export const FACES = ["", "😣", "😐", "🙂", "😄", "🤩"];
export function face(n, cls = "") {
  if (!(n >= 1 && n <= 5)) return "";
  return raw(`<span class="jn-face${cls ? ` ${cls}` : ""}" aria-hidden="true">${FACES[n]}</span>`);
}

const MARK_WORD = { good: "good", shaky: "shaky", not: "not today" };

/* A dot for each of the program's elements, in program order: filled for good, shaky and not today, empty when not
   marked. Read aloud as one line, not as a row of numbers. */
export function dots(p, page) {
  const els = P.ordered(p);
  if (!els.length) return "";
  const said = els.map((e, i) => `${i + 1} ${e.name} ${MARK_WORD[page.marks[e.id]] || "not marked"}`).join(", ");
  return html`<span class="jn-dots" role="img" aria-label="${said}">${els.map((e, i) => html`<span class="jn-dot${page.marks[e.id] ? ` jn-${page.marks[e.id]}` : ""}">${i + 1}</span>`)}</span>`;
}

/* The note to next time, as a card (or a pinned sticky note in the Journal look). link: where "Open that page" goes. */
export function noteCard(note, link) {
  if (!note) return "";
  return html`<aside class="jn-note" aria-label="Your note from last time">
    <span class="jn-pin" aria-hidden="true"></span>
    <small>Your note from last time</small>
    <b>${note.next}</b>
    <span>${J.shortDay(note.day)}${link ? html` · <a href="${link}">Open that page</a>` : ""}</span>
  </aside>`;
}

/* One page in a list: the day, the face, the start of the words, the dots, and that day's run-throughs. */
export function pageCard(p, page, href) {
  const r = J.runsOn(p.runs, page.day);
  const words = page.words.replace(/\s+/g, " ").trim();
  const [y, m, d] = page.day.split("-").map(Number);
  return html`<a class="lk-ln jn-page" href="${href}">
    <span class="lk-date" aria-hidden="true"><small>${new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short" })}</small>${d}</span>
    <span class="lk-words"><b class="jn-date sr-only">${J.cardDay(page.day)}</b>
      ${words ? html`<span class="jn-ex">${words}</span>` : page.next ? "" : html`<span class="jn-ex jn-quiet">No words this day.</span>`}
      ${page.next ? html`<span class="jn-nx">Next time: ${page.next}</span>` : ""}
      ${Object.keys(page.marks).length ? dots(p, page) : ""}
      ${r ? html`<small class="jn-runs">${J.runsWords(r)}</small>` : ""}</span>
    ${page.feel ? html`<span class="jn-fw">${face(page.feel)}<span class="sr-only">Felt ${J.feelWord(page.feel).toLowerCase()}</span></span>` : ""}
  </a>`;
}
