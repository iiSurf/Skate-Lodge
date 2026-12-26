/* The sweep of 2026-12-25: Practice, Sessions, Warm up, My skates and the journal left open overnight, the week counted the
   same everywhere, sessions changed after a sharpening, and what a sync tells the page. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as S from "../public/js/skates/model.js";
import * as W from "../public/js/warmup/model.js";
import * as M from "../public/js/sessions/model.js";
import * as R from "../public/js/account/records.js";
import * as P from "../public/js/program/plan.js";
import { cleanLog, firstSavedAt } from "../public/js/practice/log.js";
import { sessionFromRows, sessionRow } from "../public/js/account/sync.js";
import { sessionFor } from "../public/js/journal/model.js";
import { weekKey } from "../public/js/util.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
/* A part of a page's own code, from one line to another, run with stand-ins for what's around it. */
const part = (path, from, to) => {
  const src = read(path), a = src.indexOf(from), b = src.indexOf(to, a);
  assert.ok(a >= 0 && b > a, `${path}: ${from}`);
  return src.slice(a, b);
};

/* ---------- practice-2 and practice-6: off the ice ---------- */

function office() {
  const code = part("public/js/practice.js", "function ofDays() {", 'document.addEventListener("visibilitychange"') + part("public/js/practice.js", '$("of-save").addEventListener', "async function showChallenges()");
  const t = { now: "2026-12-27T21:00:00", saved: [], week: [], kind: "stretching" }, nodes = {}, heard = {};
  const $ = (id) => (nodes[id] ||= { children: [], value: "", textContent: "", replaceChildren(...x) { this.children = x; }, addEventListener: (n, f) => (heard[`${id} ${n}`] = f), querySelector: () => ({ dataset: { k: t.kind } }) });
  class Day extends Date { constructor(...a) { super(...(a.length ? a : [t.now])); } }
  class Option { constructor(text, value) { Object.assign(this, { text, value }); } }
  const answer = async () => (t.week.length > 1 ? t.week.shift() : t.week[0]);
  new Function("$", "Date", "Option", "gameCall", "myProgress", "showProgress", "showChallenges", "weekKey", code)($, Day, Option, async (_, a) => (t.saved.push(a.p_day), { ok: true }), answer, answer, () => {}, weekKey);
  $("of-min").value = "20";
  return { t, day: $("of-day"), msg: $("of-msg"), open: () => heard["of-day focus"](), pick: (v) => (($("of-day").value = v), heard["of-day change"]()), save: () => heard["of-save click"]() };
}

test("practice-2: off the ice left open overnight saves to today, and a day the skater chose stays theirs", async () => {
  let o = office();
  assert.equal(o.day.value, "2026-12-27");
  o.t.now = "2026-12-28T09:00:00";
  await o.save();
  assert.deepEqual(o.t.saved, ["2026-12-28"], "the page's own Today moved on");

  o = office();
  o.pick("2026-12-26");
  o.t.now = "2026-12-28T09:00:00";
  o.open();
  assert.equal(o.day.value, "2026-12-26", "chosen, and still offered");
  o.t.now = "2026-12-29T09:00:00";
  o.open(); // as the page does by itself each minute
  await o.save();
  assert.deepEqual(o.t.saved, [], "chosen, and gone from the list: said once, not saved to another day");
  assert.match(o.msg.textContent, /day has changed/);
  await o.save();
  assert.deepEqual(o.t.saved, ["2026-12-29"]);

  o = office();
  o.pick("2026-12-26");
  await o.save();
  o.t.now = "2026-12-28T09:00:00";
  o.open();
  assert.equal(o.day.value, "2026-12-28", "once saved, the next one is for today again");
});

test("practice-6: it says an entry counts only when the ring's own count went up", async () => {
  const wk = (off_ice, start = "2026-12-21") => ({ week: { start, sessions: 2, off_ice }, last_week: { start: "2026-12-14", sessions: 1, off_ice: 0 } });
  const says = async (week, kind = "stretching") => {
    const o = office();
    Object.assign(o.t, { week, kind });
    await o.save();
    return o.msg.textContent;
  };
  assert.equal(await says([wk(0), wk(1)]), "Saved. It counts toward your goal ring.");
  assert.equal(await says([wk(1), wk(1)]), "Saved. One off ice entry a day counts toward your ring.");
  assert.equal(await says([wk(0), wk(1)], "rest"), "Rest day saved. It counts toward your goal ring.");
  assert.equal(await says([wk(0), wk(0)], "rest"), "Rest day saved.");
  assert.equal(await says([{ error: true }, true]), "Saved.", "nothing more when it can't be told");
  /* An entry for last week is looked for in last week. */
  assert.equal(await says([{ week: { start: "2026-12-28", sessions: 0, off_ice: 0 }, last_week: { start: "2026-12-21", sessions: 2, off_ice: 0 } }, { week: { start: "2026-12-28", sessions: 0, off_ice: 0 }, last_week: { start: "2026-12-21", sessions: 2, off_ice: 1 } }]), "Saved. It counts toward your goal ring.");
});

