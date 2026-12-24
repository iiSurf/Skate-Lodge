/* The redesign's frame: the bottom bar's four favourites and the "All" sheet. The favourites are kept on the phone, so
   whatever is read back must only ever give pages from the app's own list. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { barStep, BAR_START, SHRINK_AFTER, GROW_AFTER } from "../public/js/frame/bar.js";
import { PAGES, GROUPS, DEFAULT_FAVS, FAV_COUNT, readFavs, pageForPath, activeTab, grouped, page, sheetRows } from "../public/js/frame/pages.js";

const PUBLIC = new URL("../public/", import.meta.url);

test("the default three beside the skate button are Home, Ice and Practice, as drawn (design/new-look-mix-home.jpg)", () => {
  assert.deepEqual(DEFAULT_FAVS, ["home", "ice", "practice"]);
  assert.equal(DEFAULT_FAVS.length, FAV_COUNT);
});

test("a stored list is used only when it is three known, different pages", () => {
  assert.deepEqual(readFavs(JSON.stringify(["coach", "club", "ice"])), ["coach", "club", "ice"]);
  assert.deepEqual(readFavs(null), DEFAULT_FAVS);
  assert.deepEqual(readFavs("not json"), DEFAULT_FAVS);
  assert.deepEqual(readFavs(JSON.stringify({ a: 1 })), DEFAULT_FAVS);
  assert.deepEqual(readFavs(JSON.stringify(["ice", "club"])), DEFAULT_FAVS, "too few");
  assert.deepEqual(readFavs(JSON.stringify(["ice", "practice", "jumplab", "coach"])), DEFAULT_FAVS, "too many");
  assert.deepEqual(readFavs(JSON.stringify(["ice", "ice", "jumplab"])), DEFAULT_FAVS, "a repeat");
  assert.deepEqual(readFavs(JSON.stringify(["ice", "jumplab", "javascript:alert(1)"])), DEFAULT_FAVS, "an unknown page");
  assert.deepEqual(readFavs(JSON.stringify(["ice", "jumplab", { id: "coach" }])), DEFAULT_FAVS, "not a name");
});

test("the returned list is a copy, so changing it can't change the default", () => {
  const a = readFavs(null);
  a.push("coach");
  assert.equal(DEFAULT_FAVS.length, 3);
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

test("the bar lights the page when it's one of your three, and All otherwise", () => {
  assert.equal(activeTab("/practice", DEFAULT_FAVS), "practice");
  assert.equal(activeTab("/", DEFAULT_FAVS), "ice");
  assert.equal(activeTab("/club", DEFAULT_FAVS), "all");
  assert.equal(activeTab("/club", ["club", "ice", "practice"]), "club");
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

test("every page in the menu exists", () => {
  for (const p of PAGES) {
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
    if (!/<header class="top[" ]/.test(html)) continue;
    withTop++;
    const look = html.indexOf('src="/js/look.js"'), css = html.indexOf('href="/css/app.css"');
    assert.ok(look > 0 && look < css, `${f}: the look is set before the styles`);
    assert.ok(html.includes('href="/css/frame.css"'), `${f}: frame styles`);
    assert.ok(html.includes('src="/js/frame.js"'), `${f}: frame script`);
    assert.ok(html.includes('<div class="top-acts"></div>'), `${f}: room for the bell and You`);
  }
  assert.ok(withTop >= 14, `${withTop} pages have the top bar`);
});

test("the look only ever sets a theme from its own list", () => {
  const js = readFileSync(new URL("js/look.js", PUBLIC), "utf8");
  assert.match(js, /THEMES\.indexOf\(saved\) !== -1/);
  assert.match(js, /var theme = "aurora"/);
  assert.doesNotMatch(js, /innerHTML|eval|import/);
});

test("the frame builds the page with text, never HTML", () => {
  const js = readFileSync(new URL("js/frame.js", PUBLIC), "utf8");
  assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
});

const G = (id, n) => ({ id, pages: Array.from({ length: n }, (_, i) => ({ id: `${id}${i}` })) });
const ids = (rows) => rows.map((r) => r.map((g) => g.id).join("+"));

test("the sheet's groups and their order, as the owner approved (2026-12-13, design/layout-before-after.html)", () => {
  const names = grouped().map((g) => [g.name, g.pages.map((p) => p.name)]);
  assert.deepEqual(names, [
    ["At the rink", ["Ice", "Rink map", "Passport"]],
    ["Training", ["Practice", "Sessions", "Warm up", "Jump Lab", "Music room", "Coach", "My skates"]],
    ["The lodge", ["Home", "Friends", "Club", "Trophies", "Explore"]],
    ["Your account", ["Profile", "Privacy"]],
  ]);
  /* At the rink is three pages now, so it no longer pairs with You: every group gets its own row. */
  assert.deepEqual(ids(sheetRows(grouped())), ["rink", "training", "lodge", "you"]);
});

