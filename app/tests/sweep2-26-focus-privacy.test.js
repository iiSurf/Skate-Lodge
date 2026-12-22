/* Sweep 2, agent 26: regressions from the screen-reader / focus / tap-area pass (group B). Source-text tests, like
   a11y.test.js: no browser here. Tests named "BUG:" are expected to FAIL against the current code. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const PUB = fileURLToPath(new URL("../public/", import.meta.url));
const read = (f) => readFileSync(PUB + f, "utf8");
const programs = read("js/programs.js");
const fn = (src, name) => {
  const at = src.indexOf(`function ${name}(`);
  assert.ok(at >= 0, `${name} not found`);
  const next = src.indexOf("\n}\n", at);
  return src.slice(at, next + 3);
};

test("BUG: full screen sends the focus to Done on every redraw, not only when it opens", () => {
  const full = fn(programs, "renderFull");
  /* An unconditional focus() after fs.innerHTML is rewritten: tapping Draw, Move, Undo or Element (each calls
     render() -> renderFull()) throws the focus onto Done, so a keyboard or switch user who taps again exits full screen. */
  const afterDraw = full.slice(full.indexOf("fs.innerHTML"));
  const focusLine = afterDraw.split("\n").find((l) => /unfull\]"\)\.focus/.test(l));
  assert.ok(focusLine, "expected the focus line to exist");
  assert.match(focusLine, /^ {4,}/, `the focus on Done is not guarded (it runs on every redraw): ${focusLine.trim()}`);
});

test("BUG: Escape on a sheet opened from full screen also closes the full screen behind it", () => {
  const at = programs.indexOf('addEventListener("keydown"');
  const handler = programs.slice(at, programs.indexOf("});", at) + 3);
  assert.match(handler, /dialog\[open\]|defaultPrevented|:modal/, `Escape handler never looks for an open sheet: ${handler.replace(/\s+/g, " ")}`);
});

test("BUG: full screen's hint (Tap the rink where it goes / Path cleared) is silent: its live region is in the inert page", () => {
  /* #pg-hint (aria-live) is in main, which is inert while pg-fs is open; the copy of the hint in pg-fs is a plain <p>,
     and CSS hides it in landscape. */
  const full = fn(programs, "renderFull");
  const turn = /<p class="pg-turn"([^>]*)>/.exec(full);
  assert.ok(turn, "pg-turn missing");
  assert.match(turn[1], /aria-live|role="status"/, `.pg-turn is not a live region: <p class="pg-turn"${turn[1]}>`);
});

test("BUG: privacy.html still says clips are never kept, beside the paragraph that says they are kept for 30 days", () => {
  const p = read("privacy.html");
  const never = /What's never kept:<\/strong>([^<]*)/.exec(p)?.[1] || "";
  assert.ok(/kept privately for 30 days/.test(p), "the clip paragraph moved");
  assert.doesNotMatch(never, /your clips|video of you/, `"What's never kept" says: ${never.trim()}`);
});

test("BUG: account.html says clips and pictures stay on this phone, with no mention of Send to your coach", () => {
  const a = read("account.html");
  const line = /<p class="note">[^<]*Jump Lab results[^<]*<\/p>/.exec(a)?.[0] || "";
  assert.ok(line, "the sync note moved");
  assert.doesNotMatch(line, /Clips and pictures stay on this phone\.\s*<\/p>$/, "unqualified: a clip you send to a coach is kept 30 days in Skate Lodge's storage");
});

test("leaving full screen gives the page back: inert off, focus to the new Full screen button", () => {
  const full = fn(programs, "renderFull");
  assert.match(full, /fs\.remove\(\);\s*behind\(\)\.forEach\(\(n\) => \(n\.inert = false\)\);\s*document\.querySelector\("\[data-act=full\]"\)/);
  assert.match(programs, /case "unfull": state\.full = false; return render\(\);/);
});

test("every way a coach link ends on a page rings the sweep so the clip files go", () => {
  for (const [file, n] of [["js/account/coaches.js", 1], ["js/club.js", 2], ["js/safety/menu.js", 2], ["js/account.js", 1]]) {
    const hits = read(file).match(/\bringSweep\(\)/g) || [];
    assert.ok(hits.length >= n, `${file}: expected ${n} ringSweep() calls, found ${hits.length}`);
  }
});

test("service worker list is current (tools/sw-files.mjs --check)", async () => {
  const { swList } = await import("../tools/sw-files.mjs");
  const sw = read("sw.js");
  const { version, files } = swList();
  assert.ok(sw.includes(`const VERSION = "${version}"`), "sw.js VERSION is stale");
  for (const f of ["/first-day", "/js/coachclip/send.js", "/js/formmsg.js", "/css/firstday.css", "/js/jump/strip.js"]) assert.ok(files.includes(f) && sw.includes(`"${f}"`), f);
});

test("html pages in this slice have no duplicate ids and no buttons inside links", () => {
  for (const f of ["programs", "music", "journal", "profile", "skill", "account", "club", "coach", "friends", "review", "privacy", "jumplab"]) {
    const s = read(`${f}.html`);
    const body = s.slice(s.indexOf("<body"));
    const ids = [...body.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(ids.filter((x, i) => ids.indexOf(x) !== i), [], `${f}.html duplicate ids`);
    assert.doesNotMatch(body, /<a\b[^>]*>(?:(?!<\/a>)[\s\S])*?<button/, `${f}.html button inside a link`);
  }
});
