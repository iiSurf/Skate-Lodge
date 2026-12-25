/* The punch card (practice/punch.js) and warm-up and cool-down (warmup/model.js): fixed shapes, cleaned on every read,
   warnings at 1 or 2 punches and within 7 days, a step timer worked out from the clock. Saved to the account (0040). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as K from "../public/js/practice/punch.js";
import * as W from "../public/js/warmup/model.js";

const src = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");
const sql = readFileSync(new URL("../supabase/migrations/0040_punch_warmup.sql", import.meta.url), "utf8");
const moves = readFileSync(new URL("../supabase/migrations/0071_warmup_moves.sql", import.meta.url), "utf8");
const card = { id: "c1", rink: "kent", kind: "punch", punches: 10, used: 0, until: "", bought: "2026-12-01", price: null };
const name = (id) => ({ kent: "Kent Valley" })[id] || "a rink no longer listed";

test("punch cards: only good shapes are kept, each once, within the limit", () => {
  const raw = { cards: [
    card,
    { ...card, id: "c1" },
    { ...card, id: "c2", used: 11 },
    { ...card, id: "c3", kind: "pass", until: "" },
    { ...card, id: "c4", rink: "<b>Kent</b>" },
    { ...card, id: "c5", price: 12.5 },
    { ...card, id: "c6", bought: "2026-02-30" },
    { ...card, id: undefined },
    { ...card, id: "c7", kind: "pass", punches: 10, used: 4, until: "2026-12-31", price: 9000, extra: "x" },
    "junk",
  ] };
  const c = K.cleanPunch(raw);
  assert.deepEqual(c.cards.map((x) => x.id), ["c1", "c7"]);
  assert.deepEqual(c.cards[1], { id: "c7", rink: "kent", kind: "pass", punches: 0, used: 0, until: "2026-12-31", bought: "2026-12-01", price: 9000 }, "a pass keeps no punches and no extra fields");
  const many = { cards: Array.from({ length: K.MAX_CARDS + 3 }, (_, i) => ({ ...card, id: `c${i}` })) };
  assert.equal(K.cleanPunch(many).cards.length, K.MAX_CARDS);
  assert.deepEqual(K.cleanPunch("garbage"), K.emptyPunch());
});

test("Used one and its undo never go past the card; a used-up card can't take a punch", () => {
  let d = K.addCard(K.emptyPunch(), { ...card, punches: 2 });
  d = K.punch(d, "c1");
  d = K.punch(d, "c1");
  d = K.punch(d, "c1");
  assert.equal(d.cards[0].used, 2);
  assert.equal(K.statusWords(d.cards[0], "2026-12-13"), "Used up.");
  assert.deepEqual(K.punchable(d, "kent", "2026-12-13"), []);
  d = K.punch(d, "c1", -1);
  assert.equal(d.cards[0].used, 1);
  assert.equal(K.punchable(d, "kent", "2026-12-13").length, 1);
  assert.equal(K.punchable(d, "sprinker", "2026-12-13").length, 0, "only at its own rink");
  assert.equal(K.punch(K.punch(d, "c1", -1), "c1", -1).cards[0].used, 0);
});

test("warnings: 1 or 2 punches left, or 7 days or fewer to the last day; nothing for a finished card", () => {
  const today = "2026-12-13";
  const d = K.cleanPunch({ cards: [
    { ...card, id: "a", used: 8 },
    { ...card, id: "b", used: 7 },
    { ...card, id: "c", kind: "pass", until: "2026-12-20" },
    { ...card, id: "d", kind: "pass", until: "2026-12-21" },
    { ...card, id: "e", kind: "pass", until: "2026-12-12" },
    { ...card, id: "f", used: 9, until: "2026-12-13" },
    { ...card, id: "g", used: 10 },
  ] });
  assert.deepEqual(K.warnings(d, today, name), [
    "Your punch card at Kent Valley has 2 punches left.",
    "Your pass at Kent Valley runs out in 7 days.",
    "Your punch card at Kent Valley has 1 punch left and runs out today.",
  ]);
  assert.equal(K.statusWords(d.cards.find((c) => c.id === "e"), today), "Ran out on December 12.");
  assert.equal(K.statusWords(d.cards.find((c) => c.id === "d"), today), "Good until December 21.");
  assert.equal(K.statusWords(d.cards.find((c) => c.id === "b"), today), "3 punches left of 10.");
  assert.equal(K.warnings(d, today, () => "a rink no longer listed")[0], "Your punch card at a rink no longer listed has 2 punches left.");
});

test("prices: typed as dollars, kept as whole cents, up to $10,000", () => {
  assert.equal(K.parsePrice(""), null);
  assert.equal(K.parsePrice("$120"), 12000);
  assert.equal(K.parsePrice("12.5"), 1250);
  assert.equal(K.parsePrice("1,000.00"), 100000);
  assert.equal(K.parsePrice("10000.01"), undefined);
  assert.equal(K.parsePrice("abc"), undefined);
  assert.equal(K.parsePrice("-5"), undefined);
  assert.equal(K.money(1250), "$12.50");
  assert.equal(K.punchCSV(K.addCard(K.emptyPunch(), { ...card, price: 12000, used: 2 }), name), "bought,rink,kind,punches,used,good until,price\n2026-12-01,Kent Valley,punch card,10,2,,$120.00\n");
});

test("the built-in routines are 5 to 8 minutes, from the list of moves, with seconds from the list", () => {
  assert.equal(W.BUILT_IN.filter((r) => r.kind === "warm").length, 3);
  assert.equal(W.BUILT_IN.filter((r) => r.kind === "cool").length, 2);
  for (const r of W.BUILT_IN) {
    assert.ok(W.totalSec(r) >= 300 && W.totalSec(r) <= 480, `${r.name}: ${W.totalSec(r)} s`);
    assert.ok(r.id.startsWith("b-"));
    for (const s of r.steps) assert.ok(W.move(s.move) && W.SECONDS.includes(s.sec), `${r.name}: ${s.move} ${s.sec}`);
  }
  /* The database knows the same moves, and nothing else. */
  const inSql = [...moves.match(/warmup_move_ok[\s\S]*?in \(([\s\S]*?)\);/)[1].matchAll(/'([a-z-]+)'/g)].map((m) => m[1]);
  assert.deepEqual(inSql, W.MOVES.map((m) => m[0]));
  assert.match(sql, /not in \('15', '20', '30', '45', '60', '90', '120'\)/);
  assert.deepEqual(W.SECONDS, [15, 20, 30, 45, 60, 90, 120]);
});

