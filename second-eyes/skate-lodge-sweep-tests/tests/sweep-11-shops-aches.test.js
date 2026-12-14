/* Sweep 11: skates, shops, aches, punch cards. Tests starting "BUG:" are expected to fail against the current code. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanShop, siteOk } from "../public/js/shops/logic.js";
import { cleanAches } from "../public/js/practice/aches.js";
import { cleanPunch } from "../public/js/practice/punch.js";
import * as S from "../public/js/skates/model.js";

const IDS = new Set(["kent"]);

test("BUG: a live shop whose link is an invalid punycode name passes siteOk and then crashes new URL() in the shop card", () => {
  const shop = cleanShop({ id: "s-9", name: "Edge Works", rink: "kent", services: ["sharpening"], site: "https://xn--a.com/" }, IDS);
  assert.ok(shop, "the shop itself is fine");
  /* shops.js siteLink() (lines 69 and 73) calls new URL(shop.site).hostname with no guard, so this throws inside draw()
     and the whole list (or the waiting list) stays empty for everyone. */
  assert.doesNotThrow(() => new URL(shop.site || "https://ok.example.com"), "cleanShop must not hand on a link that new URL() refuses");
  assert.equal(shop.site, null, "a link the page cannot parse should be dropped");
});

test("siteLink in shops.js builds new URL() from the link without a guard", () => {
  const src = readFileSync(new URL("../public/js/shops.js", import.meta.url), "utf8");
  assert.match(src, /new URL\(shop\.site\)\.hostname/);
});

test("https links stay https-only, no javascript:, no query", () => {
  for (const u of ["javascript:alert(1)", "data:text/html,x", "http://a.example.com", "https://a.example.com/?x=1", "https://u@a.example.com"]) assert.equal(siteOk(u), false, u);
  assert.equal(siteOk("https://a.example.com/x"), true);
});

test("BUG: aches keeps a day past 2099-12-31 that the account refuses, so the whole aches record would never sync (low, odd stored data)", () => {
  const out = cleanAches({ aches: [{ date: "2100-05-05", spot: "knee", side: "left" }], rest: ["2100-05-06"] });
  assert.equal(out.aches.length, 0);
  assert.equal(out.rest.length, 0);
});

test("punch cards: a day past 2099 is refused (matches the account)", () => {
  assert.equal(cleanPunch({ cards: [{ id: "a", rink: "kent", kind: "pass", punches: 0, used: 0, until: "2100-01-01", bought: "2026-01-01", price: null }] }).cards.length, 0);
});

