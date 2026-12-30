/* Sweep 14: the connections between pages ("click X, it should go to Y"). Reads the files only (and runs the real sw.js and
   the small pure modules). It adds what tests/site.test.js does not already prove: that a hash or parameter one page
   writes is read by the page it points to (same name, same allowed values, same format), that labels name the page they
   open, that every page a skater can open from the All sheet or a link is kept by the service worker, that each
   signed-in-only page has its signed-out and no-signal card, and that the claims ticked in SECURITY.md hold in the code.
   A test that starts with "BUG:" is expected to FAIL against the current code. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { swList } from "../tools/sw-files.mjs";

const PUB = fileURLToPath(new URL("../public/", import.meta.url));
const read = (f) => readFileSync(join(PUB, f), "utf8");
const PAGES = readdirSync(PUB).filter((f) => f.endsWith(".html")).sort();
const HTML = Object.fromEntries(PAGES.map((f) => [f, read(f)]));
function walk(dir) {
  const out = [];
  for (const name of readdirSync(join(PUB, dir))) {
    const rel = `${dir}/${name}`;
    if (statSync(join(PUB, rel)).isDirectory()) out.push(...walk(rel));
    else out.push(rel);
  }
  return out;
}
const SCRIPTS = walk("js").filter((f) => f.endsWith(".js"));
const SRC = Object.fromEntries(SCRIPTS.map((f) => [f, read(f)]));
const lineOf = (text, index) => text.slice(0, index).split("\n").length;
const pageOf = (path) => (path === "/" ? "index.html" : `${path.replace(/^\//, "")}.html`);

/* The scripts a page runs: the ones it loads and everything they import (as site.test.js does). */
function importsOf(file) {
  const src = SRC[file];
  if (src == null) return [];
  const out = [];
  for (const m of src.matchAll(/(?:^|\n)\s*(?:import|export)\s[^;]*?from\s*["']([^"']+)["']|(?:^|\n)\s*import\s*["']([^"']+)["']/g)) {
    const spec = m[1] || m[2];
    if (spec.startsWith(".") || spec.startsWith("/")) out.push(spec);
  }
  return out.map((spec) => relative(PUB, spec.startsWith("/") ? join(PUB, spec) : resolve(dirname(join(PUB, file)), spec))).filter((f) => f.startsWith("js/"));
}
function scriptsOfPage(page) {
  const loaded = [...HTML[page].matchAll(/<script[^>]*\ssrc="\/(js\/[^"]+)"/g)].map((m) => m[1]);
  const all = new Set();
  const visit = (f) => {
    if (all.has(f)) return;
    all.add(f);
    importsOf(f).forEach(visit);
  };
  loaded.forEach(visit);
  return all;
}
const USERS = new Map();
for (const page of PAGES) for (const f of scriptsOfPage(page)) USERS.set(f, [...(USERS.get(f) || []), page]);
/* What a page's own code says: its scripts, without the ones every page runs (the frame, sync, the bell...). */
/* game/goes.js is on every page with the bell; only Trophies reads an address with it (askedFor). */
const ownCode = (page) => [...scriptsOfPage(page)].filter((f) => (USERS.get(f) || []).length < 10 || (page === "trophies.html" && f === "js/game/goes.js")).map((f) => SRC[f]).join("\n");

/* ---------- 1. a hash one page writes is read by the page it opens ---------- */

