/* Accounts opened with a club's code, and a forgotten password without email (0057, ACCOUNTS.md). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spaced } from "../public/js/account/pwcode.js";
import { CODE } from "../public/js/friends/code.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const js = read("public/js/account.js"), html = read("public/account.html"), sql = read("supabase/migrations/0057_club_code_accounts.sql");

test("a code reads in two halves, and typing it that way still works", () => {
  assert.equal(spaced("ABCDEFGH23"), "ABCDE-FGH23");
  assert.match("abcde-fgh23".toUpperCase().replace(/[^A-Z0-9]/g, ""), CODE);
});

test("a new password goes to Supabase, never to our own server or an address", () => {
  assert.match(js, /sb\.rpc\("use_password_code", \{ p_email: email, p_code: code, p_password: password \}\)/);
  assert.doesNotMatch(js, /fetch\([^)]*password/i);
});

test("a code for a password only works for someone with their own authenticator, made and used", () => {
  const body = (n) => sql.slice(sql.indexOf(`function public.${n}(`), sql.indexOf("$$;", sql.indexOf(`function public.${n}(`)));
  for (const n of ["make_password_code", "use_password_code"]) {
    assert.match(body(n), /not public\.has_two_step\(/, n);
    assert.match(body(n), /from public\.staff s/, n);
  }
  assert.ok(body("use_password_code").indexOf("has_two_step") < body("use_password_code").indexOf("update auth.users"));
  assert.doesNotMatch(body("use_password_code"), /raise|'why'/, "every refusal is the same");
});

test("Change my password asks for the authenticator again, and a reload can't skip it", () => {
  assert.match(js, /recovering = fresh = true;/);
  assert.match(js, /if \(fresh && level\?\.currentLevel === "aal2"\) return askCode\(\);/);
});

test("the email is typed twice, because nothing is sent to check it", () => {
  assert.match(html, /id="up-email2"/);
  assert.match(js, /\$\("up-email2"\)\.value\.trim\(\)\.toLowerCase\(\) !== email/);
});
