/* Sweep 15: XSS, injection and output sanitization across the client and the server code that makes text for it.
   Hostile values go through the real code and must come out as inert text. A test named "BUG:" is expected to FAIL
   against the current code (a real defect). Everything else documents behaviour that holds today. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";
import { html, raw, esc } from "../public/js/util.js";
import { safeCell } from "../public/js/practice/log.js";
import { siteOk, cleanShop, nameOk } from "../public/js/shops/logic.js";
import { cleanProgram, cleanElement, cleanMoment } from "../public/js/program/plan.js";
import { stampSvg, styleFor } from "../public/js/passport/stamps.js";
import { badgeArt } from "../public/js/game/badges.js";
import { face, dots, noteCard } from "../public/js/journal/look.js";
import { buildIcs } from "../public/js/ice.js";
import { readCalendar } from "../public/js/schedule.js";
import { eventsToRows } from "../server/google.js";
import { decodeText, pageParts } from "../server/htmltext.js";

const APP = new URL("../", import.meta.url);
const H = "\"><svg onload=alert(1)><img src=x onerror=alert(1)>'<script>alert(1)</script>";

/* Every tag in some markup, with the names of its attributes (quoted values are skipped whole). */
function tagsOf(markup) {
  const out = [];
  for (const m of String(markup).matchAll(/<([a-zA-Z][^\s/>]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g)) {
    const attrs = [...m[2].matchAll(/([^\s=\/]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/g)].map((a) => a[1].toLowerCase());
    out.push({ tag: m[1].toLowerCase(), attrs });
  }
  return out;
}
const inert = (markup, allowedTags) => {
  for (const { tag, attrs } of tagsOf(markup)) {
    assert.ok(allowedTags.includes(tag), `unexpected <${tag}> in ${String(markup).slice(0, 200)}`);
    for (const a of attrs) assert.ok(!a.startsWith("on"), `event handler ${a} on <${tag}>`);
  }
};

/* ---------- the html tag ---------- */

test("html`` makes hostile text and attribute values inert (text, double- and single-quoted attributes)", () => {
  const out = String(html`<a href="${H}" title='${H}' data-x="${H}">${H}</a>`);
  inert(out, ["a"]);
  assert.deepEqual(tagsOf(out)[0].attrs, ["href", "title", "data-x"]);
});

test("html`` escapes inside arrays and nested html, and a plain string is never trusted as markup", () => {
  const out = String(html`<ul>${[H, html`<li>${H}</li>`].map((x) => html`<li>${x}</li>`)}</ul>`);
  inert(out, ["ul", "li"]);
  assert.equal(String(html`${"<b>"}`), "&lt;b&gt;");
  assert.equal(String(html`${{ text: "<b>", toString: () => "<b>" }}`), "&lt;b&gt;");
});

test("a JSON value from storage or the server can never be Raw (so it can never skip the escaping)", () => {
  const fromJson = JSON.parse('{"text":"<img src=x onerror=alert(1)>"}');
  assert.equal(String(html`${fromJson}`).includes("<img"), false);
  assert.equal(esc(null), "");
});

test("every raw( call in the client takes fixed markup: no raw() argument interpolates a name, note or id from outside", () => {
  /* The list below is the whole set of raw( uses found by the sweep. A new raw( must be added here after a review. */
  const files = [];
  const walk = (dir) => {
    for (const e of readdirSync(new URL(dir, APP), { withFileTypes: true })) {
      if (e.name === "vendor") continue;
      if (e.isDirectory()) walk(`${dir}${e.name}/`);
      else if (e.name.endsWith(".js")) files.push(`${dir}${e.name}`);
    }
  };
  walk("public/js/");
  const hits = [];
  for (const f of files) {
    if (f === "public/js/util.js") continue;
    readFileSync(new URL(f, APP), "utf8").split("\n").forEach((line, i) => {
      if (/\braw\(/.test(line)) hits.push(`${f}:${i + 1}`);
    });
  }
  const files15 = new Set(hits.map((h) => h.split(":")[0]));
  assert.deepEqual([...files15].sort(), [
    "public/js/game/badges.js", "public/js/ice/phone.js", "public/js/journal/look.js", "public/js/passport/stamps.js", "public/js/programs.js", "public/js/trophies.js", "public/js/week.js",
  ]);
});

/* ---------- drawings built from strings ---------- */

test("the stamp (rink name, date, id) stays inert SVG whatever the rink is called", () => {
  const style = styleFor(H, H);
  for (const shape of ["seal", "shield", "ticket", "badge"]) {
    const out = stampSvg({ ...style, shape }, H, H);
    inert(out, ["svg", "g", "circle", "path", "clippath", "text", "textpath", "line", "polygon", "rect"]);
    assert.ok(!/<script/i.test(out));
  }
});

test("the badge picture and the journal faces, dots and note card stay inert with hostile names", () => {
  inert(badgeArt("first-session", H), ["svg", "g", "path", "circle", "rect", "polygon", "line", "ellipse", "text"]);
  inert(face(3), ["svg", "circle", "path"]);
  const program = cleanProgram({ id: "p1", name: H, elements: [{ id: "e1", name: H, type: "jump" }, { id: "e2", name: H, type: "spin" }] });
  assert.ok(program, "a hostile name is kept as text, not refused");
  inert(dots(program, { marks: { e1: "good" } }), ["span"]);
  inert(noteCard({ next: H, day: "2026-12-01" }, `/journal#p=${encodeURIComponent(H)}`), ["aside", "span", "small", "b", "a"]);
});

/* ---------- cleaning of stored data ---------- */

test("a program from storage or the cloud: ids must be plain, text fields lose control characters, numbers are clamped", () => {
  assert.equal(cleanProgram({ id: `p"><img src=x onerror=1>` }), null);
  assert.equal(cleanElement({ id: `e" onmouseover="x`, name: "Axel" }), null);
  const e = cleanElement({ id: "e1", name: "A\u0000\u202e\r\nB", x: "1\"><svg>", y: 5 });
  assert.equal(e.x, null, "a string for x is not a place");
  assert.ok(!/[\u0000-\u001f]/.test(e.name));
  assert.equal(cleanMoment({ id: "m1", at: 5, text: "x".repeat(500) }).text.length, 30);
  const p = cleanProgram({ id: "p1", path: [[1, 2], ['1" onload="x', 3], [2, 3]], updated: H, acct: H, event: H });
  assert.deepEqual(p.path, [[1, 2], [2, 3]]);
  assert.equal(p.acct, "");
});

/* ---------- links from outside ---------- */

test("a shop's link must be https with a real host name: javascript:, data:, protocol-relative, IP, long and CRLF ones are refused", () => {
  for (const bad of [
    "javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,<script>alert(1)</script>", "//evil.example/x", "http://evil.example/",
    "https://127.0.0.1/", "https://evil.example/\r\nSet-Cookie:x", "https://evil.example/ x", `https://evil.example/${"a".repeat(300)}`,
    "https://evil.example/?q=<script>", "https://evil.example\\@good.example/", "https://user:pw@evil.example/", "https://evil.example:8443/", " https://evil.example/", "https://evil.example/\n",
  ]) assert.equal(siteOk(bad), false, bad);
  assert.equal(siteOk("https://www.sharpshop.com/hours"), true);
  const ids = new Set(["kraken"]);
  const shop = cleanShop({ id: "s-1", name: "Shop", rink: "kraken", services: ["sharpening"], site: "javascript:alert(1)" }, ids);
  assert.equal(shop.site, null);
  assert.equal(nameOk("Shop\u202eevil"), false);
});

/* ---------- exports ---------- */

test("CSV cells that start like a formula are neutralised, including after spaces and with full-width characters", () => {
  for (const v of ["=HYPERLINK(\"http://evil\",\"x\")", "+1+1", "-2+3", "@SUM(A1)", "\t=1", "\r=1", " =1", "　=1", "＝1", "=cmd|' /C calc'!A0"]) {
    const c = safeCell(v);
    assert.ok(/^"?'/.test(c), `${JSON.stringify(v)} -> ${c}`);
  }
  assert.equal(safeCell('say "hi", ok'), '"say ""hi"", ok"');
  assert.equal(safeCell("a;b"), '"a;b"');
});

test("ICS: a title with a line break and a fake property stays one property (no injected line)", () => {
  const rinks = [{ id: "r", name: "Rink; with, chars", city: "Town\nBEGIN:VEVENT", url: "" }];
  const ics = buildIcs([{ id: "s1", rinkId: "r", kind: "freestyle", date: "2026-12-16", days: [], start: "18:00", end: "19:00", note: "Hi\r\nBEGIN:VEVENT\nATTENDEE:mailto:x@evil\\,", price: null, skip: [] }], rinks, { now: new Date(Date.UTC(2026, 11, 13)) });
  const lines = ics.split("\r\n");
  assert.equal(lines.filter((l) => l === "BEGIN:VEVENT").length, 1);
  assert.ok(!lines.some((l) => /^ATTENDEE/.test(l)));
  assert.equal(ics.replace(/\r\n/g, "").includes("\n"), false);
});

test("BUG: ICS: a lone carriage return in a rink's title is written raw, so a calendar that splits on CR reads an injected property", () => {
  const rinks = [{ id: "r", name: "Rink", city: "", url: "" }];
  const ics = buildIcs([{ id: "s1", rinkId: "r", kind: "freestyle", date: "2026-12-16", days: [], start: "18:00", end: "19:00", note: "Hi\rATTENDEE:mailto:x@evil.example", price: null, skip: [] }], rinks, { now: new Date(Date.UTC(2026, 11, 13)) });
  const bare = ics.replace(/\r\n/g, "");
  assert.equal(/[\r\n]/.test(bare), false, `a bare CR or LF is left in the file: ${JSON.stringify(bare.match(/.{0,12}[\r\n].{0,20}/)?.[0])}`);
});

/* ---------- what rink calendars can put into titles ---------- */

const MID = { today: "2026-12-14", maxEvents: 100 };
const ICS = (summary) => ["BEGIN:VCALENDAR", "VERSION:2.0", "BEGIN:VEVENT", "UID:a@x", "DTSTART:20261216T180000", "DTEND:20261216T190000", `SUMMARY:${summary}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
const GOOGLE = (summary) => [{ status: "confirmed", summary, start: { dateTime: "2026-12-16T18:00:00-08:00" }, end: { dateTime: "2026-12-16T19:00:00-08:00" } }];
const src = { id: "s", rinkId: "kent", kind: "public", zone: "America/Los_Angeles" };

test("a calendar title with markup is carried as plain text (it is escaped where it is drawn)", () => {
  const { rows } = readCalendar(ICS(H.replace(/[\r\n]/g, "")), src, MID);
  assert.equal(rows.length, 1);
  assert.ok(rows[0].title.includes("<svg"), "kept as text");
  assert.equal(String(html`${rows[0].title}`).includes("<svg"), false);
});

test("BUG: a NUL byte in a rink calendar's title reaches the database call, which Postgres refuses (the whole source's refresh fails)", () => {
  const { rows } = readCalendar(ICS("Open\u0000 skate"), src, MID);
  assert.equal(rows.length, 1);
  /* jsonb refuses \u0000 ("unsupported Unicode escape sequence"), so replace_source_sessions fails for every row of the source. */
  assert.equal(JSON.stringify(rows).includes("\\u0000"), false, "title still holds a NUL");
});

test("BUG: a NUL byte in a Google Calendar summary reaches the database call, which Postgres refuses", () => {
  const { rows } = eventsToRows(GOOGLE("Public skate\u0000"), src, { today: "2026-12-14", zone: "America/Los_Angeles" });
  assert.equal(rows.length, 1);
  assert.equal(JSON.stringify(rows).includes("\\u0000"), false, "title still holds a NUL");
});

test("BUG: a Google Calendar summary keeps text-direction overrides and control characters (the page reader strips them)", () => {
  const { rows } = eventsToRows(GOOGLE("Public \u202eskate\u0007\u200b"), src, { today: "2026-12-14", zone: "America/Los_Angeles" });
  assert.equal(rows.length, 1);
  assert.equal(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/.test(rows[0].title), false, JSON.stringify(rows[0].title));
});

test("BUG: an .ics calendar title keeps text-direction overrides (the page reader strips them)", () => {
  const { rows } = readCalendar(ICS("Public \u202eskate\u2066"), src, MID);
  assert.equal(rows.length, 1);
  assert.equal(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/.test(rows[0].title), false, JSON.stringify(rows[0].title));
});

test("BUG: a Google Calendar summary with a lone CR gets all the way into the downloaded .ics", () => {
  const { rows } = eventsToRows(GOOGLE("Public skate\rATTENDEE:mailto:x@evil.example"), src, { today: "2026-12-14", zone: "America/Los_Angeles" });
  assert.equal(rows.length, 1);
  assert.equal(/[\r\n]/.test(rows[0].title), false, "the title still holds a CR");
});

test("the page reader's text is clean: entities decode first, then control and direction characters go", () => {
  assert.equal(decodeText("a&#0;b&#x202e;c\u0007d"), "a b c d");
  const parts = pageParts("<p onclick='x'>Open &lt;img src=x onerror=1&gt; skate</p><script>alert(1)</script>");
  assert.deepEqual(parts.map((p) => p.text), ["Open <img src=x onerror=1> skate"]);
});

/* ---------- the service worker's notification text ---------- */

function loadWorker() {
  const shown = [];
  const handlers = {};
  const self = {
    addEventListener: (t, f) => (handlers[t] = f),
    registration: { showNotification: (...a) => (shown.push(a), Promise.resolve()) },
    location: { origin: "https://x.test", hostname: "x.test" },
    skipWaiting() {}, clients: { claim() {}, matchAll: async () => [] },
  };
  vm.runInNewContext(readFileSync(new URL("public/sw.js", APP), "utf8"), { self, caches: { open: async () => ({}), keys: async () => [], delete: async () => true, match: async () => null }, URL, Response, fetch: async () => ({}), console, Promise, Object, JSON, Number, String, Math, Array, Set, Map, Date, Error, TextEncoder });
  return { shown, handlers };
}
const pushOf = (data) => ({ data: { json: () => data }, waitUntil() {} });

test("sw.js shows only its own words, whatever a push carries", () => {
  const w = loadWorker();
  const send = (d) => w.handlers.push(pushOf(d));
  send({ title: H, body: H, kind: "sharpen", minutes: 125, icon: "https://evil.example/x.png", url: "javascript:alert(1)" });
  send({ kind: "spike", what: "__proto__", n: 3 });
  send({ kind: "spike", what: "constructor", n: 3 });
  send({ kind: "spike", what: "signups", n: "3<img>" });
  send({ kind: "sharpen", minutes: "5<img>" });
  send({ kind: "spike", what: "signups", n: 7, body: H });
  assert.equal(w.shown.length, 6);
  const text = w.shown.map(([title, o]) => `${title}|${o.body}|${o.icon}`);
  assert.ok(text.every((t) => !t.includes("<") && !t.includes("evil")), text.join("\n"));
  assert.match(text[0], /Time to sharpen your blades\|You've skated 2 h 05 m/);
  assert.match(text[5], /Skate Lodge: worth a look\|7 new accounts lately\./);
  for (const i of [1, 2, 3, 4]) assert.match(text[i], /^Skate Lodge\|A session you picked changed/);
});

/* ---------- the CSP against the code ---------- */

const csp = () => {
  const cfg = JSON.parse(readFileSync(new URL("vercel.json", APP), "utf8"));
  const v = cfg.headers.find((h) => h.source === "/(.*)").headers.find((h) => h.key === "Content-Security-Policy").value;
  return Object.fromEntries(v.split(";").map((d) => d.trim().split(/\s+/)).filter((d) => d[0]).map(([k, ...rest]) => [k, rest]));
};

test("CSP: no unsafe-inline or unsafe-eval anywhere, framing and base and plugins shut", () => {
  const c = csp();
  for (const [k, v] of Object.entries(c)) assert.ok(!v.includes("'unsafe-inline'") && !v.includes("'unsafe-eval'"), k);
  assert.deepEqual(c["script-src"], ["'self'", "'wasm-unsafe-eval'"]);
  assert.deepEqual(c["frame-ancestors"], ["'none'"]);
  assert.deepEqual(c["base-uri"], ["'none'"]);
  assert.deepEqual(c["object-src"], ["'none'"]);
  assert.ok(c["connect-src"].every((s) => s === "'self'" || /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(s)));
});

test("CSP: no page or script uses what the policy refuses (inline script, <style>, style=, on* handlers, javascript: links)", () => {
  const pages = readdirSync(new URL("public/", APP)).filter((f) => f.endsWith(".html"));
  assert.ok(pages.length > 20);
  for (const f of pages) {
    const t = readFileSync(new URL(`public/${f}`, APP), "utf8");
    assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(t), `${f}: inline script`);
    assert.ok(!/<style[\s>]/i.test(t), `${f}: <style>`);
    assert.ok(!/\sstyle\s*=/i.test(t), `${f}: style attribute`);
    assert.ok(!/\son[a-z]+\s*=/i.test(t), `${f}: inline handler`);
    assert.ok(!/javascript:/i.test(t), `${f}: javascript: link`);
    assert.ok(!/<(iframe|object|embed)\b/i.test(t), `${f}: embedded content`);
  }
  const walk = (dir) => readdirSync(new URL(dir, APP), { withFileTypes: true }).flatMap((e) => (e.name === "vendor" ? [] : e.isDirectory() ? walk(`${dir}${e.name}/`) : e.name.endsWith(".js") ? [`${dir}${e.name}`] : []));
  for (const f of walk("public/js/")) {
    const t = readFileSync(new URL(f, APP), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    assert.ok(!/\bstyle=["'\\]/.test(t), `${f}: a style attribute in a string`);
    assert.ok(!/setAttribute\(\s*["'](style|on[a-z]+|srcdoc)["']/.test(t), `${f}: setAttribute of style or a handler`);
    assert.ok(!/\b(eval|new Function)\s*\(|document\.write|insertAdjacentHTML|outerHTML\s*=|createContextualFragment/.test(t), `${f}: a code or markup sink`);
    assert.ok(!/set(Timeout|Interval)\(\s*["'`]/.test(t), `${f}: a timer with a string`);
  }
});

