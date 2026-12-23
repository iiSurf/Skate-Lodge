/* Sync: the practice log and Jump Lab's results (and, through records.js, programs, starred sessions, Choose my ice,
   drills and settings, and through journal/sync.js, each program's journal), both ways, between this phone and the account, so a new phone or a
   cleared browser loses nothing (the owner, 2026-11-29).

   An allowlist (SECURITY.md, BUILD.md phase 3): only the fields named in the row builders below are ever sent, the
   skeleton points included (the owner's yes, 2026-11-29). Clips never leave the phone: the code here never reads the clip
   store, and a test checks it. What was logged before the account was made moves in marked "before_account", and earns
   nothing (Decided). */

import { cleanLog, OUTCOMES, FIRST_DAY, cut } from "../practice/log.js";
import { readWaiting, settle } from "./waiting.js";
import { storedSession } from "../frame/cloud.js";
import { readStamps } from "./stamps.js";
import { syncRecords, recordCounts, readPrograms, forgetOlder } from "./records.js";

const PRACTICE = "skatelodge.practice.v1";
const SYNC = "skatelodge.sync.v1";

/* ---------- pure: local records to rows, and rows back ---------- */

const COL = { landed: "landed", "two-footed": "two_footed", "stepped-out": "stepped_out", "under-rotated": "under_rotated", popped: "popped", fell: "fell" };
const num = (v, lo, hi) => (Number.isFinite(+v) && v !== null && v !== "" ? Math.min(hi, Math.max(lo, +v)) : null);
const text = (v, max) => (typeof v === "string" ? cut(v, max) : "");

export function sessionRow(s, accountMadeAt) {
  return {
    id: text(s.id, 80), date: s.date, minutes: s.minutes, note: text(s.note, 1000), saved_at: s.savedAt,
    rink_id: s.rink ? text(s.rink.id, 40) : null, rink_name: s.rink ? text(s.rink.name, 80) : null,
    before_account: !!accountMadeAt && s.savedAt < accountMadeAt,
    skates_id: s.skates || null, timed: s.timed === true,
    /* Sent only when the session has them, so a session without times never clears them (0039). */
    ...(s.startedAt && s.endedAt ? { started_at: s.startedAt, ended_at: s.endedAt } : {}),
  };
}

export function entryRows(s) {
  return s.entries.slice(0, 60).map((e, position) => {
    const row = { session_id: text(s.id, 80), position, skill_id: text(e.skillId, 120), stars: e.stars || 0, note: text(e.note, 500) };
    for (const k of OUTCOMES) row[COL[k]] = e.tries ? e.tries[k] : null;
    row.target_landed = e.target && "of" in e.target ? e.target.landed : null;
    row.target_of = e.target && "of" in e.target ? e.target.of : null;
    row.target_stars = e.target && "stars" in e.target ? e.target.stars : null;
    return row;
  });
}

/* Skeleton points as plain numbers only: each frame is 33 [x, y, seen] triples or null, at most 480 frames (the
   account's limit). A longer track, from a clip over 60 frames a second, keeps every 2nd (or 3rd...) frame of the whole
   of it, at the matching lower rate: it used to keep only its first 480 frames, so a 120 fps clip lost its last 4
   seconds (bug hunt, 2026-12-04). The frames kept are the ones whose place in the clip divides by the step, so `from`
   and `fps` still say where each one is. */
export const MOST_FRAMES = 480;
export function cleanPoints(p) {
  if (!p || !Array.isArray(p.frames)) return null;
  const n4 = (v) => (Number.isFinite(+v) ? Math.round(+v * 10000) / 10000 : 0);
  let fps = Number.isFinite(+p.fps) ? +p.fps : 60, from = Math.round(+p.from) || 0, frames = p.frames;
  if (frames.length > MOST_FRAMES) {
    const step = Math.ceil(frames.length / MOST_FRAMES);
    const first = Math.ceil(from / step) * step;
    const kept = [];
    for (let i = first - from; i < frames.length && kept.length < MOST_FRAMES; i += step) kept.push(frames[i]);
    frames = kept;
    from = first / step;
    fps /= step;
  }
  return {
    w: Math.round(+p.w) || 0, h: Math.round(+p.h) || 0, fps, from,
    frames: frames.slice(0, MOST_FRAMES).map((f) => (Array.isArray(f) && f.length === 33 ? f.map((k) => [n4(k[0]), n4(k[1]), n4(k[2])]) : null)),
  };
}

