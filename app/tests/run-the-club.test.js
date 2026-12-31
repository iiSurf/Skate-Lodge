/* Run the club (design/run-the-club.jpg; 0103): answers that wait a moment so they can be taken back, what's on the list, the
   order of everyone, and how the goals are going. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const { holder, checks, toAnswer, without, WAIT, REST } = await import("../public/js/team/holding.js");
const { waitingCount, waitingShort } = await import("../public/js/team/asked.js");
const M = await import("../public/js/team/model.js");

/* A clock that is turned by hand. */
function clock() {
  let now = 0, n = 0;
  const all = new Map();
  return { later: (f, ms) => (all.set(++n, { f, at: now + ms }), n), drop: (id) => all.delete(id), go(ms) { now += ms; for (const [id, t] of [...all]) if (t.at <= now) all.delete(id), t.f(); }, size: () => all.size };
}
const soon = () => new Promise((r) => setImmediate(r));

test("an answer is sent after a moment, and never once it's taken back", async () => {
  const c = clock(), log = [], shown = [], h = holder({ ...c, changed: (a) => shown.push(a?.words ?? null) }), a = (x) => ({ words: x, send: async () => void log.push(`sent ${x}`), back: () => log.push(`back ${x}`) });
  h.hold(a("one"));
  c.go(WAIT - 1);
  await soon();
  assert.deepEqual(log, [], "not yet");
  assert.equal(h.undo(), true);
  c.go(WAIT * 5);
  await soon();
  assert.deepEqual(log, ["back one"], "taken back, so never sent");
  assert.equal(h.undo(), false, "there's nothing to take back twice");
  h.hold(a("two"));
  assert.ok(h.held() && h.busy());
  c.go(WAIT);
  assert.ok(!h.held() && h.busy(), "on its way: too late for Undo");
  assert.equal(h.undo(), false);
  await soon();
  assert.ok(!h.busy());
  assert.deepEqual(log, ["back one", "sent two"]);
  assert.deepEqual(shown, ["one", null, "two", null]);
});
test("the next answer sends the one before it, in order, each once, and one that fails doesn't stop the rest", async () => {
  const c = clock(), log = [], h = holder(c);
  let open;
  h.hold({ words: "1", send: () => new Promise((r) => (open = () => (log.push(1), r()))), back() {} });
  h.hold({ words: "2", send: async () => { log.push(2); throw new Error("no signal"); }, back() {} });
  h.hold({ words: "3", send: async () => void log.push(3), back() {} });
  await soon();
  assert.deepEqual(log, [], "2 waits for 1");
  open();
  await soon();
  assert.deepEqual(log, [1, 2]);
  await h.send();
  assert.deepEqual(log, [1, 2, 3], "leaving the page sends the last");
  c.go(WAIT * 3);
  await soon();
  assert.deepEqual(log, [1, 2, 3]);
  assert.equal(c.size(), 0);
});
test("a finger or the keyboard on the bar holds it there, and someone else signing in drops it", async () => {
  const c = clock(), log = [], h = holder(c), a = { words: "x", send: async () => void log.push("x"), back() {} };
  h.hold(a);
  h.pause(true);
  c.go(WAIT * 10);
  await soon();
  assert.deepEqual(log, []);
  h.pause(false);
  c.go(REST);
  await soon();
  assert.deepEqual(log, ["x"]);
  h.pause(false);
  assert.equal(c.size(), 0, "with nothing held, nothing is timed");
  h.hold(a);
  h.forget();
  c.go(WAIT * 2);
  await soon();
  assert.deepEqual(log, ["x"]);
});

test("what is said about a practice request is what the database said, and nothing before script 0103", () => {
  assert.deepEqual(checks({ how: "asked", ice: "yes", seen: true }), ["good", "Checked in, ice"]);
  assert.deepEqual(checks({ how: "asked", ice: "none", seen: false }), ["bad", "No check in, no ice"]);
  assert.deepEqual(checks({ how: "asked", ice: "yes", seen: false }), ["look", "No check in, ice"]);
  assert.deepEqual(checks({ how: "asked", ice: "unknown", seen: true }), ["look", "Checked in, ice times not known"]);
  assert.deepEqual(checks({ how: "here", ice: "none" }), ["bad", "No ice then"]);
  assert.equal(checks({ how: "asked", ice: "yes" }), null);
});
test("one tap is offered only where the database says it adds up, and never for your own", () => {
  const page = read("public/js/team/waiting.js");
  assert.match(page, /w\.times\.filter\(\(x\) => x\.adds && !x\.me\)/);
  assert.match(page, /if \(x\.me\) end = \[yours\(\)\];\s+else if \(x\.adds\)/);
  const sql = read("supabase/migrations/0103_run_the_club.sql");
  assert.match(sql, /public\.is_adult\(t\.user_id\)/, "never on its own for someone under 18");
  assert.match(sql, /revoke execute on function public\.practice_adds\(public\.practice_times\) from public, anon, authenticated;/);
});
test("the count is the same one Home has, without your own, and an answered one is gone from the list", () => {
  const w = { asks: [{ username: "a" }, { username: "b" }], times: [{ id: 1 }, { id: 2, me: true }], off: [{ id: 1 }], hours: { sent: [{ id: 7 }], fundraisers: [{ id: 3, n: 2 }] } };
  assert.equal(toAnswer(w), 7);
  assert.equal(waitingCount({ asking: 2, practice_waits: 2, to_approve: 3 }), 7);
  assert.equal(waitingShort({ asking: 2, practice_waits: 2, to_approve: 3 }), "2 to join, 5 to approve");
  assert.equal(waitingShort({ asking: null, practice_waits: 0, to_approve: 1 }), "1 to approve");
  const left = without(w, new Set(["ask:a", "time:1"]));
  assert.equal(toAnswer(left), 5);
  assert.deepEqual(left.off, [{ id: 1 }], "another kind with the same number stays");
  assert.equal(without({ ...w, asks: null }, new Set()).asks, null, "who asked to join is the president's");
});

