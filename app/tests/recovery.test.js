/* Recovery codes (0100; ACCOUNTS.md, "Recovery codes"). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { cleaned, isCode, inFours, OWN, codesText, pasteFor, PASTE, cardFor } from "../public/js/account/codes.js";
import { PHONE_KEYS } from "../public/js/account/clear.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const js = read("public/js/account.js"), html = read("public/account.html"), sql = read("supabase/migrations/0100_recovery_codes.sql");
const body = (n) => sql.slice(sql.indexOf(`function public.${n}(`), sql.indexOf("$$;", sql.indexOf(`function public.${n}(`)));

test("a code can be typed as it's shown, and either kind is taken", () => {
  assert.equal(inFours("K7QFM9XRT2WB"), "K7QF-M9XR-T2WB");
  assert.equal(cleaned(" k7qf-m9xr t2wb "), "K7QFM9XRT2WB");
  assert.ok(isCode("K7QFM9XRT2WB") && isCode("ABCDEFGH23") && !isCode("K7QFM9XRT2W") && !OWN.test("K7QFM9XRT2W0"));
});

test("what is copied never says whose it is", () => {
  const text = codesText(Array(8).fill("K7QFM9XRT2WB"));
  assert.equal(text.split("\n").length, 10);
  assert.doesNotMatch(js.match(/const copyCodes[\s\S]*?\n\n/)[0] + js.match(/\$\("keep-file"\)[\s\S]*?\n\}\);/)[0], /email|username|profile/);
});

test("the codes are never kept on the device, only which set was copied", () => {
  assert.match(js, /keepFor\(CODESET, made\.user, made\.set\)/);
  assert.doesNotMatch(js, /(localStorage|sessionStorage)\.setItem\([^)]*codes/);
  for (const k of ["skatelodge.codeset.v1", "skatelodge.codes.later.v1"]) assert.ok(PHONE_KEYS.includes(k), k);
});

test("each phone's own steps", () => {
  assert.equal(pasteFor("Mozilla/5.0 (Linux; Android 14)"), "android");
  assert.equal(pasteFor("Mozilla/5.0 (iPhone)"), "apple");
  for (const p of Object.values(PASTE)) assert.equal(p.steps.length, 3);
});

test("the one card: a set to save, few left, or can you find them", () => {
  assert.equal(cardFor(null), null);
  assert.equal(cardFor({ none: true }), null);
  assert.equal(cardFor({ ask: true }).what, "ask");
  assert.equal(cardFor({ ask: true }, "ask"), null);
  assert.equal(cardFor({ ask: true, must: true }, "ask").no, "", "after a new authenticator, there's no Not now");
  assert.equal(cardFor({ left: 2 }).title, "2 recovery codes left");
  assert.equal(cardFor({ left: 1 }, "low2").title, "1 recovery code left");
  assert.equal(cardFor({ left: 2 }, "low2"), null);
  assert.equal(cardFor({ left: 8, find: true }).what, "find");
  assert.equal(cardFor({ left: 8 }), null);
});

test("codes from one place never change both the password and the authenticator", () => {
  assert.match(body("swap_authenticator"), /p\.by_who = case when v_own then 'own' else 'helper' end/);
  assert.ok(body("swap_authenticator").indexOf("'both'") < body("swap_authenticator").indexOf("delete from auth.mfa_factors"));
  assert.match(body("use_password_code"), /insert into public\.code_passwords/);
  assert.doesNotMatch(body("use_password_code"), /mfa_factors|raise|'why'/, "never the authenticator, and every refusal is the same");
  assert.equal(sql.match(/delete from public\.code_passwords/g).length, 1, "only one thing ends it");
  assert.match(body("recovery_status"), /ready_or_stop\(\)[\s\S]*if public\.sign_in_open\(\) then\s+delete from public\.code_passwords/);
});

test("the pages say what to do with no codes, and nobody is told to ask for an email", () => {
  assert.doesNotMatch(html, /Ask Skate Lodge/);
  for (const id of ["code-lost", "np-lost", "lost-gone", "gone-have", "keep-copy", "paste-done", "rc-new", "rc-check"]) assert.ok(html.includes(`id="${id}"`) && js.includes(`$("${id}")`), id);
});

test("a password app saves a new password under the email, never under the recovery code", () => {
  for (const [form, email] of [["form-newpw", "np-email"], ["form-lost", "lost-email"]]) {
    const inside = html.slice(html.indexOf(`id="${form}"`)).split("</form>")[0];
    assert.match(inside, new RegExp(`id="${email}"[^>]*autocomplete="username"`), form);
    assert.ok(inside.indexOf(email) < inside.indexOf('autocomplete="new-password"'), `${form}: the email comes before the password`);
  }
  assert.match(js, /\$\("lost-email"\)\.value = \(on && /);
});

test("the app's bar steps aside while the codes are shown and pasted", () => {
  assert.match(read("public/css/codes.css"), /:has\(> main > :is\(#keep, #paste\):not\(\[hidden\]\)\) > \.tabbar \{ display: none; \}/);
});

test("Profile's top starts where it will end up for someone signed in", () => {
  const top = (aal, status) => {
    const body = { dataset: { top: "band" } }, h = { textContent: "Profile" };
    const localStorage = { "sb-abc-auth-token": "x", getItem: () => JSON.stringify({ access_token: `a.${Buffer.from(JSON.stringify({ aal })).toString("base64url")}.c`, user: { factors: status ? [{ status }] : [] } }) };
    runInNewContext(read("public/js/account/room.js"), { location: { hash: "" }, localStorage, sessionStorage: { getItem: () => null }, atob, document: { body, getElementById: () => h } });
    return [body.dataset.top, h.textContent];
  };
  assert.deepEqual(top("aal2", "verified"), ["you", "Profile"]);
  assert.deepEqual(top("aal1", "verified"), ["in", "Your code"]);
  assert.deepEqual(top("aal1", "unverified"), ["band", "Profile"], "still setting two-step sign-in up");
});