/* The account's own date rules (0003_accounts.sql, 0004_accounts_review.sql): a session's day from FIRST_DAY (2 January
   2000, practice/log.js) and before 2100, and every saved or filmed time from 2000 to 2100. */
const inRange = (iso) => typeof iso === "string" && iso >= "2000-01-01T00:00:00.000Z" && iso <= "2100-01-01T00:00:00.000Z";
export const sessionFits = (s) => typeof s.date === "string" && s.date >= FIRST_DAY && s.date < "2100-01-01" && inRange(s.savedAt);
export const jumpFits = (row) => inRange(row.saved_at);
function filmedAt(when) {
  if (!when) return null;
  const d = new Date(when);
  if (Number.isNaN(d.getTime())) return null;
  const iso = d.toISOString();
  return inRange(iso) ? iso : null;
}

/* A Jump Lab record as a row: what it was, how it went, when, where, the measurements and the skeleton points as
   numbers. Never the clip. A "When" the account wouldn't take (before 2000 or after 2100, or not a date) goes as none:
   it used to stop every sync, for good (bug hunt, 2026-12-04). */
export function jumpRow(j, accountMadeAt) {
  const m = j.measured || {};
  return {
    id: String(j.syncId || `local-${j.id}`).slice(0, 80), jump: j.jump, level: j.level, tried: j.tried, outcome: j.outcome,
    note: text(j.note, 200), filmed_at: filmedAt(j.when),
    rink_id: j.rink ? text(j.rink.id, 40) : null, rink_name: j.rink ? text(j.rink.name, 80) : null,
    fps: num(m.fps, 1, 240), rough: m.rough ?? null, turns: num(m.turns, 0, 8), turns_low: num(m.turnsLow, 0, 9), turns_high: num(m.turnsHigh, 0, 9),
    clear: m.clear ?? null, share: num(m.share, 0, 1), ms_per_frame: num(m.msPerFrame, 0, 100000) == null ? null : Math.round(m.msPerFrame),
    points: cleanPoints(j.points),
    saved_at: j.savedAt, before_account: !!accountMadeAt && j.savedAt < accountMadeAt,
  };
}

export function sessionFromRows(row, entries) {
  return {
    id: row.id, date: row.date, minutes: row.minutes, note: row.note, savedAt: row.saved_at,
    skates: row.skates_id || "", timed: row.timed === true,
    ...(row.started_at && row.ended_at ? { startedAt: row.started_at, endedAt: row.ended_at } : {}),
    rink: row.rink_id || row.rink_name ? { id: row.rink_id || "other", name: row.rink_name || "" } : null,
    entries: entries.sort((a, b) => a.position - b.position).map((e) => {
      const hasTries = OUTCOMES.some((k) => e[COL[k]] !== null && e[COL[k]] !== undefined);
      return {
        skillId: e.skill_id, stars: e.stars, note: e.note,
        tries: hasTries ? Object.fromEntries(OUTCOMES.map((k) => [k, e[COL[k]] || 0])) : null,
        target: e.target_of ? { landed: e.target_landed, of: e.target_of } : e.target_stars ? { stars: e.target_stars } : null,
      };
    }),
  };
}

