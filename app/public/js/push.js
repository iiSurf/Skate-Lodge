/* Lock-screen alerts on this phone (0020_push.sql, server/webpush.js). The page only asks the phone for permission from a
   tap, saves or forgets this phone's own push address through the database, and rings /api/push after a change goes live.
   What is sent, to whom, and the words are decided on the server. */

import { getClient } from "./account/client.js";

/* "yes", "home-screen" (an iPhone in the browser: add it to the Home Screen first) or "no". */
export function pushSupport() {
  const ok = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (ok) return "yes";
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone = navigator.standalone === true || window.matchMedia("(display-mode: standalone)").matches;
  return iphone && !standalone ? "home-screen" : "no";
}

async function pushKey() {
  try {
    const c = await (await fetch("/api/config")).json();
    return typeof c.pushKey === "string" && /^[A-Za-z0-9_-]{87}$/.test(c.pushKey) ? c.pushKey : null;
  } catch {
    return null;
  }
}

const unpad = (s) => String(s || "").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

/* The phone's push calls can hang without ever answering (seen on the iOS Simulator, 2026-12-02: getSubscription()
   never returned). Every one gets a time limit, so the Account card still shows and signing out never waits on it. */
const SLOW = "slow";
export function inTime(promise, ms = 8000) {
  let timer;
  const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error(SLOW)), ms); });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}
const STUCK = "This device didn't finish setting up alerts. Try again in a minute. If it keeps happening, restart it.";

async function subscription() {
  const reg = await inTime(navigator.serviceWorker.getRegistration("/"));
  return reg ? inTime(reg.pushManager.getSubscription()) : null;
}

/* The server key a subscription was made with. New keys (tools/vapid-keys.mjs --replace) mean the phone must subscribe again. */
function madeWith(sub) {
  const k = sub && sub.options && sub.options.applicationServerKey;
  return k ? unpad(btoa(String.fromCharCode(...new Uint8Array(k)))) : null;
}

/* { on: switch on server-side, saved: this phone is saved for me, key: alerts set up on this server } */
export async function pushState() {
  const sb = await getClient();
  const key = await pushKey();
  if (!sb || !key || pushSupport() !== "yes") return { on: false, saved: false, key: Boolean(key) };
  const sub = await subscription().catch(() => null);
  if (!sub) {
    const { data } = await sb.rpc("phone_saved", { p_endpoint: "" });
    return { on: Boolean(data && data.on), saved: false, key: true };
  }
  const { data, error } = await sb.rpc("phone_saved", { p_endpoint: sub.endpoint });
  if (error || !data) return { on: false, saved: false, key: true };
  /* Made with keys the server no longer uses: it can't reach this phone, so the switch shows off until it's turned on again. */
  const current = madeWith(sub) === null || madeWith(sub) === key;
  return { on: data.on === true, saved: data.saved === true && current, key: true };
}

/* Called from the switch's tap: the phone asks for permission here, never on its own. */
export async function turnOn() {
  const sb = await getClient();
  const key = await pushKey();
  if (!sb || !key) return { ok: false, why: "Lock screen alerts aren't set up on this site yet." };
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return { ok: false, why: "Alerts aren't allowed here. On a phone, you can allow them in Settings, under Notifications; on a computer, in your browser's settings for this site." };
  let sub, reg;
  try {
    reg = await inTime(navigator.serviceWorker.register("/sw.js", { scope: "/" }));
    await inTime(navigator.serviceWorker.ready);
    sub = await inTime(reg.pushManager.getSubscription());
    if (sub && madeWith(sub) !== null && madeWith(sub) !== key) {
      await sb.rpc("forget_phone", { p_endpoint: sub.endpoint });
      await inTime(sub.unsubscribe()).catch(() => {});
      sub = null;
    }
    /* An address the account doesn't have may be one the push service said is gone, which the browser still hands back: it was
       saved again, said On, and no alert ever came (2026-12-26). A fresh one instead. */
    if (sub) {
      const { data } = await sb.rpc("phone_saved", { p_endpoint: sub.endpoint });
      if (data && data.saved === false) {
        await inTime(sub.unsubscribe()).catch(() => {});
        sub = null;
      }
    }
    if (!sub) sub = await inTime(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }), 15000);
  } catch (err) {
    if (err && err.message === SLOW) return { ok: false, why: STUCK };
    throw err;
  }
  const saved = await savePhone(sb, sub);
  if (!saved.ok) {
    if (saved.refused) await inTime(sub.unsubscribe()).catch(() => {});
    return { ok: false, why: saved.why };
  }
  await forgetRenewal().catch(() => {});
  return { ok: true };
}

/* This phone's push address saved for the signed-in account: the one way in, for turning alerts on and for a renewed
   address (second look, 2026-12-05). The database checks the address and the switch (0020_push.sql save_phone). */
async function savePhone(sb, sub) {
  const j = sub.toJSON();
  const { data, error } = await sb.rpc("save_phone", { p_endpoint: sub.endpoint, p_p256dh: unpad(j.keys && j.keys.p256dh), p_auth: unpad(j.keys && j.keys.auth) });
  if (error || !data) return { ok: false, why: "That didn't save. Try again in a minute." };
  if (!data.ok) return { ok: false, refused: true, why: data.why || "That didn't save." };
  return { ok: true };
}

/* ---------- a push address the browser renewed (sw.js, pushsubscriptionchange) ----------
   The worker can't sign in, so it only notes the change on this phone, with the old address. A page that can sign in
   then saves the new address, only if the old one was saved for this account, and forgets the old one. Without the old
   address it can't tell whether alerts were on, so nothing is saved and the You page asks to turn them on again
   (second look, 2026-12-05). */
