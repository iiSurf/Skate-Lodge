/* The first-day setup (design/first-day.html, the owner's yes 2026-12-13): three skippable steps that fill Home's empty
   cards: your rinks (Choose my ice, myice.js), your skates (skates/model.js) and tonight's skills (the practice log's
   plan). Each step writes what its own page writes; nothing new is stored about the rinks, skates or skills.

   The setup's own record, on this phone and, signed in, in the account (first_day, 0045, through account/records.js):
   whether it was shown, "Not now" on Home's "One step left" card, and the level step 3 was left on. Choices only, never
   typed. The age question is asked at sign-up only (the owner, 2026-12-13): a skater who isn't signed in is never
   asked, so the setup starts at step 1. Plain functions, so the tests can check them without a page. */

import { stamp } from "../account/stamps.js";

export const FIRST_DAY_KEY = "skatelodge.firstday.v1";
export const STEPS = ["rinks", "skates", "skills"];
const LEVEL = /^[a-z0-9-]{1,40}\/[a-z0-9-]{1,40}$/;
/* The level step 3 starts on until the skater picks one: the owner's own, and Practice's default. */
export const DEFAULT_LEVEL = "lts-freeskate/pre-free-skate";

export const emptyFirstDay = () => ({ seen: false, notNow: false, level: null });

export function cleanFirstDay(raw) {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  return { seen: o.seen === true, notNow: o.notNow === true, level: typeof o.level === "string" && LEVEL.test(o.level) ? o.level : null };
}

/* Two copies put together: shown on either is shown, a Not now on either stands, and the account's level wins where it
   has one (like the settings). */
export const mergeFirstDay = (mine, theirs) => cleanFirstDay({ seen: mine.seen || theirs.seen, notNow: mine.notNow || theirs.notNow, level: theirs.level || mine.level });
export const firstDayRow = (v) => ({ seen: v.seen, not_now: v.notNow, level: v.level });
export const firstDayFromRow = (r) => cleanFirstDay({ seen: r?.seen, notNow: r?.not_now, level: r?.level });
export const firstDayHas = (v) => Boolean(v.seen || v.notNow || v.level);

export function readFirstDay(storage = globalThis.localStorage) {
  try {
    return cleanFirstDay(JSON.parse(storage.getItem(FIRST_DAY_KEY) || "null"));
  } catch {
    return emptyFirstDay();
  }
}

/* Keeps a change on this phone, notes it for the account (stamps.js) and syncs a moment later. Returns false when the
   phone can't keep anything (a private window). */
export function writeFirstDay(change, { storage = globalThis.localStorage, sync = true } = {}) {
  const next = cleanFirstDay({ ...readFirstDay(storage), ...change });
  try {
    storage.setItem(FIRST_DAY_KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  stamp("firstday", undefined, storage);
  if (sync) import("../account/auto.js").then((m) => m.syncSoon()).catch(() => {});
  return true;
}

/* Which steps already have something in them. choices: My ice's choices (any list); skates: cleaned skates; log: the
   cleaned practice log. Tonight's skills count as done once there is a plan, or once anything was logged: a skater who
   already logs has found Practice. */
export function stepsDone({ choices = [], skates = null, log = null } = {}) {
  return {
    rinks: (choices?.size ?? choices?.length ?? 0) > 0,
    skates: Boolean(skates && skates.pairs && skates.pairs.length),
    skills: Boolean(log && ((log.plan && log.plan.items.length) || (log.sessions && log.sessions.length))),
  };
}
export const stepsLeft = (done) => STEPS.filter((s) => !done[s]);

/* Offered by itself once only, and only to a skater with nothing set up: someone who already uses Skate Lodge never
   sees it appear. Any time from You. */
export const shouldStart = (state, done) => !state.seen && stepsLeft(done).length === STEPS.length;

/* Right after asking to join a club, or joining one: "I have a code" led straight past the setup, and it had already counted
   as shown (the owner, 2026-12-23). The first step still empty, while two or more are; someone who said Not now, or who has
   most of it, isn't asked again. */
export const afterJoining = (state, done) => (state.notNow || stepsLeft(done).length < 2 ? null : stepsLeft(done)[0]);

const LEFT_TITLE = ["", "One step left", "Two steps left", "Three steps left"];
const LEFT_LINE = {
  rinks: "Pick your rinks for your next ice",
  skates: "Add your skates for blade time",
  skills: "Pick tonight's skills for your plan",
};

/* Home's "One step left" card: shown after the setup was shown, while a step is still empty, until a Not now. step is
   the first one left, which the card opens. */
export function leftCard(state, done) {
  if (!state.seen || state.notNow) return null;
  const left = stepsLeft(done);
  if (!left.length) return null;
  const of = STEPS.length;
  return { title: LEFT_TITLE[left.length], line: LEFT_LINE[left[0]], step: left[0], done: of - left.length, of };
}

/* Step 2: roughly how long since the blades were sharpened, in minutes. "Not sure" counts from nothing. */
export const SINCE = [[0, "Just now"], [300, "About 5 h"], [600, "10 h"], [1200, "20 h+"], ["unsure", "Not sure"]];
export const sinceMinutes = (v) => (typeof v === "number" && v >= 0 && v <= 6000 ? v : 0);

/* Step 3: tonight's plan with a skill added or taken off (at most 30, as Practice keeps), and with a target set. */
export function togglePlan(plan, skillId) {
  const items = plan.items.filter((it) => it.skillId !== skillId);
  if (items.length === plan.items.length && items.length < 30) items.push({ skillId, target: null });
  return { ...plan, items };
}
export const setTarget = (plan, skillId, target) => ({ ...plan, items: plan.items.map((it) => (it.skillId === skillId ? { ...it, target } : it)) });

/* A target in a few words, for a tag: "6 of 10", or "4 stars". */
export const shortTarget = (t) => (!t ? "" : "of" in t ? `${t.landed} of ${t.of}` : `${t.stars} ${t.stars === 1 ? "star" : "stars"}`);
