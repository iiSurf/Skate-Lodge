/* The club's calendar (0101; design/club-calendar.jpg, the owner's yes 2026-12-29). Who may change it is the database's to decide, and
   is tried in supabase/tests/club_calendar.sql. Every name here is made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { readFileSync } from "node:fs";
import { HOOKS, STUBS, PUBLIC, tick, El, makeDocument, makeWindow, buttonNamed } from "./sweep2-23-harness.mjs";
import * as C from "../public/js/team/caldays.js";
import { monthDays, plusDays, daysTo, KINDS, placeOf } from "../public/js/team/model.js";

register("data:text/javascript," + encodeURIComponent(HOOKS), import.meta.url, { data: { ...STUBS,
  auto: STUBS.auto.replace("async () => ({ ok: true })", "async (what, args) => { (globalThis.__asked ||= []).push([what, args]); return globalThis.__answers?.[what] ? globalThis.__answers[what](args) : null; }") } });
El.prototype.querySelectorAll = function (q) {
  const m = /^\[data-day\]$/.exec(q);
  return m ? this.findAll((n) => n.dataset?.day) : [];
};
El.prototype.prepend ||= function (...ns) {
  const old = this.children;
  this.children = [];
  this.append(...ns);
  this.children.push(...old);
};
globalThis.Option = class extends El {
  constructor(text, value, _, on) {
    super("option");
    Object.assign(this, { _text: text, value, selected: on });
  }
};
const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");
const css = read("css/calendar.css"), TODAY = "2027-01-13";
const ev = (day, title, more = {}) => ({ what: "date", ref: Math.abs(title.length * 31 + +day.slice(8)), kind: "other", title, day, last_day: null, at: null, until: null, place: null, ...more });

const light = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((n, c, i) => n + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => ([a, b] = [light(a), light(b)].sort((x, y) => y - x), (a + 0.05) / (b + 0.05));

test("the twelve colors: the database, the page and the styles have the same ones, and dark words can be read on every one", () => {
  const sql = readFileSync(new URL("../supabase/migrations/0101_club_calendar.sql", import.meta.url), "utf8"), names = C.COLOURS.map(([c]) => c), ink = /--ink: (#[0-9a-f]{6})/.exec(css)[1];
  assert.equal(names.length, 12);
  for (const [, list] of sql.matchAll(/colour (?:not )?in \(([^)]*)\)/g)) assert.deepEqual(list.match(/[a-z]+/g), names);
  for (const c of names) {
    const hex = new RegExp(`\\[data-c="${c}"\\] \\{ --ev: (#[0-9a-f]{6}); \\}`).exec(css)?.[1];
    assert.ok(hex && contrast(hex, ink) >= 4.5, `${c}: ${hex}`);
  }
  for (const [k] of [...KINDS, ["ice"]]) assert.ok(names.includes(C.KIND_COLOUR[k]), k);
  assert.equal(new Set(KINDS.map(([k]) => C.KIND_COLOUR[k])).size, 7, "each kind its own");
  assert.equal(C.colourOf({ kind: "practice", colour: null }), "orange");
  assert.equal(C.colourOf({ kind: "practice", colour: "sky" }), "sky");
  assert.equal(C.colourOf({ kind: "nonsense", colour: "x; }" }), "peach");
});

test("a week: longer events first, nothing on top of anything else, and one that carries on is cut at the edges", () => {
  const week = C.weekOf("2027-01-15"), trip = ev("2027-01-15", "Trip", { last_day: "2027-01-17" }), rows = [ev("2027-01-15", "Late", { at: "20:00:00" }), ev("2027-01-15", "Early", { at: "09:30:00" }), ev("2027-01-15", "All day"), trip, ev("2027-01-20", "Next week")];
  assert.deepEqual([week[0], week[6]], ["2027-01-10", "2027-01-16"]);
  const on = C.lanes(week, rows);
  assert.deepEqual(on.map((p) => [p.d.title, p.from, p.to, p.lane, p.begins, p.ends]), [["Trip", 5, 6, 0, true, false], ["All day", 5, 5, 1, true, true], ["Early", 5, 5, 2, true, true], ["Late", 5, 5, 3, true, true]]);
  assert.deepEqual(C.leftOver(on, 2), [0, 0, 0, 0, 0, 2, 0]);
  assert.deepEqual(C.lanes(C.weekOf("2027-01-17"), rows).map((p) => [p.d.title, p.from, p.to, p.begins, p.ends]), [["Trip", 0, 0, false, true], ["Next week", 3, 3, true, true]]);
});

test("what each view asks for never passes what the database answers (62 days), and this month looks past its end", () => {
  for (const today of ["2026-12-01", "2026-12-24", "2027-01-31", "2027-05-31", "2028-02-29"]) for (const view of ["month", "schedule"]) {
    const [from, to] = C.rangeOf(view, today, today), days = monthDays(today.slice(0, 7));
    assert.ok(from === days[0] && daysTo(from, to) <= 62 && to >= days.at(-1) && daysTo(today, to) >= 26, today);
  }
  assert.deepEqual(C.rangeOf("month", "2027-03-01", TODAY), ["2027-02-28", "2027-04-03"]);
  assert.deepEqual(C.rangeOf("week", TODAY, TODAY), ["2027-01-10", "2027-01-16"]);
  assert.equal(C.step("month", "2027-02-01", -1, TODAY), TODAY, "back to this month is back to today");
  assert.equal(C.step("month", "2027-01-31", 1, TODAY), "2027-02-01");
  assert.equal(C.step("week", TODAY, -1, TODAY), "2027-01-06");
});

test("the Schedule: from today in this month, an event under way is on today, and all of another month", () => {
  const rows = [ev("2027-01-02", "Over"), ev("2027-01-12", "Under way", { last_day: "2027-01-14" }), ev("2027-02-03", "Later"), ev("2027-01-13", "Tonight", { at: "20:00:00" })];
  assert.deepEqual(C.scheduleDays(rows, TODAY, TODAY).map(([d, on]) => [d, on.map((x) => x.title)]), [[TODAY, ["Under way", "Tonight"]], ["2027-02-03", ["Later"]]]);
  assert.deepEqual(C.scheduleDays(rows, "2027-02-01", TODAY).map(([d]) => d), ["2027-02-03"]);
});

test("times in words", () => {
  assert.equal(C.fromTo("15:15:00", "16:15:00"), "3:15 to 4:15 pm");
  assert.equal(C.fromTo("11:30:00", "12:30:00"), "11:30 am to 12:30 pm");
  assert.equal(C.fromTo("18:00:00", null), "6 pm");
  assert.equal(C.fromTo(null, null), "All day");
  assert.equal(C.timeShort("20:00:00"), "8:00");
  assert.deepEqual(C.whenLines(ev("2027-01-15", "Trip", { last_day: "2027-01-17", at: "18:00:00", until: "12:00:00" })), ["Fri, Jan 15 to Sun, Jan 17", "Starts 6 pm, ends 12 pm"]);
  assert.equal(C.underLine(ev("2027-01-15", "Trip", { last_day: "2027-01-17", place: "Rink A" }), "2027-01-15"), "Until Sunday, Rink A");
  assert.equal(C.underLine(ev("2027-01-15", "Trip", { last_day: "2027-01-17" }), "2027-01-15", true), "Until Sun");
});

/* ---------- the page itself, on the made-up browser ---------- */

