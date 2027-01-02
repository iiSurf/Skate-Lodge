/* What a VoiceOver user meets on every page, checked from the files (the screen-reader pass, 2026-12-13): every button
   and field has a name in words, the headings go down one level at a time, each page has its landmarks, pictures are
   named or hidden, sheets are named, and save messages are read out. The pages need a browser to run, so the page code
   is read as text, like the other page tests; the headless-Chrome pass that found these is in LOG.md. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const PUB = fileURLToPath(new URL("../public/", import.meta.url));
const read = (f) => readFileSync(join(PUB, f), "utf8");
const PAGES = readdirSync(PUB).filter((f) => f.endsWith(".html")).sort();
/* Comments and scripts out: what's left is what the page draws. */
const HTML = Object.fromEntries(PAGES.map((f) => [f, read(f).replace(/<!--[\s\S]*?-->/g, "").replace(/<script\b[\s\S]*?<\/script>/g, "")]));
function walk(dir) {
  return readdirSync(join(PUB, dir)).flatMap((name) => {
    const rel = `${dir}/${name}`;
    return statSync(join(PUB, rel)).isDirectory() ? walk(rel) : rel.endsWith(".js") ? [rel] : [];
  });
}
const SRC = Object.fromEntries(walk("js").map((f) => [f, read(f)]));

