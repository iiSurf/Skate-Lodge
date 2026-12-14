import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { checkUrl, isPublicAddress } from "../server/net.js";
import { safeFetch, guardedLookup } from "../server/fetcher.js";
import { hasSecret } from "../server/http.js";
import { pageParts, tokenize } from "../server/htmltext.js";
import { readPage } from "../server/pagereader.js";
import { freestylePattern, readPublicSpecials, checkPost, checkCalendarRows } from "../server/kraken.js";
import { readCalendar } from "../public/js/schedule.js";
import weekHandler from "../api/week.js";
import refreshHandler from "../api/refresh.js";
import krakenHandler from "../api/kraken-calendar.js";
import { addDays } from "../public/js/util.js";
import { todayIn } from "../public/js/schedule.js";

const fakeRes = () => {
  const r = { headers: {}, statusCode: 0, body: "", setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b) { this.body = b || ""; } };
  return r;
};
const body = (text) => Readable.from([Buffer.from(text)]);

test("checkUrl refuses every private spelling of an address", () => {
  const bad = ["https://2130706433/", "https://0x7f.1/", "https://0177.0.0.1/", "https://127.1/", "https://127.0.0.1./", "https://169.254.169.254./",
    "https://[::1]/", "https://[::ffff:127.0.0.1]/", "https://[::ffff:7f00:1]/", "https://[64:ff9b::7f00:1]/", "https://[fc00::1]/", "https://[fe80::1]/",
    "https://[::]/", "https://0.0.0.0/", "https://100.64.0.1/", "https://good@evil.com/", "https://evil.com:444/", "http://example.com/", "https://LOCALHOST/",
    "https://foo.localhost./", "https://metadata.google.internal./", "https://a.local./", "https://metadata/", "https://127。0。0。1/", "https://[2002:7f00:1::]/",
    "https://[2001:0:4136:e378:8000:63bf:3fff:fdd2]/", "ftp://example.com/", "file:///etc/passwd"];
  for (const u of bad) assert.throws(() => checkUrl(u), undefined, u);
  assert.equal(checkUrl("https://EVIL.com:443/").href, "https://evil.com/");
  assert.equal(isPublicAddress("::FFFF:127.0.0.1"), false);
  assert.equal(isPublicAddress("0:0:0:0:0:ffff:127.0.0.1"), false);
});

test("guardedLookup refuses a name that resolves to this machine", async () => {
  const err = await new Promise((res) => guardedLookup("localhost", {}, (e) => res(e)));
  assert.ok(err && err.code === "EPRIVATE");
});

test("safeFetch: redirect to a private address, to http, and to another port are refused, each hop re-checked", async () => {
  for (const loc of ["https://169.254.169.254/latest", "http://example.org/x", "https://example.org:8443/x", "https://[::1]/"]) {
    const transport = async () => ({ status: 302, headers: { location: loc }, body: body("") });
    await assert.rejects(safeFetch("https://example.com/a", { transport }), undefined, loc);
  }
});

test("safeFetch: the key header is dropped on a redirect to another origin, and encodings are refused by asking for identity", async () => {
  const seen = [];
  const transport = async (url, { headers }) => {
    seen.push({ url, headers });
    if (seen.length === 1) return { status: 302, headers: { location: "https://other.example.org/x" }, body: body("") };
    return { status: 200, headers: { "content-type": "application/json" }, body: body("{}") };
  };
  await safeFetch("https://example.com/a", { transport, accept: ["application/json"], headers: { "x-goog-api-key": "k" } });
  assert.equal(seen[0].headers["x-goog-api-key"], "k");
  assert.equal(seen[1].headers["x-goog-api-key"], undefined);
  assert.equal(seen[0].headers["accept-encoding"], "identity");
});

test("safeFetch: a body past the cap and a body that stalls are both stopped", async () => {
  const big = async () => ({ status: 200, headers: { "content-type": "text/plain" }, body: body("x".repeat(5000)) });
  await assert.rejects(safeFetch("https://example.com/a", { transport: big, accept: ["text/plain"], maxBytes: 1000 }), /too big/);
  const stall = async () => ({ status: 200, headers: { "content-type": "text/plain" }, body: (async function* () { await new Promise(() => {}); })() });
  await assert.rejects(safeFetch("https://example.com/a", { transport: stall, accept: ["text/plain"], timeoutMs: 200 }), /too long/);
});

test("hasSecret: unset, empty, short, wrong and empty-bearer secrets never match", () => {
  const req = (h) => ({ headers: { authorization: h } });
  const good = "a-long-enough-secret-123";
  assert.equal(hasSecret(req("Bearer " + good), good), true);
  assert.equal(hasSecret(req("Bearer "), ""), false);
  assert.equal(hasSecret(req(""), ""), false);
  assert.equal(hasSecret(req("Bearer x"), undefined), false);
  assert.equal(hasSecret(req("Bearer short"), "short"), false);
  assert.equal(hasSecret(req("Bearer nope"), good), false);
  assert.equal(hasSecret({ headers: {} }, good), false);
});

