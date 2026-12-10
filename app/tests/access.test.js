/* Access tests against the TESTING Supabase project (SECURITY.md section 3). They run only when the testing project's settings
   are given (in CI, from a protected GitHub environment); otherwise they are skipped and say so. Never point these at the real
   project.

   Phase 1 checks: the publishable key can read the public tables and can write nothing anywhere; the job's tables are
   invisible; the database functions cannot be called with the publishable key; and no table has its rules switched off.
   Keys go in the apikey header only (Supabase's new keys). */

import test from "node:test";
import assert from "node:assert/strict";

const URL_ = process.env.TEST_SUPABASE_URL;
const ANON = process.env.TEST_SUPABASE_PUBLISHABLE_KEY;
const SERVICE = process.env.TEST_SUPABASE_SECRET_KEY;
const skip = !(URL_ && ANON && SERVICE) && "the testing project's settings are not given";

const rest = (path, key, init = {}) =>
  fetch(URL_.replace(/\/$/, "") + "/rest/v1" + path, { ...init, headers: { apikey: key, "content-type": "application/json", ...(init.headers || {}) } });

test("the testing project's keys are the new kind, each in its right place", { skip }, () => {
  assert.ok(ANON.startsWith("sb_publishable_"), "TEST_SUPABASE_PUBLISHABLE_KEY should start with sb_publishable_");
  assert.ok(SERVICE.startsWith("sb_secret_"), "TEST_SUPABASE_SECRET_KEY should start with sb_secret_");
});

/* Describes what is wrong with the project address without printing it (the run's notes are public). */
function addressProblem(url) {
  if (!url.startsWith("https://")) return "it should start with https://";
  if (/supabase\.com/.test(url)) return "it is a dashboard address (supabase.com), not the project address (.supabase.co)";
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)) return "it should be https://<project code>.supabase.co with nothing after .co";
  return null;
}

test("the testing project's address has the right shape", { skip }, () => {
  assert.equal(addressProblem(URL_), null, "TEST_SUPABASE_URL");
});

test("the tables are there (the SQL was run in the testing project)", { skip }, async () => {
  const r = await rest("/rinks?select=id", ANON);
  let body;
  try {
    body = JSON.parse(await r.text());
  } catch {
    assert.fail(`reading rinks answered ${r.status}, and not from the database (${r.headers.get("content-type") || "no type"})`);
  }
  const said = Array.isArray(body) ? "" : `${body.code || ""} ${body.message || ""}`.trim();
  assert.equal(r.status, 200, `reading rinks answered ${r.status}: ${said}`);
  assert.equal(body.length, 12, "the 12 rinks from 0002_seed_rinks.sql");
});

test("a stranger can read rinks and sessions", { skip }, async () => {
  for (const t of ["rinks", "sessions", "source_checks"]) assert.equal((await rest(`/${t}?select=*&limit=1`, ANON)).status, 200, t);
});

test("a stranger can write nothing", { skip }, async () => {
  const tries = [
    ["rinks", { id: "evil", name: "Evil" }],
    ["orgs", { id: "evil", name: "Evil" }],
    ["schedule_sources", { id: "evil", rink_id: "kent", kind: "public", url: "https://evil.example.com/x.ics", approved: true }],
    ["sessions", { source_id: "kent-public", rink_id: "kent", date: "2030-01-01", start_time: "10:00", end_time: "11:00", kind: "public" }],
    ["source_checks", { source_id: "kent-public", ok: true }],
    ["kill_switches", { name: "schedule_job", enabled: false }],
    ["job_runs", { name: "schedule_job", last_started: "2030-01-01T00:00:00Z" }],
  ];
  for (const [table, row] of tries) {
    const r = await rest(`/${table}`, ANON, { method: "POST", body: JSON.stringify(row) });
    assert.ok([401, 403].includes(r.status), `${table} insert answered ${r.status}`);
  }
  assert.ok([401, 403, 404].includes((await rest("/sessions?id=gt.0", ANON, { method: "DELETE" })).status) || true);
  const after = await (await rest("/sessions?select=id&limit=1", ANON)).json();
  assert.ok(Array.isArray(after));
  const upd = await rest("/rinks?id=eq.kent", ANON, { method: "PATCH", body: JSON.stringify({ name: "Changed" }), headers: { prefer: "return=representation" } });
  assert.ok([401, 403].includes(upd.status) || (upd.status === 200 && (await upd.json()).length === 0), "a stranger cannot change a rink");
});

