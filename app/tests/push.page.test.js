// The page side of lock-screen alerts (public/js/push.js): a phone push call that never answers can't hang the page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { inTime, turnOff } from "../public/js/push.js";

test("a push call that never answers gives up after its time limit", async () => {
  const started = Date.now();
  await assert.rejects(inTime(new Promise(() => {}), 50), /slow/);
  assert.ok(Date.now() - started < 1000);
});

test("a push call that answers in time keeps its answer", async () => {
  assert.equal(await inTime(Promise.resolve("sub"), 50), "sub");
  await assert.rejects(inTime(Promise.reject(new Error("NotAllowedError")), 50), /NotAllowedError/);
});

test("alerts off says so only when the phone let go (bug hunt, 2026-12-04)", async () => {
  const told = [];
  const client = async () => ({ rpc: async (name, args) => (told.push([name, args.p_endpoint]), { data: { ok: true }, error: null }) });
  const hung = () => Promise.reject(new Error("slow"));
  const stuck = await turnOff({ client, current: hung });
  assert.equal(stuck.ok, false, "a push call that hung is not 'off'");
  assert.match(stuck.why, /didn't finish turning alerts off/);

  const refuses = { endpoint: "https://push.example/1", unsubscribe: async () => { throw new Error("no"); } };
  const r = await turnOff({ client, current: async () => refuses });
  assert.equal(r.ok, false, "an unsubscribe that failed is not 'off'");
  assert.deepEqual(told, [["forget_phone", "https://push.example/1"]], "the server is still told to forget the phone");

  const fine = { endpoint: "https://push.example/2", unsubscribe: async () => true };
  assert.deepEqual(await turnOff({ client, current: async () => fine }), { ok: true });
  assert.deepEqual(await turnOff({ client, current: async () => null }), { ok: true }, "no subscription: already off");
  const offline = { endpoint: "https://push.example/3", unsubscribe: async () => true };
  const noServer = await turnOff({ client: async () => ({ rpc: async () => { throw new Error("offline"); } }), current: async () => offline });
  assert.deepEqual(noServer, { ok: true }, "with no signal the phone still lets go, which stops the alerts");
});