let loads = 0;
const fresh = (path) => import(new URL(`${path}?cal=${++loads}`, PUBLIC).href);
function club(answers, at = {}) {
  makeWindow({ pathname: "/team" });
  makeDocument();
  globalThis.__answers = answers;
  globalThis.__asked = [];
  const t = { at: { club: 1, view: "calendar", id: null, month: null, ...at }, club: 1, name: "Edge Club", drawn: null, went: null, sent: null, gone: false, today: () => TODAY, say() {}, away() { t.gone = true; }, head: () => new El("span"),
    href: (v, i = null, m = null) => placeOf({ club: 1, view: v, id: i, month: m }), link: (text, v, i = null) => Object.assign(new El("a"), { _text: text, href: t.href(v, i) }),
    call: async (what, args) => answers[what](args), save: async (b, m, what, args) => ((t.sent = [what, args]), { ok: true, id: 9 }), go: (...a) => (t.went = a), draw: (o) => (t.drawn = o) };
  return t;
}
const all = (t) => [t.drawn.left, t.drawn.right].flat().filter(Boolean);
const said = (t) => all(t).map((n) => n.allText).join(" | ");
const days = [ev("2027-01-20", "Team dinner", { kind: "bonding", at: "18:30:00", until: "20:30:00" }), ev("2027-01-14", "Collegiate", { kind: "collegiate", at: "15:15:00", weekly: true })];