test("the National Dynamic Warm-Up: fifteen moves, counted ones wait for a tap and keep the time they took", () => {
  const r = W.BUILT_IN.find((x) => x.id === "b-warm-national");
  assert.equal(r.steps.length, 15);
  assert.equal(new Set(r.steps.map((s) => s.move)).size, 15);
  assert.equal(r.steps.filter(W.counted).length, 14, "only the jog is timed");
  assert.equal(W.howLong(r), "About 8 min");
  assert.equal(W.howLong(W.BUILT_IN.find((x) => x.id === "b-cool-quick")), "5 min");
  assert.equal(W.amount(r.steps[0]), "1 min");
  assert.equal(W.amount(r.steps[1]), "8 each way");
  let t = W.tick(W.startTimer(r, 0), 60000);
  assert.equal(t.i, 1);
  t = W.tick(t, 1000000);
  assert.equal(t.i, 1, "a counted move waits, however long it takes");
  assert.ok(!W.switchNow(t, 1000000));
  t = W.tick(W.startTimer(r, 0), 60000);
  t = W.next(t, 85000);
  assert.equal(t.i, 2);
  assert.equal(W.doneSec(t), 85, "a minute of jogging and 25 seconds of neck rolls");
  assert.equal(r.steps[1].sec, 45, "the routine itself doesn't change");
  t = W.back(t, 86000);
  assert.equal(t.i, 1);
  /* A skater's own routine has only seconds: a count from anywhere else is dropped. */
  const own = W.saveRoutine(W.emptyWarmup(), { id: "r1", name: "", kind: "warm", steps: [{ move: "grapevine", sec: 30, n: 10, of: "<b>" }] });
  assert.deepEqual(own.routines[0].steps, [{ move: "grapevine", sec: 30 }]);
});

test("a skater's own routine: fixed moves and seconds, the name cleaned and capped, never a built-in id", () => {
  const r = { id: "r1", name: "  Before\nfreestyle  " + "x".repeat(60), kind: "warm", steps: [{ move: "jog", sec: 60 }, { move: "backflip", sec: 30 }, { move: "calf", sec: 61 }, { move: "calf", sec: 30, how: "<b>" }] };
  const d = W.saveRoutine(W.emptyWarmup(), r);
  assert.equal(d.routines[0].name.length, W.MAX_NAME);
  assert.ok(d.routines[0].name.startsWith("Before freestyle x"));
  assert.equal(W.cleanName("a".repeat(39) + " b"), "a".repeat(39), "never a space at the end, which the database refuses");
  assert.deepEqual(d.routines[0].steps, [{ move: "jog", sec: 60 }, { move: "calf", sec: 30 }]);
  assert.deepEqual(W.saveRoutine(W.emptyWarmup(), { ...r, id: "b-warm-quick" }).routines, []);
  assert.deepEqual(W.saveRoutine(W.emptyWarmup(), { ...r, steps: [{ move: "nope", sec: 30 }] }).routines, [], "no moves, no routine");
  assert.equal(W.cleanWarmup({ routines: [{ ...r, steps: Array.from({ length: 25 }, () => ({ move: "jog", sec: 15 })) }] }).routines[0].steps.length, W.MAX_STEPS);
  assert.equal(W.routineName({ name: "", kind: "cool" }), "My cool down");
  /* Changing one keeps its place. */
  let e = W.saveRoutine(W.saveRoutine(d, { ...r, id: "r2", name: "Second" }), { ...d.routines[0], name: "Renamed" });
  assert.deepEqual(e.routines.map((x) => x.name), ["Renamed", "Second"]);
  e = W.removeRoutine(e, "r1");
  assert.deepEqual(e.routines.map((x) => x.id), ["r2"]);
});

