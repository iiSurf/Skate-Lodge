/* The code in our emails (2026-12-22): no link a mail scanner can use up, and nothing said about which emails have accounts. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const js = read("public/js/account.js"), html = read("public/account.html");

test("each email holds the code once, and no link, picture or address of a person", () => {
  const files = readdirSync(new URL("../supabase/emails/", import.meta.url));
  assert.deepEqual(files.sort(), ["confirm-sign-up.html", "reset-password.html"]);
  for (const f of files) {
    const t = read(`supabase/emails/${f}`);
    assert.equal(t.split("{{ .Token }}").length, 2, f);
    assert.deepEqual(t.match(/\{\{[^}]*\}\}/g), ["{{ .Token }}"], f);
    assert.doesNotMatch(t, /href|src=|http|<script|@/i, f);
  }
});

test("a refused email never says so: only no signal is told apart", () => {
  assert.match(js, /const unsent = \(error\) => error\?\.name === "AuthRetryableFetchError" && !error\.status;/);
  assert.match(js, /"If that email has an account, a 6-digit code/);
  assert.doesNotMatch(js, /open the link in the email|Open it in this browser/);
});

test("a new password still needs the authenticator's code first, and signing out ends the wait", () => {
  const draw = js.slice(js.indexOf("async function draw()"), js.indexOf("/* ---------- tabs"));
  assert.ok(draw.indexOf("!== mailing.user) mailing = null") > 0 && draw.indexOf("!== mailing.user) mailing = null") < draw.indexOf('show("mail")'), "a sign-in in another tab ends the wait");
  assert.ok(draw.indexOf('!== "aal2"') < draw.indexOf("if (recovering)"));
  assert.match(js, /function forgetWaitingCodes\(\) \{\s*forgot = false;\s*mailing = null/);
  assert.match(js, /for \(const type of m\.kind \? \[m\.kind\] : \["recovery", "signup"\]\)/);
});

test("the card says which code it wants, and helps a phone fill it in", () => {
  assert.match(html, /id="mail-code" inputmode="numeric" autocomplete="one-time-code"/);
  assert.match(html, /6-digit code from the email/);
});
