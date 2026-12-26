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
  p.get("fd-body").find("fd-sk")[0].click();
  await tick(10);
  const kept = Object.values(p.items).some((v) => v.includes('"id":"a","date":"2026-12-01"'));
  assert.ok(kept, "the damaged log was replaced by a one-line plan and no copy of it is left anywhere (Practice would have kept skatelodge.practice.v1.damaged)");
});

test("BUG: a phone that cannot keep anything is sent to the setup by every visit to Home, and Skip leads straight back (home/firstday.js:setupIfNew, firstday.js:37)", async () => {
  const p = await page("", { failSet: true });
  const { setupIfNew } = await import(`../public/js/home/firstday.js?run=${++n}`);
  p.nav.length = 0;
  /* The skater skips all three steps, and "You're in!" has the way Home. */
  p.get("fd-skip").click();
  p.get("fd-skip").click();
  p.get("fd-skip").click();
  assert.equal(p.get("fd-end").hidden, false);
  assert.match(read("first-day.html"), /id="fd-home" href="\/home"/);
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

test("a hostile rink list is drawn as text: no HTML, no link, and its color isn't used", async () => {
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
  /* A tap on a rink chooses it; nothing here leads off to a rink's own page any more. */
  assert.equal(body.all((e) => e.tagName === "A").length, 0);
  assert.equal(body.find("fd-rink").length, 3);
  assert.ok(body.textContent.includes('<img src=x onerr'), "the name is shown as words");
  assert.doesNotMatch(read("js/firstday.js"), /innerHTML|insertAdjacentHTML|outerHTML|setAttribute\("(href|src|style|on)/);
});

test("step 3 keeps the plan the way Practice reads it, and an unticked skill leaves it", async () => {
  const p = await page("#skills");
  const { cleanLog } = await import("../public/js/practice/log.js");
  const body = p.get("fd-body");
  body.find("fd-sk")[0].click();
  body.find("fd-sk")[1].click();
  await tick(10);
  const log = cleanLog(JSON.parse(p.items["skatelodge.practice.v1"]));
  assert.equal(log.plan.items.length, 2);
  /* Untick one: it leaves the plan. */
  body.find("fd-sk")[0].click();
  assert.equal(cleanLog(JSON.parse(p.items["skatelodge.practice.v1"])).plan.items.length, 1);
});

test("skipping all three steps stores only the setup's own record, and Home never offers the setup again", async () => {
  const p = await page("");
  p.get("fd-skip").click();
  await tick(470); // a double tap counts once (2026-12-26)
  p.get("fd-skip").click();
  await tick(470);
  p.nav.length = 0;
  p.get("fd-skip").click();
  assert.deepEqual(p.nav, []);
  assert.equal(p.get("fd-end").hidden, false, "You're in!");
  assert.deepEqual(Object.keys(p.items).sort(), ["skatelodge.firstday.v1", "skatelodge.stamps.v1", "skatelodge.tour.v1", "skatelodge.waiting.v1"].sort(), "and that the tour was offered");
  const { setupIfNew, showFirstDay } = await import(`../public/js/home/firstday.js?run=${++n}`);
  assert.equal(setupIfNew(), false);
  const left = p.get("hm-start");
  showFirstDay();
  assert.match(left.textContent, /Start here/);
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
    body.find("fd-sk").filter((e) => e.attrs["aria-pressed"] === "false")[0].click();
    await tick(2);
  }
  const plan = cleanLog(JSON.parse(p.items["skatelodge.practice.v1"])).plan.items;
  assert.equal(plan.length, 30, "30 is the limit");
  /* One more tap on a row that has been there since the list was drawn. */
  const rows = body.find("fd-sk").filter((e) => e.attrs["aria-pressed"] === "false");
  assert.ok(rows.length, "a row is left to tap");
  rows[0].click();
  assert.match(body.textContent, /holds 30 skills/, "the skater is told why nothing happened");
});

test("coming back for one step goes straight Home, and a tap on a rink takes a figure skater's ice there", async () => {
  const week = { rinks: [{ id: "kent", name: "Kent Valley Ice Centre" }, { id: "puck", name: "Puck Barn" }], sources: [], sessions: [{ rinkId: "kent", kind: "freestyle" }, { rinkId: "kent", kind: "stick" }, { rinkId: "puck", kind: "stick" }].map((x) => ({ date: "2026-12-24", start: "10:00", end: "11:00", ...x })) };
  const p = await page("#rinks", { week, store: { "skatelodge.firstday.v1": '{"seen":true,"notNow":false,"level":null}' } });
  const tiles = p.get("fd-body").find("fd-rink");
  tiles[0].click();
  tiles[1].click();
  assert.deepEqual(JSON.parse(p.items["skatelodge.myice.v1"]).sort(), ["kent|freestyle", "puck|stick"], "stick and puck only where that's all there is");
  tiles[1].click();
  assert.deepEqual(JSON.parse(p.items["skatelodge.myice.v1"]), ["kent|freestyle"], "tapped again: off");
  for (let i = 0; i < 3; i++) {
    p.get("fd-skip").click();
    await tick(470);
  }
  assert.deepEqual(p.nav, ["/home"]);
});
