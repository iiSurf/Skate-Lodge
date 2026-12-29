/* The new look on the passport, the pond, a club's calendar, clothes and fundraisers, Start a club and Privacy
   (design/new-look-more-out.jpg, new-look-more-club.jpg and new-look-more-desk.jpg, the owner's yes 2026-12-24). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kindOf, colourOf } from "../public/js/team/garment.js";

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");

test("clothes with no photo are drawn from their name: the shape, and the colour when it says one", () => {
  for (const [name, kind] of [["Jacket", "jacket"], ["Crewneck, purple", "jacket"], ["Leggings", "pants"], ["Beanie, gold", "hat"], ["Gloves", "glove"], ["Skate bag", "bag"], ["T-shirt", "tee"], ["", "tee"], [undefined, "tee"]]) assert.equal(kindOf(name)[0], kind, name);
  assert.equal(colourOf("Crewneck, purple"), "#5b35b5");
  assert.equal(colourOf("Goldfish shirt"), null, "a whole word only");
  assert.match(read("js/team/orders.js"), /box\.append\(garment\(item\.name\)\);\s*if \(!item\.photo\) return box;/, "a real photo takes its place");
});

test("a fundraiser's times are links to that time, and the list still works before script 0074", () => {
  const f = read("js/team/fundraisers.js"), sql = readFileSync(new URL("../supabase/migrations/0074_times_open.sql", import.meta.url), "utf8");
  assert.match(f, /if \(!f\.times\) return list\(saleRow\(t, f\)\);/);
  assert.match(f, /a\.addEventListener\("click", \(\) => \(open = n == null \? null : `\$\{f\.id\} \$\{n\}`\)\);/, "the same key the fundraiser's page opens");
  assert.match(f, /wide = open === key/);
  assert.doesNotMatch(sql.slice(sql.indexOf("create or replace")), /username|shown|profiles/, "how many places are left, never who took them");
});

test("a team order is sent only when it isn't what was sent already, and the total says so on every tap", () => {
  const o = read("js/team/orders.js");
  assert.match(o, /send\.hidden = !o\.open \|\| unchanged\(o, list\) \|\| \(!list\.length && !o\.sent\);/);
  assert.match(o, /sum\.setAttribute\("role", "status"\);/);
  assert.equal((o.match(/"send_order"/g) || []).length, 1, "one way to send, on both pages");
  assert.match(o, /p_total: total\(list\)/, "the price the skater saw goes with it, so a changed price is refused");
  assert.doesNotMatch(o, /🧥/u);
});

test("the club's two skaters: you, and one member the club's own list already shows you", () => {
  const d = read("js/club/duo.js");
  assert.match(d, /gameCall\("club_roster"/);
  assert.match(d, /const key = `\$\{who\(\)\}:\$\{club\}`;/, "never someone else's answer after a new sign-in");
  assert.doesNotMatch(d, /localStorage|sessionStorage|innerHTML|username/);
});

test("Privacy: four promises, each kept by the words under them, and every part opens with a tap", () => {
  const p = read("privacy.html"), parts = [...p.matchAll(/<details class="pv-row"[^>]*>\s*<summary><h3>([^<]+)<\/h3><\/summary>/g)].map((m) => m[1]);
  assert.equal(parts.length, 13);
  assert.equal(new Set(parts).size, 13);
  assert.match(p, /No ads, no tracking services/);
  assert.match(p, /We use no visitor tracking service/);
  assert.match(p, /You pick who sees your log/);
  assert.match(p, /Clips go only where you send/);
  assert.match(p, /Your clips never leave your device, unless you send one to your coach/);
  assert.match(p, /Delete it all, any time/);
  assert.match(p, /or delete everything and your account too/);
  assert.match(p, /<details class="pv-row" id="messages">/, "a link can still point at Messages");
  assert.match(read("js/privacy.js"), /part\.open = true;/);
});

test("Start a club: the whole rink only for its one field, the steps on a short top", () => {
  const h = read("start.html"), s = read("js/start.js");
  assert.match(h, /<body class="st-body" data-view="in">/);
  assert.match(h, /You'll be its president\./);
  assert.match(s, /async function signedOut\(\) \{\s*view\("other"\);/);
  assert.equal((s.match(/explainNeed\(\{ failed: true \}\)/g) || []).length, (s.match(/view\("other"\), explainNeed\(\{ failed: true \}\)/g) || []).length, "no reason is ever shown over the ice");
});

test("the passport: closed on its table until a tap, and the pond's friend is asked for by a tap too", () => {
  const h = read("passport.html"), j = read("js/passport.js"), css = read("css/pond.css");
  assert.match(h, /<body class="pp-body" data-view="wait">/);
  assert.match(h, /id="shut"[^>]*>Close it</);
  assert.match(j, /\$\("shut"\)\.addEventListener\("click"/);
  assert.match(h, /Rinks left to skate/);
  /* A top paints its links white: the pond's buttons are outside it, so they keep their own colours. */
  const pond = read("pond.html");
  assert.ok(pond.indexOf('id="go"') > pond.indexOf("</header>"));
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.pd-new \.pd-st1 \{ animation: none/);
});
