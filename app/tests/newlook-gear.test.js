/* My skates, Skate shops, Programs, the Journal and Coach in the new look (design/new-look-more-gear.jpg, the owner's yes
   2026-12-24): what the redesign has to keep true. The pages themselves were looked at in a browser. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ICONS, iconText } from "../public/js/frame/icons.js";
import { face, FACES, pageCard } from "../public/js/journal/look.js";
import { FEELS } from "../public/js/journal/model.js";
import { cleanProgram } from "../public/js/program/plan.js";

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");

test("five faces, one for each feeling, and a page in the list says the feeling and the day in words", () => {
  assert.equal(new Set(FACES.slice(1)).size, FEELS.length);
  assert.equal(String(face(0)), "");
  assert.match(String(face(5)), /aria-hidden="true">🤩</);
  const p = cleanProgram({ id: "p1", name: "One", elements: [{ id: "e1", name: "Axel", type: "jump" }] });
  const card = String(pageCard(p, { day: "2026-12-18", feel: 4, marks: { e1: "good" }, words: "Held it.", next: "Breathe" }, "/journal#p=p1"));
  assert.match(card, /Felt good</);
  assert.match(card, /<b class="jn-date sr-only">[^<]*18/);
  assert.match(card, /aria-label="1 Axel good"/);
  assert.match(card, /Next time: Breathe/);
});

test("the Journal: every face and mark is a named button, and Skip is still 'not today'", () => {
  const j = read("js/journal.js");
  assert.match(j, /data-act="feel" data-n="\$\{f\.n\}" aria-pressed="\$\{page\.feel === f\.n\}" aria-label="\$\{f\.word\}"/);
  assert.match(j, /Skip<span class="sr-only">: \$\{m\.word\.toLowerCase\(\)\}<\/span>/);
  assert.match(j, /aria-label="\$\{words\}" aria-current="\$\{on \? "page" : "false"\}"/);
  /* What's typed is saved before another day opens. */
  assert.match(j, /ev\.preventDefault\(\);\s*await flush\(\);\s*go\(day \?/);
});

test("an icon written into a page is the frame's own drawing, for every icon there is", () => {
  for (const name of Object.keys(ICONS)) {
    const s = iconText(name);
    assert.match(s, /^<svg viewBox="0 0 24 24" aria-hidden="true" class="ic">(<(path|rect|circle)[^<>]*\/>)+<\/svg>$/, name);
    assert.doesNotMatch(s, /undefined|NaN|\[object/, name);
  }
});

test("Programs: a new one starts in a sheet, and its kind keeps what was typed", () => {
  const p = read("js/programs.js");
  assert.match(p, /SHEETS = \[\{ id: "pg-new" \}/);
  assert.match(p, /case "kind": keepDraft\(\); state\.draft\.kind = id; return openNew\(\);/);
  assert.match(read("css/programs.css"), /\.pg-rink, \.pg-mini \{ --solid: #1f45ff; --navy: #12162b;/, "the path shows on the white ice in every look");
});

test("Coach: nothing goes without a student chosen, and a jump open is closed by Back, not the page", () => {
  const c = read("js/coach.js"), w = read("js/coachclip/coach.js");
  for (const id of ["hw-msg", "cue-msg"]) assert.match(c, new RegExp(`if \\(!to\\) return \\(\\$\\("${id}"\\)\\.textContent = "Tap who it's for\\."\\);`));
  assert.match(c, /if \(to === s\.username\) to = null;/, "someone just blocked is no longer who it's for");
  assert.match(w, /addEventListener\("popstate", \(\) => document\.body\.dataset\.view === "watch" && close\(\)\)/);
  /* What a student doesn't share isn't shown as a nought. */
  assert.match(c, /w\.sessions == null \? \(w\.tries == null \? "Open their lesson card"/);
  assert.match(c, /Never a rink or a time\./);
});

test("Skate shops: the filter that's chosen looks chosen on the night band", () => {
  assert.match(read("css/skates.css"), /\.rk-top \.sh-chips \.chip\[aria-checked="true"\] \{ background: #fff; color: #12162b; \}/);
});
