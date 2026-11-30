/* Sync: the practice log and Jump Lab's results, both ways, between this phone and the account, so a new phone or a
   cleared browser loses nothing (the owner, 2026-11-29).

   An allowlist (SECURITY.md, BUILD.md phase 3): only the fields named in the row builders below are ever sent, the
   skeleton points included (the owner's yes, 2026-11-29). Clips never leave the phone: the code here never reads the clip
   store, and a test checks it. What was logged before the account was made moves in marked "before_account", and earns
   nothing (Decided). */

import { cleanLog, OUTCOMES } from "../practice/log.js";

const PRACTICE = "skatelodge.practice.v1";
const SYNC = "skatelodge.sync.v1";

/* ---------- pure: local records to rows, and rows back ---------- */

const COL = { landed: "landed", "two-footed": "two_footed", "stepped-out": "stepped_out", "under-rotated": "under_rotated", popped: "popped", fell: "fell" };
const num = (v, lo, hi) => (Number.isFinite(+v) && v !== null && v !== "" ? Math.min(hi, Math.max(lo, +v)) : null);
const text = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");

export function sessionRow(s, accountMadeAt) {
  return {
    id: text(s.id, 80), date: s.date, minutes: s.minutes, note: text(s.note, 1000), saved_at: s.savedAt,
    rink_id: s.rink ? text(s.rink.id, 40) : null, rink_name: s.rink ? text(s.rink.name, 80) : null,
    before_account: !!accountMadeAt && s.savedAt < accountMadeAt,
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

/* Skeleton points as plain numbers only: each frame is 33 [x, y, seen] triples or null, at most 480 frames. */
export function cleanPoints(p) {
  if (!p || !Array.isArray(p.frames)) return null;
  const n4 = (v) => (Number.isFinite(+v) ? Math.round(+v * 10000) / 10000 : 0);
  return {
    w: Math.round(+p.w) || 0, h: Math.round(+p.h) || 0, fps: Number.isFinite(+p.fps) ? +p.fps : 60, from: Math.round(+p.from) || 0,
    frames: p.frames.slice(0, 480).map((f) => (Array.isArray(f) && f.length === 33 ? f.map((k) => [n4(k[0]), n4(k[1]), n4(k[2])]) : null)),
  };
}

/* A Jump Lab record as a row: what it was, how it went, when, where, the measurements and the skeleton points as
   numbers. Never the clip. */
export function jumpRow(j, accountMadeAt) {
  const m = j.measured || {};
  return {
    id: String(j.syncId || `local-${j.id}`).slice(0, 80), jump: j.jump, level: j.level, tried: j.tried, outcome: j.outcome,
    note: text(j.note, 200), filmed_at: j.when ? new Date(j.when).toISOString() : null,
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
  return { sessions: log.sessions.length, jumps, plan: log.plan.items.length };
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
   { ask: true } when the skater hasn't been asked yet. */
export async function syncNow(sb, { onStep, firstTime = false } = {}) {
  const { data: auth } = await sb.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Not signed in.");
  const last = lastSync();
  if (!firstTime && !pushAllowed(last, user.id)) return { ask: true, up: 0, down: 0 };
  const startedAt = new Date().toISOString();
  const since = firstTime ? "" : last.from || "";
  const { data: profile } = await sb.from("profiles").select("created_at").eq("id", user.id).single();
  const madeAt = profile?.created_at || user.created_at;
  const out = { up: 0, down: 0 };
  const check = (r) => {
    if (r.error) throw new Error(r.error.message);
    return r.data;
  };

  /* The practice log: the plan, and the sessions saved since the last sync began. */
  onStep?.("Saving your practice log to your account…");
  const log = readLog();
  /* Tonight's plan: sent when this phone has one; brought down when it hasn't, so a new phone never wipes it. */
  if (log.plan.items.length) {
    check(await sb.from("practice_plans").upsert({ user_id: user.id, booked_min: log.plan.bookedMin, items: log.plan.items, updated_at: new Date().toISOString() }));
  } else {
    const plan = check(await sb.from("practice_plans").select("booked_min, items").maybeSingle());
    if (plan && Array.isArray(plan.items) && plan.items.length) log.plan = { bookedMin: plan.booked_min, items: plan.items };
  }
  for (const s of log.sessions) {
    if (since && s.savedAt < since) continue;
    check(await sb.from("practice_sessions").upsert({ user_id: user.id, ...sessionRow(s, madeAt) }, { onConflict: "user_id,id" }));
    /* Entries are updated in place, and only extra ones removed, so sending a session again unchanged changes nothing
       (a change after a session's window would cost it its XP). */
    const rows = entryRows(s).map((r) => ({ user_id: user.id, ...r }));
    if (rows.length) check(await sb.from("practice_entries").upsert(rows, { onConflict: "user_id,session_id,position" }));
    check(await sb.from("practice_entries").delete().eq("session_id", s.id).gte("position", rows.length));
    out.up++;
  }
  onStep?.("Bringing down sessions from your other devices…");
  const have = new Set(log.sessions.map((s) => s.id));
  const ids = await allRows((a, b) => sb.from("practice_sessions").select("id").order("id").range(a, b));
  const missing = ids.map((r) => r.id).filter((id) => !have.has(id));
  const incoming = [];
  for (const part of chunks(missing, 100)) {
    const rows = check(await sb.from("practice_sessions").select("*").in("id", part));
    const entries = await allRows((a, b) => sb.from("practice_entries").select("*").in("session_id", part).order("session_id").order("position").range(a, b));
    for (const r of rows) incoming.push(sessionFromRows(r, entries.filter((e) => e.session_id === r.id)));
  }
  const planCameDown = !readLog().plan.items.length && log.plan.items.length;
  if (incoming.length || planCameDown) {
    const merged = cleanLog({ ...log, sessions: [...log.sessions, ...incoming] });
    localStorage.setItem(PRACTICE, JSON.stringify(merged));
    out.down += incoming.length + (planCameDown ? 1 : 0);
  }

  /* Jump Lab's results: each sent once (marked "sent" on the phone), never the clip. */
  onStep?.("Saving your Jump Lab results…");
  const { listJumps, saveJump, putJump } = await import("../jump/history.js");
  const jumps = await listJumps();
  for (const j of jumps) {
    /* A lasting id, the same on every device (the phone's own numbering starts at 1 on each phone). */
    if (!j.syncId) j.syncId = crypto.randomUUID();
    if (j.sentTo === user.id && !firstTime) continue;
    check(await sb.from("jump_results").upsert({ user_id: user.id, ...jumpRow(j, madeAt) }, { onConflict: "user_id,id" }));
    j.sentTo = user.id;
    await putJump(j);
    out.up++;
  }
  const known = new Set(jumps.map((j) => String(j.syncId)));
  const remoteIds = await allRows((a, b) => sb.from("jump_results").select("id").order("id").range(a, b));
  const missingJumps = remoteIds.map((r) => r.id).filter((id) => !known.has(id));
  for (const part of chunks(missingJumps, 25)) {
    for (const r of check(await sb.from("jump_results").select("*").in("id", part))) {
      await saveJump({ ...jumpFromRow(r), sentTo: user.id }, null);
      out.down++;
    }
  }

  try {
    localStorage.setItem(SYNC, JSON.stringify({ user: user.id, at: new Date().toISOString(), from: startedAt }));
  } catch {}
  return out;
}

export function lastSync() {
  try {
    return JSON.parse(localStorage.getItem(SYNC) || "null");
  } catch {
    return null;
  }
}
