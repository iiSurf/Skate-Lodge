/* The app icon choices (the owner, 2026-12-11: build the icons approved 2026-12-03; the default is icon 7 in Night ice),
   picked in Look on You and kept on this phone only. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";
import { ICONS, DEFAULT_ICON, ICON_KEY, pickIcon, pointLinks, iconOf, iconWords, fromHomeScreen, onComputer, wouldLose } from "../public/js/account/icon.js";
import { DEFAULT_ICON as TOOL_DEFAULT, SIZES, manifestFor, SITE_ICONS, iconIds } from "../tools/icons.mjs";
import { swList } from "../tools/sw-files.mjs";

const pub = (p) => new URL(`../public/${p}`, import.meta.url);
const read = (p) => readFileSync(pub(p), "utf8");
const ids = ICONS.map((i) => i.id);
const lookList = JSON.parse(read("js/look.js").match(/var ICONS = (\[[^\]]+\])/)[1]);

/* A PNG's width and height, from its header. */
const pngSize = (p) => {
  const b = readFileSync(pub(p));
  assert.equal(b.toString("ascii", 1, 4), "PNG", `${p} is a PNG`);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};

const fakeStore = (start = {}) => {
  const m = new Map(Object.entries(start));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
};
const fakeDoc = () => {
  /* The page names two of the three; look.js writes the manifest's line itself. */
  const links = { "apple-touch-icon": "/apple-touch-icon.png", icon: "/icon.svg" };
  return {
    links,
    createElement: () => { const at = {}; return { at, setAttribute: (k, v) => { at[k] = v; } }; },
    head: { appendChild: ({ at }) => { assert.ok(!(at.rel in links), "one line for each"); links[at.rel] = at.href; } },
    documentElement: { setAttribute() {} },
    querySelector(sel) {
      const rel = sel.match(/^link\[rel="([^"]+)"\]$/)?.[1];
      if (!rel || !(rel in links)) return null;
      return { setAttribute: (k, v) => { if (k === "href") links[rel] = v; } };
    },
  };
};

test("the nine approved icons, the default first: icon 7 in Night ice (the owner's pick)", () => {
  assert.equal(ids.length, 9);
  assert.equal(DEFAULT_ICON, "smoke-night");
  assert.equal(ids[0], DEFAULT_ICON);
  assert.equal(TOOL_DEFAULT, DEFAULT_ICON, "the tool and the picker agree on the default");
  assert.deepEqual(lookList, ids, "look.js, which runs before every page, has the same list in the same order");
  assert.deepEqual(iconIds(), [...ids].sort(), "every drawing in public/icons is a choice, and every choice has its drawing");
});

test("every icon has its drawing, its three pictures at the right sizes, and its own install file", () => {
  for (const id of ids) {
    assert.match(read(`icons/${id}.svg`), /<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/, `${id}.svg`);
    for (const s of SIZES) assert.deepEqual(pngSize(`icons/${id}-${s}.png`), [s, s], `${id}-${s}.png`);
    assert.deepEqual(JSON.parse(read(`icons/${id}.webmanifest`)), manifestFor(id), `${id}.webmanifest is in step with the site's`);
  }
  const files = readdirSync(pub("icons")).sort();
  const expected = ids.flatMap((id) => [`${id}.svg`, `${id}.webmanifest`, ...SIZES.map((s) => `${id}-${s}.png`)]).sort();
  assert.deepEqual(files, expected, "nothing else in public/icons");
});

test("the site's own icon is the default, under the names every page and the alerts already use", () => {
  assert.equal(read("icon.svg"), read(`icons/${DEFAULT_ICON}.svg`));
  const same = (a, b) => assert.ok(readFileSync(pub(a)).equals(readFileSync(pub(b))), `${a} is ${b}`);
  same("apple-touch-icon.png", `icons/${DEFAULT_ICON}-180.png`);
  same("icon-192.png", `icons/${DEFAULT_ICON}-192.png`);
  same("icon-512.png", `icons/${DEFAULT_ICON}-512.png`);
  assert.deepEqual(JSON.parse(read("manifest.webmanifest")).icons, SITE_ICONS);
  assert.match(read("sw.js"), /icon: "\/icon-192\.png"/, "the alerts show the default icon");
});