const attr = (attrs, name) => new RegExp(`\\b${name}="([^"]*)"`).exec(attrs)?.[1];
/* The words a screen reader hears from markup: tags out, and anything aria-hidden out with them. */
const spoken = (inner) => inner
  .replace(/<(\w+)\b[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/\1>/g, "")
  .replace(/<[^>]+>/g, "")
  .replace(/&[a-z]+;/g, " ")
  .trim();
const words = (s) => /[\p{L}\p{N}]/u.test(s);

test("every button on every page has a name in words, not a lone symbol", () => {
  for (const [page, html] of Object.entries(HTML)) {
    for (const [, attrs, inner] of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
      const name = attr(attrs, "aria-label") || (attr(attrs, "aria-labelledby") ? "labelled" : spoken(inner));
      assert.ok(words(name), `${page}: a button with no name in words: <button${attrs}>${inner.trim().slice(0, 60)}`);
    }
  }
});

test("buttons drawn from templates in the page code have a name in words too", () => {
  for (const [file, src] of Object.entries(SRC)) {
    for (const [, attrs, inner] of src.matchAll(/<button\b([^>$]*)>([^<$]*)<\/button>/g)) {
      if (attr(attrs, "aria-label") || attr(attrs, "aria-labelledby")) continue;
      assert.ok(words(inner), `${file}: <button${attrs}>${inner}</button> needs an aria-label`);
    }
    /* A symbol on a button that isn't hidden is read aloud ("multiplication sign"): a lone one needs a label. */
    for (const [call] of src.matchAll(/\b(?:button|btn)\("([^"\p{L}\p{N}]{1,3})", [^\n]*/gu)) {
      const at = src.indexOf(call);
      const near = src.slice(at, at + call.length + 260);
      assert.match(near, /aria-label|, `[^`]+`\)|, "[^"]+"\)\)?[,;)]/, `${file}: ${call.slice(0, 80)} needs a name in words`);
    }
  }
});

test("every field on every page has a label", () => {
  for (const [page, html] of Object.entries(HTML)) {
    const labels = [...html.matchAll(/<label\b[^>]*>[\s\S]*?<\/label>/g)].map((m) => [m.index, m.index + m[0].length]);
    const fors = new Set([...html.matchAll(/<label\b[^>]*\bfor="([^"]+)"/g)].map((m) => m[1]));
    for (const m of html.matchAll(/<(input|select|textarea)\b([^>]*)>/g)) {
      const [, tag, attrs] = m;
      if (/\btype="(hidden|submit|button)"/.test(attrs)) continue;
      const ok = attr(attrs, "aria-label") || attr(attrs, "aria-labelledby") || fors.has(attr(attrs, "id")) || labels.some(([a, b]) => m.index > a && m.index < b);
      assert.ok(ok, `${page}: <${tag}${attrs}> has no label`);
    }
  }
});

test("each page has one h1 and its headings go down one level at a time", () => {
  for (const [page, html] of Object.entries(HTML)) {
    const levels = [...html.matchAll(/<h([1-6])\b|role="heading" aria-level="([1-6])"/g)].map((m) => Number(m[1] || m[2]));
    assert.equal(levels.filter((l) => l === 1).length, 1, `${page}: one h1`);
    levels.reduce((was, l) => {
      assert.ok(l <= was + 1, `${page}: an h${l} straight after an h${was}`);
      return l;
    }, 0);
  }
});

test("each page has its landmarks: the top bar, the main part, and the bottom bar of pages", () => {
  for (const [page, html] of Object.entries(HTML)) {
    assert.match(html, /<main\b/, `${page}: a <main>`);
    if (!/<header class="top"/.test(html)) continue;
    assert.match(html, /<nav class="tabbar" aria-label="Pages">/, `${page}: the bottom bar is a named <nav>`);
  }
  /* frame.js names the bar again when it draws it, and a page without one gets one. */
  assert.match(SRC["js/frame.js"], /nav\.setAttribute\("aria-label", "Pages"\);/);
});

test("pictures are named or hidden: <img> has alt, an inline <svg> is aria-hidden or a named image", () => {
  for (const [page, html] of Object.entries(HTML)) {
    for (const [, attrs] of html.matchAll(/<img\b([^>]*)>/g)) assert.ok(/\balt="/.test(attrs), `${page}: <img${attrs}> needs alt`);
    for (const [tag, attrs] of html.matchAll(/<svg\b([^>]*)>/g)) {
      const ok = /aria-hidden="true"/.test(attrs) || (/role="img"/.test(attrs) && /aria-label(ledby)?="/.test(attrs));
      assert.ok(ok, `${page}: ${tag.slice(0, 80)} is neither hidden nor named`);
    }
  }
  /* The drawn scenes: the pond on Home, and the week sheet's scene. */
  assert.match(read("home.html"), /<a class="hm-pond pn" href="\/pond" aria-label="Your pond">/);
  for (const f of ["js/game/weeksheet.js", "js/celebrate/party.js", "js/celebrate/scenery.js"]) for (const [line] of SRC[f].matchAll(/s\(null, "svg", .*/g)) assert.match(line, /"aria-hidden": "true"/, f);
  assert.match(SRC["js/celebrate/party.js"], /const picture = \(src, cls\) => \{\s*const i = el\("img", cls\);\s*i\.alt = "";/, "the skater, the animals and the buddy are pictures only: the words beside them say it");
  assert.match(SRC["js/frame/icons.js"], /s\.setAttribute\("aria-hidden", "true"\);/, "the bar's icons are hidden: the names are beside them");
});

test("every sheet is named, in the pages and in the page code", () => {
  for (const [page, html] of Object.entries(HTML)) {
    for (const [, attrs] of html.matchAll(/<dialog\b([^>]*)>/g)) assert.match(attrs, /aria-label(ledby)?="/, `${page}: <dialog${attrs}> needs a name`);
  }
  for (const [file, src] of Object.entries(SRC)) {
    for (const m of src.matchAll(/el\("dialog"|createElement\("dialog"\)/g)) {
      assert.match(src.slice(m.index, m.index + 400), /aria-label/, `${file}: a sheet made here needs a name`);
    }
  }
});

test("save messages are read out: a message spot the page code writes to is a live region", () => {
  const ids = new Set();
  for (const src of Object.values(SRC)) for (const [, id] of src.matchAll(/\$\("([\w-]+-msg)"\)\.textContent =/g)) ids.add(id);
  assert.ok(ids.size > 20);
  for (const id of ids) {
    for (const [page, html] of Object.entries(HTML)) {
      const tag = new RegExp(`<[^>]*\\bid="${id}"[^>]*>`).exec(html)?.[0];
      if (tag) assert.match(tag, /aria-live="(polite|assertive)"|role="(status|alert)"/, `${page}: #${id} isn't read out`);
    }
  }
});

test("Practice: every plan and log control names its skill, keeps the focus when drawn again, and says what changed once", () => {
  const p = SRC["js/practice.js"];
  assert.match(p, /`Move \$\{what\} up`/);
  assert.match(p, /`Move \$\{what\} down`/);
  assert.match(p, /`Remove \$\{what\}`/);
  assert.match(SRC["js/practice/list.js"], /"aria-pressed", String\(planned\)\);\s*b\.setAttribute\("aria-label", `\$\{s\.name\}, in tonight's plan`\)/);
  assert.match(p, /`One more \$\{OUTCOME_NAMES\[k\]\.toLowerCase\(\)\}, \$\{what\}`/);
  assert.match(p, /`How \$\{what\} went`/);
  assert.match(p, /function stepped\(said\) \{[\s\S]{0,80}keepFocus\(renderLog\);\s*if \(!editing\) renderPlan\(\);\s*if \(said\) say\(said\);/);
  assert.match(p, /keepFocus\(\(\) => \{\s*if \(full\) renderPlan\(\);/);
  const page = read("practice.html");
  assert.match(page, /<p class="sr" id="pr-say" aria-live="polite"><\/p>/);
  assert.match(page, /<button type="button" id="plan-add" data-focus="adder">Add<\/button>/);
  assert.equal([...page.matchAll(/aria-label="Download as a spreadsheet: /g)].length, 3, "the three downloads say which list");
});

test("pages that draw themselves again keep the focus", () => {
  assert.match(SRC["js/util.js"], /export function keepFocus\(root, heading\)/);
  assert.match(SRC["js/programs.js"], /keepFocus\(main, \$\("pg-title"\)\);/);
  assert.match(SRC["js/music.js"], /keepFocus\(main, \$\("mr-title"\)\);/);
  assert.match(SRC["js/journal.js"], /keepFocus\(main, \$\("jn-title"\)\);/);
  assert.match(SRC["js/sessions.js"], /addEventListener\("hashchange", \(e\) => \{[\s\S]{0,460}title\.focus\(/);
  assert.match(SRC["js/warmup.js"], /\$\("run-pause"\)\.focus\(/);
  assert.match(SRC["js/warmup.js"], /put\("run-switch", /, "the switch line is written only when it changes");
  assert.match(SRC["js/wardrobe.js"], /=== held\[1\]\)\?\.focus\(\{ preventScroll: true \}\)/);
  assert.match(SRC["js/skates/ui.js"], /onPick\(k\);\s*box\.querySelector\('\[aria-checked="true"\]'\)\?\.focus\(\);/);
  /* Programs' full screen isn't a <dialog>: everything behind it is made inert while it's open. */
  assert.match(SRC["js/programs.js"], /behind\(\)\.forEach\(\(n\) => \(n\.inert = true\)\);/);
  assert.match(SRC["js/programs.js"], /behind\(\)\.forEach\(\(n\) => \(n\.inert = false\)\);\s*document\.querySelector\("\[data-act=full\]"\)\?\.focus/);
});

test("the week sheet and the kiss and cry say their results once, in words, not each number as it counts", () => {
  const w = SRC["js/game/weeksheet.js"];
  assert.match(w, /const said = el\("p", "sr-only"\);\s*said\.setAttribute\("role", "status"\);/);
  assert.match(w, /const sayAt = setTimeout\(\(\) => \(said\.textContent = sayWords\), 400\);/);
  const k = SRC["js/game/kisscry.js"];
  assert.match(k, /board1\.setAttribute\("role", "status"\);/);
  assert.match(k, /said\.setAttribute\("aria-live", "polite"\);/, "the XP, once");
  assert.doesNotMatch(k, /num\.setAttribute\("aria-live"/, "the counting number is never live");
  assert.match(k, /keep\.setAttribute\("aria-describedby", "kc-title kc-next"\);/);
});

test("touch areas reach 44 points without changing the look", () => {
  const css = read("css/app.css");
  assert.match(css, /:where\(button\.btn--small, a\.btn--small, button\.chip, button\.linkish\)::after \{ content: ""; position: absolute; inset: -3px 0; \}/);
  assert.match(css, /:where\(\.sk-back, \.wu-back\)::after \{ content: ""; position: absolute; inset: -13px -4px; \}/);
});
