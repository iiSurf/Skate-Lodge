/* The redesign's frame: the bottom bar's four favourites and the "All" sheet. The favourites are kept on the phone, so
   whatever is read back must only ever give pages from the app's own list. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { barStep, BAR_START, SHRINK_AFTER, GROW_AFTER } from "../public/js/frame/bar.js";
import { PAGES, GROUPS, DEFAULT_FAVS, FAV_COUNT, readFavs, pageForPath, activeTab, grouped, page, sheetGroups, sheetPage, ROOMS } from "../public/js/frame/pages.js";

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

test("the side menu's groups and their order (2026-12-13; My skates moved to the rink, 2026-12-24)", () => {
  assert.deepEqual(grouped().map((g) => [g.name, g.pages.map((p) => p.name)]), [
    ["At the rink", ["Ice", "Rink map", "Passport", "My skates"]],
    ["Training", ["Practice", "Sessions", "Warm up", "Jump Lab", "Music room", "Coach"]],
    ["The lodge", ["Home", "Friends", "Club", "Trophies", "Explore"]],
    ["Your account", ["Profile", "Privacy"]],
  ]);
});

test("the All sheet: three groups, four across, and Home beside Learn the app at its top (design/all-menu.jpg; the owner, 2027-01-01)", () => {
  const groups = sheetGroups();
  assert.deepEqual(groups.map((g) => [g.name, g.pages.map((p) => p.name)]), [
    ["At the rink", ["Ice", "Rink map", "Passport", "My skates"]],
    ["Training", ["Practice", "Sessions", "Warm up", "Jump Lab", "Coach", "Music", "Programs", "Journal"]],
    ["The lodge", ["Messages", "Friends", "Club", "Trophies", "Pond", "Shops", "Explore"]],
  ]);
  const all = groups.flatMap((g) => g.pages);
  assert.equal(new Set(all.map((p) => p.path)).size, 19, "no page twice");
  for (const g of sheetGroups(true)) assert.equal(g.pages.length % 4, 0, `${g.name}: whole rows, for someone in a club`);
  for (const p of all) assert.ok(existsSync(new URL(p.path === "/" ? "index.html" : `${p.path.slice(1)}.html`, PUBLIC)), p.path);
  /* The rest of the side menu is in the card at the top of the sheet. */
  const sheet = readFileSync(new URL("js/frame/sheet.js", PUBLIC), "utf8");
  for (const p of PAGES) if (!all.some((x) => x.id === p.id)) assert.match(sheet, new RegExp(`"${p.path}"`), p.id);
  assert.match(sheet, /"\/learn"/);
  assert.match(sheet, /top\.append\(you, home, learn, privacy\)/);
  assert.doesNotMatch(sheet + readFileSync(new URL("css/frame.css", PUBLIC), "utf8"), /all-list is-five|all-list\.is-five/);
  assert.doesNotMatch(sheet, /innerHTML|outerHTML|insertAdjacentHTML/);
});

