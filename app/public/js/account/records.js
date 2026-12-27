/* The records that used to stay on the phone only, synced with the skater's account (the owner, 2026-12-06: "Any
   important details in the entire application can not be stored in the phone browser, it has to be stored safely in
   supabase"; the plan in LOG.md, approved the same day). Called by the practice log's sync (sync.js) after the log and
   Jump Lab, so the same protections hold: nothing goes until this phone has synced with this account or the skater
   said yes, one sync at a time, deletions go first, and a sign-out during the sync stops it writing to the phone.

   - Planned programs: one row each. When one is changed on two phones before either syncs, the later change wins whole
     (the owner, 2026-12-06). A program deleted here waits as a deletion (waiting.js) and is deleted from the account
     first; one deleted on another phone (gone from the account, saved there before, and not changed here since) is
     removed here too. The music's shape stays on the phone, like the music (the owner, 2026-12-06); the music room's
     settings go with the program (0032), and the music file never does. Run-throughs by day go their own way: counting
     one doesn't change the program's time, and each sync puts the phone's counts and the account's together (runsPlan),
     so neither a plan made elsewhere nor a count made at the rink with no signal takes away the other (the separate
     review, 2026-12-12).
   - Starred calendar sessions, Choose my ice, each skill page's ticked drills, the settings (colour theme, My ice or
     All ice, the month a season starts, the top of Home), your skates (pairs, boots and sharpenings, 0029) and aches and rest (sore spots and planned rest days,
     0038, health details only the skater reads), punch cards and passes, and warm-up routines and the ones finished
     (0040), and the first-day setup's own record (0045): one small record each, the later one wins whole, by the times
     in stamps.js.
   Everything brought down is cleaned as the page would clean it: what comes from the account is text from outside. */

import * as P from "../program/plan.js";
import { readStamps, readSame, readSent, noteSent, agree, stamp, claimStamps, stampsUser } from "./stamps.js";
import { keptPicks, isSharedKey } from "../shared.js";
import { todayIn } from "../schedule.js";
import { SKATES_KEY, cleanSkates } from "../skates/model.js";
import { mergeRuns, sameRuns, cleanRuns, dayOk } from "../music/clean.js";
import { ACHES_KEY, cleanAches } from "../practice/aches.js";
import { PUNCH_KEY, cleanPunch } from "../practice/punch.js";
import { WARMUP_KEY, cleanWarmup } from "../warmup/model.js";
import { SEASON_KEY, cleanMonth } from "../season/model.js";
import { FIRST_DAY_KEY, cleanFirstDay, firstDayRow, firstDayFromRow, firstDayHas, mergeFirstDay } from "../firstday/model.js";
import { LEARNED_KEY, cleanLearned, readLearned } from "../tour/plan.js";
import { STARS_KEY, cleanStars } from "../shops/stars.js";
import { WEEK_PICKS_KEY, cleanWeekPicks, weekPicksRow, weekPicksFromRow, mergeWeekPicks } from "../report/picks.js";

export const PROGRAMS_KEY = "skatelodge.programs.v1";
export const PICKS_KEY = "skatelodge.picks.v1";
export const MY_ICE_KEY = "skatelodge.myice.v1";
export const LOOK_KEY = "skatelodge.look.v1";
export const VIEW_KEY = "skatelodge.iceview.v1";
export const TOP_KEY = "skatelodge.hometop.v1"; // the same name in home/hero.js and home/room.js
export const DRILLS_PREFIX = "skatelodge.drills.v1.";
/* Set once this phone has brought every program down again since the music room came (refresh in programPlan). */
export const REFRESH_KEY = "skatelodge.programs.refreshed.v1";

const ZONE = "America/Los_Angeles";
export const LOOKS = ["aurora", "cabin", "sunrise", "snowglobe", "evergreen", "bold", "iceberry", "purplegold", "seattle", "nightice", "journal", "pixel", "rinklines", "candy", "neon"];
const ICE_KINDS = "freestyle|public|collegiate|stick|learn|adult|other";
const PICK = new RegExp(`^[a-z0-9-]{2,40}\\|\\d{4}-\\d{2}-\\d{2}\\|([01]\\d|2[0-3]):[0-5]\\d\\|([01]\\d|2[0-3]):[0-5]\\d\\|(${ICE_KINDS})$`);
const CHOICE = new RegExp(`^[a-z0-9-]{2,40}\\|(${ICE_KINDS})$`);
const SKILL = /^[a-z0-9.-]{1,120}$/;

/* A time as milliseconds, 0 when there is none. */
export const ms = (iso) => {
  const t = Date.parse(iso || "");
  return Number.isFinite(t) ? t : 0;
};
/* The account takes times from 2000 to 2100 only. */
const inRange = (t) => t >= Date.UTC(2000, 0, 1) && t <= Date.UTC(2100, 0, 1);
const safeTime = (iso) => (inRange(ms(iso)) ? new Date(ms(iso)).toISOString() : "2000-01-02T00:00:00.000Z");

/* ---------- pure: programs ---------- */

