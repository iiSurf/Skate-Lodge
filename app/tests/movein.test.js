/* "Not now" stops the asking, and "Ask at every sign in" brings it back at the next sign-in (the owner, 2026-12-03:
   "Yes it should stop asking but maybe have a option in a menu to turn the ask every sign-in to on or off"). Kept per
   account, so on a shared phone one account's choices never change another's, and a log that may be someone else's is
   never offered without the warning (the separate review, 2026-12-03). */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

class Store {
  constructor() {
    this.m = new Map();
  }
  getItem(k) {
    return this.m.has(k) ? this.m.get(k) : null;
  }
  setItem(k, v) {
    this.m.set(k, String(v));
  }
  removeItem(k) {
    this.m.delete(k);
  }
}
globalThis.localStorage = new Store();
beforeEach(() => {
  globalThis.localStorage = new Store();
});

const M = await import("../public/js/account/movein.js");
const C = await import("../public/js/frame/cloud.js");

test("\"Not now\" is remembered for that account, and is the mark the cloud reads", () => {
  assert.equal(M.saidNotNow("u1"), false);
  M.rememberNotNow("u1");
  assert.equal(M.saidNotNow("u1"), true);
  assert.equal(M.saidNotNow("u2"), false, "another account hasn't said it");
  assert.deepEqual(C.notNowList(), ["u1"], "frame/cloud.js reads this");
  assert.equal(M.saidNotNow(null), false);
  globalThis.localStorage = new Store();
  M.rememberNotNow(null);
  M.setAskEachSignIn(undefined, true);
  assert.deepEqual([...localStorage.m.keys()], [], "no account: nothing kept");
});

test("on a shared phone, each account's \"Not now\" is its own", () => {
  M.rememberNotNow("u1");
  M.rememberNotNow("u2");
  M.rememberNotNow("u1");
  assert.deepEqual([M.saidNotNow("u1"), M.saidNotNow("u2")], [true, true], "the second doesn't replace the first");
  assert.deepEqual(C.notNowList(), ["u2", "u1"], "each once");
  M.forgetNotNow("u3");
  M.forgetNotNow("u2");
  assert.deepEqual([M.saidNotNow("u1"), M.saidNotNow("u2")], [true, false], "forgetting one leaves the other");
  M.forgetNotNow("u1");
  assert.equal(localStorage.getItem(C.SAID_NO_KEY), null, "nobody left: nothing kept");
});

test("a single id, as first kept, reads as a list of one; a damaged mark reads as none", () => {
  localStorage.setItem(C.SAID_NO_KEY, "1f0e7c2a-made-up");
  assert.equal(M.saidNotNow("1f0e7c2a-made-up"), true);
  localStorage.setItem(C.SAID_NO_KEY, JSON.stringify({ not: "a list" }));
  assert.deepEqual(C.notNowList(), []);
  localStorage.setItem(C.SAID_NO_KEY, JSON.stringify(["ok", 3, "x".repeat(81)]));
  assert.deepEqual(C.notNowList(), ["ok"]);
});

test("another account's \"Not now\" says the log here may be theirs", () => {
  M.rememberNotNow("u1");
  assert.equal(M.otherAccountsHere("u1"), false, "only this account's");
  assert.equal(M.otherAccountsHere("u2"), true);
});

test("once the log is moved into an account, no old \"Not now\" is kept to hide the question later", () => {
  M.rememberNotNow("u1");
  M.rememberNotNow("u2");
  M.forgetAllNotNow();
  assert.deepEqual(C.notNowList(), []);
});

/* ---------- what the You page does ---------- */

const n = (sessions, jumps = 0, plan = 0) => ({ sessions, jumps, plan });

test("nothing on the phone to move, not even a plan: it just syncs", () => {
  assert.deepEqual(M.moveInStep({ user: "u1", counts: n(0) }), { step: "sync" });
  assert.equal(M.moveInStep({ user: "u1", counts: n(0, 0, 2) }).step, "ask", "another account's plan is asked about too");
  assert.equal(M.moveInStep({ user: "u1", counts: n(0, 1) }).step, "ask");
});