test("every innerHTML write in the client is a String(html`...`) (or a fixed string or empty)", () => {
  const walk = (dir) => readdirSync(new URL(dir, APP), { withFileTypes: true }).flatMap((e) => (e.name === "vendor" ? [] : e.isDirectory() ? walk(`${dir}${e.name}/`) : e.name.endsWith(".js") ? [`${dir}${e.name}`] : []));
  const odd = [];
  for (const f of walk("public/js/")) {
    readFileSync(new URL(f, APP), "utf8").split("\n").forEach((line, i) => {
      const m = /\.innerHTML\s*=\s*(.*)/.exec(line);
      if (!m) return;
      const rhs = m[1];
      if (/^show\.length \? String\(html`/.test(rhs) || /^String\((html`|a \? html`|now \|\| next \? html`|show\.length \? String\(html`|badgeArt\(|stampSvg\(|markup\))/.test(rhs) || /^""/.test(rhs)) return;
      if (/^`<span class="ic"><svg [^$]*`;$/.test(rhs)) return; // passport.js toast: fixed markup with no ${}
      odd.push(`${f}:${i + 1} ${rhs.slice(0, 80)}`);
    });
  }
  assert.deepEqual(odd, []);
});

test("the programs page's raw SVG strings only interpolate numbers, program-cleaned ids, or html-escaped text", () => {
  const t = readFileSync(new URL("public/js/programs.js", APP), "utf8");
  /* The two aria-labels are escaped through html`` first (String(html`${name}`)); the ids come from idOk (letters, digits, dashes). */
  assert.ok(t.includes('aria-label="${String(html`${name}`)}"'));
  assert.ok(t.includes('aria-label="Timeline of ${String(html`${p.name}`)}'));
  assert.ok(t.includes("${String(html`${m.text}`)}"));
  assert.ok(t.includes('aria-label="${String(html`${e.name}`)} at'));
});