export function programRow(p) {
  const day = dayOk(p.eventDate) ? p.eventDate : null;
  return {
    id: p.id, name: p.name, kind: p.kind, length_sec: p.lengthSec, event: p.event, event_date: day,
    path: p.path, elements: p.elements, moments: p.moments, music: p.music, runs: p.runs, updated_at: safeTime(p.updated),
  };
}

/* A row as a program, cleaned as every program on the phone is. peaks: the music shape this phone already has; here:
   this phone's copy, whose music settings and run-throughs stay when the row has none (a database without 0032). */
export function programFromRow(r, user, peaks = [], here = null) {
  return P.cleanProgram({
    id: r.id, name: r.name, kind: r.kind, lengthSec: r.length_sec, event: r.event || "", eventDate: r.event_date || "",
    path: r.path, elements: r.elements, moments: r.moments, music: r.music ?? here?.music, runs: mergeRuns(r.runs, here?.runs), peaks,
    updated: new Date(ms(r.updated_at)).toISOString(), acct: user, synced: new Date(ms(r.updated_at)).toISOString(),
  });
}

/* Whether a program or a journal page that's gone from the account was in it as it is here, so it was deleted on another
   phone. By the time the account had for it when this phone last saw it there, never by comparing two phones' clocks: with
   one of them some minutes off, or a sync cut short, what was deleted came back on every phone (2026-12-26). One kept
   from before that time was noted goes by when the last sync began, as it used to. */
export const wasThere = (x, user, since) => x.acct === user && (x.synced ? ms(x.synced) === ms(x.updated) : since > 0 && ms(x.updated) <= since);

/* What to do with each program. local: the phone's programs; remote: Map of id to the account's time (ms); since: when
   the last sync with this account began (ms, 0 when everything goes); gone: ids deleted here, waiting; refresh: bring
   down every program not changed here, once (the separate review, 2026-12-12: a phone still on the page from before the
   music room dropped its settings when it brought a program down, and with the same time as the account's, it would
   never bring them back). same: those that are as the account has them, not noted so yet. */
export function programPlan({ local, remote, user, since = 0, firstTime = false, gone = new Set(), refresh = false }) {
  const push = [], pull = [], drop = [], same = [];
  const here = new Set();
  for (const p of local) {
    here.add(p.id);
    if (gone.has(p.id)) continue;
    const lm = ms(p.updated), r = remote.get(p.id);
    if (r === undefined) {
      /* Saved to this account before and not changed here since: deleted on another phone. */
      if (!firstTime && wasThere(p, user, since)) drop.push(p.id);
      else push.push(p.id);
    } else if (lm > r) push.push(p.id);
    /* Also the same program in the account that this phone never marked as there (a sync sent it and stopped before
       writing that down): brought down once, so a deletion on another phone is recognised later (the journal's separate
       review, 2026-12-12). */
    else if (r > lm || (refresh && r === lm) || p.acct !== user) pull.push(p.id);
    else if (ms(p.synced) !== lm) same.push(p.id);
  }
  for (const id of remote.keys()) if (!here.has(id) && !gone.has(id)) pull.push(id);
  return { push, pull, drop, same };
}

/* The phone's programs once the sync is done, merged into the list as it is now (fresh), not as it was when the sync
   began: a program changed or deleted here meanwhile keeps that change. seen: Map of id to its time when the sync began
   (ms). pulled: programs brought down; pushed: ids the account took; stored: Map of id to the time the account stored
   for it (an ISO time); drop: ids deleted on another phone; deletedNow:
   ids deleted here since; runs: Map of id to run-throughs this phone lacks (runsPlan). Run-throughs are always put
   together, never replaced, so one counted here during the sync stays. down: how many changed on this phone, one deleted
   elsewhere or with run-throughs from elsewhere too, so the page is drawn again (the sweep, 2026-12-25). */
export function mergePrograms({ fresh, seen, pulled = [], pushed = [], stored = new Map(), drop = [], same = [], deletedNow = new Set(), user, runs = new Map() }) {
  const unchanged = (p) => seen.has(p.id) && ms(p.updated) === seen.get(p.id);
  const byId = new Map(pulled.map((p) => [p.id, p]));
  const out = [];
  let down = 0;
  for (const p of fresh) {
    if (drop.includes(p.id) && unchanged(p)) {
      down++;
      continue;
    }
    const r = byId.get(p.id), was = down;
    let o;
    if (r && (unchanged(p) || ms(r.updated) > ms(p.updated))) {
      o = { ...r, peaks: p.peaks };
      down++;
    } else if (pushed.includes(p.id) && unchanged(p)) o = { ...p, acct: user, updated: stored.get(p.id) || p.updated, synced: stored.get(p.id) || p.updated };
    else if (same.includes(p.id) && unchanged(p)) o = { ...p, synced: p.updated };
    else o = p;
    const all = mergeRuns(mergeRuns(o.runs, p.runs), runs.get(p.id));
    if (down === was && !sameRuns(all, p.runs)) down++;
    out.push({ ...o, runs: all });
    byId.delete(p.id);
  }
  for (const r of byId.values()) {
    /* New from the account: not one deleted here, and not one this phone had when the sync began (deleted since). */
    if (deletedNow.has(r.id) || seen.has(r.id)) continue;
    out.push(r);
    down++;
  }
  return { list: P.cleanPrograms(out), down };
}

