/* Opening the week sheet: from Sessions ("This week" and each past week with a session), and once by itself on Home or
   Practice for the week just finished (season/week.js's dueWeek). Everything comes from this phone's own records (the
   practice log and programs, synced with the account when signed in) and, signed in, the skater's own goal ring and XP
   from the database (my_progress, and my_season for an older week). Nothing is sent anywhere. */

import * as W from "./week.js";
import { addDays, momentWords, weekday, longDay } from "./model.js";
import { readLog } from "../skates/store.js";
import { readPrograms } from "../account/records.js";
import { loadSkills } from "../practice/skills.js";
import { todayISO, whenClear } from "../util.js";

let skills = null;
const names = async () => {
  try {
    skills ||= await loadSkills();
  } catch {
    skills = null;
  }
  return (id) => skills?.skills.get(id)?.name.split(" (")[0] || id.split(".").pop().replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
};

/* Signed in: the week's ring and XP. Never waits more than 3 seconds; signed out or offline, null. */
async function fromAccount(week) {
  const ask = (async () => {
    const auto = await import("../account/auto.js");
    const p = await auto.myProgress();
    if (!p || p.signedIn === false || p.error) return null;
    let ring = W.ringFor(week, p, null);
    if (ring) return { ring, xp: ring.xp };
    const [mine, year] = await Promise.all([auto.mySeason(week.start, week.end), auto.mySeason(addDays(week.start, -357), week.end)]);
    if (!mine || !year) return null;
    ring = W.ringFor(week, p, year.rings);
    return ring ? { ring, xp: mine.gained } : null;
  })().catch(() => null);
  return Promise.race([ask, new Promise((ok) => setTimeout(() => ok(null), 3000))]);
}

/* first: run just before it shows, once nothing else is open: for the one that opens by itself. */
export async function openWeek(week, today = todayISO(), first = null) {
  const log = readLog();
  let programs = [];
  try {
    programs = readPrograms();
  } catch {
    /* none */
  }
  const totals = W.weekTotals(week, { sessions: log.sessions, programs, today });
  const [{ showWeekSheet }, skillName, account] = await Promise.all([import("../game/weeksheet.js"), names(), fromAccount(week)]);
  const moment = W.bestMoment(totals);
  /* The week names the weekday, as drawn; an older week, the day and month too. */
  const words = momentWords(moment, skillName, totals.thisWeek || week.start === W.weekBefore(today).start ? weekday : longDay);
  await showWeekSheet({
    first: first && (async () => (await whenClear(), first())), // the toy toss may have opened while this was asked for
    week, totals,
    /* When and where, in a few words, and the skill your skater does beside them. */
    best: words && { title: words.title, sub: words.sub.replace(/(, after [^,]*)?\.$/, ""), skillId: moment.skillId || null, first: moment.kind === "first" },
    buddy: import("../account/auto.js").then((m) => m.gameCall("my_extras")).then((x) => (x?.ok ? x.buddy : null)).catch(() => null),
    ring: account?.ring || null,
    xp: account ? account.xp : null,
  });
}

/* Home and Practice: the week just finished, once, if it had sessions and nothing else is open. */
export function maybeShowWeek(storage = globalThis.localStorage) {
  try {
    const today = todayISO();
    const week = W.dueWeek(readLog().sessions, today, storage.getItem(W.WEEK_SEEN_KEY));
    if (!week) return false;
    setTimeout(() => {
      if (document.querySelector("dialog[open]") || document.hidden) return;
      openWeek(week, today, () => storage.setItem(W.WEEK_SEEN_KEY, week.start)).catch(() => {});
    }, 1200);
    return true;
  } catch {
    /* no storage: no sheet */
    return false;
  }
}
