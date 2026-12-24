/* The scheduled job: read each approved calendar and keep the next five weeks of its public sessions.

   Rules (SECURITY.md sections 5 and 11, CLAUDE.md):
   - Only sources that are approved AND whose site terms have been read (termsChecked set) are fetched.
   - Everything goes through safeFetch. Reading has a size limit, an event limit and a time limit.
   - The job has an off switch, and runs at most once every ten minutes however often it is called.
   - A source that fails keeps its last good sessions; the failure is recorded with a short message, never the body.
   - A rink's plain page (via = 'page', only the Kraken rink's, server/kraken.js) is read only while the page_reader switch
     is on. The Kraken rink's two calendars (via = 'browser') are never fetched here: they have a job of their own, because
     the rink's site can take over a minute to answer (/api/kraken-calendar). */

import { safeFetch, FETCH_DEFAULTS } from "./fetcher.js";
import { readGoogleCalendar } from "./google.js";
import { readCalendar, todayIn } from "../public/js/schedule.js";
import { readPageSource, SWITCH as PAGE_SWITCH } from "./kraken.js";

export const JOB = "schedule_job";
export const MIN_GAP_MS = 10 * 60 * 1000;
/* How many sites are read at once, and how long after the start a source may still be begun: /api/refresh is stopped at its
   maxDuration (vercel.json), and the housekeeping after this needs its 15 seconds. */
export const AT_ONCE = 3;
export const START_WITHIN_MS = 40 * 1000;
/* Every read, however many pages it has, ends by this long after the start. What's left of 120 seconds is for its two
   writes (8 seconds each at most) and the housekeeping. */
export const READ_WITHIN_MS = 85 * 1000;

/* Claims are made one at a time in this process: reading the last run and writing the new one happen with no other claim in
   between, so two calls at the same moment cannot both see "not run yet". This covers one server instance only; two
   instances at once would need the database to make the claim in one step (second look, 2026-12-05). */
let claims = Promise.resolve();

async function claim(store, now) {
  if (!(await store.switchOn(JOB))) return "The schedule job is switched off.";
  /* Across server instances: the database makes the claim in one step (0022's claim_job), where the store can. Until
     0022 is in, or for the local store, the steps below (second look, 2026-12-05). */
  if (store.claimRun) {
    const got = await store.claimRun(JOB, MIN_GAP_MS).catch(() => null);
    if (got === true) return "";
    if (got === false) return "It ran less than ten minutes ago.";
  }
  const last = await store.lastRun(JOB);
  if (last && now() - new Date(last) < MIN_GAP_MS) return "It ran less than ten minutes ago.";
  await store.setLastRun(JOB, now().toISOString());
  return "";
}

export async function runRefresh({ store, fetch = safeFetch, pageFetch, now = () => new Date(), env = process.env, clock = Date.now }) {
  const began = clock();
  const mine = claims.then(() => claim(store, now));
  claims = mine.catch(() => {});
  const refused = await mine;
  if (refused) return { ran: false, reason: refused };

  const rinks = new Map((await store.rinks()).map((r) => [r.id, r]));
  /* Up to AT_ONCE sites at the same time, and one site's sources one after another, so no rink's site is asked twice at once. */
  const sources = await store.sources();
  const results = [];
  const sites = new Map();
  /* The one tried longest ago first (never tried before that), so the sources left out for time aren't the same ones each run. */
  const tried = store.lastTries ? await store.lastTries().catch(() => ({})) : {};
  const triedAt = (i) => Date.parse(tried[sources[i].id] || "") || 0;
  const order = sources.map((_, i) => i).sort((a, b) => triedAt(a) - triedAt(b) || a - b);
  order.forEach((i) => {
    const site = siteOf(sources[i]);
    if (!sites.has(site)) sites.set(site, []);
    sites.get(site).push(i);
  });
  const queue = [...sites.values()];
  const pages = { on: null };
  const left = () => Math.max(0, READ_WITHIN_MS - (clock() - began));
  /* Each fetch gets no more than the time left, and is stopped at it. */
  const inTime = (get) => async (url, opts = {}) => {
    if (!left()) throw new Error("The fetch took too long.");
    return get(url, { ...opts, timeoutMs: Math.min(opts.timeoutMs ?? FETCH_DEFAULTS.timeoutMs, left()) });
  };
  const how = { store, rinks, fetch: inTime(fetch), pageFetch: inTime(pageFetch || safeFetch), now, env, pages, left };
  const lane = async () => {
    for (let site = queue.shift(); site; site = queue.shift()) {
      for (const i of site) {
        results[i] = clock() - began >= START_WITHIN_MS
          ? { source: sources[i].id, ok: false, skipped: true, message: "No time left this run. It's read on the next one." }
          : await readSource(sources[i], how);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, queue.length) }, lane));
  return { ran: true, results };
}

/* The site a source is read from. */
function siteOf(src) {
  if (src.via === "google") return "google";
  try {
    return new URL(src.url).hostname;
  } catch {
    return `source ${src.id}`;
  }
}

/* One source: its result for the answer. Never throws, so one that fails can't stop the others. */
async function readSource(src, { store, rinks, fetch, pageFetch, now, env, pages, left }) {
  const rink = rinks.get(src.rinkId);
  const at = now().toISOString();
  if (!src.approved || !src.termsChecked || !rink) return { source: src.id, ok: false, skipped: true, message: "Not approved, or its site's terms have not been read." };
  if (src.via === "browser") return { source: src.id, ok: true, skipped: true, message: "Read by its own job." };
  if (src.via === "page") {
    pages.on ??= store.switchOn(PAGE_SWITCH).catch(() => false);
    if (!(await pages.on)) return { source: src.id, ok: false, skipped: true, message: "The page reader is switched off." };
  }
  try {
    const zone = rink.time_zone || rink.zone || "America/Los_Angeles";
    const today = todayIn(zone, now());
    let rows, counts;
    if (src.via === "google") {
      /* A public Google Calendar: through Google's Calendar API with our key (never the calendar's public address). */
      ({ rows, counts } = await readGoogleCalendar(src, { key: env.GOOGLE_API_KEY, today, zone, now: now(), fetch }));
    } else if (src.via === "page") {
      /* A rink's own page, read with its written yes: only the Kraken pages written in server/kraken.js. */
      ({ rows, counts } = await readPageSource(src, { store, today, now: now(), fetch: pageFetch }));
    } else {
      const { text } = await fetch(src.url);
      /* A 200 answer that is not a calendar (a block or sign-in page) is a failed read: it must not wipe the last good
         sessions as if the calendar were empty (sweep, 2026-12-13). */
      if (!/^\s*BEGIN:VCALENDAR/i.test(String(text || "").replace(/^\ufeff/, ""))) throw new Error("The answer was not a calendar.");
      ({ rows, counts } = readCalendar(text, { id: src.id, rinkId: src.rinkId, kind: src.kind, zone }, { today, maxEvents: 5000, deadline: Date.now() + Math.min(10000, left()) }));
    }
    await store.replaceSessions(src.id, today, rows);
    await store.recordCheck(src.id, { lastTried: at, lastOk: at, ok: true, found: rows.length, message: "" });
    return { source: src.id, ok: true, ...counts };
  } catch (err) {
    const message = String(err && err.message ? err.message : err).slice(0, 300);
    /* The database may be what failed: then the note can't be saved either. */
    await store.recordCheck(src.id, { lastTried: at, ok: false, message }).catch(() => {});
    return { source: src.id, ok: false, message };
  }
}
