/* The Kraken Community Iceplex's schedule, read with the rink's written permission (ROADMAP.md, the Kraken terms note,
   2026-12-13: full read permission, by email to the owner, and "accept the yes as a yes", which covers the calendars
   DaySmart fills in on the rink's own pages).

   Two ways in, both ending as the same session rows the calendar job writes ({ sourceId, rinkId, date, start, end, kind,
   title }):
   - Part C, the rink's plain pages, opened by our server through the page reader (pagereader.js): the weekly freestyle
     times on its Freestyle & Classes page, laid out as dated sessions inside the season, and the dated special skates on
     its Public Skating page. Run by the calendar job (refresh.js) for sources with via = 'page'.
   - Part A, the rink's two calendars (sources with via = 'browser': a page that fills itself in after it loads), by a job of
     their own three times a day (/api/kraken-calendar, started by the database's timer, 0082, with GitHub's
     kraken-calendar.yml as the spare). Our server asks the rink's
     own site for them at the address those pages use (readCalendars), which the rink told the owner is public and may be
     used (2026-12-23). It is on the rink's site, takes no key, and is written here in the code. The spare: when the site
     doesn't answer, a real browser on GitHub opens the pages as a visitor would and sends the rows it saw. Both kinds of
     row are untrusted: every one is checked.

   Either way, a session's title is always our own name from KRAKEN_NAMES, never the page's words, and a page or a post that
   gives nothing usable keeps the last good sessions (the caller throws, and the job records a short fixed reason). */

import { pageParts } from "./htmltext.js";
import { findRange, findDate, fetchPage, allowedHosts, PAGE_LIMITS, PAGE_HOSTS, USER_AGENT } from "./pagereader.js";
import { safeFetch } from "./fetcher.js";
import { localParts } from "./google.js";
import { KIND_IDS, isTime, toMin } from "../public/js/ice.js";
import { addDays } from "../public/js/util.js";
import { finishRows, isOff, todayIn, DAYS_AHEAD } from "../public/js/schedule.js";

export const KRAKEN_HOST = "www.krakencommunityiceplex.com";
export const KRAKEN_RINK = "kraken";
export const SWITCH = "page_reader";
export const ZONE = "America/Los_Angeles";

/* ---------- The season, from the rink's own season calendar ---------- */

/* Read by hand once, 2026-12-13, from the rink's "2026-2027 Kraken Skating Academy Figure Skating Session Schedule" (the
   PDF linked as "Download the Season Calendar" on its Freestyle & Classes page, media/4s4lkmtr/fs-calendar-26-27.pdf). The
   PDF is not kept; only these facts are. Its key: green is the regular season, white is no session, grey is "KCI Closed",
   navy is a special event. The weekly freestyle pattern is laid out only on green days. On navy days (the Celebration on
   Ice show, December 7 to 20, and competition simulations in April) freestyle may still run but not as the pattern says,
   so the pattern is left out there and only the dated calendar (Part A) shows those days. When the rink publishes the
   2027-2028 calendar, these facts must be read again: after `last`, the pattern gives nothing. */
export const SEASON = Object.freeze({
  name: "2026-2027 regular season",
  first: "2026-09-13",
  last: "2027-06-20",
  /* White days inside the season: no regular freestyle. */
  noSession: Object.freeze([
    "2026-11-23", "2026-11-24", "2026-11-25", "2026-11-27", "2026-11-28",
    "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31",
    "2027-01-01", "2027-01-02", "2027-01-16", "2027-01-17", "2027-01-18",
    "2027-02-13", "2027-02-14", "2027-02-15", "2027-02-16", "2027-02-17", "2027-02-18", "2027-02-19",
    "2027-04-11", "2027-04-14", "2027-04-15", "2027-04-16", "2027-04-17", "2027-04-18", "2027-04-21", "2027-04-22", "2027-04-23",
    "2027-05-29", "2027-05-30", "2027-06-04", "2027-06-05",
  ]),
  /* Grey: the rink is closed (Thanksgiving, Christmas Day, Memorial Day). */
  closed: Object.freeze(["2026-11-26", "2026-12-25", "2027-05-31"]),
  /* Navy: special events. */
  special: Object.freeze([
    "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13",
    "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20",
    "2027-04-12", "2027-04-13", "2027-04-19", "2027-04-20",
  ]),
});

/* True when the weekly freestyle pattern may be laid out on this day. */
export function patternDay(date, season = SEASON) {
  if (date < season.first || date > season.last) return false;
  return !season.noSession.includes(date) && !season.closed.includes(date) && !season.special.includes(date);
}

/* ---------- Our own names for the rink's sessions ---------- */

/* The only sessions kept, by calendar. A title from the page is matched against these; anything else (hockey drop-ins,
   goalie clinics, classes, tot play) is left out. What is saved is our `title`, never the page's. */
