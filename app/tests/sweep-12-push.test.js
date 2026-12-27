/* Sweep 12: one flush against the function's time limit, and a tap on an alert. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import crypto from "node:crypto";
import { flush, FLUSH } from "../api/push.js";
import { newVapidKeys } from "../server/webpush.js";

const pair = newVapidKeys();
const env = { SUPABASE_URL: "https://bxwnpefnmlmvmwglrely.supabase.co", SUPABASE_SECRET_KEY: "sb_secret_test", VAPID_PUBLIC_KEY: pair.publicKey, VAPID_PRIVATE_KEY: pair.privateKey };
const phone = (i) => ({ endpoint: `https://web.push.apple.com/QGuQyavXutnMH6bTMkMHnmx9mxOg9Ds${i}`, p256dh: "B" + "A".repeat(86), auth: "Q".repeat(22) });

/* Corrected (the owner, 2026-12-13: "Yes, correct them"): the worst case was a fixed 100 x 5 s = 500 s, which only a
   maxDuration of 500 or more could pass, past Vercel Hobby's 300 s (vercel.com/docs/functions/configuring-functions/duration,
   read 2026-12-13: Hobby with fluid compute, default and maximum 300 s). Now the worst case is worked out from the numbers
   the code uses (api/push.js FLUSH) and checked against api/push.js's own maxDuration in vercel.json, and a run with a
   clock checks that nothing starts after the budget. */
test("one flush of the most the database can hand it ends inside the function's maxDuration", async () => {
  /* push_due claims 100 alerts (up to 100 skaters x 5 phones) and push_due_sharpen another 100 skaters x 5 phones. */
  const ice = Array.from({ length: 500 }, (_, i) => phone(i));
  const sharp = Array.from({ length: 500 }, (_, i) => ({ ...phone(1000 + i), minutes: 100 }));
  const max = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")).functions["api/push.js"].maxDuration;
  assert.ok(Number.isInteger(max) && max > 0 && max <= 300, `maxDuration ${max} s is within Vercel Hobby's 300 s`);
  /* The ring check, then the two lists side by side, each one call; then the budget; then whatever started last, then saying which got through. */
  const worst = (FLUSH.callMs + FLUSH.callMs + FLUSH.budgetMs + FLUSH.callMs + FLUSH.callMs) / 1000;
  assert.ok(worst <= max, `worst case ${worst} s against maxDuration ${max} s`);
  /* A key that is a real point, so each send reaches the transport (the made-up one above is forgotten before sending). */
  const ua = crypto.createECDH("prime256v1");
  ua.generateKeys();
  const real256 = { p256dh: ua.getPublicKey().toString("base64url"), auth: crypto.randomBytes(16).toString("base64url") };
  for (const list of [ice, sharp]) for (const p of list) Object.assign(p, real256);
  /* Each send takes a full call's time on a clock the test moves: nothing starts once the budget is spent, and a phone
     found gone after it isn't forgotten then (that call could run past the end). */
  let now = 0, startedLate = 0, forgotLate = 0, sends = 0;
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/forget_dead_phone") && now >= FLUSH.budgetMs) forgotLate++;
    return new Response(String(url).endsWith("/push_due") ? JSON.stringify(ice) : String(url).endsWith("/push_due_sharpen") ? JSON.stringify(sharp) : "", { status: 200 });
  };
  try {
    await flush(env, {
      clock: () => now,
      transport: async () => {
        sends++;
        if (now >= FLUSH.budgetMs) startedLate++;
        await new Promise((r) => setTimeout(r, 1));
        now += FLUSH.callMs / FLUSH.concurrent; /* the pool's lanes share the clock: one full round of sends is one call */
        return { status: 410 };
      },
    });
  } finally {
    globalThis.fetch = real;
  }
  assert.ok(sends > 0 && sends < 1000, `${sends} sends started`);
  assert.equal(startedLate, 0, "no send starts after the budget");
  assert.equal(forgotLate, 0, "no phone is forgotten after the budget");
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