export function jumpFromRow(r) {
  return {
    syncId: r.id, jump: r.jump, level: r.level, tried: Number(r.tried), outcome: r.outcome, note: r.note, savedAt: r.saved_at,
    when: r.filmed_at, rink: r.rink_id || r.rink_name ? { id: r.rink_id || "other", name: r.rink_name || "" } : null,
    measured: { fps: r.fps == null ? null : Number(r.fps), rough: r.rough, turns: r.turns == null ? null : Number(r.turns), turnsLow: r.turns_low == null ? null : Number(r.turns_low), turnsHigh: r.turns_high == null ? null : Number(r.turns_high), clear: r.clear, share: r.share == null ? null : Number(r.share), msPerFrame: r.ms_per_frame },
    points: cleanPoints(r.points), hasClip: false, fromAccount: true,
  };
}

/* ---------- the sync itself ---------- */

function readLog() {
  try {
    return cleanLog(JSON.parse(localStorage.getItem(PRACTICE) || "null"));
  } catch {
    return cleanLog(null);
  }
}

/* Whether this phone may send its own data to this account without asking. Only when it last synced with this same
   account: the first time on a phone, or after another account used it, the skater is asked first (the review of
   2026-11-29: a phone must never pour one person's log into someone else's account). */
export function pushAllowed(last, userId) {
  return !!(last && userId && last.user === userId);
}

/* How much is kept on this phone, for the "move it into your account?" question. */
export async function localCounts() {
  const { listJumps } = await import("../jump/history.js");
  const log = readLog();
  let jumps = 0;
  try {
    jumps = (await listJumps()).length;
  } catch {}
  let records = { programs: 0, choices: 0 };
  try {
    records = recordCounts();
  } catch {}
  let pages = 0;
  try {
    if (globalThis.indexedDB) pages = await (await import("../journal/store.js")).journalStore.count();
  } catch {}
  return { sessions: log.sessions.length, jumps, plan: log.plan.items.length, ...records, pages };
}

const NEVER = { at: null, here: null, lift: (iso) => iso, before: () => false };
/* When this account last started fresh (0048), or NEVER: it hasn't, or the database doesn't have it yet.
   here: that moment by this phone's own clock, so a clock running slow or fast neither keeps what is old nor loses what
   is new. lift(iso): a time this phone wrote after it, but which the account's clock puts before it, becomes the
   account's own (the separate review, 2026-12-22: on a phone ten minutes slow, sessions were refused for good).
   before(iso): from before it, so the account won't take it. */
async function freshStart(sb) {
  const { data, error } = await sb.from("fresh_starts").select("at").maybeSingle();
  if (error && error.code !== "PGRST205" && error.code !== "42P01") throw new Error(error.message);
  const t = Date.parse(data?.at);
  if (!Number.isFinite(t)) return NEVER;
  const asked = Date.now(), clock = await sb.rpc("server_now"), server = clock.error ? NaN : Date.parse(clock.data);
  const h = Number.isFinite(server) ? t - (server - (asked + Date.now()) / 2) : t;
  const whole = new Date(t).toISOString();
  return {
    at: data.at, here: new Date(h).toISOString(),
    lift: (iso) => (Date.parse(iso) >= h && Date.parse(iso) < t ? whole : iso),
    before: (iso) => Date.parse(iso) < h,
  };
}

/* The skater started fresh on another phone: what this phone kept from before goes, or it would look as if nothing was
   deleted, and its skates, aches and punch cards would go back up. What was logged here since stays, with the program a
   page or a run-through belongs to. A jump's clip goes with its jump, and music with its program. at: by this phone's
   clock. */