export const KRAKEN_NAMES = Object.freeze({
  freestyle: Object.freeze([
    { re: /^open freestyle\b/i, kind: "freestyle", title: "Open freestyle" },
    { re: /^aspire freestyle\b/i, kind: "freestyle", title: "Aspire freestyle" },
    { re: /^competitive freestyle\b/i, kind: "freestyle", title: "Competitive freestyle" },
    { re: /^(collegiate|adult)(\s*(\/|&|and)\s*(collegiate|adult))?\s+freestyle\b/i, kind: "collegiate", title: "Collegiate/adult freestyle" },
    { re: /^ice dance\b/i, kind: "other", title: "Ice dance and testing" },
  ]),
  public: Object.freeze([
    { re: /^sensory\b/i, kind: "public", title: "Sensory friendly skate" },
    { re: /^adult skate\b/i, kind: "adult", title: "Adult skate (21+)" },
    { re: /^stick\s*(&|and|n)\s*puck\b/i, kind: "stick", title: "Stick and puck" },
    /* A public skate with a Kraken game on the big screen (the rink's Skate & Watch Parties page, read 2026-12-13). */
    { re: /\bskate\s*(&|and)\s*watch\b/i, kind: "public", title: "Skate and watch party" },
    { re: /\bpublic skat(e|es|ing)\b/i, kind: "public", title: "Public skate" },
  ]),
});
/* Never kept, whatever else the title says. */
/* Kept short on purpose (the review, 2026-12-13): a title must already match one of the names above, so this only catches
   a known name that says it is called off, private, or for hockey, or that only some skaters may join ("Female only",
   "14 and under"), which the week page has no way to say. Age floors that every adult meets ("18 and over", "21+") and
   "adult" pass. */
const NEVER = /\b(cancel+ed|closed|private|rental|hockey|goalie|birthday|members? only|(fe)?male only|wom[ae]n only|girls only|boys only|\d+ and under|under \d+)\b/i;

/* { kind, title } for a page's title on one of the two calendars, or null when it is not a session we show. */
export function krakenName(text, calendar) {
  const t = String(text || "").replace(/\s+/g, " ").trim().slice(0, 150);
  if (!t || NEVER.test(t) || isOff(t) || !Object.hasOwn(KRAKEN_NAMES, calendar)) return null;
  const hit = KRAKEN_NAMES[calendar].find((n) => n.re.test(t));
  return hit ? { kind: hit.kind, title: hit.title } : null;
}

/* ---------- Checks every row passes, whichever way it came in ---------- */

const isRealDate = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso));
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
};

export const KRAKEN_LIMITS = { perDay: 60, total: 1200, minMinutes: PAGE_LIMITS.minMinutes, maxMinutes: PAGE_LIMITS.maxMinutes };

class Rows {
  constructor(source, today) {
    this.source = source;
    this.today = today;
    this.last = addDays(today, DAYS_AHEAD - 1);
    this.rows = [];
    this.perDay = new Map();
    this.counts = { found: 0, kept: 0, hidden: 0, outside: 0, skipped: 0 };
  }
  add(date, start, end, name) {
    this.counts.found++;
    if (!name || !KIND_IDS.includes(name.kind)) return void this.counts.hidden++;
    if (!isRealDate(date)) return void this.counts.skipped++;
    if (date < this.today || date > this.last) return void this.counts.outside++;
    const len = isTime(start) && isTime(end) ? toMin(end) - toMin(start) : -1;
    if (len < KRAKEN_LIMITS.minMinutes || len > KRAKEN_LIMITS.maxMinutes) return void this.counts.skipped++;
    const n = (this.perDay.get(date) || 0) + 1;
    this.perDay.set(date, n);
    if (n > KRAKEN_LIMITS.perDay) throw new Error("This does not look like the rink's schedule: too many sessions on one day.");
    if (this.rows.length >= KRAKEN_LIMITS.total) throw new Error("This does not look like the rink's schedule: too many sessions.");
    this.rows.push({ sourceId: this.source.id, rinkId: this.source.rinkId, date, start, end, kind: name.kind, title: name.title });
  }
  done(empty) {
    const rows = finishRows(this.rows);
    this.counts.kept = rows.length;
    if (!rows.length && empty) throw new Error(empty);
    return { rows, counts: this.counts };
  }
}

/* ---------- Part C: the Freestyle & Classes page ---------- */

const WEEKDAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const WEEKDAY_LINE = /^(sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?s?\b\.?\s*:?\s*(.*)$/i;
const dayIndex = (w) => WEEKDAY_NAMES.findIndex((d) => d.startsWith(w.toLowerCase().slice(0, 3)));

/* The times on one weekday's line: "6:00 - 10:15am (ice cut 8:00 - 8:15am), 1:45 - 3:45pm". Ranges are separated by
   commas; an "ice cut" in brackets splits the range it falls inside. Returns [{ start, end }] or throws when a piece has a
   time that can't be read (the page has changed). */
export function lineRanges(text) {
  const t = String(text).slice(0, 300);
  const cuts = [];
  for (const m of t.matchAll(/\(([^()]{0,80})\)/g)) {
    if (!/\bice cut\b/i.test(m[1])) continue;
    const r = findRange(m[1]);
    if (r) cuts.push({ s: toMin(r.start), e: toMin(r.end) });
  }
  const out = [];
  for (const piece of t.replace(/\([^()]*\)/g, " ").split(/[,;]|\band\b/i)) {
    if (!piece.trim()) continue;
    const r = findRange(piece);
    if (!r) {
      if (/\d/.test(piece)) throw new Error("The freestyle page has changed: a weekly time could not be read.");
      continue;
    }
    let parts = [{ s: toMin(r.start), e: toMin(r.end) }];
    for (const c of cuts) {
      parts = parts.flatMap((p) => (c.s > p.s && c.e < p.e ? [{ s: p.s, e: c.s }, { s: c.e, e: p.e }] : [p]));
    }
    const hhmm = (n) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
    for (const p of parts) out.push({ start: hhmm(p.s), end: hhmm(p.e) });
  }
  return out;
}

/* The weekly pattern from the "Weekly Freestyle Offerings" part of the page: [{ day (0 = Sunday), start, end, kind, title }].
   A kind's name stands on a line of its own, then a line per weekday. Throws when the part is missing or holds no times. */
export function freestylePattern(html) {
  const pattern = [];
  let inPart = false;
  let name = null;
  for (const part of pageParts(html)) {
    if (part.type !== "line") continue;
    if (part.heading) {
      if (inPart) break;
      inPart = /\bweekly freestyle\b/i.test(part.text);
      continue;
    }
    if (!inPart) continue;
    const wd = WEEKDAY_LINE.exec(part.text);
    if (wd && /\d/.test(wd[2])) {
      if (!name) continue; // a kind we don't show
      for (const r of lineRanges(wd[2])) pattern.push({ day: dayIndex(wd[1]), ...r, ...name });
      if (pattern.length > 200) throw new Error("The freestyle page has changed: too many weekly times.");
    } else if (part.text.length <= 60 && !/\d/.test(part.text)) {
      name = krakenName(part.text, "freestyle");
    }
  }
  if (!pattern.length) throw new Error("The freestyle page has changed: its weekly times were not found.");
  return pattern;
}

/* The pattern laid out as dated sessions from today for DAYS_AHEAD days, only on the season's pattern days. */
export function readFreestyleWeek(html, source, { today, season = SEASON }) {
  if (!isRealDate(today)) throw new Error("Not a day to read from.");
  const pattern = freestylePattern(html);
  const c = new Rows(source, today);
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const date = addDays(today, i);
    if (!patternDay(date, season)) continue;
    const day = new Date(date + "T12:00:00Z").getUTCDay();
    for (const p of pattern) if (p.day === day) c.add(date, p.start, p.end, p);
  }
  /* An empty result here is normal (a holiday break, or after the season), so nothing is thrown. */
  return c.done("");
}

/* ---------- Part C: the Public Skating page ---------- */

/* What a heading on the Public Skating page makes the dated lines under it. Generic headings ("Upcoming Dates") keep the
   heading above them. */
function specialName(heading) {
  const t = String(heading);
  if (NEVER.test(t) || /\b(learn|hockey|stick|freestyle|group|purchas|punch|gift|sharpen|tot play|class|lesson|camp|clinic|party|parties)\w*/i.test(t)) return null;
  if (/\bsensory\b/i.test(t)) return { kind: "public", title: "Sensory friendly skate" };
  if (/\badult skate\b/i.test(t)) return { kind: "adult", title: "Adult skate (21+)" };
  if (/\bskat(e|es|ing)\b/i.test(t)) return { kind: "public", title: "Public skate" };
  return null;
}

/* The dated special skates: "Dec. 23 | 9:45am-11:00am" under a heading naming the skate. */
export function readPublicSpecials(html, source, { today }) {
  if (!isRealDate(today)) throw new Error("Not a day to read from.");
  const c = new Rows(source, today);
  let name = null;
  let lines = 0;
  for (const part of pageParts(html)) {
    if (part.type !== "line") continue;
    if (part.heading) {
      if (!/^(upcoming\s+)?(dates?|sessions?|schedule|times)$/i.test(part.text.trim())) name = specialName(part.text);
      continue;
    }
    const bits = part.text.split("|");
    if (bits.length !== 2 || part.text.length > 80) continue;
    const date = findDate(bits[0], today);
    const r = findRange(bits[1]);
    if (!date || !r) continue;
    if (++lines > 200) throw new Error("This does not look like the rink's schedule: too many dated lines.");
    if (date === "odd") {
      c.counts.skipped++;
      continue;
    }
    c.add(date, r.start, r.end, name);
  }
  /* No special skates coming up is normal. */
  return c.done("");
}

/* ---------- The sources ---------- */

/* The Kraken sources, written here in the code. A database row for one of these ids is read only if its address, rink and
   way in match exactly. `yieldsTo`: the dated calendar (Part A) for the same sessions. Each successful save of that
   calendar records the days its pages showed (coveredFrom to coveredTo); the page source gives nothing on those days,
   and fills only the days after them, so no session shows twice and the fifth week has no gap. */
export const KRAKEN_SOURCES = Object.freeze({
  "kraken-freestyle-week": Object.freeze({ via: "page", url: "https://www.krakencommunityiceplex.com/skating/figure-skating/freestyle-classes/", read: readFreestyleWeek, yieldsTo: "kraken-freestyle-calendar" }),
  "kraken-public-specials": Object.freeze({ via: "page", url: "https://www.krakencommunityiceplex.com/skating/public-skating/", read: readPublicSpecials, yieldsTo: "kraken-public-calendar" }),
  "kraken-public-calendar": Object.freeze({ via: "browser", url: "https://www.krakencommunityiceplex.com/public-drop-in-calendar/", calendar: "public" }),
  "kraken-freestyle-calendar": Object.freeze({ via: "browser", url: "https://www.krakencommunityiceplex.com/freestyle-calendar/", calendar: "freestyle" }),
});