test("Sessions and Warm-up are menu pages of their own, with icons from the set and a colour each", () => {
  assert.equal(pageForPath("/sessions"), "sessions");
  assert.equal(pageForPath("/sessions#s=abc"), "sessions");
  assert.equal(pageForPath("/warmup.html"), "warmup");
  assert.equal(pageForPath("/journal"), "practice", "the journal and programs still belong to Practice");
  assert.equal(pageForPath("/programs"), "practice");
  const icons = readFileSync(new URL("js/frame/icons.js", PUBLIC), "utf8"), css = readFileSync(new URL("css/frame.css", PUBLIC), "utf8");
  for (const p of PAGES) {
    assert.match(icons, new RegExp(`\\n  ${p.icon}: \\[`), `${p.id}: its icon "${p.icon}" is drawn`);
    assert.ok(css.includes(`:is(.all-tile, .tab)[data-page="${p.id}"]`), `${p.id}: its colour`);
  }
  /* They can be one of the three in the bar too, like any page. */
  assert.deepEqual(readFavs(JSON.stringify(["home", "sessions", "warmup"])), ["home", "sessions", "warmup"]);
  assert.equal(activeTab("/warmup", DEFAULT_FAVS), "all");
  assert.equal(activeTab("/sessions", ["sessions", "ice", "practice"]), "sessions");
});

test("a list of four kept from before the new look gives the default three, and every page it could name is still known", () => {
  /* Every page that could be picked before (2026-12-12) is still known by the same id. The bar has three and the skate button now (2026-12-23), and nothing ever let a
     skater choose, so an old four simply reads as the default. */
  const before = ["home", "ice", "passport", "practice", "music", "jumplab", "coach", "skates", "trophies", "friends", "map", "club", "account", "privacy"];
  for (const id of before) assert.ok(page(id), id);
  assert.deepEqual(readFavs(JSON.stringify(["map", "club", "music", "privacy"])), DEFAULT_FAVS);
  assert.deepEqual(readFavs(JSON.stringify(["home", "ice", "practice", "jumplab"])), DEFAULT_FAVS);
  assert.deepEqual(DEFAULT_FAVS, ["home", "ice", "practice"], "the bar's default");
});

test("the rows follow how many pages each group has", () => {
  assert.deepEqual(ids(sheetRows([G("a", 2), G("b", 1), G("c", 4)])), ["a+b", "c"], "two small groups next to each other");
  assert.deepEqual(ids(sheetRows([G("a", 3), G("b", 2), G("c", 5), G("d", 1)])), ["a", "b+d", "c"], "a small group waits for the next small one");
  assert.deepEqual(ids(sheetRows([G("a", 2), G("b", 2), G("c", 2)])), ["a+b", "c"], "an odd one out gets the whole row");
  assert.deepEqual(ids(sheetRows([G("a", 1)])), ["a"]);
  assert.deepEqual(ids(sheetRows([G("a", 3), G("b", 4)])), ["a", "b"], "no small groups, no pairs");
  assert.deepEqual(ids(sheetRows([G("a", 0), G("b", 2), G("c", 0), G("d", 2)])), ["b+d"], "an empty group is left out");
  assert.deepEqual(sheetRows([]), []);
});

