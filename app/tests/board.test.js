/* The executive board (0091; design/our-board-2.jpg, title-menu.jpg and title-spots.jpg, the owner's yes 2026-12-26): where
   everyone stands, a new year's board, the title menu, my own card, and the gold bar on Home. The real page code on the
   made-up browser of tests/sweep2-23-harness.mjs. Every name is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { readFileSync } from "node:fs";
import { HOOKS, STUBS, PUBLIC, El, makeDocument, makeWindow, buttonNamed } from "./sweep2-23-harness.mjs";
import { SEATS, POSITIONS, OTHER, NO_TITLE, YEARS, picOf, titleOf, yearsOf, seatOf, openSeats, stepsOf, draftOf, seat, listOf } from "../public/js/team/seats.js";

register("data:text/javascript," + encodeURIComponent(HOOKS), import.meta.url, { data: {
  ...STUBS, auto: STUBS.auto.replace("async () => ({ ok: true })", "async (what, args) => (globalThis.__called?.push([what, args]), globalThis.__answers?.[what]?.(args) ?? null)"),
} });
El.prototype.querySelectorAll ||= () => [];
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const P = (username, title, more = {}) => ({ username, title, ...more });
const BOARD = [P("pres", null, { president: true }), P("ops", "VP of Operations"), P("ada", "Co-Fundraiser", { purchaser: true }), P("bo", "Co-Fundraiser", { purchaser: false }), P("tre", "Treasurer"), P("in", "VP of Internal Affairs")];
const names = (l) => l.map((p) => p?.username || (p?.open ? `open ${p.title}` : null));

test("the president stands in the middle with a vice president on each side, and both Co-Fundraisers share a step", () => {
  const s = stepsOf(BOARD);
  assert.deepEqual(names(s.top), ["in", "pres", "ops"]);
  assert.deepEqual(names(s.below), ["tre", "ada", "bo"]);
  assert.equal(s.mid, true, "a phone puts the Treasurer between the two");
  assert.equal(stepsOf(BOARD.filter((p) => p.username !== "bo")).mid, false);
  assert.deepEqual(names(stepsOf([]).top), [null, null, null], "an empty club draws nothing and never throws");
  const extra = stepsOf([...BOARD, P("cos", "Costume Lead"), P("none", null), P("vp", "Vice President of Fun")]);
  assert.deepEqual(names(extra.below), ["tre", "ada", "bo", "cos", "vp", "none"], "a title of their own comes after the positions, no title last");
  assert.equal(extra.below.length + extra.top.filter(Boolean).length, 9, "nobody is left out, whatever their title");
});

test("open places are the ones nobody has, two of them for Co-Fundraiser", () => {
  assert.deepEqual(openSeats(BOARD).map((o) => o.title), ["Social Media Chair", "Activities Chair", "Recreational Team Chair"]);
  assert.equal(openSeats([]).length, 8);
  assert.equal(openSeats([P("ada", "Co-Fundraiser")]).filter((o) => o.title === "Co-Fundraiser").length, 1);
  assert.equal(openSeats([1, 2, 3].map((n) => P(`f${n}`, "Co-Fundraiser"))).filter((o) => o.title === "Co-Fundraiser").length, 0, "three of them is fine");
});

test("a new board starts from this one: every place, extra titles kept, one place each", () => {
  const rows = draftOf([...BOARD, P("cos", "Costume Lead")]);
  assert.equal(rows.length, 10);
  assert.deepEqual([rows[0].president, rows[0].who], [true, "pres"]);
  assert.deepEqual(rows.at(-1), { title: "Costume Lead", who: "cos", purchaser: false, extra: true });
  const at = rows.findIndex((r) => r.title === "Treasurer"), moved = seat(rows, at, "ada");
  assert.equal(moved[at].who, "ada");
  assert.equal(moved.filter((r) => r.who === "ada").length, 1, "they leave their old place");
  assert.equal(moved[at].purchaser, false, "a Treasurer's usual jobs, not a Co-Fundraiser's");
  const fund = rows.findIndex((r) => r.who === "bo");
  assert.equal(seat(rows, fund, "new_one")[fund].purchaser, true, "someone new there gets the orders");
  assert.equal(seat(rows, fund, "bo")[fund].purchaser, false, "someone who stays keeps the jobs they have");
  assert.equal(seat(rows, fund, null)[fund].who, null);
  const boss = seat(rows, 0, "tre"), list = listOf(boss);
  assert.deepEqual(list[0], { username: "tre", president: true });
  assert.equal(list.filter((x) => x.username === "tre").length, 1);
  assert.ok(list.every((x) => x.username) && list.every((x) => x.president || typeof x.purchaser === "boolean"));
  assert.ok(!list.some((x) => x.username === "pres"), "the old president is only on it if picked for a place");
});

test("words and pictures: each position its own, the year from its first half, and the database's six years", () => {
  assert.equal(new Set(SEATS.map(([, pic]) => pic)).size, SEATS.length);
  assert.deepEqual([titleOf({ president: true, title: "Treasurer" }), titleOf({ title: null }), titleOf({ title: "Fun" })], ["President", "Executive board", "Fun"]);
  assert.deepEqual([picOf({ president: true }), picOf({ title: "Treasurer" }), picOf({ title: "Fun" })], ["star", "skill", "heart"]);
  assert.deepEqual([yearsOf(2026), yearsOf(null)], ["2026 to 2027", null]);
  const sql = read("supabase/migrations/0091_board_and_photos.sql");
  assert.ok(sql.includes(`(${YEARS.map(([k]) => `'${k}'`).join(", ")})`), "the page and the database know the same years");
  assert.deepEqual([OTHER, NO_TITLE], [SEATS.length + 1, SEATS.length + 2]);
});

/* ---------- the screens ---------- */

