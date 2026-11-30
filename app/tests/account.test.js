/* Signing up: the breached-password check (which must never send the password), the password rules, and the config the
   page is given. */

import test from "node:test";
import assert from "node:assert/strict";
import { cleanPrefix, rangeFor, RANGE_URL } from "../api/pwned.js";
import { accountsConfig } from "../api/config.js";
import { breachCount, sha1Hex, passwordProblem } from "../public/js/account/breach.js";

test("the SHA-1 is worked out the standard way", async () => {
  assert.equal(await sha1Hex("password"), "5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8");
});

test("only 5 characters of the fingerprint leave the phone, never the password", async () => {
  const seen = [];
  const count = await breachCount("correct horse battery staple", async (prefix) => {
    seen.push(prefix);
    return { ok: true, text: async () => "" };
  });
  assert.equal(count, 0);
  assert.equal(seen.length, 1);
  assert.match(seen[0], /^[0-9A-F]{5}$/);
  assert.ok(!seen[0].includes("correct"));
});

test("a breached password is found from the list, a new one isn't, and a failed check says so", async () => {
  const hash = await sha1Hex("password");
  const list = `${"0".repeat(35)}:0\n${hash.slice(5)}:9659365\n${"F".repeat(35)}:2`;
  assert.equal(await breachCount("password", async () => ({ ok: true, text: async () => list })), 9659365);
  assert.equal(await breachCount("a quite unusual skating phrase", async () => ({ ok: true, text: async () => list })), 0);
  assert.equal(await breachCount("x".repeat(12), async () => ({ ok: false })), null);
  assert.equal(await breachCount("x".repeat(12), async () => { throw new Error("offline"); }), null);
});

test("the server takes only five hex characters, and asks one fixed address with padding", async () => {
  assert.equal(cleanPrefix("5baa6"), "5BAA6");
  for (const bad of ["5BAA", "5BAA61", "ZZZZZ", "../..", "5BAA6?x=1", "", null]) assert.equal(cleanPrefix(bad), null, String(bad));
  let asked;
  const text = await rangeFor("5BAA6", async (url, opts) => {
    asked = { url, opts };
    return { text: `${"A".repeat(35)}:3\r\n<script>\r\n${"B".repeat(35)}:0\r\nnot a line` };
  });
  assert.equal(asked.url, RANGE_URL + "5BAA6");
  assert.equal(asked.opts.headers["add-padding"], "true");
  assert.equal(asked.opts.maxRedirects, 0);
  assert.equal(text, `${"A".repeat(35)}:3\n${"B".repeat(35)}:0`, "only well-formed lines are passed on");
});

test("password rules: long beats clever, and not your name or email", () => {
  assert.match(passwordProblem("short"), /10 characters/);
  assert.equal(passwordProblem("three blue skates"), null, "words with spaces are fine, no symbols needed");
  assert.match(passwordProblem("icefan2026pass", { username: "icefan" }), /username/);
  assert.match(passwordProblem("skater.onerocks", { email: "skater.one@example.com" }), /email/);
  assert.match(passwordProblem("aaaaaaaaaaaa"), /repeated/);
  assert.match(passwordProblem("x".repeat(80)), /72/);
});

test("the page is given the project's address and publishable key only, and nothing when they're missing or odd", () => {
  const env = { SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co/", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_made-up-0123", SUPABASE_SECRET_KEY: "sb_secret_made-up-0123" };
  const c = accountsConfig(env);
  assert.deepEqual(c, { accounts: true, supabaseUrl: "https://abcdefghijklmnopqrst.supabase.co", publishableKey: "sb_publishable_made-up-0123" });
  assert.ok(!JSON.stringify(c).includes("sb_secret"), "the secret key is never sent");
  assert.deepEqual(accountsConfig({}), { accounts: false });
  assert.deepEqual(accountsConfig({ ...env, SUPABASE_URL: "https://evil.example.com" }), { accounts: false });
  assert.throws(() => accountsConfig({ ...env, SUPABASE_PUBLISHABLE_KEY: "sb_secret_made-up" }), /not a publishable key/);
});
