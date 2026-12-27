/* The words people read have no hyphens (the owner, 2026-12-24: "does not fit the application space"), no dash between two
   times or numbers, and US spelling. Reads every page, every script and the skill lists, and the database's newest words.
   A name that really has a hyphen is on the short list below. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const APP = fileURLToPath(new URL("..", import.meta.url));
const read = (f) => readFileSync(join(APP, f), "utf8");
const walk = (d) => readdirSync(join(APP, d)).flatMap((f) => {
  const p = `${d}/${f}`;
  return statSync(join(APP, p)).isDirectory() ? (/^(lib|vendor|models)$/.test(f) ? [] : walk(p)) : [p];
});

/* Names of real things: a level of Learn to Skate USA, a rink company, a phone number, and a position on a club's board (the owner, 2026-12-26). */
const NAMES = /Pre-Free Skate|Co-Fundraiser|Sno-King|SNO-KING|1-800-843-5678/g;
/* Words that are usually written with one. Any other pair of words is caught by the pattern in a page's own text. */
const PAIRS = /\b(off-ice|(?:two|one|three|five|six|half|back|cross|first|last|new|old|full|long|short|high|low|well|non|re|co|self|age|skater|coach|club|rink|jump|music|video|warm|cool|check|sign|log|run|lock|made|step|turn|drop|lower|upper|under|over|body|heat|privacy|sensory|day|week|month|year|time|must|built|read|real|open|pop|set|cut|top|two)-[a-z]+(?:-[a-z]+)*|\d+-(?:digit|second|minute|hour|day|week|month|year)s?)\b/i;
const BRITISH = /\b(colours?|favourites?|centres?|centred|cancell(?:ed|ing)|practis\w+|grey|jewellery|organis\w+|recognis\w+|programmes?|metres?)\b/i;

const pageText = (html) => {
  const s = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, "");
  return [...[...s.matchAll(/>([^<>]+)</g)].map((m) => m[1]), ...[...s.matchAll(/\b(?:aria-label|placeholder|alt|title)="([^"]+)"/g)].map((m) => m[1]),
    ...[...s.matchAll(/<meta name="description" content="([^"]+)"/g)].map((m) => m[1])];
};
/* A script's strings that are sentences or labels: a space or a capital first letter, and not markup, a path or a class list. */
const strings = (js) => {
  const out = [], s = js.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
  for (const m of s.matchAll(/"((?:[^"\\\n]|\\.)*)"/g)) out.push(m[1]);
  for (const m of s.matchAll(/>([^<>`$"{}]*[a-z][^<>`$"{}]*)</g)) out.push(m[1]);
  for (const m of s.matchAll(/`([^`<>]*)`/g)) out.push(m[1].replace(/\$\{[^}]*\}/g, "x"));
  return out.filter((t) => /^[A-Z][a-z]/.test(t) || (/^[a-z'’,. ]+ [a-z'’,. ]*[a-z-]+[a-z'’,. -]*$/i.test(t) && / .* .* /.test(t)));
};
const problems = (list, any) => list.map((t) => t.replace(NAMES, "")).filter((t) => (any ? /[A-Za-z]-[A-Za-z]|\d ?[-–] ?\d/ : PAIRS).test(t) || BRITISH.test(t) || /\d ?– ?\d|[ap]m – /.test(t));

const PAGES = readdirSync(join(APP, "public")).filter((f) => f.endsWith(".html") && !["probe.html"].includes(f));
test("no page has a hyphen in its words, a dash between two numbers, or British spelling", () => {
  assert.deepEqual(PAGES.flatMap((f) => problems(pageText(read(`public/${f}`)), true).map((t) => `${f}: ${t}`)), []);
});

test("no script says one either", () => {
  /* Kept as they are: the names a video has on YouTube, and a rink's own kinds of ice, matched against its page. */
  const bad = walk("public/js").filter((p) => p.endsWith(".js") && !p.endsWith("probe.js")).flatMap((f) => problems(strings(read(f))).map((t) => `${f}: ${t}`));
  assert.deepEqual(bad, []);
  assert.deepEqual(problems(strings(read("public/sw.js"))), []);
});

test("skill names have none", () => {
  const lists = JSON.parse(read("public/data/skills/index.json")).lists.map((l) => l.id);
  assert.equal(lists.length, 14);
  for (const f of lists) {
    const names = [...read(`public/data/skills/${f}.json`).matchAll(/"name": "([^"]+)"/g)].map((m) => m[1]);
    assert.ok(names.length > 5);
    assert.deepEqual(problems(names, true), [], f);
  }
});

test("a script for the database after 0075 doesn't bring the old words back", () => {
  const old = [...read("supabase/migrations/0075_plain_words.sql").matchAll(/\(\$w\$([\s\S]*?)\$w\$, \$w\$/g)].map((m) => m[1]);
  assert.ok(old.length > 50, "the list is still read");
  for (const f of readdirSync(join(APP, "supabase/migrations")).filter((x) => x.slice(0, 4) > "0075")) {
    const s = read(`supabase/migrations/${f}`);
    for (const w of old) assert.ok(!s.includes(w), `${f} says ${w}`);
  }
});

/* A skater's notes, 2026-12-24: the two views of Ice are names, so both words get a capital. */
test("My Ice and All Ice are written as names everywhere people read", () => {
  const seen = [...walk("public").filter((f) => f.endsWith(".html")).flatMap((f) => pageText(read(f)).map((t) => [f, t])),
    ...walk("public/js").filter((f) => f.endsWith(".js")).map((f) => [f, read(f).replace(/\/\*[\s\S]*?\*\//g, "")])];
  assert.deepEqual(seen.filter(([, t]) => /\b(?:[Mm]y|All) ice\b/.test(t)).map(([f]) => f), []);
});

/* Learn to Skate USA's own things stay out: its bear's name, and its book's way of saying "each foot" and "both ways". */
test("no level carries the name of Learn to Skate USA's bear, and names use our own words for which way", () => {
  for (const { file } of JSON.parse(read("public/data/skills/index.json")).lists) {
    const list = JSON.parse(read(`public/data/skills/${file}`));
    for (const t of [list.program, ...list.levels.flatMap((l) => [l.name, ...l.skills.map((s) => s.name)])]) assert.doesNotMatch(t, /Snowplow Sam|clockwise|right and left|to a count of/, t);
  }
});