/* The code's entry for a database source, or a thrown reason. */
export function krakenSource(src, via) {
  const entry = src && Object.hasOwn(KRAKEN_SOURCES, src.id) ? KRAKEN_SOURCES[src.id] : null;
  if (!entry || entry.via !== via) throw new Error("Not a source the reader knows.");
  if (src.rinkId !== KRAKEN_RINK || src.url !== entry.url || (src.via !== undefined && src.via !== via)) throw new Error("This source's address or rink is not the one written in the code.");
  return entry;
}

/* Reads one 'page' source for the calendar job. `store` is asked whether the dated calendar was read recently. */
export async function readPageSource(src, { store, today, now = new Date(), fetch, allowlist = PAGE_HOSTS }) {
  const entry = krakenSource(src, "page");
  const covered = entry.yieldsTo ? await coveredBy(store, entry.yieldsTo, today) : null;
  const last = addDays(today, DAYS_AHEAD - 1);
  if (covered && !covered.except.size && covered.from <= today && covered.to >= last) return { rows: [], counts: { yielded: true, kept: 0 } };
  const html = await fetchPage(entry.url, { allowlist, now, ...(fetch ? { fetch } : {}) });
  const { rows, counts } = entry.read(html, src, { today });
  /* Asked again: a calendar may have been saved while the page was coming, and its days must not show twice. */
  const since = entry.yieldsTo ? await coveredBy(store, entry.yieldsTo, today) : null;
  if (!since) return { rows, counts };
  const kept = rows.filter((r) => !isCovered(r.date, since));
  return { rows: kept, counts: { ...counts, kept: kept.length, yielded: rows.length - kept.length } };
}

const isCovered = (date, c) => date >= c.from && date <= c.to && !c.except?.has(sundayOf(date));

/* The Sunday a day's week began, as the calendar's weeks do. */
const sundayOf = (date) => addDays(date, -new Date(date + "T12:00:00Z").getUTCDay());

/* Weeks that came back empty once where sessions were known: named in the source's check until the next run agrees or shows
   them filled in. The check's message is the only place for it (no column of its own). Each doubt carries when it was first
   seen, in minutes, short enough for the column ("2027-01-17@hx4k2"). It stays with the doubt through later runs that
   fail, whose own times say nothing about it (sweep, 2026-12-25). A Map of Sunday to that stamp. */
const stampOf = (at) => Math.floor(Date.parse(at) / 60000).toString(36);
/* Two looks an hour apart see the same trouble at the rink, so a doubt is settled only by a look hours after the first. A note
   from before the stamps counts as old. */
const isOld = (stamp, at) => !stamp || !(Date.parse(at) - parseInt(stamp, 36) * 60000 < FRESH_MS);
const EMPTY_NOTE = /Empty weeks to look at again: ([\da-z@, -]+)\./;
const emptyNote = (weeks) => (weeks.size ? `Empty weeks to look at again: ${[...weeks].map(([w, s]) => (s ? `${w}@${s}` : w)).join(", ")}.` : "");
const emptyWeeks = (check) => new Map((EMPTY_NOTE.exec(check?.message || "")?.[1] || "").split(", ").map((x) => x.split("@")).filter(([w]) => isRealDate(w)));

/* The days the browser calendar's last good save showed, or null. `except` holds the Sundays of weeks it left out: empty
   when they had sessions before. One where its own older sessions were kept still counts as shown, or the page would show
   them a second time. */
async function coveredBy(store, sourceId, today) {
  if (!store.checkOf) return null;
  const c = await store.checkOf(sourceId).catch(() => null);
  if (!c || !isRealDate(c.coveredFrom) || !isRealDate(c.coveredTo) || c.coveredFrom > c.coveredTo) return null;
  const except = new Set(emptyWeeks(c).keys());
  if (except.size && store.sessionsOf) for (const r of await store.sessionsOf(sourceId, today)) except.delete(sundayOf(r.date));
  return { from: c.coveredFrom, to: c.coveredTo, except };
}

/* The page source that stands aside for a browser calendar. */
const pageOf = (calendarId) => Object.keys(KRAKEN_SOURCES).find((id) => KRAKEN_SOURCES[id].yieldsTo === calendarId);

/* The weeks a run showed with nothing in them though sessions are known there (the last save's, or the page source's). Its
   data may not have loaded, so the first time those sessions are kept; when the run before found the same week empty, it's
   taken as empty. Returns { kept: the calendar's own rows to keep, weeks: the Sundays to look at again and when each was first seen, fewer: whether the
   weeks that did show something hold under a third of the sessions known there, later: the calendar's own rows after the
   days this run showed }. Far fewer sessions happens when the rink renames them, so it's believed only when the last run
   that got an answer saw the same (the separate review, 2026-12-23), and first saw it hours ago. `days`: the dates that showed anything, ours or not. */
