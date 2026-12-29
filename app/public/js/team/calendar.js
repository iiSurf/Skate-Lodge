/* The club's calendar page, one event's own page, and the president's Add an event (design/club-calendar.jpg, the owner's yes
   2026-12-29). The calendar itself is team/grid.js, the same one as on Home. Only the president adds, changes or removes, and the
   database is what decides that (0101). */
import { el, button } from "../messages/el.js";
import { gameCall } from "../account/auto.js";
import { icon } from "../frame/icons.js";
import { KINDS, kindWord, plusDays, dayBrief, clock, daysTo, no } from "./model.js";
import { COLOURS, KIND_COLOUR, colourOf, rangeOf } from "./caldays.js";
import { makeCalendar, miniMonth } from "./grid.js";
import { eventSheet, whichOnes, takeOff, repeatWords } from "./event.js";
import { likes, keepLikes } from "./likes.js";
import { phoneSheet, oneDate } from "./phone.js";
import { wasThere, whoCame } from "./came.js";
import { note, input, select, said, remindCard, check, soft } from "./parts.js";

let kept = null; // the day chosen in the month, for coming back from an event
let shown = null; // the month last shown when it isn't this one, so Back from an event goes to it
const back = () => ["calendar", null, shown];

export async function calendar(t) {
  const today = t.today(), like = likes(), month = t.at.month || today.slice(0, 7), day = kept?.slice(0, 7) === month ? kept : month === today.slice(0, 7) ? today : `${month}-01`;
  const [from, to] = rangeOf(like.view, day, today);
  const [r, sales] = await Promise.all([t.call("club_calendar", { p_from: from, p_to: to }), gameCall("club_fundraisers_list", { p_club: t.club }).catch(() => null)]);
  if (!r) return;
  const place = (d) => (shown = d.slice(0, 7) === t.today().slice(0, 7) ? null : d.slice(0, 7));
  place(day);
  const signed = new Set((sales?.ok ? sales.list : []).filter((f) => f.mine).map((f) => f.id)), mine = (d) => d.what === "fundraiser" && signed.has(d.ref);
  const add = (d = null) => {
    const a = t.link("Add an event", "add-date", null, "btn btn--plain sf-wide");
    if (d) a.addEventListener("click", () => (kept = d));
    return a;
  };
  let ice = null, mini = null;
  const cal = makeCalendar({
    today: t.today, panel: "phone", start: { view: like.view, day, rows: r.days, picked: kept === day && t.at.month ? kept : null },
    async ask(from, to) {
      const x = await gameCall("club_calendar", { p_club: t.club, p_from: from, p_to: to });
      return x?.ok ? x.days : null;
    },
    open: (d, from) => eventSheet(d, from, { can: r.can_edit, today: t.today(), href: t.href, signed: mine(d), changed: (words) => (cal.load(), t.say(words)) }),
    shows: (d) => (d.what === "ice" ? like.ice : !like.off.has(d.kind)),
    extra: () => ice || [],
    end: (d) => mine(d) && soft("Signed up"),
    day: (d) => r.can_edit && add(d),
    moved(s) {
      kept = s.picked || (s.view === "week" ? s.day : null);
      place(s.day);
      t.month?.(shown);
      if (s.view !== like.view) keepLikes(Object.assign(like, { view: s.view }));
      drawMini();
    },
  });
  /* ---------- beside it ---------- */
  function drawMini() {
    const now = miniMonth(cal.at().day, t.today(), (d) => cal.go(d));
    mini?.replaceWith(now);
    mini = now;
  }
  drawMini();
  const tickOf = (name, colour, on, change, sub = null) => {
    const [l, i] = check(name, on, sub);
    l.classList.add("cal-check");
    l.dataset.c = colour;
    i.addEventListener("change", () => {
      change(i.checked);
      keepLikes(like);
      cal.draw();
    });
    return l;
  };
  const withIce = async () => {
    if (ice || !like.ice) return;
    ice = [];
    ice = await myIce(t.today()).catch(() => null);
    if (cal.box.isConnected) ice ? cal.draw() : t.say("Your ice couldn't load. Try again in a minute.");
  };
  const group = (title, ...kids) => {
    const g = el("div", "cal-kinds"), h = el("h2", null, title);
    g.append(h, ...kids);
    return g;
  };
  const phone = button(null, "btn btn--card sf-wide", (e) => phoneSheet(t, e.currentTarget)), create = r.can_edit && t.link("Create", "add-date", null, "cal-new");
  phone.append(icon("phone"), "Add to my calendar");
  if (create) create.prepend(icon("plus"));
  t.draw({ over: "", title: "Calendar", scene: "cal", left: [create, mini, group("Club calendar", ...KINDS.map(([k, name]) => tickOf(name, KIND_COLOUR[k], !like.off.has(k), (on) => (on ? like.off.delete(k) : like.off.add(k))))),
    group("Just for me", tickOf("My Ice", KIND_COLOUR.ice, like.ice, (on) => ((like.ice = on), withIce()), "This week and next")), phone], right: [cal.box] });
  withIce();
}
const myIce = async (today) => (await import("./mine.js")).myIce(today);