export const RENEWED = "push-renewed-v1"; // the same name as in sw.js and frame.js
const NOTE = "/push-renewed";
async function readRenewal() {
  if (!globalThis.caches || !(await caches.has(RENEWED))) return null;
  const r = await (await caches.open(RENEWED)).match(NOTE);
  return r ? r.json() : null;
}
async function forgetRenewal() {
  if (globalThis.caches) await caches.delete(RENEWED);
}

/* "none" (nothing renewed), "later" (not signed in here, or no signal: the note stays), "renewed", "ask" (alerts may
   have stopped: the You page says to turn them on again) or "dropped" (the old address wasn't this account's). */
export async function renewAlerts({
  client = getClient, note = readRenewal, done = forgetRenewal, key = pushKey,
  current = async () => {
    const sub = await subscription();
    if (sub || globalThis.Notification?.permission !== "granted") return sub;
    /* The browser gave no new address: make one with the server's key. Permission was given before, so nothing is asked. */
    const k = await key();
    const reg = k ? await inTime(navigator.serviceWorker.getRegistration("/")) : null;
    return reg ? inTime(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k }), 15000) : null;
  },
} = {}) {
  let n;
  try {
    n = await note();
  } catch {
    return "none";
  }
  if (!n || typeof n !== "object") return "none";
  const old = typeof n.old === "string" && n.old.length <= 1000 ? n.old : null;
  if (!old) return "ask";
  try {
    const sb = await client();
    if (!sb) return "later";
    const { data: s } = await sb.auth.getSession();
    if (!s || !s.session) return "later";
    const { data, error } = await sb.rpc("phone_saved", { p_endpoint: old });
    if (error || !data) return "later";
    if (data.saved !== true) {
      await done();
      return "dropped";
    }
    const sub = await current();
    if (!sub) return "ask";
    if (sub.endpoint !== old) {
      const saved = await savePhone(sb, sub);
      if (!saved.ok) return saved.refused ? "ask" : "later";
      await Promise.resolve(sb.rpc("forget_phone", { p_endpoint: old })).catch(() => null);
    }
    await done();
    return "renewed";
  } catch {
    return "later";
  }
}

/* Off is only "off" when the phone really let go: a push call that hung, or an unsubscribe that failed, said "Off for this
   phone" while alerts kept coming, and the phone's address stayed saved (bug hunt, 2026-12-04). The server is told to
   forget the phone either way; the phone letting go is what stops the alerts. Its helpers can be swapped in a test. */
const STUCK_OFF = "This device didn't finish turning alerts off. Try again in a minute. If it keeps happening, restart it.";
export async function turnOff({ client = getClient, current = () => ("serviceWorker" in navigator ? subscription() : null) } = {}) {
  const sb = await client();
  let sub = null;
  try {
    sub = await current();
  } catch {
    return { ok: false, why: STUCK_OFF };
  }
  if (sub) {
    if (sb) await Promise.resolve(sb.rpc("forget_phone", { p_endpoint: sub.endpoint })).catch(() => null);
    const gone = await inTime(sub.unsubscribe()).catch(() => false);
    if (gone === false) return { ok: false, why: STUCK_OFF };
  }
  /* A renewal the page hadn't saved yet: the old address is still kept for this account, so it goes too (the separate
     review, 2026-12-05). */
  const note = await readRenewal().catch(() => null);
  if (sb && note?.old) await Promise.resolve(sb.rpc("forget_phone", { p_endpoint: String(note.old) })).catch(() => null);
  await forgetRenewal().catch(() => {});
  return { ok: true };
}

/* Before signing out everywhere: every phone of this account forgotten, and this one unsubscribed. */
export async function forgetEverywhere() {
  try {
    const sb = await getClient();
    if (sb) await sb.rpc("forget_all_phones");
    const sub = "serviceWorker" in navigator ? await subscription() : null;
    if (sub) await inTime(sub.unsubscribe());
  } catch {
    /* Signing out goes ahead regardless. */
  }
}

/* After a new password signs every other device out: their phones are forgotten, and this one is kept if it was on. */
export async function keepOnlyThisPhone() {
  try {
    const sb = await getClient();
    if (!sb) return;
    const sub = "serviceWorker" in navigator ? await subscription() : null;
    const { data } = sub ? await sb.rpc("phone_saved", { p_endpoint: sub.endpoint }) : { data: null };
    await sb.rpc("forget_all_phones");
    if (sub && data && data.saved) {
      const j = sub.toJSON();
      await sb.rpc("save_phone", { p_endpoint: sub.endpoint, p_p256dh: unpad(j.keys && j.keys.p256dh), p_auth: unpad(j.keys && j.keys.auth) });
    }
  } catch {
    /* The password is saved regardless. */
  }
}

/* After a change goes live: ask the server to send what's due. Says nothing, waits for nothing, and fails quietly. */
/* Told to wait (another ring went under 5 seconds ago), it rings once more after the gap the server names, at most 10
   seconds, while the page is open (the separate review, 2026-12-04: the server used to wait itself). */
export async function ringPush({ client = getClient, post = (...a) => fetch(...a), again = true, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  try {
    const sb = await client();
    if (!sb) return;
    const { data } = await sb.auth.getSession();
    const token = data.session && data.session.access_token;
    if (!token) return;
    const r = await post("/api/push", { method: "POST", headers: { authorization: `Bearer ${token}` }, keepalive: true });
    const gap = r.ok ? Number((await r.json().catch(() => ({}))).again) : NaN;
    if (again && Number.isFinite(gap) && gap > 0) {
      await wait(Math.min(gap, 10000));
      await ringPush({ client, post, again: false, wait });
    }
  } catch {
    /* Nothing to say: the bell still has it. */
  }
}