/* Run-throughs, put together with the account's at each sync. local: the phone's programs; remoteRuns: Map of id to the
   account's run-throughs; plan: programPlan's answer. send: id to run-throughs the account lacks (a program being sent
   carries its own); keep: id to run-throughs this phone lacks. */
export function runsPlan({ local, remoteRuns, plan, gone = new Set() }) {
  const send = new Map(), keep = new Map();
  for (const p of local) {
    if (gone.has(p.id) || plan.drop.includes(p.id) || !remoteRuns.has(p.id)) continue;
    const theirs = remoteRuns.get(p.id), both = mergeRuns(p.runs, theirs);
    if (!plan.push.includes(p.id) && !sameRuns(both, theirs)) send.set(p.id, both);
    if (!sameRuns(both, p.runs)) keep.set(p.id, both);
  }
  return { send, keep };
}

/* ---------- pure: the small records ---------- */

/* push, pull, merge or none, for one small record: the later one wins whole. local: this phone's time with this account
   (ms, 0 when it has none: never changed here, or changed before this phone knew the account); remote: the account's
   (ms), or null when the account has none; has: whether this phone holds anything worth sending. With no time here and
   something on both sides, neither copy is known to be the later one, so the two are put together and nothing is lost
   (the separate review, 2026-12-06): an empty phone never empties the account. */
export function docAction(local, remote, has) {
  if (remote === null || remote === undefined) return has ? "push" : "none";
  if (!local) return has ? "merge" : "pull";
  if (local > remote) return "push";
  if (remote > local) return "pull";
  return "none";
}

/* Lists a skater adds to at the rink: changed on two devices, they're put together. */
const JOINED = new Set(["skates", "aches", "punch", "warmup"]);
export const cleanPickKeys = (list, today) => keptPicks((Array.isArray(list) ? list : []).filter((k) => typeof k === "string" && PICK.test(k)), today);
export const cleanChoiceKeys = (list) => [...new Set((Array.isArray(list) ? list : []).filter((k) => typeof k === "string" && CHOICE.test(k)))].slice(0, 200);
export const cleanDrills = (list) => [...new Set((Array.isArray(list) ? list : []).filter((n) => Number.isInteger(n) && n >= 0 && n <= 39))].slice(0, 40).sort((a, b) => a - b);
export const cleanSettings = (o) => ({
  look: LOOKS.includes(o?.look) ? o.look : null,
  iceView: o?.iceView === "all" || o?.iceView === "mine" ? o.iceView : null,
  seasonMonth: cleanMonth(o?.seasonMonth),
  homeTop: o?.homeTop === "pond" || o?.homeTop === "rink" ? o.homeTop : null,
  learned: cleanLearned(o?.learned),
});

/* Two copies of your skates with neither known to be the later one (a phone used before it knew the account): every
   pair, pair of boots, sharpening, boot work and note on fit from both, the phone's own where both have one, so nothing is lost. */
export function mergeSkates(mine, theirs) {
  const byId = (a, b) => [...new Map([...b, ...a].map((x) => [x.id, x])).values()];
  /* New blades move a pair's start, and nothing moves it back: the copy with the later start knows about them. */
  const pairs = byId(mine.pairs, theirs.pairs).map((p) => [p, ...theirs.pairs, ...mine.pairs].reduce((a, b) => (b.id === p.id && b.since.at > a.since.at ? b : a)));
  /* One pair of boots on each: the newest. The others came off when the other copy says, or when the newest went on. */
  const boots = byId(mine.boots, theirs.boots), off = new Map([...theirs.boots, ...mine.boots].filter((b) => b.until).map((b) => [b.id, b.until])), on = new Map();
  for (const b of boots) if (!b.until && !(on.get(b.pairId)?.since.at >= b.since.at)) on.set(b.pairId, b);
  return cleanSkates({
    schema: 1, current: mine.current || theirs.current, pairs,
    boots: boots.map((b) => (b.until || on.get(b.pairId) === b ? b : { ...b, until: off.get(b.id) || on.get(b.pairId).since })), sharpenings: byId(mine.sharpenings, theirs.sharpenings),
    work: byId(mine.work, theirs.work), notes: byId(mine.notes, theirs.notes),
  });
}
/* Boot work and notes on fit (0037) go in the same row, as two more lists the database checks. */
export const skatesRow = (v) => ({ current_pair: v.current, pairs: v.pairs, boots: v.boots, sharpenings: v.sharpenings, boot_work: v.work, fit_notes: v.notes });
export const skatesFromRow = (r) => cleanSkates({ schema: 1, current: r.current_pair, pairs: r.pairs, boots: r.boots, sharpenings: r.sharpenings, work: r.boot_work, notes: r.fit_notes });

/* Aches and rest (0038): two copies with neither known to be the later one. Every rest day from both, and every note
   from this phone plus each of the account's this phone doesn't have, so nothing is lost. */
