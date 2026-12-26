/* Sync: the practice log and Jump Lab's results (and, through records.js, programs, starred sessions, Choose my ice,
   drills and settings, and through journal/sync.js, each program's journal), both ways, between this phone and the account, so a new phone or a
   cleared browser loses nothing (the owner, 2026-11-29).

   An allowlist (SECURITY.md, BUILD.md phase 3): only the fields named in the row builders below are ever sent, the
   skeleton points included (the owner's yes, 2026-11-29). Clips never leave the phone: the code here never reads the clip
   store, and a test checks it. What was logged before the account was made moves in marked "before_account", and earns
   nothing (Decided). */

import { cleanLog, OUTCOMES, FIRST_DAY, MAX_SESSIONS, cut, firstSavedAt } from "../practice/log.js";
import { readWaiting, settle, noteTry } from "./waiting.js";
import { storedSession } from "../frame/cloud.js";
import { readStamps, stamp, stampsUser, later } from "./stamps.js";
import { syncRecords, recordCounts, readPrograms, forgetOlder, together, ms } from "./records.js";

const PRACTICE = "skatelodge.practice.v1";
const SYNC = "skatelodge.sync.v1";
/* What the account had when this device last synced with it: { user, from, sessions, aside, bare, plan, planAt, planWas,
   refused }. Kept apart from SYNC, which every page reads. Only used when `from` is the last sync's, so it never tells of
   another.
   - sessions: id to time (ms), for each session whose copy here the account has: one with another time was changed here.
   - aside: the same, for sessions set aside (sessionPlan).
   - bare: ids of sessions that came down with no skills.
   - plan, planAt: the plan the account had, and its time. planWas: the one here before it came down.
   - refused: what the account wouldn't take (auto.js). */
