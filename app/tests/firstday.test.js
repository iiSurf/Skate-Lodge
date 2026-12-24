/* The first-day setup (design/first-day.html, the owner's yes 2026-12-13): three skippable steps that fill Home, shown
   once by itself to a new skater and any time from You; Home's "One step left" and Tonight's plan cards; the setup's own
   record (0045). The age question stays at sign-up only (the owner, 2026-12-13). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as F from "../public/js/firstday/model.js";
import { nextPicked } from "../public/js/home/logic.js";
import { emptyLog, cleanLog } from "../public/js/practice/log.js";

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");
class Store {
  constructor() {
    this.m = new Map();
  }
  getItem(k) {
    return this.m.has(k) ? this.m.get(k) : null;
  }
  setItem(k, v) {
    this.m.set(k, String(v));
  }
  removeItem(k) {
    this.m.delete(k);
  }
}

const pair = { pairs: [{ id: "p1" }] };
const planned = { ...emptyLog(), plan: { bookedMin: 60, items: [{ skillId: "pre-free-skate.waltz-jump", target: null }] } };

test("only a skater with nothing set up is offered the setup by itself, and only once", () => {
  const none = F.stepsDone({});
  assert.deepEqual(none, { rinks: false, skates: false, skills: false });
  assert.equal(F.shouldStart(F.emptyFirstDay(), none), true);
  assert.equal(F.shouldStart({ ...F.emptyFirstDay(), seen: true }, none), false, "once");
  /* Someone who already uses Skate Lodge never has it appear. */
  assert.equal(F.shouldStart(F.emptyFirstDay(), F.stepsDone({ choices: ["kent|freestyle"] })), false);
  assert.equal(F.shouldStart(F.emptyFirstDay(), F.stepsDone({ skates: pair })), false);
  assert.equal(F.shouldStart(F.emptyFirstDay(), F.stepsDone({ log: planned })), false);
  assert.equal(F.shouldStart(F.emptyFirstDay(), F.stepsDone({ log: { ...emptyLog(), sessions: [{ id: "s" }] } })), false, "a skater who logs");
  assert.equal(F.stepsDone({ choices: new Set(["kent|public"]) }).rinks, true, "a Set of choices counts too");
});

test("One step left: after the setup, while a step is empty, until done or Not now", () => {
  const seen = { ...F.emptyFirstDay(), seen: true };
  assert.equal(F.leftCard(F.emptyFirstDay(), F.stepsDone({})), null, "not before the setup was shown");
  assert.deepEqual(F.leftCard(seen, F.stepsDone({ choices: ["kent|public"], log: planned })),
    { title: "One step left", line: "Add your skates for blade time", step: "skates", done: 2, of: 3 }, "as drawn");
  const two = F.leftCard(seen, F.stepsDone({ skates: pair }));
  assert.equal(two.title, "Two steps left");
  assert.equal(two.step, "rinks", "it opens the first step left");
  assert.equal(F.leftCard(seen, F.stepsDone({})).title, "Three steps left");
  assert.equal(F.leftCard(seen, F.stepsDone({ choices: ["kent|public"], skates: pair, log: planned })), null, "all done");
  assert.equal(F.leftCard({ ...seen, notNow: true }, F.stepsDone({})), null, "Not now");
});