export function mergeAches(mine, theirs) {
  const key = (a) => `${a.date}|${a.spot}|${a.side}`;
  const here = new Set(mine.aches.map(key));
  return cleanAches({ aches: [...mine.aches, ...theirs.aches.filter((a) => !here.has(key(a)))], rest: [...new Set([...mine.rest, ...theirs.rest])] });
}
export const achesRow = (v) => ({ aches: v.aches, rest: v.rest });
export const achesFromRow = (r) => cleanAches({ aches: r.aches, rest: r.rest });

/* Punch cards (0040): two copies with neither known to be the later one. Every card from both; a card on both keeps the
   more punches used, so a punch made at the rink with no signal is never taken back. */
export function mergePunch(mine, theirs) {
  const byId = new Map(theirs.cards.map((c) => [c.id, c]));
  for (const c of mine.cards) {
    const t = byId.get(c.id);
    byId.set(c.id, t && t.kind === c.kind && t.punches === c.punches && t.used > c.used ? t : c);
  }
  return cleanPunch({ cards: [...byId.values()] });
}
export const punchRow = (v) => ({ cards: v.cards });
export const punchFromRow = (r) => cleanPunch({ cards: r.cards });

/* Warm-ups (0040): every routine from both (this phone's where both have one), and every finished routine from both. */
export function mergeWarmup(mine, theirs) {
  const here = new Set(mine.routines.map((r) => r.id));
  const key = (d) => `${d.date}|${d.kind}|${d.routine}|${d.sec}`;
  const done = new Set(mine.done.map(key));
  return cleanWarmup({ routines: [...mine.routines, ...theirs.routines.filter((r) => !here.has(r.id))], done: [...mine.done, ...theirs.done.filter((d) => !done.has(key(d)))] });
}
export const warmupRow = (v) => ({ routines: v.routines, done: v.done });
export const warmupFromRow = (r) => cleanWarmup({ routines: r.routines, done: r.done });

/* ---------- reading and writing the phone ---------- */

function readJSON(storage, key, fallback) {
  try {
    const v = JSON.parse(storage.getItem(key) || "null");
    return v ?? fallback;
  } catch {
    return fallback;
  }
}
const put = (storage, key, value) => storage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));

export function readPrograms(storage = globalThis.localStorage) {
  return P.cleanPrograms(readJSON(storage, PROGRAMS_KEY, {})?.programs || []);
}
function writePrograms(list, storage) {
  put(storage, PROGRAMS_KEY, { schema: 1, programs: list });
}

/* The small records, each read, sent, brought down and written back the same way. Picks: only calendar picks go (stars
   on shared sessions are already the account's, 0017), and the phone's stars on shared sessions stay as they are. */