test("every group appears once in the sheet's rows, whatever the sizes", () => {
  for (const sizes of [[1, 2, 3, 4], [5, 1, 1, 1, 6, 2], [2, 2, 2, 2], [3, 3]]) {
    const groups = sizes.map((n, i) => G(`g${i}`, n));
    const seen = sheetRows(groups).flat().map((g) => g.id);
    assert.deepEqual([...seen].sort(), groups.map((g) => g.id).sort(), sizes.join(","));
    for (const row of sheetRows(groups)) if (row.length === 2) assert.ok(row.every((g) => g.pages.length <= 2), "only small groups pair");
  }
});

test("every page has its candy colours and every group its glass tint", () => {
  const css = readFileSync(new URL("css/frame.css", PUBLIC), "utf8");
  for (const p of PAGES) assert.match(css, new RegExp(`:is\\(\\.all-tile, \\.tab\\)\\[data-page="${p.id}"\\] \\{ --c1: #[0-9a-f]{6}; --c2: #[0-9a-f]{6}; --c-sh: rgba\\([^)]*\\); --c-ink: #[0-9a-f]{6}; \\}`), p.id);
  for (const [id] of GROUPS) assert.match(css, new RegExp(`\\.all-group\\[data-group="${id}"\\] \\{ --g-a:`), id);
});

