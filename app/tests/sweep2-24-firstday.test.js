/* Sweep 2, slice 24: the first-day setup and its sync. Tests named "BUG:" are expected to fail until fixed.
   The setup page's own code (js/firstday.js) runs on the small fake page in sweep2-24-harness.mjs. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setup, tick } from "./sweep2-24-harness.mjs";

const PUB = new URL("../public/", import.meta.url);
const read = (p) => readFileSync(new URL(p, PUB), "utf8");
let n = 0;
const page = (hash, opts = {}) => {
  const p = setup({ hash, ...opts });
  return import(`../public/js/firstday.js?run=${++n}`).then(async () => {
    await tick(60);
    return p;
  });
};

/* ---------- BUGS ---------- */

test("BUG: step 3 overwrites a damaged practice log without setting it aside (practice.js:78 'A damaged store is kept aside, not lost'; LOG.md:849)", async () => {
  const raw = '{"schema":1,"plan":{"items":[]},"sessions":[{"id":"a","date":"2026-12-01"';
  const p = await page("#skills", { store: { "skatelodge.practice.v1": raw } });
  p.get("fd-body").find("fd-tick")[0].click();
  await tick(10);
  const kept = Object.values(p.items).some((v) => v.includes('"id":"a","date":"2026-12-01"'));
  assert.ok(kept, "the damaged log was replaced by a one-line plan and no copy of it is left anywhere (Practice would have kept skatelodge.practice.v1.damaged)");
});

test("BUG: a phone that cannot keep anything is sent to the setup by every visit to Home, and Skip leads straight back (home/firstday.js:setupIfNew, firstday.js:37)", async () => {
  const p = await page("", { failSet: true });
  const { setupIfNew } = await import(`../public/js/home/firstday.js?run=${++n}`);
  p.nav.length = 0;
  /* The skater skips all three steps; each Skip ends at Home. */
  p.get("fd-skip").click();
  p.get("fd-skip").click();
  p.get("fd-skip").click();
  assert.equal(p.nav.at(-1), "/home");
  p.nav.length = 0;
  const again = setupIfNew();
  assert.equal(again, false, "Home sent the skater back into the setup they just skipped: " + JSON.stringify(p.nav));
});

test("BUG: first-day.html loads neither the sign-in library nor frame.js, so a signed-in skater's changes made there are never sent from that page (practice.html, skates.html and home.html all load them)", () => {
  const html = read("first-day.html");
  for (const f of ["practice.html", "skates.html", "home.html"]) assert.match(read(f), /vendor\/supabase-js/, f + " is the pattern");
  assert.ok(/vendor\/supabase-js/.test(html), "first-day.html calls saveChoices / writeSkates / syncSoon but has no supabase script, so getClient() answers null ('off') and the save is only noted as waiting");
});

/* ---------- behaviour that holds ---------- */

test("a hostile rink list is drawn as text: no HTML, no javascript: link, an https link opens with no opener, a bad colour is ignored", async () => {
  const week = {
    rinks: [
      { id: "evil-rink", name: '<img src=x onerror="alert(1)">', schedule_page: "javascript:alert(1)", color: 'red;background:url(x)' },
      { id: "good-rink", name: "Good", schedule_page: "https://good.example/times", color: "#112233" },
      { id: "ok-rink", name: "Ok", schedule_page: 'https://x.example/"onmouseover="1' },
    ],
    sources: [], sessions: [],
  };
  const p = await page("", { week });
  const body = p.get("fd-body");
  body.find("fd-morerinks")[0]?.click();
  const links = body.all((e) => e.tagName === "A");
  assert.ok(links.length >= 1);
  for (const a of links) {
    assert.match(a.href, /^https:\/\/[^\s"'<>]+$/, "only clean https links: " + a.href);
    assert.equal(a.rel, "noopener noreferrer");
    assert.equal(a.target, "_blank");
  }
  assert.ok(body.textContent.includes('<img src=x onerror="alert(1)">'), "the name is shown as words");
  assert.doesNotMatch(read("js/firstday.js"), /innerHTML|insertAdjacentHTML|outerHTML|setAttribute\("(href|src|style|on)/);
});

test("step 3 keeps the plan the way Practice reads it, and an unticked skill leaves it", async () => {
  const p = await page("#skills");
  const { cleanLog } = await import("../public/js/practice/log.js");
  const body = p.get("fd-body");
  body.find("fd-tick")[0].click();
  body.find("fd-tick")[1].click();
  await tick(10);
  const log = cleanLog(JSON.parse(p.items["skatelodge.practice.v1"]));
  assert.equal(log.plan.items.length, 2);
  /* Untick one: it leaves the plan. */
  body.find("fd-tick")[0].click();
  assert.equal(cleanLog(JSON.parse(p.items["skatelodge.practice.v1"])).plan.items.length, 1);
});

test("skipping all three steps stores only the setup's own record, and Home never offers the setup again", async () => {
  const p = await page("");
  p.get("fd-skip").click();
  p.get("fd-skip").click();
  p.nav.length = 0;
  p.get("fd-skip").click();
  assert.deepEqual(p.nav, ["/home"]);
  assert.deepEqual(Object.keys(p.items).sort(), ["skatelodge.firstday.v1", "skatelodge.stamps.v1", "skatelodge.waiting.v1"].sort());
  const { setupIfNew, showFirstDay } = await import(`../public/js/home/firstday.js?run=${++n}`);
  assert.equal(setupIfNew(), false);
  const left = p.get("hm-left");
  showFirstDay();
  assert.match(left.textContent, /Three steps left/);
  assert.equal(left.hidden, false);
});

test("odd stored data: a damaged first-day record or choices never crash Home's checks", async () => {
  const p = setup({ store: { "skatelodge.firstday.v1": '{"seen":"yes","notNow":[],"level":"<b>x</b>/y"}', "skatelodge.myice.v1": '{"a":1}', "skatelodge.skates.v1": "[[", "skatelodge.practice.v1": "null" } });
  const { setupIfNew, showFirstDay } = await import(`../public/js/home/firstday.js?run=${++n}`);
  assert.doesNotThrow(() => showFirstDay());
  assert.equal(setupIfNew(), true, "nothing usable stored: a new skater");
  assert.deepEqual(p.nav, ["/first-day"]);
});

test("BUG: the 31st skill ticked in step 3 is refused without a word (firstday.js:241-245 reads `plan` when the row was drawn, so the 'holds 30 skills' message only shows for a row drawn at 30)", async () => {
  const items = Array.from({ length: 25 }, (_, i) => ({ skillId: `other.s${i}`, target: null }));
  const p = await page("#skills", { store: { "skatelodge.practice.v1": JSON.stringify({ schema: 1, plan: { bookedMin: 60, items }, sessions: [] }) } });
  const body = p.get("fd-body");
  const { cleanLog } = await import("../public/js/practice/log.js");
  for (let i = 0; i < 5; i++) {
    body.find("fd-tick").filter((e) => e.attrs["aria-checked"] === "false")[0].click();
    await tick(2);
  }
  const plan = cleanLog(JSON.parse(p.items["skatelodge.practice.v1"])).plan.items;
  assert.equal(plan.length, 30, "30 is the limit");
  /* One more tap on a row that has been there since the list was drawn. */
  const rows = body.find("fd-tick").filter((e) => e.attrs["aria-checked"] === "false");
  assert.ok(rows.length, "a row is left to tap");
  rows[0].click();
  assert.match(body.textContent, /holds 30 skills/, "the skater is told why nothing happened");
});
