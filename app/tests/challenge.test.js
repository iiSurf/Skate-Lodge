/* The weekly club challenge (0083; the owner's yes, 2026-12-25): which animal a week is for, and what its cards say. The counting
   itself is the database's (supabase/tests/club_challenge.sql). */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import * as toys from "../public/js/toy/list.js";
import * as ch from "../public/js/challenge/logic.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8"), SQL = read("supabase/migrations/0083_club_challenge.sql"), START = read("supabase/migrations/0098_challenge_january.sql");
const week = { ok: true, today: "2027-01-22", week: "2027-01-18", usual: 17, goal: 3740, skaters: 14, points: 2316, won: false, giant: false, mine: { xp: 95, skated: true }, wins: [], open: [], missed: null };

test("the first week is the database's, a Monday, and every animal has its words and its two pictures", () => {
  assert.equal(START.match(/select date '(\d{4}-\d\d-\d\d)'/)[1], toys.FIRST);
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
  for (const no of ["2026-12-28", "2027-01-04", "2027-01-12", "", null, undefined, "soon", "2027-01-11T00:00:00Z"]) assert.equal(toys.toyOf(no), null, String(no));
  assert.equal(toys.mondayOf("2027-01-03"), "2026-12-28");
  assert.equal(toys.mondayOf("2027-01-04"), "2027-01-04");
  assert.equal(toys.prizeOn("2026-12-28"), "teddy", "before the first week, the first one");
  assert.equal(toys.toyOf("2027-03-15"), toys.ORDER[9 % 9], "across the change of clocks");
});

test("the Wardrobe shows an animal once however often it was won, by its newest week", () => {
  const again = toys.weekAfter(toys.FIRST, toys.ORDER.length);
  assert.deepEqual(toys.oneEach([{ week: again }, { week: "2027-01-18" }, { week: toys.FIRST }, { week: "2027-01-12" }]), [{ week: again }, { week: "2027-01-18" }]);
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
  assert.deepEqual((({ at, big, title }) => [at, big, title])(ch.tell({ ok: true, today: "2026-12-28", starts: toys.FIRST })), ["soon", "Jan 11", "Win the teddy bear"], "what Club says until then");
  assert.equal(ch.tell({ ok: true, today: "2026-12-27", starts: "2026-12-28" }).toy, "teddy", "a database still on the old start, with these pages");
  assert.equal(ch.tell({ ...week, today: "2026-12-29", week: "2026-12-28" }), null, "and one that already began: nothing, rather than a week that won't count");
  assert.equal(ch.tell({ ok: true, today: "2027-01-15", week: "2027-01-11", small: true }).at, "small");
  for (const no of [null, undefined, { ok: false }, { ...week, goal: 0 }, { ...week, usual: 0 }, { ...week, week: "2027-01-19" }]) assert.equal(ch.tell(no), null);
});