test("the three parts each have an address, and the old one still opens", () => {
  for (const v of ["waiting", "people", "club"]) assert.equal(M.readPlace(`#c=4&v=${v}`).view, v);
  assert.match(read("public/js/team.js"), /running = later\(\(\) => import\("\.\/team\/waiting\.js"\), "runTheClub"\)[\s\S]*waiting: running, people: running, club: running/);
  for (const x of ["invite", "sign", "help"]) assert.ok(read("public/js/club.js").includes(`/^#${x}=([1-9]`), x);
});

const P = await import("../public/js/team/people.js"), W = await import("../public/js/team/winter.js");
test("everyone: the president, then titles, the team and the rest, and who still needs practice hours", () => {
  const members = [{ username: "zed", role: "skater", on_team: false }, { username: "ada", role: "skater", on_team: true }, { username: "bex", role: "skater", title: "Treasurer", on_team: true }, { username: "pam", role: "admin", on_team: false, me: true }, { username: "abe", role: "skater", on_team: true }];
  assert.deepEqual(P.inOrder(members).map((m) => m.username), ["pam", "bex", "abe", "ada", "zed"]);
  const all = P.everyone({ members }, { team: [{ username: "ada" }], others: [] });
  assert.deepEqual(P.needHours(all).map((m) => m.username).sort(), ["abe", "bex"]);
  /* Anyone else on the board isn't sent who is on the team with the names: the practice list says so for those without hours. */
  const seen = P.everyone({ members: members.map(({ on_team, ...m }) => m) }, { team: [{ username: "ada" }], others: [{ username: "abe", on_team: true }, { username: "zed", on_team: false }] });
  assert.deepEqual(P.needHours(seen).map((m) => m.username), ["abe"]);
  assert.equal(P.place(members[3], true), "You, president");
  assert.equal(P.place(members[2], true), "Treasurer");
  assert.equal(P.place(members[0], true), "Skates for fun");
  assert.equal(P.place(members[0], false), null, "not said to someone who isn't told who is on the team");
  assert.equal(P.place(members[1], true), null);
});
test("how the practice goal is going: on pace, and who is behind, the furthest first", () => {
  assert.equal(W.paceOf(null), null);
  const ended = W.paceOf({ quarter: { practice: 1200 }, team: [{ username: "a", started: true, state: { goal: 1200, done: 0, behind: 0 } }, { username: "b", started: true, state: { goal: 1200, done: 1200, behind: 0 } }] }, true);
  assert.deepEqual([ended.on, ended.behind.map((p) => p.username)], [1, ["a"]], "an ended quarter: short of the goal is short");
  assert.equal(W.paceOf({ quarter: { practice: null }, team: [] }), null);
  const p = W.paceOf({ quarter: { practice: 1200 }, team: [{ username: "a", started: true, state: { behind: 30 } }, { username: "b", started: true, state: { behind: 90 } }, { username: "c", started: true, state: { behind: 0 } }, { username: "d", started: false, state: { behind: 0 } }] });
  assert.equal(p.on, 1);
  assert.deepEqual(p.behind.map((x) => x.username), ["b", "a"]);
  assert.equal(p.of, 4);
});

test("time off: the days it starts with, and what it says when the days can't be asked for", async () => {
  const { offDays, offNo } = await import("../public/js/team/practice/mine.js"), q = { starts: "2027-01-04", ends: "2027-03-19" };
  assert.deepEqual(offDays("2026-12-30", null), ["2026-12-30", "2027-01-05"]);
  assert.deepEqual(offDays("2026-12-30", q), ["2027-01-04", "2027-01-10"], "before the quarter: its first week");
  assert.deepEqual(offDays("2027-03-17", q), ["2027-03-17", "2027-03-19"], "never past its end");
  assert.match(offNo("2027-01-05", "2027-01-04", "2027-01-04", q), /can't come before/);
  assert.match(offNo("2026-11-01", "2026-11-02", "2026-12-30", q), /too long ago/);
  assert.equal(offNo("2026-12-30", "2027-01-05", "2026-12-30", q), "Pick days from Jan 4 to Mar 19, while this goal runs.");
  assert.match(offNo("2026-12-30", "2027-01-05", "2026-12-30", null), /^No practice goal is set/);
});
