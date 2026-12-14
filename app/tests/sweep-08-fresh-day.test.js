import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../public/js/trophies.js", import.meta.url), "utf8");

test("BUG: Fresh Ice day chips are built from the phone's date, but the server's days are Pacific (use_fresh_ice: la_today .. +7)", () => {
  const fresh = src.slice(src.indexOf("async function drawFresh"), src.indexOf("async function useFresh"));
  assert.doesNotMatch(fresh, /todayISO\(\)/, "chips start at the phone's today, so 'Today' is tomorrow for Pacific between 9pm and midnight in the east, and the 8th chip is refused");
});