test("Create is on the page for the president alone, and the form's address opens nothing for anyone else", async () => {
  const { calendar, addDate } = await fresh("js/team/calendar.js");
  for (const can of [true, false]) {
    const answers = { club_calendar: () => ({ ok: true, can_edit: can, days }), club_fundraisers_list: () => null }, t = club(answers);
    await calendar(t);
    assert.match(said(t), /January/);
    assert.match(said(t), /Team dinner/);
    assert.equal(/Create/.test(said(t)), can);
    const f = club(answers, { view: "add-date" });
    await addDate(f);
    assert.deepEqual([Boolean(f.drawn), f.gone], [can, !can]);
  }
  const theirs = club({ club_date: () => ({ ok: true, can_edit: false, id: 4, kind: "other", title: "X", day: TODAY }) }, { view: "add-date", id: 4 });
  await addDate(theirs);
  assert.deepEqual([theirs.drawn, theirs.gone], [null, true]);
});

test("the form sends what was chosen: the end, a color only when it isn't the kind's own, and every week until a day", async () => {
  const { addDate } = await fresh("js/team/calendar.js"), t = club({ club_calendar: () => ({ ok: true, can_edit: true, days: [] }) }, { view: "add-date" });
  await addDate(t);
  const form = t.drawn.left[0], box = (label) => form.find((n) => n.attrs["aria-label"] === label), save = () => form.dispatch("submit");
  form.find((n) => n.tagName === "SELECT").value = "bonding"; // as a browser has it from the start
  box("Title").value = "Edge class";
  box("The day it starts").value = "2027-01-19";
  await box("The day it starts").dispatch("change");
  assert.equal(box("The day it ends").value, "2027-01-19", "the end follows");
  box("The time it starts").value = "19:00";
  await box("The time it starts").dispatch("change");
  assert.equal(box("The time it ends, if you know it").value, "20:00");
  await save();
  assert.deepEqual(t.sent, ["save_club_event", { p_club: 1, p_id: null, p_kind: "bonding", p_title: "Edge class", p_day: "2027-01-19", p_last: null, p_at: "19:00", p_until: "20:00", p_place: "", p_details: "", p_colour: null, p_weekly: null, p_all: false }]);
  assert.deepEqual(t.went, ["calendar", null, "Saved.", null]);
  t.sent = null;
  box("The time it ends, if you know it").value = "18:00";
  await save();
  assert.equal(t.sent, null, "it can't end before it starts");
  box("The time it ends, if you know it").value = "";
  await form.find((n) => n.attrs["aria-label"] === "Yellow").click();
  const weekly = form.findAll((n) => n.attrs.role === "switch")[1];
  weekly.checked = true;
  await weekly.dispatch("change");
  box("The last day it could be on").value = "2027-01-20";
  await save();
  assert.equal(t.sent, null, "a week on, at the least");
  box("The last day it could be on").value = "2027-03-09";
  await save();
  assert.deepEqual([t.sent[1].p_colour, t.sent[1].p_until, t.sent[1].p_weekly], ["yellow", null, "2027-03-09"]);
});