test("a phone keeps the drawings and the install files, but fetches the big pictures only when it needs them", () => {
  const kept = new Set(swList().files);
  for (const id of ids) {
    assert.ok(kept.has(`/icons/${id}.svg`), `${id}.svg is kept (the picker shows it)`);
    assert.ok(kept.has(`/icons/${id}.webmanifest`), `${id}.webmanifest is kept`);
    for (const s of SIZES) assert.ok(!kept.has(`/icons/${id}-${s}.png`), `${id}-${s}.png comes from the site when asked for`);
  }
  for (const f of ["/apple-touch-icon.png", "/icon-192.png", "/icon-512.png", "/icon.svg"]) assert.ok(kept.has(f), `${f} is kept`);
});

test("picking: only a listed icon is stored, the default stores nothing, and the page's links follow", () => {
  const store = fakeStore(), doc = fakeDoc();
  doc.links.manifest = "/manifest.webmanifest"; // as look.js left it
  for (const bad of ["../sw", "javascript:alert(1)", "rink-seattle.svg", "", null, "frost"]) {
    assert.equal(pickIcon(bad, doc, store), false, `${bad} refused`);
  }
  assert.equal(store.m.size, 0);
  assert.equal(pickIcon("rink-seattle", doc, store), true);
  assert.equal(store.getItem(ICON_KEY), "rink-seattle");
  assert.deepEqual(doc.links, { "apple-touch-icon": "/icons/rink-seattle-180.png", manifest: "/icons/rink-seattle.webmanifest", icon: "/icons/rink-seattle.svg" });
  assert.equal(iconOf(store), "rink-seattle");
  assert.equal(pickIcon(DEFAULT_ICON, doc, store), true);
  assert.equal(store.getItem(ICON_KEY), null, "back to the default: nothing kept");
  assert.deepEqual(doc.links, { "apple-touch-icon": "/apple-touch-icon.png", manifest: "/manifest.webmanifest", icon: "/icon.svg" });
  assert.equal(iconOf(fakeStore({ [ICON_KEY]: "../../evil" })), DEFAULT_ICON);
  assert.equal(iconWords("snow-seattle"), "Snowy S, in Seattle");
  assert.equal(iconWords("uwfs"), "UW Figure Skating");
  pointLinks("uwfs", doc);
  assert.equal(doc.links["apple-touch-icon"], "/icons/uwfs-180.png");
});

test("before a page is drawn, look.js points its icon links at the chosen icon, and at nothing else", () => {
  const run = (saved) => {
    const doc = fakeDoc();
    const store = fakeStore(saved === undefined ? {} : { [ICON_KEY]: saved });
    vm.runInNewContext(read("js/look.js"), { document: doc, localStorage: store, window: {} });
    return doc.links;
  };
  const plain = { "apple-touch-icon": "/apple-touch-icon.png", manifest: "/manifest.webmanifest", icon: "/icon.svg" };
  assert.deepEqual(run(undefined), plain);
  assert.deepEqual(run(DEFAULT_ICON), plain);
  assert.deepEqual(run("../../sw.js"), plain);
  assert.deepEqual(run('uwfs" onload="x'), plain);
  assert.deepEqual(run("uwfs"), { "apple-touch-icon": "/icons/uwfs-180.png", manifest: "/icons/uwfs.webmanifest", icon: "/icons/uwfs.svg" });
});

