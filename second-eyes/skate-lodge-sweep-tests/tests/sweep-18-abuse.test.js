import test from "node:test";
import assert from "node:assert/strict";
import pwned from "../api/pwned.js";
import push from "../api/push.js";
import refresh from "../api/refresh.js";

const res = () => ({ headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b; } });

test("anonymous /api/pwned with a bad prefix is refused before any fetch", async () => {
  const realFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("no"); };
  try {
    const r = res();
    await pwned({ method: "GET", url: "/api/pwned?prefix=ZZZZZ", headers: {} }, r);
    assert.equal(r.statusCode, 400);
    assert.equal(calls, 0);
  } finally { globalThis.fetch = realFetch; }
});

test("/api/push with a malformed token answers 401 without any outbound fetch", async () => {
  const realFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("no"); };
  const old = { u: process.env.SUPABASE_URL, k: process.env.SUPABASE_SECRET_KEY };
  process.env.SUPABASE_URL = "https://x.supabase.co"; process.env.SUPABASE_SECRET_KEY = "sb_secret_x";
  try {
    const r = res();
    await push({ method: "POST", headers: { authorization: "Bearer nope" } }, r);
    assert.equal(r.statusCode, 401);
    assert.equal(calls, 0);
  } finally { globalThis.fetch = realFetch; process.env.SUPABASE_URL = old.u; process.env.SUPABASE_SECRET_KEY = old.k; }
});

test("/api/refresh without the job secret runs nothing", async () => {
  const r = res();
  await refresh({ method: "POST", headers: {} }, r);
  assert.equal(r.statusCode, 401);
});