/* ---------- practice-1, practice-3, practice-4, jump-7: a new day, and one count of the week ---------- */

test("practice-1: with no signal on the new day the ring stays as it was and is asked for again", async () => {
  const src = part("public/js/practice.js", "onNewDay(async () => {", "/* A first in the practice log");
  let fn = null, asked = 0;
  const run = (p, more) => {
    new Function("onNewDay", "showProgress", "showChallenges", "$", src)((f) => (fn = f), async (keep) => (assert.equal(keep, true), p), async () => ((asked++), more), () => ({ hidden: false }));
    return fn();
  };
  assert.equal(await run({ error: true }), false);
  assert.equal(await run(null), false);
  assert.equal(asked, 0);
  assert.equal(await run({ total: 1 }, false), false, "the challenges didn't come: asked again");
  assert.notEqual(await run({ total: 1 }), false);
  assert.notEqual(await run(true), false, "signed out: nothing to ask again for");
  assert.match(read("public/js/practice.js"), /if \(keep && \(!p \|\| p\.error\)\) return p;\n\s+wideWeek\(p\);/);
});

test("practice-3: Sessions counts the week as Home and Practice do, and never last week's off ice work", () => {
  const code = part("public/js/sessions.js", "function weekWords(count) {", "/* The time on the ice, a bar");
  const words = (count, week, day = "2026-12-25") => new Function("state", "M", "today", `${code}; return weekWords(${count});`)({ goal: 3, week }, M, () => day);
  const w = { start: "2026-12-21", sessions: 2, off_ice: 1 };
  assert.equal(words(2, w), "3 of 3 this week, 1 off the ice");
  assert.equal(words(2, { ...w, off_ice: 0 }), "2 of 3 this week");
  assert.equal(words(2, null), "2 of 3 this week", "signed out");
  assert.equal(words(0, w, "2026-12-28"), "0 of 3 this week", "a new week, before the account has answered");
});

test("practice-4, jump-7: Sessions, Warm up and My skates are told of a new day, and Sessions waits for an open sheet", () => {
  assert.match(read("public/js/sessions.js"), /onNewDay\(\(\) => \(document\.querySelector\("dialog\[open\]"\) \? false : redraw\(\)\)\);/);
  assert.match(read("public/js/warmup.js"), /onNewDay\(\(\) => drawPick\(\)\);/);
  assert.match(read("public/js/skates.js"), /onNewDay\(\(\) => draw\(\)\);/);
});

/* ---------- jump-2: what a sync tells the page ---------- */

test("jump-2: run-throughs from another device and a program deleted there count as changes here, and nothing else does", () => {
  const prog = (id, more = {}) => P.cleanProgram({ id, name: id, kind: "free", lengthSec: 100, path: [[10, 10], [50, 40]], elements: [], moments: [], updated: "2026-12-06T09:00:00Z", acct: "u1", runs: [["2026-12-20", 1, 0, 0]], ...more });
  const fresh = [prog("a"), prog("b")], seen = new Map(fresh.map((p) => [p.id, Date.parse(p.updated)]));
  const merge = (more) => R.mergePrograms({ fresh, seen, user: "u1", ...more });
  assert.equal(merge({}).down, 0);
  assert.equal(merge({ runs: new Map([["a", [["2026-12-20", 1, 0, 0]]]]) }).down, 0, "the same runs change nothing");
  const more = merge({ runs: new Map([["a", [["2026-12-20", 1, 0, 0], ["2026-12-25", 2, 1, 0]]]]) });
  assert.equal(more.down, 1);
  assert.equal(more.list.find((p) => p.id === "a").runs.length, 2);
  const gone = merge({ drop: ["b"] });
  assert.equal(gone.down, 1);
  assert.deepEqual(gone.list.map((p) => p.id), ["a"]);
  assert.equal(merge({ pulled: [prog("a", { updated: "2026-12-07T09:00:00Z", runs: [["2026-12-25", 1, 0, 0]] })] }).down, 1, "one program is one change");
});

/* ---------- jump-6: the warm up's pause ---------- */

test("jump-6: a pause isn't carried onto a counted move, and stays on a timed one", () => {
  const r = { steps: [{ move: "jog", sec: 60 }, { move: "jacks", sec: 30, n: 10, of: "times" }, { move: "arm-circles", sec: 30 }, { move: "lunges", sec: 30 }] };
  let t = W.next(W.pause(W.startTimer(r, 0), 10000), 15000);
  assert.equal(t.paused, false);
  t = W.next(t, 45000);
  assert.equal(t.steps[1].sec, 30, "the time it really took");
  t = W.next(W.pause(t, 46000), 47000);
  assert.deepEqual([t.i, t.paused], [3, true], "from one timed move to the next, a pause stays");
  assert.equal(W.back({ ...t, i: 2 }, 47000).paused, false, "back onto a counted one");
  const last = W.next(t, 48000);
  assert.ok(W.finished(last));
  /* One kept on the phone paused on a counted move, from before this. */
  const kept = W.carryOn({ steps: r.steps, i: 1, spent: 0, since: 0, paused: true }, 5000);
  assert.deepEqual([kept.paused, kept.since], [false, 5000]);
  assert.equal(W.carryOn({ steps: r.steps, i: 0, spent: 9, since: 0, paused: true }, 5000).paused, true);
});

