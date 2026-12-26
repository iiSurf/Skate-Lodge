/* Sweep 6 (2026-12-25): the clubs' pages, Jump Lab, the coach's page and the music room. The real page code on the made-up
   browser of tests/sweep2-23-harness.mjs; each test fails without its fix. Every name is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { readFileSync } from "node:fs";
import { HOOKS, STUBS, PUBLIC, tick, until, El, makeDocument, makeWindow, madeUpPose, savedJump, buttons, buttonNamed } from "./sweep2-23-harness.mjs";

register("data:text/javascript," + encodeURIComponent(HOOKS.replace('[["/js/account/auto.js", "auto"]', '[["/js/account/auto.js", "auto"], ["/js/music/store.js", "music"]')), import.meta.url, { data: {
  ...STUBS,
  auto: STUBS.auto.replace("async () => ({ ok: true })", "async (what, args) => (globalThis.__answers?.[what] ? globalThis.__answers[what](args) : null)").replace("autoSync = async () => null", "autoSync = async (o) => void (globalThis.__sync = o)")
    + "export const forgetProgram = () => {};",
  music: `
    const M = () => globalThis.__music;
    export const getMusic = async (id) => M().get(id) || null;
    export const putMusic = async (id, file, sec) => void M().set(id, { blob: file, name: file.name, sec, saved: String(Math.random()) });
    export const dropMusic = async (id) => void M().delete(id);
    export const dropAllMusic = async () => M().clear();
    export const pruneMusic = async () => 0;
    export const musicIds = async () => new Set(M().keys());
    export const lengthOf = async () => 100;`,
} });
El.prototype.querySelectorAll ||= () => [];
Object.defineProperty(El.prototype, "childNodes", { configurable: true, get() { return this.children; } });
let loads = 0;
const fresh = (path) => import(new URL(`${path}?s6=${++loads}`, PUBLIC).href);

/* ---------- club life ---------- */

const M = await import("../public/js/team/model.js");
const { firstWord } = await import("../public/js/club/names.js");
const DAY = "2026-12-24";
/* What a screen is given (js/team.js), with the answers it asks for and what it last drew. */
function club(answers, { view = "calendar", id = null, month = null, mine = null, today = DAY } = {}) {
  makeWindow({ pathname: "/team" });
  makeDocument();
  globalThis.__answers = answers;
  const t = {
    at: { club: 1, view, id, month }, club: 1, name: "Edge Club", held: { mine, names: new Map() }, went: null, drawn: null,
    who: (u, other = u) => other, small: () => "", full: (u) => u, first: firstWord, head: () => new El("span"), today: () => today, say() {}, away() {}, redraw: async () => null,
    href: (v, i = null, m = null) => M.placeOf({ club: 1, view: v, id: i, month: m }),
    link: (text) => Object.assign(new El("a"), { _text: text }),
    call: async (what, args) => answers[what](args), save: async () => ({ id: 9 }), go: (...a) => (t.went = a), draw: (o) => (t.drawn = o),
  };
  return t;
}
const words = (t) => [t.drawn.left, t.drawn.right].flat().filter(Boolean).map((n) => n.allText).join(" | ");
const sale = (more) => ({ id: 1, name: "Donut sale", place: "HUB", day: "2026-12-20", from: "13:00:00", until: "15:00:00", each: 60, mine: 1, my_from: "13:00:00", open: 0, over: true, ...more });
const term = (more) => ({ term: "winter", starts: "2026-12-10", ends: "2027-03-15", needed: 600, served: 45, waiting: 0, ...more });