test("finished routines: by day, cleaned, the last 7 days, and done today", () => {
  let d = W.emptyWarmup();
  d = W.markDone(d, { date: "2026-12-13", kind: "warm", routine: "b-warm-quick", sec: 300 });
  d = W.markDone(d, { date: "2026-12-06", kind: "cool", routine: "b-cool-quick", sec: 300 });
  d = W.markDone(d, { date: "2026-12-07", kind: "cool", routine: "b-cool-long", sec: 480 });
  d = W.markDone(d, { date: "2026-12-08", kind: "hot", routine: "x", sec: 10 });
  d = W.markDone(d, { date: "2026-12-08", kind: "warm", routine: "x", sec: 0 });
  assert.equal(d.done.length, 3);
  assert.deepEqual(W.recent(d, "2026-12-13").map((x) => x.date), ["2026-12-13", "2026-12-07"]);
  assert.ok(W.doneToday(d, "2026-12-13", "warm"));
  assert.ok(!W.doneToday(d, "2026-12-13", "cool"));
  assert.equal(W.length(330), "5 min 30 s");
  assert.equal(W.length(45), "45 s");
});

test("the step timer is worked out from the clock: pause, next, back, a locked phone, and Switch sides halfway", () => {
  const r = { kind: "warm", steps: [{ move: "march", sec: 60 }, { move: "leg-swing-front", sec: 30 }, { move: "squats", sec: 30 }] };
  let t = W.startTimer(r, 0);
  assert.equal(W.secLeft(t, 0), 60);
  t = W.tick(t, 59500);
  assert.equal(t.i, 0);
  assert.equal(W.secLeft(t, 59500), 1);
  /* The phone locked for 70 seconds: it carries on where the time says. */
  t = W.tick(t, 70000);
  assert.equal(t.i, 1);
  assert.equal(W.secLeft(t, 70000), 20);
  assert.ok(!W.switchNow(t, 70000), "not yet halfway");
  assert.ok(W.switchNow(t, 76000), "a one-sided move: switch sides halfway");
  assert.ok(!W.switchNow(W.tick(t, 95000), 95000), "squats are both sides at once");
  /* Paused: time stands still. */
  t = W.pause(W.startTimer(r, 0), 10000);
  assert.equal(W.secLeft(t, 500000), 50);
  t = W.resume(t, 500000);
  assert.equal(W.secLeft(t, 505000), 45);
  /* Next and back. */
  t = W.next(t, 505000);
  assert.equal(t.i, 1);
  assert.equal(W.secLeft(t, 505000), 30);
  t = W.back(t, 506000);
  assert.equal(t.i, 0, "back within 3 seconds of a move's start goes to the one before");
  t = W.back(W.tick(t, 520000), 520000);
  assert.equal(t.i, 0);
  assert.equal(W.secLeft(t, 520000), 60, "later than that, back starts this move again");
  t = W.tick(W.startTimer(r, 0), 200000);
  assert.ok(W.finished(t));
  assert.equal(W.doneSec(t), 120);
  assert.equal(W.doneSec(W.next(W.startTimer(r, 0), 1000)), 60, "a skipped move is counted as reached");
});

test("the pages: built with DOM calls, Reduce Motion stops the bar gliding, every change noted for the account", () => {
  const js = src("js/warmup.js") + src("js/practice/punchcard.js") + src("js/practice/punch.js") + src("js/warmup/model.js");
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(js));
  assert.ok(!/fetch\(/.test(src("js/practice/punch.js") + src("js/warmup/model.js")), "the models send nothing: the account sync does");
  const css = src("css/warmup.css");
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{ \.wu-bar i \{ transition:/, "the bar glides only when motion is allowed");
  assert.ok(!/animation/.test(css));
  assert.match(src("js/warmup.js"), /function save[\s\S]*?stamp\("warmup"\)[\s\S]*?syncSoon\(/);
  assert.match(src("js/practice/punchcard.js"), /function writePunch[\s\S]*?stamp\("punch"\)[\s\S]*?syncSoon/);
  assert.match(src("practice.html"), /<a href="\/warmup"><span class="jelly" data-c="warmup" data-pic="warmup" aria-hidden="true">/);
  assert.match(src("practice.html"), /<h2 id="h-punch">Punch cards and passes<\/h2>/);
  assert.match(src("js/practice.js"), /offerPunch\(\$\("punch-ask"\), session\.rink/);
  /* Home asks it inside the After skating sheet (2026-12-13), kept until Save, and not again on Home afterwards. */
  assert.match(src("js/home/after.js"), /punchChoice\(punchBox, placeIn\(place, other\)\)/);
  assert.ok(!/offerPunch/.test(src("js/home/skates.js")), "no second offer on Home after the sheet");
  assert.match(src("warmup.html"), /<input type="text" id="mk-name" maxlength="40"/);
  assert.equal((src("warmup.html").match(/<input type="text"/g) || []).length, 1, "the routine's name is the only typed text");
});
