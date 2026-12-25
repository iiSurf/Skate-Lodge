/* The weekly club challenge (0083; the owner's yes, 2026-12-25): which animal a week is for, and what its cards say. The counting
   itself is the database's (supabase/tests/club_challenge.sql). */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import * as toys from "../public/js/toy/list.js";
import * as ch from "../public/js/challenge/logic.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8"), SQL = read("supabase/migrations/0083_club_challenge.sql");
const week = { ok: true, today: "2027-01-08", week: "2027-01-04", usual: 17, goal: 3740, skaters: 14, points: 2316, won: false, giant: false, mine: { xp: 95, skated: true }, wins: [], open: [], missed: null };

test("the first week is the database's, a Monday, and every animal has its words and its two pictures", () => {
  assert.equal(SQL.match(/select date '(\d{4}-\d\d-\d\d)'/)[1], toys.FIRST);
  assert.equal(new Date(`${toys.FIRST}T00:00:00Z`).getUTCDay(), 1);
  assert.equal(new Set(toys.ORDER).size, toys.ORDER.length);
  for (const id of toys.ORDER) {
    assert.ok(toys.isToy(id) && toys.nameOfToy(id) && /^an? /.test(toys.aToy(id)) && toys.manyToys(id), id);
    for (const on of [false, true]) assert.ok(existsSync(new URL(`../public${toys.picOfToy(id, on)}`, import.meta.url)), toys.picOfToy(id, on));
  }
  assert.equal(toys.isToy("constructor"), false);
});

test("a new animal each Monday, round again after the last, and none for any other day", () => {
  toys.ORDER.forEach((id, i) => assert.equal(toys.toyOf(toys.weekAfter(toys.FIRST, i)), id));
  assert.equal(toys.toyOf(toys.weekAfter(toys.FIRST, toys.ORDER.length)), toys.ORDER[0]);
  for (const no of ["2026-12-21", "2026-12-29", "", null, undefined, "soon", "2026-12-28T00:00:00Z"]) assert.equal(toys.toyOf(no), null, String(no));
  assert.equal(toys.mondayOf("2027-01-03"), "2026-12-28");
  assert.equal(toys.mondayOf("2027-01-04"), "2027-01-04");
  assert.equal(toys.prizeOn("2026-12-25"), "teddy", "before the first week, the first one");
  assert.equal(toys.toyOf("2027-03-15"), toys.ORDER[11 % 9], "across the change of clocks");
});

test("the Wardrobe shows an animal once however often it was won, by its newest week", () => {
  const again = toys.weekAfter(toys.FIRST, toys.ORDER.length);
  assert.deepEqual(toys.oneEach([{ week: again }, { week: "2027-01-04" }, { week: toys.FIRST }, { week: "2026-12-29" }]), [{ week: again }, { week: "2027-01-04" }]);
  assert.deepEqual(toys.oneEach(null), []);
});

test("the numbers: never 100 before it's won, days left count today, and the boost's next step", () => {
  assert.equal(ch.percentOf(3739, 3740), 99);
  assert.equal(ch.percentOf(3740, 3740), 100);
  assert.equal(ch.percentOf(0, 3740), 0);
  assert.deepEqual(["2027-01-04", "2027-01-08", "2027-01-10", "2027-01-11"].map((d) => ch.daysLeft(d, "2027-01-04")), [7, 3, 1, 1]);
  assert.equal(ch.times(ch.boostOf(14, 17)), "×1.8");
  assert.deepEqual(ch.moreFor(14, 17), { n: 3, to: 2 });
  assert.deepEqual(ch.moreFor(0, 17), { n: 9, to: 1.5 });
  assert.equal(ch.moreFor(26, 17), null);
  for (let usual = 3; usual <= 60; usual++) for (let n = 0; n <= usual * 2; n++) {
    const m = ch.moreFor(n, usual);
    if (m) assert.ok(m.n > 0 && ch.boostOf(n + m.n, usual) >= m.to - 1e-9 && ch.boostOf(n + m.n - 1, usual) < m.to, `${n} of ${usual}`);
    else assert.equal(ch.boostOf(n, usual), ch.MOST);
  }
});

test("the page's most and its giant one are the database's", () => {
  assert.match(SQL, /p_xp::bigint \* 5 \/ 2/);
  assert.equal(ch.MOST, 5 / 2);
  assert.match(SQL, /pts >= 220 \* u then now\(\) end, case when pts >= 330 \* u then/);
  assert.equal(ch.GIANT, 330 / 220);
});

