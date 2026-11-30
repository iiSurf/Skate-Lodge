/* Sync without a button: when this phone is signed in (with two-step sign-in), every save goes to the account a moment
   later, and opening a page brings down anything saved on another device. Quiet: a failure is tried again next time. */

import { getClient } from "./client.js";
import { syncNow } from "./sync.js";

async function readyClient() {
  const sb = await getClient();
  if (!sb) return null;
  const { data } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  return data?.currentLevel === "aal2" ? sb : null;
}

let running = null, again = false;

/* Syncs now (or right after the sync already running). onChanged(summary) is called when something came down. */
export async function autoSync({ onChanged } = {}) {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      const sb = await readyClient();
      if (!sb) return null;
      const r = await syncNow(sb);
      if (r.down > 0) onChanged?.(r);
      return r;
    } catch {
      return null;
    } finally {
      running = null;
      if (again) {
        again = false;
        autoSync({ onChanged });
      }
    }
  })();
  return running;
}

let timer = 0;
export function syncSoon(opts) {
  clearTimeout(timer);
  timer = setTimeout(() => autoSync(opts), 1500);
}

/* Deleting on this phone also deletes from the account, so it doesn't come back on the next sync. */
export async function deleteRemoteSession(id) {
  const sb = await readyClient();
  if (sb) await sb.from("practice_sessions").delete().eq("id", id);
}
export async function deleteRemoteJump(syncId) {
  const sb = await readyClient();
  if (sb && syncId) await sb.from("jump_results").delete().eq("id", syncId);
}

/* Whether this phone is signed in with two-step sign-in, so a "delete everything" button can say what it will delete. */
export async function inAccount() {
  return !!(await readyClient());
}

/* "Delete everything" deletes from the account too, or the next sync would bring it all back. Resolves to false if the
   account couldn't be reached (and then nothing on the phone should be deleted either). */
export async function deleteRemoteAll(kind) {
  const sb = await readyClient();
  if (!sb) return true;
  const { data } = await sb.auth.getUser();
  const uid = data.user?.id;
  if (!uid) return false;
  for (const table of kind === "jumps" ? ["jump_results"] : ["practice_sessions", "practice_plans"]) {
    const { error } = await sb.from(table).delete().eq("user_id", uid);
    if (error) return false;
  }
  return true;
}

/* XP, level and the week, worked out by the database (my_progress). With a session id, that session's breakdown too,
   once it has synced. Resolves to { signedIn: false }, { error: true }, or the database's answer. */
export async function myProgress(sessionId = null) {
  const sb = await readyClient();
  if (!sb) return { signedIn: false };
  const ask = () => sb.rpc("my_progress", sessionId ? { p_session: String(sessionId).slice(0, 80) } : {});
  if (sessionId) await autoSync();
  let { data, error } = await ask();
  /* A sync that was already running when the session was saved can miss it: one more sync, and ask again. */
  if (sessionId && !error && data && !data.session) {
    await autoSync();
    ({ data, error } = await ask());
  }
  return error || !data ? { error: true } : data;
}

/* The skater's own weekly goal ring, 1 to 7 sessions. The database decides which week it starts. */
export async function setWeeklyGoal(n) {
  const sb = await readyClient();
  if (!sb) return null;
  const { data, error } = await sb.rpc("set_weekly_goal", { p_goal: Math.max(1, Math.min(7, Math.round(+n) || 3)) });
  return error ? null : data;
}

/* The signed-in skater's username, for the kiss and cry, or null. */
export async function myName() {
  const sb = await readyClient();
  if (!sb) return null;
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return null;
  const { data } = await sb.from("profiles").select("username, avatar_colour").eq("id", auth.user.id).maybeSingle();
  return data ? { username: data.username, colour: data.avatar_colour || null } : null;
}

/* Whether the server will take a session report at this rink now (checked in there, not yet reported). */
export async function canReport(rinkId) {
  const sb = await readyClient();
  if (!sb || !rinkId) return false;
  const { data, error } = await sb.rpc("can_report", { p_rink: String(rinkId).slice(0, 40) });
  return !error && data === true;
}

/* Sends a session report once the session has reached the account. Resolves to the server's answer, or null. */
export async function reportSession(sessionId, busy, ice) {
  const sb = await readyClient();
  if (!sb) return null;
  await autoSync();
  const { data, error } = await sb.rpc("report_session", { p_session: String(sessionId).slice(0, 80), p_busy: busy, p_ice: ice });
  return error ? null : data;
}

/* The inbox (only what was earned), worked out by the server. null when not signed in with two-step sign-in. */
export async function myInbox() {
  const sb = await readyClient();
  if (!sb) return null;
  const { data, error } = await sb.rpc("my_inbox");
  return error || !data ? null : data;
}
/* Marks as read the items the skater was shown (the server keeps only keys it lists itself). */
export async function markInboxRead(keys) {
  const sb = await readyClient();
  if (!sb) return false;
  const { error } = await sb.rpc("mark_inbox_read", { p_keys: (keys || []).slice(0, 100).map((k) => String(k).slice(0, 80)) });
  return !error;
}

/* Any of the game's own calls (my_badges, my_challenges, set_look, log_off_ice), signed in only. null otherwise. */
export async function gameCall(name, args = {}) {
  const sb = await readyClient();
  if (!sb) return null;
  const { data, error } = await sb.rpc(name, args);
  return error ? { error: true } : data;
}

/* The skater's own profile (username, age, colour, title), or null. */
export async function myProfile() {
  const sb = await readyClient();
  if (!sb) return null;
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return null;
  const { data } = await sb.from("profiles").select("username, age_band, avatar_colour, title").eq("id", auth.user.id).maybeSingle();
  return data || null;
}
