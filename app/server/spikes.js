/* Alerts for spikes (SECURITY.md section 13, the gate in BUILD.md phase 6). Run by server/housekeeping.js from the calendar
   job's address, four times a day.

   - What is counted: public.spike_counts (0043), numbers only, never who. Most kinds are counted since the last look or
     the last alert (windowStart below), so a run that starts late or falls in the quiet time misses nothing; the two marked
     "today" are the Pacific day so far, because the database keeps only a daily count of them.
   - Who is told: the accounts listed in public.staff as the owner (0003), through their phones' lock-screen alerts
     (public.owner_phones). Nobody else.
   - What the alert says: its kind and the number. The phone shows its own fixed words for the kind (public/sw.js), and a
     tap opens the Reports page, /review (the owner, 2026-12-13); the message carries no address of its own.
   - How often: at most once per kind per COOLDOWN_MS, claimed in the database (job_runs, "spike:<kind>"), so two runs at
     once can't both send.
   - Switches: spike_alerts (0043, on) and push (0020). Either off: nothing is counted or sent. */

/* The least time counted back when nothing was alerted lately. It covers the longest gap between the calendar job's runs
   (supabase/migrations/0082_ice_timer.sql: 05:11 to 13:41 UTC, 8 h 30 min; sweep, 2026-12-13, it was 6 hours). Change it with
   the schedule. */
export const WINDOW_MS = 9 * 60 * 60 * 1000;
export const COOLDOWN_MS = 6 * 60 * 60 * 1000;
/* When the last look was, kept beside the claims (job_runs). It moves on only as far as everything found was alerted. */
export const LOOKED = "spike:looked";
/* An alert covers what came in up to a moment before its count, so a report landing during the count is in the next one. */
const OVERLAP_MS = 5000;

/* Where a kind's count starts (sweep 3, 2026-12-23: a report just after an alert was quiet at the next run and too old for
   the window at the one after, so it was never alerted). From its last alert, when the last look fell in the quiet time
   after it; else from the last look, or WINDOW_MS back if that's further, but never from before the last alert. */
export function windowStart({ now, looked = null, alerted = null }) {
  if (alerted !== null && looked !== null && looked - alerted < COOLDOWN_MS) return alerted;
  return Math.max(alerted ?? 0, Math.min(now - WINDOW_MS, looked ?? now));
}
export const SWITCH = "spike_alerts";

/* Thresholds: an alert when a count reaches its number. Guesses for an invite-only trial of a few dozen skaters, to be
   raised as the app grows (the owner changes them here). A count under its threshold is never sent. */
export const THRESHOLDS = Object.freeze({
  signups: 10, // new accounts in 9 hours (a club's code, an invite, or the robot check: 0099)
  reports: 5, // reports of accounts, schedule changes and shops in 9 hours
  under13: 1, // reports that an account seems to be under 13: every one (SECURITY.md section 1: deleted at once)
  blocks: 10, // blocks in 9 hours
  proposals: 30, // shared-schedule changes and shop suggestions in 9 hours (SECURITY.md section 13: proposals)
  failed_reads: 3, // rink calendars that failed to read in 9 hours
  map_starts: 50, // "I am here" started today, everyone together (the map is the part most open to misuse)
  asks: 100, // friend requests, friend-code scans and share asks today, everyone together
});

/* The kinds over their threshold, in a fixed order. Anything not a whole number, or not a known kind, is ignored. */
export function overThreshold(counts) {
  const out = [];
  for (const [kind, limit] of Object.entries(THRESHOLDS)) {
    const n = counts && typeof counts === "object" && Object.hasOwn(counts, kind) ? counts[kind] : undefined;
    if (Number.isSafeInteger(n) && n >= limit) out.push({ kind, n });
  }
  return out;
}

/* What the phone gets: the kind and a whole number, nothing else. */
/* A new club's alert (0058, api/push.js) can carry the club's name too. */
export const spikeMessage = (kind, n, club) => JSON.stringify({ kind: "spike", what: kind, n: Math.max(0, Math.min(1000000, Math.round(Number(n) || 0))), ...(club ? { club } : {}) });

/* The once-per-window claim: in one step in the database where it can (claim_job), else the last time and a new one. */
async function claimKind(store, kind, now) {
  const name = `spike:${kind}`;
  if (store.claimRun) {
    const got = await store.claimRun(name, COOLDOWN_MS).catch(() => null);
    if (got === true || got === false) return got;
  }
  const last = await store.lastRun(name);
  if (last && now() - new Date(last) < COOLDOWN_MS) return false;
  await store.setLastRun(name, now().toISOString());
  return true;
}

/* Counts, then for each kind over its threshold and not sent in the cooldown, one alert to each of the owner's phones.
   Returns how many kinds were alerted (never the counts). send is sendPush (server/webpush.js), passed in for the tests. */
export async function runSpikes({ store, keys, send, now = () => new Date(), deadline = Infinity, clock = Date.now }) {
  if (!(await store.switchOn(SWITCH)) || !(await store.switchOn("push"))) return { alerts: 0, off: true };
  if (!keys) return { alerts: 0, off: true };
  const phones = (await store.ownerPhones()) || [];
  if (!phones.length) return { alerts: 0 };
  const at = now().getTime();
  const iso = (ms) => new Date(ms).toISOString();
  const kinds = Object.keys(THRESHOLDS);
  const [looked, ...last] = (await Promise.all([LOOKED, ...kinds.map((k) => `spike:${k}`)].map((name) => store.lastRun(name)))).map((t) => (t ? new Date(t).getTime() : null));
  const starts = new Map(kinds.map((k, i) => [k, windowStart({ now: at, looked, alerted: last[i] })]));
  const counts = new Map();
  await Promise.all([...new Set(starts.values())].map(async (from) => counts.set(from, await store.spikeCounts(iso(from)))));
  const over = kinds.flatMap((k) => overThreshold(counts.get(starts.get(k))).filter((x) => x.kind === k));
  let alerts = 0;
  let next = at - OVERLAP_MS;
  for (const { kind, n } of over) {
    const from = starts.get(kind);
    /* Past the time budget (server/housekeeping.js), or still in the quiet time: no alert now, so the next look counts these again. */
    if (clock() >= deadline || !(await claimKind(store, kind, now))) {
      next = Math.min(next, from);
      continue;
    }
    alerts++;
    /* The alert's time is kept only once a phone has it: until then the next look starts where this one did. */
    await store.setLastRun(`spike:${kind}`, iso(from)).catch(() => {});
    /* All the owner's phones at once, so one slow push service can't hold up the others. */
    const results = await Promise.allSettled(phones.map((phone) => send(phone, keys, { message: spikeMessage(kind, n) })));
    if (results.some((r) => r.status === "fulfilled" && r.value === "sent")) await store.setLastRun(`spike:${kind}`, iso(at - OVERLAP_MS));
    else next = Math.min(next, from);
    for (const [i, r] of results.entries()) {
      if (r.status === "fulfilled" && r.value === "gone") await store.forgetDeadPhone(phones[i].endpoint).catch(() => {});
    }
  }
  /* Out of time: the last look stays, so the next one reaches as far back. */
  if (clock() < deadline) await store.setLastRun(LOOKED, iso(next));
  return { alerts };
}