async function clearOlder(at, user, jumpsStore, journalStore) {
  const t = Date.parse(at), older = (iso) => !(Date.parse(iso) >= t), changed = !older(readWaiting().at);
  let n = 0;
  const log = readLog(), kept = log.sessions.filter((s) => !older(s.savedAt));
  /* The plan by its own time: any other unsent change used to keep an old plan too (the separate review, 2026-12-22). */
  const oldPlan = log.plan.items.length > 0 && older(readStamps(localStorage, user).plan);
  if (kept.length < log.sessions.length || oldPlan) {
    n += log.sessions.length - kept.length + (oldPlan ? 1 : 0);
    localStorage.setItem(PRACTICE, JSON.stringify({ ...log, plan: oldPlan ? cleanLog(null).plan : log.plan, sessions: kept }));
  }
  for (const k of [PRACTICE + ".damaged", "skatelodge.lastRink.v1", "skatelodge.outfit.v1", "skatelodge.wearing.v1", "skatelodge.skatername.v1"]) localStorage.removeItem(k);
  const pages = journalStore || (globalThis.indexedDB ? (await import("../journal/store.js")).journalStore : null);
  const written = pages ? await pages.all() : [];
  n += forgetOlder(at, user, { changed, used: new Set(written.filter((p) => !older(p.updated)).map((p) => p.program)) });
  const jumps = jumpsStore || (await import("../jump/history.js"));
  for (const j of await jumps.listJumps()) {
    if (!older(j.savedAt)) continue;
    await jumps.deleteJump(j.id);
    n++;
  }
  const programs = new Set(readPrograms().map((p) => p.id));
  if (globalThis.indexedDB) await (await import("../music/store.js")).pruneMusic(programs).catch(() => {}); // the music room prunes it again
  for (const p of written) {
    if (!older(p.updated)) continue;
    await pages.remove(p.id);
    n++;
  }
  return n;
}

/* This phone just started fresh itself, and is clear: it stays synced with the account, from now. left: what couldn't be
   removed. With any, the mark isn't noted as seen, so the next sync clears it as it would on another phone. */
export function startedFresh(user, at, left = []) {
  const now = new Date().toISOString();
  localStorage.setItem(SYNC, JSON.stringify({ user, at: now, from: now, ...(left.length ? {} : { fresh: at }) }));
}

/* Every row of a query, a page at a time (Supabase answers at most 1,000 rows a request). */
export async function allRows(page, size = 1000) {
  const out = [];
  for (let from = 0; ; from += size) {
    const r = await page(from, from + size - 1);
    if (r.error) throw new Error(r.error.message);
    out.push(...r.data);
    if (r.data.length < size) return out;
  }
}

const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

/* Sends what changed on this phone since its last sync, then brings down what only the account has.
   firstTime (the skater said yes to moving this phone's data in) sends everything. Resolves to a short summary, or
   { ask: true } when the skater hasn't been asked yet. jumpsStore stands in for Jump Lab's store in tests.
   One sync at a time on this page: a second one waits for the first, so two never bring down the same jump twice (the
   separate review, 2026-12-03: the You page's buttons and the automatic sync could overlap). */
let busy = null;
export function syncNow(sb, opts = {}) {
  return whenIdle(() => syncOnce(sb, opts));
}

/* Runs work() on its own: after any sync already running on this page, and no sync starts until it's done. "Delete
   everything" and "Sign out and clear this phone" use it, so a sync running at the time can't put back what they
   removed (bug hunt, 2026-12-04). Resolves to work()'s answer. */
export async function whenIdle(work) {
  while (busy) await busy.catch(() => {});
  const mine = (async () => work())();
  busy = mine;
  try {
    return await mine;
  } finally {
    if (busy === mine) busy = null;
  }
}

/* Resolves once no sync is running on this page. */
export const syncIdle = () => whenIdle(() => {});

/* A refusal of one row for what's in it (Postgres's classes 22 and 23: a value out of range, a rule of the table), as
   opposed to no signal or no permission, which stop the sync. */
const rowRefused = (r) => Boolean(r.error) && /^2[23]/.test(String(r.error.code || ""));

