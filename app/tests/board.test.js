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

/* ---------- one screen for letting someone in, and changing them later (js/team/member.js, 0102) ---------- */

const at = (title) => SEATS.findIndex(([t]) => t === title) + 1;
const NONE = { board: false, purchaser: false, on_team: false, can_lock: false, practice: false };
const member = (title, jobs = {}) => P("al", title, { role: "skater", ...NONE, ...jobs });
const nodes = (t) => t.drawn.left.flatMap((n) => all(n));
const press = (t, re) => t.drawn.left.map((n) => buttonNamed(n, re)).find(Boolean).click();
const tile = (t, n) => nodes(t).find((x) => x.tagName === "BUTTON" && x.dataset?.k === `tile-${n}`);
const boxes = (t) => Object.fromEntries(nodes(t).filter((n) => n.tagName === "LABEL" && n.children.some((c) => c.type === "checkbox")).map((l) => [l.allText.match(/^\s*(Competition team|Practice hours|Fundraisers and hours|Team orders|Locked channels|Position and jobs)/)?.[1], l.children.find((c) => c.type === "checkbox")]));
const flip = (t, name) => {
  const b = boxes(t)[name];
  b.checked = !b.checked;
  return b.dispatch("change");
};
const jobsOn = (t) => ["Fundraisers and hours", "Team orders", "Locked channels", "Competition team", "Practice hours"].map((k) => Number(boxes(t)[k].checked)).join("");
const said = (t) => nodes(t).map((n) => n.textContent).join(" | ");
/* A made-up club with one member (or one person asking), saved the way save_member does. ways: "no", "lost" (saved, never answered) or "wait". */
async function place(al, { asking = false, ...ways } = {}) {
  const m = await fresh("js/team/member.js"), hold = {}, sent = [];
  const boss = { ...P("me", null), me: true, role: "admin" }, club = { members: asking ? [boss] : [boss, al], asks: asking ? [{ username: "al", at: "2026-12-26T10:00:00Z" }] : [] };
  const put = (a) => {
    if (a.p_new && !club.asks.length) return { ok: false, why: "gone" };
    if (a.p_new) (club.asks = []), club.members.push(al);
    Object.assign(al, { title: a.p_title, on_team: a.p_team, practice: a.p_practice, board: a.p_board, purchaser: a.p_purchaser, can_lock: a.p_lock });
    return { ok: true };
  };
  const answers = {
    club_roster: () => ({ ok: true, role: ways.role || "admin", members: club.members.map((x) => ({ ...x })), asks: club.asks }),
    practice_board: () => ({ ok: true, term: "winter", quarter: { practice: 1200 } }), decide_asks: (a) => ((club.asks = []), { ok: Boolean(a) }),
    save_member: (a) => (sent.push(a), ways.save === "no" ? { ok: false, why: "take" } : ways.save === "lost" ? (put(a), null) : ways.save === "wait" ? new Promise((ok) => (hold.end = (lost) => ok(lost ? null : put(a)))) : put(a)),
  };
  const draw = async (wide = true, turned = false, who = "al") => {
    const t = screen(answers, { view: asking ? "letin" : "title", who });
    globalThis.matchMedia = () => ({ matches: wide, addEventListener() {} });
    Object.assign(t, { turned, went: null, leave: (href) => (t.went = [href]) });
    await (asking ? m.letIn : m.member)(t);
    return t;
  };
  return { m, draw, hold, sent, ways, club };
}

