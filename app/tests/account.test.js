/* Signing up: the breached-password check (which must never send the password), the password rules, and the config the
   page is given. */

import test from "node:test";
import assert from "node:assert/strict";
import { cleanPrefix, prefixFromUrl, rangeFor, RANGE_URL, MIN_LINES } from "../api/pwned.js";
import { accountsConfig } from "../api/config.js";
import { breachCount, sha1Hex, passwordProblem } from "../public/js/account/breach.js";

test("the SHA-1 is worked out the standard way", async () => {
  assert.equal(await sha1Hex("password"), "5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8");
});

test("only 5 characters of the fingerprint leave the phone, never the password", async () => {
  const seen = [];
  const count = await breachCount("correct horse battery staple", async (prefix) => {
    seen.push(prefix);
    return { ok: true, text: async () => `${"0".repeat(35)}:0` };
  });
  assert.equal(count, 0);
  assert.equal(seen.length, 1);
  assert.match(seen[0], /^[0-9A-F]{5}$/);
  assert.ok(!seen[0].includes("correct"));
});

test("a breached password is found from the list, a new one isn't, and a failed check says so", async () => {
  const hash = await sha1Hex("password");
  const list = `${"0".repeat(35)}:0\n${hash.slice(5)}:9659365\n${"F".repeat(35)}:2`;
  assert.equal(await breachCount("password", async () => ({ ok: true, text: async () => list })), 9659365);
  assert.equal(await breachCount("a quite unusual skating phrase", async () => ({ ok: true, text: async () => list })), 0);
  assert.equal(await breachCount("x".repeat(12), async () => ({ ok: false })), null);
  assert.equal(await breachCount("x".repeat(12), async () => { throw new Error("offline"); }), null);
});

test("an answer with nothing of the right shape is a failed check, never \"not found\" (the review of 2026-11-29)", async () => {
  for (const body of ["", "\n\n", "<html>oops</html>", "5baa61e4c9b93f3f0682250b6cf8331b7ee68fd8:9"]) {
    assert.equal(await breachCount("password", async () => ({ ok: true, text: async () => body })), null, JSON.stringify(body));
  }
});

test("the server takes only five hex characters, and asks one fixed address with padding", async () => {
  assert.equal(cleanPrefix("5baa6"), "5BAA6");
  for (const bad of ["5BAA", "5BAA61", "ZZZZZ", "../..", "5BAA6?x=1", "", null, "\ufb00\ufb00a", "5BAA6\n"]) assert.equal(cleanPrefix(bad), null, JSON.stringify(bad));
  /* The whole question is exactly prefix=XXXXX: nothing added, so nobody can dress up the same question as a new one. */
  assert.equal(prefixFromUrl("/api/pwned?prefix=5BAA6"), "5BAA6");
  for (const bad of ["/api/pwned?prefix=5BAA6&x=1", "/api/pwned?x=1&prefix=5BAA6", "/api/pwned?prefix=%EF%AC%80%EF%AC%80a", "/api/pwned", "/api/pwned?prefix=5BAA6&prefix=00000"]) {
    assert.equal(prefixFromUrl(bad), null, bad);
  }
  let asked;
  const good = Array.from({ length: 820 }, (_, i) => `${i.toString(16).toUpperCase().padStart(35, "0")}:${i % 3}`);
  const text = await rangeFor("5BAA6", async (url, opts) => {
    asked = { url, opts };
    return { text: [good[0], "<script>", ...good.slice(1), "not a line"].join("\r\n") };
  });
  assert.equal(asked.url, RANGE_URL + "5BAA6");
  assert.equal(asked.opts.headers["add-padding"], "true");
  assert.equal(asked.opts.maxRedirects, 0);
  assert.ok(asked.opts.maxBytes <= 256 * 1024);
  assert.equal(text, good.join("\n"), "only well-formed lines are passed on");
});