async function syncOnce(sb, { onStep, firstTime = false, jumpsStore = null, journalStore = null } = {}) {
  const { data: auth } = await sb.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Not signed in.");
  /* Signed out (or another account signed in) while this runs: nothing more is written to this phone. "Sign out and
     clear this phone" during a sync saw the account's log and jumps written back after it said "cleared" (bug hunt,
     2026-12-04). The session the sign-in library keeps on this phone, read without the network. */
  /* Compared with the account being synced, not with whatever was stored at the start (the separate review,
     2026-12-04). Where the phone keeps no readable sign-in (storage the library can't use), there's nothing to compare. */
  const storedAtStart = storedSession()?.user ?? null;
  const stillHere = () => {
    if (storedAtStart !== null && (storedSession()?.user ?? null) !== user.id) throw new Error("Signed out while syncing.");
  };
  stillHere();
  const last = lastSync();
  if (!firstTime && !pushAllowed(last, user.id)) return { ask: true, up: 0, down: 0 };
  const startedAt = new Date().toISOString();
  /* Everything goes once when the phone's clock was moved back: the last sync seems to have begun after this one, or
     a change still waiting was dated before it. Without this, a session saved after the clock went back was skipped
     by every later sync, while the page said it was saved to the account (bug hunt, 2026-12-04). Sending a session
     again changes nothing. A waiting change the account refused (why "account") is older on purpose, so it isn't one. */
  const waitingAt = readWaiting();
  const clockMoved = Boolean(last?.from) && (last.from > startedAt || (Boolean(waitingAt.at) && waitingAt.at < last.from && waitingAt.why !== "account"));
  const since = firstTime || clockMoved ? "" : last.from || "";
  /* A paused account (closed_at) can read its own profile, and nothing else: its rules hide every row, so a deletion
     sent now reaches nothing, without an error, and was forgotten as if done; reopened, the next sync brought the
     deleted session back. The sync stops instead, and what's waiting keeps waiting (bug hunt, 2026-12-04). */
  const { data: profile } = await sb.from("profiles").select("created_at, closed_at").eq("id", user.id).single();
  if (profile?.closed_at) throw new Error("Your account is paused, so nothing can be synced.");
  const madeAt = profile?.created_at || user.created_at;
  const out = { up: 0, down: 0 };
  let skipped = 0, before = 0;
  const fresh0 = await freshStart(sb);
  if (fresh0.at && last?.fresh !== fresh0.at && pushAllowed(last, user.id)) {
    stillHere();
    out.down += await clearOlder(fresh0.here, user.id, jumpsStore, journalStore);
    out.fresh = true;
  }
  const check = (r) => {
    if (r.error) throw new Error(r.error.message);
    return r.data;
  };

  /* Deletions made on this phone go first, and are never brought back down (waiting.js). Only those made for this same
     account: on a shared phone, one person's deletions never reach another's account. One that fails stays waiting for
     the next sync, and doesn't stop this one (the separate review, 2026-12-03). */
  const waiting = readWaiting();
  const mine = waiting.user === user.id;
  const gone = { sessions: new Set(mine ? waiting.sessions : []), jumps: new Set(mine ? waiting.jumps : []), programs: new Set(mine ? waiting.programs : []), pages: new Set(mine ? waiting.pages : []) };
  const sent = { sessions: [], jumps: [], programs: [], pages: [], plan: false };
  for (const part of chunks([...gone.sessions], 100)) {
    if (!(await sb.from("practice_sessions").delete().eq("user_id", user.id).in("id", part)).error) sent.sessions.push(...part);
  }
  for (const part of chunks([...gone.jumps], 100)) {
    if (!(await sb.from("jump_results").delete().eq("user_id", user.id).in("id", part)).error) sent.jumps.push(...part);
  }
  /* Deleted on this phone since the sync began, for this account. */
  const deletedNow = (kind) => {
    const w = readWaiting();
    return new Set(w.user === user.id ? w[kind] : []);
  };

  /* The practice log: the plan, and the sessions saved since the last sync began. */
  onStep?.("Saving your practice log to your account…");
  const log = readLog();
  /* Tonight's plan: sent when this phone has one; brought down when it hasn't, so a new phone never wipes it, unless it
     was cleared here. */
  const planCleared = mine && waiting.plan;
  let planPulled = false;
  if (log.plan.items.length) {
    check(await sb.from("practice_plans").upsert({ user_id: user.id, booked_min: log.plan.bookedMin, items: log.plan.items, updated_at: new Date().toISOString() }));
    /* A plan cleared here and a new one made since: the new one replaces the old in the account, so the clearing is
       done too. Without this the clearing would wait forever, and every page would keep trying (bug hunt, 2026-12-03). */
    if (planCleared) sent.plan = true;
  } else if (planCleared) {
    sent.plan = !(await sb.from("practice_plans").delete().eq("user_id", user.id)).error;
  } else {
    const plan = check(await sb.from("practice_plans").select("booked_min, items").maybeSingle());
    if (plan && Array.isArray(plan.items) && plan.items.length) {
      log.plan = { bookedMin: plan.booked_min, items: plan.items };
      planPulled = true;
    }
  }
  for (const s of log.sessions) {
    if ((since && s.savedAt < since) || gone.sessions.has(s.id)) continue;
    /* One the account won't take (a day before 2000, say) stays on this phone, and the rest still go: it used to stop
       every sync after it, so nothing else reached the account (bug hunt, 2026-12-04). */
    if (!sessionFits(s)) {
      skipped++;
      continue;
    }
    /* From before the skater started fresh, on a phone that joined the account later: it stays here, and the page says
       so (the separate review, 2026-12-22). */
    if (fresh0.before(s.savedAt)) {
      before++;
      continue;
    }
    const answer = await sb.from("practice_sessions").upsert({ user_id: user.id, ...sessionRow(s, madeAt), saved_at: fresh0.lift(s.savedAt) }, { onConflict: "user_id,id" });
    if (rowRefused(answer)) {
      skipped++;
      continue;
    }
    check(answer);
    /* A session skated in a pair may have filled its blades: the account works that out (0030), and the page rings. */
    if (s.skates) out.skated = true;
    /* Entries are updated in place, and only extra ones removed, so sending a session again unchanged changes nothing
       (a change after a session's window would cost it its XP). */
    const rows = entryRows(s).map((r) => ({ user_id: user.id, ...r }));
    if (rows.length) {
      const lines = await sb.from("practice_entries").upsert(rows, { onConflict: "user_id,session_id,position" });
      if (rowRefused(lines)) {
        skipped++;
        continue;
      }
      check(lines);
    }
    check(await sb.from("practice_entries").delete().eq("session_id", s.id).gte("position", rows.length));
    out.up++;
  }
  onStep?.("Bringing down sessions from your other devices…");
  const have = new Set(log.sessions.map((s) => s.id));
  const ids = await allRows((a, b) => sb.from("practice_sessions").select("id").order("id").range(a, b));
  const missing = ids.map((r) => r.id).filter((id) => !have.has(id) && !gone.sessions.has(id));
  const incoming = [];
  for (const part of chunks(missing, 100)) {
    const rows = check(await sb.from("practice_sessions").select("*").in("id", part));
    const entries = await allRows((a, b) => sb.from("practice_entries").select("*").in("session_id", part).order("session_id").order("position").range(a, b));
    for (const r of rows) incoming.push(sessionFromRows(r, entries.filter((e) => e.session_id === r.id)));
  }
  /* Merged into the log as it is now, not as it was when the sync began: a session saved or deleted while it ran stays
     saved or deleted. */
  const fresh = readLog();
  const goneNow = readWaiting();
  const deletedSince = deletedNow("sessions");
  const planCameDown = planPulled && !fresh.plan.items.length && !(goneNow.user === user.id && goneNow.plan);
  const freshIds = new Set(fresh.sessions.map((x) => x.id));
  const arriving = incoming.filter((x) => !freshIds.has(x.id) && !deletedSince.has(x.id));
  if (arriving.length || planCameDown) {
    const merged = cleanLog({ ...fresh, plan: planCameDown ? log.plan : fresh.plan, sessions: [...fresh.sessions, ...arriving] });
    stillHere();
    localStorage.setItem(PRACTICE, JSON.stringify(merged));
    out.down += arriving.length + (planCameDown ? 1 : 0);
  }

  /* Jump Lab's results: each sent once (marked "sent" on the phone), never the clip. */
  onStep?.("Saving your Jump Lab results…");
  const { listJumps, saveJump, putJump, syncIdOf } = jumpsStore || (await import("../jump/history.js"));
  const jumps = await listJumps();
  for (const j of jumps) {
    /* A lasting id, the same on every device (the phone's own numbering starts at 1 on each phone). */
    /* Kept at once: a send to a coach meanwhile then uses the same one (the separate review, 2026-12-22). */
    if (!j.syncId) j.syncId = (await syncIdOf?.(j.id)) || crypto.randomUUID();
    if (j.sentTo === user.id && !firstTime) continue;
    /* As with sessions: one the account won't take stays on this phone, and is tried again next time, without stopping
       the rest (bug hunt, 2026-12-04). */
    const row = jumpRow(j, madeAt);
    if (!jumpFits(row)) {
      skipped++;
      continue;
    }
    if (fresh0.before(j.savedAt)) {
      before++;
      continue;
    }
    const answer = await sb.from("jump_results").upsert({ user_id: user.id, ...row, saved_at: fresh0.lift(row.saved_at) }, { onConflict: "user_id,id" });
    if (rowRefused(answer)) {
      skipped++;
      continue;
    }
    check(answer);
    j.sentTo = user.id;
    stillHere();
    /* Only updates a jump still on the phone: one deleted meanwhile stays deleted (jump/history.js). */
    await putJump(j);
    out.up++;
  }
  const known = new Set(jumps.map((j) => String(j.syncId)));
  const remoteIds = await allRows((a, b) => sb.from("jump_results").select("id").order("id").range(a, b));
  const missingJumps = remoteIds.map((r) => r.id).filter((id) => !known.has(id) && !gone.jumps.has(id));
  for (const part of chunks(missingJumps, 25)) {
    for (const r of check(await sb.from("jump_results").select("*").in("id", part))) {
      if (deletedNow("jumps").has(String(r.id))) continue;
      stillHere();
      await saveJump({ ...jumpFromRow(r), sentTo: user.id }, null);
      out.down++;
    }
  }

  /* Programs, starred sessions, Choose my ice, drills and settings (records.js). */
  const rec = await syncRecords(sb, { user: user.id, since, firstTime, gone: gone.programs, deletedNow: () => deletedNow("programs"), stillHere, fresh: fresh0, onStep });
  out.up += rec.up;
  out.down += rec.down;
  skipped += rec.skipped;
  before += rec.before;
  sent.programs = rec.sentPrograms;

  /* Each program's journal (journal/sync.js), after the programs, since a page belongs to one. In the browser's own
     database (IndexedDB); where a page has none at all (tests), there are no pages to send. */
  const pages = journalStore || (globalThis.indexedDB ? (await import("../journal/store.js")).journalStore : null);
  if (pages) {
    const { syncJournal } = await import("../journal/sync.js");
    const jr = await syncJournal(sb, { user: user.id, store: pages, programs: new Set(readPrograms().map((p) => p.id)), since, firstTime, gone: gone.pages, deletedNow: () => deletedNow("pages"), stillHere, fresh: fresh0, onStep });
    out.up += jr.up;
    out.down += jr.down;
    skipped += jr.skipped;
    before += jr.before;
    sent.pages = jr.sentPages;
  } else sent.pages = [...gone.pages];

  stillHere();
  try {
    localStorage.setItem(SYNC, JSON.stringify({ user: user.id, at: new Date().toISOString(), from: startedAt, ...(fresh0.at ? { fresh: fresh0.at } : {}) }));
  } catch {}
  /* What was waiting when this began is in the account now; anything changed since stays waiting. */
  const refused = sent.sessions.length < gone.sessions.size || sent.jumps.length < gone.jumps.size || sent.programs.length < gone.programs.size || sent.pages.length < gone.pages.size || (planCleared && !sent.plan);
  settle({ sent, startedAt, user: user.id, refused });
  /* How many the account wouldn't take, kept on this phone (only when there were some). */
  if (skipped) out.skipped = skipped;
  if (before) out.before = before;
  return out;
}

export function lastSync() {
  try {
    return JSON.parse(localStorage.getItem(SYNC) || "null");
  } catch {
    return null;
  }
}