const KNOWN = "skatelodge.known.v1";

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
    /* When the account first had it, kept only when that was before it was last saved (cleanLog). */
    ...(row.first_saved_at || row.first_synced_at ? { firstSaved: row.first_saved_at || row.first_synced_at } : {}),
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
  const { countJumps } = await import("../jump/history.js");
  const log = readLog();
  let jumps = 0;
  try {
    jumps = await countJumps();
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

/* Jump Lab's jumps without their body points, which are most of their size (jump/history.js). */
const headsOf = (store) => (store.listJumpHeads ? store.listJumpHeads() : store.listJumps());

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
  for (const k of [PRACTICE + ".damaged", "skatelodge.lastRink.v1", "skatelodge.outfit.v1", "skatelodge.outfitof.v1", "skatelodge.wearing.v1", "skatelodge.skatername.v1", "skatelodge.face.v3", "skatelodge.face.v2", "skatelodge.face.v1"]) localStorage.removeItem(k);
  const pages = journalStore || (globalThis.indexedDB ? (await import("../journal/store.js")).journalStore : null);
  const written = pages ? await pages.all() : [];
  n += forgetOlder(at, user, { changed, used: new Set(written.filter((p) => !older(p.updated)).map((p) => p.program)) });
  const jumps = jumpsStore || (await import("../jump/history.js"));
  for (const j of await headsOf(jumps)) {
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
  return whenIdle(() => syncOnce(limited(sb), opts));
}

/* The client, with a time limit on each request: 20 seconds, a minute for one that carries many rows or brings down jumps
   with their body points, or three for a jump going up. One that never answered held up every later sync, "Delete everything" and
   "Sign out and clear this device" (sweep 3, 2026-12-23). It then reads as no signal, and is called off, so it can't
   arrive later. */
export function limited(sb, most = 20000) {
  const race = (asked, wait, giveUp) => {
    let timer;
    const late = new Promise((resolve) => {
      timer = setTimeout(() => {
        resolve({ data: null, error: { message: "The network request took too long.", code: "" } });
        giveUp?.();
      }, wait);
    });
    return Promise.race([asked, late]).finally(() => clearTimeout(timer));
  };
  const wrap = (query, table, wait = most) => new Proxy(query, {
    get(target, name) {
      if (name === "then") return (done, failed) => {
        const stop = typeof target.abortSignal === "function" ? new AbortController() : null;
        if (stop) target.abortSignal(stop.signal);
        return race(Promise.resolve(target), wait, () => stop?.abort()).then(done, failed);
      };
      const value = target[name];
      if (typeof value !== "function") return value;
      return (...args) => {
        const next = value.apply(target, args);
        const long = name === "upsert" && table === "jump_results" ? 9 : name === "in" || (name === "upsert" && Array.isArray(args[0])) ? 3 : 1;
        return next && typeof next === "object" ? wrap(next, table, Math.max(wait, most * long)) : next;
      };
    },
  });
  return {
    from: (table) => wrap(sb.from(table), table),
    rpc: (...args) => wrap(sb.rpc(...args)),
    auth: { getUser: async () => {
      const answer = await race(sb.auth.getUser(), most);
      return answer.data ? answer : { data: { user: null }, error: answer.error };
    } },
  };
}

/* Runs work() on its own: after any sync already running on this page, and no sync starts until it's done. "Delete
   everything" and "Sign out and clear this phone" use it, so a sync running at the time can't put back what they
   removed (bug hunt, 2026-12-04). Resolves to work()'s answer. */
export async function whenIdle(work) {
  while (busy) await busy.catch(() => {});
  const mine = alone(work);
  busy = mine;
  try {
    return await mine;
  } finally {
    if (busy === mine) busy = null;
  }
}

/* One tab at a time too: two syncing at once each brought down the same jumps (sweep 3, 2026-12-23). A tab the phone puts
   to sleep mid-sync keeps its turn for as long as it is open, and every save elsewhere then waited 15 seconds (seen in
   iPhone Safari the same day). So a tab that waits asks "there?" every half second, the one syncing answers, and with no
   answer for a second and a half the waiting one takes the turn. An awake one gets 15 seconds at most, as before. */
const TURN = "skatelodge-sync";
async function alone(work) {
  const locks = globalThis.navigator?.locks;
  if (typeof locks?.request !== "function") return work();
  const line = typeof globalThis.BroadcastChannel === "function" ? new BroadcastChannel(TURN) : null;
  const stop = new AbortController(), from = Date.now();
  let mine = null, heard = from, looked = from, timer = 0;
  if (line) line.onmessage = (e) => {
    if (e.data === "there?" && mine) line.postMessage("here");
    else if (e.data === "here") heard = Date.now();
  };
  const run = () => {
    clearInterval(timer);
    mine = (async () => work())();
    return mine;
  };
  timer = setInterval(() => {
    const now = Date.now();
    /* This tab was asleep itself: it gives the other a fresh chance to answer. */
    if (now - looked > 2000) heard = now;
    looked = now;
    if (now - from > 15000 || (line && now - heard > 1500)) return stop.abort();
    line?.postMessage("there?");
  }, 500);
  try {
    return await locks.request(TURN, { signal: stop.signal }, run);
  } catch (err) {
    /* Its turn was taken while it slept, or the work itself failed: either way the work's own answer is the answer. */
    if (mine) return await mine;
    try {
      return await locks.request(TURN, { steal: true }, run);
    } catch {
      return await (mine || work());
    }
  } finally {
    clearInterval(timer);
    line?.close();
  }
}

/* Resolves once no sync is running on this page. */
export const syncIdle = () => whenIdle(() => {});

/* A refusal of one row for what's in it (Postgres's classes 22 and 23: a value out of range, a rule of the table), or
   because the account holds as many as it can (54000: it used to stop every sync, sweep 3, 2026-12-23), as opposed to no
   signal or no permission, which stop the sync. */
const isFull = (r) => r.error?.code === "54000";
const rowRefused = (r) => Boolean(r.error) && (/^2[23]/.test(String(r.error.code || "")) || isFull(r));

/* Whether a sync stopped for want of signal, not because of the account. Each browser has its own words for it. */
export const noSignal = (err) => err?.signal === true || globalThis.navigator?.onLine === false
  || /failed to fetch|load failed|networkerror|network connection|network request/i.test(String(err?.message || ""));

const check = (r) => {
  if (r.error) throw new Error(r.error.message);
  return r.data;
};

function readKnown(user, last) {
  try {
    const k = JSON.parse(localStorage.getItem(KNOWN) || "null");
    if (!k || k.user !== user || !last?.from || k.from !== last.from) return null;
    const times = (v) => new Map(Object.entries(v && typeof v === "object" ? v : {}).filter(([, t]) => Number.isFinite(t)));
    const words = (v) => (typeof v === "string" ? v : null);
    return { sessions: times(k.sessions), aside: times(k.aside), bare: new Set(Array.isArray(k.bare) ? k.bare : []), plan: words(k.plan), planAt: words(k.planAt), planWas: words(k.planWas) };
  } catch {
    return null;
  }
}
/* What the account wouldn't take at the last sync, each with the time of the copy it was. */
export function refusedBefore() {
  try {
    const list = JSON.parse(localStorage.getItem(KNOWN) || "null")?.refused;
    return new Set(Array.isArray(list) ? list : []);
  } catch {
    return new Set();
  }
}

/* What to do with each session here. log: this device's sessions; remote: Map of id to the account's saved time (ms);
   since: when the last sync began ("" when everything goes); known: readKnown's answer, or null; lift: freshStart's.
   Changed here means its time isn't the one the account is known to have had; with nothing known, that it was saved since
   the last sync.
   - push: new or changed here, or refused before. The later of two copies wins whole, as with programs, so an older copy
     never goes over a newer one.
   - pull: only in the account, or changed on another device and not here, or later than the change here.
   - drop: in the account at the last sync, gone from it now and not changed here since: deleted on another device. Never
     one the account isn't known to have had.
   - aside: not in the account, and too old to be new. On a device that last synced before this was kept, it can't be told
     whether it was refused or deleted elsewhere, so it stays here and isn't sent. */
export function sessionPlan({ log, remote, gone = new Set(), since = "", known = null, lift = (iso) => iso }) {
  const push = [], pull = [], drop = [], aside = [], here = new Set();
  for (const s of log) {
    here.add(s.id);
    if (gone.has(s.id)) continue;
    const at = ms(s.savedAt), theirs = remote.get(s.id), mine = ms(lift(s.savedAt));
    const unchanged = known?.sessions.get(s.id) === at;
    const isNew = known ? !unchanged && known.aside.get(s.id) !== at : !since || s.savedAt >= since;
    if (theirs !== undefined) {
      if (unchanged ? theirs !== mine : theirs > mine) pull.push(s.id);
      else if (isNew || mine > theirs) push.push(s.id);
    } else if (isNew) push.push(s.id);
    else (unchanged ? drop : aside).push(s.id);
  }
  for (const id of remote.keys()) if (!here.has(id) && !gone.has(id)) pull.push(id);
  return { push, pull, drop, aside };
}

/* Sends sessions. news: not in the account yet; changed: it has an older copy; bare: ids that came down with no skills.
   Fills up (ids the account now has) and failed as it goes, so what got there is known even when the signal drops.
   Resolves to whether one was skated in a pair of skates. */
async function sendSessions(sb, { user, madeAt, news = [], changed = [], bare, lift, up, failed }) {
  let skated = false, full = false;
  const row = (s) => ({ user_id: user, ...sessionRow(s, madeAt), saved_at: lift(s.savedAt) });
  const lines = (s) => entryRows(s).map((r) => ({ user_id: user, ...r }));
  const saveRow = (rows) => sb.from("practice_sessions").upsert(rows.length === 1 ? rows[0] : rows, { onConflict: "user_id,id" });
  const saveLines = (rows) => sb.from("practice_entries").upsert(rows, { onConflict: "user_id,session_id,position" });
  const done = (s) => {
    up.add(s.id);
    /* A session skated in a pair may have filled its blades: the account works that out (0030), and the page rings. */
    if (s.skates) skated = true;
  };
  /* The skills of sessions the account has just taken, up to 500 lines at once. */
  const sendLines = async (list) => {
    const groups = [];
    let rows = 0;
    for (const s of list) {
      if (!s.entries.length) {
        done(s);
        continue;
      }
      if (!groups.length || rows + s.entries.length > 500) (groups.push([]), (rows = 0));
      groups.at(-1).push(s);
      rows += s.entries.length;
    }
    for (const group of groups) {
      const answer = await saveLines(group.flatMap(lines));
      if (!rowRefused(answer)) {
        check(answer);
        group.forEach(done);
      } else if (group.length === 1) failed.add(group[0].id);
      else for (const s of group) await sendLines([s]);
    }
  };
  /* One the account won't take stays on this device, and the rest still go: it used to stop every sync after it (bug hunt,
     2026-12-04). A batch with one in it is sent again a session at a time. */
  const sendNew = async (list) => {
    if (full) return list.forEach((s) => failed.add(s.id));
    const answer = await saveRow(list.map(row));
    if (!rowRefused(answer)) {
      check(answer);
      return sendLines(list);
    }
    if (list.length > 1) {
      for (const s of list) await sendNew([s]);
      return;
    }
    full = isFull(answer);
    failed.add(list[0].id);
  };
  /* Those skated before the day the account was made earn nothing, so they go 100 at a time (a first move-in took 3
     requests a session). The others can earn XP, and a first landing goes to the one that came first, so they go one by one
     in the order skated (days are Pacific, as in 0007). Sessions with times and without go apart, so every row of a
     batch has the same fields. */
  const firstDay = Number.isFinite(Date.parse(madeAt)) ? new Date(madeAt).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }) : "";
  const early = news.filter((s) => s.date < firstDay), timed = (s) => Boolean(s.startedAt && s.endedAt);
  for (const part of [...chunks(early.filter((s) => !timed(s)), 100), ...chunks(early.filter(timed), 100)]) await sendNew(part);
  const when = (s) => `${s.date} ${s.savedAt}`;
  for (const s of news.filter((x) => x.date >= firstDay).sort((a, b) => (when(a) < when(b) ? -1 : 1))) await sendNew([s]);
  /* A changed one: its skills first and its new time last, so another device never takes the new time with the old skills.
     Its skills are updated in place, and only extra ones removed, so sending a session again unchanged changes nothing (a
     change after a session's window would cost it its XP). */
  await together(changed.map((s) => async () => {
    const rows = lines(s);
    if (rows.length) {
      const answer = await saveLines(rows);
      /* 23503: deleted on another device this moment, and changed here since, so it goes back whole. */
      if (answer.error?.code === "23503") return sendNew([s]);
      if (rowRefused(answer)) return void failed.add(s.id);
      check(answer);
    }
    /* One that came down without its skills: another device may be sending them right now, so none are removed. */
    if (rows.length || !bare.has(s.id)) check(await sb.from("practice_entries").delete().eq("session_id", s.id).gte("position", rows.length));
    const answer = await saveRow([row(s)]);
    if (rowRefused(answer)) return void failed.add(s.id);
    check(answer);
    /* Deleted on another device between the two: its skills went with it, and this made it again without them. Fewer, but
       some, are another device's own change on its way, which stands. */
    if (rows.length && check(await sb.from("practice_entries").select("position").eq("session_id", s.id)).length === 0) return sendLines([s]);
    done(s);
  }), 4);
  return skated;
}

