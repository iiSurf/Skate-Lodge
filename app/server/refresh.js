/* The scheduled job: read each approved calendar and keep the next five weeks of its public sessions.

   Rules (SECURITY.md sections 5 and 11, CLAUDE.md):
   - Only sources that are approved AND whose site terms have been read (termsChecked set) are fetched.
   - Everything goes through safeFetch. Reading has a size limit, an event limit and a time limit.
   - The job has an off switch, and runs at most once every ten minutes however often it is called.
   - A source that fails keeps its last good sessions; the failure is recorded with a short message, never the body.
   - A rink's plain page (via = 'page', only the Kraken rink's, server/kraken.js) is read only while the page_reader switch
     is on. A source read by the browser job on GitHub (via = 'browser') is never fetched here: it arrives through
     /api/kraken-calendar. */

import { safeFetch } from "./fetcher.js";
import { readGoogleCalendar } from "./google.js";
import { readCalendar, todayIn } from "../public/js/schedule.js";
import { readPageSource, SWITCH as PAGE_SWITCH } from "./kraken.js";

export const JOB = "schedule_job";
export const MIN_GAP_MS = 10 * 60 * 1000;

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

export async function runRefresh({ store, fetch = safeFetch, pageFetch, now = () => new Date(), env = process.env }) {
  const mine = claims.then(() => claim(store, now));
  claims = mine.catch(() => {});
  const refused = await mine;
  if (refused) return { ran: false, reason: refused };

  const rinks = new Map((await store.rinks()).map((r) => [r.id, r]));
  const results = [];
  let pagesOn = null;
  for (const src of await store.sources()) {
    const rink = rinks.get(src.rinkId);
    const at = now().toISOString();
    if (!src.approved || !src.termsChecked || !rink) {
      results.push({ source: src.id, ok: false, skipped: true, message: "Not approved, or its site's terms have not been read." });
      continue;
    }
    if (src.via === "browser") {
      results.push({ source: src.id, ok: true, skipped: true, message: "Read by the calendar job on GitHub." });
      continue;
    }
    if (src.via === "page") {
      if (pagesOn === null) pagesOn = await store.switchOn(PAGE_SWITCH).catch(() => false);
      if (!pagesOn) {
        results.push({ source: src.id, ok: false, skipped: true, message: "The page reader is switched off." });
        continue;
      }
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
        ({ rows, counts } = readCalendar(text, { id: src.id, rinkId: src.rinkId, kind: src.kind, zone }, { today, maxEvents: 5000, deadline: Date.now() + 10000 }));
      }
      await store.replaceSessions(src.id, today, rows);
      await store.recordCheck(src.id, { lastTried: at, lastOk: at, ok: true, found: rows.length, message: "" });
      results.push({ source: src.id, ok: true, ...counts });
    } catch (err) {
      const message = String(err && err.message ? err.message : err).slice(0, 300);
      await store.recordCheck(src.id, { lastTried: at, ok: false, message });
      results.push({ source: src.id, ok: false, message });
    }
  }
  return { ran: true, results };
}