const FEWER = "Far fewer sessions than last time, so the last ones are kept until the next look agrees.";
const FEWER_NOTE = /Far fewer sessions than last time, so the last ones are kept until the next look agrees\.(?: \(([\da-z]+)\))?/;
async function emptiedWeeks(store, id, rows, days, covered, today, at) {
  if (!store.sessionsOf) return { kept: [], weeks: new Map(), fewer: false, later: [] };
  const shown = new Set(days.map(sundayOf));
  const pageId = pageOf(id);
  const [mine, pages, check] = await Promise.all([store.sessionsOf(id, today), pageId ? store.sessionsOf(pageId, today) : [], store.checkOf ? store.checkOf(id) : null]);
  const before = emptyWeeks(check);
  const settled = (week) => before.has(week) && isOld(before.get(week), at);
  const doubted = (r) => isCovered(r.date, covered) && !shown.has(sundayOf(r.date)) && !settled(sundayOf(r.date));
  const known = mine.filter((r) => isCovered(r.date, covered) && shown.has(sundayOf(r.date))).length;
  const noted = FEWER_NOTE.exec(check?.message || "");
  const fewer = known >= 12 && rows.length < known / 3 && !(noted && isOld(noted[1], at));
  return { fewer, later: mine.filter((r) => r.date > covered.to), kept: mine.filter(doubted), weeks: new Map([...new Set([...mine, ...pages].filter(doubted).map((r) => sundayOf(r.date)))].sort().map((w) => [w, before.get(w) || stampOf(at)])) };
}

/* Right after a browser calendar is saved: the page source's sessions on the days it covered go at once, not at the next
   calendar job. */
async function trimPageSource(store, calendarId, covered, today) {
  const pageId = pageOf(calendarId);
  if (!pageId || !store.sessionsOf) return;
  const rows = await store.sessionsOf(pageId, today);
  const kept = rows.filter((r) => !isCovered(r.date, covered));
  if (kept.length !== rows.length) await store.replaceSessions(pageId, today, kept);
}

/* ---------- Part A: the calendars, straight from the rink's own site ---------- */

/* The address the two calendar pages fill themselves from, seen by opening them as a visitor (2026-12-23). The number is
   the page's own: 1 on the freestyle calendar, 2 on the public one. No other address, number or site is ever asked. */
const FEED_PATH = "/Umbraco/api/DaySmartCalendarApi/GetEventsAsync";
const FEED_VARIANT = Object.freeze({ public: 2, freestyle: 1 });
/* The site answers at once for a month someone has looked at lately, and took 69 seconds for two nobody had (2026-12-23). */
export const FEED_LIMITS = Object.freeze({ maxBytes: 2 * 1024 * 1024, timeoutMs: 100 * 1000, events: 4000, title: 150 });
/* Six weeks from this week's Sunday, as the page asks for a month: that always holds the DAYS_AHEAD days kept. The answer
   comes in whole months and in UTC, so the exact hour asked from doesn't matter. */
export function feedUrl(calendar, today) {
  if (!Object.hasOwn(FEED_VARIANT, calendar) || !isRealDate(today)) throw new Error("Not a calendar the reader knows.");
  const from = sundayOf(today);
  return `https://${KRAKEN_HOST}${FEED_PATH}?start=${from}T00:00:00-08:00&end=${addDays(from, 42)}T00:00:00-08:00&variant=${FEED_VARIANT[calendar]}`;
}

const FEED_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.0{1,7})?Z$/;
const OFF_LIST = "That address is not on the list of sites that may be read.";
const CHANGED = "The rink's calendar has changed: its answer was not in the expected shape.";
const NOTHING = "The calendar showed no sessions to keep, so the last ones are kept.";

/* The answer as our rows: [{ title, start, end }] in UTC, anything else on an event ignored. An event whose times can't be
   read is left out, and more than a tenth of them means the calendar has changed. Returns { rows, counts, days }: days are
   the dates that showed anything at all, ours or not. */
export function feedRows(text, source, calendar, { today }) {
  if (!isRealDate(today)) throw new Error("Not a day to read from.");
  let events;
  try {
    events = JSON.parse(text);
  } catch {
    throw new Error(CHANGED);
  }
  if (!Array.isArray(events)) throw new Error(CHANGED);
  if (events.length > FEED_LIMITS.events) throw new Error("This does not look like the rink's schedule: too many events.");
  const c = new Rows(source, today);
  const days = [];
  let unread = 0;
  for (const e of events) {
    const ok = e && typeof e === "object" && typeof e.title === "string" && FEED_TIME.test(e.start) && FEED_TIME.test(e.end);
    const s = ok ? localParts(e.start, ZONE) : null;
    let f = ok ? localParts(e.end, ZONE) : null;
    if (!s || !f) {
      unread++;
      continue;
    }
    /* A session that ends at midnight ends at 11:59 pm here, as in google.js. Any other that runs into the next day is
       left out. */
    if (s.time !== "00:00" && f.time === "00:00" && f.date === addDays(s.date, 1)) f = { date: s.date, time: "23:59" };
    days.push(s.date);
    c.add(s.date, s.time, s.date === f.date ? f.time : "", e.title.length <= FEED_LIMITS.title ? krakenName(e.title, calendar) : null);
  }
  if (unread > events.length / 10) throw new Error(CHANGED);
  /* Times that stop being UTC would put sessions eight hours early: the mornings land before 5 am, and the freestyle at 6
     am lands at 10 the night before. Nobody skates then, so more than a tenth there means the calendar has changed. (They
     are true UTC on both sides of the clock change: October and November were compared, 2026-12-23.) */
  const odd = (r) => r.start < "05:00" || (calendar === "freestyle" && r.start >= "22:00");
  if (c.rows.filter(odd).length > c.rows.length / 10) throw new Error(CHANGED);
  c.counts.skipped += unread;
  return { ...c.done(NOTHING), days };
}