export async function date(t) {
  const d = await t.call("club_date", { p_id: t.at.id }, false);
  if (!d) return;
  const over = (d.last_day || d.day) < t.today(), r = over && d.kind !== "registration" ? await t.call("event_came", { p_what: "date", p_ref: d.id }, false) : {};
  if (!r) return;
  const was = await wasThere(r.mine), came = whoCame(t, d, r), when = el("p", "tm-when");
  when.append(el("b", null, dayBrief(d.day)), el("span", null, [d.last_day && `to ${dayBrief(d.last_day)}`, d.at && clock(d.at), d.until && `${d.last_day ? "ends" : "to"} ${clock(d.until)}`, d.place].filter(Boolean).join(", ") || kindWord(d.kind)));
  t.draw({ over: kindWord(d.kind), title: d.title, back: back(), scene: "take", hero: [when], left: [d.repeats?.last > d.day && note(repeatWords(d.repeats)), d.details && el("p", "lk-card tm-lines tm-pad", d.details), d.can_edit && t.link("Change or remove it", "add-date", d.id, "btn btn--card sf-wide")],
    right: over ? (was.length || came.length ? [...came, ...was] : [note("This is over.")]) : [remindCard({ what: "date", id: d.id, day: d.day, at: d.at, today: t.today(), remind: d.remind }), oneDate({ what: "date", ref: d.id, title: d.title, day: d.day, last_day: d.last_day, at: d.at, until: d.until, place: d.place })] });
}

