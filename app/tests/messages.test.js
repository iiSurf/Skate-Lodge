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
  const keys = messageKeys(env), shut = lock(keys, 7, A, "See you at 11:30 ⛸️");
  assert.match(shut, /^1\.1\.[A-Za-z0-9_-]+$/);
  assert.equal(unlock(keys, 7, A, shut), "See you at 11:30 ⛸️");
  assert.notEqual(lock(keys, 7, A, "same"), lock(keys, 7, A, "same"));
  assert.equal(unlock(keys, 7, B, shut), null, "moved to another message");
  assert.equal(unlock(keys, 8, A, shut), null, "moved to another chat");
  assert.equal(unlock(messageKeys({ MESSAGES_KEY: key(1) }), 7, A, shut), null, "another key");
  const last = shut.at(-1) === "A" ? "Q" : "A", bent = shut.slice(0, 12) + (shut[12] === "A" ? "B" : "A") + shut.slice(13);
  assert.equal(unlock(keys, 7, A, bent), null, "one letter changed");
  for (const bad of ["", null, "1.1.", "plain", `1.9.${shut.slice(4)}`, shut.slice(0, -4) + last]) assert.equal(unlock(keys, 7, A, bad), null);
});

test("a new key locks new words and the old one still opens old ones", () => {
  const old = messageKeys(env), shut = lock(old, 7, A, "before");
  const both = messageKeys({ MESSAGES_KEY: `${key(2)},${env.MESSAGES_KEY}` });
  assert.equal(unlock(both, 7, A, shut), "before");
  assert.match(lock(both, 7, A, "after"), /^1\.2\./);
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
  assert.equal(unlock(messageKeys(env), 7, A, calls[0].args.p_body), "secret words");
});

test("sending: empty, too long and odd shapes never reach the database", async () => {
  for (const b of [{ words: " \n" }, { words: "x".repeat(2001) }, { words: "x", id: "1" }, { words: "x", chat: "7" }, { words: "x", chat: -1 }, { words: "x", thread: "no" }, { forward: 3 }]) {
    const { calls } = await withDb({ send_message: { ok: true } }, () => assert.rejects(act(env, TOKEN, { do: "send", chat: 7, id: A, ...b })));
    assert.equal(calls.length, 0, JSON.stringify(b));
  }
  await assert.rejects(act(env, "not-a-token", { do: "read", chat: 1 }), { status: 401 });
});

test("the longest message in the widest letters fits what the database takes", () => {
  assert.ok(lock(messageKeys(env), 7, A, "🎉".repeat(2000)).length <= 12000);
});

test("reading: words opened, locked ones never sent on, a broken one doesn't stop the rest", async () => {
  const keys = messageKeys(env);
  const rows = [
    { id: A, seq: 1, from: "glide_owl", body: lock(keys, 7, A, "hello"), forwarded: { id: B, chat: 3, from: "toe_pixel", body: lock(keys, 3, B, "first said") } },
    { id: B, seq: 2, from: "toe_pixel", body: lock(keys, 7, A, "moved") },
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
    assert.equal((await ask({ headers: { authorization: `Bearer ${TOKEN}`, "content-length": "9999999" } })).statusCode, 413);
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
const { readPlace, placeOf, rowsOf, dayWords, time, REACTIONS } = await import("../public/js/messages/model.js");
const { listWhen, lineWords, lineFrom, lookOf, lastReply } = await import("../public/js/messages/model.js");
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
  assert.deepEqual(rows.map((r) => (r.m ? `${r.m.id}${r.next ? "+" : ""}` : r.day)), ["Dec 20th", "1", "Dec 21st", "2", "Dec 22nd", "3", "4+", "5", "6"]);
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 30, 31].map((d) => dayWords(new Date(2026, 11, d), now)), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd", "30th", "31st"].map((d) => `Dec ${d}`));
  assert.equal(dayWords(new Date(2025, 0, 2), now), "Jan 2nd, 2025");
  assert.deepEqual([at(22, 13, 9), at(21, 13, 9), at(20, 13, 9)].map((t) => lastReply(t, now, "en-US")), ["Last reply today at 1:09 pm", "Last reply yesterday at 1:09 pm", "Last reply Dec 20th at 1:09 pm"]);
  assert.equal(time(at(22, 17, 2), "en-US"), "5:02 pm");
});

