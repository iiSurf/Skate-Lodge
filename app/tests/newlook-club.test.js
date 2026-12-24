/* The new look on the passport, the pond, a club's calendar, clothes and fundraisers, Start a club and Privacy
   (design/new-look-more-out.jpg, new-look-more-club.jpg and new-look-more-desk.jpg, the owner's yes 2026-12-24). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kindOf, colourOf } from "../public/js/team/garment.js";
import { monthDays, plusDays, daysTo, KINDS } from "../public/js/team/model.js";

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");
const light = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((n, c, i) => n + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => ([a, b] = [light(a), light(b)].sort((x, y) => y - x), (a + 0.05) / (b + 0.05));

test("clothes with no photo are drawn from their name: the shape, and the colour when it says one", () => {
  for (const [name, kind] of [["Jacket", "jacket"], ["Crewneck, purple", "jacket"], ["Leggings", "pants"], ["Beanie, gold", "hat"], ["Gloves", "glove"], ["Skate bag", "bag"], ["T-shirt", "tee"], ["", "tee"], [undefined, "tee"]]) assert.equal(kindOf(name)[0], kind, name);
  assert.equal(colourOf("Crewneck, purple"), "#5b35b5");
  assert.equal(colourOf("Goldfish shirt"), null, "a whole word only");
  assert.match(read("js/team/orders.js"), /box\.append\(garment\(item\.name\)\);\s*if \(!item\.photo\) return box;/, "a real photo takes its place");
});

test("the calendar: what's coming up looks past the month's end, never past what the database answers (62 days)", () => {
  const c = read("js/team/calendar.js");
  assert.match(c, /const to = now \? \[\[days\.at\(-1\), plusDays\(today, 30\)\]\.sort\(\)\.at\(-1\), plusDays\(days\[0\], 62\)\]\.sort\(\)\[0\] : days\.at\(-1\);/);
  for (const today of ["2026-12-01", "2026-12-24", "2027-01-31", "2027-05-31", "2028-02-29"]) {
    const days = monthDays(today.slice(0, 7)), to = [[days.at(-1), plusDays(today, 30)].sort().at(-1), plusDays(days[0], 62)].sort()[0];
    assert.ok(daysTo(days[0], to) <= 62 && to >= days.at(-1) && daysTo(today, to) >= 26, today);
  }
});

test("the calendar on a computer names each day's dates, and every kind's label can be read on its colour", () => {
  const css = read("css/team.css"), wide = css.slice(css.indexOf("@media (min-width: 1000px)"));
  assert.match(css, /\.tm-week span, \.tm-chips \{ display: none; \}/);
  assert.match(wide, /\.tm-dots \{ display: none; \} \.tm-chips \{ display: grid;/);
  const usual = /\.tm-chip, \.tm-chip-more \{[^}]*background: (#[0-9a-f]{6}); color: #fff/.exec(wide)[1];
  for (const [k] of [...KINDS, ["order"]]) {
    const own = [...wide.matchAll(/([^{}]*)\{ background: (#[0-9a-f]{6}); \}/g)].find(([, who]) => who.includes(`.tm-c-${k}`))?.[2] || usual;
    assert.ok(contrast(own, "#ffffff") >= 4.5, `${k}: ${own} is ${contrast(own, "#ffffff").toFixed(2)}`);
  }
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
  /* The night top paints its links white: the two buttons on the ice keep their own colours. */
  assert.match(css, /header\.pd-top > \.pd-go a\.pd-btn\.pd-btn \{ color: var\(--on-solid\); \} header\.pd-top > \.pd-go a\.pd-btn\.pd-btn--card \{ color: var\(--solid\); \}/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.pd-new \.pd-st1 \{ animation: none/);
});