function docs(storage, today) {
  const allPicks = () => readJSON(storage, PICKS_KEY, []);
  const one = (name, table, read, toRow, fromRow, write, has, merge) => ({ name, table, read, toRow, fromRow, write, has, merge });
  return [
    one("picks", "ice_picks",
      () => cleanPickKeys(allPicks(), today),
      (v) => ({ keys: v }),
      (r) => cleanPickKeys(r.keys, today),
      (v) => put(storage, PICKS_KEY, keptPicks([...(Array.isArray(allPicks()) ? allPicks() : []).filter(isSharedKey), ...v], today)),
      (v) => v.length > 0,
      (mine, theirs) => cleanPickKeys([...theirs, ...mine], today)),
    one("myice", "my_ice_choices",
      () => cleanChoiceKeys(readJSON(storage, MY_ICE_KEY, [])),
      (v) => ({ choices: v }),
      (r) => cleanChoiceKeys(r.choices),
      (v) => put(storage, MY_ICE_KEY, v),
      (v) => v.length > 0,
      (mine, theirs) => cleanChoiceKeys([...theirs, ...mine])),
    one("settings", "phone_settings",
      () => cleanSettings({ look: storage.getItem(LOOK_KEY), iceView: storage.getItem(VIEW_KEY), seasonMonth: storage.getItem(SEASON_KEY), homeTop: storage.getItem(TOP_KEY), learned: readLearned(storage) }),
      /* The season's start month (0041), the top of Home and what's been tried in Learn the app (0076) go only once there is
         one, so the settings still sync with a database that doesn't know them yet. */
      (v) => ({ look: v.look, ice_view: v.iceView, ...(v.seasonMonth ? { season_month: v.seasonMonth } : {}), ...(v.homeTop ? { home_top: v.homeTop } : {}), ...(v.learned.length ? { learned: v.learned } : {}) }),
      (r) => cleanSettings({ look: r.look, iceView: r.ice_view, seasonMonth: r.season_month, homeTop: r.home_top, learned: r.learned }),
      (v) => {
        if (v.look) put(storage, LOOK_KEY, v.look);
        if (v.iceView) put(storage, VIEW_KEY, v.iceView);
        if (v.seasonMonth) put(storage, SEASON_KEY, String(v.seasonMonth));
        if (v.homeTop) put(storage, TOP_KEY, v.homeTop);
        if (v.learned.length) put(storage, LEARNED_KEY, cleanLearned([...readLearned(storage), ...v.learned])); // tried on either one is tried
      },
      (v) => Boolean(v.look || v.iceView || v.seasonMonth || v.homeTop || v.learned.length),
      /* Settings can't be put together: the account's wins where it has one. */
      (mine, theirs) => ({ look: theirs.look || mine.look, iceView: theirs.iceView || mine.iceView, seasonMonth: theirs.seasonMonth || mine.seasonMonth, homeTop: theirs.homeTop || mine.homeTop, learned: cleanLearned([...theirs.learned, ...mine.learned]) })),
    one("skates", "skates",
      () => cleanSkates(readJSON(storage, SKATES_KEY, null)),
      skatesRow,
      skatesFromRow,
      (v) => put(storage, SKATES_KEY, v),
      (v) => Boolean(v.pairs.length || v.boots.length || v.sharpenings.length || v.work.length || v.notes.length),
      mergeSkates),
    one("aches", "aches",
      () => cleanAches(readJSON(storage, ACHES_KEY, null)),
      achesRow,
      achesFromRow,
      (v) => put(storage, ACHES_KEY, v),
      (v) => Boolean(v.aches.length || v.rest.length),
      mergeAches),
    one("punch", "punch_cards",
      () => cleanPunch(readJSON(storage, PUNCH_KEY, null)),
      punchRow,
      punchFromRow,
      (v) => put(storage, PUNCH_KEY, v),
      (v) => v.cards.length > 0,
      mergePunch),
    one("warmup", "warmups",
      () => cleanWarmup(readJSON(storage, WARMUP_KEY, null)),
      warmupRow,
      warmupFromRow,
      (v) => put(storage, WARMUP_KEY, v),
      (v) => Boolean(v.routines.length || v.done.length),
      mergeWarmup),
    /* The first-day setup (0045): whether it was shown, Not now, the level last picked. Not counted in "move it into
       your account?" (it goes along with whatever does), and skipped quietly by a database without 0045 yet, so the
       rest still syncs. */
    { ...one("firstday", "first_day",
      () => cleanFirstDay(readJSON(storage, FIRST_DAY_KEY, null)),
      firstDayRow,
      firstDayFromRow,
      (v) => put(storage, FIRST_DAY_KEY, v),
      firstDayHas,
      mergeFirstDay), count: false, optional: true },
    /* The weekly report card's picks for next week (0050); skipped quietly by a database without it yet. */
    { ...one("weekpicks", "week_picks",
      () => cleanWeekPicks(readJSON(storage, WEEK_PICKS_KEY, null)),
      weekPicksRow,
      weekPicksFromRow,
      (v) => put(storage, WEEK_PICKS_KEY, v),
      (v) => v.weeks.length > 0,
      mergeWeekPicks), optional: true },
    /* The starred shops (0087); skipped quietly by a database without them yet. */
    { ...one("shopstars", "shop_stars",
      () => cleanStars(readJSON(storage, STARS_KEY, [])),
      (v) => ({ shops: v }),
      (r) => cleanStars(r?.shops),
      (v) => put(storage, STARS_KEY, v),
      (v) => v.length > 0,
      (mine, theirs) => cleanStars([...mine, ...theirs])), optional: true },
  ];
}

function drillSkills(storage) {
  const out = [];
  for (let i = 0; i < (Number(storage.length) || 0); i++) {
    const k = storage.key(i);
    if (typeof k === "string" && k.startsWith(DRILLS_PREFIX) && SKILL.test(k.slice(DRILLS_PREFIX.length))) out.push(k.slice(DRILLS_PREFIX.length));
  }
  return out;
}

/* How much of this phone's own the "move it into your account?" question counts: programs, and the small records that
   hold something. Settings aren't anyone's records: a theme alone, which "clear this device" keeps, asked about a log that wasn't
   there, and "Not now" then kept the account's log off the device (2026-12-26). */
export function recordCounts(storage = globalThis.localStorage, today = todayIn(ZONE)) {
  const small = docs(storage, today).filter((d) => d.name !== "settings" && d.count !== false && d.has(d.read())).length + drillSkills(storage).filter((s) => cleanDrills(readJSON(storage, DRILLS_PREFIX + s, [])).length).length;
  return { programs: readPrograms(storage).length, choices: small };
}

/* The skater started fresh on another phone at `at` (0048, by this phone's clock): this phone's older copy goes, and what
   was logged here since stays. A program stays when it was changed since, or a run-through was counted or a journal page
   written for it (used: ids), without its older run-throughs, and gets a new time so the account takes it. A small
   record not changed since goes; one that was keeps only what is dated since, where its parts have dates (sore spots,
   rest days, sharpenings, boot work, notes on fit, finished warm-ups): one new ache must not bring the old ones back
   (the separate review, 2026-12-22). Its pairs of skates, punch cards, routines, stars and ticks have none, so they stay.
   changed: something here was saved since and not sent, so a run-through on the same day counts as new. The theme and
   the season's month are settings, so they stay. Resolves to how many went. */