test("the sheet marks the page you're on, the five rooms by their own name", () => {
  for (const r of ROOMS) assert.equal(sheetPage(r.path), r.id);
  assert.equal(sheetPage("/pond#u=mossy_axel"), "pond");
  assert.equal(sheetPage("/journal.html"), "journal");
  assert.equal(sheetPage("/"), "ice");
  assert.equal(sheetPage("/skill"), "practice");
  assert.equal(sheetPage("/nowhere"), null);
  assert.equal(activeTab("/journal", DEFAULT_FAVS), "practice", "the bar still lights Practice for the journal");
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
    assert.ok(css.includes(`[data-c="${p.id}"]`) && css.includes(`[data-pic="${p.id}"]`), `${p.id}: its square and its object`);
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

test("every page has its square and its small object, the same all over the app, and every group its glass tint (the owner, 2026-12-24, icons D)", () => {
  const css = readFileSync(new URL("css/frame.css", PUBLIC), "utf8"), spots = [...css.matchAll(/\[data-pic="(\w+)"\] \{ --at: ([\d.]+% [\d.]+%); \}/g)];
  assert.equal(new Set(spots.map((m) => m[2])).size, spots.length, "no two objects share a place in things.webp");
  const pics = new Set(spots.map((m) => m[1]));
  for (const { id, pages } of sheetGroups()) {
    assert.match(css, new RegExp(`\\.all-group\\[data-group="${id}"\\] \\{ --g-a:`), id);
    for (const p of pages) {
      assert.equal(css.split(`[data-c="${p.id}"]`).length, 2, `${p.id}: one square, said once`);
      assert.ok(pics.has(p.id), `${p.id}: its object`);
    }
  }
  /* What's written into a page or asked for by a script is there to be drawn. */
  const files = readdirSync(PUBLIC, { recursive: true }).filter((f) => /\.(html|js)$/.test(f) && !/^(vendor|sw\.js)/.test(f));
  for (const f of files) {
    const text = readFileSync(new URL(f, PUBLIC), "utf8");
    for (const m of text.matchAll(/data-pic="(\w+)"|\bthing\("(\w+)"/g)) assert.ok(pics.has(m[1] || m[2]), `${f}: ${m[1] || m[2]}`);
    for (const m of text.matchAll(/class="jelly[^"]*" data-c="(\w+)"|color: "(\w+)"[^}]*\}\)/g)) assert.ok(css.includes(`[data-c="${m[1] || m[2]}"]`), `${f}: the square ${m[1] || m[2]}`);
  }
});

/* The line icon on each square, 4.5 to 1. */
test("a line icon is easy to see on its square", () => {
  const css = readFileSync(new URL("css/frame.css", PUBLIC), "utf8"), lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
  const squares = [...css.matchAll(/--sq: (#[0-9a-f]{6}); --ik: (#[0-9a-f]{6});/g)];
  assert.ok(squares.length >= 7);
  for (const [, sq, ik] of squares) assert.ok((lum(sq) + 0.05) / (lum(ik) + 0.05) >= 4.5, `${ik} on ${sq}`);
});

test("the glass sheet turns solid when the phone can't blur, or the skater asks for less see-through", () => {
  const css = readFileSync(new URL("css/frame.css", PUBLIC), "utf8");
  assert.match(css, /-webkit-backdrop-filter: blur\(22px\)/, "Safari's own name for the blur");
  assert.match(css, /@supports not \(\(backdrop-filter: blur\(1px\)\) or \(-webkit-backdrop-filter: blur\(1px\)\)\) \{ \.all-in \{ background: var\(--card\); \} \}/);
  assert.match(css, /prefers-reduced-transparency: reduce\) \{ \.all-in \{ background: var\(--card\);/);
});

test("the page you're on is named in the theme's strong color on the bar", () => {
  const css = readFileSync(new URL("css/frame.css", PUBLIC), "utf8");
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

test("Calendar has a picture of its own, not the one Ice has (the owner, 2027-01-01)", () => {
  const css = readFileSync(new URL("css/frame.css", PUBLIC), "utf8"), sheet = readFileSync(new URL("js/frame/sheet.js", PUBLIC), "utf8");
  const own = css.indexOf('.jelly[data-pic="calendar"]::after { background: url("/img/thing-calendar.webp")');
  assert.ok(own > css.indexOf(".jelly[data-pic]::after"), "after the rule it takes the place of");
  assert.ok(existsSync(new URL("img/thing-calendar.webp", PUBLIC)));
  assert.match(sheet, /thing\(p\.id, \{ cls: "all-ic" \}\)/);
});

test("a friend's or clubmate's profile lights Friends; your own lights You (bug hunt, 2026-12-04)", () => {
  assert.equal(pageForPath("/profile#u=ice_fan"), "friends");
  assert.equal(pageForPath("/profile.html#u=ice_fan"), "friends");
  assert.equal(pageForPath("/profile"), "account");
  assert.equal(pageForPath("/profile#"), "account");
  assert.equal(activeTab("/profile#u=ice_fan", ["home", "ice", "practice", "friends"]), "friends");
  assert.equal(activeTab("/profile#u=ice_fan", ["home", "ice", "practice", "passport"]), "all");
});

test("Calendar is in both menus right after Club, for someone in a club only (the owner, 2026-12-29)", async () => {
  const { menuPage, CALENDAR } = await import("../public/js/frame/pages.js"), { sideGroups, inClub, CLUB_KEY } = await import("../public/js/frame/side.js");
  const lodge = (gs) => gs.find((g) => g.id === "lodge").pages.map((p) => p.name);
  assert.ok(!sheetGroups().flatMap((g) => g.pages).some((p) => p.id === "calendar"), "not in a club");
  assert.deepEqual(lodge(sheetGroups(true)), ["Messages", "Friends", "Club", "Calendar", "Trophies", "Pond", "Shops", "Explore"]);
  assert.deepEqual(lodge(sideGroups()), ["Friends", "Club", "Calendar", "Trophies", "Explore"]);
  assert.deepEqual(lodge(sideGroups()), ["Friends", "Club", "Calendar", "Trophies", "Explore"], "asked twice, still there once");
  assert.equal(PAGES.some((p) => p.id === "calendar"), false, "it can't be kept as a tab of the bar");
  /* Which one is lit. */
  for (const p of [CALENDAR.path, "/team", "/team.html#c=4&v=calendar&m=2026-12", "/team#c=4&v=date&id=9", "/team#v=add-date", "/team#v=attended&id=9"]) assert.equal(menuPage(p), "calendar", p);
  for (const p of ["/team#c=4&v=orders", "/team#v=hours", "/club", "/start"]) assert.equal(menuPage(p), "club", p);
  assert.equal(menuPage("/home"), "home");
  assert.deepEqual([sheetPage("/team#v=calendar"), sheetPage("/team#v=calendar", true), sheetPage("/pond", true)], ["club", "calendar", "pond"]);
  /* Kept for one account only, and a plain yes. */
  const tab = (v) => ({ getItem: (k) => (k === CLUB_KEY ? v : null) });
  assert.equal(inClub("u1", tab('{"user":"u1","any":true}')), true);
  for (const v of ['{"user":"u2","any":true}', '{"user":"u1","any":false}', '{"user":"u1","any":"yes"}', "null", "{", null]) assert.equal(inClub("u1", tab(v)), false, String(v));
  assert.equal(inClub(null, tab('{"user":null,"any":true}')), false);
  const { TAB_KEYS } = await import("../public/js/account/clear.js");
  assert.ok(TAB_KEYS.includes(CLUB_KEY), "cleared with the account");
});
