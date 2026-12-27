/* Sending a lock-screen alert to a phone (Web Push), with Node's own crypto and no library.

   - Who we are: a VAPID key pair (RFC 8292). The private half is the server setting VAPID_PRIVATE_KEY, kept in Doppler; the
     public half, VAPID_PUBLIC_KEY, is also given to the page. Each push carries a short signed token for that push service.
   - What we say: encrypted for that one phone (RFC 8291, aes128gcm from RFC 8188), so the push service can't read it. The
     words are fixed anyway (the owner, 2026-12-02): the phone shows "A session you picked changed." and nothing else.
   - Where it goes: only https addresses on the known push services, checked here as in the database (0020), and the name
     must resolve to public addresses only (server/fetcher.js's guardedLookup), so a push address can never make this
     server call somewhere else.

   The network part (transport) is passed in so the tests can check the rules without the internet. */

import crypto from "node:crypto";
import https from "node:https";
import { checkUrl } from "./net.js";
import { guardedLookup } from "./fetcher.js";

export const b64u = (buf) => Buffer.from(buf).toString("base64url");
export const fromB64u = (s) => Buffer.from(String(s), "base64url");
/* Node gives a private key without its leading zero bytes (about 1 key in 256 is shorter): always 32 bytes here. */
const pad32 = (b) => (b.length >= 32 ? b : Buffer.concat([Buffer.alloc(32 - b.length), b]));

/* The same rule as public.push_address_ok in 0020_push.sql. */
const PUSH_HOST = /^https:\/\/(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]{1,40}\.notify\.windows\.com)\/[A-Za-z0-9_./:%=+~?-]+$/;
export function pushAddressOk(endpoint) {
  if (typeof endpoint !== "string" || endpoint.length < 30 || endpoint.length > 600 || !PUSH_HOST.test(endpoint)) return false;
  try {
    checkUrl(endpoint);
    return true;
  } catch {
    return false;
  }
}

/* The server's VAPID keys from its settings, checked to be a real P-256 pair. Null when they aren't set. */
export function vapidKeys(env = process.env) {
  const pub = env.VAPID_PUBLIC_KEY, priv = env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return null;
  const p = fromB64u(pub), raw = fromB64u(priv), d = raw.length >= 1 && raw.length <= 32 ? pad32(raw) : raw;
  if (p.length !== 65 || p[0] !== 4 || d.length !== 32) throw new Error("The VAPID keys aren't the right shape.");
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.setPrivateKey(d);
  if (!ecdh.getPublicKey().equals(p)) throw new Error("The VAPID public key doesn't match the private key.");
  const key = crypto.createPrivateKey({ key: { kty: "EC", crv: "P-256", x: b64u(p.subarray(1, 33)), y: b64u(p.subarray(33)), d: b64u(d) }, format: "jwk" });
  return { publicKey: pub, key };
}

/* A new key pair, for tools/vapid-keys.mjs. */
export function newVapidKeys() {
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  return { publicKey: b64u(ecdh.getPublicKey()), privateKey: b64u(pad32(ecdh.getPrivateKey())) };
}

/* The signed token for one push service (RFC 8292): who it's for, for 12 hours, and how to reach us. */
export function vapidToken(endpoint, keys, now = Date.now()) {
  const header = b64u(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const claims = b64u(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: "https://skate-lodge.vercel.app" }));
  const sig = crypto.sign("sha256", Buffer.from(`${header}.${claims}`), { key: keys.key, dsaEncoding: "ieee-p1363" });
  return `${header}.${claims}.${b64u(sig)}`;
}

const hkdf = (salt, ikm, info, len) => Buffer.from(crypto.hkdfSync("sha256", ikm, salt, info, len));

/* Encrypts a message for one phone (RFC 8291). `local` (our one-time key pair) and `salt` are only passed in by the tests,
   to check against the RFC's own example; otherwise both are new for every message. */
export function encrypt(plaintext, p256dh, authSecret, { local, salt } = {}) {
  const uaPublic = fromB64u(p256dh), auth = fromB64u(authSecret);
  if (uaPublic.length !== 65 || uaPublic[0] !== 4 || auth.length !== 16) throw new Error("The phone's keys aren't the right shape.");
  const ecdh = crypto.createECDH("prime256v1");
  if (local) ecdh.setPrivateKey(fromB64u(local));
  else ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const secret = ecdh.computeSecret(uaPublic);
  const s = salt ? fromB64u(salt) : crypto.randomBytes(16);
  const ikm = hkdf(auth, secret, Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic]), 32);
  const cek = hkdf(s, ikm, Buffer.from("Content-Encoding: aes128gcm\0"), 16);
  const nonce = hkdf(s, ikm, Buffer.from("Content-Encoding: nonce\0"), 12);
  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const body = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(plaintext), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096);
  return Buffer.concat([s, rs, Buffer.from([asPublic.length]), asPublic, body]);
}

/* The real network: one POST, no redirects, nothing read back but the status. */
export function httpsPost(url, { headers, body, signal }) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method: "POST", headers, lookup: guardedLookup, signal, agent: false }, (res) => {
      res.resume();
      resolve({ status: res.statusCode });
    });
    req.on("error", reject);
    req.end(body);
  });
}

/* The fixed message. The service worker shows its own fixed words whatever arrives; this only says what kind of alert. */
export const MESSAGE = JSON.stringify({ kind: "ice" });

/* A new message (0054_messages.sql): the kind, and nothing else. Never the words, the name or the chat. */
export const NEW_MESSAGE = JSON.stringify({ kind: "message" });
/* The same, for someone it names with an @ (0096). A phone on an older version shows it as a new message. */
export const MENTION = JSON.stringify({ kind: "message", at: true });
/* A reminder on a club's calendar (0060_club_life.sql): the kind only, never the date, the club or what it is. */
export const CLUB_DATE = JSON.stringify({ kind: "clubdate" });

/* Full blades (0030_sharpen_push.sql): the kind, and the minutes on them as a whole number. Nothing else. */
export const sharpenMessage = (minutes) => JSON.stringify({ kind: "sharpen", minutes: Math.max(0, Math.min(100000, Math.round(Number(minutes) || 0))) });

/* Sends one push. Returns "sent", "gone" (the push service says this address is over, or the phone's saved key is not one
   anything can be sent to: forget it) or "failed". */
export async function sendPush(phone, keys, { transport = httpsPost, timeoutMs = 5000, message = MESSAGE, urgent = false } = {}) {
  if (!pushAddressOk(phone.endpoint)) return "gone";
  /* The database checks only the key's spelling (0020): 87 letters that are not a point on the curve can never be
     encrypted to, so the phone would be claimed and fail on every flush. It is forgotten like a gone one (sweep, 2026-12-13). */
  let body;
  try {
    body = encrypt(message, phone.p256dh, phone.auth);
  } catch {
    return "gone";
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await transport(phone.endpoint, {
      headers: {
        authorization: `vapid t=${vapidToken(phone.endpoint, keys)}, k=${keys.publicKey}`,
        "content-encoding": "aes128gcm",
        "content-type": "application/octet-stream",
        "content-length": String(body.length),
        /* A message wakes a sleeping phone, and waits three days for one that's switched off (the owner, 2026-12-26). */
        ttl: urgent ? "259200" : "86400",
        urgency: urgent ? "high" : "normal",
      },
      body,
      signal: controller.signal,
    });
    if (res.status === 404 || res.status === 410) return "gone";
    return res.status >= 200 && res.status < 300 ? "sent" : "failed";
  } catch {
    return "failed";
  } finally {
    clearTimeout(timer);
  }
}
