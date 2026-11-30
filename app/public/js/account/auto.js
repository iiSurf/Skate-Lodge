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
