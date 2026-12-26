/* Counting visits (0064, the owner, 2026-12-23): how many, never who. The database's part is tried in supabase/tests/club_names.sql. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import * as v from "../public/js/frame/visits.js";
import handler, { visitOf, fromHere, addVisit } from "../api/visit.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const store = (o = {}) => ({ o, getItem: (k) => o[k] ?? null, setItem: (k, x) => void (o[k] = String(x)) });

test("a device works out by itself what to add: new, back this week, back today, and each page once a day", () => {
  let r = v.newVisit(null, { page: "home", day: "2026-12-25" });
  assert.deepEqual(r.what, ["first", "week", "day", "page:home"]);
  r = v.newVisit(r.next, { page: "home", day: "2026-12-25" });
  assert.deepEqual(r.what, [], "the same page again");
  r = v.newVisit(r.next, { page: "club", day: "2026-12-25" });
  assert.deepEqual(r.what, ["page:club"]);
  r = v.newVisit(r.next, { step: "signup", day: "2026-12-25" });
  assert.deepEqual(r.what, ["signup"]);
  r = v.newVisit(r.next, { step: "signup", page: "home", day: "2026-12-27" });
  assert.deepEqual(r.what, ["day", "page:home"], "Sunday is the same week, and the form counts once");
  r = v.newVisit(r.next, { page: "home", day: "2026-12-28" });
  assert.deepEqual(r.what, ["week", "day", "page:home"], "Monday starts another");
  assert.equal(v.weekOf("2027-01-01"), "2026-12-28", "across a year");
  assert.deepEqual(v.newVisit(null, { page: "<script>", day: "2026-12-25" }).what, ["first", "week", "day"], "only pages it knows");
  assert.equal(v.dayHere(Date.parse("2026-12-26T05:00:00Z")), "2026-12-25", "the rinks' own day");
});

test("clearing a device never makes it someone new, and someone signed in before the counting began isn't new", async () => {
  const s = store({ [v.VISITS_KEY]: JSON.stringify({ day: v.dayHere(), pages: ["club", "practice"], signup: true }) }), sent = [];
  const { clearPhone } = await import("../public/js/account/clear.js");
  const storage = { ...s, get length() { return Object.keys(s.o).length; }, key: (i) => Object.keys(s.o)[i], removeItem: (k) => void delete s.o[k] };
  assert.deepEqual(await clearPhone({ storage, deleteJumps: async () => {} }), []);
  assert.deepEqual(JSON.parse(s.o[v.VISITS_KEY]), { day: v.dayHere(), pages: [], signup: true }, "the pages someone opened are gone");
  await v.countVisit({ page: "home" }, { storage: s, account: false, send: async (u, o) => sent.push(JSON.parse(o.body)) });
  assert.deepEqual(sent, [{ what: ["page:home"], account: false }]);
  const empty = store();
  v.forgetPages(empty);
  assert.deepEqual(empty.o, {}, "nothing is started by clearing");
  assert.deepEqual(v.newVisit(null, { page: "home", day: "2026-12-25", account: true }).what, ["week", "day", "page:home"]);
});

test("every page has a word the server and the database take", () => {
  for (const f of readdirSync(new URL("../public/", import.meta.url)).filter((x) => x.endsWith(".html"))) {
    const name = v.pageName(`/${f}`);
    if (!read(`public/${f}`).includes("/js/frame.js")) continue; // only a page with the menu counts itself
    if (f === "404.html") { // an address that isn't there: the visit counts, and no page name is made up from it
      assert.equal(name, null);
      continue;
    }
    assert.ok(name && v.COUNTED.has(`page:${name}`), `${f}: ${name}`);
  }
  for (const w of v.COUNTED) assert.match(w, /^[a-z]{1,12}(:[a-z]{1,12})?$/, "0064's own check");
  assert.equal(v.pageName("/messages#c=4"), "messages");
  assert.equal(v.pageName("/"), "ice");
});

test("what is sent says nothing about who, and it's remembered first", async () => {
  const s = store(), sent = [];
  const send = async (url, o) => (sent.push([url, o]), assert.ok(s.o[v.VISITS_KEY], "kept before it goes"), { ok: true });
  await v.countVisit({ page: "home" }, { storage: s, send, account: false });
  await v.countVisit({ page: "home" }, { storage: s, send, account: false });
  assert.equal(sent.length, 1);
  assert.equal(sent[0][0], "/api/visit");
  assert.deepEqual(JSON.parse(sent[0][1].body), { what: ["first", "week", "day", "page:home"], account: false });
  assert.equal(sent[0][1].credentials, "omit");
  assert.deepEqual(Object.keys(JSON.parse(s.o[v.VISITS_KEY])).sort(), ["day", "pages", "signup"]);
  /* Two at once are one after the other. */
  const t = store(), both = [];
  await Promise.all(["home", "ice"].map((page) => v.countVisit({ page }, { storage: t, account: false, send: async (u, o) => both.push(...JSON.parse(o.body).what) })));
  assert.deepEqual(both, ["first", "week", "day", "page:home", "page:ice"]);
  /* A browser that keeps nothing would count every page as someone new, so it isn't counted. */
  let n = 0;
  await v.countVisit({ page: "home" }, { storage: { getItem: () => null, setItem: () => {} }, send: async () => n++, account: false });
  await v.countVisit({ page: "home" }, { storage: { getItem() { throw new Error("no"); }, setItem() { throw new Error("no"); } }, send: async () => n++, account: false });
  assert.equal(n, 0);
  assert.equal(v.cleanVisits({ day: "x" }), null);
  assert.deepEqual(v.cleanVisits({ day: "2026-12-25", pages: ["home", 4, "x y"], who: "me" }), { day: "2026-12-25", pages: ["home"], signup: false });
});

