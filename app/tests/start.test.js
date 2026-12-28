/* Starting a club (0058, CLUBS.md): the robot check, the ticket, the one page that may load Cloudflare's script, the name kept
   while an account is finished, and the owner's alert. The database's part is tried in supabase/tests/start_a_club.sql. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { robotKeys, startTicket, CHECK_URL } from "../server/start.js";
import { accountsConfig } from "../api/config.js";
import startHandler from "../api/start.js";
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
  assert.deepEqual(await startTicket(env, "tok", undefined, f), { ok: true, ticket: TICKET });
  assert.deepEqual(calls[0][1], { secret: env.TURNSTILE_SECRET_KEY, response: "tok" });
  assert.equal(calls.length, 2);
  [calls, f] = answers({ success: false, "error-codes": ["timeout-or-duplicate"] }, TICKET);
  assert.deepEqual(await startTicket(env, "tok", undefined, f), { ok: false, why: "robot" });
  assert.equal(calls.length, 1, "no pass, no ticket asked for");
  for (const bad of [undefined, null, "", {}, 5, "x".repeat(2049)]) {
    [calls, f] = answers({ success: true, action: "start-club" }, TICKET);
    assert.equal((await startTicket(env, bad, undefined, f)).why, "robot");
    assert.equal(calls.length, 0);
  }
  [, f] = answers({ success: true, action: "else" }, TICKET);
  assert.equal((await startTicket(env, "tok", undefined, f)).why, "robot");
  [, f] = answers({ success: true, action: "start-club" }, null);
  assert.equal((await startTicket(env, "tok", undefined, f)).why, "full");
  [calls, f] = answers({ success: "true" }, TICKET);
  await assert.rejects(startTicket(env, "tok", undefined, f));
  assert.equal(calls.length, 1, "an odd answer isn't a pass");
  [, f] = answers({ success: true, action: "start-club" }, { message: "x" }, 500);
  await assert.rejects(startTicket(env, "tok", undefined, f));
  assert.equal((await startTicket({ ...env, TURNSTILE_SITE_KEY: "" }, "tok", undefined, f)).why, "off");
});

test("an account without a club's code: its own kind of pass and ticket, and neither works for the other (0099)", async () => {
  let [calls, f] = answers({ success: true, action: "new-account" }, TICKET);
  assert.deepEqual(await startTicket(env, "tok", "new-account", f), { ok: true, ticket: TICKET });
  assert.deepEqual(calls[1][1], { p_kind: "account" });
  [calls, f] = answers({ success: true, action: "start-club" }, TICKET);
  assert.equal((await startTicket(env, "tok", "new-account", f)).why, "robot");
  assert.equal(calls.length, 1, "no ticket asked for");
  [calls, f] = answers({ success: true, action: "start-club" }, TICKET);
  await startTicket(env, "tok", undefined, f);
  assert.deepEqual(calls[1][1], { p_kind: "club" }, "an older page says nothing, and gets a club's");
  for (const odd of ["else", "constructor", "__proto__", null, 5, {}, ["new-account"]]) {
    [calls, f] = answers({ success: true, action: "new-account" }, TICKET);
    if (Array.isArray(odd)) continue;
    assert.equal((await startTicket(env, "tok", odd, f)).why, "robot");
    assert.equal(calls.length, 0);
  }
  const page = read("public/js/start.js"), you = read("public/account.html"), acc = read("public/js/account.js");
  assert.match(page, /ACTION = solo \? "new-account" : "start-club"/);
  assert.match(page, /JSON\.stringify\(\{ token: robot, action: ACTION \}\)/);
  assert.ok(/if \(solo\) forgetStart\(\);[^\n]*\n\s*else keepStart/.test(page) && /if \(!solo\) keepStart/.test(page), "no club is kept for an account on its own");
  assert.match(you.slice(you.indexOf('id="up-pick"'), you.indexOf('id="form-up"')), /href="\/start#me">Make an account</);
  assert.match(acc, /signupsOpen \|\| hasCode \? "form-up" : "up-pick"/);
});

test("the server's own door: POST only, and an unreadable body is an answer, never a crash", async () => {
  const ask = async (req) => {
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, writeHead(s) { this.statusCode = s; return this; }, end(b) { this.body = b; } };
    await startHandler(req, res);
    return [res.statusCode, JSON.parse(res.body)];
  };
  assert.equal((await ask({ method: "GET" }))[0], 405);
  for (const body of [null, "nope", {}, { token: 5, action: "new-account" }]) assert.equal((await ask({ method: "POST", body, async *[Symbol.asyncIterator]() { yield "not json"; } }))[1].ok, false);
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
  assert.match(card, /href="\/start#me">Make an account</, "a phone never shows the welcome page, so it's offered here");
  assert.match(card, /href="\/start"/);
  assert.match(card, /href="\/account#code"/);
  assert.match(read("public/js/firstday.js"), /\$\("fd-club"\)\.hidden = step !== "rinks" \|\| Boolean\(signedInAs\(\)\);/);
});

test("right after the username, once: a club or none; never over a club's code or a club half started", () => {
  const html = read("public/account.html"), acc = read("public/js/account.js");
  const card = html.slice(html.indexOf('id="pick"'), html.indexOf("</section>", html.indexOf('id="pick"')));
  assert.match(card, />Join a club</);
  assert.match(card, />Continue without a club</);
  assert.match(card, /href="\/start">Start a club</);
  assert.equal(acc.match(/keepPick\(whose\)/g).length, 2, "asked for once the username is saved, also when only the answer was lost");
  const signedIn = acc.slice(acc.indexOf("async function signedIn("), acc.indexOf("async function askMoveIn"));
  const at = (t) => signedIn.indexOf(t);
  assert.ok(at("/start") > 0 && at("/start") < at("pickingFor(") && at("/club") < at("pickingFor("), "both go first");
  assert.equal(signedIn.match(/keepPick\(null\)/g).length, 2, "and then it isn't asked later");
  assert.match(acc, /SCREENS = \[[^\]]*"pick"/);
  assert.match(acc, /function forgetWaitingCodes\(\) \{[\s\S]{0,200}keepPick\(null\)/, "nor of the next person here");
  assert.match(acc, /if \(next\.step === "sync"\) await firstSync\(\);/, "a log from before the account is never moved in without asking");
});

test("the review before going live (2026-12-28): a typed code stays, the first sync doesn't wait for an answer, the three steps still come", () => {
  const acc = read("public/js/account.js"), page = read("public/js/start.js");
  assert.match(acc, /const KEEP = \["pick"/, "coming back from copying the code finds the form as it was");
  assert.match(acc, /if \(pickingFor\(user\.id\)\) return drawPick\(\);\s*show\("pick", false\);/, "and it goes once it's answered");
  const draws = acc.slice(acc.indexOf("function drawPick()"), acc.indexOf("function pickCode("));
  assert.ok(draws.indexOf("settling ||= settle(") > 0 && draws.indexOf("settling ||= settle(") < draws.indexOf("pickCode(false)"));
  assert.match(acc, /location\.href = step \? `\/first-day#\$\{step\}` : "\/home"/, "on a phone the setup had already counted as shown");
  assert.match(page, /if \(solo\) forgetStart\(\);/, "a club given up on doesn't start by itself");
  assert.match(page, /\$\{solo \? "" : ", then start your club from there"\}/);
  assert.doesNotMatch(read("public/privacy.html"), /by invite for now/);
});

test("Profile starts with the top it will have when signed out, so it doesn't jump (2026-12-28)", () => {
  const room = read("public/js/account/room.js"), tops = read("public/js/account/home.js");
  for (const words of ['in: "Back to the ice"', 'up: "New here?"']) assert.ok(tops.includes(words) && room.includes(words.split(": ")[1]), words);
  assert.match(read("public/account.html"), /<\/header>\s*<script src="\/js\/account\/room\.js"><\/script>/);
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
