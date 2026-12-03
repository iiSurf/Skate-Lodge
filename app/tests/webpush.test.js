/* Lock-screen alerts (0020_push.sql, server/webpush.js, api/push.js, public/sw.js): the encryption matches the standard's
   own worked example, only push services' addresses are ever called, the token is signed right, and the phone never shows
   anything but the fixed words. */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { encrypt, pushAddressOk, vapidKeys, newVapidKeys, vapidToken, sendPush, fromB64u } from "../server/webpush.js";
import { flush } from "../api/push.js";
import { accountsConfig } from "../api/config.js";

const APPLE = "https://web.push.apple.com/QGuQyavXutnMH6bTMkMHnmx9mxOg9DsMnXz9W3y6dBXAJ3tXNg6cMUM8V_0mJhD7SIMZM6GwBmAhcY3lEnH8";

test("encryption matches RFC 8291's example, byte for byte", () => {
  const plaintext = fromB64u("V2hlbiBJIGdyb3cgdXAsIEkgd2FudCB0byBiZSBhIHdhdGVybWVsb24");
  const out = encrypt(plaintext, "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", "BTBZMqHH6r4Tts7J_aSIgg",
    { local: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw", salt: "DGv6ra1nlYgDCS1FRnbzlw" });
  const header = "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";
  const cipher = "8pfeW0KbunFT06SuDKoJH9Ql87S1QUrdirN6GcG7sFz1y1sqLgVi1VhjVkHsUoEsbI_0LpXMuGvnzQ";
  assert.equal(out.toString("base64url"), Buffer.concat([fromB64u(header), fromB64u(cipher)]).toString("base64url"));
});

test("a new message gets a new salt and key every time", () => {
  const ua = crypto.createECDH("prime256v1");
  ua.generateKeys();
  const p = ua.getPublicKey().toString("base64url"), a = crypto.randomBytes(16).toString("base64url");
  assert.notEqual(encrypt("x", p, a).toString("hex"), encrypt("x", p, a).toString("hex"));
  assert.throws(() => encrypt("x", "short", a));
});

test("only the known push services' https addresses are ever used", () => {
  for (const ok of [APPLE, "https://fcm.googleapis.com/fcm/send/abc123:APA91bHxyz", "https://updates.push.services.mozilla.com/wpush/v2/gAAAAABk",
    "https://wns2-par02p.notify.windows.com/w/?token=BQYAAAB%2b"]) assert.ok(pushAddressOk(ok), ok);
  for (const bad of [
    "http://web.push.apple.com/abcdefghijklmnopqrstuvwxyz",
    "https://web.push.apple.com.example.com/abcdefghijklmnopqrstuvwxyz",
    "https://evil.example.com/web.push.apple.com/abcdefghijklmnop",
    "https://user@web.push.apple.com/abcdefghijklmnopqrstuvwxyz",
    "https://web.push.apple.com:8443/abcdefghijklmnopqrstuvwxyz",
    "https://169.254.169.254/latest/meta-data/iam/abcdef",
    "https://web.push.apple.com/abc def ghijklmnopqrstuvwxyz",
    "https://web.push.apple.com/",
    "https://localhost.notify.windows.com.internal/abcdefghijklmnopqrst",
    null, 42,
  ]) assert.ok(!pushAddressOk(bad), String(bad));
});

test("the database and the server allow the same push services", () => {
  const sql = readFileSync(new URL("../supabase/migrations/0020_push.sql", import.meta.url), "utf8");
  const js = readFileSync(new URL("../server/webpush.js", import.meta.url), "utf8");
  const hosts = (t) => t.match(/\((web\\\.push\\\.apple\\\.com\|[^)]+)\)/)[1];
  assert.equal(hosts(sql), hosts(js));
});

test("the VAPID token is signed by our key, for that push service only, for at most a day", () => {
  const pair = newVapidKeys();
  const keys = vapidKeys({ VAPID_PUBLIC_KEY: pair.publicKey, VAPID_PRIVATE_KEY: pair.privateKey });
  const t = vapidToken(APPLE, keys, 1_800_000_000_000);
  const [h, c, s] = t.split(".");
  const pub = crypto.createPublicKey({ key: { kty: "EC", crv: "P-256", x: fromB64u(pair.publicKey).subarray(1, 33).toString("base64url"), y: fromB64u(pair.publicKey).subarray(33).toString("base64url") }, format: "jwk" });
  assert.ok(crypto.verify("sha256", Buffer.from(`${h}.${c}`), { key: pub, dsaEncoding: "ieee-p1363" }, fromB64u(s)));
  const claims = JSON.parse(fromB64u(c));
  assert.equal(claims.aud, "https://web.push.apple.com");
  assert.ok(claims.exp - 1_800_000_000 <= 86400);
  assert.ok(!/@/.test(claims.sub), "no email address in the token");
  const other = newVapidKeys();
  assert.throws(() => vapidKeys({ VAPID_PUBLIC_KEY: pair.publicKey, VAPID_PRIVATE_KEY: other.privateKey }), /doesn't match/);
  assert.equal(vapidKeys({}), null);
});

const phone = () => {
  const ua = crypto.createECDH("prime256v1");
  ua.generateKeys();
  return { endpoint: APPLE, p256dh: ua.getPublicKey().toString("base64url"), auth: crypto.randomBytes(16).toString("base64url") };
};
const pair = newVapidKeys();
const keys = vapidKeys({ VAPID_PUBLIC_KEY: pair.publicKey, VAPID_PRIVATE_KEY: pair.privateKey });

test("a private key with leading zero bytes still works (1 key in about 256)", () => {
  for (let i = 0; i < 2000; i++) {
    const k = newVapidKeys();
    assert.equal(fromB64u(k.privateKey).length, 32);
  }
  // Found by search, not made up: a key whose first byte is zero, saved without it, still loads.
  let short;
  while (!short) {
    const e = crypto.createECDH("prime256v1");
    e.generateKeys();
    if (e.getPrivateKey().length < 32) short = e;
  }
  const loaded = vapidKeys({ VAPID_PUBLIC_KEY: short.getPublicKey().toString("base64url"), VAPID_PRIVATE_KEY: short.getPrivateKey().toString("base64url") });
  assert.ok(loaded);
});

test("a push says who we are, is encrypted, and reads the push service's answer", async () => {
  let seen;
  const sent = await sendPush(phone(), keys, { transport: async (url, o) => ((seen = { url, ...o }), { status: 201 }) });
  assert.equal(sent, "sent");
  assert.equal(seen.url, APPLE);
  assert.match(seen.headers.authorization, new RegExp(`^vapid t=[^,]+, k=${pair.publicKey}$`));
  assert.equal(seen.headers["content-encoding"], "aes128gcm");
  assert.ok(!seen.body.toString("latin1").includes("kind"), "the words don't travel in the clear");
  assert.equal(await sendPush(phone(), keys, { transport: async () => ({ status: 410 }) }), "gone");
  assert.equal(await sendPush(phone(), keys, { transport: async () => ({ status: 500 }) }), "failed");
  assert.equal(await sendPush(phone(), keys, { transport: async () => { throw new Error("down"); } }), "failed");
  let called = false;
  assert.equal(await sendPush({ ...phone(), endpoint: "https://evil.example.com/abcdefghijklmnopqrstu" }, keys, { transport: async () => ((called = true), { status: 201 }) }), "gone");
  assert.ok(!called, "an address that isn't a push service is never called");
});

test("sending what's due forgets a phone the push service says is gone", async () => {
  const env = { SUPABASE_URL: "https://bxwnpefnmlmvmwglrely.supabase.co", SUPABASE_SECRET_KEY: "sb_secret_test", VAPID_PUBLIC_KEY: pair.publicKey, VAPID_PRIVATE_KEY: pair.privateKey };
  const a = phone(), b = { ...phone(), endpoint: APPLE + "b" };
  const calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, o) => {
    calls.push({ url: String(url), body: o.body });
    return new Response(String(url).endsWith("/push_due") ? JSON.stringify([a, b]) : "", { status: 200 });
  };
  try {
    const r = await flush(env, { transport: async (url) => ({ status: url === b.endpoint ? 410 : 201 }) });
    assert.equal(r.sent, 1);
  } finally {
    globalThis.fetch = real;
  }
  assert.ok(calls.some((c) => c.url.endsWith("/forget_dead_phone") && JSON.parse(c.body).p_endpoint === b.endpoint));
  assert.ok(!calls.some((c) => c.url.endsWith("/forget_dead_phone") && JSON.parse(c.body).p_endpoint === a.endpoint));
  assert.deepEqual(await flush({}), { sent: 0, off: true });
});

test("the phone only ever shows the fixed words", () => {
  const sw = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
  assert.match(sw, /A session you picked changed\. Open Skate Lodge to see it\./);
  assert.ok(!/\.data\b/.test(sw), "the service worker never reads what a push carries");
  assert.ok(!/addEventListener\("fetch"/.test(sw), "the service worker caches nothing");
});

test("the page gets the public push key only when the pair is right", () => {
  const base = { SUPABASE_URL: "https://bxwnpefnmlmvmwglrely.supabase.co", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x" };
  assert.equal(accountsConfig({ ...base, VAPID_PUBLIC_KEY: pair.publicKey, VAPID_PRIVATE_KEY: pair.privateKey }).pushKey, pair.publicKey);
  assert.equal(accountsConfig(base).pushKey, undefined);
  assert.equal(accountsConfig({ ...base, VAPID_PUBLIC_KEY: pair.publicKey, VAPID_PRIVATE_KEY: newVapidKeys().privateKey }).pushKey, undefined);
  assert.ok(!JSON.stringify(accountsConfig({ ...base, VAPID_PUBLIC_KEY: pair.publicKey, VAPID_PRIVATE_KEY: pair.privateKey })).includes(pair.privateKey));
});