export function forgetOlder(at, user, { changed = false, used = new Set(), storage = globalThis.localStorage } = {}) {
  const t = ms(at), day = new Date(t).toLocaleDateString("en-CA", { timeZone: ZONE }), times = readStamps(storage, user);
  let n = 0;
  const list = readPrograms(storage), kept = [];
  for (const p of list) {
    const runs = p.runs.filter(([d]) => d > day || (d === day && changed));
    const isNew = ms(p.updated) >= t;
    if (isNew || runs.length || used.has(p.id)) {
      /* Kept because it was used since: the account has it no more, and that isn't a deletion elsewhere (2026-12-26). */
      const usedSince = runs.length || used.has(p.id);
      kept.push({ ...p, runs, updated: isNew ? p.updated : new Date().toISOString(), ...(usedSince ? { synced: "" } : {}) });
    }
    if (!isNew || runs.length < p.runs.length) n++;
  }
  if (JSON.stringify(kept) !== JSON.stringify(list)) writePrograms(kept, storage);
  const since = (x) => ms(x.at) >= t, dated = (x) => x.date >= day;
  const trim = {
    skates: (v) => ({ ...cleanSkates(v), sharpenings: cleanSkates(v).sharpenings.filter(since), work: cleanSkates(v).work.filter(since), notes: cleanSkates(v).notes.filter(since) }),
    aches: (v) => ({ ...cleanAches(v), aches: cleanAches(v).aches.filter(dated), rest: cleanAches(v).rest.filter((d) => d >= day) }),
    warmup: (v) => ({ ...cleanWarmup(v), done: cleanWarmup(v).done.filter(dated) }),
    /* Picks are for a week from its Monday on: this week's and later stay. */
    weekpicks: (v) => ({ weeks: cleanWeekPicks(v).weeks.filter((w) => new Date(Date.parse(`${w.week}T12:00:00Z`) + 6 * 864e5).toISOString().slice(0, 10) >= day) }),
  };
  const keys = [["picks", PICKS_KEY], ["myice", MY_ICE_KEY], ["skates", SKATES_KEY], ["aches", ACHES_KEY], ["punch", PUNCH_KEY], ["warmup", WARMUP_KEY], ["firstday", FIRST_DAY_KEY], ["weekpicks", WEEK_PICKS_KEY], ["shopstars", STARS_KEY],
    ...drillSkills(storage).map((s) => [`drills:${s}`, DRILLS_PREFIX + s])];
  for (const [name, key] of keys) {
    const had = storage.getItem(key);
    if (had === null) continue;
    if (ms(times[name]) < t) storage.removeItem(key);
    else if (trim[name]) put(storage, key, trim[name](readJSON(storage, key, null)));
    if (storage.getItem(key) !== had) n++;
  }
  return n;
}

/* ---------- the sync ---------- */

/* Requests that don't wait for each other, at most `most` at once: asked one after another, a sync took seconds on a slow
   signal (sweep 3, 2026-12-23). Answers in the order given. When one fails, no more start, and the error is thrown once
   those on their way are done, so nothing is written after the sync has stopped. */
export async function together(jobs, most = 6) {
  const out = [];
  let next = 0, wrong = null;
  const lane = async () => {
    while (next < jobs.length && !wrong) {
      const i = next++;
      try {
        out[i] = await jobs[i]();
      } catch (error) {
        wrong ||= { error };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(most, jobs.length) }, lane));
  if (wrong) throw wrong.error;
  return out;
}

const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
/* A table the database doesn't have yet (PostgREST's PGRST205, or Postgres's 42P01). */
const tableMissing = (e) => Boolean(e) && (e.code === "PGRST205" || e.code === "42P01");
const rowRefused = (r) => Boolean(r.error) && /^2[23]/.test(String(r.error.code || ""));
/* The time the account stored, which may be earlier than the one sent (0028 never takes one more than five minutes
   ahead of its own clock): this phone keeps that one, so a phone with a fast clock doesn't send the same again. */
const storedTime = (answer, sent) => {
  const t = ms((Array.isArray(answer.data) ? answer.data[0] : answer.data)?.updated_at);
  return new Date(t && inRange(t) ? t : ms(sent)).toISOString();
};

/* sb: the Supabase client; user: the account's id; since: when the last sync with this account began (an ISO time, ""
   when everything goes); gone: program ids deleted here and waiting; deletedNow(): the ids deleted here by now;
   stillHere(): throws if this phone signed out meanwhile; reallyOpen(): whether the account answers at all (sync.js).
   Resolves to { up, down, skipped, before, sentPrograms,
   refused }: refused names each record skipped, with the time of the copy the account wouldn't take. */
