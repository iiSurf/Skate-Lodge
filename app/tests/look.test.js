/* The themes (the owner, 2026-12-05): six more, Aurora the default, picked on You and kept on this phone only. */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { pickLook } from "../public/js/account/look.js";

const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), "utf8");
const list = JSON.parse(read("js/look.js").match(/var THEMES = (\[[^\]]+\])/)[1]);

test("Aurora is the default, Frost is gone, and the list has all fifteen themes", () => {
  assert.match(read("js/look.js"), /var theme = "aurora";/);
  assert.deepEqual([...list].sort(), ["aurora", "bold", "cabin", "candy", "evergreen", "iceberry", "journal", "neon", "nightice", "pixel", "purplegold", "rinklines", "seattle", "snowglobe", "sunrise"]);
});

test("every theme has its colours, a picker tile and a browser-bar colour", () => {
  const frame = read("css/frame.css"), you = read("account.html");
  const look = read("js/look.js"), picker = read("js/account/look.js");
  for (const t of list) {
    assert.match(frame, new RegExp(`:root\\[data-theme="${t}"\\] \\{\\s*(color-scheme: only dark;\\s*)?--navy:`), `${t}: colours`);
    assert.ok(you.includes(`name="look" value="${t}"`), `${t}: a tile on You`);
    /* Its own place: the pond's pictures, all of them there, the shade behind white words, and its spot on the picker's sheet. */
    const place = frame.match(new RegExp(`${t === "aurora" ? ":root" : `:root\\[data-theme="${t}"\\]`} \\{ --sh: (\\d+) (\\d+) (\\d+); --page-bg: ([^;]+); ([^}]*)\\}`));
    assert.ok(place, `${t}: its place`);
    const pics = [...place[5].matchAll(/--pond-(\w+): url\("([^"]+)"\);/g)];
    assert.deepEqual(pics.map((m) => m[1]), ["home", "page", "tile", "wide", "head"], t);
    for (const [, k, src] of pics) assert.ok(existsSync(new URL(`../public${src}`, import.meta.url)) && src === (t === "aurora" ? `/img/pond/${k}.webp` : `/img/ponds/${t}-${k}.webp`), src);
    const n = list.indexOf(t), ice = read("css/rink.css").match(new RegExp(`${t === "aurora" ? "\\n:root" : `:root\\[data-theme="${t}"\\]`} \\{ --ice-a: #\\w+; --ice-b: #\\w+; --ice-c: (#\\w+); \\}`))[1];
    assert.ok(place[4].startsWith(`linear-gradient(180deg, ${ice}, `), `${t}: the pond fades into the page's own top`);
    assert.ok(read("css/you.css").includes(`[data-look="${t}"]) .look-sw { --at: ${(n % 5) * 25}% ${Math.floor(n / 5) * 50}%; }`), `${t}: its picture in the picker`);
    /* The browser's own bar is that shade, so the sky goes on behind the clock. */
    const bar = `#${place.slice(1, 4).map((x) => Number(x).toString(16).padStart(2, "0")).join("")}`;
    for (const f of [look, picker]) assert.ok(f.includes(`${t}: "${bar}"`), `${t}: the browser's bar`);
  }
});

test("the phone, the account sync and the account's own rule list the same themes (0035)", () => {
  const records = JSON.parse(readFileSync(new URL("../public/js/account/records.js", import.meta.url), "utf8").match(/export const LOOKS = (\[[^\]]+\])/)[1]);
  assert.deepEqual(records, list);
  const sql = readFileSync(new URL("../supabase/migrations/0035_more_looks.sql", import.meta.url), "utf8");
  const rule = sql.match(/check \(look in \(([^)]*)\)\)/)[1].replace(/\s+/g, " ");
  assert.deepEqual(rule.split(",").map((x) => x.trim().replace(/'/g, "")), list);
});

test("Frost is no longer offered: a phone that kept it gets the default", () => {
  assert.ok(!list.includes("frost"));
  assert.doesNotMatch(read("account.html"), /value="frost"/);
  assert.equal(pickLook("frost", { documentElement: { setAttribute() {} }, querySelector: () => null }, { setItem() {} }), false);
});

test("practice ratings are five stars, each its own button", () => {
  const js = read("js/practice.js") + read("js/practice/stars.js");
  assert.match(js, /export const starRow = /);
  assert.match(read("js/practice.js"), /import \{ starRow \} from "\.\/practice\/stars\.js";/);
  assert.doesNotMatch(js, /"★"\.repeat\(n\)/, "no more buttons of one to five stars");
  assert.doesNotMatch(js, /new Option\(`\$\{"★"/, "the target is stars too, not a list");
  assert.match(read("css/app.css"), /\.star \{[^}]*width: 44px/);
});

test("the picker stores and shows only a known theme", () => {
  const attrs = {}, tag = () => ({ content: "", setAttribute(k, v) { this[k] = v; } }), meta = tag(), scheme = tag();
  const doc = { documentElement: { setAttribute: (k, v) => (attrs[k] = v) }, querySelector: (q) => (q.includes("color-scheme") ? scheme : meta) };
  const kept = {}, store = { setItem: (k, v) => (kept[k] = v) };
  assert.equal(pickLook("sunrise", doc, store), true);
  assert.equal(kept["skatelodge.look.v1"], "sunrise");
  assert.equal(attrs["data-theme"], "sunrise");
  assert.equal(meta.content, "#481552");
  assert.equal(scheme.content, "only light");
  pickLook("nightice", doc, store);
  assert.equal(scheme.content, "only dark");
  pickLook("sunrise", doc, store);
  for (const bad of ["plaid", "", "__proto__", "constructor", "aurora\"><script>"]) {
    assert.equal(pickLook(bad, doc, store), false, bad);
  }
  assert.equal(kept["skatelodge.look.v1"], "sunrise", "a refused name changes nothing");
});

test("the You page has no inline style, which the site's rules would block", () => {
  assert.doesNotMatch(read("account.html"), /\sstyle="/);
  assert.match(read("account.html"), /<script type="module" src="\/js\/account\/look\.js"><\/script>/);
});

/* A skater's phone in dark mode darkened the pages by itself (2026-12-24). */
test("every page tells a phone to leave its colors alone, and a dark look says it's dark already", () => {
  for (const f of readdirSync(new URL("../public/", import.meta.url)).filter((x) => x.endsWith(".html") && x !== "probe.html"))
    assert.ok(read(f).indexOf('<meta name="color-scheme" content="only light">') > 0 && read(f).indexOf('name="color-scheme"') < read(f).indexOf("/js/look.js"), f);
  assert.match(read("css/app.css"), /color-scheme: only light;/);
  const css = read("css/frame.css"), dark = [...css.matchAll(/:root\[data-theme="(\w+)"\] \{\s*color-scheme: only dark;/g)].map((m) => m[1]).sort();
  assert.deepEqual(dark, ["neon", "nightice", "pixel"]);
  for (const t of dark) for (const f of ["js/look.js", "js/account/look.js"]) assert.match(read(f), new RegExp(`(?:theme === |DARK = \\[.*)"${t}"`), `${f}: ${t}`);
});