/* Reads one calendar and saves it. Throws a plain reason, never the answer's own words, and then the last good sessions
   stay. The error's `unread` says the site gave nothing that could be read, which is when the browser may do better; not
   when it answered with nothing for us, when the rink is off the list, or when it's our own database that failed. */
export async function readFeed(src, { store, today, at, now = new Date(), fetch = safeFetch, allowlist = PAGE_HOSTS }) {
  const { calendar } = krakenSource(src, "browser");
  /* Taking the rink off the reader's list turns this off with its pages. */
  if (!allowedHosts(allowlist, now).includes(KRAKEN_HOST)) throw new Error(OFF_LIST);
  let read;
  try {
    const { text } = await fetch(feedUrl(calendar, today), {
      accept: ["application/json"],
      maxBytes: FEED_LIMITS.maxBytes,
      timeoutMs: FEED_LIMITS.timeoutMs,
      maxRedirects: 0,
      onlyHosts: [KRAKEN_HOST],
      userAgent: USER_AGENT,
      headers: {},
    });
    read = feedRows(text, src, calendar, { today });
  } catch (err) {
    const message = String(err && err.message ? err.message : err);
    throw Object.assign(new Error(message), { unread: message !== NOTHING });
  }
  const { rows, counts, days } = read;
  await saveCalendar(store, src.id, { rows, days, covered: { from: today, to: addDays(today, DAYS_AHEAD - 1) }, asPosted: true, today, at });
  return counts;
}

/* Keeps one calendar's rows, records which days it covered, and moves the page source out of their way. `days`: the dates
   that showed anything. `asPosted`: the rink may have posted only so far ahead, so the calendar covers the days up to its
   last session, and the page source fills the ones after. Without it (the browser's four weeks), the calendar's own later
   sessions stay as they were, or one slow answer would cost the fifth week (the separate review, 2026-12-23). */
async function saveCalendar(store, id, { rows, days, covered, asPosted = false, today, at }) {
  const { kept, later, weeks: emptied, fewer } = await emptiedWeeks(store, id, rows, days, covered, today, at);
  if (fewer) throw new Error(FEWER);
  const all = finishRows([...rows, ...kept, ...(asPosted ? [] : later)]);
  if (asPosted || later.length) covered = { from: covered.from, to: all.at(-1).date };
  const weeks = new Map([...emptied].filter(([w]) => w <= covered.to));
  await store.replaceSessions(id, today, all);
  await store.recordCheck(id, { lastTried: at, lastOk: at, ok: true, found: rows.length, message: emptyNote(weeks), coveredFrom: covered.from, coveredTo: covered.to });
  const old = new Set(kept.map((r) => sundayOf(r.date)));
  await trimPageSource(store, id, { ...covered, except: new Set([...weeks.keys()].filter((w) => !old.has(w))) }, today);
}

/* After a read that failed: the reason is recorded first, and what the next look must agree with stays named, with when it
   was first seen (the empty weeks, and far fewer sessions). The reason is cut so the whole fits the column's 300. The database may be what failed: then nothing more
   can be saved. */
export async function calendarFailed(store, id, at, message) {
  await (async () => {
    const before = store.checkOf ? await store.checkOf(id) : null;
    const noted = FEWER_NOTE.exec(before?.message || "");
    const fewer = noted?.[0] || (message === FEWER ? `${FEWER} (${stampOf(at)})` : "");
    const notes = [fewer, emptyNote(emptyWeeks(before))].filter(Boolean).join(" ");
    const reason = message === FEWER ? "" : message.slice(0, notes ? Math.min(100, 299 - notes.length) : 300);
    await store.recordCheck(id, { lastTried: at, ok: false, message: [reason, notes].filter(Boolean).join(" ") });
  })().catch(() => {});
}

/* ---------- Part A, the spare: the rows the browser saw ---------- */

export const POST_LIMITS = { bytes: 512 * 1024, rowsPerCalendar: 1500, time: 40, title: 150 };
/* What the browser may report instead of rows. Saved as our own sentence, never its words. */
export const PROBLEMS = Object.freeze({
  blocked: "The calendar page showed a robot check or refused the visit, so the job stopped.",
  refused: "The calendar page answered with an error.",
  "no-calendar": "The calendar did not fill in.",
  changed: "The calendar page has changed: its controls were not found.",
});

/* Checks the rows one calendar's page showed: [{ date, time, title }]. Anything not in that exact shape refuses the whole
   calendar. Dates must be real and near today; rows before today or past the five weeks are left out; times must read as
   a clear range; titles must match KRAKEN_NAMES. */
