/* Home's part of the first-day setup (design/first-day.html, the owner's yes 2026-12-13; as pictures since the new look,
   design/new-look-mix-home.jpg, 2026-12-23):
   - the setup opens by itself once, for a skater with nothing set up yet (firstday/model.js); signed in, only after
     the account's records have come down, so a new phone never offers it to someone who already has them;
   - "Start here": while a step the skater skipped is still empty, until it's done or Not now;
   - Tonight's skills: the plan Practice keeps, each skill a picture that opens its card;
   - signed out, one quiet line saying it's all on this phone.
   Read from this phone only; nothing is sent from here except a Not now (the setup's own record). DOM calls only. */

import { cleanLog } from "../practice/log.js";
import { readSkates } from "../skates/store.js";
import { loadSkills } from "../practice/skills.js";
import { signedInAs } from "../account/auto.js";
import { MY_ICE } from "../myice.js";
import { FIRST_DAY_KEY, readFirstDay, writeFirstDay, stepsDone, stepsLeft, shouldStart, leftCard } from "../firstday/model.js";
import { tonight } from "../practice/tonight.js";
import { localOutfit, localWorn } from "../skill/outfit.js";
import { picturesFor } from "../skill/pictures.js";
import { showTiles, planTiles, startTiles, skillPic } from "./tiles.js";
import { todayISO } from "../util.js";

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

/* "Start here": a picture for each step still empty, then your skater's clothes and a club, until it's done or Not now.
   club: true once the account says you're in one. */
let inClub = false;
export function clubIs(c) {
  inClub = Boolean(c);
  showFirstDay();
}
function showStart(card, done) {
  const box = $("hm-start");
  if (!box) return;
  box.hidden = !card;
  if (!card) return box.replaceChildren();
  const top = el("div", "lk-h"), no = el("button", null, "Not now"), list = el("ul", "hm-tiles");
  no.type = "button";
  no.addEventListener("click", () => {
    writeFirstDay({ notNow: true });
    showFirstDay();
  });
  top.append(el("h2", null, "Start here"), no);
  list.setAttribute("aria-label", `${card.title}: ${card.done} of ${card.of} done`);
  box.replaceChildren(top, list);
  showTiles(list, startTiles(stepsLeft(done), { dressed: Boolean(localOutfit()), inClub }), localWorn());
}

/* A part is drawn, or won't be shown: the room held for it since before the page was drawn (home/room.js) is given back. */
export function placed(...parts) {
  const root = document.documentElement, held = (root?.getAttribute?.("data-room") || "").split(" ");
  if (held.some((x) => parts.includes(x))) root.setAttribute("data-room", held.filter((x) => !parts.includes(x)).join(" "));
}

let skills = null;
/* Tonight's skills as pictures, each with how far it is. Nothing picked, and no "Start here" to say so: one line to Practice. */
async function showPlan(lines, starting) {
  const box = $("hm-skills");
  if (!box) return;
  box.hidden = !lines.length && starting;
  if (box.hidden) return;
  if (!skills && lines.length) {
    try {
      skills = (await loadSkills()).skills;
    } catch {
      skills = new Map();
    }
  }
  const top = el("div", "lk-h"), all = el("a", null, "Practice");
  all.href = "/practice";
  top.append(el("h2", null, "Tonight's skills"), all);
  if (!lines.length) {
    const p = skillPic("pre-free-skate.waltz-jump", 0), a = el("a", "lk-card lk-ln"), w = el("span", "lk-words");
    a.href = "/practice";
    w.append(el("b", null, "Pick tonight's skills"), el("small", null, "Each one lands here as a picture"));
    a.append(p.pic, w);
    box.replaceChildren(top, a);
    return void picturesFor([p], localWorn()).catch(() => {});
  }
  const list = el("ul", "hm-tiles");
  box.replaceChildren(top, list);
  showTiles(list, planTiles(lines, skills), localWorn());
}

/* The plan as it stands now, with today's tries (practice/tonight.js): the rings count it too. */
export function tonightNow(log = readLog(), today = todayISO(new Date())) {
  return tonight(log.plan, log.sessions, cleanLog({ schema: 1, sessions: [readJSON("skatelodge.practice.v1.draft", null)].filter(Boolean) }).sessions[0] || null, today);
}

/* Draws them from what this phone has now; nothing is drawn again when it would be the same, so a picture never blinks. */
let said = "";
export function showFirstDay() {
  const log = readLog(), done = doneNow(log), card = leftCard(readFirstDay(), done), lines = tonightNow(log), worn = JSON.stringify(localWorn());
  const says = JSON.stringify([card, lines, worn, inClub]);
  const line = $("hm-phone");
  if (line) line.hidden = signedIn() || !(done.rinks || done.skates || done.skills);
  placed("phone");
  if (says === said) return;
  said = says;
  showStart(card, done);
  showPlan(lines, Boolean(card)).catch(() => {}).finally(() => placed("left", "plan"));
}
