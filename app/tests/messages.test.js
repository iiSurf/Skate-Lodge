import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { act, lock, messageKeys, tidy, unlock } from "../server/messages.js";
import handler from "../api/messages.js";

const key = (n) => `${n}:${randomBytes(32).toString("base64url")}`;
const A = "10000000-0000-4000-8000-000000000001", B = "10000000-0000-4000-8000-000000000002";
const TOKEN = "aaa.bbb.ccc";
const env = { SUPABASE_URL: "https://example.test", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x", SUPABASE_SECRET_KEY: "sb_secret_x", MESSAGES_KEY: key(1) };

/* A stand-in database: notes every call and answers what it's told. */
async function withDb(answers, run) {
  const real = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, init) => {
    const name = String(url).split("/").pop();
    calls.push({ name, headers: init.headers, args: JSON.parse(init.body) });
    const a = answers[name];
    return a instanceof Response ? a : new Response(JSON.stringify(typeof a === "function" ? a(JSON.parse(init.body)) : a));
  };
  try {
    return { out: await run(), calls };
  } finally {
    globalThis.fetch = real;
  }
}

test("locked words open only with their key and on their own message", () => {
  const keys = messageKeys(env), shut = lock(keys, A, "See you at 11:30 ⛸️");
  assert.match(shut, /^1\.1\.[A-Za-z0-9_-]+$/);
  assert.equal(unlock(keys, A, shut), "See you at 11:30 ⛸️");
  assert.notEqual(lock(keys, A, "same"), lock(keys, A, "same"));
  assert.equal(unlock(keys, B, shut), null, "moved to another message");
  assert.equal(unlock(messageKeys({ MESSAGES_KEY: key(1) }), A, shut), null, "another key");
  const last = shut.at(-1) === "A" ? "Q" : "A", bent = shut.slice(0, 12) + (shut[12] === "A" ? "B" : "A") + shut.slice(13);
  assert.equal(unlock(keys, A, bent), null, "one letter changed");
  for (const bad of ["", null, "1.1.", "plain", `1.9.${shut.slice(4)}`, shut.slice(0, -4) + last]) assert.equal(unlock(keys, A, bad), null);
});

test("a new key locks new words and the old one still opens old ones", () => {
  const old = messageKeys(env), shut = lock(old, A, "before");
  const both = messageKeys({ MESSAGES_KEY: `${key(2)},${env.MESSAGES_KEY}` });
  assert.equal(unlock(both, A, shut), "before");
  assert.match(lock(both, A, "after"), /^1\.2\./);
});

test("no key, a short key, or the same number twice: nothing runs", () => {
  for (const k of ["", "1:short", `${key(1)},${key(1)}`, "x"]) assert.throws(() => messageKeys({ MESSAGES_KEY: k }), /No messages key/);
});

test("invisible and turned-around letters go; emoji and new lines stay", () => {
  assert.equal(tidy("  a\u202eb\u0000c\r\nd\n\n\n\n\n\ne 👩🏽‍🚀 ⛸️ "), "abc\nd\n\n\ne 👩🏽‍🚀 ⛸️");
  assert.equal(tidy("\u200e\u202e \n"), "");
  assert.equal(tidy({ a: 1 }), "");
  assert.equal(tidy("x\ud800"), "x\ufffd");
});

test("sending: the database gets locked words, with the caller's own sign-in and never the server's key", async () => {
  const { out, calls } = await withDb({ send_message: { ok: true } }, () => act(env, TOKEN, { do: "send", chat: 7, id: A, words: "secret words" }));
  assert.deepEqual(out, { ok: true, why: undefined });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].headers.authorization, `Bearer ${TOKEN}`);
  assert.equal(calls[0].headers.apikey, "sb_publishable_x");
  assert.ok(!JSON.stringify(calls).includes("secret words") && !JSON.stringify(calls).includes("sb_secret"));
  assert.equal(unlock(messageKeys(env), A, calls[0].args.p_body), "secret words");
});

test("sending: empty, too long and odd shapes never reach the database", async () => {
  for (const b of [{ words: " \n" }, { words: "x".repeat(2001) }, { words: "x", id: "1" }, { words: "x", chat: "7" }, { words: "x", chat: -1 }, { words: "x", thread: "no" }, { forward: 3 }]) {
    const { calls } = await withDb({ send_message: { ok: true } }, () => assert.rejects(act(env, TOKEN, { do: "send", chat: 7, id: A, ...b })));
    assert.equal(calls.length, 0, JSON.stringify(b));
  }
  await assert.rejects(act(env, "not-a-token", { do: "read", chat: 1 }), { status: 401 });
});

test("the longest message in the widest letters fits what the database takes", () => {
  assert.ok(lock(messageKeys(env), A, "🎉".repeat(2000)).length <= 12000);
});

test("reading: words opened, locked ones never sent on, a broken one doesn't stop the rest", async () => {
  const keys = messageKeys(env);
  const rows = [
    { id: A, seq: 1, from: "glide_owl", body: lock(keys, A, "hello"), forwarded: { id: B, from: "toe_pixel", body: lock(keys, B, "first said") } },
    { id: B, seq: 2, from: "toe_pixel", body: lock(keys, A, "moved") },
    { id: B, seq: 3, gone: "deleted" },
    { id: A, seq: 4, body: null, from: "x", forwarded: { gone: true } },
  ];
  const { out } = await withDb({ read_chat: { ok: true, root: null, messages: rows, people: {} } }, () => act(env, TOKEN, { do: "read", chat: 7 }));
  assert.equal(out.messages[0].words, "hello");
  assert.deepEqual(out.messages[0].forwarded, { from: "toe_pixel", words: "first said" });
  assert.equal(out.messages[1].broken, true);
  assert.equal(out.messages[2].gone, "deleted");
  assert.deepEqual(out.messages[3].forwarded, { gone: true });
  assert.ok(!JSON.stringify(out).includes('"body"'));
});

