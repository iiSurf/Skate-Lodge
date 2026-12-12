/* What a journal page looks like in a list, shared by the journal page (journal.js) and the planner's Journal tab
   (programs.js): our own five faces, a dot for each element, and the note to next time. Everything that came from the
   skater goes through the html tag; only the faces' own drawing (fixed here) is raw. */

import { html, raw } from "../util.js";
import * as P from "../program/plan.js";
import * as J from "./model.js";

/* A round face, two eyes, and a mouth from turned down (1, Hard) to a big open smile (5, Great), with two little
   sparkles for Great. Coloured by css/journal.css, so every theme can have its own. */
const MOUTH = ["", "M15 33 Q24 26 33 33", "M15 31 Q24 28 33 31", "M15 30 L33 30", "M15 29 Q24 35 33 29", "M13 27 Q24 40 35 27 Z"];
export function face(n, cls = "") {
  if (!(n >= 1 && n <= 5)) return "";
  return raw(`<svg class="jn-face jn-f${n}${cls ? ` ${cls}` : ""}" viewBox="0 0 48 48" aria-hidden="true" focusable="false">`
    + `<circle class="jn-fbg" cx="24" cy="24" r="21"/><circle class="jn-eye" cx="17" cy="19" r="2.6"/><circle class="jn-eye" cx="31" cy="19" r="2.6"/>`
    + (n === 5 ? `<path class="jn-spark" d="M9 14 l3.5 -3.5 M39 14 l-3.5 -3.5"/>` : "")
    + `<path class="jn-mouth" d="${MOUTH[n]}"/></svg>`);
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

/* One page in a list: the day, the face, the dots, the start of the words, and that day's run-throughs. */
export function pageCard(p, page, href) {
  const r = J.runsOn(p.runs, page.day);
  const words = page.words.replace(/\s+/g, " ").trim();
  return html`<a class="card jn-page" href="${href}">
    <span class="jn-top"><b class="jn-date">${J.cardDay(page.day)}</b>${page.feel ? html`<span class="jn-fw">${face(page.feel)}<span class="sr-only">Felt ${J.feelWord(page.feel).toLowerCase()}</span></span>` : ""}</span>
    ${Object.keys(page.marks).length ? dots(p, page) : ""}
    ${words ? html`<span class="jn-ex">${words}</span>` : page.next ? "" : html`<span class="jn-ex jn-quiet">No words this day.</span>`}
    ${page.next ? html`<span class="jn-nx">Next time: ${page.next}</span>` : ""}
    ${r ? html`<span class="jn-runs">${J.runsWords(r)}</span>` : ""}
  </a>`;
}