export function checkCalendarRows(rows, source, calendar, { today }) {
  if (!isRealDate(today)) throw new Error("Not a day to read from.");
  if (!Array.isArray(rows) || rows.length > POST_LIMITS.rowsPerCalendar) throw new Error("The rows are not in the expected shape.");
  const c = new Rows(source, today);
  const earliest = addDays(today, -14);
  const latest = addDays(today, 70);
  for (const row of rows) {
    if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error("The rows are not in the expected shape.");
    const keys = Object.keys(row).sort().join(",");
    if (keys !== "date,time,title") throw new Error("The rows are not in the expected shape.");
    const { date, time, title } = row;
    if (typeof date !== "string" || typeof time !== "string" || typeof title !== "string") throw new Error("The rows are not in the expected shape.");
    if (time.length > POST_LIMITS.time || title.length > POST_LIMITS.title) throw new Error("The rows are not in the expected shape.");
    if (!isRealDate(date) || date < earliest || date > latest) throw new Error("A row's date is not near the weeks shown.");
    const r = findRange(time);
    if (!r || r.rest) {
      c.counts.found++;
      c.counts.skipped++;
      continue;
    }
    c.add(date, r.start, r.end, krakenName(title, calendar));
  }
  return c.done(NOTHING);
}

/* The body of a post: { calendars: [{ name: "public" | "freestyle", from, weeks, rows: [...] } or { name, problem }] },
   where from is the Sunday the browser's first week began and weeks how many weeks it stepped through. Returns the
   calendars, or throws. */
export function checkPost(body) {
  if (!body || typeof body !== "object" || Array.isArray(body) || !Array.isArray(body.calendars)) throw new Error("Not a calendar post.");
  if (Object.keys(body).some((k) => k !== "calendars")) throw new Error("Not a calendar post.");
  const names = new Set();
  const out = [];
  if (body.calendars.length < 1 || body.calendars.length > 2) throw new Error("Not a calendar post.");
  for (const cal of body.calendars) {
    if (!cal || typeof cal !== "object" || Array.isArray(cal)) throw new Error("Not a calendar post.");
    const keys = Object.keys(cal).sort().join(",");
    if (cal.name !== "public" && cal.name !== "freestyle") throw new Error("Not a calendar post.");
    if (names.has(cal.name)) throw new Error("Not a calendar post.");
    names.add(cal.name);
    if (keys === "name,problem" && Object.hasOwn(PROBLEMS, cal.problem)) out.push({ name: cal.name, problem: cal.problem });
    else if (keys === "from,name,rows,weeks" && Array.isArray(cal.rows) && isRealDate(cal.from) && Number.isInteger(cal.weeks) && cal.weeks >= 1 && cal.weeks <= 6) {
      out.push({ name: cal.name, rows: cal.rows, from: cal.from, weeks: cal.weeks });
    }
    else throw new Error("Not a calendar post.");
  }
  return out;
}

const SOURCE_OF = { public: "kraken-public-calendar", freestyle: "kraken-freestyle-calendar" };
export const JOB = "kraken_calendar";
export const MIN_GAP_MS = 10 * 60 * 1000;

/* The days a browser calendar showed: from its first Sunday (this week's, or last week's if the run began just before
   midnight on Saturday) for its number of weeks, cut to the days the job keeps (today to DAYS_AHEAD). */
export function coveredDays(cal, today) {
  const from = cal.from;
  if (new Date(from + "T12:00:00Z").getUTCDay() !== 0 || from > today || from < addDays(today, -7)) throw new Error("The calendar's first week is not this week.");
  const to = addDays(from, 7 * cal.weeks - 1);
  if (to < today) throw new Error("The calendar's first week is not this week.");
  const last = addDays(today, DAYS_AHEAD - 1);
  return { from: today, to: to < last ? to : last };
}

/* Reads both calendars from the rink's site, one after the other, so it is never asked twice at once. Never throws for one
   calendar: its reason is recorded and the other is still read. Returns { read, spare, results }: spare says whether the
   browser should go, which is when the switch is on and the site gave nothing that could be read.
   `spareRun`: asked by GitHub, about an hour after the database's timer (0082). The rink's site isn't asked again for a
   calendar it just answered for, whose result is given again (a held one must stay a warning in the workflow), and a read
   that failed minutes ago still sends the browser (the separate review, 2026-12-25). */