test("a last day out of range, hidden again, never stops Save (the sweep, 2026-12-29)", async () => {
  const { addDate } = await fresh("js/team/calendar.js"), t = club({ club_calendar: () => ({ ok: true, can_edit: true, days: [] }) }, { view: "add-date" });
  await addDate(t);
  const form = t.drawn.left[0], stop = form.find((n) => n.attrs["aria-label"] === "The last day it could be on"), weekly = form.findAll((n) => n.attrs.role === "switch")[1];
  assert.equal(stop.disabled, true);
  weekly.checked = true;
  await weekly.dispatch("change");
  assert.equal(stop.disabled, false);
  weekly.checked = false;
  await weekly.dispatch("change");
  assert.equal(stop.disabled, true);
});

test("a computer's Home in Week: one taken off leaves what's coming up too (the sweep, 2026-12-29)", async () => {
  club({});
  const was = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: true, addEventListener() {} });
  try {
    const { makeCalendar } = await fresh("js/team/grid.js");
    let on = [days[0]];
    const cal = makeCalendar({ today: () => TODAY, ask: async () => on, open() {}, start: { rows: on } }), list = () => cal.box.find((n) => /\bcal-list\b/.test(n.className)).allText;
    await buttonNamed(cal.box, /^Week$/).click();
    await tick(5);
    assert.match(list(), /Team dinner/);
    on = [];
    await cal.load();
    assert.doesNotMatch(list(), /Team dinner/);
  } finally {
    globalThis.matchMedia = was;
  }
});