/* One session as this device has it now, for what the account refused. */
const sessionKey = (s) => `session:${s.id}@${s.savedAt}`;

const planText = (plan) => JSON.stringify(cleanLog({ schema: 1, plan }).plan);
const planOf = (row) => (row && Array.isArray(row.items) && row.items.length ? cleanLog({ schema: 1, plan: { bookedMin: row.booked_min, items: row.items } }).plan : null);

/* Tonight's plan: the later of the two wins, by when each was changed. This device's used to go up at every sync, over a
   newer one made elsewhere (sweep 3, 2026-12-23). here: this device's plan; row: the account's, or null; at: when it was
   changed here (stamps.js, or undefined); cleared: a clearing here waits to be sent; waiting: something here is unsent.
   One not changed here since the last sync (known) is never the later one, whatever the clocks say.
   Resolves to { act: "push", plan, at }, { act: "pull", plan, at }, { act: "clear" } (cleared on another device),
   { act: "delete" } or { act: "none" }. */
export function planStep({ here, row, at, cleared = false, firstTime = false, waiting = false, known = null, now = new Date().toISOString() }) {
  const theirs = planOf(row), theirTime = ms(row?.updated_at), text = planText(here);
  const pull = { act: "pull", plan: theirs, at: row?.updated_at };
  let mine = ms(at);
  if (!here.items.length) {
    if (cleared) return theirs && mine && theirTime > mine ? pull : { act: "delete" };
    return theirs ? pull : { act: "none" };
  }
  if (known?.plan && known.planAt && mine <= ms(known.planAt)) {
    /* As it was at the last sync, or the one before that, put back by a page that hadn't seen the new one come down. */
    if (known.plan === text || known.planWas === text) {
      if (!theirs) return { act: "clear" };
      return theirTime === ms(known.planAt) && planText(theirs) === text ? { act: "none" } : pull;
    }
    /* Changed by a page that didn't note when (Add to tonight's plan, on a coach's note). */
    mine = ms(later(known.planAt, ms(now)));
  }
  if (!theirs) return { act: "push", plan: here, at: mine ? new Date(mine).toISOString() : now };
  if (!mine) {
    if (text === planText(theirs)) return pull;
    /* Neither is known to be the later one: both, this device's first. Otherwise this one went up at an earlier sync. */
    if (cleared) return { act: "push", plan: here, at: now };
    if (firstTime || waiting) return { act: "push", plan: cleanLog({ schema: 1, plan: { bookedMin: here.bookedMin, items: [...here.items, ...theirs.items] } }).plan, at: now };
    return pull;
  }
  if (mine > theirTime) return { act: "push", plan: here, at: new Date(mine).toISOString() };
  if (theirTime > mine) return pull;
  /* The same time, given on two devices behind the copy's clock: this one goes a moment later. */
  return text === planText(theirs) ? { act: "none" } : { act: "push", plan: here, at: later(row.updated_at) };
}

