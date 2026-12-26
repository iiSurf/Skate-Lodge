/* What the review of the sixth sweep's fixes found (2026-12-25): the pages' part. The database's is in supabase/tests/sweep_six.sql. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanLog } from "../public/js/practice/log.js";
import { planStep, sessionFromRows } from "../public/js/account/sync.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const part = (path, from, to) => {
  const src = read(path), a = src.indexOf(from), b = src.indexOf(to, a);
  assert.ok(a >= 0 && b > a, `${path}: ${from}`);
  return src.slice(a, b);
};

test("fixing a morning session's note doesn't make it the day's last one", () => {
  const s = (id, savedAt, more = {}) => ({ id, date: "2026-12-20", minutes: 60, note: "", savedAt, rink: null, entries: [], ...more });
  const log = cleanLog({ schema: 1, sessions: [s("pm", "2026-12-21T02:00:00.000Z"), s("am", "2026-12-21T05:00:00.000Z", { firstSaved: "2026-12-20T17:00:00.000Z" })] });
  assert.deepEqual(log.sessions.map((x) => x.id), ["am", "pm"]);
});

test("another device goes by when a session was first saved, not when it first reached the account; before 0085 by the latter", () => {
  const row = { id: "x", date: "2026-12-20", minutes: 90, note: "", saved_at: "2026-12-21T03:00:00Z", first_synced_at: "2026-12-21T02:00:00Z" };
  assert.equal(sessionFromRows({ ...row, first_saved_at: "2026-12-20T20:00:00Z" }, []).firstSaved, "2026-12-20T20:00:00Z");
  assert.equal(sessionFromRows(row, []).firstSaved, "2026-12-21T02:00:00Z");
});

test("the journal's boxes aren't drawn again at midnight with words in them, whichever day the page is for, and a box that is keeps its place", () => {
  const code = part("public/js/journal.js", "onNewDay(async", "async function start()");
  assert.match(code, /if \(words && state\.view === "write" && !state\.el\) \{\s*nameWrite\(\);[\s\S]*?return;/);
  assert.match(code, /setSelectionRange\?\.\(\.\.\.caret\)/);
});

test("a friend's page and the list behind it say the same", () => {
  assert.match(part("public/js/friends.js", "async function stillOn()", "setInterval(again"), /if \(d\?\.friends && !d\.error\) data = d;/);
});

test("Home: last week's count isn't this week's while there's no signal, and Back asks about chats again", () => {
  const start = part("public/js/home.js", "async function start(", "let askedAt");
  assert.ok(start.indexOf("facts.week = null") > 0 && start.indexOf("facts.week = null") < start.indexOf("drawnDay = day;"));
  assert.match(start, /askClub\(fresh\)/);
  assert.match(part("public/js/home.js", 'addEventListener("pageshow"', "onlyFor("), /start\(\{ fresh: true \}\)/);
  assert.match(read("public/js/home/club.js"), /askOnce\("chats", \(\) => gameCall\("my_chats"\), fresh \? \{ ms: 0 \} : \{\}\)/);
});

test("the Club page asks for the challenge again on a new day, and never over an open sheet", () => {
  assert.match(part("public/js/club.js", "onNewDay(() => {", "placeInTime(Date.now()).day"), /whenClear\(\)\.then\(\(\) => current === id && challengeOf\(id\)\)/);
});

test("a run from another device waits for a half typed moment in Programs, but not for a program that's gone", () => {
  const code = part("public/js/programs.js", "function midway()", "/* Left open overnight");
  const boxes = { "mom-at": { value: "0:45" }, "mom-text": { value: "" } }, state = { cur: "p1", list: [{ id: "p1" }], playing: false }, timers = [], did = [];
  const draw = new Function("$", "state", "document", "main", "setTimeout", "clearTimeout", "readHash", "render", `let holding = false; ${code}; return Object.assign(drawWhenClear, { hold: (on) => (holding = on) });`)(
    (id) => boxes[id], state, { activeElement: null, querySelector: () => null }, { contains: () => false }, (f) => timers.push(f), () => {}, () => did.push("read"), () => did.push("draw"));
  draw();
  assert.deepEqual(did, [], "not while something is typed");
  boxes["mom-at"].value = "";
  draw.hold(true);
  timers.pop()();
  assert.deepEqual(did, [], "nor while a finger is moving something");
  draw.hold(false);
  timers.pop()();
  assert.deepEqual(did, ["read", "draw"]);
  boxes["mom-at"].value = "0:45";
  state.list = [];
  draw();
  assert.equal(did.length, 4, "nothing left to type into");
});

test("on the narrowest phones a page's title, a club's name, a rink's name and a line's words aren't cut in two", () => {
  const narrow = (file, width, rule) => assert.match(read(`public/css/${file}`), new RegExp(`@media \\(max-width: ${width}px\\) \\{\\s*[^@]*${rule}`), file);
  narrow("frame.css", 350, "\\.top h1 \\{ font-size: 1\\.5rem");
  narrow("frame.css", 350, "\\.lk-ln > \\.lk-pill \\{ padding-inline: 11px");
  narrow("practice.css", 350, "\\.pl-dots i \\{ width: 10px");
  narrow("passport.css", 350, ":is\\(\\.pp-tile, \\.pp-gaps\\) b \\{[^}]*font-size: 0\\.8rem");
  narrow("club.css", "374\\.98", "\\.cl-top\\.is-club \\.top-words \\{ grid-area: 2 / 2");
});

test("a coach's name taken out of the plan in the account (0086) leaves the phone's copy too, and a change made here isn't lost", () => {
  const item = (more = {}) => ({ skillId: "basic-1.march", target: null, cues: ["Knees"], ...more });
  const plan = (...items) => cleanLog({ schema: 1, plan: { bookedMin: 60, items } }).plan, at = "2026-12-25T20:00:00.000Z";
  const here = plan(item({ coach: "old_coach" })), row = { booked_min: 60, items: [item()], updated_at: at }, known = { plan: JSON.stringify(here), planAt: at, planWas: null };
  const step = planStep({ here, row, at, known });
  assert.equal(step.act, "pull");
  assert.equal(step.plan.items[0].coach, undefined);
  assert.deepEqual(step.plan.items[0].cues, ["Knees"]);
  assert.equal(planStep({ here: step.plan, row, at: step.at, known: { plan: JSON.stringify(step.plan), planAt: at, planWas: null } }).act, "none", "and then it rests");
  const changed = plan(item({ coach: "old_coach" }), { skillId: "basic-1.dip", target: null });
  const push = planStep({ here: changed, row, at: "2026-12-25T21:00:00.000Z", known });
  assert.equal(push.act, "push");
  assert.equal(push.plan.items.length, 2);
});
