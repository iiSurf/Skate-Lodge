/* Sync without a button: when this phone is signed in (with two-step sign-in), every save goes to the account a moment
   later, and opening a page brings down anything saved on another device. Quiet: a failure is tried again at the next
   chance (the owner, 2026-12-03): on any page, when the signal comes back, and when the app comes back on screen, while
   something is waiting (waiting.js, frame.js). */

import { getClient } from "./client.js";
import { syncNow, whenIdle, lastSync, pushAllowed, noSignal, refusedBefore } from "./sync.js";
import { noteChange, noteTry, stopTrying, somethingWaiting, readWaiting } from "./waiting.js";
import { storedSession } from "../frame/cloud.js";

async function readyClient() {
  const sb = await getClient();
  if (!sb) return null;
  const { data } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  return data?.currentLevel === "aal2" ? sb : null;
}

/* Who is signed in on this phone, without the network (frame/cloud.js reads the session the Supabase library keeps).
   With no signal the client can't be made, and that must not look like "no account here". */
export function signedInAs() {
  return storedSession()?.user || null;
}
const signedInHere = () => Boolean(signedInAs());

/* What autoSync uses to reach the account; tests stand in for these. */
export const reach = { readyClient, syncNow, signedInHere };

const TRIED = "skatelodge.waiting.tried"; // in sessionStorage: when this tab last tried
const EVERY = 20000;

let running = null, queued = null, listener = null;

async function once() {
  try {
    try {
      sessionStorage.setItem(TRIED, String(Date.now()));
    } catch {}
    let sb = null;
    try {
      sb = await reach.readyClient();
    } catch {
      /* couldn't reach it: as below */
    }
    if (!sb) {
      /* No account on this phone: nothing to send, so pages stop trying. Signed in but no signal: keep waiting. */
      if (!reach.signedInHere()) stopTrying();
      else noteTry("signal");
      return null;
    }
    let r;
    try {
      r = await reach.syncNow(sb);
    } catch (err) {
      /* The account was reached, and the sync stopped: the cloud says so instead of blaming signal. When it was the
         signal that went, after the page had opened, it says that (sweep 3, 2026-12-23). */
      noteTry(noSignal(err) ? "signal" : "account");
      /* What did come down before it stopped is shown. */
      if (err?.came > 0) listener?.({ down: err.came });
      return null;
    }
    /* The skater hasn't said yes to moving this phone's data into this account: only the You page can ask. */
    if (r?.ask) stopTrying();
    else if (r?.down > 0) listener?.(r);
    /* A session in a pair of skates went up: if it filled the blades, the lock-screen alert goes now (0030). */
    if (r?.skated) import("../push.js").then((m) => m.ringPush()).catch(() => {});
    return r;
  } catch {
    return null;
  }
}

/* Syncs now, or right after the sync already running. Everyone who asks while one runs gets the next one's answer, so a
   change made during a sync is never reported as sent by it. onChanged(summary) is called when something came down; the
   page's last one is kept, so a sync started from elsewhere (frame.js) still updates the page. */
export function autoSync({ onChanged } = {}) {
  if (onChanged) listener = onChanged;
  if (running) {
    queued ||= running.then(() => {
      queued = null;
      return autoSync();
    });
    return queued;
  }
  running = once().finally(() => {
    running = null;
  });
  return running;
}

/* A save on this phone: it waits until the account has it, and a sync starts a moment later. Resolves to true once
   the account has it and nothing newer is waiting, so the page can say "Saved to your account" (the owner, 2026-12-03).
   Not when the account wouldn't take it: anything refused that wasn't already refused when this was saved counts as this
   save. What was refused before it doesn't, or no later save would ever be "Saved" (sweep 3, 2026-12-23). */
let timer = 0;
let told = [];
export function syncSoon(opts) {
  noteChange();
  clearTimeout(timer);
  const before = refusedBefore();
  return new Promise((resolve) => {
    told.push((r, sent) => resolve(sent && !(r.refused || []).some((k) => !before.has(k))));
    timer = setTimeout(async () => {
      const waitingOn = told;
      told = [];
      const r = await autoSync(opts);
      const w = readWaiting(), sent = Boolean(r && !r.ask) && (!w.at || w.why === "account");
      for (const tell of waitingOn) tell(r, sent);
    }, 1500);
  });
}

/* Sends what's waiting, from any page (frame.js). Not more than every 20 seconds, except when the signal has just come
   back or the skater asks (force): then what the account wouldn't take is tried too. Nothing at all when nothing is
   waiting. */
export async function sendWaiting({ force = false, now = Date.now() } = {}) {
  if (force ? !readWaiting().at : !somethingWaiting()) return null;
  if (!force) {
    let last = 0;
    try {
      last = Number(sessionStorage.getItem(TRIED)) || 0;
    } catch {}
    if (now - last < EVERY) return null;
  }
  return autoSync();
}

/* Deleting on this phone also deletes from the account, so the next sync doesn't bring it back. The deletion waits on
   the phone until that account has it (waiting.js), and only for the account signed in when it was made: one made while
   signed out, or by someone else signed in on this phone, never reaches the account last synced here (the separate
   review, 2026-12-03). */
