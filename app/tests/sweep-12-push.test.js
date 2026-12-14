/* Sweep 12: one flush against the function's time limit, and a tap on an alert. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { flush } from "../api/push.js";
import { newVapidKeys } from "../server/webpush.js";

const pair = newVapidKeys();
const env = { SUPABASE_URL: "https://bxwnpefnmlmvmwglrely.supabase.co", SUPABASE_SECRET_KEY: "sb_secret_test", VAPID_PUBLIC_KEY: pair.publicKey, VAPID_PRIVATE_KEY: pair.privateKey };
const phone = (i) => ({ endpoint: `https://web.push.apple.com/QGuQyavXutnMH6bTMkMHnmx9mxOg9Ds${i}`, p256dh: "B" + "A".repeat(86), auth: "Q".repeat(22) });

test("BUG: one flush of the most the database can hand it can run far past the function's 30 seconds", async () => {
  /* push_due claims 100 alerts (up to 100 skaters x 5 phones) and push_due_sharpen another 100 skaters x 5 phones. */
  const ice = Array.from({ length: 500 }, (_, i) => phone(i));
  const sharp = Array.from({ length: 500 }, (_, i) => ({ ...phone(1000 + i), minutes: 100 }));
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => new Response(String(url).endsWith("/push_due") ? JSON.stringify(ice) : String(url).endsWith("/push_due_sharpen") ? JSON.stringify(sharp) : "", { status: 200 });
  let inFlight = 0, rounds = 0;
  try {
    await flush(env, { transport: async () => { if (inFlight++ === 0) rounds++; await new Promise((r) => setTimeout(r, 5)); inFlight--; return { status: 201 }; } });
  } finally {
    globalThis.fetch = real;
  }
  const max = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")).functions["api/push.js"].maxDuration;
  const worst = (1000 / 10) * 5; /* batches of 10, each up to sendPush's 5 s timeout */
  assert.ok(worst <= max, `1000 phones go in 100 batches of 10, up to 5 s each (${worst} s) against maxDuration ${max} s; flush has no time budget (server/spikes.js has one)`);
});

test("BUG: gone phones are forgotten one after another, each call allowed 5 s", async () => {
  const gone = Array.from({ length: 100 }, (_, i) => phone(i));
  const real = globalThis.fetch;
  let concurrent = 0, peak = 0;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/push_due")) return new Response(JSON.stringify(gone), { status: 200 });
    if (String(url).endsWith("/forget_dead_phone")) { peak = Math.max(peak, ++concurrent); await new Promise((r) => setTimeout(r, 2)); concurrent--; }
    return new Response("[]", { status: 200 });
  };
  try {
    await flush(env, { transport: async () => ({ status: 410 }) });
  } finally {
    globalThis.fetch = real;
  }
  assert.ok(peak > 1, "forget_dead_phone calls run one at a time: 100 gone phones can take 100 x 5 s");
});

/* Spike alerts open the Reports page (the owner, 2026-12-13: "The Reports page"; ROADMAP Decided), so '/review' joins the
   pages a tap may open. Still never a page the notification names. */
test("tapping an alert opens only our own '/', '/skates' or '/review', whatever the notification says (passes)", async () => {
  const handlers = {};
  const self = { location: new URL("https://skate-lodge.vercel.app/sw.js"), addEventListener: (t, f) => (handlers[t] = f), clients: { matchAll: async () => [{ url: "https://evil.example/x", focus: async () => {}, navigate: async () => { throw new Error("navigated a foreign window"); } }], openWindow: async (u) => void (self.opened = u), claim: async () => {} }, registration: {} };
  vm.runInNewContext(readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"), { self, caches: {}, fetch: async () => {}, URL, Set, Map, Promise, Error, Boolean, JSON, Array });
  for (const tag of ["ice", "spike-signups", "sharpen", "https://evil.example/"]) {
    let p; self.opened = null;
    handlers.notificationclick({ notification: { tag, close() {}, data: { url: "https://evil.example/" } }, waitUntil: (x) => (p = x) });
    await p;
    assert.ok(["/", "/skates", "/review"].includes(self.opened), tag);
    if (tag === "spike-signups") assert.equal(self.opened, "/review", tag);
  }
});
