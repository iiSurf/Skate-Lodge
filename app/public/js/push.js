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
const STUCK = "This phone didn't finish setting up alerts. Try again in a minute. If it keeps happening, restart the phone.";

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
  if (!sb || !key) return { ok: false, why: "Lock-screen alerts aren't set up on this site yet." };
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return { ok: false, why: "The phone said no to alerts. You can allow them in the phone's Settings, under Notifications." };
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
    if (!sub) sub = await inTime(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }), 15000);
  } catch (err) {
    if (err && err.message === SLOW) return { ok: false, why: STUCK };
    throw err;
  }
  const j = sub.toJSON();
  const { data, error } = await sb.rpc("save_phone", { p_endpoint: sub.endpoint, p_p256dh: unpad(j.keys && j.keys.p256dh), p_auth: unpad(j.keys && j.keys.auth) });
  if (error || !data) return { ok: false, why: "That didn't save. Try again in a minute." };
  if (!data.ok) {
    await inTime(sub.unsubscribe()).catch(() => {});
    return { ok: false, why: data.why || "That didn't save." };
  }
  return { ok: true };
}

/* Off is only "off" when the phone really let go: a push call that hung, or an unsubscribe that failed, said "Off for this
   phone" while alerts kept coming, and the phone's address stayed saved (bug hunt, 2026-12-04). The server is told to
   forget the phone either way; the phone letting go is what stops the alerts. Its helpers can be swapped in a test. */
const STUCK_OFF = "This phone didn't finish turning alerts off. Try again in a minute. If it keeps happening, restart the phone.";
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