test("after \"Not now\" it stays quiet, until the skater taps Sync now", () => {
  M.rememberNotNow("u1");
  assert.deepEqual(M.moveInStep({ user: "u1", counts: n(3) }), { step: "quiet" });
  assert.deepEqual(M.moveInStep({ user: "u1", counts: n(3), asked: true }), { step: "ask", warn: false });
  assert.equal(M.moveInStep({ user: "u2", counts: n(3) }).step, "ask", "another account's answer isn't this one's");
});

test("it warns when the log may be another account's: last synced with one, or one said \"Not now\" or was deleted here", () => {
  assert.equal(M.moveInStep({ user: "u1", counts: n(3) }).warn, false, "never synced, nobody else here");
  assert.equal(M.moveInStep({ user: "u1", lastUser: "u2", counts: n(3) }).warn, true);
  M.rememberNotNow("u2");
  assert.equal(M.moveInStep({ user: "u1", counts: n(3) }).warn, true, "u2 said Not now, kept logging, signed out without clearing");
  assert.equal(M.moveInStep({ user: "u2", counts: n(3), asked: true }).warn, false, "u2's own answer doesn't warn u2");
});

test("the question counts only what's there", () => {
  assert.deepEqual(M.moveInWhat(n(3, 1, 2)), { what: "3 practice sessions, 1 Jump Lab result and a plan for tonight", them: "them" });
  assert.deepEqual(M.moveInWhat(n(0, 2)), { what: "2 Jump Lab results", them: "them" });
  assert.deepEqual(M.moveInWhat(n(1)), { what: "1 practice session", them: "it" });
  assert.deepEqual(M.moveInWhat(n(0, 0, 4)), { what: "a plan for tonight", them: "it" });
});

test("the switch is off unless turned on, and kept per account", () => {
  assert.equal(M.asksEachSignIn("u1"), false, "off unless turned on");
  M.setAskEachSignIn("u1", true);
  M.setAskEachSignIn("u2", true);
  M.setAskEachSignIn("u2", false);
  assert.equal(M.asksEachSignIn("u1"), true, "another account turning theirs off leaves this one on");
  assert.equal(M.asksEachSignIn("u2"), false);
  M.setAskEachSignIn("u1", false);
  assert.equal(localStorage.getItem(M.ASK_EACH_KEY), null, "nothing on: nothing kept");
  localStorage.setItem(M.ASK_EACH_KEY, "{broken");
  assert.equal(M.asksEachSignIn("u1"), false, "a damaged list reads as off");
  M.setAskEachSignIn("u1", true);
  assert.equal(M.asksEachSignIn("u1"), true);
});

test("signing in again forgets \"Not now\" only with the switch on, and only for that account", () => {
  M.rememberNotNow("u1");
  M.signedInAgain("u1");
  assert.equal(M.saidNotNow("u1"), true, "switch off: it stays quiet");
  M.setAskEachSignIn("u1", true);
  M.signedInAgain("u2");
  assert.equal(M.saidNotNow("u1"), true, "someone else signing in doesn't count");
  M.signedInAgain("u1");
  assert.equal(M.saidNotNow("u1"), false, "switch on: asked again");
  M.signedInAgain(undefined);
});

test("forgetting tells the cloud to look again; a phone without storage doesn't break anything", () => {
  const heard = [];
  globalThis.dispatchEvent = (e) => heard.push(e.type);
  try {
    M.rememberNotNow("u1");
    M.forgetNotNow("u1");
    M.forgetNotNow("u1");
  } finally {
    delete globalThis.dispatchEvent;
  }
  assert.deepEqual(heard, [C.CHANGED, C.CHANGED], "and nothing when there was nothing to forget");
  const broken = { getItem() { throw new Error("no"); }, setItem() { throw new Error("no"); }, removeItem() { throw new Error("no"); } };
  assert.equal(M.saidNotNow("u1", broken), false);
  assert.equal(M.asksEachSignIn("u1", broken), false);
  M.rememberNotNow("u1", broken);
  M.setAskEachSignIn("u1", true, broken);
  M.signedInAgain("u1", broken);
});

test("signing out and clearing this phone removes both", async () => {
  const { PHONE_KEYS } = await import("../public/js/account/clear.js");
  assert.ok(PHONE_KEYS.includes(C.SAID_NO_KEY));
  assert.ok(PHONE_KEYS.includes(M.ASK_EACH_KEY));
});

