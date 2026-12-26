/* The way in to a skill's card (/skill#id=...) from the plan, the skill lists, your skills and the weekly report. Every skill
   in the lists has a card (tests/skillcard.test.js), so nothing heavy is loaded to find out. */

import { playIcon } from "../frame/icons.js";
import { link } from "../skates/ui.js";

export const cardHref = (id) => `/skill#id=${encodeURIComponent(id)}`;

/* "See how it's done": the skater, the coach videos and the drills. */
export function cardButton(id, name) {
  const a = link("", "btn btn--plain btn--small", cardHref(id));
  a.append(playIcon(), " See how it's done");
  a.setAttribute("aria-label", `See how it's done: ${name}`);
  return a;
}
/* The skill's own name, as the link. */
export function cardName(id, name, words = name) {
  const a = link(words, "sk-name", cardHref(id));
  a.setAttribute("aria-label", `${words}: open its skill card`);
  return a;
}