test("the same six reactions on the page and in the database; Report sits away from them", () => {
  const sql = file("supabase/migrations/0054_messages.sql"), list = `('${REACTIONS.map(([k]) => k).join("', '")}')`;
  assert.equal(sql.split(`emoji in ${list}`).length - 1, 1);
  assert.equal(sql.split(`p_emoji not in ${list}`).length - 1, 1);
  const js = file("public/js/messages.js"), main = js.slice(js.indexOf("const main = (from) => {"), js.indexOf("const rest = () => {"));
  assert.ok(main.includes("REACTIONS") && !/Report|Block/.test(main));
  assert.doesNotMatch(js + file("public/js/review.js"), /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
  assert.doesNotMatch(js + file("public/js/messages/api.js"), /localStorage|sessionStorage|indexedDB/);
});

test("any emoji: the page and the database (0095) both take every emoji there is, whole, and nothing else", async () => {
  const { firstEmoji, allEmoji, drawn } = await import("../public/js/messages/emoji.js");
  const sql = file("supabase/migrations/0095_any_emoji.sql"), u = (s) => s.replace(/\\U0*([0-9A-F]{4,6})|\\u([0-9A-F]{4})/g, (_, a, b) => `\\u{${a || b}}`);
  const flags = new RegExp(/~ '(\^\(A\[[^']+\)\$)'/.exec(sql)[1]), one = new RegExp(u([...sql.slice(sql.indexOf("else t ~ (")).split(" end, false)")[0].matchAll(/'([^']*)'/g)].map((m) => m[1]).join("")), "u");
  const letters = (s) => [...s].map((c) => String.fromCharCode(c.codePointAt(0) - 0x1f1e6 + 65)).join("");
  const takes = (s) => !s.includes("\u{1F595}") && (/^\p{Regional_Indicator}{2}$/u.test(s) ? flags.test(letters(s)) : one.test(s));
  const shown = allEmoji().flatMap(([, l]) => l);
  assert.ok(shown.length > 1300 && new Set(shown).size === shown.length && !shown.includes("\u{1F595}"), `${shown.length}`);
  const more = ["👍🏽", "❤️", "👨‍👩‍👧‍👦", "🧑🏿‍🚀", "🏳️‍🌈", "🏴󠁧󠁢󠁳󠁣󠁴󠁿", "7️⃣", "🇺🇸", "🇰🇷", "⛸️", "❤️‍🔥", "👩🏻‍❤️‍💋‍👨🏿"];
  for (const e of [...shown, ...more]) assert.ok(takes(e) && firstEmoji(e) === e, e);
  for (const e of ["", "a", "hi", "7", "#", "<b>", "🇫🇺", "🖕", "🖕🏽", "😀😀", "😀x", "👩‍🍆"]) assert.ok(!takes(e), e);
  /* Kept without U+FE0F, taken that way too, and drawn whole again. */
  for (const e of [...shown, ...more]) assert.ok(takes(e.replaceAll("\uFE0F", "")) && drawn(e.replaceAll("\uFE0F", "")) === e, `drawn ${e}`);
  assert.doesNotMatch(sql, /min\(r\.emoji\)/, "how it is kept never depends on what someone else put on");
  assert.equal(firstEmoji("so 👍🏽🎉 good"), "👍🏽");
  assert.equal(firstEmoji("words 12 #"), "");
});