test("refresh and kraken-calendar answer 401 before any work when the secret is unset or wrong, and 405 for other methods", async () => {
  const saved = process.env.JOB_SECRET;
  try {
    for (const secret of [undefined, ""]) {
      if (secret === undefined) delete process.env.JOB_SECRET; else process.env.JOB_SECRET = secret;
      for (const h of [refreshHandler, krakenHandler]) {
        const res = fakeRes();
        await h({ method: "POST", headers: { authorization: "Bearer " }, url: "/" }, res);
        assert.equal(res.statusCode, 401);
        assert.equal(res.headers["cache-control"], "no-store");
      }
    }
    const res = fakeRes();
    await refreshHandler({ method: "DELETE", headers: {}, url: "/" }, res);
    assert.equal(res.statusCode, 405);
    assert.equal(fakeRes().headers["access-control-allow-origin"], undefined);
  } finally {
    if (saved === undefined) delete process.env.JOB_SECRET; else process.env.JOB_SECRET = saved;
  }
});

test("kraken post: __proto__ keys, odd types and extra keys are refused and nothing is polluted", () => {
  assert.throws(() => checkPost(JSON.parse('{"calendars":[{"name":"public","__proto__":{"x":1},"rows":[],"from":"2026-12-13","weeks":4}]}')));
  assert.throws(() => checkPost(JSON.parse('{"__proto__":{"polluted":true},"calendars":[]}')));
  assert.throws(() => checkCalendarRows([JSON.parse('{"date":"2026-12-14","time":"3pm-4pm","title":"x","__proto__":{"a":1}}')], { id: "s", rinkId: "kraken" }, "public", { today: "2026-12-13" }));
  assert.equal({}.polluted, undefined);
});

/* Time-capped parser tests: each input is built here, the parse runs synchronously, and the whole test fails if it takes over 3 s. */
const MB = 1024 * 1024;
const hostile = {
  ones: "1 ".repeat(MB), times: "1:00 - ".repeat(280000), ampm: "1 a.m. ".repeat(250000), ents: "&#1;&amp;&".repeat(200000), lt: "<".repeat(2 * MB - 1),
  quotes: '<a "'.repeat(500000), td: "<td>".repeat(190000), nest: "<table>".repeat(190000), scripts: "<script>x</script>".repeat(100000), open: "<script>".repeat(200000),
  lines: "<p>December 12 3pm-4pm".repeat(60000), days: "<h2>Monday Dec 14</h2><p>3pm - 4pm Public skate</p>".repeat(40000),
};
for (const [name, input] of Object.entries(hostile)) {
  test(`parsers stay fast on hostile page: ${name}`, () => {
    const html = input.slice(0, 2 * MB);
    const t0 = performance.now();
    const guard = () => assert.ok(performance.now() - t0 < 3000, "too slow");
    for (const f of [() => pageParts(html), () => readPage(html, { id: "s", rinkId: "r", shape: "month", kind: "mixed" }, { today: "2026-12-13" }),
      () => readPage(html, { id: "s", rinkId: "r", shape: "days", kind: "mixed" }, { today: "2026-12-13" }), () => readPage(html, { id: "s", rinkId: "r", shape: "table", kind: "mixed" }, { today: "2026-12-13" }),
      () => freestylePattern(html), () => readPublicSpecials(html, { id: "s", rinkId: "r" }, { today: "2026-12-13" })]) {
      try { f(); } catch { /* a refusal is fine */ }
      guard();
    }
  });
}

test("page text: hostile page text cannot carry markup or direction overrides into rows", () => {
  const parts = pageParts("<p>‮Evil​ <b onclick=x>ok</b></p>");
  assert.ok(parts.every((p) => !/[‮​]/.test(p.text)));
  assert.equal(tokenize("<a href='javascript:1'>x</a>").some((t) => t.t === "open" && t.href), false);
});

const ICS = (n) => `BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:a\nDTSTART:20261214T180000\nDTEND:20261214T190000\nRRULE:FREQ=WEEKLY\nEXDATE:${"20261215T180000,".repeat(n)}\nSUMMARY:Public skate\nEND:VEVENT\nEND:VCALENDAR`;
test("BUG: a calendar event with 200,000 EXDATE values crashes the reader with a stack overflow", () => {
  /* ice.js parseIcs does cur.EXDATE.push(...p.value.split(",")): past about 120,000 values the spread throws RangeError. */
  assert.doesNotThrow(() => readCalendar(ICS(200000), { id: "s", rinkId: "r", kind: "mixed", zone: "America/Los_Angeles" }, { today: "2026-12-13", deadline: Date.now() + 10000 }), RangeError);
});

test("BUG: /api/week lets any extra query parameter through, so every cache-busting URL costs the database reads again", async () => {
  const today = todayIn("America/Los_Angeles");
  let monday = today;
  while (new Date(monday + "T12:00:00Z").getUTCDay() !== 1) monday = addDays(monday, 1 - 0);
  const res = fakeRes();
  await weekHandler({ method: "GET", url: `/api/week?start=${monday}&cb=${Math.random()}`, headers: {} }, res);
  assert.equal(res.statusCode, 400, "an unknown parameter makes a new shared-cache key (s-maxage=300) that reaches the database; /api/pwned refuses extras");
});
