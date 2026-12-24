/* Starting a club (0058, CLUBS.md): the robot check, the ticket, the one page that may load Cloudflare's script, the name kept
   while an account is finished, and the owner's alert. The database's part is tried in supabase/tests/start_a_club.sql. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { robotKeys, startTicket, CHECK_URL } from "../server/start.js";
import { accountsConfig } from "../api/config.js";
import { spikeMessage } from "../server/spikes.js";
import { keepStart, waitingStart, forgetStart, CLUB_NAME, tidyName } from "../public/js/start/name.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const env = { TURNSTILE_SITE_KEY: "0x4AAAAAAAmadeupsite", TURNSTILE_SECRET_KEY: "0x4AAAAAAAmadeupsecretvalue", SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co", SUPABASE_SECRET_KEY: "sb_secret_made-up", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_made-up" };
const TICKET = "0123456789ABCDEF0123456789ABCDEF";
const answers = (robot, ticket, status = 200) => {
  const calls = [];
  return [calls, async (url, o) => (calls.push([url, JSON.parse(o.body), o.headers]), url === CHECK_URL ? new Response(JSON.stringify(robot)) : new Response(JSON.stringify(ticket), { status }))];
};

test("the two settings must both be here, and Cloudflare's test keys never work on the live site", () => {
  assert.ok(robotKeys(env));
  assert.equal(robotKeys({ ...env, TURNSTILE_SECRET_KEY: "" }), null);
  const testing = { ...env, TURNSTILE_SITE_KEY: "1x00000000000000000000AA", TURNSTILE_SECRET_KEY: "1x0000000000000000000000000000000AA" };
  assert.ok(robotKeys(testing));
  assert.equal(robotKeys({ ...testing, VERCEL_ENV: "production" }), null);
  assert.equal(robotKeys({ ...env, TURNSTILE_SECRET_KEY: testing.TURNSTILE_SECRET_KEY, VERCEL_ENV: "production" }), null);
  const c = accountsConfig(env);
  assert.equal(c.robotKey, env.TURNSTILE_SITE_KEY);
  assert.ok(!JSON.stringify(c).includes("secretvalue"));
});

test("a ticket only after a pass, asked for once each, and nothing about the visitor is sent", async () => {
  let [calls, f] = answers({ success: true, action: "start-club" }, TICKET);
  assert.deepEqual(await startTicket(env, "tok", f), { ok: true, ticket: TICKET });
  assert.deepEqual(calls[0][1], { secret: env.TURNSTILE_SECRET_KEY, response: "tok" });
  assert.equal(calls.length, 2);
  [calls, f] = answers({ success: false, "error-codes": ["timeout-or-duplicate"] }, TICKET);
  assert.deepEqual(await startTicket(env, "tok", f), { ok: false, why: "robot" });
  assert.equal(calls.length, 1, "no pass, no ticket asked for");
  for (const bad of [undefined, null, "", {}, 5, "x".repeat(2049)]) {
    [calls, f] = answers({ success: true, action: "start-club" }, TICKET);
    assert.equal((await startTicket(env, bad, f)).why, "robot");
    assert.equal(calls.length, 0);
  }
  [, f] = answers({ success: true, action: "else" }, TICKET);
  assert.equal((await startTicket(env, "tok", f)).why, "robot");
  [, f] = answers({ success: true, action: "start-club" }, null);
  assert.equal((await startTicket(env, "tok", f)).why, "full");
  [calls, f] = answers({ success: "true" }, TICKET);
  await assert.rejects(startTicket(env, "tok", f));
  assert.equal(calls.length, 1, "an odd answer isn't a pass");
  [, f] = answers({ success: true, action: "start-club" }, { message: "x" }, 500);
  await assert.rejects(startTicket(env, "tok", f));
  assert.equal((await startTicket({ ...env, TURNSTILE_SITE_KEY: "" }, "tok", f)).why, "off");
});

test("only /start may load the robot check, and its rule is the usual one with that added", () => {
  const rules = JSON.parse(read("vercel.json")).headers.map((h) => [h.source, h.headers.find((x) => x.key === "Content-Security-Policy")?.value]).filter(([, v]) => v);
  assert.deepEqual(rules.map(([s]) => s), ["/(.*)", "/start", "/skill"]);
  assert.ok(!rules[2][1].includes("cloudflare"), "/skill has its own one addition (skillcard.test.js)");
  assert.ok(!rules[0][1].includes("cloudflare"));
  assert.equal(rules[1][1].replace(" https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com", ""), rules[0][1]);
  const js = readdirSync(new URL("../public/js/", import.meta.url), { recursive: true }).filter((f) => String(f).endsWith(".js") && read(`public/js/${f}`).includes("challenges.cloudflare.com"));
  assert.deepEqual(js, ["start.js"]);
  const s = read("public/js/start.js");
  assert.equal(s.match(/drawRobot\(\);/g).length, 1);
  assert.match(s.slice(s.indexOf("async function signedOut")), /robotKey\)[\s\S]*drawRobot\(\);/, "asked for only when signed out");
});

test("the club's name waits for its own account only, for a week", () => {
  const m = new Map(), phone = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  keepStart("Night Blades", "u1", { phone, now: 1000 });
  assert.equal(waitingStart("u1", { phone, now: 2000 }), "Night Blades");
  assert.equal(waitingStart("u2", { phone, now: 2000 }), null);
  assert.equal(waitingStart("u1", { phone, now: 1000 + 7 * 86400000 }), null);
  forgetStart({ phone });
  assert.equal(waitingStart("u1", { phone, now: 2000 }), null);
  keepStart("<b>", "u1", { phone });
  keepStart("Night Blades", undefined, { phone });
  assert.equal(m.size, 0);
  assert.ok(CLUB_NAME.test(tidyName("  St. Mary’s   Club ")));
  assert.match(read("public/js/account.js"), /function forgetWaitingCodes\(\) \{[\s\S]{0,140}forgetStart\(\)/);
});

test("a new visitor can go straight to a club from step 1 of the first-day setup, signed out only", () => {
  const html = read("public/first-day.html");
  const card = html.slice(html.indexOf('id="fd-club"'), html.indexOf("</section>", html.indexOf('id="fd-club"')));
  assert.match(card, /href="\/start"/);
  assert.match(card, /href="\/account#code"/);
  assert.match(read("public/js/firstday.js"), /\$\("fd-club"\)\.hidden = step !== "rinks" \|\| Boolean\(signedInAs\(\)\);/);
});

test("the owner's alert names one new club, and the phone checks the name", () => {
  assert.equal(spikeMessage("new_clubs", 1, "Night Blades"), '{"kind":"spike","what":"new_clubs","n":1,"club":"Night Blades"}');
  assert.equal(spikeMessage("signups", 3), '{"kind":"spike","what":"signups","n":3}');
  const sw = read("public/sw.js"), body = sw.slice(sw.indexOf("const SPIKE_WORDS"), sw.indexOf('self.addEventListener("push"'));
  const spike = new Function(`${body}; return spike;`)();
  const say = (o) => spike({ kind: "spike", what: "new_clubs", n: 1, ...o });
  assert.equal(say({ club: "Night Blades" }).club, "Night Blades");
  assert.equal(say({ club: "Tap http://x.example" }).club, null);
  assert.equal(say({ club: "Night Blades", n: 2 }).club, null);
  assert.equal(say({ club: "Night Blades", what: "signups" }).club, null);
});