export async function syncRecords(sb, { user, since = "", firstTime = false, gone = new Set(), deletedNow = () => new Set(), stillHere = () => {}, reallyOpen = async () => true, comingBack = async () => {}, fresh = null, onStep, storage = globalThis.localStorage, today = todayIn(ZONE) }) {
  const out = { up: 0, down: 0, skipped: 0, before: 0, sentPrograms: [], refused: [] };
  const lift = fresh?.lift || ((iso) => iso);
  /* Times this phone kept for another account mean nothing for this one (stamps.js). A record that never asks "move it
     in?" (count: false) mustn't move into this account by itself either when the phone was last used with another
     account: it only comes down (the separate review, 2026-12-13: on a shared phone, one skater's first-day record went
     into the next skater's account). */
  const before = stampsUser(storage);
  const otherAccount = Boolean(before) && before !== user;
  claimStamps(user, storage);
  const check = (r) => {
    if (r.error) throw new Error(r.error.message);
    return r.data;
  };

  /* Programs. */
  onStep?.("Saving your programs to your account…");
  for (const part of chunks([...gone], 100)) {
    if (!(await sb.from("programs").delete().eq("user_id", user).in("id", part)).error) out.sentPrograms.push(...part);
  }
  /* Everything the account has of these, asked for together. */
  const records = docs(storage, today);
  const [programsAnswer, drillsAnswer, ...answers] = await together([
    () => sb.from("programs").select("id, updated_at, runs").range(0, 999),
    () => sb.from("skill_drills").select("skill_id, done, updated_at").range(0, 999),
    ...records.map((d) => () => sb.from(d.table).select("*").maybeSingle()),
  ]);
  const listed = check(programsAnswer);
  const remote = new Map(listed.map((r) => [r.id, ms(r.updated_at)]));
  const remoteRuns = new Map(listed.map((r) => [r.id, cleanRuns(r.runs)]));
  const local = readPrograms(storage);
  const seen = new Map(local.map((p) => [p.id, ms(p.updated)]));
  let refresh = false;
  try {
    refresh = storage.getItem(REFRESH_KEY) !== "1";
  } catch {
    /* no storage */
  }
  const plan = programPlan({ local, remote, user, since: ms(since), firstTime, gone, refresh });
  /* A list from an account paused a moment ago is empty, not an error, and every program here looked deleted elsewhere: they
     went, with their journals, pages never sent included (2026-12-26). So they're looked for once more, and the account
     asked whether it's open, before any is removed. */
  if (plan.drop.length) {
    const back = new Set((await together(chunks(plan.drop, 100).map((part) => async () => check(await sb.from("programs").select("id").in("id", part))))).flat().map((r) => r.id));
    plan.drop = (await reallyOpen()) ? plan.drop.filter((id) => !back.has(id)) : [];
  }
  const runs = runsPlan({ local, remoteRuns, plan, gone });
  /* Deleted on another device and changed here since, so it goes back: its journal pages went from the account with it. */
  const back = plan.push.filter((id) => !remote.has(id) && local.find((p) => p.id === id).acct === user);
  if (back.length) await comingBack(new Set(back));
  const pushed = [];
  const stored = new Map();
  await together(plan.push.map((id) => async () => {
    const p = local.find((x) => x.id === id);
    if (fresh?.before(p.updated)) {
      out.before++;
      return;
    }
    const row = programRow({ ...p, updated: lift(p.updated), runs: mergeRuns(p.runs, remoteRuns.get(id)) });
    const answer = await sb.from("programs").upsert({ user_id: user, ...row }, { onConflict: "user_id,id" }).select("updated_at");
    if (rowRefused(answer) || answer.error?.code === "54000") {
      out.skipped++;
      out.refused.push(`program:${id}@${p.updated}`);
      return;
    }
    check(answer);
    pushed.push(id);
    stored.set(id, storedTime(answer, row.updated_at));
    out.up++;
  }), 4);
  /* Run-throughs counted here, sent alone: the program's time stays as it is. */
  for (const [id, list] of runs.send) {
    const answer = await sb.from("programs").update({ runs: list }).eq("user_id", user).eq("id", id);
    if (rowRefused(answer)) {
      out.skipped++;
      out.refused.push(`runs:${id}@${list.length}`);
      continue;
    }
    check(answer);
    out.up++;
  }
  const pulled = [];
  for (const part of chunks(plan.pull, 25)) {
    for (const r of check(await sb.from("programs").select("*").in("id", part))) {
      const here = local.find((x) => x.id === r.id);
      const p = programFromRow(r, user, here?.peaks || [], here);
      if (p) pulled.push(p);
    }
  }
  if (pushed.length || pulled.length || plan.drop.length || plan.same.length || runs.keep.size) {
    const merged = mergePrograms({ fresh: readPrograms(storage), seen, pulled, pushed, stored, drop: plan.drop, same: plan.same, deletedNow: deletedNow(), user, runs: runs.keep });
    stillHere();
    try {
      writePrograms(merged.list, storage);
    } catch (err) {
      /* No room left on this device: only noting what the account has can wait, and the rest still goes (2026-12-26). */
      if (pushed.length || pulled.length || plan.drop.length || runs.keep.size) throw err;
    }
    out.down += merged.down;
  }
  if (refresh) {
    try {
      storage.setItem(REFRESH_KEY, "1");
    } catch {
      /* tried again next time */
    }
  }

  /* The small records. */
  onStep?.("Saving your choices to your account…");
  const stamps = readStamps(storage, user), same = readSame(storage, user), sent = readSent(storage, user);
  const small = [];
  records.forEach((d, i) => {
    if (d.optional && tableMissing(answers[i].error)) return;
    small.push({ d, name: d.name, row: check(answers[i]), value: d.read() });
  });
  const drillRows = check(drillsAnswer);
  const drillIds = new Set([...drillSkills(storage), ...drillRows.map((r) => r.skill_id).filter((s) => SKILL.test(s))]);
  for (const s of drillIds) {
    const key = DRILLS_PREFIX + s;
    small.push({
      name: `drills:${s}`,
      row: drillRows.find((r) => r.skill_id === s) || null,
      value: cleanDrills(readJSON(storage, key, [])),
      d: {
        table: "skill_drills",
        toRow: (v) => ({ skill_id: s, done: v }),
        fromRow: (r) => cleanDrills(r.done),
        write: (v) => put(storage, key, v),
        has: (v) => v.length > 0,
        merge: (mine, theirs) => cleanDrills([...theirs, ...mine]),
        conflict: "user_id,skill_id",
      },
    });
  }
  const sameStamp = (name, local) => ms(readStamps(storage, user)[name]) === local;
  await together(small.map(({ d, name, row, value }) => async () => {
    const local = ms(stamps[name]);
    /* Not this account's: the account's copy replaces it here, or none at all, so it can't go up at a later sync. */
    if (d.count === false && otherAccount) {
      stillHere();
      d.write(d.fromRow(row));
      if (row) stamp(name, new Date(ms(row.updated_at)).toISOString(), storage);
      return;
    }
    let act = docAction(local, row ? ms(row.updated_at) : null, d.has(value));
    let send = value;
    if (act === "merge") {
      send = d.merge(value, d.fromRow(row));
      /* Nothing here the account lacks: the account's copy is this phone's now. */
      if (JSON.stringify(send) === JSON.stringify(d.fromRow(row))) act = "pull";
    }
    /* What's been tried in Learn the app only ever adds up: whichever copy is the later, one that lacks some of the other's
       takes them, and a later time, so it reaches every device. The second device's list used to replace the first's. */
    /* Two lists put together are later than both: with this device's own slow clock on them, the other device's older list
       looked newer, went up whole, and took what this one had brought (2026-12-26). */
    /* Changed here and on another device since the two were last the same: the later one used to replace the other, and
       what that one had was gone (a phone with no signal at the rink; 2026-12-26). Both are kept, the later one's where they
       say different things about the same one. */
    const theirTime = row ? ms(row.updated_at) : 0, agreed = ms(same?.[name]);
    /* The account holds what this phone sent last: nobody else changed it since, so a newer list here goes on top, whatever
       its clock says. (Two devices with the very same time and different lists are two changes.) */
    const own = JOINED.has(name) && row && local && theirTime === ms(sent[name]) && !(local === theirTime && JSON.stringify(d.fromRow(row)) !== JSON.stringify(value));
    const onTop = own && local !== theirTime && local !== agreed;
    if (onTop) act = "push";
    const both = JOINED.has(name) && row && local && same && theirTime !== agreed && !own && local !== agreed;
    if (both) {
      const theirs = d.fromRow(row);
      send = local > theirTime ? d.merge(value, theirs) : d.merge(theirs, value);
      const [all, account, here] = [send, theirs, value].map((v) => JSON.stringify(v));
      act = all !== account ? "merge" : here === account && local === theirTime ? "none" : "pull"; // none: it went up, and only the answer was lost
    }
    if (act === "none" && row && local === theirTime && agreed !== local && sameStamp(name, local)) stamp(name, new Date(local).toISOString(), storage);
    let from = both ? Math.max(local, theirTime) + 1 : onTop ? Math.max(local, theirTime + 1) : local || (act === "merge" ? Math.max(Date.now(), ms(row.updated_at) + 1) : 0);
    if (name === "settings" && row && act !== "merge") {
      const theirs = d.fromRow(row), base = act === "push" ? value : theirs, learned = cleanLearned([...theirs.learned, ...value.learned]);
      if (learned.length > base.learned.length) {
        if (act !== "push") from = Math.max(local, ms(row.updated_at)) + 1;
        send = { ...base, learned };
        act = "merge";
      }
    }
    if (act === "push" || act === "merge") {
      const at = lift(from ? new Date(from).toISOString() : new Date().toISOString());
      const mine = act === "push" && JOINED.has(name) && sameStamp(name, local);
      /* What went up last did arrive, so that's what the two last agreed on, should this one not arrive. */
      if (mine && own && theirTime !== agreed) agree(name, new Date(theirTime).toISOString(), storage);
      if (mine) noteSent(name, safeTime(at), storage);
      const answer = await sb.from(d.table).upsert({ user_id: user, ...d.toRow(send), updated_at: safeTime(at) }, { onConflict: d.conflict || "user_id" }).select("updated_at");
      if (rowRefused(answer) || answer.error?.code === "54000") {
        out.skipped++;
        out.refused.push(`${name}@${local}`);
        return;
      }
      check(answer);
      out.up++;
      /* Changed here while this sync ran: the change here stays, and goes next time. (The account may have kept another time
         than the one sent, on a phone whose clock is far ahead.) */
      if (!sameStamp(name, local)) return void (mine && readStamps(storage, user)[name] && noteSent(name, storedTime(answer, safeTime(at)), storage));
      stillHere();
      if (act === "merge") {
        d.write(send);
        out.down++;
      }
      stamp(name, storedTime(answer, safeTime(at)), storage);
    } else if (act === "pull") {
      if (!sameStamp(name, local)) return;
      stillHere();
      d.write(d.fromRow(row));
      stamp(name, new Date(ms(row.updated_at)).toISOString(), storage);
      out.down++;
    }
  }), 4);
  return out;
}
