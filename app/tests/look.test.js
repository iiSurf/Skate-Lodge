/* The themes (the owner, 2026-12-05): six more, Aurora the default, picked on You and kept on this phone only. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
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
    const tile = read("css/you.css").match(new RegExp(`input\\[value="${t}"\\]\\), \\[data-look="${t}"\\]\\) \\.look-sw \\{([^}]*)\\}`))?.[1];
    assert.ok(tile, `${t}: a tiny app`);
    /* The tiny app wears the theme's own colours, so a theme that changes changes its tile too. */
    const own = frame.match(new RegExp(`:root\\[data-theme="${t}"\\] \\{([^}]*)\\}`))[1];
    for (const [short, long] of [["f", "floor"], ["k", "card"], ["s", "solid"]]) {
      const real = own.match(new RegExp(`--${long}: ([^;]+);`))?.[1];
      if (real && !real.startsWith("var(")) assert.equal(tile.match(new RegExp(`--${short}: ([^;]+);`))[1], real, `${t}: ${long}`);
    }
    assert.match(look, new RegExp(`${t}: "#[0-9a-f]{6}"`), `${t}: bar colour in look.js`);
    assert.match(picker, new RegExp(`${t}: "#[0-9a-f]{6}"`), `${t}: bar colour in the picker`);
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
  assert.equal(meta.content, "#fff3ec");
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