test("the address: refuses other methods, no sign-in and big bodies, and logs no words", async () => {
  const ask = async (req) => {
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = JSON.parse(b); } };
    await handler({ headers: {}, method: "POST", ...req }, res);
    return res;
  };
  const before = { ...process.env }, log = console.log, said = [];
  Object.assign(process.env, env);
  console.log = (...a) => said.push(a.join(" "));
  try {
    assert.equal((await ask({ method: "GET" })).statusCode, 405);
    assert.equal((await ask({ body: { do: "read", chat: 1 } })).statusCode, 401);
    assert.equal((await ask({ headers: { authorization: `Bearer ${TOKEN}`, "content-length": "99999" } })).statusCode, 413);
    const { out } = await withDb({ send_message: new Response("no", { status: 500 }) }, () => ask({ headers: { authorization: `Bearer ${TOKEN}` }, body: { do: "send", chat: 7, id: A, words: "private thing" } }));
    assert.equal(out.statusCode, 500);
    assert.equal(out.headers["cache-control"], "no-store");
    const no = await withDb({ read_chat: new Response("no", { status: 403 }) }, () => ask({ headers: { authorization: `Bearer ${TOKEN}` }, body: { do: "read", chat: 1 } }));
    assert.equal(no.out.statusCode, 401);
    delete process.env.MESSAGES_KEY;
    assert.equal((await ask({ headers: { authorization: `Bearer ${TOKEN}` }, body: { do: "read", chat: 1 } })).statusCode, 500);
  } finally {
    console.log = log;
    for (const k of Object.keys(env)) k in before ? (process.env[k] = before[k]) : delete process.env[k];
  }
  assert.ok(said.length && !said.join().includes("private thing") && !said.join().includes(TOKEN));
});

/* ---------- the page ---------- */
const { readPlace, placeOf, rowsOf, dayWords, time, laidOver, REACTIONS } = await import("../public/js/messages/model.js");
const { readFileSync } = await import("node:fs");
const file = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the address: only exact shapes are read, and each one comes back the same", () => {
  assert.deepEqual(readPlace("#u=glide_owl"), { friend: "glide_owl" });
  for (const p of [{ chat: 12, thread: null }, { chat: 12, thread: A }, { chat: 3, thread: null, forward: A }, { chat: 3, thread: B, report: A }]) assert.deepEqual(readPlace(placeOf(p)), p);
  for (const bad of ["", "#c=0", "#c=1e3", "#c=12&t=x", "#u=<b>", "#c=12&x=1", `#c=1&f=${A}&r=${B}`, "#c=1234567890123456"]) assert.deepEqual(readPlace(bad), {}, bad);
});

test("a day above each day's first message, midnight starts a new one, and quick ones sit together", () => {
  const now = new Date(2026, 11, 22, 18), at = (d, h, m) => new Date(2026, 11, d, h, m).toISOString();
  const rows = rowsOf([
    { id: 1, from: "a", at: at(20, 19, 41) }, { id: 2, from: "a", at: at(21, 23, 59) }, { id: 3, from: "a", at: at(22, 0, 1) },
    { id: 4, from: "a", at: at(22, 0, 3) }, { id: 5, from: "b", at: at(22, 0, 4) }, { id: 6, from: "b", at: at(22, 0, 40) },
  ], now);
  assert.deepEqual(rows.map((r) => (r.m ? `${r.m.id}${r.next ? "+" : ""}` : r.day)), ["Sunday, December 20", "1", "Yesterday · Monday, December 21", "2", "Today · Tuesday, December 22", "3", "4+", "5", "6"]);
  assert.match(dayWords(new Date(2025, 0, 2), now), /2025/);
  assert.equal(time(at(22, 17, 2), "en-US"), "5:02 pm");
});

test("a fresh look replaces its own stretch, so a deleted message goes and older ones stay", () => {
  const m = (...n) => n.map((seq) => ({ seq }));
  assert.deepEqual(laidOver(m(1, 2, 3, 4, 5), m(3, 5, 6), true), m(1, 2, 3, 5, 6));
  assert.deepEqual(laidOver(m(1, 2), m(2), false), m(2));
  assert.deepEqual(laidOver(m(1), [], false), []);
});

test("the same six reactions on the page and in the database; Report sits away from them", () => {
  const sql = file("supabase/migrations/0054_messages.sql"), list = `('${REACTIONS.map(([k]) => k).join("', '")}')`;
  assert.equal(sql.split(`emoji in ${list}`).length - 1, 1);
  assert.equal(sql.split(`p_emoji not in ${list}`).length - 1, 1);
  const js = file("public/js/messages.js"), main = js.slice(js.indexOf("const main = () => {"), js.indexOf("const rest = () => {"));
  assert.ok(main.includes("REACTIONS") && !/Report|Block/.test(main));
  assert.doesNotMatch(js + file("public/js/review.js"), /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
  assert.doesNotMatch(js + file("public/js/messages/api.js"), /localStorage|sessionStorage|indexedDB/);
});

test("alerts say only that there's a message, and open Messages", async () => {
  const { NEW_MESSAGE } = await import("../server/webpush.js");
  assert.equal(NEW_MESSAGE, '{"kind":"message"}');
  const sw = file("public/sw.js");
  assert.match(sw, /said\.kind === "message"\) \{\s+e\.waitUntil\(self\.registration\.showNotification\("Skate Lodge", \{ body: "New message in Skate Lodge"/);
  assert.match(sw, /tag === "message" \? "\/messages"/);
});
