import test from "node:test";
import assert from "node:assert/strict";
import { onNewDay } from "../public/js/util.js";

/* A page left open overnight (the sweep, 2026-12-25). */
test("a page is told once when the day changes, again if it wasn't a good moment, and never while hidden", async (t) => {
  const kept = { document: globalThis.document, add: globalThis.addEventListener, every: globalThis.setInterval };
  t.after(() => { globalThis.document = kept.document; globalThis.addEventListener = kept.add; globalThis.setInterval = kept.every; });
  const heard = {};
  globalThis.document = { hidden: false, addEventListener: (n, f) => (heard[n] = f) };
  globalThis.addEventListener = (n, f) => (heard[n] = f);
  globalThis.setInterval = (f, ms) => ((heard.minute = f), (heard.ms = ms), 0);
  let day = "2026-12-27", good = true;
  const told = [];
  const look = onNewDay((now, was) => (told.push([was, now]), good), () => day);
  assert.equal(heard.ms, 60000);
  await look();
  assert.deepEqual(told, []);
  day = "2026-12-28";
  document.hidden = true;
  await heard.minute();
  assert.deepEqual(told, [], "not while nobody is looking");
  document.hidden = false;
  good = false;
  await heard.visibilitychange();
  good = true;
  await heard.pageshow();
  await heard.minute();
  assert.deepEqual(told, [["2026-12-27", "2026-12-28"], ["2026-12-27", "2026-12-28"]], "asked again after a no, then left alone");
});