const shift = (time, min) => {
  const [h, m] = time.split(":").map(Number), n = h * 60 + m + min;
  return n > 0 && n < 1440 ? `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}` : null;
};
const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
let rowN = 0;
/* A line of the form: its picture, its name, and what's typed or chosen at the end. */
function line(name, text, ...controls) {
  const r = el("div", "cal-f"), l = el(controls.length === 1 ? "label" : "span", "cal-f-name", text), end = el("span", "cal-f-end");
  r.append(name ? icon(name) : el("i"), l, end);
  end.append(...controls);
  if (controls.length === 1) l.htmlFor = controls[0].id = `cal-f${++rowN}`;
  return r;
}
const toggle = (on) => {
  const i = el("input", "lk-switch");
  i.type = "checkbox";
  i.setAttribute("role", "switch");
  i.checked = on;
  return i;
};
/* Screen 5: the words, its kind, when it starts and ends, whether it comes back every week, where, a color and details. */
export async function addDate(t) {
  const { id } = t.at, today = t.today(), r = id ? await t.call("club_date", { p_id: id }, false) : await t.call("club_calendar", { p_from: today, p_to: today });
  if (!r) return;
  if (!r.can_edit) return t.away(); // the president's alone; the database says no to anyone else's save too
  const d = id ? r : { kind: "bonding", day: kept && kept >= today ? kept : today, at: "18:00", until: "19:00" };
  const f = el("form", "stack cal-form"), card = el("section", "lk-card cal-fs"), msg = said(), save = el("button", "btn sf-wide", "Save"), row = el("div", "sf-btns");
  const title = input("text", d.title, { max: 60, need: true, place: "Add a title", label: "Title" }), kind = select(KINDS.map(([k, , one]) => [k, one]), d.kind), all = toggle(!d.at);
  const day = input("date", d.day, { need: true, label: "The day it starts" }), at = input("time", d.at?.slice(0, 5) || "", { label: "The time it starts" }), last = input("date", d.last_day || d.day, { need: true, label: "The day it ends" }), until = input("time", d.until?.slice(0, 5) || "", { label: "The time it ends, if you know it" });
  const weekly = toggle(false), stop = input("date", plusDays(d.day, 70), { label: "The last day it could be on" }), place = input("text", d.place, { max: 80, place: "Add a place", label: "Where" }), more = input("area", d.details, { max: 500, place: "Add details", label: "Details" });
  let colour = d.colour || null, was = { day: d.day, at: at.value };
  title.className = "cal-f-title";
  save.type = "submit";
  /* An event with no color of its own has its kind's. */
  const named = el("span", "cal-f-end"), picks = el("div", "cal-colours"), paint = () => {
    const now = colour || colourOf({ kind: kind.value });
    named.textContent = COLOURS.find(([c]) => c === now)[1];
    for (const b of picks.children) b.setAttribute("aria-pressed", String(b.dataset.c === now));
  };
  picks.setAttribute("role", "group");
  picks.setAttribute("aria-label", "Color");
  picks.append(...COLOURS.map(([c, name]) => {
    const b = button(null, null, () => ((colour = c === KIND_COLOUR[kind.value] ? null : c), paint()), name);
    b.dataset.c = c;
    b.append(icon("check"));
    return b;
  }));
  kind.addEventListener("change", paint);
  paint();
  const colours = el("div", "cal-f"), stops = line(null, "Until", stop), words = id && d.repeats ? line("loop", repeatWords(d.repeats)) : line("loop", "Every week", weekly);
  colours.append(icon("palette"), el("span", "cal-f-name", "Color"), named);
  const times = () => {
    at.hidden = until.hidden = all.checked;
    at.required = !all.checked;
    stops.hidden = !weekly.checked;
    stop.required = weekly.checked;
    stop.disabled = !weekly.checked; // a date out of range in a hidden box stopped Save without a word
    [stop.min, stop.max] = [plusDays(day.value || today, 7), plusDays(day.value || today, 371)];
    last.min = day.value;
  };
  /* A new day or start takes the end with it. */
  day.addEventListener("change", () => {
    if (!day.value) return;
    const n = daysTo(was.day, day.value);
    if (last.value) last.value = plusDays(last.value, n);
    if (stop.value) stop.value = plusDays(stop.value, n);
    was.day = day.value;
    times();
  });
  at.addEventListener("change", () => {
    if (at.value && was.at && until.value && last.value === day.value) until.value = shift(until.value, minutes(at.value) - minutes(was.at)) || "";
    was.at = at.value;
  });
  all.addEventListener("change", () => {
    if (!all.checked && !at.value) [at.value, until.value, was.at] = ["18:00", "19:00", "18:00"];
    times();
  });
  weekly.addEventListener("change", times);
  times();
  card.append(title, line("flag", "Kind", kind), line("clock", "All day", all), line(null, "Starts", day, at), line(null, "Ends", last, until), words, stops, line("pin", "Where", place), colours, picks, line("list", "Details", more));
  if (id) row.append(button("Remove", "btn btn--plain", async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    const gone = await takeOff(b, d, msg, (d.last_day || d.day) < today);
    b.disabled = false;
    if (gone) t.go("calendar", null, "Removed from the calendar.", shown);
  }));
  row.append(save);
  f.append(card, msg, row);
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const long = last.value !== day.value ? last.value : null, from = all.checked ? null : at.value, to = from && until.value ? until.value : null;
    if (long && (long < day.value || long > plusDays(day.value, 31))) return void (msg.textContent = no("day"));
    if (to && !long && to <= from) return void (msg.textContent = no("until"));
    if (weekly.checked && (stop.value < stop.min || stop.value > stop.max || (long && daysTo(day.value, long) > 6))) return void (msg.textContent = no("weekly"));
    let after = false;
    if (id && d.repeats?.after) {
      after = await whichOnes(save, "Change which ones?", d.repeats.after);
      if (after === null) return;
    }
    const r = await t.save(save, msg, "save_club_event", { p_club: t.club, p_id: id, p_kind: kind.value, p_title: title.value, p_day: day.value, p_last: long, p_at: from, p_until: to, p_place: place.value, p_details: more.value, p_colour: colour, p_weekly: weekly.checked ? stop.value : null, p_all: after });
    if (!r) return;
    kept = day.value;
    shown = kept.slice(0, 7) === t.today().slice(0, 7) ? null : kept.slice(0, 7);
    t.go("calendar", null, "Saved.", shown);
  });
  t.draw({ over: "Calendar", title: id ? "Change an event" : "Add an event", back: back(), left: [f] });
}
