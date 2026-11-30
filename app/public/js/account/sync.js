/* Sync: the practice log and Jump Lab's results, both ways, between this phone and the account.

   An allowlist (SECURITY.md, BUILD.md phase 3): only the fields named in toRows below are ever sent. Clips, skeleton points,
   milestone pictures and anything else stay on the phone: the code here never reads the clip store, and a test checks
   that nothing outside the allowlist is sent. What was logged before the account was made moves in marked
   "before_account", and earns nothing (Decided). */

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

/* A Jump Lab record as a row: what it was, how it went, when, where, and the measurements as numbers. Never the clip,
   and never the body points. */
export function jumpRow(j, accountMadeAt) {
  const m = j.measured || {};
  return {
    id: String(j.syncId || j.id).slice(0, 80), jump: j.jump, level: j.level, tried: j.tried, outcome: j.outcome,
    note: text(j.note, 200), filmed_at: j.when ? new Date(j.when).toISOString() : null,
    rink_id: j.rink ? text(j.rink.id, 40) : null, rink_name: j.rink ? text(j.rink.name, 80) : null,
    fps: num(m.fps, 1, 240), rough: m.rough ?? null, turns: num(m.turns, 0, 8), turns_low: num(m.turnsLow, 0, 9), turns_high: num(m.turnsHigh, 0, 9),
    clear: m.clear ?? null, share: num(m.share, 0, 1), ms_per_frame: num(m.msPerFrame, 0, 100000) == null ? null : Math.round(m.msPerFrame),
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
    points: null, hasClip: false, fromAccount: true,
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

/* Pushes everything on this phone up, then brings down anything only the account has. Resolves to a short summary. */
export async function syncNow(sb, { onStep } = {}) {
  const { data: auth } = await sb.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Not signed in.");
  const { data: profile } = await sb.from("profiles").select("created_at").eq("id", user.id).single();
  const madeAt = profile?.created_at || user.created_at;
  const out = { up: 0, down: 0 };

  /* The practice log. */
  onStep?.("Saving your practice log to your account…");
  const log = readLog();
  const check = (r) => {
    if (r.error) throw new Error(r.error.message);
    return r.data;
  };
  check(await sb.from("practice_plans").upsert({ user_id: user.id, booked_min: log.plan.bookedMin, items: log.plan.items, updated_at: new Date().toISOString() }));
  for (const s of log.sessions) {
    check(await sb.from("practice_sessions").upsert({ user_id: user.id, ...sessionRow(s, madeAt) }, { onConflict: "user_id,id" }));
    check(await sb.from("practice_entries").delete().eq("session_id", s.id));
    const rows = entryRows(s).map((r) => ({ user_id: user.id, ...r }));
    if (rows.length) check(await sb.from("practice_entries").insert(rows));
    out.up++;
  }
  onStep?.("Bringing down sessions from your other devices…");
  const sessions = check(await sb.from("practice_sessions").select("*"));
  const entries = check(await sb.from("practice_entries").select("*"));
  const have = new Set(log.sessions.map((s) => s.id));
  const incoming = sessions.filter((r) => !have.has(r.id)).map((r) => sessionFromRows(r, entries.filter((e) => e.session_id === r.id)));
  if (incoming.length) {
    const merged = cleanLog({ ...log, sessions: [...log.sessions, ...incoming] });
    localStorage.setItem(PRACTICE, JSON.stringify(merged));
    out.down += incoming.length;
  }

  /* Jump Lab's results (numbers only). */
  onStep?.("Saving your Jump Lab results…");
  const { listJumps, saveJump } = await import("../jump/history.js");
  const jumps = await listJumps();
  for (const j of jumps) {
    check(await sb.from("jump_results").upsert({ user_id: user.id, ...jumpRow(j, madeAt) }, { onConflict: "user_id,id" }));
    out.up++;
  }
  const remote = check(await sb.from("jump_results").select("*"));
  const known = new Set(jumps.map((j) => String(j.syncId || j.id)));
  for (const r of remote) {
    if (known.has(r.id)) continue;
    await saveJump(jumpFromRow(r), null);
    out.down++;
  }

  try {
    localStorage.setItem(SYNC, JSON.stringify({ user: user.id, at: new Date().toISOString() }));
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