async function syncOnce(sb, { onStep, firstTime = false, jumpsStore = null, journalStore = null } = {}) {
  const { data: auth, error: authError } = await sb.auth.getUser();
  const user = auth?.user;
  if (!user) {
    /* No signal gives no user either, and that isn't "not signed in" (sweep 3, 2026-12-23). */
    const away = authError && (authError.name === "AuthRetryableFetchError" || noSignal(authError));
    throw Object.assign(new Error(away ? "Your account can't be reached." : "Not signed in."), away ? { signal: true } : {});
  }
  /* Signed out (or another account signed in) while this runs: nothing more is written to this phone. "Sign out and
     clear this phone" during a sync saw the account's log and jumps written back after it said "cleared" (bug hunt,
     2026-12-04). The session the sign-in library keeps on this phone, read without the network. */
  /* Compared with the account being synced, not with whatever was stored at the start (the separate review,
     2026-12-04). Where the phone keeps no readable sign-in (storage the library can't use), there's nothing to compare. */
  const storedAtStart = storedSession()?.user ?? null;
  const signedOut = () => storedAtStart !== null && (storedSession()?.user ?? null) !== user.id;
  const stillHere = () => {
    if (signedOut()) throw new Error("Signed out while syncing.");
  };
  stillHere();
  const last = lastSync();
  if (!firstTime && !pushAllowed(last, user.id)) return { ask: true, up: 0, down: 0 };
  const startedAt = new Date().toISOString();
  /* Everything goes once when the phone's clock was moved back: the last sync seems to have begun after this one, or
     a change still waiting was dated before it. Without this, a session saved after the clock went back was skipped
     by every later sync, while the page said it was saved to the account (bug hunt, 2026-12-04). Sending a session
     again changes nothing. A waiting change the account refused (why "account") is older on purpose, so it isn't one, nor
     once a later try had no signal (last.held: what was left waiting at the last sync). */
  const waitingAt = readWaiting();
  const clockMoved = Boolean(last?.from) && (last.from > startedAt || (Boolean(waitingAt.at) && waitingAt.at < last.from && waitingAt.why !== "account" && waitingAt.at !== last.held));
  const since = firstTime || clockMoved ? "" : last.from || "";
  /* A paused account (closed_at) can read its own profile, and nothing else: its rules hide every row, so a deletion
     sent now reaches nothing, without an error, and was forgotten as if done; reopened, the next sync brought the
     deleted session back. The sync stops instead, and what's waiting keeps waiting (bug hunt, 2026-12-04). */
  const [{ data: profile, error: profileError }, fresh0] = await together([
    () => sb.from("profiles").select("created_at, closed_at").eq("id", user.id).single(),
    () => freshStart(sb),
  ]);
  if (profileError && noSignal(profileError)) throw new Error(profileError.message);
  if (profile?.closed_at) throw new Error("Your account is paused, so nothing can be synced.");
  const madeAt = profile?.created_at || user.created_at;
  const out = { up: 0, down: 0 };
  let skipped = 0, before = 0;
  const refused = [];
  if (fresh0.at && last?.fresh !== fresh0.at && pushAllowed(last, user.id)) {
    stillHere();
    out.down += await clearOlder(fresh0.here, user.id, jumpsStore, journalStore);
    out.fresh = true;
  }
  const known = firstTime ? null : readKnown(user.id, last);
  /* An empty answer from an account that was paused, or signed out of two-step sign-in, just now looks like everything was
     deleted. Asked before anything is removed from this device for being gone from the account. */
  const reallyOpen = async () => {
    const r = await sb.rpc("account_ready");
    return !r.error && r.data === true;
  };

  /* Deletions made on this phone go first, and are never brought back down (waiting.js). Only those made for this same
     account: on a shared phone, one person's deletions never reach another's account. One that fails stays waiting for
     the next sync, and doesn't stop this one (the separate review, 2026-12-03). */
  const waiting = readWaiting();
  const mine = waiting.user === user.id;
  const gone = { sessions: new Set(mine ? waiting.sessions : []), jumps: new Set(mine ? waiting.jumps : []), programs: new Set(mine ? waiting.programs : []), pages: new Set(mine ? waiting.pages : []) };
  const sent = { sessions: [], jumps: [], programs: [], pages: [], plan: false };
  const remove = (table, ids, done) => chunks([...ids], 100).map((part) => async () => {
    if (!(await sb.from(table).delete().eq("user_id", user.id).in("id", part)).error) done.push(...part);
  });
  await together([...remove("practice_sessions", gone.sessions, sent.sessions), ...remove("jump_results", gone.jumps, sent.jumps)]);
  /* Deleted on this phone since the sync began, for this account. */
  const deletedNow = (kind) => {
    const w = readWaiting();
    return new Set(w.user === user.id ? w[kind] : []);
  };

  /* What the account has, asked for together. empty: sessions here with no skills, and any the account has for them: one
     sent by a device that lost its signal halfway came down without them, and stayed that way (sweep 3, 2026-12-23). */
  onStep?.("Saving your practice log to your account…");
  const planStamp = () => readStamps(localStorage, user.id).plan;
  const planAt = planStamp(), log = readLog(), planHere = planText(log.plan);
  const empty = log.sessions.filter((s) => !s.entries.length && !gone.sessions.has(s.id)).map((s) => s.id);
  const [planAnswer, listed, remoteJumps, ...found] = await together([
    () => sb.from("practice_plans").select("booked_min, items, updated_at").maybeSingle(),
    () => allRows((a, b) => sb.from("practice_sessions").select("id, saved_at").order("id").range(a, b)),
    () => allRows((a, b) => sb.from("jump_results").select("id").order("id").range(a, b)),
    ...chunks(empty, 100).map((part) => () => allRows((a, b) => sb.from("practice_entries").select("*").in("session_id", part).order("session_id").order("position").range(a, b))),
  ]);

  /* What the account has, as far as this sync has got (KNOWN). Written as it goes, each time in the same step as what it
     tells of: a sync cut off by the signal used to leave the next one guessing (sweep 3, 2026-12-23). Until the end it
     belongs to the last sync. */
  const has = { sessions: new Map(known?.sessions), aside: new Map(), bare: new Set(known?.bare), plan: known?.plan ?? null, planAt: known?.planAt ?? null, planWas: known?.planWas ?? null };
  const remember = (from = last?.from) => {
    if (signedOut()) return;
    const { sessions, aside, bare, ...plans } = has;
    try {
      localStorage.setItem(KNOWN, JSON.stringify({ user: user.id, from, sessions: Object.fromEntries(sessions), aside: Object.fromEntries(aside), bare: [...bare], ...plans, refused: from === startedAt ? refused : [...refusedBefore()] }));
    } catch {}
  };
  const planIs = (plan, at) => Object.assign(has, plan ? { plan: planText(plan), planAt: new Date(ms(at)).toISOString() } : { plan: null, planAt: null });

  /* Tonight's plan (planStep). newPlan: the plan to keep here, and since when. */
  const planCleared = mine && waiting.plan, planRow = check(planAnswer);
  let newPlan = null, planTime = null;
  const step = planStep({ here: log.plan, row: planRow, at: planAt, cleared: planCleared, firstTime, waiting: Boolean(waiting.at) && !waiting.kept, known });
  if (step.act === "push") {
    planTime = fresh0.before(step.at) ? new Date().toISOString() : fresh0.lift(step.at);
    const answer = await sb.from("practice_plans").upsert({ user_id: user.id, booked_min: step.plan.bookedMin, items: step.plan.items, updated_at: planTime });
    if (rowRefused(answer)) {
      skipped++;
      refused.push(`plan@${step.at}`);
    } else {
      check(answer);
      newPlan = step.plan;
      planIs(newPlan, planTime);
      /* A plan cleared here and a new one made since: the new one replaces the old in the account, so the clearing is
         done too. Without this the clearing would wait forever, and every page would keep trying (bug hunt, 2026-12-03). */
      sent.plan = planCleared;
    }
  } else if (step.act === "delete") {
    sent.plan = !(await sb.from("practice_plans").delete().eq("user_id", user.id)).error;
    if (sent.plan) planIs(null);
  } else if (step.act === "pull") {
    newPlan = step.plan;
    planTime = step.at;
    sent.plan = planCleared;
  } else if (step.act === "clear") {
    if (await reallyOpen()) {
      newPlan = { ...log.plan, items: [] };
      sent.plan = planCleared;
    }
  } else {
    sent.plan = planCleared;
    planIs(planOf(planRow), planRow?.updated_at);
  }

  /* The practice log (sessionPlan). */
  const remote = new Map(listed.map((r) => [r.id, ms(r.saved_at)]));
  const byId = new Map(log.sessions.map((s) => [s.id, s]));
  const plan = sessionPlan({ log: log.sessions, remote, gone: gone.sessions, since, known, lift: fresh0.lift });
  for (const s of log.sessions) if (!plan.push.includes(s.id) && remote.has(s.id) && remote.get(s.id) === ms(fresh0.lift(s.savedAt))) has.sessions.set(s.id, ms(s.savedAt));
  for (const id of plan.aside) has.aside.set(id, ms(byId.get(id).savedAt));
  const incoming = [], news = [], changed = [];
  const entriesOf = new Map();
  for (const e of found.flat()) (entriesOf.get(e.session_id) || entriesOf.set(e.session_id, []).get(e.session_id)).push(e);
  const pulls = new Set(plan.pull), pushes = new Set(plan.push);
  for (const [id, entries] of entriesOf) {
    const s = byId.get(id);
    if (!s || !remote.has(id) || pulls.has(id)) continue;
    /* Changed here after it came down without its skills: it keeps the change, and gets them. One whose skills were taken
       off here stays without. */
    const older = remote.get(id) < ms(fresh0.lift(s.savedAt)) || (known?.sessions.has(id) && known.sessions.get(id) !== ms(s.savedAt));
    if (older && known && !has.bare.has(id)) continue;
    if (older) has.bare.add(id);
    const whole = { ...s, entries: sessionFromRows({}, entries).entries };
    incoming.push(whole);
    if (older) byId.set(id, whole);
    else pushes.delete(id);
  }
  for (const id of pushes) {
    let s = byId.get(id);
    /* Changed here, and the account's copy has the same time: two devices behind its clock changed it, or this one's last
       answer was lost. This one goes a moment later, or each would take its own for the account's. A moment
       later than itself, not now: stamped with now, it beat a newer change the other device hadn't sent yet (2026-12-26). */
    if (known?.sessions.has(id) && remote.get(id) === ms(s.savedAt)) {
      s = { ...s, firstSaved: firstSavedAt(s), savedAt: later(s.savedAt, 0) };
      byId.set(id, s);
      incoming.push(s);
    }
    /* A day before 2000, say: the account won't take it, so it stays on this device. */
    if (!sessionFits(s)) (skipped++, refused.push(sessionKey(s)));
    /* From before the skater started fresh, on a phone that joined the account later: it stays here, and the page says
       so (the separate review, 2026-12-22). */
    else if (fresh0.before(s.savedAt)) before++;
    else (remote.has(id) ? changed : news).push(s);
  }
  /* Sends them, and notes which the account has now, even when the signal drops partway. */
  const send = async (lists, copy) => {
    const up = new Set(), failed = new Set();
    try {
      if (await sendSessions(sb, { user: user.id, madeAt, ...lists, bare: has.bare, lift: fresh0.lift, up, failed })) out.skated = true;
    } finally {
      for (const id of up) has.sessions.set(id, ms(copy.get(id).savedAt));
      for (const id of failed) has.sessions.delete(id);
      if (up.size || failed.size) remember();
    }
    out.up += up.size;
    skipped += failed.size;
    for (const id of failed) refused.push(sessionKey(copy.get(id)));
  };
  remember();
  await send({ news, changed }, byId);

  onStep?.("Getting sessions from your other devices…");
  /* A full log takes no more new ones, only newer copies of its own. */
  let room = MAX_SESSIONS - log.sessions.length;
  const wanted = plan.pull.filter((id) => byId.has(id) || room-- > 0);
  await together(chunks(wanted, 100).map((part) => async () => {
    /* The session first, then its skills: a changed one gets its new time last (sendSessions). */
    const rows = check(await sb.from("practice_sessions").select("*").in("id", part));
    const entries = await allRows((a, b) => sb.from("practice_entries").select("*").in("session_id", part).order("session_id").order("position").range(a, b));
    for (const r of rows) incoming.push(sessionFromRows(r, entries.filter((e) => e.session_id === r.id)));
  }), 3);
  /* Deleted on another device: looked for once more by name (a list read in pages can miss one while another is being
     deleted), in an account that is really open. */
  let dropped = new Set();
  if (plan.drop.length) {
    const there = await together(chunks(plan.drop, 100).map((part) => async () => check(await sb.from("practice_sessions").select("id").in("id", part))));
    const back = new Set(there.flat().map((r) => r.id));
    if (await reallyOpen()) dropped = new Set(plan.drop.filter((id) => !back.has(id)));
  }
  /* Merged into the log as it is now, not as it was when the sync began: a session saved, changed or deleted while it ran
     stays that way. */
  const fresh = readLog(), deletedSince = deletedNow("sessions"), started = new Map(log.sessions.map((s) => [s.id, s.savedAt]));
  const unchanged = (s) => started.get(s.id) === s.savedAt;
  const arriving = new Map(incoming.filter((x) => !deletedSince.has(x.id)).map((x) => [x.id, x]));
  let came = 0;
  const kept = [], whole = new Map();
  /* A copy from the account kept here. */
  const taken = (s) => {
    came++;
    has.sessions.set(s.id, ms(s.savedAt));
    s.entries.length ? has.bare.delete(s.id) : has.bare.add(s.id);
    return s;
  };
  /* Another device changed it after this one got it into the account without its skills: they are only here, so they stay,
     and go now (sweep 3, 2026-12-23: they were gone everywhere). */
  const onlyHere = (s, other) => !other.entries.length && s.entries.length > 0 && !has.sessions.has(s.id) && (Boolean(known) || !since || s.savedAt >= since);
  /* First saved: the earlier of what the two copies say. A session can be days old when the account first gets it. */
  const sinceFirst = (other, s) => ({ ...other, firstSaved: [firstSavedAt(other), firstSavedAt(s)].sort((a, b) => ms(a) - ms(b))[0] });
  for (const s of fresh.sessions) {
    if (dropped.has(s.id) && unchanged(s)) {
      came++;
      continue;
    }
    const copy = unchanged(s) ? arriving.get(s.id) : null, other = copy && sinceFirst(copy, s);
    arriving.delete(s.id);
    if (other && onlyHere(s, other)) {
      const both = { ...other, entries: s.entries, savedAt: later(other.savedAt) };
      whole.set(s.id, both);
      kept.push(both);
      came++;
    } else kept.push(other ? taken(other) : s);
  }
  for (const s of arriving.values()) {
    if (started.has(s.id)) continue; // here when the sync began, and deleted since
    kept.push(taken(s));
  }
  /* The plan here changed or cleared while this ran: that stays, and goes next time. */
  const clearedSince = !planCleared && readWaiting().user === user.id && readWaiting().plan;
  const planStays = planText(fresh.plan) !== planHere || planStamp() !== planAt || clearedSince;
  const planComes = Boolean(newPlan) && !planStays && planText(newPlan) !== planHere;
  if (newPlan && !planStays) planIs(newPlan.items.length ? newPlan : null, planTime);
  if (planComes) has.planWas = planHere;
  stillHere();
  remember();
  if (came || planComes) {
    const merged = cleanLog({ ...fresh, plan: planComes ? newPlan : fresh.plan, sessions: kept });
    localStorage.setItem(PRACTICE, JSON.stringify(merged));
    out.down += came + (planComes ? 1 : 0);
  }
  /* When the plan here is from, in the same step. Times kept for another account wait until syncRecords has seen them. */
  const stampPlan = () => !planStays && newPlan?.items.length && planTime && stamp("plan", new Date(ms(planTime)).toISOString());
  const stampNow = stampsUser() === user.id;
  if (stampNow) stampPlan();
  if (whole.size) await send({ changed: [...whole.values()] }, whole);

  /* Jump Lab's results: each sent once (marked "sent" on the phone), never the clip. */
  onStep?.("Saving your Jump Lab results…");
  const store = jumpsStore || (await import("../jump/history.js"));
  const jumps = await headsOf(store);
  /* A jump that can't get through on a slow signal doesn't keep the programs, skates, aches and journal after it from
     syncing: the rest goes on, and the sync then says it isn't finished (sweep 3, 2026-12-23). */
  let unfinished = null;
  const jumpPart = async (work) => {
    try {
      await work();
    } catch (err) {
      stillHere();
      unfinished ||= err;
    }
  };
  await jumpPart(async () => {
    let full = false;
    for (const j of jumps) {
      /* A lasting id, the same on every device (the phone's own numbering starts at 1 on each phone). */
      /* Kept at once: a send to a coach meanwhile then uses the same one (the separate review, 2026-12-22). */
      if (!j.syncId) j.syncId = (await store.syncIdOf?.(j.id)) || crypto.randomUUID();
      if (j.sentTo === user.id && !firstTime) continue;
      /* As with sessions: one the account won't take stays on this phone, and is tried again next time, without stopping
         the rest (bug hunt, 2026-12-04). Its points are read only now that it goes (sweep 3, 2026-12-23). */
      const key = `jump:${j.syncId}@${j.savedAt}`;
      if (!inRange(j.savedAt) || full) {
        skipped++;
        refused.push(key);
        continue;
      }
      if (fresh0.before(j.savedAt)) {
        before++;
        continue;
      }
      const whole = store.getJump ? await store.getJump(j.id) : j;
      if (!whole) continue; // deleted meanwhile
      const row = jumpRow(Object.assign(whole, { syncId: j.syncId }), madeAt);
      const answer = await sb.from("jump_results").upsert({ user_id: user.id, ...row, saved_at: fresh0.lift(row.saved_at) }, { onConflict: "user_id,id" });
      if (rowRefused(answer)) {
        skipped++;
        refused.push(key);
        /* The account holds as many as it can: no more are tried until the next sync. */
        full = isFull(answer);
        continue;
      }
      check(answer);
      whole.sentTo = user.id;
      stillHere();
      /* Only updates a jump still on the phone: one deleted meanwhile stays deleted (jump/history.js). */
      await store.putJump(whole);
      out.up++;
    }
  });
  await jumpPart(async () => {
    const have = new Set(jumps.map((j) => String(j.syncId)));
    const missingJumps = remoteJumps.map((r) => r.id).filter((id) => !have.has(id) && !gone.jumps.has(id));
    /* A few at a time, each kept as it lands: their points are big, and 25 in one request never finished on a slow signal. */
    for (const part of chunks(missingJumps, 3)) {
      const rows = check(await sb.from("jump_results").select("*").in("id", part));
      /* Looked at again just before: another tab may have brought them down (sweep 3, 2026-12-23). */
      const now = new Set((await headsOf(store)).map((j) => String(j.syncId)));
      for (const r of rows) {
        if (now.has(String(r.id)) || deletedNow("jumps").has(String(r.id))) continue;
        stillHere();
        await store.saveJump({ ...jumpFromRow(r), sentTo: user.id }, null);
        out.down++;
      }
    }
  });

  /* Programs, starred sessions, Choose my ice, drills and settings (records.js). */
  const pages = journalStore || (globalThis.indexedDB ? (await import("../journal/store.js")).journalStore : null);
  const comingBack = async (ids) => void (pages && (await (await import("../journal/sync.js")).pagesGoBack(pages, ids, user.id)));
  const rec = await syncRecords(sb, { user: user.id, since, firstTime, gone: gone.programs, deletedNow: () => deletedNow("programs"), stillHere, reallyOpen, comingBack, fresh: fresh0, onStep });
  out.up += rec.up;
  out.down += rec.down;
  skipped += rec.skipped;
  before += rec.before;
  refused.push(...rec.refused);
  sent.programs = rec.sentPrograms;
  if (!stampNow && !planStamp()) stampPlan();

  /* Each program's journal (journal/sync.js), after the programs, since a page belongs to one. In the browser's own
     database (IndexedDB); where a page has none at all (tests), there are no pages to send. */
  if (pages) {
    const { syncJournal } = await import("../journal/sync.js");
    const jr = await syncJournal(sb, { user: user.id, store: pages, programs: new Set(readPrograms().map((p) => p.id)), since, firstTime, gone: gone.pages, deletedNow: () => deletedNow("pages"), stillHere, reallyOpen, fresh: fresh0, onStep });
    out.up += jr.up;
    out.down += jr.down;
    skipped += jr.skipped;
    for (let i = 0; i < jr.skipped; i++) refused.push(`page:${i}`);
    before += jr.before;
    sent.pages = jr.sentPages;
  } else sent.pages = [...gone.pages];

  stillHere();
  /* What was waiting when this began is in the account now; anything changed since stays waiting. */
  const undeleted = sent.sessions.length < gone.sessions.size || sent.jumps.length < gone.jumps.size || sent.programs.length < gone.programs.size || sent.pages.length < gone.pages.size || (planCleared && !sent.plan);
  /* Cleared here while this ran, after an earlier clearing was done: that one still waits. */
  if (sent.plan && has.plan && !readLog().plan.items.length) sent.plan = false;
  settle({ sent, startedAt, user: user.id, refused: undeleted || Boolean(unfinished), kept: refused.length > 0 });
  if (unfinished) noteTry(noSignal(unfinished) ? "signal" : "account");
  /* only: how many records are on this device and not in the account, for "Sign out and clear this device". */
  const only = skipped + before + plan.aside.length, held = readWaiting().at;
  try {
    localStorage.setItem(SYNC, JSON.stringify({ user: user.id, at: new Date().toISOString(), from: startedAt, ...(fresh0.at ? { fresh: fresh0.at } : {}), ...(only ? { only } : {}), ...(held ? { held } : {}) }));
  } catch {}
  /* One deleted elsewhere, or that couldn't be told for sure to be, is forgotten only once it's gone from here, so it's
     never sent back up as new. */
  const still = new Set(readLog().sessions.map((s) => s.id));
  for (const list of [has.sessions, has.aside, has.bare]) for (const id of [...list.keys()]) if (!still.has(id)) list.delete(id);
  remember(startedAt);
  if (unfinished) throw Object.assign(unfinished, { came: out.down });
  /* How many the account wouldn't take, kept on this phone (only when there were some). */
  if (skipped) out.skipped = skipped;
  if (before) out.before = before;
  if (refused.length) out.refused = refused;
  return out;
}

export function lastSync() {
  try {
    return JSON.parse(localStorage.getItem(SYNC) || "null");
  } catch {
    return null;
  }
}