test("the server takes only its own words, from its own pages", async () => {
  assert.deepEqual(visitOf({ what: ["day", "day", "page:ice"], account: true, name: "x" }), { what: ["day", "page:ice"], account: true });
  for (const bad of [null, [], {}, { what: "day", account: true }, { what: [], account: true }, { what: ["day"] }, { what: ["day"], account: "yes" }, { what: ["page:nowhere"], account: true }, { what: ["day", 5], account: true }, { what: Array(7).fill("day"), account: true }]) assert.equal(visitOf(bad), null, JSON.stringify(bad));
  assert.ok(fromHere({ host: "skate-lodge.vercel.app", origin: "https://skate-lodge.vercel.app" }));
  for (const h of [{ host: "a.app" }, { host: "a.app", origin: "null" }, { host: "a.app", origin: "https://b.app" }, { host: "a.app", origin: "https://a.app.b.com" }]) assert.equal(fromHere(h), false);
  const calls = [], env = { SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co", SUPABASE_SECRET_KEY: "sb_secret_" + "a".repeat(30) };
  await addVisit(env, { what: ["day"], account: false }, async (u, o) => (calls.push([u, JSON.parse(o.body)]), new Response(null, { status: 204 })));
  assert.deepEqual(calls, [["https://abcdefghijklmnopqrst.supabase.co/rest/v1/rpc/count_visit", { p_what: ["day"], p_account: false }]]);
  assert.equal(await addVisit({}, { what: ["day"], account: false }, async () => assert.fail("not set up here")), false);
  const ask = async (req) => {
    const res = { headers: {}, setHeader(k, x) { this.headers[k] = x; }, end(b) { this.body = b; } };
    await handler(req, res);
    return res;
  };
  const here = { host: "a.app", origin: "https://a.app" };
  assert.equal((await ask({ method: "GET", headers: here })).statusCode, 405);
  assert.equal((await ask({ method: "POST", headers: { host: "a.app" }, body: { what: ["day"], account: false } })).statusCode, 403);
  assert.equal((await ask({ method: "POST", headers: here, body: { what: ["x"], account: false } })).statusCode, 400);
  /* Vercel's own reading of a body may throw. */
  assert.equal((await ask({ method: "POST", headers: here, get body() { throw new Error("Invalid JSON"); } })).statusCode, 400);
  const src = read("api/visit.js");
  assert.doesNotMatch(src, /x-forwarded-for|x-real-ip|remoteAddress|user-agent|cookie/i, "nothing about the visitor is read");
  assert.match(read("public/privacy.html"), /Counting visits:.*sign up form.*Supabase/);
});
