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

async function subscription() {
  const reg = await navigator.serviceWorker.getRegistration("/");
  return reg ? reg.pushManager.getSubscription() : null;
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
  return { on: data.on === true, saved: data.saved === true, key: true };
}

/* Called from the switch's tap: the phone asks for permission here, never on its own. */
export async function turnOn() {
  const sb = await getClient();
  const key = await pushKey();
  if (!sb || !key) return { ok: false, why: "Lock-screen alerts aren't set up on this site yet." };
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return { ok: false, why: "The phone said no to alerts. You can allow them in the phone's Settings, under Notifications." };
  const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const j = sub.toJSON();
  const { data, error } = await sb.rpc("save_phone", { p_endpoint: sub.endpoint, p_p256dh: unpad(j.keys && j.keys.p256dh), p_auth: unpad(j.keys && j.keys.auth) });
  if (error || !data) return { ok: false, why: "That didn't save. Try again in a minute." };
  if (!data.ok) {
    await sub.unsubscribe().catch(() => {});
    return { ok: false, why: data.why || "That didn't save." };
  }
  return { ok: true };
}

export async function turnOff() {
  const sb = await getClient();
  const sub = await subscription().catch(() => null);
  if (sub) {
    if (sb) await sb.rpc("forget_phone", { p_endpoint: sub.endpoint });
    await sub.unsubscribe().catch(() => {});
  }
  return { ok: true };
}

/* After a change goes live: ask the server to send what's due. Says nothing, waits for nothing, and fails quietly. */
export async function ringPush() {
  try {
    const sb = await getClient();
    if (!sb) return;
    const { data } = await sb.auth.getSession();
    const token = data.session && data.session.access_token;
    if (!token) return;
    fetch("/api/push", { method: "POST", headers: { authorization: `Bearer ${token}` }, keepalive: true }).catch(() => {});
  } catch {
    /* Nothing to say: the bell still has it. */
  }
}