test("on every page, the icon links it has come before look.js, so it can point them", () => {
  let pages = 0;
  for (const f of readdirSync(pub(".")).filter((f) => f.endsWith(".html"))) {
    const html = read(f);
    const look = html.indexOf('<script src="/js/look.js">');
    if (html.includes('<link rel="apple-touch-icon"')) {
      assert.ok(look >= 0, `${f}: a page that can be added to the Home Screen runs look.js`);
      pages++;
    }
    if (look < 0) continue;
    /* A Mac's Safari reads the manifest the moment it meets the link, before a script can change it, so its Dock always got
       the default icon (the owner, 2026-12-23). look.js writes the link instead. */
    assert.ok(!html.includes('rel="manifest"'), `${f}: the manifest's line is look.js's to write`);
    for (const rel of ["icon", "apple-touch-icon"]) {
      const at = html.indexOf(`<link rel="${rel}"`);
      assert.ok(at < look, `${f}: the ${rel} link comes before look.js`);
    }
  }
  assert.ok(pages >= 15, "the pages a skater can add to the Home Screen");
});

test("You: a tile for each icon in Look, and the Home Screen card says which icon and how to change it", () => {
  const you = read("account.html");
  assert.equal((you.match(/name="icon"/g) || []).length, ids.length);
  for (const id of ids) assert.ok(you.includes(`name="icon" value="${id}"><img src="/icons/${id}.svg"`), `${id}: a tile`);
  const card = you.slice(you.indexOf('id="install"'), you.indexOf("</section>", you.indexOf('id="install"')));
  assert.match(card, /data-chosen-icon /);
  assert.match(card, /data-chosen-icon-name/);
  assert.match(card, /href="#app-icon"/);
  assert.doesNotMatch(you, /CHANGE-LATER/, "the words on changing the icon are written");
  assert.match(you, /<script type="module" src="\/js\/account\/icon\.js"><\/script>/);
});

test("the Home Screen copy keeps its own icon and data, so it hides the picker and says how to change it (seen on the simulated iPhone)", () => {
  const mm = (on) => () => ({ matches: on });
  assert.equal(fromHomeScreen({ standalone: true }, mm(false)), true);
  assert.equal(fromHomeScreen({}, mm(true)), true);
  assert.equal(fromHomeScreen({}, mm(false)), false);
  const you = read("account.html");
  assert.match(you, /<fieldset class="look-grid icon-grid" id="icon-pick">/);
  assert.match(you, /<p class="note" id="icon-here" hidden>/);
  for (const id of ["install", "icon-change", "icon-here"]) {
    const at = you.indexOf(`id="${id}"`);
    const words = you.slice(at, you.indexOf("</p>", you.indexOf("Delete Bookmark", at)));
    assert.match(words, /Delete Bookmark/, `${id}: says how to remove it`);
    assert.match(words, /Jump Lab clips and pictures/, `${id}: says what deleting it loses`);
    assert.match(words, /Sign in again/, `${id}: says to sign in again`);
  }
  const alerts = read("js/account.js");
  assert.match(alerts, /It gets the icon chosen in Themes \(now \$\{iconWords\(iconOf\(\)\)\}\)/, "the alerts note names the icon too");
});

test("the Home Screen steps fit both kinds of Safari, and the alerts note points to them (the owner, 2026-12-11)", () => {
  const you = read("account.html");
  const at = you.indexOf('id="install-steps"');
  assert.ok(at > you.indexOf('id="install"'), "the steps are in the Home Screen card");
  const steps = you.slice(at, you.indexOf("</ol>", at));
  assert.equal((steps.match(/<li>/g) || []).length, 3);
  assert.match(steps, /three lines at the left of the address bar/, "newer Safari keeps Share in its menu");
  assert.match(steps, /View More/, "newer Safari keeps Add to Home Screen under View More");
  assert.doesNotMatch(you, /Share button/, "no older one-line steps left");
  const alerts = read("js/account.js");
  assert.match(alerts, /the steps are under "Add to Home Screen" below/);
  assert.match(you, /href="#v=install" id="go-install"[^\n]*Add to Home Screen/, "the line it points to has that name");
  assert.match(you, /<h2>Put Skate Lodge on your Home Screen<\/h2>/);
  assert.doesNotMatch(alerts, /Share, then Add to Home Screen/, "only one copy of the steps");
});

