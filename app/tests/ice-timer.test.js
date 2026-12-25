/* The database's timer starts the ice times' jobs with a ticket (0082, server/tickets.js). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import refresh from "../api/refresh.js";
import kraken from "../api/kraken-calendar.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const T = "ab".repeat(32);

async function withSite(answer, run) {
  const before = { ...process.env }, real = globalThis.fetch, asked = [];
  Object.assign(process.env, { SUPABASE_URL: "https://bxwnpefnmlmvmwglrely.supabase.co", SUPABASE_SECRET_KEY: "sb_secret_test", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test", JOB_SECRET: "a-long-made-up-job-secret" });
  globalThis.fetch = async (u, i) => {
    asked.push([String(u).split("/").pop(), i?.body]);
    Object.defineProperty(asked, "last", { value: { u: String(u), ...i }, configurable: true });
    return answer(String(u), asked.length);
  };
  const call = async (handler, auth, extra) => {
    const res = { setHeader() {}, end(b) { this.body = String(b ?? ""); } };
    await handler({ method: "POST", url: "/", headers: { authorization: auth, "content-type": "application/json" }, on() { throw new Error("the body was read"); } }, res, extra);
    return { code: res.statusCode, body: res.body };
  };
  try {
    await run(call, asked);
  } finally {
    globalThis.fetch = real;
    for (const k of Object.keys(process.env)) if (!(k in before)) delete process.env[k];
    Object.assign(process.env, before);
  }
}

test("a spent, made-up or odd ticket gets 401, and an odd one never reaches the database", async () => {
  await withSite(() => new Response("false"), async (call, asked) => {
    for (const [handler, job] of [[refresh, "refresh"], [kraken, "kraken-calendar"]]) {
      asked.length = 0;
      assert.equal((await call(handler, `Ticket ${T}`)).code, 401);
      assert.deepEqual(asked, [["take_job_ticket", JSON.stringify({ p_job: job, p_ticket: T })]], "asked for its own job, and nothing after");
      const { u, method, headers } = asked.last;
      assert.deepEqual([u, method, headers.apikey, headers.authorization, headers["content-type"]], ["https://bxwnpefnmlmvmwglrely.supabase.co/rest/v1/rpc/take_job_ticket", "POST", "sb_secret_test", "Bearer sb_secret_test", "application/json"]);
      for (const bad of [`Ticket ${T}0`, `Ticket ${T.slice(1)}`, "Ticket ", `Ticket ${T.toUpperCase()}`, `Bearer ${T}`, undefined]) assert.equal((await call(handler, bad)).code, 401, String(bad));
      assert.equal(asked.length, 1);
    }
  });
  await withSite(() => new Response("true", { status: 500 }), async (call) => assert.equal((await call(refresh, `Ticket ${T}`)).code, 401, "a database in trouble lets nobody in"));
  await withSite(() => { throw new TypeError("no signal"); }, async (call) => assert.equal((await call(kraken, `Ticket ${T}`)).code, 401));
});

test("a real ticket starts the Kraken read, its body is never looked at, and the answer says only that it ran", async () => {
  const store = { switchOn: async (n) => (store.asked = n, false) };
  await withSite(() => new Response("true"), async (call) => {
    assert.deepEqual(await call(kraken, `Ticket ${T}`, { store }), { code: 200, body: '{"ok":true}' });
    assert.equal(store.asked, "page_reader", "the read ran, and its switch still decides");
  });
});

test("a real ticket runs the refresh job, and its answer has no results in it", async () => {
  await withSite((u) => new Response(/take_job_ticket|claim/.test(u) ? "true" : "[]", { headers: { "content-type": "application/json" } }), async (call, asked) => {
    const r = await call(refresh, `Ticket ${T}`);
    assert.ok(asked.length > 1, "the job went on to the database");
    assert.deepEqual(r, { code: 200, body: '{"ok":true}' });
  });
});

test("0082: uneven minutes, never midnight in Seattle, a fixed address, and ready.sql and CI know it", () => {
  const sql = read("supabase/migrations/0082_ice_timer.sql");
  const times = [...sql.matchAll(/cron\.schedule\('([a-z-]+)-\d', '(\d+) (\d+) \* \* \*', 'select public\.start_job\(''([a-z-]+)''\)'\)/g)];
  assert.deepEqual(times.map((t) => `${t[1]} ${t[4]}`), [...Array(4).fill("ice-times refresh"), ...Array(3).fill("kraken-times kraken-calendar")]);
  for (const [, , min, hour] of times) {
    assert.ok(+min % 5 !== 0, "not the reminders' minute");
    assert.ok(![7, 8].includes(+hour), "never midnight, summer or winter");
  }
  assert.equal((read("../.github/workflows/refresh.yml").match(/- cron:/g) || []).length, 1, "the spare, once a day");
  assert.match(sql, /url := 'https:\/\/skate-lodge\.vercel\.app\/api\/' \|\| p_job/);
  assert.equal((sql.match(/security definer set search_path = ''/g) || []).length, 2);
  assert.match(read("supabase/checks/ready.sql"), /\(104, 'Scheduled: ice times read four times a day/);
  assert.ok(read("../.github/workflows/ci.yml").includes("supabase/tests/ice_timer.sql"));
});