test("the setup's record is cleaned, put together, kept and noted for the account", () => {
  assert.deepEqual(F.cleanFirstDay({ seen: "yes", notNow: 1, level: "lts-basic/basic-6", extra: "x" }), { seen: false, notNow: false, level: "lts-basic/basic-6" });
  for (const level of ["Pre-Free Skate", "<b>a</b>/b", "a/b/c", "", `a/${"x".repeat(41)}`, 7]) assert.equal(F.cleanFirstDay({ level }).level, null, String(level));
  assert.deepEqual(F.cleanFirstDay(null), F.emptyFirstDay());
  assert.deepEqual(F.cleanFirstDay([1]), F.emptyFirstDay());
  assert.deepEqual(F.mergeFirstDay({ seen: true, notNow: false, level: "a/b" }, { seen: false, notNow: true, level: null }), { seen: true, notNow: true, level: "a/b" });
  assert.deepEqual(F.mergeFirstDay({ seen: false, notNow: false, level: "a/b" }, { seen: false, notNow: false, level: "c/d" }).level, "c/d", "the account's level wins");
  assert.deepEqual(F.firstDayRow({ seen: true, notNow: false, level: "a/b" }), { seen: true, not_now: false, level: "a/b" });
  const s = new Store();
  s.setItem(F.FIRST_DAY_KEY, "{not json");
  assert.deepEqual(F.readFirstDay(s), F.emptyFirstDay(), "something unreadable starts fresh");
  assert.equal(F.writeFirstDay({ seen: true }, { storage: s, sync: false }), true);
  assert.equal(F.writeFirstDay({ level: "lts-adult/adult-1" }, { storage: s, sync: false }), true);
  assert.deepEqual(F.readFirstDay(s), { seen: true, notNow: false, level: "lts-adult/adult-1" }, "a change keeps the rest");
  assert.match(s.getItem("skatelodge.stamps.v1"), /"firstday":/, "noted for the account");
  const full = { getItem: () => null, setItem: () => { throw new Error("full"); } };
  assert.equal(F.writeFirstDay({ seen: true }, { storage: full, sync: false }), false, "a private window says so");
});

test("step 2's answers and step 3's plan", () => {
  assert.deepEqual(F.SINCE.map(([, w]) => w), ["Just now", "About 5 h", "10 h", "20 h+", "Not sure"], "as drawn");
  assert.equal(F.sinceMinutes(300), 300);
  assert.equal(F.sinceMinutes("unsure"), 0, "Not sure counts from nothing");
  assert.equal(F.sinceMinutes(-5), 0);
  let plan = emptyLog().plan;
  plan = F.togglePlan(plan, "a");
  plan = F.togglePlan(plan, "b");
  assert.deepEqual(plan.items.map((i) => i.skillId), ["a", "b"]);
  plan = F.setTarget(plan, "a", { landed: 6, of: 10 });
  assert.equal(F.shortTarget(plan.items[0].target), "6 of 10");
  assert.equal(F.shortTarget({ stars: 1 }), "1 star");
  assert.equal(F.shortTarget({ stars: 4 }), "4 stars");
  assert.equal(F.shortTarget(null), "");
  plan = F.togglePlan(plan, "a");
  assert.deepEqual(plan.items.map((i) => i.skillId), ["b"], "ticked again: off the plan");
  let full = emptyLog().plan;
  for (let i = 0; i < 31; i++) full = F.togglePlan(full, `s${i}`);
  assert.equal(full.items.length, 30, "at most 30, as Practice keeps");
  /* What the setup writes is the plan Practice reads. */
  assert.deepEqual(cleanLog({ ...emptyLog(), plan: F.setTarget(F.togglePlan(emptyLog().plan, "pre-free-skate.waltz-jump"), "pre-free-skate.waltz-jump", { landed: 6, of: 10 }) }).plan.items,
    [{ skillId: "pre-free-skate.waltz-jump", target: { landed: 6, of: 10 } }]);
});

test("Your next ice counts the rinks and kinds chosen in My ice", () => {
  const s = (o) => ({ rinkId: "kent", date: "2026-12-13", start: "19:00", end: "20:30", kind: "public", ...o });
  const sessions = [s({}), s({ rinkId: "bremerton", start: "13:00", end: "14:00" })];
  assert.equal(nextPicked(sessions, () => false, "2026-12-13", 600), null, "nothing starred, nothing chosen");
  assert.equal(nextPicked(sessions, () => false, "2026-12-13", 600, new Set(["kent|public"])).rinkId, "kent");
  assert.equal(nextPicked(sessions, () => false, "2026-12-13", 600, new Set(["kent|freestyle"])), null, "another kind");
  assert.equal(nextPicked([s({ cancelled: true })], () => false, "2026-12-13", 600, new Set(["kent|public"])), null, "never a cancelled one");
});