test("a day tapped on a phone brings its list up from behind the bottom bar; on a computer nothing moves (2026-12-29)", async () => {
  const { makeCalendar } = await import("../public/js/team/grid.js"), was = globalThis.matchMedia;
  try {
    for (const [wide, less, moved] of [[false, false, ["smooth"]], [false, true, ["auto"]], [true, false, []]]) {
      globalThis.matchMedia = (q) => ({ matches: /reduced-motion/.test(q) ? less : wide, addEventListener() {} });
      const cal = makeCalendar({ today: () => TODAY, ask: async () => [ev(TODAY, "Pad skate")], open() {} }), went = [];
      await cal.load();
      const list = cal.box.findAll((n) => n.className === "cal-list")[0], day = () => cal.box.findAll((n) => n.dataset?.day === TODAY)[0];
      list.scrollIntoView = (o) => went.push(o.behavior);
      day().click();
      assert.equal(cal.at().picked, TODAY);
      day().click(); // the same day again: back to what's coming up, and the page stays where it is
      assert.equal(cal.at().picked, null);
      assert.deepEqual(went, moved);
    }
  } finally {
    globalThis.matchMedia = was;
  }
  assert.match(css, /max-width: 999\.98px\) \{ \.cal-list \{ scroll-margin-bottom/);
});

test("changing one that comes back asks which, and Cancel changes nothing", async () => {
  const { addDate } = await fresh("js/team/calendar.js"), t = club({ club_date: () => ({ ok: true, can_edit: true, id: 4, kind: "collegiate", title: "Collegiate", day: "2027-01-14", at: "15:15:00", until: "16:15:00", colour: null, repeats: { last: "2027-03-11", after: 8 } }) }, { view: "add-date", id: 4 });
  await addDate(t);
  const form = t.drawn.left[0], press = async (name) => {
    const going = form.dispatch("submit");
    await tick(5);
    const d = document.body.findAll((n) => n.tagName === "DIALOG").at(-1);
    assert.match(d.allText, /This one and the 8 after it/);
    await buttonNamed(d, name).click();
    await going;
  };
  assert.match(form.allText, /Every week until Thu, Mar 11/);
  await press(/Cancel/);
  assert.equal(t.sent, null);
  await press(/Only this one/);
  assert.equal(t.sent[1].p_all, false);
  await press(/after it/);
  assert.deepEqual([t.sent[1].p_all, t.sent[1].p_weekly, t.sent[1].p_id], [true, null, 4]);
});

test("one event: the pencil and the bin need both the page's word and the database's, and only a club's event has them", async () => {
  const { eventSheet } = await fresh("js/team/event.js");
  const open = async (d, can, says) => {
    club({ club_date: () => ({ ok: true, can_edit: says, id: 7, kind: "bonding", title: d.title, day: d.day, at: d.at, until: d.until, remind: {} }) });
    await eventSheet(d, new El("button"), { can, today: TODAY, href: () => "#x", changed() {} });
    return document.body.findAll((n) => n.tagName === "DIALOG").at(-1);
  };
  const has = (d) => ["Change", "Remove"].map((x) => Boolean(d.find((n) => n.attrs["aria-label"] === x)));
  assert.deepEqual(has(await open(days[0], true, true)), [true, true]);
  assert.deepEqual(has(await open(days[0], false, true)), [false, false]);
  assert.deepEqual(has(await open(days[0], true, false)), [false, false]);
  assert.deepEqual(has(await open({ ...days[0], what: "fundraiser" }, true, true)), [false, false]);
  const d = await open({ ...days[0], title: "<b>Dinner</b>" }, false, false);
  assert.match(d.allText, /<b>Dinner<\/b>.*6:30 to 8:30 pm/, "a title is words, never code");
});

test("Home: every club's events together, none when club life is off, and what this tab keeps goes at sign-out", async () => {
  const { askAll } = await fresh("js/home/calendar.js");
  club({ club_calendar: ({ p_club }) => (p_club === 1 ? { ok: true, can_edit: true, days: [days[0]] } : p_club === 2 ? { ok: true, can_edit: false, days: [days[1]] } : { error: true }) });
  assert.deepEqual((await askAll([{ id: 1 }, { id: 2 }, { id: 3 }], "2027-01-01", "2027-02-01")).rows.map((d) => [d.club, d.title]), [[1, "Team dinner"], [2, "Collegiate"]]);
  club({ club_calendar: () => ({ ok: false }) });
  assert.deepEqual(await askAll([{ id: 4 }], "2027-01-01", "2027-02-01"), { none: true });
  club({ club_calendar: () => ({ error: true }) });
  assert.equal(await askAll([{ id: 5 }], "2027-01-01", "2027-02-01"), null);
  const home = read("js/home/club.js"), gone = read("js/account/clear.js");
  assert.match(home.slice(home.indexOf("function clear()"), home.indexOf("/* told(")), /noCal\(\);/);
  for (const k of ["skatelodge.homecal.v1", "skatelodge.calview.v1"]) assert.ok(gone.includes(`"${k}"`), k);
  /* Every sign-out, not only "Sign out and clear" (the separate review, 2026-12-29). */
  const { forgetClub } = await import("../public/js/account/clear.js"), went = [];
  forgetClub({ removeItem: (k) => went.push(k) });
  assert.deepEqual(went, ["skatelodge.homeclub.v1"]);
  const account = read("js/account.js");
  for (const id of ["signout", "signout-all"]) assert.match(account.slice(account.indexOf(`$("${id}").addEventListener`)).split("\n});")[0], /forgetClub\(\);/, id);
  assert.match(home, /if \(!me\) return forgetClub\(\)/);
  assert.match(home.slice(home.indexOf("function clear()"), home.indexOf("/* told(")), /forgetClub\(\);/);
  assert.match(read("js/home/room.js"), /if \(signedIn && read\("homecal"\)\) room\.push\("cal"\);/);
});