const M = await import("../public/js/team/model.js");
let loads = 0;
const fresh = (path) => import(new URL(`${path}?b=${++loads}`, PUBLIC).href);
function screen(answers, at, held = {}) {
  makeWindow({ pathname: "/team" });
  makeDocument();
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
  globalThis.__answers = answers;
  globalThis.__called = [];
  const t = {
    at: { club: 1, id: null, month: null, who: null, ...at }, club: 1, name: "Edge Club", held: { mine: null, names: new Map(), photos: null, ...held }, went: null, drawn: null, left: false, saved: [],
    who: (u, other = u) => t.held.names.get(u) || other, small: (...x) => x.filter(Boolean).join(" · "), full: (u) => u, first: (n) => String(n).split(" ")[0], head: () => new El("span"), today: () => "2026-12-26", say() {},
    away: () => (t.left = true), redraw: async () => null, fresh: async () => null, href: (v, i = null, m = null, who = null) => M.placeOf({ club: 1, view: v, id: i, month: m, who }), link: () => new El("a"),
    call: async (what, args) => answers[what]?.(args) ?? null, save: async (_b, _m, what, args) => (t.saved.push([what, args]), { ok: true }), go: (...a) => (t.went = a), draw: (o) => (t.drawn = o),
  };
  return t;
}
const mine = (more) => ({ ok: true, club: "Edge Club", president: false, year: 2026, years: [2026], people: [{ ...P("me", "Treasurer"), me: true, seat_year: 2026, year: null, kind: null, words: null, ask: true, ...more }] });
const all = (n, found = []) => (n && (found.push(n), (n.children || []).forEach((c) => all(c, found))), found);
const formOf = (t) => t.drawn.left.flatMap((n) => all(n)).find((n) => n.tagName === "FORM");
const submit = async (f) => { for (const fn of f.listeners?.submit || []) await fn({ preventDefault() {} }); };

