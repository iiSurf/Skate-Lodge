/* Home's part of the first-day setup (design/first-day.html, the owner's yes 2026-12-13, "with the Tonight's plan card
   on Home"):
   - the setup opens by itself once, for a skater with nothing set up yet (firstday/model.js); signed in, only after
     the account's records have come down, so a new phone never offers it to someone who already has them;
   - "One step left": while a step the skater skipped is still empty, until it's done or Not now;
   - Tonight's plan: up to three lines of the plan Practice keeps; a tap opens Practice;
   - signed out, one quiet line saying it's all on this phone.
   Read from this phone only; nothing is sent from here except a Not now (the setup's own record). DOM calls only. */

import { cleanLog } from "../practice/log.js";
import { readSkates } from "../skates/store.js";
import { loadSkills } from "../practice/skills.js";
import { signedInAs } from "../account/auto.js";
import { MY_ICE } from "../myice.js";
import { FIRST_DAY_KEY, readFirstDay, writeFirstDay, stepsDone, shouldStart, leftCard, shortTarget } from "../firstday/model.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
function readJSON(key, fallback) {
  try {
    const t = localStorage.getItem(key);
    return t ? JSON.parse(t) : fallback;
  } catch {
    return fallback;
  }
}

const readLog = () => cleanLog(readJSON("skatelodge.practice.v1", null));
const myChoices = () => {
  const v = readJSON(MY_ICE, []);
  return Array.isArray(v) ? v.filter((k) => typeof k === "string") : [];
};
export const doneNow = (log = readLog()) => stepsDone({ choices: myChoices(), skates: readSkates(), log });

/* Whether this browser keeps anything at all. One that doesn't would never remember that the setup was shown, and every
   visit to Home would lead back into it (sweep 2, 2026-12-22). */
function keepsThings() {
  try {
    localStorage.setItem(FIRST_DAY_KEY, JSON.stringify(readFirstDay()));
    return true;
  } catch {
    return false;
  }
}

/* Opens the setup instead of Home when it's due (or what's given: the welcome page, in a wide window). Returns true
   when it did. */
export function setupIfNew(open = () => location.replace("/first-day")) {
  if (!shouldStart(readFirstDay(), doneNow()) || !keepsThings()) return false;
  open();
  return true;
}

/* Signed out: right away. Signed in: once the account's records are on this phone (autoSync's answer), and only if the
   sync went through. */
export const signedIn = () => Boolean(signedInAs());

function showLeft(card) {
  const box = $("hm-left");
  if (!box) return;
  if (!card) {
    box.hidden = true;
    box.replaceChildren();
    return;
  }
  const ring = el("span", "hm-ring");
  ring.style.setProperty("--p", String(Math.round((100 * card.done) / card.of)));
  ring.append(el("span", null, `${card.done}/${card.of}`));
  ring.setAttribute("aria-hidden", "true");
  const words = el("div", "hm-left-words");
  words.append(el("b", null, card.title), el("span", null, card.line));
  const add = el("a", "hm-left-add", "Add ›");
  add.href = `/first-day#${card.step}`;
  add.setAttribute("aria-label", `${card.title}: ${card.line}. ${card.done} of ${card.of} done. Add`);
  const no = el("button", "hm-left-no", "Not now");
  no.type = "button";
  no.addEventListener("click", () => {
    writeFirstDay({ notNow: true });
    showLeft(null);
  });
  const acts = el("div", "hm-left-acts");
  acts.append(add, no);
  box.replaceChildren(ring, words, acts);
  box.hidden = false;
}

/* A part is drawn, or won't be shown: the room held for it since before the page was drawn (home/room.js) is given back. */
export function placed(...parts) {
  const root = document.documentElement, held = (root?.getAttribute?.("data-room") || "").split(" ");
  if (held.some((x) => parts.includes(x))) root.setAttribute("data-room", held.filter((x) => !parts.includes(x)).join(" "));
}

let skills = null;
async function showPlan(log) {
  const box = $("hm-plan");
  if (!box) return;
  const items = log.plan.items.slice(0, 3);
  if (!items.length) {
    box.hidden = true;
    return;
  }
  if (!skills) {
    try {
      skills = (await loadSkills()).skills;
    } catch {
      skills = new Map();
    }
  }
  const top = el("div", "hm-plan-top");
  top.append(el("p", "hm-eyebrow", "Tonight's plan"), el("span", "hm-plan-open", "Open ›"));
  const ul = el("ul");
  for (const it of items) {
    const s = skills.get(it.skillId);
    const li = el("li");
    li.append(el("i", null), el("b", null, s ? s.name.split(" (")[0] : it.skillId));
    if (it.target) li.append(el("span", null, shortTarget(it.target)));
    ul.append(li);
  }
  const more = log.plan.items.length - items.length;
  box.replaceChildren(top, ul);
  if (more > 0) box.append(el("p", "hm-plan-more", `and ${more} more`));
  box.setAttribute("aria-label", `Tonight's plan: ${log.plan.items.length} ${log.plan.items.length === 1 ? "skill" : "skills"}. Open Practice`);
  box.hidden = false;
}

/* Draws the two cards and the line from what this phone has now. */
export function showFirstDay() {
  const log = readLog();
  const done = doneNow(log);
  showLeft(leftCard(readFirstDay(), done));
  showPlan(log).catch(() => {}).finally(() => placed("plan"));
  const line = $("hm-phone");
  if (line) line.hidden = signedIn() || !(done.rinks || done.skates || done.skills);
  placed("left", "phone");
}