/* ---------- ice-4, ice-5, ice-7: skates ---------- */

const pair = { id: "p1", kind: "classic", blades: "Glacier", limitMin: 1200, since: { day: "2026-12-01", at: "2026-12-01T18:00:00.000Z" }, startMin: 0, alerted: "", remindAt: 0 };
const session = (more) => cleanLog({ schema: 1, sessions: [{ id: "a", date: "2026-12-14", minutes: 120, skates: "p1", savedAt: "2026-12-15T02:00:00.000Z", ...more }] }).sessions[0];

test("ice-4: a typed session changed after a sharpening that day stays on the blades it was skated on", () => {
  const skates = S.cleanSkates({ schema: 1, current: "p1", pairs: [pair], sharpenings: [{ id: "s", pairId: "p1", at: "2026-12-15T03:00:00.000Z", day: "2026-12-14", min: 120 }] });
  const min = (s) => S.bladeMinutes(skates, skates.pairs[0], [s]);
  const typed = session();
  assert.equal("firstSaved" in typed, false, "nothing kept for one never changed");
  const edited = session({ savedAt: "2026-12-15T04:00:00.000Z", firstSaved: firstSavedAt(typed) });
  assert.equal(edited.firstSaved, "2026-12-15T02:00:00.000Z");
  assert.equal(min(edited), 0);
  assert.equal(min(session({ savedAt: "2026-12-16T04:00:00.000Z", firstSaved: firstSavedAt(edited) })), 0, "changed twice");
  assert.equal(min(session({ savedAt: "2026-12-15T04:00:00.000Z" })), 120, "typed after the sharpening");
  assert.equal("firstSaved" in session({ firstSaved: "2026-12-20T00:00:00.000Z" }), false, "never later than when it was saved");
  assert.equal("firstSaved" in session({ firstSaved: "soon" }), false);
  /* From the account: when it first had it, if that was before the last change. Never sent there. */
  const row = { id: "a", date: "2026-12-14", minutes: 120, note: "", saved_at: "2026-12-15T04:00:00+00:00", first_synced_at: "2026-12-15T02:01:00+00:00", skates_id: "p1" };
  assert.equal(min(session(sessionFromRows(row, []))), 0);
  assert.equal("firstSaved" in session(sessionFromRows({ ...row, first_synced_at: "2026-12-18T02:01:00+00:00" }, [])), false);
  assert.doesNotMatch(JSON.stringify(Object.keys(sessionRow(edited))), /first/i);
  /* Every place that saves a session again carries it. */
  for (const f of ["public/js/practice.js", "public/js/sessions.js", "public/js/account/sync.js"]) assert.match(read(f), /firstSaved: /, f);
});

test("ice-4: an earlier session changed later isn't that day's last one", () => {
  const morning = session({ id: "m", savedAt: "2026-12-15T05:00:00.000Z", firstSaved: "2026-12-14T17:00:00.000Z" }), evening = session({ id: "e" });
  assert.deepEqual(M.newestFirst([morning, evening]).map((s) => s.id), ["e", "m"]);
  assert.equal(sessionFor([morning, evening], "2026-12-14", Date.parse("2026-12-15T05:30:00.000Z")), "e");
});

test("ice-5: a sharpening limit raised after the alert brings the alert again at the new limit", () => {
  const skates = S.cleanSkates({ schema: 1, current: "p1", pairs: [pair] });
  const at = (sk, min) => S.shouldAlert(sk.pairs[0], min, S.bladeCut(sk, sk.pairs[0]));
  const seen = S.alertSeen(skates, "p1", { later: true, min: 1200 });
  assert.equal(at(seen, 1200), false);
  const raised = S.editPair(seen, "p1", { limitMin: 1800 }, 1200);
  assert.deepEqual([at(raised, 1500), at(raised, 1800)], [false, true]);
  assert.equal(raised.pairs[0].remindAt, 0);
  assert.equal(at(S.editPair(S.alertSeen(skates, "p1"), "p1", { blades: "Comet" }, 1200), 1250), false, "another change leaves the alert seen");
  assert.equal(at(S.editPair(S.alertSeen(skates, "p1"), "p1", { limitMin: 900 }, 1200), 1250), false, "still over the new limit: seen already");
});

test("ice-7: the blades' name is part of what My skates looks at before drawing its number again", () => {
  assert.match(read("public/js/skates.js"), /const is = JSON\.stringify\(\[bladeWords\(p\), /);
});
