// The page side of lock-screen alerts (public/js/push.js): a phone push call that never answers can't hang the page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { inTime } from "../public/js/push.js";

test("a push call that never answers gives up after its time limit", async () => {
  const started = Date.now();
  await assert.rejects(inTime(new Promise(() => {}), 50), /slow/);
  assert.ok(Date.now() - started < 1000);
});

test("a push call that answers in time keeps its answer", async () => {
  assert.equal(await inTime(Promise.resolve("sub"), 50), "sub");
  await assert.rejects(inTime(Promise.reject(new Error("NotAllowedError")), 50), /NotAllowedError/);
});