export const READ_JOB = "kraken_read";
export async function readCalendars({ store, fetch, allowlist, now = () => new Date(), spareRun = false }) {
  if (!(await store.switchOn(SWITCH))) return { read: false, spare: false, reason: "The page reader is switched off.", results: [] };
  const calendars = async (test) => {
    const list = (await store.sources()).filter((s) => s.via === "browser" && Object.hasOwn(KRAKEN_SOURCES, s.id) && s.approved && s.termsChecked);
    return Promise.all(list.map(test));
  };
  if (spareRun) {
    const fresh = await calendars((s) => answered(store, s.id, now()));
    if (fresh.length && fresh.every(Boolean)) return { read: false, spare: false, reason: "The rink's site answered for both a little while ago.", results: fresh };
  }
  const refused = await claim(store, now(), READ_JOB);
  if (refused && spareRun) {
    const nothing = await calendars((s) => gaveNothing(store, s.id, now()));
    return { read: false, spare: nothing.some(Boolean), reason: refused, results: (await calendars((s) => answered(store, s.id, now()))).filter(Boolean) };
  }
  if (refused) return { read: false, spare: false, reason: refused, results: [] };
  const results = [];
  let spare = false;
  for (const src of await store.sources()) {
    if (src.via !== "browser" || !Object.hasOwn(KRAKEN_SOURCES, src.id)) continue;
    if (!src.approved || !src.termsChecked) {
      results.push({ source: src.id, ok: false, skipped: true, message: "Not approved, or its site's terms have not been read." });
      continue;
    }
    const known = spareRun && (await answered(store, src.id, now()));
    if (known) {
      results.push(known);
      continue;
    }
    const at = now().toISOString();
    try {
      const counts = await readFeed(src, { store, today: todayIn(ZONE, now()), at, now: now(), ...(fetch ? { fetch } : {}), ...(allowlist ? { allowlist } : {}) });
      results.push({ source: src.id, ok: true, ...counts });
    } catch (err) {
      const message = String(err && err.message ? err.message : err).slice(0, 300);
      await calendarFailed(store, src.id, at, message);
      if (err && err.unread) spare = true;
      results.push({ source: src.id, ok: false, message });
    }
  }
  return { read: true, spare, results };
}

/* The last look at a calendar, if it was within a few hours and the rink's site answered: its result, saved or held back.
   Null when there was none, or the last one failed, however lately an earlier one worked. GitHub's spare, and the browser sent
   for the other calendar's trouble, would only see the same again, and must not count as the next look. */
export const FRESH_MS = 4 * 60 * 60 * 1000;
/* The first words are enough: a long note can cut the reason short. */
const isHeld = (c) => [FEWER, NOTHING].some((m) => c.message?.startsWith(m.slice(0, 60)));
async function answered(store, id, now) {
  const c = store.checkOf ? await store.checkOf(id).catch(() => null) : null;
  if (!c || !(now - Date.parse(c.lastTried || "") < FRESH_MS)) return null;
  if (c.ok) return { source: id, ok: true, skipped: true, message: "The rink's site answered for this one already." };
  return isHeld(c) ? { source: id, ok: false, message: c.message } : null;
}

/* Whether the last look, within the hour, got nothing from the rink's site that could be read. */
async function gaveNothing(store, id, now) {
  const c = store.checkOf ? await store.checkOf(id).catch(() => null) : null;
  return c?.ok === false && now - Date.parse(c.lastTried || "") < 60 * 60 * 1000 && !isHeld(c) && !c.message?.startsWith(OFF_LIST);
}

async function claim(store, now, job = JOB) {
  if (store.claimRun) {
    const got = await store.claimRun(job, MIN_GAP_MS).catch(() => null);
    if (got === true) return "";
    if (got === false) return "It ran less than ten minutes ago.";
  }
  const last = await store.lastRun(job);
  if (last && now - new Date(last) < MIN_GAP_MS) return "It ran less than ten minutes ago.";
  await store.setLastRun(job, now.toISOString());
  return "";
}

/* Saves what the browser saw. Each calendar is saved, or its last good sessions are kept with a short fixed reason. */
export async function saveCalendarPost({ store, body, allowlist = PAGE_HOSTS, now = () => new Date() }) {
  const calendars = checkPost(body);
  if (!(await store.switchOn(SWITCH))) return { saved: false, reason: "The page reader is switched off." };
  if (!allowedHosts(allowlist, now()).includes(KRAKEN_HOST)) return { saved: false, reason: OFF_LIST };
  const refused = await claim(store, now());
  if (refused) return { saved: false, reason: refused };
  const sources = new Map((await store.sources()).map((s) => [s.id, s]));
  const today = todayIn(ZONE, now());
  const results = [];
  for (const cal of calendars) {
    const id = SOURCE_OF[cal.name];
    const src = sources.get(id);
    const at = now().toISOString();
    try {
      if (!src || !src.approved || !src.termsChecked) {
        results.push({ source: id, ok: false, skipped: true, message: "Not approved, or its site's terms have not been read." });
        continue;
      }
      krakenSource(src, "browser");
      if (await answered(store, id, now())) {
        results.push({ source: id, ok: true, skipped: true, message: "The rink's site answered for this one already." });
        continue;
      }
      if (cal.problem) throw new Error(PROBLEMS[cal.problem]);
      const covered = coveredDays(cal, today);
      const { rows, counts } = checkCalendarRows(cal.rows, src, cal.name, { today });
      if (rows.some((r) => !isCovered(r.date, covered))) throw new Error("The rows fall outside the weeks the calendar showed.");
      await saveCalendar(store, id, { rows, days: cal.rows.map((r) => r.date), covered, today, at });
      results.push({ source: id, ok: true, ...counts });
    } catch (err) {
      const message = String(err && err.message ? err.message : err).slice(0, 300);
      if (src) await calendarFailed(store, id, at, message);
      results.push({ source: id, ok: false, message });
    }
  }
  return { saved: true, results };
}
