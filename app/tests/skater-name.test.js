/* Naming your skater (the owner, 2026-12-22): the page's rule for a name, that the database has the same one, and where
   the name goes. The database's own checks are in supabase/tests/skater_name.sql. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tidyName, localName, saveLocalName, myOutfit, NAME_RULE } from "../public/js/skill/outfit.js";
import { PHONE_KEYS } from "../public/js/account/clear.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const SQL = read("supabase/migrations/0051_skater_names.sql");

test("a name is letters with single joins, 16 at most, tidied", () => {
  for (const [from, to] of [["Biscuit", "Biscuit"], ["  Mary   O\u2019Kit ", "Mary O'Kit"], ["Zoe\u0308", "Zoë"], ["Sir Spins A Lot", "Sir Spins A Lot"], ["", ""], ["   ", ""], [null, ""]]) assert.equal(tidyName(from), to);
  for (const bad of ["Kit 555", "kit@home", "kit.com", "<b>Kit</b>", "-Kit", "Kit-", "Kit--Kat", "Seventeen Letters", "Ki\u200bt", "K\u0456t", "★"]) assert.equal(tidyName(bad), null, bad);
});

test("the database has the same letters, length and words for the skater", () => {
  const range = "A-Za-z\\u00c0-\\u00d6\\u00d8-\\u00f6\\u00f8-\\u017e";
  assert.ok(SQL.includes(`'^[${range}]+([ ''-][${range}]+)*$'`));
  assert.ok(read("public/js/skill/outfit.js").includes(range.replaceAll("\\", "\\\\")));
  assert.match(SQL, /char_length\(p_name\) between 1 and 16/);
  assert.ok(SQL.includes(NAME_RULE));
});

test("with no account it stays on this phone, and leaves with 'clear this phone'", () => {
  const m = new Map();
  globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  assert.equal(saveLocalName("Biscuit"), true);
  assert.equal(localName(), "Biscuit");
  assert.ok([...m.keys()].every((k) => PHONE_KEYS.includes(k)));
  saveLocalName("");
  assert.equal(m.size, 0);
  delete globalThis.localStorage;
});

test("it is offered only when the database knows about names", async () => {
  assert.deepEqual((({ canName, name }) => ({ canName, name }))(await myOutfit(async () => ({ outfit: null }))), { canName: false, name: "" });
  assert.deepEqual((({ canName, name }) => ({ canName, name }))(await myOutfit(async () => ({ outfit: null, name: "Biscuit" }))), { canName: true, name: "Biscuit" });
  assert.equal((await myOutfit(async () => ({ error: "x" }))).canName, false);
});

test("the name goes on the page as text, and can be reported and taken down", () => {
  assert.match(read("public/js/profile.js"), /\$\("name-now"\)\.textContent = /);
  assert.match(read("public/js/friends/mate.js"), /\$\("fr-sub"\)\.textContent = words;/);
  assert.doesNotMatch(read("public/js/profile.js") + read("public/js/friends/mate.js"), /innerHTML/);
  assert.match(read("public/js/safety/menu.js"), /skaterName \? \[NAME_REASON, \.\.\.REASONS\] : REASONS/);
  assert.match(read("public/js/friends/mate.js"), /skaterName: c\.skater_name/);
  assert.doesNotMatch(read("public/js/profile.js"), /signedIn \? localName/, "a name typed with no account is never offered to the next person");
  assert.match(read("public/js/review.js"), /"take_down_skater_name"/);
});
