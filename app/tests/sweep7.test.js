/* Sweep 7 (2026-12-28): pages that moved, or stood empty, while they loaded, and a few small leftovers. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");
const store = (o) => ({ ...o, getItem: (k) => (Object.hasOwn(o, k) ? o[k] : null) });
/* js/home/room.js as a page runs it, before anything is drawn. */
function roomOf(kept = {}, at = { pathname: "/home", hash: "" }) {
  let said = "";
  runInNewContext(read("js/home/room.js"), { localStorage: store(kept), sessionStorage: store({}), atob, location: at, document: { documentElement: { setAttribute: (k, v) => k === "data-room" && (said = v) } } });
  return said.split(" ");
}

test("the small print waits until the page above it is there", () => {
  assert.match(read("css/app.css"), /body:is\(:has\(main > #loading:not\(\[hidden\]\)\), \[data-view="wait"\]\) footer \{ visibility: hidden; \}/);
  for (const page of ["music.html", "programs.html"]) assert.match(read(page), /<p class="note" id="loading">Loading your programs…<\/p>/, page);
});

test("a page's top starts as tall as it will be", () => {
  const programs = { "skatelodge.programs.v1": JSON.stringify({ schema: 1, programs: [{ id: "p1" }] }) };
  assert.ok(roomOf(programs).includes("progs"));
  assert.ok(!roomOf({}).includes("progs"));
  assert.ok(!roomOf({ "skatelodge.programs.v1": "not JSON" }).includes("progs"), "something unreadable holds nothing");
  for (const page of ["music.html", "programs.html", "skill.html"]) {
    const html = read(page), at = html.indexOf('<script src="/js/home/room.js"></script>');
    assert.ok(at > 0 && at < html.indexOf('type="module"'), `${page} says it before it's drawn`);
  }
  assert.match(read("sessions.html"), /class="top rk-top rk-band rk-std" id="ss-top"/);
  for (const [css, rule] of [["sessions", ".ss-hero:empty"], ["skates", ".sh-chips:empty"], ["warmup", ".wu-n b:empty::before"], ["programs", '[data-room~="progs"]'], ["music", '[data-room~="progs"]'], ["practice", '[data-room~="pane"]']])
    assert.ok(read(`css/${css}.css`).includes(rule), `${css}: ${rule}`);
});

test("the list of skill cards doesn't show the stage first, and a card doesn't hide it", () => {
  assert.ok(roomOf({}, { pathname: "/skill", hash: "" }).includes("cards"));
  assert.ok(!roomOf({}, { pathname: "/skill", hash: "#id=pre-free-skate.waltz-jump" }).includes("cards"));
  assert.ok(!roomOf({}, { pathname: "/practice", hash: "" }).includes("cards"));
  assert.match(read("css/skill.css"), /:root\[data-room~="cards"\] #sk-show \{ display: none; \}/);
});

test("Practice lets go of the skill beside the plan, whatever happens to it", () => {
  const js = read("js/practice/room.js");
  assert.match(js, /letGo\(\["pane"\]\)/);
  assert.match(js, /setTimeout\(function \(\) \{ letGo\(\["in", "bell", "pane"\]\); \}, 10000\)/);
  assert.doesNotMatch(js.replace(/\/\*[\s\S]*?\*\//g, ""), /`/, "a plain script for old browsers too");
});

test("a first visit on a computer doesn't flash an empty Home, and Home shows by itself if the welcome never comes", () => {
  assert.ok(roomOf({}).includes("first"));
  assert.ok(!roomOf({ "skatelodge.firstday.v1": JSON.stringify({ seen: true }) }).includes("first"));
  assert.match(read("js/home.js"), /placed\("join", \.\.\.\(toSetup \? \[\] : \["first"\]\)\)/);
  assert.match(read("css/desktop.css"), /\[data-room~="first"\][^{]*\{ animation: wel-soon 2\.5s step-end; \}/);
});

test("Loading… stays until there is something to show", () => {
  const account = read("js/account.js"), passport = read("js/passport.js"), start = read("js/start.js"), team = read("js/team.js"), skill = read("js/skill.js");
  assert.match(account, /if \(on && SCREENS\.includes\(id\)\) \$\("loading"\)\.hidden = true;/);
  assert.match(account, /drawing\.then\(done, done\);/, "and never past the end of a drawing, even one that failed");
  assert.match(account, /if \(!sb\) \{\n  show\("loading", false\);/);
  const begin = passport.slice(passport.indexOf("async function start()"), passport.indexOf("function shut()"));
  assert.ok(begin.indexOf('$("loading").hidden = true') > begin.indexOf("await loadStamps(kept)"));
  assert.match(passport, /function shut\(\) \{\n  \$\("loading"\)\.hidden = true;/, "and it goes when there's nothing to show");
  assert.match(start, /begin\(\)\.then\(ready, ready\);/);
  assert.match(team, /if \(!r \|\| r\.error\) return \(\$\("loading"\)\.hidden = true\), explainNeed/);
  const every = skill.slice(skill.indexOf("async function every("), skill.indexOf("grid(all, at.level()"));
  assert.ok(every.indexOf('$("loading").hidden = true') > every.indexOf("await Promise.all"));
});

test("Loading… can be read on the dark pages", () => {
  assert.match(read("css/map.css"), /\.rm-page\[data-view="wait"\] #loading \{ color: rgba\(255, 255, 255, 0\.86\); \}/);
  assert.match(read("css/passport.css"), /\.pp-body\[data-view="wait"\] #loading \{[^}]*color: rgba\(255, 255, 255, 0\.86\); \}/);
});

test("the account's download is named with the day it is here, not in London", () => {
  assert.match(read("js/account.js"), /a\.download = `skate-lodge-account-\$\{todayISO\(\)\}\.json`/);
});

test("Reports asks for the counts only after the list has answered the owner", () => {
  const js = read("js/review.js"), load = js.slice(js.indexOf("async function load()"), js.indexOf("function card(a)"));
  assert.match(load, /const v = await gameCall\("review_reports"\), held = Array\.isArray\(v\?\.accounts\) \? await gameCall\("reported_message_counts"\)/);
});

test("the site's own rules name only what browsers know", () => {
  const rules = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")).headers.flatMap((h) => h.headers).filter((h) => h.key === "Permissions-Policy");
  assert.ok(rules.length);
  for (const r of rules) assert.deepEqual(r.value.split(", ").map((x) => x.split("=")[0]), ["camera", "geolocation", "microphone", "payment", "usb"]);
});