test("picking a position switches on the board's jobs and its own; one tapped on the way leaves nothing behind", async () => {
  const { jobsAt, placeNow } = await fresh("js/team/member.js"), fund = at("Co-Fundraiser"), tre = at("Treasurer"), base = { title: null, ...NONE };
  assert.deepEqual(jobsAt(base, {}, fund), { board: true, purchaser: true, can_lock: true });
  assert.deepEqual(jobsAt(base, {}, tre), { board: true, purchaser: false, can_lock: true });
  for (const n of [OTHER, NO_TITLE]) assert.deepEqual(jobsAt(base, {}, n), { board: false, purchaser: false, can_lock: false }, `a title alone is only words (${n})`);
  assert.deepEqual(jobsAt(base, { purchaser: true, board: false }, tre), { board: false, purchaser: true, can_lock: true }, "a switch changed by hand stays as it was put");
  assert.deepEqual(jobsAt({ title: "Co-Fundraiser", ...NONE, board: true }, {}, fund), { board: true, purchaser: false, can_lock: false }, "the place they have changes nothing: a job the president took away stays away");
  assert.deepEqual([placeNow(null), placeNow("Co-Fundraiser"), placeNow("Costume Lead")], [NO_TITLE, fund, OTHER]);
  const al = member(null), { draw } = await place(al, { asking: true }), t = await draw();
  tile(t, fund).click();
  assert.equal(jobsOn(t), "11100");
  tile(t, tre).click();
  assert.equal(jobsOn(t), "10100", "a Co-Fundraiser's orders go with the place");
  tile(t, NO_TITLE).click();
  assert.equal(jobsOn(t), "00000", "and no position gives no job on the board");
  await press(t, /^Let in$/);
  assert.deepEqual([al.title, al.board, al.purchaser, al.can_lock], [null, false, false, false]);
  assert.deepEqual([t.went[0], t.went[2]], ["waiting", "al is in the club now."]);
});

test("the competition team brings practice hours with it, and practice hours can be switched by itself", async () => {
  const al = member(null), { draw } = await place(al, { asking: true }), t = await draw(false);
  await flip(t, "Competition team");
  assert.equal(boxes(t)["Practice hours"].checked, true);
  await flip(t, "Practice hours");
  assert.deepEqual([boxes(t)["Competition team"].checked, boxes(t)["Practice hours"].checked], [true, false]);
  assert.equal(boxes(t)["Team orders"], undefined, "a phone keeps the jobs closed until they're wanted");
  await flip(t, "Position and jobs");
  assert.ok(boxes(t)["Team orders"]);
  await press(t, /^Let in$/);
  assert.deepEqual([al.on_team, al.practice, al.board], [true, false, false]);
});

test("the screen is the president's: anyone else, someone who left, and the president's own name go back", async () => {
  for (const [role, who] of [["skater", "al"], ["coach", "al"], ["admin", "gone"], ["admin", "me"], ["admin", null]]) {
    for (const asking of [false, true]) {
      const { draw, sent } = await place(member(null), { role, asking }), t = await draw(true, false, who);
      assert.deepEqual([t.left, t.drawn, sent.length], [true, null, 0], `${role} ${who}`);
    }
  }
  const { draw } = await place(member(null)), t = await draw();
  assert.equal(nodes(t).filter((n) => n.tagName === "BUTTON" && String(n.className).includes("bd-tile")).length, SEATS.length + 2, "no position, each position, and a title of their own");
});

test("turning a tablet keeps what was picked and typed, and a new visit starts afresh", async () => {
  const al = member("Treasurer", { board: true }), { draw } = await place(al);
  let t = await draw(false);
  await flip(t, "Team orders");
  for (const wide of [true, false, true]) t = await draw(wide, true);
  assert.equal(jobsOn(t), "11000");
  await press(t, /^Save$/);
  assert.deepEqual([al.title, al.board, al.purchaser], ["Treasurer", true, true]);
  const own = await place(member("Costume Lead")), a = await own.draw(true), words = (x) => nodes(x).find((n) => n.tagName === "INPUT" && n.type === "text");
  words(a).value = "Music Lead";
  await words(a).dispatch("input");
  assert.equal(words(await own.draw(false, true)).value, "Music Lead");
  assert.equal(words(await own.draw(true)).value, "Costume Lead");
});

test("a new visit starts afresh even when the tablet turns while it loads", async () => {
  const { draw } = await place(member("Treasurer", { board: true })), t = await draw();
  await flip(t, "Fundraisers and hours");
  assert.equal(jobsOn(t), "00000");
  const visit = draw(true), turned = await draw(true, true);
  await visit;
  assert.equal(jobsOn(turned), "10000");
});

