/* Audit slice 12: journeys between pages ("tap X and it goes to Y"). Every link, redirect, ?param and #hash that one page
   builds and another page reads. Tests named "BUG:" are expected to FAIL against the current code. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PAGES, pageForPath } from "../public/js/frame/pages.js";
import { CARDS, cardFromHash } from "../public/js/skill/cards.js";
import { friendLink, codeFromHash, clubLink, joinFromHash } from "../public/js/friends/code.js";
import { weekKey, todayISO } from "../public/js/util.js";
import { prefixFromUrl } from "../api/pwned.js";

const APP = fileURLToPath(new URL("../", import.meta.url));
const PUB = join(APP, "public");
const read = (p) => readFileSync(join(APP, p), "utf8");

const HTML = readdirSync(PUB).filter((f) => f.endsWith(".html"));
function jsFiles(dir) {
  const out = [];
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) out.push(...jsFiles(p));
    else if (f.endsWith(".js")) out.push(p);
  }
  return out;
}
const JS = jsFiles(join(PUB, "js")).map((p) => ({ file: p.slice(APP.length), src: readFileSync(p, "utf8") }));

/* What the site serves for an address (vercel.json: cleanUrls, no trailing slash; tools/dev.mjs does the same). */
function served(path) {
  const p = String(path).split(/[?#]/)[0];
  if (p === "/") return existsSync(join(PUB, "index.html"));
  if (/\.[a-z0-9]+$/i.test(p)) return existsSync(join(PUB, p));
  return existsSync(join(PUB, p + ".html"));
}

/* ---------- every internal link target exists ---------- */

test("every internal href/src in the HTML pages is a file the site serves", () => {
  const bad = [];
  for (const f of HTML) {
    const src = readFileSync(join(PUB, f), "utf8");
    for (const m of src.matchAll(/\s(?:href|src)="(\/[^"]*)"/g)) if (!served(m[1])) bad.push(`${f}: ${m[1]}`);
  }
  assert.deepEqual(bad, []);
});

test("every page link built in JavaScript (href =, { href: }, location.replace, navigate, openWindow) goes to a served page", () => {
  const bad = [];
  let seen = 0;
  const pats = [
    /\.href\s*=\s*["'`](\/[^"'`$]*)/g,
    /\bhref:\s*["'`](\/[^"'`$]*)/g,
    /location\.(?:replace|assign)\(\s*["'`](\/[^"'`$]*)/g,
    /\.navigate\(\s*["'`](\/[^"'`$]*)/g,
    /openWindow\(\s*["'`](\/[^"'`$]*)/g,
    /redirectTo:\s*`\$\{location\.origin\}(\/[^`]*)`/g,
    /emailRedirectTo:\s*`\$\{location\.origin\}(\/[^`]*)`/g,
    /\$\{origin\}(\/[a-z]+)#/g,
  ];
  const sw = { file: "public/sw.js", src: read("public/sw.js") };
  for (const { file, src } of [...JS, sw]) {
    for (const re of pats) for (const m of src.matchAll(re)) {
      seen++;
      if (!served(m[1])) bad.push(`${file}: ${m[1]}`);
    }
  }
  assert.ok(seen > 15, `found ${seen} links`);
  assert.deepEqual(bad, []);
});

test("every page in the bar and the All sheet exists, and each label names its page", () => {
  const want = { Home: "/home", Ice: "/", Passport: "/passport", Practice: "/practice", "Jump Lab": "/jumplab", Coach: "/coach", Trophies: "/trophies", Friends: "/friends", Club: "/club", You: "/account", Privacy: "/privacy" };
  for (const p of PAGES) {
    assert.ok(served(p.path), p.path);
    assert.equal(want[p.name], p.path, `${p.name} goes to ${p.path}`);
    assert.equal(pageForPath(p.path), p.id);
    assert.equal(pageForPath(p.path === "/" ? "/index.html" : `${p.path}.html`), p.id);
  }
  for (const extra of ["/skill", "/profile", "/review"]) assert.ok(served(extra) && pageForPath(extra), extra);
});

test("the manifest opens the app on a served page", () => {
  const m = JSON.parse(read("public/manifest.webmanifest"));
  assert.ok(served(m.start_url), m.start_url);
});

/* ---------- labels match where they go ---------- */

test("static buttons go where their words say", () => {
  const pairs = [];
  for (const f of HTML) {
    const src = readFileSync(join(PUB, f), "utf8");
    for (const m of src.matchAll(/<a [^>]*href="(\/[^"]*)"[^>]*>([\s\S]*?)<\/a>/g)) {
      const words = m[2].replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      pairs.push([f, words, m[1]]);
    }
  }
  const where = { "Go to your account": "/account", "Sign in": "/account", Friends: "/friends", Coaching: "/coach", Club: "/club", Trophies: "/trophies", "Your profile": "/profile", Privacy: "/privacy", "privacy page": "/privacy", "Jump Lab Measure a jump": "/jumplab", "Log today After you skate": "/practice", "rink schedules": "/", "practice log": "/practice", "Reports to review": "/review", "Jump Lab": "/jumplab" };
  const unknown = [];
  for (const [f, words, href] of pairs) {
    if (href.startsWith("/icon") || href.startsWith("/css") || href.startsWith("/js") || href.startsWith("/manifest") || href.startsWith("/apple") || href.startsWith("/fonts")) continue;
    if (words === "Your lodge" || words === "") {
      // the village picture: its aria-label says it opens the passport
      assert.equal(href, "/passport", f);
      continue;
    }
    if (!(words in where)) unknown.push(`${f}: "${words}" -> ${href}`);
    else assert.equal(href, where[words], `${f}: "${words}"`);
  }
  assert.deepEqual(unknown, []);
  assert.match(read("public/home.html"), /href="\/passport" aria-label="Your lodge: open your rink passport"/);
});

test("links made in JavaScript go where their words say", () => {
  const src = (f) => JS.find((x) => x.file === f).src;
  assert.match(src("public/js/game/bell.js"), /el\("a", [^)]*"Your trophies"\);\s*link\.href = "\/trophies";/);
  assert.match(src("public/js/profile.js"), /el\("a", "pr-chip", "← Friends"\);\s*back\.href = "\/friends";/);
  assert.match(src("public/js/frame.js"), /el\("a", "btn", "Go to You"\);\s*goYou\.href = "\/account";/);
  const kc = src("public/js/game/kisscry.js");
  assert.match(kc, /el\("a", null, "Your account"\), \{ href: "\/account" \}/);
  assert.match(kc, /el\("a", null, "Move it in"\), \{ href: "\/account" \}/);
  // "Move it in" is answered on the account page
  assert.match(read("public/account.html"), /id="movein-ask"/);
  const home = src("public/js/home.js");
  for (const label of ["Find ice", "See the week", "Try Ice"]) assert.match(home, new RegExp(`"${label}"\\);\\s*a\\.href = "/";`), label);
  // "/" is the Ice page
  assert.equal(pageForPath("/"), "ice");
});

/* ---------- #hash: what one page builds, the other reads ---------- */

test("homework links to /skill#id=<skill> that the skill page accepts, for every card", () => {
  assert.match(JS.find((x) => x.file === "public/js/from-coach.js").src, /`\/skill#id=\$\{encodeURIComponent\(h\.skill\)\}`/);
  for (const id of Object.keys(CARDS)) assert.equal(cardFromHash(`#id=${encodeURIComponent(id)}`), id, id);
});

test("a friend's name (Friends, Club roster) opens /profile#u=<name>, and the profile page reads every valid username", () => {
  const consumer = /const m = (\/\^#u=[^\n]*?\$\/)\.exec\(location\.hash\)/.exec(read("public/js/profile.js"));
  assert.ok(consumer, "profile.js reads #u=");
  const re = new Function(`return ${consumer[1]}`)();
  // usernames in the database: '^[a-z0-9_]{3,20}$' (0003_accounts.sql)
  assert.match(read("supabase/migrations/0003_accounts.sql"), /check \(username ~ '\^\[a-z0-9_\]\{3,20\}\$'\)/);
  for (const name of ["abc", "mika_99", "a".repeat(20), "___", "0zz"]) {
    const hash = `#u=${encodeURIComponent(name)}`;
    assert.equal(re.exec(hash)?.[1], name, name);
  }
  assert.match(read("public/js/friends.js"), /`\/profile#u=\$\{encodeURIComponent\(p\.username\)\}`/);
  assert.match(read("public/js/club.js"), /`\/profile#u=\$\{encodeURIComponent\(m\.username\)\}`/);
});

test("friend and club QR links land on the page that reads them, with the same code", () => {
  const code = "ABCDEFGHJK";
  const f = new URL(friendLink(code, "https://skate-lodge.vercel.app"));
  assert.equal(f.pathname, "/friends");
  assert.ok(served(f.pathname));
  assert.equal(codeFromHash(f.hash), code);
  const c = new URL(clubLink(code, "https://skate-lodge.vercel.app"));
  assert.equal(c.pathname, "/club");
  assert.ok(served(c.pathname));
  assert.equal(joinFromHash(c.hash), code);
  // the club sheet's shown form ("ABCDE · FGHJK") typed back in is cleaned to the same code
  const typed = `${code.slice(0, 5)} · ${code.slice(5)}`;
  assert.ok(typed.length <= 14, "fits the input's maxlength");
  assert.equal(typed.toUpperCase().replace(/[^A-Z0-9]/g, ""), code);
});

test("every aria-controls, aria-labelledby and label for= points at an id on the same page", () => {
  const bad = [];
  for (const f of HTML) {
    const src = readFileSync(join(PUB, f), "utf8");
    const ids = new Set([...src.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
    // ids the page's own scripts give at runtime (`x.id = "..."` or id="..." inside a template)
    for (const m of src.matchAll(/<script[^>]*src="\/js\/([^"]+)"/g)) {
      const js = JS.find((x) => x.file === `public/js/${m[1]}`);
      if (js) for (const k of js.src.matchAll(/(?:\.id = |\sid=\\?)"([a-z][\w-]*)"/g)) ids.add(k[1]);
    }
    for (const m of src.matchAll(/\s(?:aria-controls|aria-labelledby|for)="([^"]+)"/g)) {
      for (const id of m[1].split(/\s+/)) if (!ids.has(id)) bad.push(`${f}: #${id}`);
    }
  }
  assert.deepEqual(bad, []);
});

/* ---------- ?param: what one side builds, the other reads ---------- */

test("Home and Ice ask /api/week?start= for a Monday, the name and shape the server reads", () => {
  const api = read("api/week.js");
  assert.match(api, /query\(req\)\.get\("start"\)/);
  for (const f of ["public/js/home.js", "public/js/week.js"]) assert.match(read(f), /`\/api\/week\?start=\$\{encodeURIComponent\(start\)\}`/, f);
  // both pages work out the Monday the same way: getDay() of noon on the day, back to Monday
  for (let i = 0; i < 14; i++) {
    const d = new Date(2026, 11, 1 + i, 12);
    const today = todayISO(d);
    const back = (new Date(today + "T12:00:00").getDay() + 6) % 7;
    const mon = todayISO(new Date(d.getFullYear(), d.getMonth(), d.getDate() - back, 12));
    assert.equal(mon, weekKey(today), today);
  }
});

test("the breach check sends ?prefix= in the shape /api/pwned reads", async () => {
  const { breachCount } = await import("../public/js/account/breach.js");
  let asked = null;
  await breachCount("correct horse battery", async (prefix) => {
    asked = `/api/pwned?prefix=${prefix}`;
    return { ok: false };
  });
  assert.match(read("public/js/account/breach.js"), /`\/api\/pwned\?prefix=\$\{prefix\}`/);
  assert.ok(prefixFromUrl(asked), asked);
});

test("sign-in email links come back to /account, the one page that reads their ?code", () => {
  const acc = read("public/js/account.js");
  const back = [...acc.matchAll(/[Rr]edirectTo:\s*`\$\{location\.origin\}(\/[^`]*)`/g)].map((m) => m[1]);
  assert.ok(back.length >= 3);
  for (const p of back) assert.equal(p, "/account");
  assert.match(read("public/js/account/client.js"), /detectSessionInUrl: location\.pathname === "\/account"/);
  assert.match(acc, /url\.searchParams\.has\("code"\)/);
});

/* ---------- signed out: sent somewhere sensible, and brought back ---------- */

test("every page that needs an account sends a signed-out visitor to /account", () => {
  for (const f of ["profile.html", "friends.html", "club.html", "coach.html", "trophies.html", "passport.html", "review.html"]) {
    const src = readFileSync(join(PUB, f), "utf8");
    const need = /<section[^>]*id="need"[\s\S]*?<\/section>/.exec(src);
    assert.ok(need, `${f} has a "need an account" card`);
    assert.match(need[0], /href="\/account"/, f);
  }
});

test("a friend code scanned while signed out waits in the tab, and the account page sends the skater back to Friends", () => {
  const key = /const PENDING = "([^"]+)"/.exec(read("public/js/friends.js"))[1];
  const acc = read("public/js/account.js");
  assert.match(acc, new RegExp(`sessionStorage\\.getItem\\("${key.replace(/\./g, "\\.")}"\\)\\)\\s*return location\\.replace\\("/friends"\\)`));
  assert.match(read("public/friends.html"), /id="signin"[\s\S]*?you'll come back here[\s\S]*?href="\/account"/);
});

test("BUG: a club invite scanned while signed out is never brought back to the Club page after signing in", () => {
  // club.js keeps the invite from /club#join=CODE in this tab under its own key, exactly as friends.js does ...
  const club = read("public/js/club.js");
  const key = /const PENDING = "([^"]+)"/.exec(club)[1];
  assert.match(club, /if \(fromLink\) sessionStorage\.setItem\(PENDING, fromLink\)/);
  // ... but only the friend code is looked at once the skater has signed in on /account.
  const acc = read("public/js/account.js");
  assert.ok(
    acc.includes(`"${key}"`) && /location\.(?:replace|assign)\(\s*"\/club"/.test(acc),
    `account.js never reads "${key}" or sends the skater back to /club, so a scanned club invite is dropped after sign-in`,
  );
});

test("BUG: a signed-out skater who scans a club invite is not told the invite will wait for them", () => {
  // friends.html has a separate "Sign in to add a friend" card for this case; club.html shows only the generic card,
  // and club.js decides on it before even looking at the waiting invite.
  const html = read("public/club.html");
  const outside = html.replace(/<div class="stack" id="page"[\s\S]*?<\/main>/, "</main>"); // #page is hidden when signed out
  assert.match(outside, /<section[^>]*hidden>[\s\S]*?invite[\s\S]*?href="\/account"[\s\S]*?<\/section>/i, "no card outside #page that mentions the invite and links to sign in");
});

/* ---------- SECURITY.md: the ticked boxes in section 9 still hold ---------- */

test("SECURITY.md section 9 ticked boxes: CSP, HSTS and Permissions-Policy as written", () => {
  const v = JSON.parse(read("vercel.json"));
  const all = v.headers.find((h) => h.source === "/(.*)").headers;
  const h = Object.fromEntries(all.map((x) => [x.key.toLowerCase(), x.value]));
  const csp = Object.fromEntries(h["content-security-policy"].split(";").map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
  assert.deepEqual(csp["script-src"], ["'self'", "'wasm-unsafe-eval'"]);
  assert.deepEqual(csp["frame-ancestors"], ["'none'"]);
  for (const src of csp["connect-src"]) assert.ok(src === "'self'" || /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(src), src);
  assert.match(h["strict-transport-security"], /max-age=\d{7,}/);
  assert.match(h["permissions-policy"], /camera=\(self\)/);
  assert.match(h["permissions-policy"], /geolocation=\(self\)/);
  assert.match(h["permissions-policy"], /microphone=\(\)/);
  // "nothing written inline": no inline script, no on…= handlers, no javascript: links, no style="" in any page
  for (const f of HTML) {
    const src = readFileSync(join(PUB, f), "utf8");
    for (const m of src.matchAll(/<script\b([^>]*)>/g)) assert.match(m[1], /\ssrc="/, `${f}: inline <script>`);
    assert.doesNotMatch(src, /\son[a-z]+="/, f);
    assert.doesNotMatch(src, /javascript:/i, f);
    assert.doesNotMatch(src.replace(/<svg[\s\S]*?<\/svg>/g, ""), /\sstyle="/, f);
  }
});