test("what the cards say", () => {
  const t = ch.tell(week);
  assert.deepEqual([t.at, t.toy, t.big, t.unit, t.title, t.bar, t.toGo, t.days, t.lit, t.all], ["on", "orca", "61", "%", "Win the orca", 61, 1424, 3, 14, 17]);
  const won = ch.tell({ ...week, won: true, points: 4200 });
  assert.deepEqual([won.at, won.big, won.title, won.toGo, won.bar], ["won", "Won!", "Now a giant one", 1410, 74]);
  assert.equal(ch.tell({ ...week, won: true, points: 5609 }).bar, 99);
  assert.equal(ch.tell({ ...week, won: true, giant: true, points: 5700 }).title, "It sits on your pond");
  assert.equal(ch.tell({ ...week, won: true, giant: true, mine: { xp: 0, skated: false } }).title, "Skate to get yours");
  assert.deepEqual([ch.tell({ ok: true, today: "2026-12-25", starts: "2026-12-28" }).big, ch.tell({ ok: true, today: "2026-12-27", starts: "2026-12-28" }).big, ch.tell({ ok: true, today: "2026-12-01", starts: "2026-12-28" }).big], ["Monday", "Tomorrow", "Dec 28"]);
  assert.equal(ch.tell({ ok: true, today: "2027-01-08", week: "2027-01-04", small: true }).at, "small");
  for (const no of [null, undefined, { ok: false }, { ...week, goal: 0 }, { ...week, usual: 0 }, { ...week, week: "2027-01-05" }]) assert.equal(ch.tell(no), null);
});

test("what's still to be shown: the toss, then the giant one, and a near miss only when nothing was won", () => {
  const missed = { week: "2026-12-28", skaters: 15, usual: 17, percent: 88 }, open = [{ week: "2026-12-28", giant: true, picked: false, skaters: 26 }];
  assert.deepEqual(ch.endsOf({ ...week, open }).map((e) => [e.kind, e.toy, e.skaters]), [["toss", "teddy", 26], ["giant", "teddy", 26]]);
  assert.deepEqual(ch.endsOf({ ...week, open: [{ ...open[0], picked: true }] }).map((e) => e.kind), ["giant"]);
  assert.deepEqual(ch.endsOf({ ...week, open, missed }).map((e) => e.kind), ["toss", "giant"]);
  assert.deepEqual(ch.endsOf({ ...week, missed }).map((e) => [e.kind, e.toy, e.percent, e.next]), [["miss", "teddy", 88, "orca"]]);
  assert.deepEqual([ch.endsOf(null), ch.endsOf({ ok: true, small: true, missed }), ch.endsOf(week)], [[], [], []]);
});

test("the giant one sits on the pond for friends too (the owner, 2026-12-25), and the club is counted by the clock, never on demand", () => {
  assert.match(SQL, /'giant', public\.giant_of\(other\)/);
  assert.match(read("public/js/pond.js"), /if \(toyOf\(r\.giant\)\) view\.giant\(toyOf\(r\.giant\)\)/);
  const fn = SQL.match(/create function public\.club_challenge\([\s\S]*?\n\$\$;/)[0];
  assert.match(fn, /if k\.club_id is null or k\.worked_at < now\(\) - interval '10 minutes' then/);
  assert.match(SQL, /n := greatest\(n, coalesce\(k\.skaters, 0\)\);/);
});

test("the challenge's screens put words on the page only as text, and keep to counts", () => {
  for (const f of ["card", "page", "ends", "show", "home", "club", "lanterns", "logic"]) {
    const js = read(`public/js/challenge/${f}.js`);
    assert.doesNotMatch(js, /insertAdjacentHTML|outerHTML|document\.write/, f);
    for (const m of js.matchAll(/innerHTML\s*=([^;]*)/g)) assert.doesNotMatch(m[1], /username|\br\.|name/i, f);
    assert.doesNotMatch(js, /username/, f);
  }
  /* The answer to the page: nothing in it is a list of people. */
  const fn = SQL.match(/create function public\.club_challenge\([\s\S]*?\n\$\$;/)[0];
  assert.doesNotMatch(fn.replace(/--.*/g, ""), /username|jsonb_agg\([^)]*user_id|display_name|'name'/);
});

test("the toss lands in a tumble, never in upright rows (the owner, 2026-12-25), and clear of the skater", () => {
  const src = read("public/js/challenge/show.js"), cut = src.slice(src.indexOf("const HEAPS"), src.indexOf("/* How high each one")), rnd = "const rnd = (i, k = 0) => { const x = Math.sin(i * 127.1 + k * 311.7 + 31.7) * 43758.5453; return x - Math.floor(x); };";
  const landings = new Function(`${rnd}\n${cut.replace("export function", "function")}\nreturn landings;`)();
  for (const wide of [false, true]) for (const many of [3, 9, 17, 28]) {
    const all = landings(many, wide);
    assert.equal(all.length, many);
    const up = all.filter(({ lie }) => Math.abs(lie[0]) < 0.4 && Math.abs(lie[2]) < 0.4);
    assert.ok(up.length <= Math.ceil(many / 6), `${up.length} of ${many} sit up`);
    for (const { x, z } of all) assert.ok(Math.abs(x) >= 0.5 || z <= 3.6, "one lands on the skater");
  }
});
