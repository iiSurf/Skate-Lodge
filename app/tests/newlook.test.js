/* The new look (the owner's yes, 2026-12-23, design/new-look-mix-*.jpg): the numbers and words behind Home's big time,
   rings, tonight's pictures, what's coming up and the club's lines. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tonight, tonightWords } from "../public/js/practice/tonight.js";
import { laterIce, lasts, hoursNice, keyOf } from "../public/js/home/logic.js";
import { ringLines } from "../public/js/home/rings.js";
import { comingUp, agoWords, chatToShow } from "../public/js/home/club.js";
import { newest } from "../public/js/messages/newest.js";
import { cleanLog, OUTCOMES } from "../public/js/practice/log.js";

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");
const DAY = "2026-12-23", at = (d, t = "20:00") => `${d}T${t}:00.000Z`;
const entry = (skillId, tries, stars = 0, target = null) => ({ skillId, tries, stars, target, note: "" });
const log = (o) => cleanLog({ schema: 1, plan: { bookedMin: 60, items: [] }, sessions: [], ...o });

test("tonight's skills: today's saved sessions and the one being written add up, and other days don't count", () => {
  const L = log({
    plan: { bookedMin: 60, items: [{ skillId: "a.jump", target: { landed: 6, of: 10 } }, { skillId: "a.spin", target: { stars: 4 } }, { skillId: "a.new", target: null }, { skillId: "a.old", target: null }] },
    sessions: [
      { id: "s1", date: DAY, minutes: 30, savedAt: at(DAY), entries: [entry("a.jump", { landed: 3, fell: 1 })] },
      { id: "s2", date: "2026-12-20", minutes: 30, savedAt: at("2026-12-20"), entries: [entry("a.jump", { landed: 9 }), entry("a.old", null, 5)] },
    ],
  });
  const draft = cleanLog({ schema: 1, sessions: [{ id: "d", date: DAY, minutes: 10, savedAt: at(DAY), entries: [entry("a.jump", { landed: 1, fell: 2 }), entry("a.spin", null, 4)] }] }).sessions[0];
  const [jump, spin, fresh, old] = tonight(L.plan, L.sessions, draft, DAY);
  assert.deepEqual([jump.landed, jump.tries, jump.done], [4, 7, false]);
  assert.equal(tonightWords(jump), "4 of 10");
  assert.deepEqual([spin.done, spin.part, tonightWords(spin)], [true, 1, "Done"]);
  assert.deepEqual([fresh.fresh, tonightWords(fresh)], [true, "New"]);
  assert.deepEqual([old.fresh, tonightWords(old)], [false, "Not yet"], "logged before, not today");
  assert.deepEqual(tonight(L.plan, L.sessions, { ...draft, date: "2026-12-22" }, DAY)[1].done, false, "a draft from yesterday isn't tonight's");
  assert.deepEqual(tonight(null, null, null, DAY), []);
});

test("a skill's ring is full only once its target is met", () => {
  const L = log({ plan: { bookedMin: 60, items: [{ skillId: "a.jump", target: { landed: 6, of: 10 } }] }, sessions: [{ id: "s1", date: DAY, minutes: 30, savedAt: at(DAY), entries: [entry("a.jump", { landed: 5, fell: 5 })] }] });
  const [x] = tonight(L.plan, L.sessions, null, DAY);
  assert.ok(!x.done && x.part < 1 && x.part > 0.8);
});

test("what's after your next ice: the ones you starred, and one a day of the kinds you follow", () => {
  const s = (date, start, end, kind = "freestyle", rinkId = "r1") => ({ rinkId, date, start, end, kind });
  const next = s(DAY, "18:00", "19:00"), star = s("2026-12-24", "06:00", "07:00", "public"), list = [next, star, s("2026-12-24", "18:00", "19:00"), s("2026-12-25", "18:00", "19:00"), s("2026-12-25", "20:00", "21:00"), { ...s("2026-12-26", "18:00", "19:00"), cancelled: true }, s("2026-12-27", "18:00", "19:00", "hockey")];
  const got = laterIce(list, (k) => k === keyOf(star), next, new Set(["r1|freestyle"]));
  assert.deepEqual(got.map((x) => `${x.date} ${x.start}`), ["2026-12-24 06:00", "2026-12-25 18:00"]);
  assert.deepEqual(laterIce(list, () => true, null), [], "no next ice, nothing after it");
  assert.equal(lasts(s(DAY, "18:00", "19:15")), "1 h 15 min");
  assert.equal(lasts(s(DAY, "19:00", "18:00")), "");
});

test("club hours read as skaters say them: 7½, never 7.5 h 0 m", () => {
  assert.deepEqual([0, 30, 60, 75, 450, 440, 600, -5].map(hoursNice), ["0", "½", "1", "1¼", "7½", "7:20", "10", "0"]);
});

test("the rings: the account's week counts when it knows of more; without club hours the middle ring is days in a row", () => {
  const sessions = [{ date: "2026-12-22" }, { date: DAY }], base = { sessions, today: DAY };
  assert.deepEqual(ringLines(base).map((r) => [r.n, r.of]), [["2", "3"], ["2", null], ["0", null]]);
  const full = ringLines({ ...base, week: { start: "2026-12-21", sessions: 3, off_ice: 1 }, goal: 5, hours: { club: 1, needed: 600, served: 450 }, skills: [{ done: true }, { done: false }] });
  assert.deepEqual(full.map((r) => [r.n, r.of]), [["4", "5"], ["7½", "10"], ["1", "2"]]);
  assert.match(full[1].href, /^\/team#/);
  assert.equal(ringLines({ ...base, hours: { club: 1, needed: 0, served: 0 } })[1].words, "Days in a row", "a club that asks for no hours");
});

test("coming up: your ice and the club's dates in one list, soonest first, and the club's always get a place", () => {
  const ice = ["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"].map((date) => ({ date, start: "18:15", kind: "freestyle", rinkId: "r1" }));
  const club = { id: 1, coming: [{ what: "date", ref: 5, kind: "practice", title: "Team practice", day: "2026-12-28", at: "07:30:00", place: "Rink B" }, { what: "order", ref: 6, title: "Jackets close", day: "2026-12-26", at: "22:00:00" }, { what: "date", ref: 4, kind: "bonding", title: "Old", day: "2026-12-20" }] };
  const rows = comingUp({ ice, rinks: new Map([["r1", { name: "Rink A" }]]), club, today: DAY });
  assert.deepEqual(rows.map((r) => r.title), ["Freestyle", "Freestyle", "Jackets close", "Team practice"]);
  assert.equal(rows[2].small, "Order closes");
  assert.deepEqual(comingUp({ today: DAY }), []);
});

test("the club's newest line: words you can still read, and never kept in the browser", () => {
  assert.equal(newest({ messages: [{ words: "Hi" }, { words: "Practice  moved\nto 8:15", at: at(DAY) }, { gone: true, words: "x" }] }).text, "Practice moved to 8:15");
  assert.equal(newest({ messages: [{ photo: true }] }).text, "A photo");
  assert.equal(newest({ messages: [{ broken: true }] }), null);
  assert.equal(newest(null), null);
  const club = (...channels) => ({ clubs: [{ id: 1, channels }] });
  assert.equal(chatToShow(club({ id: 1, name: "a", main: true }, { id: 2, name: "b", new: 3 })).id, 2);
  assert.equal(chatToShow(club({ id: 1, name: "a" }, { id: 2, name: "b", main: true })).name, "# b");
  assert.deepEqual(chatToShow({ ...club({ id: 1, name: "a", main: true, new: 1 }), friends: [{ username: "fern", chat: 9, new: 2 }, { username: "kite", chat: null }] }), { id: 9, name: "fern", new: 2, main: false });
  assert.equal(chatToShow({ on: false, ...club({ id: 1, name: "a" }) }), null);
  assert.equal(chatToShow({ clubs: [], friends: [] }), null);
  const now = Date.parse(at(DAY));
  assert.deepEqual([0, 5, 180, 1500].map((m) => agoWords(new Date(now - m * 60000).toISOString(), now)), ["Just now", "5 min ago", "3 h ago", "Yesterday"]);
  const js = read("js/home/club.js"), kept = js.slice(js.indexOf("sessionStorage.setItem"), js.indexOf("sessionStorage.setItem") + 170);
  assert.doesNotMatch(kept, /last|words|text/, "no message's words in this tab's storage");
});

test("what the new look keeps goes when you sign out", async () => {
  const { PHONE_KEYS, TAB_KEYS, PICTURES } = await import("../public/js/account/clear.js"), { STORE } = await import("../public/js/skill/pictures.js"), { FACE_KEY } = await import("../public/js/frame/face.js");
  assert.ok(PHONE_KEYS.includes(FACE_KEY));
  assert.ok(PHONE_KEYS.includes("skatelodge.hoursline.v1"), "where your skater stood on the gold line");
  for (const k of ["skatelodge.homeclub.v1", "skatelodge.nextice.v1"]) assert.ok(TAB_KEYS.includes(k), k);
  assert.equal(PICTURES, STORE);
});

test("Ice on a phone: a rink's words are escaped, a cancelled session is said and struck, and each button says what it's for", async () => {
  const { line, dayTitle, crowdWords, rinkLine, nextCard, daysHead } = await import("../public/js/ice/phone.js"), { html } = await import("../public/js/util.js");
  const s = { rinkId: "r1", date: DAY, start: "18:15", end: "19:00", kind: "freestyle" }, bad = '<img src=x onerror="alert(1)">';
  const got = String(html`${line(s, { key: "k", pick: true, rink: bad })}`);
  assert.doesNotMatch(got, /<img src=x/);
  assert.match(got, /6:15<small>pm<\/small>/);
  assert.match(got, /aria-label="Remove from My picks: Freestyle at &lt;img/);
  assert.match(String(html`${line({ ...s, cancelled: true }, { key: "k", rink: "R" })}`), /is-off[\s\S]*aria-label="Canceled: Freestyle at R/);
  assert.doesNotMatch(String(html`${line({ ...s, pending: true }, { key: "wait:1", rink: "R" })}`), /data-act="pick"/, "a suggestion can't be starred yet");
  assert.equal(dayTitle(DAY, DAY, [s], 9 * 60), "Tonight");
  assert.equal(dayTitle(DAY, DAY, [s, { ...s, start: "12:00" }], 9 * 60), "Today");
  assert.equal(dayTitle("2026-12-24", DAY, [], 0), "Tomorrow");
  assert.equal(crowdWords(s, { crowd: null, today: DAY, nowMin: 0 }), "");
  assert.match(String(html`${nextCard(s, "k", { rinkOf: new Map([["r1", { name: "Kent" }]]), crowd: null, today: DAY, nowMin: 17 * 60 + 35 })}`), /In 40 min/);
  assert.match(String(html`${daysHead([{ date: DAY, count: 2 }], DAY)}`), /aria-label="Wednesday, December 23, 2 sessions"/);
  assert.match(String(html`${rinkLine({ id: "r1", name: "R", city: "C", schedule_page: "https://www.r.example/x" }, {})}`), /rel="noopener noreferrer"[^>]*>Schedule on r\.example/);
});

test("a skill in numbers: landed of tried, Jump Lab's turns in halves, and the first day; a spin has its stars and days", async () => {
  const { halves, skillFacts, frameFor, airOf } = await import("../public/js/skill/facts.js"), { CARDS } = await import("../public/js/skill/cards.js");
  assert.deepEqual([0, 0.5, 1, 1.4, 2].map(halves), ["0", "½", "1", "1½", "2"]);
  const W = "pre-free-skate.waltz-jump", tries = { ...Object.fromEntries(OUTCOMES.map((k) => [k, 0])), landed: 3, fell: 1 };
  const s = [{ id: "1", date: "2026-12-01", entries: [entry(W, tries)] }, { id: "2", date: "2026-12-08", entries: [entry("x.spin", null, 3)] }, { id: "3", date: "2026-12-10", entries: [entry("x.spin", null, 4)] }];
  assert.deepEqual(skillFacts(W, s, []).map((f) => f.big), ["3/4", "Dec 1"]);
  assert.deepEqual(skillFacts("x.spin", s, []), [{ big: "4★", small: "best" }, { big: "2", small: "sessions" }, { big: "Dec 10", small: "last practiced" }]);
  assert.deepEqual(skillFacts("x.none", s, []), []);
  /* Your clip leaves the ice and lands with your skater, and never runs past its ends. */
  const card = CARDS[W], a = airOf(card), clip = { first: 0, last: 120, fps: 60 }, air = { from: 50, to: 74 };
  assert.deepEqual([a.up, a.down].map((t) => frameFor(t, card, air, clip)), [50, 74]);
  for (const t of [0, 0.2, 0.9, 1]) assert.ok(frameFor(t, card, air, clip) >= 0 && frameFor(t, card, air, clip) <= 120);
  assert.deepEqual([0, 1].map((t) => frameFor(t, card, null, clip)), [0, 120], "straight through when Jump Lab couldn't tell");
});

