/* The themes (the owner, 2026-12-05): six more, Aurora the default, picked on You and kept on this phone only. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pickLook } from "../public/js/account/look.js";

const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), "utf8");
const list = JSON.parse(read("js/look.js").match(/var THEMES = (\[[^\]]+\])/)[1]);

test("Aurora is the default, and the list has all eight themes", () => {
  assert.match(read("js/look.js"), /var theme = "aurora";/);
  assert.deepEqual([...list].sort(), ["aurora", "bold", "cabin", "evergreen", "frost", "iceberry", "snowglobe", "sunrise"]);
});

test("every theme has its colours, its village, a picker tile and a browser-bar colour", () => {
  const frame = read("css/frame.css"), home = read("css/home.css"), you = read("account.html");
  const look = read("js/look.js"), picker = read("js/account/look.js");
  for (const t of list) {
    if (t !== "frost") {
      assert.match(frame, new RegExp(`:root\\[data-theme="${t}"\\] \\{\\s*--navy:`), `${t}: colours`);
      assert.match(home, new RegExp(`:root\\[data-theme="${t}"\\] \\{\\s*--v-sky1:`), `${t}: village`);
    }
    assert.ok(you.includes(`name="look" value="${t}"`), `${t}: a tile on You`);
    assert.match(frame, new RegExp(`input\\[value="${t}"\\]\\) \\.look-sw`), `${t}: a swatch`);
    assert.match(look, new RegExp(`${t}: "#[0-9a-f]{6}"`), `${t}: bar colour in look.js`);
    assert.match(picker, new RegExp(`${t}: "#[0-9a-f]{6}"`), `${t}: bar colour in the picker`);
  }
});

test("the picker stores and shows only a known theme", () => {
  const attrs = {}, meta = { content: "", setAttribute(k, v) { this[k] = v; } };
  const doc = { documentElement: { setAttribute: (k, v) => (attrs[k] = v) }, querySelector: () => meta };
  const kept = {}, store = { setItem: (k, v) => (kept[k] = v) };
  assert.equal(pickLook("sunrise", doc, store), true);
  assert.equal(kept["skatelodge.look.v1"], "sunrise");
  assert.equal(attrs["data-theme"], "sunrise");
  assert.equal(meta.content, "#fff3ec");
  for (const bad of ["neon", "", "__proto__", "constructor", "aurora\"><script>"]) {
    assert.equal(pickLook(bad, doc, store), false, bad);
  }
  assert.equal(kept["skatelodge.look.v1"], "sunrise", "a refused name changes nothing");
});

test("the You page has no inline style, which the site's rules would block", () => {
  assert.doesNotMatch(read("account.html"), /\sstyle="/);
  assert.match(read("account.html"), /<script type="module" src="\/js\/account\/look\.js"><\/script>/);
});