test("a tablet turned while a save is on its way still hears how it ended, and the old screen can't save again", async () => {
  for (const lost of [false, true]) {
    const { draw, hold, sent } = await place(member(null), { save: "wait" }), t = await draw();
    tile(t, at("Treasurer")).click();
    const saving = press(t, /^Save$/);
    await new Promise((ok) => setTimeout(ok, 5));
    const next = draw(false, true);
    press(t, /^Save$/);
    await new Promise((ok) => setTimeout(ok, 5));
    hold.end(lost);
    await saving;
    const u = await next;
    assert.equal(sent.length, 1);
    if (lost) assert.match(said(u), /That didn't go through\. Try again in a minute\./);
    else assert.deepEqual(u.went, ["/club#roster=1"]);
  }
});

test("everything rests while a save is on its way: a second place tapped meanwhile gives none of its jobs", async () => {
  const al = member(null), { draw, hold } = await place(al, { save: "wait" }), t = await draw();
  tile(t, at("Treasurer")).click();
  const saving = press(t, /^Save$/);
  tile(t, at("Co-Fundraiser")).click();
  await new Promise((ok) => setTimeout(ok, 5));
  hold.end();
  await saving;
  assert.deepEqual([al.title, al.board, al.purchaser], ["Treasurer", true, false]);
});

test("someone let in without an answer coming back: trying again says they're in, not that they're gone", async () => {
  const al = member(null), { draw, ways } = await place(al, { asking: true, save: "lost" }), t = await draw();
  await press(t, /^Let in$/);
  assert.match(said(t), /That didn't go through/);
  ways.save = null;
  await press(t, /^Let in$/);
  assert.equal(t.went[2], "al is in the club now.");
});

test("what is saved is what was changed here, over what another device saved meanwhile; a no is said and nothing is lost", async () => {
  const { wanted } = await fresh("js/team/member.js"), now = { title: "Costume Lead", ...NONE, board: true, practice: true }, shown = { title: null, ...NONE, can_lock: true };
  assert.deepEqual(wanted(now, shown, new Set(["can_lock"])), { title: "Costume Lead", on_team: false, practice: true, board: true, purchaser: false, can_lock: true });
  assert.deepEqual(wanted({}, { ...shown, title: "  Music   Lead " }, new Set(["title"])), { title: "Music Lead", on_team: false, practice: false, board: false, purchaser: false, can_lock: false });
  const { draw, ways, sent } = await place(member(null), { save: "no" }), t = await draw();
  tile(t, at("Treasurer")).click();
  await press(t, /^Save$/);
  assert.match(said(t), /They can't be given that/);
  assert.equal(jobsOn(t), "10100");
  ways.save = null;
  await press(t, /^Save$/);
  assert.deepEqual(sent.map((a) => [a.p_title, a.p_new]), [["Treasurer", false], ["Treasurer", false]]);
  const u = await (await place(member(null))).draw();
  tile(u, OTHER).click();
  await press(u, /^Save$/);
  assert.match(said(u), /Use 2 to 24 letters/, "a title of their own needs its words");
});

test("a new board: a leftover title fills an empty place and is never one more row, and whoever loses it is named", () => {
  const spare = [P("al", "Treasurer", { role: "skater", board: false }), P("cy", "Social Media Chair", { role: "skater", board: false })], rows = draftOf(BOARD, spare);
  assert.equal(rows.find((r) => r.title === "Treasurer").who, "tre");
  assert.equal(rows.find((r) => r.title === "Social Media Chair").who, "cy");
  assert.equal(rows.length, 9);
  const sql = read("supabase/migrations/0091_board_and_photos.sql");
  assert.ok(sql.includes(`array[${SEATS.map(([t]) => `'${t}'`).join(", ")}]`), "the database knows the same places");
});

test("a board member without the board's job can still be picked for their place", async () => {
  const n = at("Treasurer"), members = [P("al", "Treasurer", { role: "skater", board: false }), P("bo", null, { role: "skater" })], b = await fresh("js/team/board.js");
  const s = screen({ club_roster: () => ({ ok: true, role: "admin", members }) }, { view: "seat", id: n });
  s.who = (u) => u;
  await b.seatFor(s);
  assert.match(s.drawn.left.map((x) => x.allText).join(" "), /al[\s\S]*bo/, "the one with the title can be picked for its place");
  assert.equal(draftOf(BOARD.filter((p) => p.title !== "Treasurer"), members).find((r) => r.title === "Treasurer").who, "al", "and a new board starts with them in it");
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