const forget = (what) => {
  noteChange({ ...what, user: signedInAs() });
  syncSoon();
};
export const forgetSession = (id) => forget({ session: id == null ? null : String(id) });
export const forgetJump = (syncId) => forget({ jump: syncId == null ? null : String(syncId) });
export const forgetPlan = () => forget({ plan: true });
export const forgetProgram = (id) => forget({ program: id == null ? null : String(id) });
/* A journal page: its id is the program's id and the day (journal/model.js). */
export const forgetPage = (id) => forget({ page: id == null ? null : String(id) });

/* Whether this phone is signed in with two-step sign-in, so a "delete everything" button can say what it will delete. */
export async function inAccount() {
  return !!(await readyClient());
}

/* "Delete everything" deletes from the account too, or the next sync would bring it all back. Resolves to false if the
   account couldn't be reached (and then nothing on the phone should be deleted either).
   It waits for any sync running on the page, and no sync starts until it's done: a sync running at the time put back
   what it was bringing down, or sent again what it had read, after "Deleted." (bug hunt, 2026-12-04). local, if given,
   is the page's own removal from the phone, done before any sync can start again; whenever this resolves to true, it
   has been done, and when false, it hasn't. */
export async function deleteRemoteAll(kind, local = null) {
  const sb = await readyClient();
  if (!sb) {
    /* Not signed in, or the sign-in isn't finished (no code yet), with signal: only the phone has it. Signed in with the
       code but the account can't be reached: wait, or the next sync would bring it all back (the separate review,
       2026-12-03). That second case used to delete on the phone alone when the page had made its client earlier, with
       signal, and the sign-in's access had run out since (bug hunt, 2026-12-04). */
    const here = storedSession();
    if (here?.ready) return false;
    const onlyHere = !here || Boolean(await getClient());
    if (onlyHere && local) await local();
    return onlyHere;
  }
  return whenIdle(async () => {
    const { data } = await sb.auth.getUser();
    const uid = data.user?.id;
    if (!uid) return false;
    for (const table of kind === "jumps" ? ["jump_results"] : ["practice_sessions", "practice_plans"]) {
      const { error } = await sb.from(table).delete().eq("user_id", uid);
      if (error) return false;
    }
    if (local) await local();
    return true;
  });
}

/* XP, level and the week, worked out by the database (my_progress). With a session id, that session's breakdown too,
   once it has synced. Resolves to { signedIn: false }, { error: true }, or the database's answer. */
export async function myProgress(sessionId = null) {
  const sb = await readyClient();
  /* Signed in with the code on this phone, and the account can't be reached: the kiss and cry says the XP shows when
     back online, not "Sign in to earn XP" (bug hunt, 2026-12-04). */
  if (!sb) return storedSession()?.ready ? { error: true } : { signedIn: false };
  const ask = () => sb.rpc("my_progress", sessionId ? { p_session: String(sessionId).slice(0, 80) } : {});
  if (sessionId) await autoSync();
  let { data, error } = await ask();
  /* A sync that was already running when the session was saved can miss it: one more sync, and ask again. */
  if (sessionId && !error && data && !data.session) {
    await autoSync();
    ({ data, error } = await ask());
    /* Still missing, on a phone whose log is already in this account: tonight's session didn't get there (the signal
       dropped, or the account didn't take it). That isn't "this phone's log isn't in your account yet. Move it in"
       (bug hunt, 2026-12-04). */
    if (!error && data && !data.session && pushAllowed(lastSync(), signedInAs())) return { error: true };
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

/* The signed-in skater's own XP for a season (0041's my_season): { before, gained, rings }, or null signed out, offline
   or on a database without it. Days as "YYYY-MM-DD". */
export async function mySeason(from, to) {
  const day = /^\d{4}-\d{2}-\d{2}$/;
  if (!day.test(from) || !day.test(to)) return null;
  const sb = await readyClient();
  if (!sb) return null;
  const { data, error } = await sb.rpc("my_season", { p_from: from, p_to: to });
  if (error || !data) return null;
  const n = (v) => (Number.isFinite(+v) && +v >= 0 ? Math.floor(+v) : 0);
  return { before: n(data.before), gained: n(data.gained), rings: (Array.isArray(data.rings) ? data.rings : []).filter((w) => typeof w === "string" && day.test(w)) };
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

/* Why a signed-in account's own pages won't open when the signal isn't the reason: "none" (no username chosen yet),
   "paused" (the owner paused it after a report), or null (it's fine, or it can't be told). The database refuses both
   (account_ready), and the pages took the refusal for no signal (bug hunt, 2026-12-04). A paused account can still read
   its own profile row. */
export async function accountBlock() {
  const sb = await readyClient();
  if (!sb) return null;
  const { data: s } = await sb.auth.getSession();
  const uid = s?.session?.user?.id;
  if (!uid) return null;
  const { data, error } = await sb.from("profiles").select("closed_at").eq("id", uid).maybeSingle();
  if (error) return null;
  return !data ? "none" : data.closed_at ? "paused" : null;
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