test("an upstream answer with too few lines is refused, so it can't let every password through", async () => {
  const few = Array.from({ length: MIN_LINES - 1 }, () => `${"A".repeat(35)}:1`).join("\n");
  await assert.rejects(rangeFor("5BAA6", async () => ({ text: few })), /didn't look like/);
  await assert.rejects(rangeFor("5BAA6", async () => ({ text: "" })), /didn't look like/);
});

test("password rules: long beats clever, and not your name or email", () => {
  assert.match(passwordProblem("short"), /10 characters/);
  assert.equal(passwordProblem("three blue skates"), null, "words with spaces are fine, no symbols needed");
  assert.match(passwordProblem("icefan2026pass", { username: "icefan" }), /username/);
  assert.match(passwordProblem("skater.onerocks", { email: "skater.one@example.com" }), /email/);
  assert.match(passwordProblem("aaaaaaaaaaaa"), /repeated/);
  assert.match(passwordProblem("x".repeat(80)), /72/);
});

test("the page is given the project's address and publishable key only, and nothing when they're missing or odd", () => {
  const env = { SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co/", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_made-up-0123", SUPABASE_SECRET_KEY: "sb_secret_made-up-0123" };
  const c = accountsConfig(env);
  assert.deepEqual(c, { accounts: true, supabaseUrl: "https://abcdefghijklmnopqrst.supabase.co", publishableKey: "sb_publishable_made-up-0123" });
  assert.ok(!JSON.stringify(c).includes("sb_secret"), "the secret key is never sent");
  /* This computer with no settings: the made-up accounts for coach clips (server/clips.js); never on Vercel. */
  assert.deepEqual(accountsConfig({ SKATE_LODGE_LOCAL: "1" }), { accounts: false, localClips: true }, "only tools/dev.mjs sets this");
  assert.deepEqual(accountsConfig({}), { accounts: false });
  assert.deepEqual(accountsConfig({ VERCEL: "1" }), { accounts: false });
  assert.deepEqual(accountsConfig({ VERCEL_ENV: "preview", SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co" }), { accounts: false });
  assert.deepEqual(accountsConfig({ ...env, SUPABASE_URL: "https://evil.example.com" }), { accounts: false });
  assert.throws(() => accountsConfig({ ...env, SUPABASE_PUBLISHABLE_KEY: "sb_secret_made-up" }), /not a publishable key/);
});

import { readFileSync, readdirSync } from "node:fs";
import { sessionRow, entryRows, jumpRow, sessionFromRows, jumpFromRow } from "../public/js/account/sync.js";

const SESSION_COLS = ["id", "date", "minutes", "note", "saved_at", "rink_id", "rink_name", "before_account", "skates_id", "timed"].sort();
const ENTRY_COLS = ["session_id", "position", "skill_id", "stars", "note", "landed", "two_footed", "stepped_out", "under_rotated", "popped", "fell", "target_landed", "target_of", "target_stars"].sort();
const JUMP_COLS = ["id", "jump", "level", "tried", "outcome", "note", "filmed_at", "rink_id", "rink_name", "fps", "rough", "turns", "turns_low", "turns_high", "clear", "share", "ms_per_frame", "points", "saved_at", "before_account"].sort();

const session = {
  id: "s-1", date: "2026-11-29", minutes: 60, note: "good night", savedAt: "2026-11-29T20:30:00.000Z", rink: { id: "kent", name: "Kent Valley Ice Centre" },
  entries: [
    { skillId: "pre-free-skate.waltz-jump", tries: { landed: 3, "two-footed": 1, "stepped-out": 0, "under-rotated": 0, popped: 0, fell: 1 }, stars: 0, target: { landed: 3, of: 5 }, note: "" },
    { skillId: "pre-free-skate.one-foot-upright-spin", tries: null, stars: 4, target: { stars: 4 }, note: "centred" },
  ],
};

test("sync sends only the allowed fields for the practice log, and a session comes back the same", () => {
  const row = sessionRow(session, "2026-12-01T00:00:00Z");
  assert.deepEqual(Object.keys(row).sort(), SESSION_COLS);
  assert.equal(row.before_account, true, "logged before the account was made: marked, so it earns nothing");
  assert.equal(sessionRow(session, "2026-11-01T00:00:00Z").before_account, false);
  const rows = entryRows(session);
  for (const r of rows) assert.deepEqual(Object.keys(r).sort(), ENTRY_COLS);
  const back = sessionFromRows(row, rows.map((r) => ({ ...r })));
  assert.deepEqual(back, { id: session.id, date: session.date, minutes: 60, note: "good night", savedAt: session.savedAt, skates: "", timed: false, rink: session.rink, entries: session.entries });
  /* The pair it was skated in, and whether New ice session timed it, go and come back (the owner, 2026-12-09). */
  const timed = sessionRow({ ...session, skates: "pair-1", timed: true }, "2026-11-01T00:00:00Z");
  assert.equal(timed.skates_id, "pair-1");
  assert.equal(timed.timed, true);
  assert.equal(sessionFromRows(timed, []).skates, "pair-1");
});

test("sync sends a Jump Lab result as words and numbers, with the skeleton points, and never the clip", () => {
  const jump = {
    id: 7, jump: "salchow", level: 1, tried: 1, outcome: "landed", note: "first!", savedAt: "2026-11-29T20:31:00.000Z", when: "2026-11-29T12:31",
    rink: { id: "kent", name: "Kent Valley Ice Centre" }, hasClip: true,
    measured: { fps: 60, rough: false, turns: 1.1, turnsLow: 1, turnsHigh: 2, clear: true, share: 0.28, msPerFrame: 56 },
    points: { w: 1080, h: 1920, fps: 60, from: 0, frames: [Array.from({ length: 33 }, () => [0.123456, "0.5", 1]), null, "junk"] },
  };
  const row = jumpRow(jump, "2026-11-01T00:00:00Z");
  assert.deepEqual(Object.keys(row).sort(), JUMP_COLS);
  assert.ok(!JSON.stringify(row).includes("hasClip"), "nothing about the clip");
  assert.deepEqual(row.points.frames[0][0], [0.1235, 0.5, 1], "points are plain numbers");
  assert.equal(row.points.frames[1], null);
  assert.equal(row.points.frames[2], null, "anything that isn't a frame of 33 points is dropped");
  const back = jumpFromRow({ ...row, user_id: "u" });
  assert.equal(back.points.frames.length, 3, "the points come back, so cards and ghosts work on a new phone");
  assert.equal(back.hasClip, false);
  assert.equal(back.measured.turnsHigh, 2);
  assert.equal(back.rink.name, "Kent Valley Ice Centre");
});

test("the sync code never touches the clip store", () => {
  const src = readFileSync(new URL("../public/js/account/sync.js", import.meta.url), "utf8");
  assert.ok(!/getClip|"clips"|objectStore\(/.test(src), "sync.js must not read clips");
});

import { pushAllowed, allRows, syncNow } from "../public/js/account/sync.js";

test("a phone sends its own log to an account only after the skater says yes (the review of 2026-11-29)", async () => {
  assert.equal(pushAllowed(null, "u1"), false, "never synced on this phone: ask first");
  assert.equal(pushAllowed({ user: "u2" }, "u1"), false, "last synced with another account: ask first");
  assert.equal(pushAllowed({ user: "u1" }, "u1"), true);
  /* Without a yes, the sync stops before touching the account at all. */
  const sb = {
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: () => { throw new Error("the account was touched"); },
  };
  assert.deepEqual(await syncNow(sb), { ask: true, up: 0, down: 0 });
});

test("rows are read a page at a time, past Supabase's 1,000-row answer", async () => {
  const asked = [];
  const rows = await allRows(async (a, b) => {
    asked.push([a, b]);
    return { data: Array.from({ length: a < 2000 ? 1000 : 5 }, (_, i) => a + i), error: null };
  });
  assert.equal(rows.length, 2005);
  assert.deepEqual(asked, [[0, 999], [1000, 1999], [2000, 2999]]);
  await assert.rejects(allRows(async () => ({ data: null, error: { message: "no" } })), /no/);
});

test("sign-in links use PKCE and are read only on the account page; recovery is never taken from the address", () => {
  const client = readFileSync(new URL("../public/js/account/client.js", import.meta.url), "utf8");
  assert.match(client, /flowType: "pkce"/);
  assert.match(client, /detectSessionInUrl: location\.pathname === "\/account"/);
  const page = readFileSync(new URL("../public/js/account.js", import.meta.url), "utf8");
  assert.ok(!/type=recovery/.test(page), "the address can't open the new-password screen");
});

import { bornFrom, thirteen } from "../public/js/account/age.js";

test("the age at sign-up: a month and a four-digit year, 13 from the month after the 13th birthday month, as in the database", () => {
  const now = new Date(2026, 10, 30); // 30 November 2026
  assert.deepEqual(bornFrom("11", "2013", now), { y: 2013, m: 11 });
  assert.equal(bornFrom("", "2000", now), null, "no month");
  assert.equal(bornFrom("13", "2000", now), null, "not a month");
  assert.equal(bornFrom("1", "20x0", now), null, "not a year");
  assert.equal(bornFrom("1", "1850", now), null, "too long ago");
  assert.equal(bornFrom("12", "2026", now), null, "in the future");
  assert.equal(thirteen({ y: 2013, m: 11 }, now), false, "the 13th birthday month itself is not yet");
  assert.equal(thirteen({ y: 2013, m: 10 }, now), true, "the month after");
  assert.equal(thirteen({ y: 2014, m: 1 }, now), false, "twelve");
});

test("the sign-up asks the age neutrally: nothing before it says who Skate Lodge is for", () => {
  const page = readFileSync(new URL("../public/account.html", import.meta.url), "utf8");
  const form = page.slice(page.indexOf('<form id="form-up"'), page.indexOf("</form>", page.indexOf('<form id="form-up"')));
  assert.ok(form.indexOf('id="up-month"') < form.indexOf('id="up-email"'), "the age comes before the email");
  assert.ok(!/1[34] and over|under 1[34]|14 to 17/.test(form), "no age line written into the form");
  assert.ok(!/selected/.test(form.slice(form.indexOf('id="up-month"'), form.indexOf("</select>"))), "no month chosen beforehand");
});

test("block and report, and the owner's review, put names and notes on the page as text only", () => {
  for (const f of ["../public/js/safety/menu.js", "../public/js/review.js"]) {
    const src = readFileSync(new URL(f, import.meta.url), "utf8");
    assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(src), f);
    assert.ok(!/setAttribute\("style"/.test(src), f);
  }
  for (const f of ["../public/review.html", "../public/account.html"]) {
    assert.ok(!/style="/.test(readFileSync(new URL(f, import.meta.url), "utf8")), f);
  }
  const sql = readFileSync(new URL("../supabase/migrations/0012_block_report.sql", import.meta.url), "utf8");
  const reasons = [...sql.matchAll(/reason in \(([^)]+)\)/g)][0][1].match(/'([^']+)'/g).map((x) => x.slice(1, -1));
  const menu = readFileSync(new URL("../public/js/safety/menu.js", import.meta.url), "utf8");
  for (const r of reasons) assert.ok(menu.includes(`["${r}",`), `the sheet offers ${r}`);
});

test("no text box sits inside a label's small caption, so Safari on an iPhone doesn't zoom in when it's tapped", () => {
  for (const f of ["friends", "account", "practice", "jumplab", "trophies", "passport"]) {
    const page = readFileSync(new URL(`../public/${f}.html`, import.meta.url), "utf8");
    assert.ok(!/<label class="field"><span>[^<]*<\/span>\s*<span[^>]*>\s*<input/.test(page), `${f}: an input inside a caption span`);
  }
});

test("0063: everything a page sends at sign-up is taken out of both of Supabase's sign-in tables", () => {
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const sql = read("supabase/migrations/0063_sign_up_details.sql");
  const lists = [...sql.slice(sql.indexOf("-- ---------- Supabase's own sign-in tables")).matchAll(/array\[([^\]]+)\]/g)].map((m) => m[1]);
  assert.equal(lists.length, 8);
  assert.equal(new Set(lists).size, 1, "the same list everywhere");
  const forgotten = [...lists[0].matchAll(/'(\w+)'/g)].map((m) => m[1]);
  /* A page that starts sending something new has to decide here whether it may be kept. */
  let pages = 0;
  for (const f of readdirSync(new URL("../public/js/", import.meta.url), { recursive: true })) {
    if (!f.endsWith(".js")) continue;
    const js = read(`public/js/${f}`);
    if (!js.includes("auth.signUp(")) continue;
    pages++;
    const said = /\bdata(?: =|:) \{ (.*?) \}(?:;| \})/.exec(js.slice(js.indexOf("auth.signUp(") - 300))[1].replace(/\.\.\.\(\w+ \? \{ (.*?) \} : \{\}\)/, "$1");
    const sent = said.split(",").map((part) => /^\s*(\w+)/.exec(part)[1]);
    assert.ok(sent.length > 1 && sent.includes("invite"), f);
    for (const k of sent) assert.ok(forgotten.includes(k), `${f} sends ${k}`);
  }
  assert.equal(pages, 2, "Profile and Start a club");
  assert.match(sql, /before insert or update on auth\.identities/);
  assert.match(sql, /before update on auth\.users/);
  assert.match(read("supabase/checks/ready.sql"), /\(80, 'Sign-up: the age answer, any month and year of birth/);
});