test("tonight's list: a dot a try, stars, Done at the target, and the same in words for a screen reader", async () => {
  const { howFar, sayFar } = await import("../public/js/practice/list.js");
  const x = (o) => ({ skillId: "a.b", target: null, coach: null, landed: 0, tries: 0, stars: 0, done: false, part: 0, fresh: false, ...o });
  assert.deepEqual(howFar(x({ target: { landed: 6, of: 10 }, tries: 6, landed: 4 })), { dots: [4, 10], end: "4/10" });
  assert.equal(sayFar(x({ target: { landed: 6, of: 10 }, tries: 9, landed: 6, done: true })), "6 of 10 landed, done");
  assert.deepEqual(howFar(x({ target: { stars: 4 }, stars: 4, done: true })), { stars: 4, end: "Done" });
  assert.deepEqual(howFar(x({ target: { landed: 1, of: 2 }, tries: 5, landed: 1 })).dots, [1, 5], "more tries than planned are all shown");
  assert.equal(sayFar(x({ target: { stars: 3 } })), "aim for 3 stars");
  assert.equal(sayFar(x({ fresh: true })), "New");
  for (const f of ["js/practice/list.js", "js/skill/facts.js", "js/skill/you.js"]) assert.doesNotMatch(read(f), /innerHTML|insertAdjacentHTML|outerHTML|raw\(|fetch\(/, f);
});

/* ---------- the Club page and the club's hours (design/new-look-mix-pages.jpg and new-look-mix-hours.jpg) ---------- */

test("hours in big: a half or a quarter is written as skaters say it, minutes alone are minutes", async () => {
  const { hoursBig, hoursShort, dayNear } = await import("../public/js/team/model.js");
  assert.deepEqual([150, 60, 45, 80, 600, 0].map(hoursBig), [["2½", "hours"], ["1", "hour"], ["45", "minutes"], ["1:20", "hours"], ["10", "hours"], ["0", "hours"]]);
  assert.deepEqual([150, 600, 80].map(hoursShort), ["2½ h", "10 h", "1:20 h"]);
  assert.deepEqual([DAY, "2026-12-24", "2026-12-26", "2027-01-20"].map((d) => dayNear(d, DAY)), ["Today", "Tomorrow", "Sat", "Jan 20"]);
});

test("the four tiles say what's next; before script 0068, and with club life switched off, they still say something true", async () => {
  const { tiles, closes } = await import("../public/js/team/doors.js");
  const r = { today: DAY, coming: [{ what: "order", title: "Jackets close", day: "2026-12-26", at: "23:00:00" }, { what: "date", title: "Team practice", day: "2026-12-27", at: "07:30:00" }], fundraisers: 1, open: 4, order: { name: "Team jackets", closes: "2026-12-27T07:00:00Z" }, next: { name: "Bake sale", day: "2026-12-26", at: "13:00:00", mine: false }, on_board: 2 };
  assert.deepEqual(tiles(r, 1, 7).map((x) => x.slice(2, 5)), [["Calendar", "Team practice", "Sun 7:30 am"], ["Fundraisers", "Bake sale", "Sat 1 pm"], ["Orders", "Team jackets", "Closes Saturday"], ["Team", "7 members", "2 on the board"]]);
  const before = tiles({ ...r, next: undefined, on_board: undefined }, 1, 1);
  assert.deepEqual(before[1].slice(3, 5), ["1 coming up", "4 open spots"]);
  assert.deepEqual(before[3].slice(3, 5), ["1 member", null]);
  assert.deepEqual(tiles({ today: DAY, coming: [], fundraisers: 0, open: 0, order: null }, 1, 3).map((x) => x[3]), ["Nothing yet", "None coming up", "None open", "3 members"]);
  assert.deepEqual(tiles(null, 1, 3).map((x) => x[2]), ["Team"]);
  assert.equal(closes("2026-12-24T07:00:00Z", DAY), "Closes today");
});

test("the Club page's channels: the most new first, then the main one, four at most", async () => {
  const { roomsToShow } = await import("../public/js/club/rooms.js");
  const all = [{ id: 1 }, { id: 2, main: true }, { id: 3, new: 1 }, { id: 4, new: 9 }, { id: 5 }, { id: 6 }];
  assert.deepEqual(roomsToShow(all).map((c) => c.id), [4, 3, 2, 1]);
  assert.deepEqual(roomsToShow(null), []);
});

test("the finish line: its trophy has its own picture, its confetti rests for Reduce Motion, and the hours stay the account's", async () => {
  const { TROPHIES } = await import("../public/js/game/badges.js"), css = read("css/team.css"), js = read("js/club/rink.js");
  assert.ok(TROPHIES.includes("finish-1"));
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.hr-bar i, \.hr-slide, \.hr-confetti i \{ animation: none; \} \}/);
  for (const [, name] of css.matchAll(/@keyframes (hr-[a-z]+)/g)) assert.match(css, new RegExp(`animation: ${name} `), name);
  assert.doesNotMatch(js, /gameCall|fetch\(|innerHTML/, "it only draws");
  for (const f of ["js/club/rink.js", "js/club/rooms.js", "js/messages/newest.js", "js/frame/meter.js"]) assert.doesNotMatch(read(f), /innerHTML|insertAdjacentHTML|outerHTML|raw\(|sessionStorage/, f);
  assert.doesNotMatch(read("js/club/rooms.js"), /localStorage/, "a message's words are never kept");
});

/* Measured on every new screen in all 15 themes (2026-12-23): what was too faint, kept from coming back. */
test("themes: every page background ends in a layer of its own, and nothing picked or counted disappears in the dark ones", () => {
  const frame = read("css/frame.css"), app = read("css/app.css");
  for (const [, layers] of frame.matchAll(/--page-bg: ([^;]+);/g)) assert.match(layers, /\)( [^()]*)?$/, `a flat colour at the end is overruled by body's own: ${layers.slice(-40)}`);
  assert.doesNotMatch(frame.slice(frame.indexOf(":root:is([data-theme=\"nightice\"]"), frame.indexOf("{ color: var(--on-solid); }")), /\.seg /, "a picked part of a switch sits on the lift colour, in the page's ink");
  assert.match(app, /\.bell-dot \{[^}]*color: #12162b/, "the bell's number is on gold in every theme");
});

test("the Club page's hours card says what it counts before how many (the owner, 2026-12-25)", () => {
  const js = readFileSync(new URL("../public/js/team/doors.js", import.meta.url), "utf8");
  assert.match(js, /"Your volunteer hours"/);
  assert.match(js, /" left" : ""\} this \$\{h\.term\}/);
  assert.doesNotMatch(js, /" to go"/, "\"2½ h to go\" alone didn't say hours of what");
});