test("Sessions is the cyan clock with a list, apart from Practice's red page (the owner, 2026-12-13, option C)", async () => {
  const { readFileSync } = await import("node:fs");
  const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");
  const { ICONS } = await import("../public/js/frame/icons.js");
  assert.deepEqual(ICONS.sessions, [{ c: [9, 12, 6.5] }, "M9 8.5V12l2.3 1.6", "M18 8h3.5M18 12h3.5M18 16h3.5"]);
  assert.deepEqual(ICONS.book, ["M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z", "M9 9h6M9 13h6"], "Practice unchanged");
  const css = read("css/frame.css");
  assert.match(css, /\[data-page="sessions"\] \{ --c1: #4fd3e6; --c2: #1689a8; --c-sh: rgba\(22, 137, 168, 0\.34\); --c-ink: #146f88; \}/);
  assert.match(css, /\[data-page="practice"\] \{ --c1: #ff8a6e; --c2: #e0443a;/, "Practice's red unchanged");
  assert.match(read("practice.html"), /<a href="\/sessions"><span class="jelly" data-c="sessions"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="12" r="6.5"\/><path d="M9 8\.5V12l2\.3 1\.6"\/><path d="M18 8h3\.5M18 12h3\.5M18 16h3\.5"\/><\/svg>/);
});

test("on a computer the words are about the Dock, and the page opens again after a choice so Safari sees it (the owner, 2026-12-23)", () => {
  const mouse = (q) => ({ matches: q === "(hover: hover) and (pointer: fine)" }), touch = () => ({ matches: false });
  const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/27.0 Safari/605.1.15";
  assert.equal(onComputer({ userAgent: MAC, maxTouchPoints: 0 }, mouse), true);
  assert.equal(onComputer({ userAgent: MAC, maxTouchPoints: 5 }, mouse), false, "an iPad with a trackpad calls itself a Mac");
  assert.equal(onComputer({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", maxTouchPoints: 10 }, mouse), true, "a Windows laptop with a touch screen");
  assert.equal(onComputer({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X)", maxTouchPoints: 5 }, touch), false);
  const you = read("account.html"), js = read("js/account/icon.js");
  assert.equal((you.match(/data-on="computer" hidden/g) || []).length, 4, "hidden until it's known to be a computer");
  assert.match(you, /<strong>File<\/strong>, then <strong>Add to Dock<\/strong>/);
  assert.match(you, /data-chosen-icon-save download=/);
  assert.match(js, /a\.setAttribute\("href", `\/icons\/\$\{id\}-512\.png`\)/);
  assert.match(js, /if \(computer && !added && iconOf\(\) === r\.value\) picked\(\);/, "only once the choice is kept, and never in the Dock's own copy");
});

test("the page never opens again by itself over something typed, or a step of signing in (the separate review, 2026-12-23)", () => {
  const page = (open, fields) => ({ getElementById: (id) => ({ hidden: id !== open }), querySelectorAll: () => fields });
  const text = (value) => ({ type: "email", value, defaultValue: "" }), box = (checked) => ({ type: "radio", checked, defaultChecked: false });
  assert.equal(wouldLose(page("out", [text(""), box(false)])), false);
  assert.equal(wouldLose(page("out", [text("someone"), box(false)])), true);
  assert.equal(wouldLose(page("out", [text(""), box(true)])), true, "an age already ticked");
  for (const step of ["setup", "code", "newpw", "mail", "reset"]) assert.equal(wouldLose(page(step, [])), true, step);
  const html = read("account.html");
  for (const step of ["setup", "code", "newpw", "mail", "reset"]) assert.match(html, new RegExp(`<section[^>]* id="${step}"`), step);
});