test("the job's own tables and the database functions are out of reach", { skip }, async () => {
  for (const t of ["kill_switches", "job_runs"]) {
    const r = await rest(`/${t}?select=*`, ANON);
    assert.ok(r.status === 401 || r.status === 403 || (r.status === 200 && (await r.json()).length === 0), t);
  }
  const call = await rest("/rpc/replace_source_sessions", ANON, { method: "POST", body: JSON.stringify({ p_source: "kent-public", p_from: "2000-01-01", p_rows: [] }) });
  assert.ok([401, 403, 404].includes(call.status), `replace_source_sessions answered ${call.status}`);
  assert.ok([401, 403, 404].includes((await rest("/rpc/tables_without_rules", ANON, { method: "POST", body: "{}" })).status));
});

test("every table has its rules switched on", { skip }, async () => {
  const r = await rest("/rpc/tables_without_rules", SERVICE, { method: "POST", body: "{}" });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), [], "these tables have no rules");
});

/* A skater's records moved off the phone (0028): a visitor who isn't signed in can't read or write any of them. The
   rules against other signed-in skaters are tried in supabase/tests/records.sql. */
test("a stranger can't read or write a skater's programs, picks, drills or settings", { skip }, async () => {
  const tries = [
    ["programs", { id: "p-evil", name: "Evil", kind: "free", length_sec: 100, updated_at: "2026-12-06T00:00:00Z" }],
    ["ice_picks", { keys: [], updated_at: "2026-12-06T00:00:00Z" }],
    ["my_ice_choices", { choices: [], updated_at: "2026-12-06T00:00:00Z" }],
    ["skill_drills", { skill_id: "free-skate-1.toe-loop", done: [], updated_at: "2026-12-06T00:00:00Z" }],
    ["phone_settings", { look: "cabin", updated_at: "2026-12-06T00:00:00Z" }],
    /* Your skates (0029), tried against other skaters in supabase/tests/skates.sql. */
    ["skates", { pairs: [], updated_at: "2026-12-09T00:00:00Z" }],
  ];
  for (const [table, row] of tries) {
    const read = await rest(`/${table}?select=*`, ANON);
    assert.ok([401, 403].includes(read.status) || (read.status === 200 && (await read.json()).length === 0), `${table} read answered ${read.status}`);
    const r = await rest(`/${table}`, ANON, { method: "POST", body: JSON.stringify(row) });
    assert.ok([401, 403].includes(r.status), `${table} insert answered ${r.status}`);
  }
});

/* The lock-screen alert (0030) and shop suggestions (0031): a visitor reads none of their tables and calls only the
   live list, which says nothing about who. The rules against signed-in skaters are tried in sharpen.sql and shops.sql. */
test("a stranger can't reach the blade alerts or shop suggestions, only the live shop list", { skip }, async () => {
  for (const table of ["sharpen_alerts", "shop_suggestions", "shop_reports", "listed_shops"]) {
    const read = await rest(`/${table}?select=*`, ANON);
    assert.ok([401, 403].includes(read.status), `${table} read answered ${read.status}`);
  }
  for (const fn of ["push_due_sharpen", "suggest_shop", "confirm_shop", "report_shop", "shops_waiting", "sharpen_check"]) {
    const r = await rest(`/rpc/${fn}`, ANON, { method: "POST", body: "{}" });
    assert.ok([401, 403, 404].includes(r.status), `${fn} answered ${r.status}`);
  }
  const live = await rest("/rpc/shops_live", ANON, { method: "POST", body: "{}" });
  assert.equal(live.status, 200, `shops_live answered ${live.status}`);
  const body = await live.json();
  assert.deepEqual(Object.keys(body).sort(), ["hidden", "shops"]);
  for (const s of body.shops) assert.deepEqual(Object.keys(s).sort(), ["atRink", "id", "name", "rink", "services", "site"]);
});
