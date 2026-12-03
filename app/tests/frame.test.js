/* The redesign's frame: the bottom bar's four favourites and the "All" sheet. The favourites are kept on the phone, so
   whatever is read back must only ever give pages from the app's own list. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { PAGES, GROUPS, DEFAULT_FAVS, FAV_COUNT, readFavs, pageForPath, activeTab, grouped, page } from "../public/js/frame/pages.js";

const PUBLIC = new URL("../public/", import.meta.url);

test("the default four are Home, Ice, Practice and Jump Lab, as drawn", () => {
  assert.deepEqual(DEFAULT_FAVS, ["home", "ice", "practice", "jumplab"]);
  assert.equal(DEFAULT_FAVS.length, FAV_COUNT);
});

test("a stored list is used only when it is four known, different pages", () => {
  assert.deepEqual(readFavs(JSON.stringify(["coach", "club", "ice", "friends"])), ["coach", "club", "ice", "friends"]);
  assert.deepEqual(readFavs(null), DEFAULT_FAVS);
  assert.deepEqual(readFavs("not json"), DEFAULT_FAVS);
  assert.deepEqual(readFavs(JSON.stringify({ a: 1 })), DEFAULT_FAVS);
  assert.deepEqual(readFavs(JSON.stringify(["ice", "practice"])), DEFAULT_FAVS, "too few");
  assert.deepEqual(readFavs(JSON.stringify(["ice", "practice", "jumplab", "coach", "club"])), DEFAULT_FAVS, "too many");
  assert.deepEqual(readFavs(JSON.stringify(["ice", "ice", "practice", "jumplab"])), DEFAULT_FAVS, "a repeat");
  assert.deepEqual(readFavs(JSON.stringify(["ice", "practice", "jumplab", "javascript:alert(1)"])), DEFAULT_FAVS, "an unknown page");
  assert.deepEqual(readFavs(JSON.stringify(["ice", "practice", "jumplab", { id: "coach" }])), DEFAULT_FAVS, "not a name");
});

test("the returned list is a copy, so changing it can't change the default", () => {
  const a = readFavs(null);
  a.push("coach");
  assert.equal(DEFAULT_FAVS.length, 4);
});

test("paths name their page, in every form the site serves", () => {
  assert.equal(pageForPath("/"), "ice");
  assert.equal(pageForPath("/index.html"), "ice");
  assert.equal(pageForPath("/practice"), "practice");
  assert.equal(pageForPath("/practice.html"), "practice");
  assert.equal(pageForPath("/practice/"), "practice");
  assert.equal(pageForPath("/practice?x=1#top"), "practice");
  assert.equal(pageForPath("/skill"), "practice", "a skill belongs to Practice");
  assert.equal(pageForPath("/profile"), "account");
  assert.equal(pageForPath("/nowhere"), null);
});

test("the bar lights the page when it's one of your four, and All otherwise", () => {
  assert.equal(activeTab("/practice", DEFAULT_FAVS), "practice");
  assert.equal(activeTab("/", DEFAULT_FAVS), "ice");
  assert.equal(activeTab("/club", DEFAULT_FAVS), "all");
  assert.equal(activeTab("/club", ["club", "ice", "practice", "jumplab"]), "club");
  assert.equal(activeTab("/nowhere", DEFAULT_FAVS), "all");
});

test("every page is in exactly one known group, and every group has pages", () => {
  const groupIds = GROUPS.map((g) => g[0]);
  for (const p of PAGES) assert.ok(groupIds.includes(p.group), p.id);
  const seen = grouped().flatMap((g) => g.pages.map((p) => p.id));
  assert.deepEqual([...seen].sort(), PAGES.map((p) => p.id).sort());
  assert.equal(new Set(PAGES.map((p) => p.id)).size, PAGES.length, "ids are different");
  assert.equal(new Set(PAGES.map((p) => p.path)).size, PAGES.length, "paths are different");
  assert.equal(page("nope"), null);
});

test("every page in the menu exists, except Home until slice 2", () => {
  for (const p of PAGES) {
    if (p.id === "home") continue;
    const file = p.path === "/" ? "index.html" : `${p.path.slice(1)}.html`;
    assert.ok(existsSync(new URL(file, PUBLIC)), file);
  }
});

test("every page with the new top bar loads the look first, and the frame", () => {
  const pages = readdirSync(PUBLIC).filter((f) => f.endsWith(".html"));
  let withTop = 0;
  for (const f of pages) {
    const html = readFileSync(new URL(f, PUBLIC), "utf8");
    assert.ok(!html.includes("sitenav") || f === "probe.html", `${f} still has the old row of page buttons`);
    if (!html.includes('<header class="top">')) continue;
    withTop++;
    const look = html.indexOf('src="/js/look.js"'), css = html.indexOf('href="/css/app.css"');
    assert.ok(look > 0 && look < css, `${f}: the look is set before the styles`);
    assert.ok(html.includes('href="/css/frame.css"'), `${f}: frame styles`);
    assert.ok(html.includes('src="/js/frame.js"'), `${f}: frame script`);
    assert.ok(html.includes('<div class="top-acts"></div>'), `${f}: room for the bell and You`);
  }
  assert.ok(withTop >= 13, `${withTop} pages have the top bar`);
});

test("the look only ever sets a theme from its own list", () => {
  const js = readFileSync(new URL("js/look.js", PUBLIC), "utf8");
  assert.match(js, /THEMES\.indexOf\(saved\) !== -1/);
  assert.match(js, /var theme = "frost"/);
  assert.doesNotMatch(js, /innerHTML|eval|import/);
});

test("the frame builds the page with text, never HTML", () => {
  const js = readFileSync(new URL("js/frame.js", PUBLIC), "utf8");
  assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
});