test("the setup page: three steps with Skip, no age question, built without HTML strings, and still for Reduce Motion", () => {
  const html = read("first-day.html");
  const js = read("js/firstday.js");
  const css = read("css/firstday.css");
  assert.doesNotMatch(html + js, /born|birth|up-month|up-year|age_band/i, "the age is asked at sign-up only");
  assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML|outerHTML/);
  assert.doesNotMatch(html, /\sstyle=|<style/, "no inline styles (style-src 'self')");
  assert.match(html, /id="fd-skip"[^>]*>Skip</);
  for (const words of ["Next: your skates", "Next: tonight's skills", "Done: to Home", "Kept on this device until you sign in."]) assert.ok((html + js).includes(words), words);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.fd-in \{ animation: none; \} \}/);
  /* Each step reuses its page's own code: My ice's choices, Set up your skates' pair, Practice's plan. */
  assert.match(js, /saveChoices\(chosen\)/);
  assert.match(js, /S\.addPair\(/);
  assert.match(js, /writeSkates\(next\)/);
  assert.match(js, /kindCards\(/);
  assert.match(js, /PRACTICE_KEY/);
  assert.match(js, /forgetPlan\(\)/, "a plan emptied here is cleared in the account, as Practice does");
  assert.match(js, /writeFirstDay\(\{ seen: true \}\)/);
  /* A rink's own page opens only an https link, in a new tab with no opener. */
  assert.match(js, /\^https:\\\/\\\//);
  assert.match(js, /rel = "noopener noreferrer"/);
});

test("Home has Start here and tonight's skills as drawn, You has the setup, and Practice remembers the level", () => {
  const home = read("home.html");
  assert.match(home, /<section class="hm-start" id="hm-start" aria-label="Start here" hidden><\/section>/);
  assert.match(home, /<section class="hm-skills" id="hm-skills" aria-label="Tonight's skills" hidden><\/section>/);
  assert.ok(home.indexOf('id="hm-start"') < home.indexOf('id="hm-blade"'), "Start here above the blades");
  assert.ok(home.indexOf('id="hm-next"') < home.indexOf('id="hm-skills"'), "Tonight's skills under your next ice");
  assert.match(home, /Kept on this device only/);
  const hjs = read("js/home/firstday.js");
  assert.doesNotMatch(hjs, /innerHTML|insertAdjacentHTML/);
  assert.match(hjs, /Not now/);
  assert.match(hjs, /startTiles\(stepsLeft\(done\)/, "a picture for each step still empty");
  const home2 = read("js/home.js");
  assert.match(home2, /!signedIn\(\) && setupIfNew\(isWide\(\) \? .*: undefined\)/, "signed out: right away, and in a wide window by the welcome page");
  assert.match(home2, /if \(r && !r\.ask && signedIn\(\) && !toSetup\) setupIfNew\(\)/, "signed in: only after the account's records came down");
  const acc = read("account.html");
  assert.match(acc, /<h2>First-day setup<\/h2>/);
  assert.match(acc, /href="\/first-day"/);
  assert.match(read("js/account.js"), /show\("first-day-card"\)/);
  const prac = read("js/practice.js");
  assert.match(prac, /readFirstDay\(\)\.level/);
  assert.match(prac, /writeFirstDay\(\{ level: \$\("add-level"\)\.value \}\)/);
  /* A long skill name takes two lines at most, never widening Home past the screen (seen at 390 px, 2026-12-13). */
  assert.match(read("css/home.css"), /\.hm-tile b \{[^}]*-webkit-line-clamp: 2;/);
  assert.match(read("css/home.css"), /main\.home > \* \{ min-width: 0; \}/);
});

test("0045 keeps the record to its own skater and to choices", () => {
  const sql = readFileSync(new URL("../supabase/migrations/0045_first_day.sql", import.meta.url), "utf8");
  assert.match(sql, /user_id uuid primary key default auth\.uid\(\) references auth\.users on delete cascade/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /using \(user_id = \(select auth\.uid\(\)\)\) with check \(user_id = \(select auth\.uid\(\)\)\)/);
  assert.match(sql, /as restrictive for all to authenticated using \(\(select public\.account_ready\(\)\)\)/);
  assert.match(sql, /revoke all on public\.first_day from anon, authenticated;/);
  assert.match(sql, /level text constraint first_day_level check \(level ~ '\^\[a-z0-9-\]\{1,40\}\/\[a-z0-9-\]\{1,40\}\$'\)/);
  assert.doesNotMatch(sql, /security definer/, "no function with extra powers");
  assert.match(readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8"), /supabase\/tests\/first_day\.sql/, "CI tries to break it");
});
