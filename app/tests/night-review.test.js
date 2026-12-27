/* The separate review of the night's own changes (2026-12-26). Each failed before its fix. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { swList } from "../tools/sw-files.mjs";
import { makeDocument, makeWindow, tick, El } from "./sweep2-23-harness.mjs";

test("Find asks again for the skills and rinks that didn't load, also when it was closed before the answer came", async () => {
  for (const closeFirst of [false, true]) {
    makeWindow(), makeDocument();
    document.querySelector ||= () => null;
    El.prototype.querySelectorAll ||= () => [];
    let up = false, asks = 0;
    globalThis.fetch = async () => {
      asks++;
      await tick(50);
      if (!up) throw new TypeError("no signal");
      return { ok: true, status: 200, json: async () => ({ rinks: [], sources: [], sessions: [] }) };
    };
    const { openFind } = await import(`../public/js/frame/find.js?review=${closeFirst}`), opening = openFind(null), d = document.body.children.at(-1);
    if (closeFirst) await tick(5), d.close();
    await opening;
    if (!closeFirst) d.close();
    await tick(20);
    up = true;
    const before = asks;
    await openFind(null);
    assert.ok(asks > before, closeFirst ? "closed first" : "closed after");
  }
});

test("a second copy iCloud made of a file never reaches phones: the list refuses it, and so does Vercel's build", () => {
  const dir = mkdtempSync(join(tmpdir(), "lodge-")), pub = join(dir, "public");
  try {
    mkdirSync(join(pub, "js"), { recursive: true });
    writeFileSync(join(dir, "vercel.json"), "{}");
    writeFileSync(join(pub, "js/a.js"), "1");
    assert.equal(swList(pub).version.length, 12);
    writeFileSync(join(pub, "js/a 2.js"), "1");
    assert.throws(() => swList(pub), /a 2\.js/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the skill lists are read once however many parts of a page ask, and again after a time they didn't load", async () => {
  let up = false, asks = 0;
  globalThis.fetch = async (u) => {
    asks++;
    if (!up) throw new TypeError("no signal");
    return { json: async () => (u.endsWith("index.json") ? { lists: [{ file: "a.json" }] } : { id: "a", program: "A", group: "G", levels: [{ id: "one", name: "One", skills: [{ id: "a.b", name: "B", cat: "jump" }] }] }) };
  };
  const { loadSkills } = await import("../public/js/practice/skills.js?once");
  await assert.rejects(loadSkills());
  up = true;
  asks = 0;
  const [x, y] = await Promise.all([loadSkills(), loadSkills()]);
  assert.equal(asks, 2);
  assert.equal(x, y);
  assert.equal((await loadSkills()).skills.get("a.b").name, "B");
  assert.equal(asks, 2);
});

test("a sheet whose code is still coming opens once, and can open again after", async () => {
  const { once } = await import("../public/js/util.js");
  let n = 0, done;
  const open = once(() => (n++, new Promise((r) => (done = r))));
  const first = open();
  open();
  open();
  assert.equal(n, 1);
  done();
  await first;
  const second = open();
  assert.equal(n, 2);
  done();
  await second;
  const fails = once(async () => { throw new Error("no signal"); });
  await assert.rejects(fails());
  await assert.rejects(fails(), "a failed one isn't stuck");
});

const read = (f) => import("node:fs/promises").then((m) => m.readFile(new URL(`../${f}`, import.meta.url), "utf8"));
test("next week failing to load keeps the week shown before, or says so, and is asked for again (2026-12-26)", async () => {
  const week = await read("public/js/week.js"), home = await read("public/js/home.js");
  assert.match(week, /missing: two \|\| kept \? null : later/);
  assert.equal(week.match(/cutCard\(\)/g).length, 3, "All Ice, My Ice and the phone");
  assert.match(week, /two \? Date\.now\(\) : Date\.now\(\) - OLD/);
  assert.match(home, /iceFailed = half/);
  assert.match(home, /two \|\| kept/);
});

test("a page with one skater's things clears when the sign-in changes, and is read again after Back", async () => {
  for (const [f, name] of [["passport", "Passport"], ["trophies", "Trophies"]]) {
    const s = await read(`public/js/${f}.js`);
    assert.ok(s.includes(`onlyFor("${name}"`), f);
    assert.ok(s.includes('addEventListener("pageshow", (e) => e.persisted && location.reload())'), f);
  }
});

test("a quarter's hours half set stay when the screen is drawn again, and your own time isn't counted as yours to approve", async () => {
  const s = await read("public/js/team/quarters.js");
  assert.match(s, /half = same \? null : \{ of: mine/);
  assert.match(s, /if \(!t\.same\) half = null;/, "a new visit shows what the club has now");
  assert.match(await read("public/js/team.js"), /screen\(at, mine, club\.name, turned, same\)/);
  assert.match(s, /\(half = null\), await t\.redraw\("Saved\."\)/);
  assert.match(s, /held\.sent\.filter\(\(x\) => !x\.me\)/);
});

test("a thing saved without its picture shows on the order however the sheet is closed", async () => {
  assert.match(await read("public/js/team/orders.js"), /addEventListener\("close", \(\) => behind && \(keep\(\), t\.redraw\(\)\)\)/);
});

test("saving the same thing twice, as when an answer is lost, makes one (0089)", async () => {
  const sql = await read("supabase/migrations/0089_club_life_hunt.sql");
  assert.equal(sql.match(/-- The same one again: a double tap/g).length, 5);
});

test("a session whose title says it's off isn't shown as ice, on any calendar; a rule or one named day isn't that", async () => {
  const { isPublicSession } = await import("../public/js/schedule.js"), { krakenName } = await import("../server/kraken.js");
  for (const t of ["Public Skate - CANCELLED", "No Public Skate", "NO PUBLIC SKATE", "No skating today", "Public Skate cancelled Friday", "Freestyle canceled", "Closed for Christmas", "Rink closed", "Public Skate - Closed", "Public skate called off", "Public Skate - Cancellation"]) {
    assert.equal(isPublicSession("public", t, "public"), false, t);
    assert.equal(isPublicSession("public", t, "mixed"), false, t);
    assert.equal(krakenName(t, "public"), null, t);
  }
  for (const t of ["Public Skate", "Public Skate (no skate rental)", "Freestyle, no refunds or cancellations", "Public Skate (cancelled 12/25)", "Public Skate, rink closed Dec 25", "Public Skate cancelled for Dec 25", "No Skate Rental, Public Skate", "Noon Public Skate"]) assert.equal(isPublicSession("public", t, "public"), true, t);
});

test("every other week on Sunday and Wednesday, in a calendar whose weeks start on Sunday, lands in the right weeks", async () => {
  const { readCalendar } = await import("../public/js/schedule.js");
  const days = (wk) => readCalendar(["BEGIN:VCALENDAR", "BEGIN:VEVENT", "UID:1", "DTSTART;TZID=America/Los_Angeles:20261227T120000", "DTEND;TZID=America/Los_Angeles:20261227T133000", `RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=SU,WE${wk}`, "SUMMARY:Public Skate", "END:VEVENT", "END:VCALENDAR"].join("\r\n"), { id: "x", rinkId: "r", kind: "public" }, { today: "2026-12-26" }).rows.map((r) => r.date.slice(5)).join(" ");
  assert.equal(days(";WKST=SU"), "12-27 12-30 01-10 01-13 01-24 01-27");
  assert.equal(days(""), "12-27 01-06 01-10 01-20 01-24");
});

test("an empty box in an iPhone's clip is never asked for, since no such range exists", async () => {
  const { checkStored } = await import("../server/clips.js");
  const box = (type, ...parts) => { const b = Buffer.concat(parts), h = Buffer.alloc(8); h.writeUInt32BE(8 + b.length); h.write(type, 4, "latin1"); return Buffer.concat([h, b]); };
  const file = Buffer.concat([box("ftyp", Buffer.from("qt  "), Buffer.alloc(4)), box("wide"), box("mdat", Buffer.alloc(40))]), asked = [];
  await checkStored({ read: async (_, a, b) => (asked.push([a, b]), { bytes: new Uint8Array(file.subarray(a, b)), total: file.length }) }, "x");
  assert.ok(asked.length > 2);
  assert.ok(asked.every(([a, b]) => b > a), JSON.stringify(asked));
});

test("turning alerts on again never saves an address the account was told is gone", async () => {
  const s = await read("public/js/push.js"), i = s.indexOf('data.saved === false'), j = s.indexOf("await savePhone(sb, sub)");
  assert.ok(i > 0 && i < j);
});

test("a sheet, a list and a page that didn't load say so or ask again, and nothing is offered for a club that isn't there", async () => {
  const club = await read("public/js/club.js"), from = await read("public/js/from-coach.js"), chal = await read("public/js/challenge/club.js"), show = await read("public/js/coachclip/show.js"), sess = await read("public/js/sessions.js");
  assert.match(club, /if \(!stays && r\?\.error\) return \(\$\("page"\)\.hidden = true\), void explainNeed\(\{ failed: true \}\)/);
  assert.match(from, /addEventListener\("online", again\)/);
  assert.ok(chal.indexOf("if (got?.error) return") < chal.indexOf("r = got;"), "a failed answer is never kept as 'no challenge'");
  assert.match(show, /const sent = \[\.\.\.now\], x = await gameCall\("show_who", \{ p_id: show\.id, p_students: sent \}\)/);
  assert.match(sess, /once\(\(\) => openWeek\(/);
  assert.match(sess, /once\(\(se\) => openSeason\(/);
});

test("a coach's videos that couldn't be asked for are asked for the next time, not kept as none", async () => {
  const s = (await read("public/js/coachclip/shown.js")).replace(/^import .*$/m, "").replace(/export /g, "");
  let n = 0;
  const { shownToMe, shownFailed } = new Function("gameCall", `${s}\nreturn { shownToMe, shownFailed };`)(async () => (++n === 1 ? { error: true } : [{ id: 1 }]));
  assert.deepEqual(await shownToMe(), []);
  assert.equal(shownFailed(), true);
  assert.deepEqual(await shownToMe(), [{ id: 1 }]);
  assert.equal(shownFailed(), false);
  await shownToMe();
  assert.equal(n, 2);
});

test("Skate shops still lists the app's own shops when the rinks couldn't be loaded, and says why nothing is by distance", async () => {
  const s = await read("public/js/shops.js");
  assert.match(s, /catch \{\s*noRinks = true;\s*\}/);
  assert.match(s, /noRinks \? \[\.\.\.SHOPS, \.\.\.live, \.\.\.waiting\]\.map\(\(s\) => s\.rink\) : rinks\.keys\(\)/);
  const { cleanShop } = await import("../public/js/shops/logic.js"), { SHOPS } = await import("../public/js/shops/list.js");
  const ids = new Set(SHOPS.map((x) => x.rink));
  assert.equal(SHOPS.map((x) => cleanShop(x, ids)).filter(Boolean).length, SHOPS.length);
});

test("a rink chosen in Find opens that rink's ice", async () => {
  assert.match(await read("public/js/frame/find.js"), /href: `\/#rink=\$\{encodeURIComponent\(r\.id\)\}`/);
  const w = await read("public/js/week.js"), f = w.slice(w.indexOf("function openRink()"), w.indexOf("async function load()"));
  const run = (rinks, asked) => {
    const state = { data: { rinks }, view: "mine" }, had = { only: null };
    new Function("state", "asked", "onlyRink", "scrollTo", "document", `${f}\nopenRink();`)(state, asked, (id) => (had.only = id), () => {}, {});
    return [had.only, state.view];
  };
  assert.deepEqual(run([{ id: "kraken", name: "Kraken", calendar: true }], "kraken"), ["kraken", "mine"]);
  assert.deepEqual(run([{ id: "kraken", name: "Kraken", calendar: true }], "gone"), [null, "mine"]);
});

test("a time typed without a colon, as on a phone's number pad, is minutes and seconds", async () => {
  const P = await import("../public/js/program/plan.js");
  assert.equal(P.parseTime("130"), 90);
  assert.equal(P.parseTime("210"), 130);
  assert.equal(P.parseTime("0130"), 90);
  assert.equal(P.parseTime("45"), 45);
  assert.equal(P.parseTime("175"), 175);
});

test("two elements at once: now is the one that started last", async () => {
  const M = await import("../public/js/music/model.js"), P = await import("../public/js/program/plan.js");
  const el = (id, at, dur) => ({ id, name: id, type: "jump", x: 50, y: 25, at, dur, along: null });
  const p = P.cleanProgram({ id: "a", name: "A", lengthSec: 150, elements: [el("spin", 20, 8), el("toe", 24, 3)], path: [[5, 5], [90, 40]] });
  assert.equal(M.nowNext(p, 25).now.e.name, "toe");
  assert.equal(P.watchAt(p, 25).now.name, "toe");
  assert.equal(M.nowNext(p, 21).now.e.name, "spin");
});

test("a run-through counts for the day it was skated, and each section played is kept", async () => {
  const m = await read("public/js/music.js");
  assert.match(m, /C\.addRun\(p\.runs, d\.dataset\.day \|\| todayISO\(\), result\)/);
  assert.match(m, /state\.draft = \{ \.\.\.state\.draft, id: uid\(\), \[t\.id/);
});

test("warm up: the second of a double tap doesn't skip a move, and a paused routine keeps for the day", async () => {
  const w = await read("public/js/warmup.js");
  assert.equal(w.match(/if \(tooSoon\(\)\) return;/g).length, 2);
  assert.match(w, /t\.paused \|\| W\.counted\(r\.steps\[t\.i\]\) \? 12 : 1/);
});

test("Coach: a tap opens a student once, and a broken address shows every student", async () => {
  const c = await read("public/js/coach.js"), f = c.slice(c.indexOf("function route()"), c.indexOf("function show(to_"));
  const run = (hash, student, view) => {
    const did = [];
    new Function("location", "document", "find", "student", "openStudent", "show", `${f}\nroute();`)({ hash }, { body: { dataset: { view } } }, (n) => (n === "larkloop" ? { username: n } : null), student,
      (n) => did.push(n), (v) => did.push(v));
    return did.join();
  };
  assert.equal(run("#larkloop", null, "home"), "larkloop");
  assert.equal(run("#larkloop", "larkloop", "one"), "", "already open");
  assert.equal(run("#larkloop", "larkloop", "watch"), "larkloop", "back from a jump");
  assert.equal(run("#%", null, "home"), "home");
});

test("on every page, whatever asks for the account comes after the account's library", async () => {
  const { readdirSync } = await import("node:fs");
  for (const f of readdirSync(new URL("../public/", import.meta.url)).filter((x) => x.endsWith(".html"))) {
    const html = await read(`public/${f}`), lib = html.search(/<script src="\/vendor\/supabase/);
    if (lib < 0) continue;
    for (const m of html.matchAll(/<script type="module" src="([^"]+)"/g)) if (m[1] !== "/js/frame.js") assert.ok(m.index > lib, `${f}: ${m[1]} comes before the library`); // frame.js asks nothing by itself
  }
});

test("in two clubs, Home shows the one with something to do, and the dates of both", async () => {
  const { clubToShow } = await import("../public/js/home/club.js");
  const clubs = [{ id: 1, name: "Aspen" }, { id: 2, name: "Birch" }];
  const quiet = { ok: true, coming: [{ ref: 3, day: "2026-12-30" }], to_approve: null, order: null, hours: null }, busy = { ok: true, coming: [{ ref: 5, day: "2026-12-28" }], to_approve: 3, order: null, hours: { needed: 600 } };
  const both = clubToShow(clubs, [quiet, busy]);
  assert.equal(both.c.name, "Birch");
  assert.deepEqual(both.l.coming.map((x) => x.club), [1, 2]);
  assert.equal(both.l.hoursOf, 2);
  const calm = clubToShow(clubs, [{ ...quiet, order: { sent: true } }, { ...quiet, hours: { needed: 5 } }]);
  assert.deepEqual([calm.c.name, calm.l.hoursOf], ["Aspen", 2], "nothing to do: the first, with the hours of the one that asks for them");
  assert.deepEqual(clubToShow([clubs[0]], [quiet]), { c: clubs[0], l: quiet });
  assert.equal(clubToShow(clubs, [null, null]).c.name, "Aspen");
  assert.match(await read("public/js/home.js"), /const noIce = [^\n]+iceComing\(\[\]/);
});

test("an outfit belongs to the account it was saved in: not the next person's on the same phone", async () => {
  const had = globalThis.localStorage, box = Object.create({ getItem(k) { return Object.hasOwn(this, k) ? this[k] : null; }, setItem(k, v) { this[k] = String(v); }, removeItem(k) { delete this[k]; } });
  const who = (u) => (u ? box.setItem("sb-x-auth-token", JSON.stringify({ user: { id: u }, access_token: "a.b.c" })) : box.removeItem("sb-x-auth-token"));
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: box });
  try {
    const O = await import("../public/js/skill/outfit.js"), { storedSession } = await import("../public/js/frame/cloud.js"), mine = { ...O.DEFAULT, jacket: "#e98fb5" };
    who("alder");
    assert.equal(storedSession()?.user, "alder");
    O.saveLocal(mine);
    assert.equal(O.localOutfit().jacket, "#e98fb5");
    who("birch");
    assert.equal(O.localOutfit(), null, "the next person starts with their own");
    who(null);
    O.saveLocal(mine);
    who("birch");
    assert.equal(O.localOutfit().jacket, "#e98fb5", "made with no account, it comes along");
  } finally {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: had });
  }
});

test("the practice log's spreadsheet has every session, also one with no skills", async () => {
  const { toCSV } = await import("../public/js/practice/log.js");
  const rows = toCSV({ sessions: [{ date: "2026-12-20", minutes: 75, rink: { name: "Kent" }, entries: [], note: "Three run-throughs" }] }, () => null).trim().split("\r\n");
  assert.equal(rows.length, 2);
  assert.match(rows[1], /^2026-12-20,Kent,75,,.*,Three run-throughs$/);
  assert.equal(rows[1].split(",").length, rows[0].split(",").length);
});

test("starting a club: the name waits for its own email when signing up gave no answer, and never keeps the email", async () => {
  const { keepStart, waitingStart, START_WAIT } = await import("../public/js/start/name.js");
  const m = new Map(), phone = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  keepStart("Night Blades", null, { phone, email: "Kim@Example.com" });
  assert.doesNotMatch(m.get(START_WAIT), /example/i);
  assert.equal(waitingStart("u1", { phone, email: "kim@example.com" }), "Night Blades");
  assert.equal(waitingStart("u2", { phone, email: "lee@example.com" }), null);
  assert.equal(waitingStart("u2", { phone }), null);
});

test("a theme alone isn't something to move into an account", async () => {
  const { recordCounts } = await import("../public/js/account/records.js");
  const m = new Map([["skatelodge.look.v1", "candy"], ["skatelodge.seasonmonth.v1", "7"], ["skatelodge.iceview.v1", "all"]]);
  assert.deepEqual(recordCounts({ get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => m.get(k) ?? null }, "2026-12-26"), { programs: 0, choices: 0 });
});

test("with a browser that blocks all site data, storage is empty instead of an error", async () => {
  const js = await read("public/js/early.js"), win = { addEventListener() {} };
  for (const k of ["localStorage", "sessionStorage"]) Object.defineProperty(win, k, { configurable: true, get() { throw new Error("SecurityError"); } });
  new Function("window", "document", "navigator", js)(win, { addEventListener() {} }, { userAgent: "" });
  assert.equal(win.localStorage.getItem("x"), null);
  assert.equal(win.sessionStorage.length, 0);
  assert.deepEqual(Object.keys(win.localStorage), []);
  assert.throws(() => win.localStorage.setItem("x", "1"), "pages can tell it isn't kept");
});

test("a paused account goes straight to deleting it, the one thing the database allows", async () => {
  assert.match(await read("public/js/account/wipe.js"), /else if \(deps\.paused\?\.\(\)\) check\("account"\)/);
  assert.match(await read("public/js/account.js"), /paused: \(\) => Boolean\(me\?\.profile\.closed_at\)/);
});

test("someone else signed in in another tab: every page that saves to the account starts again for them", async () => {
  for (const [f, title] of [["profile", "Edit profile"], ["pond", "Your pond"], ["map", "Rink map"], ["wardrobe", "Wardrobe"]]) assert.ok((await read(`public/js/${f}.js`)).includes(`onlyFor("${title}", () => {})`), f);
});

test("a check in whose answer was lost never says nobody sees you, and Just me always ends older sharing", async () => {
  const js = await read("public/js/map.js");
  assert.match(js, /unsure = !p \|\| Boolean\(p\.error\);\s+said = unsure \? `[^`]*friends may see you/);
  assert.match(js, /\$\("rm-nobody"\)\.hidden = mode !== "none" \|\| unsure;/);
  assert.match(js, /textContent = unsure \? "We couldn't tell if sharing started/);
  assert.match(js, /const ended = await gameCall\("end_presence"\);/);
});

test("a friend code whose answer was lost: the next try looks at who is a friend now, before saying it didn't work", async () => {
  const js = await read("public/js/friends.js");
  assert.match(js, /if \(lost && r && !r\.error && !r\.ok && r\.why === "code"\)/);
  assert.match(js, /lost = !r \|\| Boolean\(r\.error\);/);
  assert.match(js, /mateFor \? \{ \.\.\.history\.state, from: mateFor \} : history\.state/, "Back from their pond opens them again");
});

test("the club being started is found for a real sign-in, whose user has an empty phone number of its own", async () => {
  const { keepStart, waitingStart } = await import("../public/js/start/name.js");
  const m = new Map(), had = globalThis.localStorage;
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) } });
  try {
    keepStart("Night Blades", "u1");
    assert.equal(waitingStart("u1", { id: "u1", email: "kim@example.com", phone: "" }), "Night Blades");
  } finally {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: had });
  }
  for (const f of ["account", "start"]) assert.doesNotMatch(await read(`public/js/${f}.js`), /waitingStart\(user\.id, user\)/, "never the whole user as the options");
});

test("a box hidden behind its picture stays hidden: the drawn boxes' place gives way to any page's own", async () => {
  const css = await read("public/css/frame.css");
  assert.match(css, /:where\(input\[type="checkbox"\], input\[type="radio"\]\) \{[^}]*position: relative;/);
  assert.doesNotMatch(css, /:is\(input\[type="checkbox"\], input\[type="radio"\]\)[^{]*\{ appearance: none;[^}]*position:/);
});

test("the account's library asked for too early isn't an answer to keep", async () => {
  const had = globalThis.window, f = globalThis.fetch;
  try {
    globalThis.window = {};
    const { getClient } = await import("../public/js/account/client.js?early");
    assert.equal(await getClient(), null);
    globalThis.window.supabase = { createClient: () => ({ yes: true }) };
    globalThis.location ??= { pathname: "/" };
    globalThis.fetch = async () => ({ json: async () => ({ accounts: true, supabaseUrl: "x", publishableKey: "y" }) });
    assert.deepEqual(await getClient(), { yes: true });
  } finally {
    globalThis.window = had;
    globalThis.fetch = f;
  }
});

test("a long rink name with no spaces wraps at the top of a session (it pushed the whole page sideways)", async () => {
  const { readFileSync: rf } = await import("node:fs");
  const rule = /\.ss-at \{[^}]*\}/.exec(rf(new URL("../public/css/sessions.css", import.meta.url), "utf8"));
  assert.match(rule[0], /overflow-wrap: anywhere/);
});
