/* Opening the season sheet: from Sessions ("Season so far" and each past season), and once by itself on Home or
   Practice for the season just finished (season/model.js's dueSeason). Everything comes from this phone's own records
   (the practice log and programs, synced with the account when signed in) and, signed in, the skater's own XP. */

import * as Z from "./model.js";
import { readLog } from "../skates/store.js";
import { readPrograms } from "../account/records.js";
import { loadSkills } from "../practice/skills.js";
import { todayISO, whenClear } from "../util.js";

/* The month this skater's season starts: theirs, or July. */
export function readMonth(storage = globalThis.localStorage) {
  try {
    return Z.monthOrDefault(storage.getItem(Z.SEASON_KEY));
  } catch {
    return Z.DEFAULT_MONTH;
  }
}

let skills = null;
const names = async () => {
  try {
    skills ||= await loadSkills();
  } catch {
    skills = null;
  }
  return (id) => skills?.skills.get(id)?.name.split(" (")[0] || id.split(".").pop().replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
};

/* first: as in weekopen.js. */
export async function openSeason(season, today = todayISO(), first = null) {
  const log = readLog();
  let programs = [];
  try {
    programs = readPrograms();
  } catch {
    /* none */
  }
  const totals = Z.seasonTotals(season, { sessions: log.sessions, programs, today });
  const [{ showSeasonSheet, momentWords }, skillName] = await Promise.all([import("../game/seasonsheet.js"), names()]);
  const auto = import("../account/auto.js").catch(() => null);
  const to = today < season.end ? today : season.end;
  await showSeasonSheet({
    first: first && (async () => (await whenClear(), first())), // the toy toss may have opened while this was asked for
    season, totals,
    best: momentWords(Z.bestMoment(totals), skillName),
    who: auto.then((m) => m?.myName()).catch(() => null),
    xp: auto.then((m) => m?.mySeason(season.start, to)).catch(() => null),
  });
}

/* Home and Practice: the season just finished, once, if it had sessions and nothing else is open. True when it's due,
   so the week sheet waits for the next visit. */
export function maybeShowSeason(storage = globalThis.localStorage) {
  try {
    const today = todayISO();
    const season = Z.dueSeason(readLog().sessions, readMonth(storage), today, storage.getItem(Z.SEEN_KEY));
    if (!season) return false;
    setTimeout(() => {
      if (document.querySelector("dialog[open]") || document.hidden) return;
      openSeason(season, today, () => storage.setItem(Z.SEEN_KEY, season.start)).catch(() => {});
    }, 1200);
    return true;
  } catch {
    /* no storage: no sheet */
    return false;
  }
}

/* A new start month on You: the season that month just finished isn't news, so it doesn't open by itself. */
export function pickMonth(m, storage = globalThis.localStorage) {
  const month = Z.cleanMonth(m);
  if (!month) return false;
  storage.setItem(Z.SEASON_KEY, String(month));
  storage.setItem(Z.SEEN_KEY, Z.seasonBefore(todayISO(), month).start);
  return true;
}