test("my card: a year nobody picked is never saved as Freshman", async () => {
  const { yearSlider } = await fresh("js/team/board.js");
  makeWindow({ pathname: "/team" });
  makeDocument();
  const told = [], s = yearSlider(undefined, (n) => told.push(n));
  assert.match(s.allText, /Pick one/);
  assert.equal(told.length, 0);
  const js = read("public/js/team/board.js");
  assert.match(js, /if \(year < 0\) year = null;/);
  assert.match(js, /yearSlider\(year === null && p\.ask \? undefined : year/);
  assert.match(yearSlider(null, () => {}).allText, /No year/);
  assert.match(yearSlider(5, () => {}).allText, /PhD/);
});

test("someone not on the board has no card to fill in, and only the president makes a new board or gives a place", async () => {
  const b = await fresh("js/team/board.js");
  const none = screen({ club_board: () => ({ ...mine(), people: [P("pres", null, { president: true })] }) }, { view: "board-card" });
  await b.boardCard(none);
  assert.equal(none.left, true);
  const roster = (role) => ({ ok: true, role, members: [{ ...P("me", null), me: true, role }, P("al", null, { role: "skater" })] });
  for (const role of ["skater", "coach"]) {
    const t = screen({ club_board: () => mine(), club_roster: () => roster(role) }, { view: "new-board" });
    await b.newBoard(t);
    assert.deepEqual([t.left, t.drawn], [true, null], role);
    const s = screen({ club_roster: () => roster(role) }, { view: "seat", id: 3 });
    await b.seatFor(s);
    assert.deepEqual([s.left, s.drawn], [true, null], role);
  }
  const odd = screen({ club_roster: () => roster("admin") }, { view: "seat", id: 99 });
  await b.seatFor(odd);
  assert.equal(odd.left, true, "no such place");
});

test("picking a position switches on the board's jobs and its own; the one they have changes nothing", async () => {
  const { jobsFor, placeNow } = await fresh("js/team/title.js");
  const m = P("al", null, { board: false, purchaser: false, can_lock: false, on_team: true });
  const fund = SEATS.findIndex(([t]) => t === "Co-Fundraiser") + 1, tre = SEATS.findIndex(([t]) => t === "Treasurer") + 1;
  assert.deepEqual(jobsFor(m, fund), { board: true, purchaser: true, can_lock: true, on_team: true });
  assert.deepEqual(jobsFor(m, tre), { board: true, purchaser: false, can_lock: true, on_team: true });
  for (const n of [OTHER, NO_TITLE, null]) assert.deepEqual(jobsFor(m, n), { board: false, purchaser: false, can_lock: false, on_team: true }, `a title alone is only words (${n})`);
  const has = P("bo", "Co-Fundraiser", { board: true, purchaser: false, can_lock: false, on_team: false });
  assert.equal(jobsFor(has, fund).purchaser, false, "a job the president took away stays away");
  assert.deepEqual([placeNow(m), placeNow(has), placeNow(P("x", "Costume Lead"))], [null, fund, OTHER]);
});

test("the title menu is the president's: anyone else, someone who left, and my own name go back", async () => {
  const { titleMenu } = await fresh("js/team/title.js");
  const members = [{ ...P("me", null), me: true, role: "admin" }, P("al", null, { role: "skater", board: false, purchaser: false, on_team: false, can_lock: false })];
  for (const [role, who] of [["skater", "al"], ["coach", "al"], ["admin", "gone"], ["admin", "me"], ["admin", null]]) {
    const t = screen({ club_roster: () => ({ ok: true, role, members }) }, { view: "title", who });
    await titleMenu(t);
    assert.deepEqual([t.left, t.drawn], [true, null], `${role} ${who}`);
  }
  const t = screen({ club_roster: () => ({ ok: true, role: "admin", members }) }, { view: "title", who: "al" });
  await titleMenu(t);
  const tiles = t.drawn.left.flatMap((n) => all(n)).filter((n) => String(n.className).includes("bd-tile") && n.tagName === "BUTTON");
  assert.equal(tiles.length, SEATS.length + 1, "each position, and a title of their own");
});

/* A made-up database with one member in it: what is saved is there the next time it's asked for. fails: calls that don't go through. */
function club(al, fails = {}) {
  const did = (what, run) => (a) => (fails[what] ? { ok: false } : (run(a), { ok: true }));
  return { club_roster: () => ({ ok: true, role: "admin", members: [{ ...al }] }),
    set_title: did("set_title", (a) => Object.assign(al, { title: a.p_title || null, can_lock: a.p_can_lock })), set_jobs: did("set_jobs", (a) => Object.assign(al, { board: a.p_board, purchaser: a.p_purchaser, on_team: a.p_team })) };
}
const press = (t, re) => t.drawn.left.map((n) => buttonNamed(n, re)).find(Boolean).click();
const calls = () => globalThis.__called.map(([w]) => w).filter((w) => w !== "club_roster");

test("a title that saves and jobs that don't: trying again sends only the jobs", async () => {
  const { titleMenu } = await fresh("js/team/title.js");
  for (const from of [null, "Treasurer"]) {
    const fails = { set_jobs: true }, al = P("al", from, { role: "skater", board: Boolean(from), purchaser: false, on_team: false, can_lock: false }), n = SEATS.findIndex(([t]) => t === "Co-Fundraiser") + 1;
    const t = screen(club(al, fails), { view: "title", who: "al", id: n });
    await titleMenu(t);
    await press(t, /^Make al Co-Fundraiser$/);
    assert.equal(t.went, null);
    fails.set_jobs = false;
    await press(t, /^(Save|Make al Co-Fundraiser)$/);
    assert.deepEqual(calls(), ["set_title", "set_jobs", "set_jobs"]);
    assert.deepEqual([al.title, al.board, al.purchaser], ["Co-Fundraiser", true, true], `from ${from}: they have every job that was shown`);
    assert.deepEqual(t.went.slice(0, 1), ["board"]);
  }
});

const nodes = (t) => t.drawn.left.flatMap((n) => all(n));
const tileOf = (t, title) => nodes(t).find((n) => n.tagName === "BUTTON" && n.dataset?.k == SEATS.findIndex(([x]) => x === title) + 1);
const words = (t) => nodes(t).find((n) => n.tagName === "INPUT" && n.type === "text");
const jobsOf = (t) => nodes(t).filter((n) => n.type === "checkbox").map((n) => Number(n.checked)).join(""); // Fundraisers, orders, locked channels, team
const flip = (t, i) => {
  const box = nodes(t).filter((n) => n.type === "checkbox")[i];
  box.checked = !box.checked;
  return box.dispatch("change");
};
/* The title menu, drawn; again: the same page once the window is wide or narrow; ways: "lost" is saved but never answered. */
async function menu(al, ways = {}) {
  const { titleMenu } = await fresh("js/team/title.js"), answers = club(al), set = answers.set_title, jobs = answers.set_jobs, hold = {};
  answers.set_title = (a) => (ways.title === "lost" ? (set(a), null) : ways.title === "wait" ? new Promise((ok) => (hold.end = (lost) => ok(lost ? null : set(a)))) : set(a));
  answers.set_jobs = (a) => (ways.jobs === "no" ? null : jobs(a));
  const draw = async (wide, id = null, turned = false, say = () => {}) => {
    const before = globalThis.__called, t = screen(answers, { view: "title", who: "al", id });
    if (turned) globalThis.__called = before;
    globalThis.history = { replaceState() {} };
    globalThis.matchMedia = () => ({ matches: wide, addEventListener() {} });
    t.turned = turned;
    t.say = say;
    await titleMenu(t);
    return t;
  };
  return { draw, hold };
}
const member = (title, jobs = {}) => P("al", title, { role: "skater", board: false, purchaser: false, on_team: false, can_lock: false, ...jobs });

test("turning a tablet never takes a title away, and keeps one typed over their own", async () => {
  for (const turns of [[false, true], [true, false, true]]) {
    const al = member("Treasurer", { board: true }), { draw } = await menu(al);
    let t = await draw(turns[0]);
    for (const wide of turns.slice(1)) t = await draw(wide, null, true);
    flip(t, 1);
    await press(t, /^Save$/);
    assert.deepEqual([al.title, al.purchaser], ["Treasurer", true], String(turns));
  }
  const own = await menu(member("Costume Lead")), a = await own.draw(true);
  words(a).value = "Music Lead";
  await words(a).dispatch("input");
  assert.equal(words(await own.draw(false, null, true)).value, "Music Lead");
  assert.equal(words(await own.draw(true, null, true)).value, "Music Lead");
});

test("a title saved but never answered: trying again gives every job that was shown", async () => {
  const ways = { title: "lost" }, al = member("Treasurer", { board: true, can_lock: true }), { draw } = await menu(al, ways), t = await draw(true);
  await tileOf(t, "Co-Fundraiser").click();
  assert.equal(jobsOf(t), "1110");
  await press(t, /^Make al Co-Fundraiser$/);
  assert.equal(t.went, null);
  ways.title = null;
  await press(t, /^(Save|Make al Co-Fundraiser)$/);
  assert.deepEqual([al.title, al.board, al.purchaser, al.can_lock], ["Co-Fundraiser", true, true, true]);
});

test("after a save that fails, another place has its own jobs, taking the title away gives none, and a newer title stays", async () => {
  const ways = { jobs: "no" }, one = member(null), a = await menu(one, ways), t = await a.draw(true);
  flip(t, 3);
  await press(t, /^Save$/);
  await tileOf(t, "Treasurer").click();
  assert.equal(jobsOf(t), "1011", "Treasurer's two, and the switch changed by hand");
  const two = member("Costume Lead"), b = await menu(two, ways), u = await b.draw(true);
  await tileOf(u, "Treasurer").click();
  await press(u, /^Make al Treasurer$/);
  ways.jobs = null;
  await press(u, /^Take the title away$/);
  assert.deepEqual([two.title, two.board], [null, false]);
  ways.jobs = "no";
  const three = member(null), c = await menu(three, ways), v = await c.draw(true);
  await tileOf(v, "Co-Fundraiser").click();
  await press(v, /^Make al Co-Fundraiser$/);
  three.title = "Activities Chair"; // on another device
  ways.jobs = null;
  await press(v, /^(Save|Make al .*)$/);
  assert.deepEqual([three.title, three.purchaser], ["Activities Chair", true]);
});

test("a tablet turned while a title is on its way still hears how it ended", async () => {
  for (const lost of [false, true]) {
    const al = member(null), { draw, hold } = await menu(al, { title: "wait" }), t = await draw(true);
    await tileOf(t, "Treasurer").click();
    const going = press(t, /^Make al Treasurer$/);
    await new Promise((ok) => setTimeout(ok, 5));
    const next = draw(false, 3, true);
    await new Promise((ok) => setTimeout(ok, 5));
    hold.end(lost);
    await going;
    const u = await next;
    if (lost) assert.ok(nodes(u).some((n) => n.textContent === "That didn't go through. Try again in a minute."));
    else assert.deepEqual([u.went[0], u.went[2]], ["board", "al is Treasurer."]);
  }
});

test("a save that went through unheard is this page's own: a changed mind changes it back", async () => {
  const ways = { title: "lost" }, al = member("Treasurer", { board: true, can_lock: true }), { draw } = await menu(al, ways), t = await draw(true);
  await tileOf(t, "Co-Fundraiser").click();
  await press(t, /^Make al Co-Fundraiser$/);
  await tileOf(t, "Treasurer").click();
  ways.title = null;
  await press(t, /^(Save|Make al Treasurer)$/);
  assert.equal(al.title, "Treasurer");
  const two = member(null), b = await menu(two, ways), u = await b.draw(true);
  ways.title = "lost";
  await tileOf(u, "Treasurer").click();
  await press(u, /^Make al Treasurer$/);
  nodes(u).find((n) => n.tagName === "BUTTON" && n.dataset?.k == OTHER).click();
  words(u).value = "Music Lead";
  await words(u).dispatch("input");
  const saw = jobsOf(u);
  ways.title = null;
  await press(u, /^Make al Music Lead$/);
  assert.deepEqual([two.title, [two.board, two.purchaser, two.can_lock, two.on_team].map(Number).join("")], ["Music Lead", saw]);
});

test("a new visit starts afresh even when the tablet turns while it loads, and a failed take away is said on the tiles too", async () => {
  const al = member("Treasurer", { board: true }), { draw } = await menu(al), t = await draw(true);
  flip(t, 0);
  assert.equal(jobsOf(t), "0000");
  const visit = draw(true), turned = await draw(true, null, true); // the turn comes before the visit has loaded
  await visit;
  assert.equal(jobsOf(turned), "1000");
  const two = member("Treasurer"), b = await menu(two, { title: "wait" }), u = await b.draw(true), said = [];
  const going = press(u, /^Take the title away$/);
  await new Promise((ok) => setTimeout(ok, 5));
  const next = b.draw(false, null, true, (x) => said.push(x));
  await new Promise((ok) => setTimeout(ok, 5));
  b.hold.end(true);
  await Promise.all([going, next]);
  assert.deepEqual(said, ["That didn't go through. Try again in a minute."]);
});

test("while the page is drawn again after a turn, the old one can't save: its end would never be said", async () => {
  const al = member(null), { draw } = await menu(al), t = await draw(true);
  await tileOf(t, "Treasurer").click();
  const next = draw(false, 3, true);
  await press(t, /^Make al Treasurer$/);
  assert.equal(al.title, null);
  await press(await next, /^Make al Treasurer$/);
  assert.equal(al.title, "Treasurer");
});

test("everything rests while a save is on its way: a second tile tapped meanwhile gives none of its jobs", async () => {
  const { titleMenu } = await fresh("js/team/title.js");
  const al = P("al", null, { role: "skater", board: false, purchaser: false, on_team: false, can_lock: false }), t = screen(club(al), { view: "title", who: "al" });
  globalThis.matchMedia = () => ({ matches: true, addEventListener() {} });
  await titleMenu(t);
  globalThis.history ||= { replaceState() {} };
  const tile = (k) => t.drawn.left.flatMap((n) => all(n)).find((n) => n.tagName === "BUTTON" && n.dataset?.k == k);
  const fund = SEATS.findIndex(([x]) => x === "Co-Fundraiser") + 1, tre = SEATS.findIndex(([x]) => x === "Treasurer") + 1;
  tile(tre).click();
  const going = press(t, /^Make al Treasurer$/);
  tile(fund).click();
  await going;
  assert.deepEqual([al.title, al.board, al.purchaser], ["Treasurer", true, false]);
});

test("what is saved is what was changed here, over what another device saved meanwhile", async () => {
  const { wanted } = await fresh("js/team/title.js"), none = { board: false, purchaser: false, can_lock: false, on_team: false }, tre = SEATS.findIndex(([t]) => t === "Treasurer") + 1;
  const base = P("al", null, none), now = P("al", "Costume Lead", { board: true, purchaser: true, can_lock: false, on_team: false });
  const one = wanted({ base, now, title: "", n: NO_TITLE, asIs: true, hand: { can_lock: true } });
  assert.deepEqual([one.title, one.jobs], ["Costume Lead", { board: true, purchaser: true, can_lock: true, on_team: false }], "a switch changed here, over the rest of what was given there");
  assert.equal(wanted({ base, now, title: "Treasurer", n: tre, asIs: false, hand: {} }).title, "Treasurer", "a title picked here wins");
  assert.deepEqual(wanted({ base: now, now, title: "Costume Lead", n: OTHER, asIs: true, hand: { board: false }, away: true }), { title: null, moved: false, jobs: { board: false, purchaser: true, can_lock: false, on_team: false } }, "and so does taking it away");
  const old = P("al", "Treasurer", none), moved = wanted({ base: old, now: P("al", "Activities Chair", none), title: "Treasurer", n: tre, asIs: false, hand: {} });
  assert.deepEqual([moved.title, moved.moved, moved.jobs.board], ["Activities Chair", true, false], "an old title on this page gives nobody anything");
});

test("a new board: a leftover title fills an empty place and is never one more row, and whoever loses it is named", () => {
  const spare = [P("al", "Treasurer", { role: "skater", board: false }), P("cy", "Social Media Chair", { role: "skater", board: false })], rows = draftOf(BOARD, spare);
  assert.equal(rows.find((r) => r.title === "Treasurer").who, "tre");
  assert.equal(rows.find((r) => r.title === "Social Media Chair").who, "cy");
  assert.equal(rows.length, 9);
  const sql = read("supabase/migrations/0091_board_and_photos.sql");
  assert.ok(sql.includes(`array[${SEATS.map(([t]) => `'${t}'`).join(", ")}]`), "the database knows the same places");
});

test("a position whose board job is off can be given it back, and only their jobs shows them as they are", async () => {
  const { jobsFor } = await fresh("js/team/title.js"), n = SEATS.findIndex(([t]) => t === "Treasurer") + 1;
  const off = P("al", "Treasurer", { board: false, purchaser: false, can_lock: false, on_team: false });
  assert.equal(jobsFor(off, n).board, true);
  assert.equal(jobsFor(off, n, true).board, false);
  const members = [P("al", "Treasurer", { role: "skater", board: false }), P("bo", null, { role: "skater" })], b = await fresh("js/team/board.js");
  const s = screen({ club_roster: () => ({ ok: true, role: "admin", members }) }, { view: "seat", id: n });
  s.who = (u) => u;
  await b.seatFor(s);
  assert.match(s.drawn.left.map((x) => x.allText).join(" "), /al[\s\S]*bo/, "the one with the title can be picked for its place");
  assert.equal(draftOf(BOARD.filter((p) => p.title !== "Treasurer"), members).find((r) => r.title === "Treasurer").who, "al", "and a new board starts with them in it");
});

test("only their jobs never takes away a title given since", async () => {
  const { titleMenu } = await fresh("js/team/title.js");
  const members = [P("al", "Activities Chair", { role: "skater", board: true, purchaser: false, on_team: false, can_lock: true })];
  const t = screen({ club_roster: () => ({ ok: true, role: "admin", members }), set_title: () => ({ ok: true }), set_jobs: () => ({ ok: true }) }, { view: "title", who: "al", id: NO_TITLE });
  await titleMenu(t);
  await t.drawn.left.map((n) => buttonNamed(n, /^Save$/)).find(Boolean).click();
  assert.deepEqual(globalThis.__called.map(([w]) => w), ["club_roster"], "nothing was changed, so nothing is sent");
});

test("a title taken away while the jobs didn't save: Save never gives it back", async () => {
  const { titleMenu } = await fresh("js/team/title.js");
  let works = false;
  const al = P("al", "Treasurer", { role: "skater", board: true, purchaser: false, on_team: false, can_lock: true });
  const t = screen({ club_roster: () => ({ ok: true, role: "admin", members: [{ ...al }] }), set_title: ({ p_title, p_can_lock }) => ((al.title = p_title || null), (al.can_lock = p_can_lock), { ok: true }), set_jobs: () => ({ ok: works }) }, { view: "title", who: "al", id: 3 });
  await titleMenu(t);
  const box = t.drawn.left.flatMap((n) => all(n)).find((n) => n.tagName === "INPUT" && n.type === "checkbox");
  box.checked = false;
  for (const fn of box.listeners.change) fn({ target: box });
  await t.drawn.left.map((n) => buttonNamed(n, /^Take the title away$/)).find(Boolean).click();
  assert.equal(al.title, null);
  works = true;
  await t.drawn.left.map((n) => buttonNamed(n, /^Save$/)).find(Boolean).click();
  assert.equal(al.title, null);
  assert.deepEqual(globalThis.__called.map(([w]) => w), ["club_roster", "set_title", "set_jobs", "club_roster", "set_jobs"]);
});

test("a new board that is refused says who it was, and can't be called back once it's on its way", () => {
  const js = read("public/js/team/board.js");
  assert.match(js, /t\.why === "who"\) no\.textContent = `\$\{t\.who\(t\.whom\)\} can't be given a place/);
  assert.match(js, /cancel\.disabled = true;[^\n]*\n\s*s\.hold\(true\);\n\s*const ok = await t\.save\(yes, no, "start_board"/);
  assert.match(read("public/js/messages/el.js"), /addEventListener\("cancel", \(e\) => held && e\.preventDefault\(\)\)/);
  assert.match(read("public/js/team.js"), /\[t\.why, t\.whom\] = \[r\?\.why \|\| null, r\?\.username \|\| null\]/);
  for (const why of ["word", "year", "long"]) assert.notEqual(M.no(why), M.no("no such reason"), why);
});

/* ---------- Home ---------- */

test("the gold bar on Home: the first club that says I'm on its board, and nothing before the database can say", () => {
  const clubs = [{ id: 1 }, { id: 2 }, { id: 3 }], seat2 = { president: false, title: "Treasurer", year: 2026 };
  assert.deepEqual(seatOf(clubs, [{ ok: true, seat: null }, { ok: true, seat: seat2 }, { ok: true, seat: { president: true } }]), { ...seat2, club: 2 });
  for (const lives of [[], [null, null, null], [{ ok: true }], [{ ok: false, seat: seat2 }]]) assert.equal(seatOf(clubs, lives), null);
  assert.equal(seatOf([], []), null);
});
test("the gold bar sits between the picture and the cards, holds its place only for someone who had one, and is cleared with the account", () => {
  const html = read("public/home.html"), js = read("public/js/home/club.js"), room = read("public/js/home/room.js"), clear = read("public/js/account/clear.js");
  assert.ok(html.indexOf('id="hm-flip"') < html.indexOf('id="hm-seat"') && html.indexOf('id="hm-seat"') < html.indexOf('class="hm-two"'));
  assert.match(html, /<a class="hm-seat" id="hm-seat" href="\/club" hidden>/);
  assert.match(room, /if \(signedIn && read\("homeseat"\)\) room\.push\("seat"\);/);
  assert.match(clear, /"skatelodge\.homeseat\.v1"/);
  assert.match(js, /"hm-level", "hm-seat"\]/);
  assert.equal(js.split('"seat")').length - 1 >= 3, true, "each way out lets go of its place");
  /* One club that didn't answer never takes the title away or forgets its place. */
  assert.match(js, /sure = lives\.every\(\(x\) => x && !x\.error\)/);
  assert.match(js, /else if \(sure\) localStorage\.removeItem\(SEAT\)/);
  assert.equal(seatOf(Array.from({ length: 6 }, (_, i) => ({ id: i })), Array.from({ length: 6 }, (_, i) => ({ ok: true, seat: i === 5 ? { title: "Fun" } : null })))?.club, 5, "the sixth club too");
});
