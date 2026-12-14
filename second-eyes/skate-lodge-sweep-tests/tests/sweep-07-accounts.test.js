/* Sweep 07: accounts, sign-in, age, sync, records, privacy. Tests named BUG: are expected to fail until fixed. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bornFrom, thirteen } from "../public/js/account/age.js";
import { passwordProblem } from "../public/js/account/breach.js";

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");

test("age: 13 from the month after the 13th birthday month, in Pacific time", () => {
  const now = new Date("2026-12-15T12:00:00Z");
  assert.equal(thirteen({ y: 2013, m: 11 }, now), true);
  assert.equal(thirteen({ y: 2013, m: 12 }, now), false);
  assert.equal(bornFrom("1", "2027", now), null);
  assert.equal(bornFrom("12", "2026", now) !== null, true);
});

test("password: 10 to 72 characters, not the email, not one character repeated", () => {
  assert.ok(passwordProblem("short"));
  assert.ok(passwordProblem("a".repeat(73)));
  assert.ok(passwordProblem("aaaaaaaaaaaa"));
  assert.ok(passwordProblem("annabelle-has-a-long-one", { email: "annabelle@example.com" }));
  assert.equal(passwordProblem("a few words together"), null);
});

test("BUG: the account page says 'Synced' and never mentions rows the account refused (out.skipped)", () => {
  const sync = read("js/account/sync.js");
  assert.match(sync, /out\.skipped = skipped/, "sync does count refused rows");
  const page = read("js/account.js");
  assert.match(page, /skipped/, "account.js never reads r.skipped, so a refused row stays on the phone while the page says it was saved");
});

test("BUG: the privacy page's 'Last changed' date is older than what the page describes", () => {
  const html = read("privacy.html");
  const m = html.match(/Last changed (\d+) (\w+) (\d{4})/);
  const date = new Date(`${m[1]} ${m[2]} ${m[3]} UTC`);
  assert.ok(/journal/.test(html) && /punch cards/.test(html) && /month your season starts/.test(html));
  /* the journal's migration (0033) was approved 2026-12-12, the season month (0041) 2026-12-13 */
  assert.ok(date >= new Date("2026-12-13T00:00:00Z"), `says ${m[0]}`);
});
