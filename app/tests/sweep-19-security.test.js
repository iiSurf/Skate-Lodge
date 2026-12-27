/* Sweep 19: browser protections, stored data, service worker, workflows, vendored code, privacy claims. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const APP = fileURLToPath(new URL("../", import.meta.url));
const ROOT = join(APP, "..");
const PUB = join(APP, "public");
const read = (p) => readFileSync(p, "utf8");
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const vercel = JSON.parse(read(join(APP, "vercel.json")));
const all = vercel.headers.find((h) => h.source === "/(.*)").headers;
const hdr = (k) => all.find((h) => h.key === k)?.value;
const csp = Object.fromEntries(hdr("Content-Security-Policy").split(";").map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
const own = walk(PUB).filter((f) => !f.includes("/vendor/"));

test("headers: CSP is tight, nothing inline or eval, framing and base refused", () => {
  assert.deepEqual(csp["default-src"], ["'self'"]);
  assert.deepEqual(csp["script-src"], ["'self'", "'wasm-unsafe-eval'"]);
  assert.deepEqual(csp["style-src"], ["'self'"]);
  for (const d of ["frame-ancestors", "base-uri", "object-src"]) assert.deepEqual(csp[d], ["'none'"], d);
  assert.deepEqual(csp["form-action"], ["'self'"]);
  assert.ok("upgrade-insecure-requests" in csp);
  assert.ok(!/\*|http:/.test(hdr("Content-Security-Policy")), "no wildcard or http source");
  for (const [k, v] of Object.entries(csp)) if (k.endsWith("-src")) assert.ok(!v.some((s) => /^https?:$|^data:$/.test(s)) || k === "img-src", k);
});

test("headers: HSTS, nosniff, frame, referrer, permissions, COOP", () => {
  assert.ok(Number(/max-age=(\d+)/.exec(hdr("Strict-Transport-Security"))[1]) >= 31536000);
  assert.equal(hdr("X-Content-Type-Options"), "nosniff");
  assert.equal(hdr("X-Frame-Options"), "DENY");
  assert.match(hdr("Referrer-Policy"), /^(strict-origin-when-cross-origin|strict-origin|same-origin|no-referrer)$/);
  const pp = hdr("Permissions-Policy");
  assert.match(pp, /microphone=\(\)/);
  assert.match(pp, /camera=\(self\)/);
  assert.match(pp, /geolocation=\(self\)/);
  assert.equal(hdr("Cross-Origin-Opener-Policy"), "same-origin");
  const sw = vercel.headers.find((h) => h.source === "/sw.js");
  assert.equal(sw.headers[0].value, "no-cache");
  assert.equal(vercel.outputDirectory, "public");
});

test("pages: no inline script, style, event handler, iframe, form or outside link", () => {
  for (const f of own.filter((x) => x.endsWith(".html"))) {
    const t = read(f);
    const n = relative(PUB, f);
    assert.ok(!/<script(?![^>]*\bsrc=)/i.test(t), n + " inline script");
    assert.ok(!/<style|\sstyle=|\son[a-z]+\s*=|<iframe|<object|<embed|<base/i.test(t), n + " inline style/handler/frame");
    for (const m of t.matchAll(/<form\b[^>]*>/gi)) assert.ok(!/action=|method=(?!"dialog")/i.test(m[0]), n + " form with its own action");
    const forms = (t.match(/<form\b/gi) || []).length;
    if (forms) for (const id of [...t.matchAll(/<form\s+id="([^"]+)"/g)].map((m) => m[1])) assert.ok(read(join(PUB, "js", n.replace(".html", ".js"))).match(new RegExp(`\\$\\("${id}"\\)\\.addEventListener\\("submit", async \\(e\\) => \\{\\s*e\\.preventDefault\\(\\)`)), `${n} #${id} is submitted by script first`);
    for (const m of t.matchAll(/(?:src|href)="([^"]+)"/g)) assert.ok(!/^(https?:)?\/\//.test(m[1]), `${n} loads ${m[1]}`);
  }
});

test("no third-party address is fetched, imported or styled by our own files", () => {
  const allowedLinks = /maps\.apple\.com|playitagainsports|breakawayhockey|krakencommunityiceplex|kentvalleyicecentre|riedellskates|learntoskateusa|w3\.org/;
  for (const f of own.filter((x) => /\.(js|css|html|webmanifest)$/.test(x))) {
    const src = read(f).replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of src.matchAll(/(?:fetch|import|url|src=|XMLHttpRequest)[^\n]{0,40}["'(]https?:\/\/[^"')\s]+/g)) assert.ok(allowedLinks.test(m[0]), `${relative(PUB, f)}: ${m[0]}`);
  }
  const sw = read(join(PUB, "sw.js")).replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/https?:\/\//.test(sw.replace(/\/\/.*$/gm, "")), "sw.js names no outside address");
});

test("no secret, key, token or private file in public/", () => {
  for (const f of own) {
    const n = relative(PUB, f);
    assert.ok(!/\.(map|env|pem|key|ts|test\.js)$|(^|\/)\.|TODO|LOG\.md/i.test(n), "odd file: " + n);
    if (/\.(png|webp|woff2|wasm|task|jpg)$/.test(f)) continue;
    const t = read(f);
    assert.ok(!/sb_secret_|sb_publishable_[A-Za-z0-9_-]{16,}|service_role|BEGIN [A-Z ]*PRIVATE KEY|VAPID_PRIVATE|JOB_SECRET|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/.test(t), "secret-like text in " + n);
  }
});

test("api/config sends only the publishable key, the address and the public push key", async () => {
  const { accountsConfig } = await import("../api/config.js");
  assert.throws(() => accountsConfig({ SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co", SUPABASE_PUBLISHABLE_KEY: "sb_secret_x1234567890123456" }));
  assert.ok(!existsSync(join(PUB, "api")));
});

test("workflows: SHA-pinned, least privilege, no dangerous triggers, no injection, secrets not echoed", () => {
  const dir = join(ROOT, ".github/workflows");
  for (const f of readdirSync(dir)) {
    const t = read(join(dir, f));
    assert.ok(/^permissions:/m.test(t), f + " sets permissions");
    assert.ok(!/pull_request_target|workflow_run|issue_comment/.test(t.replace(/^\s*#.*$/gm, "")), f + " dangerous trigger");
    for (const m of t.matchAll(/uses:\s*([^\s#]+)/g)) assert.match(m[1], /@[0-9a-f]{40}$/, f + " " + m[1]);
    assert.ok(!/\$\{\{\s*github\.(event|head_ref)/.test(t.replace(/^\s*#.*$/gm, "")), f + " event text in a script");
    assert.ok(!/echo[^\n]*\$\{?JOB_SECRET|set -x/.test(t), f + " echoes the secret");
    for (const m of t.matchAll(/https?:\/\/[^\s"']+/g)) if (/vercel\.app/.test(m[0])) assert.match(m[0], /^https:/);
    for (const m of t.matchAll(/\$\{\{\s*secrets\.JOB_SECRET\s*\}\}/g)) assert.ok(t.indexOf("env:") >= 0);
  }
  assert.ok(!/secrets\./.test(read(join(dir, "ci.yml")).split("access:")[0]), "the test job and the SQL job see no secret");
});

test("every IndexedDB database is emptied by a sign-out path", () => {
  const dbs = { "skatelodge-music": "music/store.js", "skatelodge-journal": "journal/store.js", "skate-lodge-jumplab": "jump/history.js" };
  const acct = read(join(PUB, "js/account.js"));
  for (const [name, file] of Object.entries(dbs)) {
    assert.ok(read(join(PUB, "js", file)).includes(`"${name}"`), name);
    assert.ok(acct.includes(file.replace(/^/, "./")), file + " is cleared on sign-out");
  }
  for (const f of walk(join(PUB, "js")).filter((x) => x.endsWith(".js"))) {
    for (const m of read(f).matchAll(/indexedDB\.open\(\s*([A-Za-z_]+)/g)) assert.ok(["DB", "NAME"].includes(m[1]), f + " opens an unlisted database");
  }
});

test("the service worker keeps only own-origin plain GETs and never /api", () => {
  const sw = read(join(PUB, "sw.js"));
  assert.match(sw, /url\.origin !== self\.location\.origin \|\| url\.pathname\.startsWith\("\/api\/"\)/);
  assert.match(sw, /req\.method !== "GET"/);
  assert.match(sw, /keepable = \(res\) => Boolean\(res\) && res\.status === 200 && res\.type === "basic" && !res\.redirected/);
  /* A tap opens only one of our own fixed pages; spike alerts open /review since the owner's decision of 2026-12-13. */
  assert.match(sw, /const to = tag === "sharpen" \? "\/skates" : tag === "message" \|\| tag === "mention" \? "\/messages" : tag === "clubdate" \? "\/team" : \/\^spike-\[a-z0-9_\]\+\$\/\.test\(tag\) \? "\/review" : "\/"/);
  assert.ok(!/\/api\//.test(sw.split("// END FILES")[0].split("const FILES")[1]), "no api path is kept");
});

test("every vendored library has a notice and its version matches its folder", () => {
  const v = join(PUB, "vendor");
  for (const d of readdirSync(v)) assert.ok(existsSync(join(v, d, "NOTICE.txt")), d);
  assert.match(read(join(v, "three-0.160.0/three.module.min.js")), /const t="160"/);
  assert.ok(read(join(v, "supabase-js-2.119.0/supabase.js")).includes("2.119.0"));
});

test("BUG: the vendored MediaPipe has built-in usage logging to Google, and no document records that only the CSP stops it", () => {
  const bundle = read(join(PUB, "vendor/mediapipe-1.2.3/vision_bundle.mjs"));
  assert.ok(bundle.includes("https://odml.pa.googleapis.com/v1/log"), "premise: the logger is in the file");
  assert.ok(!csp["connect-src"].some((s) => /googleapis/.test(s)), "CSP does block it");
  const docs = [join(PUB, "vendor/mediapipe-1.2.3/NOTICE.txt"), join(ROOT, "SECURITY.md"), join(PUB, "privacy.html")].map(read).join("\n");
  assert.match(docs, /odml\.pa\.googleapis|usage log|telemetry/i, "NOTICE.txt / SECURITY.md should say the library tries to log to Google and connect-src is what stops it");
});