test("alerts say only that there's a message, and open Messages", async () => {
  const { NEW_MESSAGE } = await import("../server/webpush.js");
  assert.equal(NEW_MESSAGE, '{"kind":"message"}');
  const sw = file("public/sw.js");
  assert.match(sw, /said\.kind === "message"\) \{\s+const at = said\.at === true;[^\n]*\s+e\.waitUntil\(self\.registration\.showNotification\("Skate Lodge", \{ body: at \? "Someone mentioned you in Skate Lodge" : "New message in Skate Lodge"/);
  assert.match(sw, /tag === "message" \|\| tag === "mention" \? "\/messages"/);
});

/* ---------- the new look: each chat's newest line (0069; design/new-look-rest-talk.jpg, 2026-12-24) ---------- */

test("the newest lines: opened with the chat each belongs to, cut to one line, and nothing else of the message goes out", async () => {
  const keys = messageKeys(env), at = "2026-12-24T18:01:00Z", long = `Hello\nthere ${"⛸️ ".repeat(200)}`;
  const row = (chat, id, words, more = {}) => ({ chat, id, at, mine: false, official: false, photo: false, forwarded: false, from: "mossy", body: words == null ? null : lock(keys, chat, id, words), ...more });
  const { out, calls } = await withDb({ newest_lines: { ok: true, lines: [row(7, A, long), row(8, B, null, { photo: true }), { ...row(9, A, "moved here"), chat: 10 }] } }, () => act(env, TOKEN, { do: "lines", chat: 99, who: "someone" }));
  assert.deepEqual(calls.map((c) => [c.name, c.args, c.headers.authorization]), [["newest_lines", {}, `Bearer ${TOKEN}`]], "asked once, as the caller, with nothing from the page");
  assert.ok(out.lines[0].words.startsWith("Hello there") && [...out.lines[0].words].length <= 90 && !JSON.stringify(out).includes('"body"'));
  assert.equal(out.lines[1].words, undefined);
  assert.ok(out.lines[2].broken && !("words" in out.lines[2]), "locked for another chat: it doesn't open");
  const off = await withDb({ newest_lines: { ok: false, why: "off" } }, () => act(env, TOKEN, { do: "lines" }));
  assert.deepEqual(off.out, { ok: false, why: "off" });
});

test("a chat's line in words: who, unless it's your friend's own chat, and what when there are no words", () => {
  const l = { from: "mossy", words: "8:15 tonight!" };
  assert.equal(lineWords(l), "mossy: 8:15 tonight!");
  assert.equal(lineWords(l, { dm: true }), "8:15 tonight!");
  assert.equal(lineWords({ ...l, mine: true }, { dm: true }), "You: 8:15 tonight!");
  assert.equal(lineWords(l, { name: () => "Mossy" }), "Mossy: 8:15 tonight!");
  assert.equal(lineWords({ from: "UWFS", official: true, words: "x" }, { name: () => "Mossy" }), "x", "never who pressed Send: the list marks it Official");
  assert.equal(lineWords({ from: "mossy", photo: true, words: "" }), "mossy: A photo");
  assert.equal(lineWords({ from: "mossy", broken: true }), "mossy: A message that can't be opened");
  const shown = [{ id: 1, at: "a", from: "mossy", words: "one\ntwo" }, { id: 2, at: "b", gone: "deleted" }];
  assert.deepEqual([lineFrom({ id: 5 }, shown).words, lineFrom({ id: 5 }, shown).chat, lineFrom({ id: 5 }, [])], ["one two", 5, null]);
});

test("the list's times: today's clock, this week's day, then the date", () => {
  const now = new Date(2026, 11, 24, 0, 30), on = (...a) => listWhen(new Date(2026, ...a), now, "en-US");
  assert.deepEqual([on(11, 24, 0, 5), on(11, 23, 23, 50), on(11, 18, 9), on(11, 17, 9), listWhen(new Date(2025, 11, 30), now, "en-US")], ["12:05 am", "Wed", "Fri", "Dec 17", "Dec 30, 2025"]);
});

test("a channel's picture comes from its name, and a locked one always shows a lock", () => {
  assert.deepEqual([lookOf({ name: "general" }), lookOf({ name: "competitions" }), lookOf({ name: "gear" }), lookOf({ name: "gear", locked: true }), lookOf()].map((x) => x[0]), ["hash", "trophy", "skate", "lock", "hash"]);
});

/* The box in a chat stopped staying at the bottom when a color was given the name its height used (found 2026-12-24). */
test("what the keyboard sets has a name no color uses", () => {
  const js = file("public/js/messages.js"), set = [...js.matchAll(/put\("(--[a-z-]+)"/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(set)].sort(), ["--keys", "--keys-lift", "--keys-pad", "--keys-top"]);
  assert.match(file("public/css/messages.css"), /\.ms-write \{ position: sticky; bottom: var\(--keys-lift, 0px\)/);
  for (const f of ["app", "frame", "desktop", "club", "team", "pond"]) for (const v of set) assert.ok(!file(`public/css/${f}.css`).includes(`${v}:`), `${f}.css sets ${v}`);
});

test("posting as the club always shows, with the plus open or not", () => {
  assert.match(file("public/js/messages.js"), /as\.hidden = !\(channel && chat\.as_club && \(toolsOn \|\| draft\.club\)\)/);
});

test("club members (0079): an address of their own, in the club's order, and nothing kept", async () => {
  assert.deepEqual(readPlace("#m=3"), { people: 3 });
  for (const bad of ["#m=0", "#m=x", "#m=3&x=1", "#m=1234567890123456"]) assert.deepEqual(readPlace(bad), {}, bad);
  const js = readFileSync(new URL("../public/js/messages/person.js", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML|localStorage|sessionStorage/);
  assert.match(js, /const main = p\.can_message \? big\("bubble", "Direct message"/, "the button follows the database's answer, never a guess about someone");
  assert.doesNotMatch(js, /under 18|age_band|turned (it )?off/i, "never says why someone can't be written to");
});

test("a class the Messages page puts on its body is never also a part's own style (seen 2026-12-24: the whole list was set in)", () => {
  const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), "utf8"), js = read("js/messages.js"), css = `${read("css/messages.css")}\n${read("css/desktop.css")}`;
  const names = [...js.matchAll(/document\.body\.classList\.(?:add|toggle)\("([a-z-]+)"/g)].map((m) => m[1]);
  assert.ok(names.includes("ms-none"));
  for (const n of names) assert.doesNotMatch(css, new RegExp(`(^|[},]\\s*)\\.${n}\\s*[{,]`, "m"), n);
});