test("the glass sheet turns solid when the phone can't blur, or the skater asks for less see-through", () => {
  const css = readFileSync(new URL("css/frame.css", PUBLIC), "utf8");
  assert.match(css, /-webkit-backdrop-filter: blur\(26px\)/, "Safari's own name for the blur");
  assert.match(css, /@supports not \(\(backdrop-filter: blur\(1px\)\) or \(-webkit-backdrop-filter: blur\(1px\)\)\) \{ \.all-in \{ background: var\(--card\); \} \}/);
  assert.match(css, /prefers-reduced-transparency: reduce\) \{ \.all-in \{ background: var\(--card\);/);
});

/* The contrast of a colour against the bar's light glass, by the usual formula. */
function contrast(hex, bg = "#eaf0f6") {
  const lum = (h) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [a, b] = [lum(hex), lum(bg)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

test("the page you're on is named in its own colour, dark enough to read on the bar", () => {
  const css = readFileSync(new URL("css/frame.css", PUBLIC), "utf8");
  for (const p of PAGES) {
    const ink = css.match(new RegExp(`\\[data-page="${p.id}"\\] \\{[^}]*--c-ink: (#[0-9a-f]{6})`))[1];
    assert.ok(contrast(ink) >= 4.5, `${p.id}: ${ink} is ${contrast(ink).toFixed(2)} to 1`);
    assert.ok(contrast(ink, "#f3e9dc") >= 4.5, `${p.id}: ${ink} on Cabin's cream`);
  }
  /* On the glass bar the page you're on is in the theme's one strong colour, over a lens of light (the new look, 2026-12-23). */
  assert.match(css, /\.tab:is\(\[aria-current="page"\], \.is-on\) \{ color: var\(--bar-on\); \}/);
});

const scroll = (ys, maxY = 2000) => ys.reduce((s, y) => barStep(s, y, maxY), BAR_START);

test("the bar shrinks after you scroll down a little way, not at the first nudge", () => {
  assert.equal(scroll([5, 12, 20]).small, false, "a nudge of 20 points");
  assert.equal(scroll([20, 60, 120]).small, true, "scrolling down");
  assert.equal(scroll([10 + SHRINK_AFTER + 1]).small, true);
});

test("it's full size again at the top, or after scrolling back up a little way", () => {
  assert.equal(scroll([200, 400, 5]).small, false, "back at the top");
  assert.equal(scroll([200, 400, 380]).small, true, "a small wobble up keeps it small");
  assert.equal(scroll([200, 400, 400 - GROW_AFTER - 1]).small, false, "scrolling back up");
  assert.equal(scroll([200, 400, 360, 380, 440]).small, true, "down again shrinks it again");
});

test("a page too short to scroll, or the bounce past either end, never moves the bar", () => {
  assert.equal(scroll([0, 50, 120], 0).small, false, "nothing to scroll");
  assert.equal(scroll([200, 900, 1000, 1080, 1000], 1000).small, true, "the bounce at the bottom isn't a scroll up");
  assert.equal(scroll([-40, -10, 0]).small, false, "the bounce at the top");
  assert.equal(barStep(BAR_START, "not a number").small, false);
});

test("a tap on the bar, and the page you go to, show the full bar with its names", () => {
  const js = readFileSync(new URL("js/frame.js", PUBLIC), "utf8");
  assert.match(js, /if \(!nav\.classList\.contains\("is-small"\) \|\| !e\.target\.closest\("\.tab"\)\) return;\s+e\.preventDefault\(\);[\s\S]{0,60}full\(\);/, "the first tap on the small circle only opens the menu");
  assert.match(js, /nav\.addEventListener\("focusin", \(e\) => e\.target\.matches\(":focus-visible"\)[^\n]*full\(\)\)/, "a keyboard or a screen reader opens it");
  assert.match(js, /if \(e\.persisted\) full\(\)/, "Back shows the full bar");
  assert.match(js, /\{ passive: true \}/, "scrolling is never held up");
});

test("every page asks for the bar's code up front, runs it before the Supabase library, and has its bar from the start", () => {
  const pages = readdirSync(PUBLIC).filter((f) => f.endsWith(".html"));
  for (const f of pages) {
    const html = readFileSync(new URL(f, PUBLIC), "utf8");
    if (!/<header class="top[" ]/.test(html)) continue;
    const frame = html.indexOf('<script type="module" src="/js/frame.js"></script>');
    assert.ok(frame > 0, `${f}: the frame`);
    for (const part of ["/js/frame/pages.js", "/js/frame/bar.js", "/js/frame/cloud.js", "/js/frame/icons.js"]) assert.ok(html.includes(`<link rel="modulepreload" href="${part}">`), `${f}: ${part} up front`);
    const lib = html.indexOf("/vendor/supabase-js-");
    assert.ok(lib === -1 || frame < lib, `${f}: the frame runs before the Supabase library`);
    assert.ok(html.includes('<nav class="tabbar" aria-label="Pages"></nav>\n</body>'), `${f}: the bar is in the page`);
  }
});

test("the bar stays in place while pages change, taps go through, and there's no cross-fade with Reduce Motion", () => {
  const css = readFileSync(new URL("css/frame.css", PUBLIC), "utf8");
  assert.match(css, /@view-transition \{ navigation: auto; \}/);
  assert.match(css, /\.tabbar \{ view-transition-name: tabbar; \}/);
  assert.match(css, /::view-transition \{ pointer-events: none; \}/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{\n  @view-transition \{ navigation: none; \}/);
  assert.match(css, /\.tabbar:empty \{ height: 66px; \}/);
});

test("a friend's or clubmate's profile lights Friends; your own lights You (bug hunt, 2026-12-04)", () => {
  assert.equal(pageForPath("/profile#u=ice_fan"), "friends");
  assert.equal(pageForPath("/profile.html#u=ice_fan"), "friends");
  assert.equal(pageForPath("/profile"), "account");
  assert.equal(pageForPath("/profile#"), "account");
  assert.equal(activeTab("/profile#u=ice_fan", ["home", "ice", "practice", "friends"]), "friends");
  assert.equal(activeTab("/profile#u=ice_fan", ["home", "ice", "practice", "passport"]), "all");
});