/* Every "/page#key=value&key2=value2" a script builds. */
function producers() {
  const out = [];
  for (const [file, src] of Object.entries(SRC)) {
    for (const m of src.matchAll(/["'`](\/[a-z]+)#([^"'`\n]*)/g)) {
      /* The text up to the end of the line, so a nested template (`&d=${day}`) still shows its key. */
      const tail = src.slice(m.index + 1 + m[1].length, src.indexOf("\n", m.index));
      const keys = [...tail.matchAll(/[#&]([a-z]+)=/g)].map((k) => k[1]);
      const bare = /^#([a-z]+)(?![a-z=])/.exec(tail);
      out.push({ file, line: lineOf(src, m.index), path: m[1], keys, bare: bare && !keys.length ? bare[1] : null, tail });
    }
  }
  return out;
}

test("every /page#key= link names a page that exists and a key that page reads", () => {
  const bad = [];
  const seen = new Set();
  for (const p of producers()) {
    const page = pageOf(p.path);
    if (!HTML[page]) {
      bad.push(`${p.file}:${p.line} ${p.path} is not a page`);
      continue;
    }
    const code = ownCode(page);
    for (const k of p.keys) {
      seen.add(`${p.path}#${k}`);
      if (!new RegExp(`get\\(\\s*["']${k}["']\\s*\\)|#${k}=|["']#${k}=|\\[#&\\]${k}=|\\^#${k}=`).test(code)) bad.push(`${p.file}:${p.line} ${p.path}#${k}= is never read by ${page}`);
    }
    if (p.bare) {
      seen.add(`${p.path}#${p.bare}`);
      if (!new RegExp(`["']#${p.bare}["']|#${p.bare}\\b`).test(code)) bad.push(`${p.file}:${p.line} ${p.path}#${p.bare} is never read by ${page}`);
    }
  }
  assert.deepEqual(bad, []);
  assert.ok(seen.size >= 10, `the scan saw ${seen.size} hash links: it has stopped finding them`);
});

test("the values a link puts in v= and from= are values the page it opens accepts", () => {
  const bad = [];
  for (const p of producers()) {
    const page = pageOf(p.path);
    if (!HTML[page]) continue;
    const code = ownCode(page);
    for (const k of ["v", "from"]) {
      const m = new RegExp(`[#&]${k}=([a-z]+)`).exec(p.tail);
      if (m && !new RegExp(`["']${m[1]}["']`).test(code)) bad.push(`${p.file}:${p.line} ${p.path} sends ${k}=${m[1]}, which ${page} never names`);
    }
  }
  assert.deepEqual(bad, []);
});

test("journal.js: every from= and v= it writes into its own address is one it reads back", () => {
  const src = SRC["js/journal.js"];
  const allowed = /\["music", "programs", "practice"\]\.includes\(from\)/.test(src);
  assert.ok(allowed);
  for (const m of src.matchAll(/from:\s*"([a-z]+)"/g)) assert.ok(["music", "programs", "practice"].includes(m[1]), m[1]);
  for (const m of src.matchAll(/\bv:\s*"([a-z]+)"/g)) assert.ok(/q\.get\("v"\) === "write"/.test(src) && m[1] === "write", `v=${m[1]}`);
});

test("programs, music and journal: the day and ids they hand each other are the same shape on both sides", async () => {
  const J = await import(join(PUB, "js/journal/model.js"));
  const { todayISO } = await import(join(PUB, "js/util.js"));
  assert.ok(J.realDay(todayISO()), "a day from todayISO is a real day to the journal");
  assert.ok(J.realDay("2026-02-28") && !J.realDay("2026-02-30") && !J.realDay("26-2-3"));
  /* Every link that carries d= uses the YYYY-MM-DD day (sessions.js writes the page's own day). */
  for (const [file, src] of Object.entries(SRC)) for (const m of src.matchAll(/&d=\$\{([^}]+)\}/g)) assert.ok(/day/.test(m[1]), `${file}: d=${m[1]}`);
  /* Ids are put in an address with encodeURIComponent and read back by URLSearchParams / decodeURIComponent. */
  const id = "p_ab&c=d#e f";
  assert.equal(new URLSearchParams(`p=${encodeURIComponent(id)}&v=journal`).get("p"), id);
});

test("BUG: After skating's 'Write in your journal' names the day (/journal#d=), and the journal's program picker throws it away", () => {
  const after = SRC["js/home/after.js"];
  assert.match(after, /\/journal#d=\$\{end\.day\}/, "after.js sends an earlier day (an overnight session) as /journal#d=");
  const journal = SRC["js/journal.js"];
  /* With no program in the address the journal draws its picker; the picker's links must carry the day it was given. */
  const pick = journal.slice(journal.indexOf("function renderPick"), journal.indexOf("function renderHow"));
  assert.ok(pick.includes("hashFor("), "the picker builds its links with hashFor");
  assert.doesNotMatch(pick, /d:\s*todayISO\(\)/, "the picker links say d: todayISO(), so /journal#d=<yesterday> writes today's page for last night's session");
});

test("the journal reads d= even with no program, so the day survives to the picker (the reader half of the handoff)", () => {
  const journal = SRC["js/journal.js"];
  const read = journal.slice(journal.indexOf("function readHash"), journal.indexOf("function openPage"));
  assert.ok(read.indexOf('q.get("d")') < read.indexOf("openPage()"));
  assert.match(read, /state\.day = /);
});

/* ---------- 2. codes that wait in the tab ---------- */

test("friend and club codes: what a QR carries is what the page reads, and the waiting keys agree on every page that uses them", async () => {
  const C = await import(join(PUB, "js/friends/code.js"));
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let i = 0; i + 10 <= letters.length + 10; i += 11) {
    const code = (letters + letters).slice(i, i + 10);
    assert.equal(C.codeFromHash(new URL(C.friendLink(code, "https://skate-lodge.vercel.app")).hash), code);
    assert.equal(C.joinFromHash(new URL(C.clubLink(code, "https://skate-lodge.vercel.app")).hash), code);
    /* A friend QR is never taken as a club invite, nor the other way. */
    assert.equal(C.joinFromHash(new URL(C.friendLink(code, "https://skate-lodge.vercel.app")).hash), null);
    assert.equal(C.codeFromHash(new URL(C.clubLink(code, "https://skate-lodge.vercel.app")).hash), null);
  }
  const keyOf = (file, name) => new RegExp(`const ${name} = "([^"]+)"`).exec(SRC[file])?.[1];
  const friend = keyOf("js/friends.js", "PENDING"), club = C.CLUB_WAIT;
  assert.ok(friend && club && friend !== club);
  /* account.js (sign-in), the sign-out cleaners and the pages must use the same two keys. */
  assert.ok(SRC["js/account.js"].includes(`getItem("${friend}")`) && SRC["js/account.js"].includes("waitingClubCode()"));
  assert.ok(SRC["js/account.js"].includes(`"${friend}", "${club}"`), "forgetWaitingCodes clears both");
  assert.ok(SRC["js/account/clear.js"].includes(`"${friend}"`) && SRC["js/account/clear.js"].includes(`"${club}"`), "clear this phone clears both");
  /* After sign-in each key goes to the page that finishes it. */
  assert.match(SRC["js/account.js"], new RegExp(`getItem\\("${friend}"\\)\\) return location\\.replace\\("/friends"\\)`));
  assert.match(SRC["js/account.js"], /waitingClubCode\(\)[\s\S]{0,220}return location\.replace\("\/club"\)/);
});

test("a signed-out visitor with a waiting code is told they will come back, and the card sends them to the account page", () => {
  assert.match(HTML["friends.html"], /id="signin"[\s\S]*?you'll come back here[\s\S]*?href="\/account"/);
  assert.match(SRC["js/club.js"], /Make an account, or sign in if you have one, and you'll come straight back here/);
  assert.match(HTML["club.html"], /id="need"[\s\S]*?href="\/account"/);
});

test("profile links carry a username the profile page accepts (and the sign-up form's own pattern is the same)", () => {
  const profile = /\^#u=\(\[([^\]]+)\]\{(\d+),(\d+)\}\)\$/.exec(SRC["js/profile.js"]);
  assert.ok(profile, "profile.js reads #u=");
  const form = /pattern="\[([^\]]+)\]\{(\d+),(\d+)\}"/.exec(HTML["account.html"]);
  assert.deepEqual(profile.slice(1), form.slice(1), "the profile page reads the usernames the account page allows");
  assert.match(SRC["js/friends.js"], /\^\[a-z0-9_\]\{3,20\}\$/);
});

/* ---------- 3. skill cards ("From your coach" homework) ---------- */

test("every skill with a card is one the homework link opens: the card id survives the address", async () => {
  const { CARDS, cardFromHash } = await import(join(PUB, "js/skill/cards.js"));
  const bad = Object.keys(CARDS).filter((id) => cardFromHash(`#id=${encodeURIComponent(id)}`) !== id);
  assert.deepEqual(bad, []);
  assert.match(SRC["js/from-coach.js"], /Object\.hasOwn\(CARDS, h\.skill\)/);
  assert.match(SRC["js/from-coach.js"], /`\/skill#id=\$\{encodeURIComponent\(h\.skill\)\}`/);
  assert.match(SRC["js/skill.js"], /cardFromHash\(location\.hash\)/);
  /* Every card is a skill in the skill lists (so a card can't be named by a coach and not exist). */
  const index = JSON.parse(read("data/skills/index.json"));
  const ids = new Set();
  for (const l of index.lists) JSON.stringify(JSON.parse(read(`data/skills/${l.file}`)), (k, v) => (v && typeof v === "object" && typeof v.id === "string" ? (ids.add(v.id), v) : v));
  assert.deepEqual(Object.keys(CARDS).filter((id) => !ids.has(id)), []);
});

/* ---------- 4. labels name the page they open ---------- */

const NAMES = [
  [/^(?:‹ |← )?Home$/, "/home"],
  [/^(?:‹ |← )?Practice$/, "/practice"],
  [/^(?:‹ |← )?Sessions$/, "/sessions"],
  [/^(?:‹ |← )?Journal$/, "/journal"],
  [/^(?:‹ |← )?Music room$/, "/music"],
  [/^(?:‹ |← )?Programs?$/, "/programs"],
  [/^(?:‹ |← )?My skates$/, "/skates"],
  [/^(?:‹ |← )?Friends$/, "/friends"],
  [/^(?:‹ |← )?Club$/, "/club"],
  [/^Trophies$|^Your trophies$/, "/trophies"],
  [/^Privacy$/, "/privacy"],
  [/^Jump Lab$/, "/jumplab"],
  [/^Rink map$|^Open the rink map$/, "/map"],
  [/^Skate shops$|^Find a skate shop$/, "/shops"],
  [/^Go to your account$|^Your account$|^Sign in$/, "/account"],
  [/^Your profile$/, "/profile"],
  [/^Reports to review$/, "/review"],
  [/^Open the music room$|^the music room$/, "/music"],
  [/^Warm up$/, "/warmup"],
  [/^Open that page$|^See your journal$/, null],
];

/* Every <a href="/x">label</a> in a page or in a script's template, and every link("label", cls, "/x") the scripts make. */
function anchors() {
  const out = [];
  const add = (where, line, href, label) => out.push({ where, line, href, label: label.replace(/\s+/g, " ").trim() });
  const scan = (where, text) => {
    for (const m of text.matchAll(/<a\b[^>]*?\shref="(\/[^"$]*|\/)"[^>]*>([^<$]{1,60})</g)) add(where, lineOf(text, m.index), m[1], m[2]);
    for (const m of text.matchAll(/\blink\(\s*"([^"]{1,60})"\s*,\s*"[^"]*"\s*,\s*"(\/[^"]*)"\s*\)/g)) add(where, lineOf(text, m.index), m[2], m[1]);
  };
  for (const [f, t] of Object.entries(HTML)) scan(f, t);
  for (const [f, t] of Object.entries(SRC)) scan(f, t);
  return out;
}

test("a link's words name the page it goes to", () => {
  const bad = [];
  let checked = 0;
  for (const a of anchors()) {
    const path = a.href.split(/[?#]/)[0];
    for (const [re, dest] of NAMES) {
      if (!re.test(a.label)) continue;
      checked++;
      if (dest && path !== dest) bad.push(`${a.where}:${a.line} "${a.label}" goes to ${a.href}, not ${dest}`);
    }
  }
  assert.deepEqual(bad, []);
  assert.ok(checked >= 25, `only ${checked} named links were found`);
});

test("the Practice tiles are the pages they say: name, address and data-page agree with the menu list", async () => {
  const { PAGES: MENU, pageForPath } = await import(join(PUB, "js/frame/pages.js"));
  const tiles = [...HTML["practice.html"].matchAll(/<li><a href="([^"]+)"><span class="jelly" data-c="([^"]+)"[^>]*><\/span>([^<]+)<\/a>/g)];
  assert.deepEqual(tiles.map((t) => t[3]), ["Sessions", "Journal", "Music", "Jump Lab", "Warm up", "Programs", "Coach", "My skates"]);
  for (const [, href, id, name] of tiles) {
    assert.equal(href, `/${id}`, `${name}: data-page ${id} but href ${href}`);
    assert.ok(served(href), href);
    const menu = MENU.find((p) => p.id === id);
    /* A page in the menu keeps its menu name (a tile may be a shorter form of it); the others belong to Practice. */
    if (menu) assert.ok(menu.name.startsWith(name), `${name} vs the menu's ${menu.name}`);
    else assert.equal(pageForPath(href), "practice", `${href} should light Practice`);
  }
});

function served(path) {
  const p = path.split(/[?#]/)[0];
  if (p === "/") return "index.html";
  const rel = p.replace(/^\//, "");
  if (existsSync(join(PUB, rel)) && statSync(join(PUB, rel)).isFile()) return rel;
  return !rel.includes(".") && existsSync(join(PUB, `${rel}.html`)) ? `${rel}.html` : null;
}

/* The "‹" and "›" marks sit in aria-hidden spans so screen readers skip them (commit c1a7a1a, 2026-12-13). The three link
   tests below check each link's target, the words it speaks, and that the mark is still drawn, hidden from readers (the
   owner, 2026-12-13: "Yes, correct them"). */
/* Every back arrow is the same drawing, never a letter (2026-12-26). */
const BACK = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>';
/* An <a> with this class and href in the html: what it speaks (hidden spans and tags out) and whether it draws a mark. */
function anchor(html, cls, href) {
  const m = new RegExp(`<a class="${cls}"(?: id="[^"]*")? href="${href.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"(?: hidden)?>([\\s\\S]*?)<\\/a>`).exec(html);
  assert.ok(m, `no <a class="${cls}" href="${href}">`);
  return { spoken: m[1].replace(/<span aria-hidden="true">[^<]*<\/span>/g, "").replace(/<[^>]+>/g, "").trim(), inner: m[1] };
}
function backLink(html, cls, href, words) {
  const a = anchor(html, cls, href);
  assert.equal(a.spoken, words, `${href} says "${words}"`);
  assert.ok(a.inner.includes(BACK), `${href} draws the back arrow, hidden from screen readers`);
}

test("Home's buttons: Jump Lab, your pond, Start, Warm up, Sessions, End session and the blade card open what they say", () => {
  const h = HTML["home.html"];
  for (const [to, name] of [["jumplab", "Jump Lab"], ["warmup", "Warm up"], ["music", "Music"], ["coach", "Coach"], ["sessions", "Sessions"], ["journal", "Journal"], ["passport", "Passport"], ["map", "Rink map"]]) {
    assert.match(h, new RegExp(`<li><a href="/${to}"><span class="jelly"[^>]*>(?:(?!</li>).)*</span>${name}</a></li>`), name);
  }
  assert.match(h, /class="hm-pond pn" href="\/pond"[^>]*aria-label="Your pond"/);
  const skates = SRC["js/home/skates.js"];
  assert.match(skates, /\["warm", "Warm up", "\/warmup"\], \["sessions", "Sessions", "\/sessions"\]/);
  assert.match(skates, /btn\("", "btn hm-go", \(\) => startIce\([\s\S]*?"Start"\)/);
  assert.match(skates, /btn\("End session", "btn hm-end", \(\) => endIt\(clock, endBtn\)\)/);
  assert.match(skates, /async function endIt\(clock, opener\) \{[\s\S]{0,260}openEnd\(clock, opener\);/, "for a club that counts practice, checking out comes first");
  assert.match(skates, /openAfter\(clock,/, "End session opens the After skating sheet");
  assert.match(skates, /pair \? "\/skates" : "\/skates#setup"/);
  assert.match(skates, /link\("I got them sharpened", [^)]*"\/skates#sharpened"\)/);
  /* "Log today" lands on the log: practice.js reads #log. */
  assert.match(SRC["js/practice.js"], /location\.hash !== "#log"/);
  /* The sheet's two exits write what Practice and the journal read. */
  const after = SRC["js/home/after.js"];
  assert.match(after, /link\("Add falls and notes ", "af-more", "\/practice#log"\)/);
  assert.match(after, /more\.append\(goIcon\(\)\);/, "the arrow is drawn, hidden from screen readers");
  assert.match(SRC["js/skates.js"], /location\.hash === "#sharpened"/);
  assert.match(SRC["js/skates.js"], /location\.hash === "#setup"/);
});

test("the sharpening alert's and the blade card's 'Find a skate shop' go to the shops page, which has a way back", () => {
  backLink(HTML["shops.html"], "rk-back", "/skates", "My skates");
  backLink(HTML["skates.html"], "rk-back is-in", "/skates", "My skates");
  backLink(HTML["warmup.html"], "wu-back", "/practice", "Practice");
  assert.match(SRC["js/skates.js"], /link\("Find a skate shop", "btn btn--warn sk-wide", "\/shops"\)/);
});

test("the back links on the journal go where the page was opened from", () => {
  const src = SRC["js/journal.js"];
  assert.match(src, /state\.from === "music"\) return \{ href: `\/music#p=\$\{enc\(p\.id\)\}`, words: "Music room"/);
  assert.match(src, /state\.from === "programs"\) return \{ href: `\/programs#p=\$\{enc\(p\.id\)\}&v=journal`/);
  assert.match(src, /return \{ href: "\/journal", words: "Journal" \}/);
  /* One arrow on the night band says where it goes; the ‹ is hidden from screen readers. */
  assert.match(src, /if \(back\) \(\$\("jn-back"\)\.href = back\.href\), \(\$\("jn-back-to"\)\.textContent = back\.words\);/);
  assert.match(src, /setHeader\(p\.name, "", \{ back: backTo\(p\), days: p \}\)/);
  assert.match(HTML["journal.html"], /id="jn-back" href="\/journal" hidden><svg class="ic" viewBox="0 0 24 24" aria-hidden="true">.*?<\/svg><span class="sr" id="jn-back-to">Journal<\/span><\/a>/);
  /* "Edit" beside a program's elements in the music room opens it in the planner. */
  assert.match(SRC["js/music.js"], /const plan = `\/programs#p=\$\{encodeURIComponent\(p\.id\)\}`/);
  assert.match(SRC["js/music.js"], /<a href="\$\{plan\}"/);
  assert.match(SRC["js/programs.js"], /href="\/music#p=\$\{encodeURIComponent\(p\.id\)\}">(?:(?!<\/a>).)*<b>Open the music room<\/b>/);
});

/* ---------- 5. the All sheet, the bar and the service worker ---------- */

test("every page in the All sheet and bar is kept by the service worker, and so is every page a link or script opens", async () => {
  const { PAGES: MENU, DEFAULT_FAVS, pageForPath, grouped } = await import(join(PUB, "js/frame/pages.js"));
  const kept = new Set(swList().files);
  const sw = read("sw.js");
  for (const f of JSON.parse(/const FILES = (\[[\s\S]*?\]);/.exec(sw)[1])) assert.ok(kept.has(f), `${f} is in sw.js but not in the list`);
  const missing = [];
  for (const p of MENU) if (!kept.has(p.path)) missing.push(`menu: ${p.name} ${p.path}`);
  for (const id of DEFAULT_FAVS) assert.ok(MENU.some((p) => p.id === id), `favourite ${id} is a page`);
  assert.equal(grouped().flatMap((g) => g.pages).length, MENU.length, "every page is in exactly one group of the sheet");
  for (const p of MENU) assert.equal(pageForPath(p.path), p.id, `${p.path} lights ${p.id}`);
  for (const a of anchors()) {
    const path = a.href.split(/[?#]/)[0];
    if (served(path) && !kept.has(path === "/" ? "/" : path)) missing.push(`${a.where}:${a.line} ${path}`);
  }
  for (const p of producers()) if (served(p.path) && !kept.has(p.path)) missing.push(`${p.file}:${p.line} ${p.path}`);
  /* The pages other pages open, and the install's start page. */
  const manifest = JSON.parse(read("manifest.webmanifest"));
  assert.ok(kept.has(manifest.start_url), `start_url ${manifest.start_url}`);
  for (const f of ["/privacy", "/profile", "/review", "/skill", "/programs", "/journal", "/shops", "/sessions", "/warmup"]) if (!kept.has(f)) missing.push(f);
  assert.deepEqual(missing, []);
});

test("the files the pages fetch by name are published, and the skill lists they name are all kept", () => {
  const kept = new Set(swList().files);
  const bad = [];
  for (const [f, src] of Object.entries(SRC)) {
    for (const m of src.matchAll(/fetch\(\s*["'`](\/[^"'`$?]*)/g)) {
      if (m[1].startsWith("/api/")) {
        if (!existsSync(join(PUB, "../api", `${m[1].slice(5)}.js`))) bad.push(`${f}:${lineOf(src, m.index)} ${m[1]} has no function in api/`);
      } else if (!kept.has(m[1]) && !existsSync(join(PUB, m[1]))) bad.push(`${f}:${lineOf(src, m.index)} ${m[1]}`);
    }
  }
  const index = JSON.parse(read("data/skills/index.json"));
  for (const l of index.lists) if (!kept.has(`/data/skills/${l.file}`)) bad.push(`/data/skills/${l.file} is not kept`);
  assert.ok(kept.has("/data/skills/index.json"));
  assert.deepEqual(bad, []);
});

/* ---------- 6. alerts: what a tap on a notification opens ---------- */

function clickAlert(tag) {
  const handlers = {};
  const opened = [];
  const self = {
    location: new URL("https://skate-lodge.vercel.app/sw.js"),
    addEventListener: (t, fn) => (handlers[t] = fn),
    skipWaiting: async () => {},
    clients: { claim: async () => {}, matchAll: async () => [], openWindow: async (u) => void opened.push(u) },
    registration: { showNotification: async () => {} },
  };
  vm.runInNewContext(read("sw.js"), { self, caches: {}, fetch: async () => ({}), URL, Set, Map, Promise, Error, Boolean, JSON, Array });
  let p;
  handlers.notificationclick({ notification: { tag, close() {} }, waitUntil: (x) => (p = x) });
  return p.then(() => opened);
}

test("a tap on the week-change alert opens the week, and on the sharpen alert opens My skates", async () => {
  assert.deepEqual(await clickAlert("ice"), ["/"]);
  assert.deepEqual(await clickAlert("sharpen"), ["/skates"]);
});

test("BUG: a tap on the owner's spike alert opens the week, not the Reports page the alert is about", async () => {
  for (const tag of ["spike-signups", "spike-reports", "spike-under13"]) assert.deepEqual(await clickAlert(tag), ["/review"], `${tag} should open /review`);
});

/* ---------- 7. signed out, and signed in with no signal: the card each page shows ---------- */

const NEEDING = { "club.html": /Clubs need an account/, "friends.html": /Friends need an account/, "coach.html": /Coaching needs an account/, "map.html": /rink map needs an account/, "passport.html": /passport needs an account/, "trophies.html": /Trophies need an account/, "profile.html": /Profiles need an account/, "review.html": /Only the owner sees this page/ };

test("each signed-in-only page has a #need card that names what needs an account and links to the account page", () => {
  for (const [page, words] of Object.entries(NEEDING)) {
    const card = /<section[^>]*id="need"[\s\S]*?<\/section>/.exec(HTML[page]);
    assert.ok(card, `${page} has no #need card`);
    assert.match(card[0], words, page);
    assert.match(card[0], /<a class="btn" href="\/account">Go to your account<\/a>/, page);
    assert.match(card[0], /\shidden\b/.test(card[0].split(">")[0]) ? /./ : /hidden/, `${page}: the card must start hidden`);
  }
});

test("each of those pages' scripts reaches the card through need.js, so 'signed in, no signal' says so instead of 'sign in'", () => {
  for (const page of Object.keys(NEEDING)) {
    const own = ownCode(page);
    assert.match(own, /explainNeed|showNeed/, `${page} never shows its card`);
    assert.match(own, /account\/need\.js/, `${page} doesn't use need.js`);
    assert.match(HTML[page], /id="loading"/, `${page} has a Loading line`);
    assert.match(own, /\$\("loading"\)\.hidden = true/, `${page} never hides its Loading line`);
  }
});

test("need.js: the no-signal card keeps the page's own words for the heading and swaps the link for Try again", async () => {
  const { AWAY, needWhy } = await import(join(PUB, "js/account/need.js"));
  assert.equal(needWhy({ session: null, trouble: "", online: true }), "account");
  assert.equal(needWhy({ session: { user: {}, ready: true }, trouble: "signal", online: true }), "away");
  assert.equal(needWhy({ session: { user: {}, ready: true }, trouble: "", online: false }), "away");
  assert.equal(needWhy({ session: { user: {} }, trouble: "signal", online: false }), "account", "a sign-in still waiting for its code isn't signed in");
  assert.match(AWAY.title, /Can't reach your account/);
  assert.match(AWAY.text, /signal/);
});

test("signed in on the pages that keep things on the phone, nothing is hidden behind an account: Home, Practice, Sessions, Skates, Warm-up, Programs, Journal, Music, Jump Lab, Ice", () => {
  for (const page of ["home.html", "practice.html", "sessions.html", "skates.html", "warmup.html", "programs.html", "journal.html", "music.html", "jumplab.html", "index.html", "shops.html"]) {
    assert.doesNotMatch(HTML[page], /id="need"/, `${page} says it needs an account`);
  }
});

/* ---------- 8. SECURITY.md's ticked boxes (a content security policy with nothing inline and nothing built from text) ---------- */

test("SECURITY.md [x] content security policy: no page or script writes code or style inline, builds code from text, or reaches another site", () => {
  const bad = [];
  for (const [page, html] of Object.entries(HTML)) {
    for (const m of html.matchAll(/<script\b(?![^>]*\ssrc=)[^>]*>/g)) bad.push(`${page}:${lineOf(html, m.index)} inline script`);
    for (const m of html.matchAll(/\son[a-z]+\s*=\s*"/g)) bad.push(`${page}:${lineOf(html, m.index)} inline handler`);
    for (const m of html.matchAll(/\sstyle\s*=\s*"|<style\b|javascript:/g)) bad.push(`${page}:${lineOf(html, m.index)} inline style or javascript: link`);
    for (const m of html.matchAll(/<(?:script|link|img|iframe|source|video|audio)\b[^>]*\s(?:src|href)="(https?:)?\/\/[^"]*"/g)) if (!/rel="(?:noopener)/.test(m[0])) bad.push(`${page}:${lineOf(html, m.index)} another site: ${m[0].slice(0, 80)}`);
  }
  for (const [file, src] of Object.entries(SRC)) {
    const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");
    for (const m of code.matchAll(/\beval\(|new Function\(|document\.write\(|setTimeout\(\s*["'`]|setInterval\(\s*["'`]|setAttribute\(\s*["']style["']|\.cssText\b|\sstyle="/g)) bad.push(`${file}:${lineOf(code, m.index)} ${m[0]}`);
    for (const m of code.matchAll(/\b(?:fetch|import)\(\s*["'`]https?:/g)) bad.push(`${file}:${lineOf(code, m.index)} ${m[0]}`);
    for (const m of code.matchAll(/\b(?:src|\.src)\s*=\s*["'`]https?:/g)) if (!(file === "js/start.js" && code.startsWith('.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";', m.index)) && !(file === "js/videos.js" && code.startsWith(".src = `https://www.youtube-nocookie.com/embed/${v.id}?", m.index))) bad.push(`${file}:${lineOf(code, m.index)} ${m[0]}`);
  }
  assert.deepEqual(bad, []);
});