test("Fundraisers says your hours as the Club page does, and gives a goal only to someone who has one", async () => {
  const { fundraisers } = await fresh("js/team/fundraisers.js");
  const line = async (h) => {
    const t = club({ club_fundraisers_list: () => ({ ok: true, can_run: false, list: [] }), my_hours: () => h });
    await fundraisers(t);
    return words(t);
  };
  assert.match(await line({ on_team: true, now: "winter", quarters: [term()] }), /45 min of 10 h this winter/);
  assert.match(await line({ on_team: true, now: "winter", quarters: [term({ served: 150 })] }), /2½ of 10 h this winter/);
  const none = await line({ on_team: false, now: "winter", quarters: [term()] });
  assert.match(none, /45 min this winter/);
  assert.doesNotMatch(none, / of /, "no goal for someone who isn't on the team");
  assert.match(await line({ on_team: false, now: "winter", quarters: [term({ served: 0 })] }), /Hours you've volunteered/);
  assert.match(await line(null), /Hours you've volunteered/);
});

test("a past fundraiser says You came only once the board said so, and before 0085 only that you signed up", async () => {
  const { fundraisers } = await fresh("js/team/fundraisers.js");
  const line = async (f) => {
    const t = club({ club_fundraisers_list: () => ({ ok: true, can_run: false, list: [sale(f)] }), my_hours: () => null });
    await fundraisers(t);
    return words(t);
  };
  for (const f of [{}, { came: false }, { came: null }]) {
    const said = await line(f);
    assert.doesNotMatch(said, /You came/, JSON.stringify(f));
    assert.match(said, /Signed up, 1:00 pm/);
  }
  assert.match(await line({ came: true }), /You came/);
});

test("someone under 18 is told the very word the club sees", async () => {
  const { fundraiser } = await fresh("js/team/fundraisers.js");
  const slot = (n, more) => ({ n, from: "13:00:00", until: "14:00:00", taken: 0, who: [], mine: false, started: false, ...more });
  const f = { ...sale({ over: false, day: "2026-12-30" }), people: 2, can_type: false, can_run: false, came: [], remind: {}, slots: [slot(0), slot(1, { taken: 1, mine: true, who: [{ me: true, username: "mj_edges", name: "Mary" }] })] };
  const t = club({ fundraiser: () => f, my_hours: () => null }, { view: "fundraiser", id: 1, mine: "Mary-Jane Lee" });
  const open = async (i) => {
    await fundraiser(t);
    const row = t.drawn.left[0].findAll((n) => n.attrs["aria-expanded"])[i];
    await row.click();
    await fundraiser(t);
    return words(t);
  };
  assert.match(await open(0), /Your club sees you here as Mary\./);
  const mine = await open(1);
  assert.match(mine, /Mary \(you\)/);
  assert.doesNotMatch(mine, /Mary-Jane/);
});

test("That morning is when it really rings: 7:00, or an hour before something that starts before 8:00", async () => {
  const at = (day, time) => { const p = M.placeInTime(M.morningOf(day, time)); return `${p.day} ${p.time}`; };
  assert.equal(at("2026-12-30", "06:30:00"), "2026-12-30 05:30");
  assert.equal(at("2026-12-30", "07:59"), "2026-12-30 06:59");
  for (const t of ["08:00:00", "18:30", null, undefined]) assert.equal(at("2026-12-30", t), "2026-12-30 07:00", String(t));
  assert.equal(at("2026-12-30", "00:30:00"), "2026-12-29 23:30");
  const { remindCard } = await fresh("js/team/parts.js"), real = Date.now;
  const card = (now, time) => {
    club({});
    Date.now = () => Date.parse(M.momentOf(...now));
    try {
      return remindCard({ what: "date", id: 1, day: "2026-12-30", at: time, today: now[0], remind: {} });
    } finally {
      Date.now = real;
    }
  };
  assert.match(card(["2026-12-29", "19:00"], "06:30:00").allText, /That morning, 5:30 am/);
  assert.match(card(["2026-12-29", "19:00"], "10:00:00").allText, /That morning, 7 am/);
  assert.match(card(["2026-12-29", "19:00"], "00:30:00").allText, /The night before, 11:30 pm/);
  const late = card(["2026-12-30", "05:45"], "06:30:00");
  assert.match(late.allText, /Too late for the usual reminder/);
  assert.equal(buttons(late).find((b) => b.dataset.lead === "morning").disabled, true, "it has rung already, though it isn't 7 yet");
  assert.equal(buttons(card(["2026-12-30", "05:45"], "10:00:00")).find((b) => b.dataset.lead === "morning").disabled, false);
  /* All three pages say when it starts. */
  for (const [f, what] of [["calendar", "date"], ["fundraisers", "fundraiser"], ["orders", "order"]]) assert.match(readFileSync(new URL(`js/team/${f}.js`, PUBLIC), "utf8"), new RegExp(`remindCard\\(\\{ what: "${what}",[^}]* at: `), f);
});

test("an order sent on another device is what this one shows, and choices not sent yet stay", async () => {
  const { order } = await fresh("js/team/orders.js");
  const o = { id: 4, name: "Team clothes", open: true, sent: false, closes: "2027-01-10T05:00:00Z", mine: {}, can_run: false,
    items: [{ id: 1, side: "women", name: "Jacket", cents: 6200, sizes: ["S", "M"] }, { id: 2, side: "women", name: "Leggings", cents: 3800, sizes: ["S", "M"] }] };
  const t = club({ club_order: () => structuredClone(o), club_roster: () => null }, { view: "order", id: 4 });
  const sizes = () => t.drawn.left.filter(Boolean).at(-1).findAll((n) => n.tagName === "BUTTON" && n.attrs["aria-pressed"] === "true").map((b) => b.textContent);
  await order(t);
  assert.deepEqual(sizes(), []);
  await t.drawn.left.filter(Boolean).at(-1).findAll((n) => n.textContent === "M" && n.tagName === "BUTTON")[1].click();
  await order(t);
  assert.deepEqual(sizes(), ["M"], "not sent yet, and still chosen when it's drawn again");
  Object.assign(o, { sent: true, mine: { 1: "S" } });
  await order(t);
  assert.deepEqual(sizes(), ["S"]);
  assert.equal(buttonNamed(t.drawn.right.filter(Boolean)[1], /./)?.hidden ?? true, true, "nothing to send, and nothing to cancel by mistake");
});

test("Back from a date goes to the month it was opened from; the calendar itself opens on this month", async () => {
  const { calendar, date } = await fresh("js/team/calendar.js");
  const answers = { club_calendar: () => ({ ok: true, can_edit: false, days: [] }), club_fundraisers_list: () => null, club_date: () => ({ id: 3, kind: "other", title: "Feb Classic", day: "2027-02-12", remind: {} }) };
  const see = (month) => club(answers, { month });
  await calendar(see("2027-02"));
  const t = club(answers, { view: "date", id: 3 });
  await date(t);
  assert.equal(t.href(...[].concat(t.drawn.back)), "#c=1&v=calendar&m=2027-02");
  const plain = see(null);
  await calendar(plain);
  assert.match(plain.drawn.hero[1].allText, /December/);
  await date(t);
  assert.equal(t.href(...[].concat(t.drawn.back)), "#c=1&v=calendar", "from this month, an address that still means this month tomorrow");
});

/* ---------- Jump Lab ---------- */

const IDS = new Set([...readFileSync(new URL("jumplab.html", PUBLIC), "utf8").matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
async function jumpLab(jumps = []) {
  const doc = makeDocument({ ids: IDS, lists: { "[data-outcome]": ["landed", "fell"].map((o) => Object.assign(new El("button"), { dataset: { outcome: o } })) } });
  makeWindow();
  globalThis.fetch = async () => { throw new TypeError("no signal"); };
  for (const id of ["step-find", "step-who", "step-replay", "step-result", "step-save", "status", "history-clear", "send-coach", "cc-kept"]) doc.getElementById(id).hidden = true;
  globalThis.__jl = { tracker: { pose: (k) => madeUpPose(k) }, history: { jumps, clips: new Map(), next: jumps.length + 1 }, forgot: [] };
  const page = await fresh("js/jumplab.js");
  await tick(30);
  return Object.assign((id) => doc.getElementById(id), { page });
}
const box = (type, ...parts) => {
  const body = Buffer.concat(parts), head = Buffer.alloc(8);
  head.writeUInt32BE(8 + body.length, 0);
  head.write(type, 4, "latin1");
  return Buffer.concat([head, body]);
};
function clipFile() {
  const hdlr = Buffer.alloc(24), mdhd = Buffer.alloc(24), stts = Buffer.alloc(16);
  hdlr.write("vide", 8, "latin1");
  mdhd.writeUInt32BE(600, 12);
  stts.writeUInt32BE(1, 4), stts.writeUInt32BE(600, 8), stts.writeUInt32BE(10, 12);
  return Object.assign(new Blob([box("ftyp", Buffer.alloc(8)), box("moov", box("trak", box("mdia", box("hdlr", hdlr), box("mdhd", mdhd), box("minf", box("stbl", box("stts", stts))))))]), { name: "clip.mov", lastModified: Date.now() - 86400000 });
}
async function track($) {
  $("find-at").value = "0";
  await $("find-go").click();
  await until(() => $("who-note").textContent.includes("found"), "step 3");
  await $("who-canvas").dispatch("click", { clientX: 50, clientY: 55 });
  await until(() => !$("step-save").hidden, "the result");
}
async function openClip($) {
  $("file").files = [clipFile()];
  await $("file").dispatch("change");
  await until(() => !$("step-find").hidden, "step 2");
}

test("a note and how it went stay with their own jump: the next clip starts without them", async () => {
  const $ = await jumpLab(), went = document.querySelectorAll("[data-outcome]"), kept = () => globalThis.__jl.history.jumps;
  await openClip($);
  await track($);
  $("save-jump").value = "salchow";
  $("save-level").value = "1";
  $("save-note").value = "Free leg swung";
  await went[0].click();
  /* The same clip tracked again keeps what was typed. */
  await track($);
  assert.equal($("save-note").value, "Free leg swung");
  await $("save-form").dispatch("submit");
  await until(() => kept().length === 1, "the first save");
  assert.equal(kept()[0].note, "Free leg swung");
  await openClip($);
  await track($);
  assert.equal($("save-note").value, "");
  assert.deepEqual(went.map((b) => b.attrs["aria-checked"]), ["false", "false"]);
  assert.equal($("save-jump").value, "salchow", "the same jump again is one less thing to choose");
  await $("save-form").dispatch("submit");
  assert.equal(kept().length, 1, "how it went is asked for again");
  await went[1].click();
  await $("save-form").dispatch("submit");
  await until(() => kept().length === 2, "the second save");
  assert.deepEqual([kept()[1].note, kept()[1].outcome], ["", "fell"]);
});

test("a jump has one number of turns, on its page and in the bars; one saved without it has its range's middle", async () => {
  const { page } = await jumpLab(), { turnsOf, rangeWords } = await import("../public/js/jump/tiles.js");
  const a = savedJump(1), b = savedJump(2, { savedAt: "2026-12-11T18:05:00.000Z" });
  a.measured = { ...a.measured, turnsLow: 1, turnsHigh: 2, turns: 1.1 };
  b.when = "2026-12-11T18:00";
  delete (b.measured = { ...b.measured, turnsLow: 1, turnsHigh: 2 }).turns;
  assert.deepEqual(page.lastSeven([a, b], "salchow", 1).map((x) => x.n), [1, 1.5]);
  assert.deepEqual([a, b].map((j) => turnsOf(j.measured)), [1, 1.5]);
  /* A clip sent to a coach carries only the range, so the coach's list says the range. */
  const js = readFileSync(new URL("js/coachclip/coach.js", PUBLIC), "utf8");
  assert.match(js, /rangeWords\(\+c\.turns_low, \+c\.turns_high\)/);
  assert.deepEqual([[0.5, 1], [1, 2], [0.5, 0.6], [1.5, 2.5]].map(([a, b]) => rangeWords(a, b)), ["½ to 1 turn", "1 to 2 turns", "½ turn", "1½ to 2½ turns"]);
  assert.doesNotMatch(js, /turnWords/);
});

/* ---------- the music room and the planner ---------- */

const KEY = "skatelodge.programs.v1";
const prog = (id, name, more = {}) => ({ id, name, kind: "free", lengthSec: 100, path: [], elements: [], moments: [], runs: [], updated: "2026-12-01T00:00:00.000Z", ...more });
const file = (name, saved = name) => ({ blob: new Blob([name]), name, sec: 100, saved });
async function room(path, programs, music, { hash = "", wide = true } = {}) {
  const doc = makeDocument(), on = {};
  makeWindow({ pathname: `/${path}` });
  doc.addEventListener = (t, f) => (on[t] ||= []).push(f);
  globalThis.addEventListener = (t, f) => (on[t] ||= []).push(f);
  globalThis.matchMedia = (q) => ({ matches: wide && /min-width/.test(q), addEventListener() {} });
  globalThis.scrollTo = () => {};
  globalThis.__music = new Map(music);
  globalThis.__songs = [];
  globalThis.Audio = class extends El {
    paused = true;
    constructor(src) { super("audio"); if (src) this.src = src; globalThis.__songs.push(this); }
    load() {}
    pause() { this.paused = true; }
    play() { return (this.paused = false), Promise.resolve(); }
  };
  const put = (list) => localStorage.setItem(KEY, JSON.stringify({ schema: 1, programs: list }));
  put(programs);
  location.hash = hash;
  globalThis.history = { pushState: (_a, _b, h) => (location.hash = String(h).startsWith("#") ? h : ""), replaceState: (_a, _b, h) => (location.hash = h) };
  await fresh(`js/${path}.js`);
  await tick(40);
  const main = doc.getElementById("main");
  return {
    put, main, title: () => doc.getElementById("mr-title").textContent,
    fire: async (type, ev = {}) => { for (const f of on[type] || []) await f(ev); await tick(40); },
    act: async (act) => { await main.dispatch("click", { target: { closest: (q) => (q === "[data-act]" ? { dataset: { act }, disabled: false } : null) } }); await tick(40); },
  };
}
const today = () => new Date().toLocaleDateString("en-CA");

test("the program open on a computer stays open, with its own music, when another one is skated elsewhere", async () => {
  const list = [prog("a", "First Light", { runs: [[today(), 1, 0, 0]] }), prog("b", "Northern Lights")];
  const later = [prog("a", "First Light"), prog("b", "Northern Lights", { runs: [[today(), 5, 0, 0]] })];
  for (const [how, ev] of [["storage", { key: KEY }], ["pageshow", { persisted: true }], ["sync"]]) {
    const r = await room("music", list, [["a", file("a.mp3")], ["b", file("b.mp3")]]);
    assert.equal(r.title(), "First Light", how);
    r.put(later);
    if (how === "sync") await globalThis.__sync.onChanged(), await tick(40);
    else await r.fire(how, ev);
    assert.equal(r.title(), "First Light", how);
    assert.match(r.main.innerHTML, /<b>a\.mp3<\/b>/, how);
    /* Deleted elsewhere: the next one opens, with its own music and not the last one's. */
    r.put([later[1]]);
    if (how === "sync") await globalThis.__sync.onChanged(), await tick(40);
    else await r.fire(how, ev);
    assert.equal(r.title(), "Northern Lights", how);
    assert.match(r.main.innerHTML, /<b>b\.mp3<\/b>/, how);
    /* Its file changed on another page. */
    globalThis.__music.set("b", file("new cut.mp3"));
    await r.fire("pageshow", { persisted: true });
    assert.match(r.main.innerHTML, /<b>new cut\.mp3<\/b>/, how);
  }
});

test("a computer opens the program skated last, not one that has never been skated", async () => {
  const r = await room("music", [prog("a", "First Light", { runs: [[today(), 1, 0, 0]] }), prog("b", "Brand New", { updated: "2026-12-20T00:00:00.000Z" })], [["a", file("a.mp3")], ["b", file("b.mp3")]]);
  assert.equal(r.title(), "First Light");
});

test("Remove all music takes the open program's too", async () => {
  const r = await room("music", [prog("a", "First Light")], [["a", file("a.mp3")]]);
  assert.match(r.main.innerHTML, /a\.mp3/);
  await r.act("drop-all");
  assert.doesNotMatch(r.main.innerHTML, /a\.mp3/);
  assert.match(r.main.innerHTML, /All program music is removed from this device\./);
  assert.doesNotMatch(document.getElementById("mr-hero").innerHTML, /data-act="start"/);
});

test("Watch reads its music again after the page was left for the music room", async () => {
  const r = await room("programs", [prog("a", "First Light", { path: [[20, 20], [100, 50]] })], [["a", file("a.mp3")]], { hash: "#p=a&v=watch" });
  assert.equal(globalThis.__songs.length, 1);
  globalThis.__music.set("a", file("new cut.mp3"));
  await r.fire("pageshow", { persisted: true });
  assert.equal(globalThis.__songs.length, 2, "the new file, not the one from before");
});

/* ---------- a page left open overnight ---------- */

test("left open overnight, Programs says today and not tomorrow, but not over a sheet or a half typed moment", async () => {
  const real = globalThis.Date, day = (n) => new real(real.now() + n * 86400000).toLocaleDateString("en-CA");
  const r = await room("programs", [prog("a", "First Light", { event: "Winter Classic", eventDate: day(1) })], [], { hash: "#p=a" });
  const says = () => document.getElementById("pg-what").textContent;
  assert.match(says(), /Winter Classic tomorrow/);
  let off = 86400000;
  globalThis.Date = class extends real {
    constructor(...a) { a.length ? super(...a) : super(real.now() + off); }
    static now() { return real.now() + off; }
  };
  try {
    document.querySelector = (q) => (/dialog\[open\]/.test(q) ? new El("dialog") : null);
    await r.fire("visibilitychange");
    assert.match(says(), /tomorrow/, "not over an open sheet");
    document.querySelector = () => null;
    document.getElementById("mom-text").value = "Drums";
    await r.fire("visibilitychange");
    assert.match(says(), /tomorrow/, "not while a moment is being typed");
    document.getElementById("mom-text").value = "";
    await r.fire("visibilitychange");
    assert.match(says(), /Winter Classic today/);
  } finally {
    globalThis.Date = real;
  }
});

test("the club's pages, the music room and the coach's page notice a new day, each by the right clock", () => {
  const js = (f) => readFileSync(new URL(`js/${f}`, PUBLIC), "utf8");
  assert.match(js("team.js"), /onNewDay\([\s\S]*?\}, \(\) => placeInTime\(Date\.now\(\)\)\.day\);/, "the club's own day");
  assert.match(js("team.js"), /!document\.querySelector\("dialog\[open\], #view form :is\(input, textarea, select\)"\)/, "never over something being filled in");
  assert.match(js("club.js"), /drawLife\(id, \(\) => current === id, club\.members\.length, \{ again: true \}\)/);
  assert.match(js("team/doors.js"), /if \(again && !r\?\.ok\) return false;/, "with no signal, what's there stays");
  assert.match(js("music.js"), /onNewDay\(\(\) => \(state\.mode \|\| document\.querySelector\("dialog\[open\]"\) \? false/);
  assert.match(js("coach.js"), /onNewDay\(async/);
});