/* ---------- the You page ---------- */

const page = readFileSync(new URL("../public/js/account.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../public/account.html", import.meta.url), "utf8");

test("the You page uses those decisions, and a question Sync now opened stays open when the page draws itself again", () => {
  assert.match(page, /let askedByTap = false;/);
  assert.match(page, /async function askMoveIn\(\{ force = false \} = \{\}\) \{\s*const \{ user, profile \} = me;\s*if \(force\) askedByTap = true;\s*const n = await localCounts\(\);\s*const next = moveInStep\(\{ user: user\.id, lastUser: lastSync\(\)\?\.user \|\| null, counts: n, asked: askedByTap \}\);/);
  assert.match(page, /if \(next\.step === "quiet"\) \{\s*show\("movein", false\);\s*say\("sync-msg", QUIET_WORDS\);/);
  assert.match(page, /say\("movein-text", next\.warn\s*\? `This device was used with a different Skate Lodge account\.[^`]*Only say yes if/);
  assert.match(page, /if \(r\.ask\) await askMoveIn\(\{ force: true \}\);/, "Sync now asks whenever the skater wants");
  assert.match(page, /} else \{\s*await askMoveIn\(\);\s*\}/, "opening the page respects \"Not now\"");
  assert.match(page, /\$\("movein-no"\)[\s\S]{0,250}askedByTap = false;\s*rememberNotNow\(me\.user\.id\);\s*say\("sync-msg", QUIET_WORDS\);/);
  assert.match(page, /if \(event === "SIGNED_OUT"\) \{\s*setupFactor = null;\s*keepSetup\(null\);\s*askedByTap = false;/, "another account signing in isn't shown it");
  assert.match(M.QUIET_WORDS, /^Sync is off for your account on this device\./, "only this account's sync is off");
});

test("moving the log in forgets every \"Not now\"", () => {
  assert.match(page, /async function firstSync\(\) \{[\s\S]{0,300}show\("movein", false\);\s*askedByTap = false;[\s\S]{0,150}forgetAllNotNow\(\);/);
});

test("the code accepted at sign-in, or two-step sign-in set up again, is the sign-in that asks again", () => {
  assert.match(page, /\$\("form-code"\)[\s\S]{0,650}const \{ data, error \} = await sb\.auth\.mfa\.challengeAndVerify[\s\S]{0,200}if \(error\) return say\("code-msg"[\s\S]{0,450}signedInAgain\(data\?\.user\?\.id\);\s*render\(\);/, "only after the code is accepted, for the user it was accepted for");
  assert.match(page, /\$\("form-setup"\)[\s\S]{0,500}const \{ data, error \} = await sb\.auth\.mfa\.challengeAndVerify[\s\S]{0,360}signedInAgain\(data\?\.user\?\.id\);/);
  assert.ok(!/SIGNED_IN[^\n]*signedInAgain/.test(page), "not the library's \"signed in\", which comes each time the app is back on screen");
});

test("deleting an account marks a log the phone wouldn't let go of as someone else's for the next account", () => {
  /* Deleting an account clears the phone too (the owner, 2026-12-22), so this is only for a log that couldn't be removed. */
  assert.match(page, /if \(left\.includes\("log"\) && kind === "account"\) rememberNotNow\(user\);/);
});

test("the switch sits with Sync now, in the same style as the other switches, off unless turned on", () => {
  assert.match(html, /<details class="ac-saved" id="in" hidden>[\s\S]*?id="sync">Sync now<[\s\S]*?<label class="acc-switch">\s*<span><b>Ask at every sign in<\/b>[\s\S]*?<input type="checkbox" role="switch" id="movein-ask">\s*<\/label>\s*<\/div>\s*<\/details>/);
  assert.ok(!/id="movein-ask"[^>]*checked/.test(html), "off unless turned on");
  assert.match(page, /\$\("movein-ask"\)\.checked = asksEachSignIn\(user\.id\);/);
  assert.match(page, /\$\("movein-ask"\)\.addEventListener\("change", \(\) => \{\s*if \(me\?\.user\?\.id\) setAskEachSignIn\(me\.user\.id, \$\("movein-ask"\)\.checked\);/);
});
