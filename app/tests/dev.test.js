/* The local server (tools/dev.mjs), started for real on a free port: a malformed address must not stop it (bug hunt,
   2026-12-04). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { request } from "node:http";

const get = (port, path) => new Promise((resolve, reject) => {
  const r = request({ host: "127.0.0.1", port, path, method: "GET" }, (res) => {
    res.resume();
    res.on("end", () => resolve(res.statusCode));
  });
  r.on("error", reject);
  r.end();
});

test("a malformed address gets 400 and the server keeps serving", async () => {
  const port = 20000 + Math.floor(Math.random() * 20000);
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (/^SUPABASE_|^GOOGLE_|^VAPID_/.test(k)) delete env[k];
  const child = spawn(process.execPath, ["tools/dev.mjs", String(port)], { cwd: new URL("..", import.meta.url), env, stdio: ["ignore", "pipe", "pipe"] });
  try {
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error("dev server didn't start")), 8000);
      child.stdout.on("data", (b) => /127\.0\.0\.1|localhost|listening|http:/i.test(String(b)) && (clearTimeout(t), resolve()));
      child.on("exit", (c) => reject(new Error(`dev server stopped (${c})`)));
    });
    assert.equal(await get(port, "/%"), 400);
    assert.equal(await get(port, "/%E0%A4%A"), 400);
    assert.equal(child.exitCode, null, "still running");
    assert.equal(await get(port, "/"), 200);
  } finally {
    child.kill();
  }
});