test("what's still to be shown: the toss, then the giant one, and a near miss only when nothing was won", () => {
  const missed = { week: "2027-01-11", skaters: 15, usual: 17, percent: 88 }, open = [{ week: "2027-01-11", giant: true, picked: false, skaters: 26 }];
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

/* The sweep of 2026-12-25: what it found in the pages, each so it stays fixed. */
const js = (p) => read(`public/js/${p}`);
test("a near miss never comes in a week that's already won, and what was won still shows in a club gone small", () => {
  const missed = { week: "2027-01-11", percent: 88 }, open = [{ week: "2027-01-11", giant: false, skaters: 4, picked: false }];
  assert.deepEqual(ch.endsOf({ ...week, won: true, missed }), []);
  assert.deepEqual(ch.endsOf({ ok: true, small: true, open }).map((e) => [e.kind, e.toy]), [["toss", "teddy"]]);
  assert.match(js("challenge/home.js"), /a\.hidden = !t \|\| \(t\.at === "small" && !won\)/);
  assert.match(js("challenge/ends.js"), /!\(Date\.now\(\) - won < 432e5 && ends\[0\]\.kind === "miss"\)/, "nor straight after the toss");
});

test("the week's and the season's sheet wait for the toy toss, and count as seen only once shown", async () => {
  const listeners = [], open = { addEventListener: (_, f) => listeners.push(f) }, had = globalThis.document;
  let on = open;
  globalThis.document = { querySelector: () => on };
  try {
    const { whenClear } = await import("../public/js/util.js");
    let clear = false;
    const done = whenClear().then(() => (clear = true));
    await new Promise((r) => setTimeout(r, 5));
    assert.equal(clear, false);
    on = null;
    listeners[0]();
    await done;
    assert.equal(clear, true);
  } finally {
    globalThis.document = had;
  }
  for (const [f, key, show] of [["season/weekopen.js", "W.WEEK_SEEN_KEY", "game/weeksheet.js"], ["season/open.js", "Z.SEEN_KEY", "game/seasonsheet.js"]]) {
    const s = js(f);
    assert.match(s, /first: first && \(async \(\) => \(await whenClear\(\), first\(\)\)\)/, f);
    assert.match(js(show), /await ensureStyles\(\);\n {2}await first\?\.\(\);[^\n]*\n(?: {2}const [^\n]*\n)* {2}return new Promise/, "and nothing is waited for between that and opening");
    assert.ok(s.includes(`() => storage.setItem(${key}`), f);
  }
});

test("the Wardrobe: choosing an animal never keeps a locked set, and a list that didn't load says so", () => {
  const s = js("wardrobe.js");
  assert.match(s, /toy: week, set: locked\(now\.set\) \? saved\.set : now\.set/);
  assert.ok(s.indexOf("if (toysFailed)") < s.indexOf("if (!toys.length)"));
  assert.match(s, /toysFailed = !theirs\?\.ok/);
});

test("Home: what was picked up isn't offered again from what the tab kept, a page left open asks again, and two clubs both count", () => {
  const s = js("home/club.js");
  assert.ok(s.indexOf("keep({ ...old, x: null })") < s.indexOf("await challenge(clubs, { ms: 0 })"));
  assert.match(s, /all\.find\(\(x\) => waits\(x\.r\)\) \|\| all\.find\(\(x\) => x\.r\?\.ok && !x\.r\.small\)/);
  assert.match(s, /if \(!first\) \{[\s\S]{0,300}sessionStorage\.removeItem\(KEPT\)[\s\S]{0,120}return noChallenge\(\)/);
  assert.match(js("home.js"), /Date\.now\(\) - clubAt > 600000 \|\| clubDay !== todayIn\(ZONE\)/);
  assert.match(js("challenge/club.js"), /Date\.now\(\) - askedAt > 600000/);
});

test("a picture drawn without its animal isn't kept, and giant ones stay clear of friends' stickers", () => {
  assert.match(js("skill/booth.js"), /outfit\.toy && !toy\) blob\.plain = true/);
  assert.match(js("skill/pictures.js"), /const store = blob\.plain \? null : await open\(\)/);
  assert.match(js("skill/pictures.js"), /if \(!blob\.plain\) await store\?\.put/);
  assert.match(js("pond.js"), /document\.body\.dataset\.giant = "on"/);
  assert.match(read("public/css/pond.css"), /\[data-giant\] \.pn \.pd-st10/);
});

test("Pixel and Night Ice keep their own darker card, and a phone on its side gets the wide scene", () => {
  const css = read("public/css/challenge.css");
  for (const t of ["pixel", "nightice"]) assert.ok(css.includes(`:root[data-theme="${t}"]:not([data-theme="aurora"]) { --ch-b`), t);
  assert.match(css, /\(orientation: landscape\) and \(max-height: 500px\)/);
  assert.match(js("challenge/ends.js"), /\(orientation: landscape\) and \(max-height: 500px\)/);
});

test("on a friend's pond the two buddies stand side by side, never inside each other (the simulator, 2026-12-25)", () => {
  const s = js("pond/figures.js"), size = +/near \? (0\.\d+) : 0\.62/.exec(s)[1], x = +/near \? side \* (0\.\d+)/.exec(s)[1];
  assert.ok(x >= 0.5 * size, "room for one a whole unit wide, as the narwhal is"); // most are 0.35 to 0.5 each way
});

test("turning the phone before the scene is ready never lets the old one near the new one's canvas, and what's shown leaves Home's copy (the review, 2026-12-25)", () => {
  const s = js("challenge/ends.js");
  assert.match(s, /const mine = \+\+tries, on = canvas, late =/);
  assert.match(s, /late\(\) \? null : m\.stage\(on,/);
  assert.equal(s.match(/gameCall\("challenge_seen"/g).length, 1, "always through seen()");
  assert.ok(js("home/club.js").includes('KEPT = "skatelodge.homeclub.v1"') && s.includes('"skatelodge.homeclub.v1", JSON.stringify({ ...k, x: null })'));
  assert.match(js("club.js"), /none: \(\) => at === "challenge"/);
});

test("the owner's look before launch only reads, and never an email, an age or anybody's words (2026-12-27)", () => {
  const sql = read("supabase/checks/before_launch.sql").replace(/--.*$/gm, "");
  assert.equal(sql.match(/;/g).length, 1, "one question");
  assert.match(sql, /^\s*select /);
  assert.doesNotMatch(sql, /\b(insert|update|delete|drop|alter|create|truncate|grant|do|email|age_band|body|note|words|details|skater_name)\b/i);
  for (const t of ["profiles", "clubs", "chats", "club_dates", "club_fundraisers", "club_orders", "shop_suggestions", "shop_reports", "shared_sessions", "session_changes", "crowd_days", "session_reports"]) assert.match(sql, new RegExp(`public\\.${t}\\b`), t);
  assert.match(sql, /not h\.main and not h\.locked/, "a locked channel is never named");
});
