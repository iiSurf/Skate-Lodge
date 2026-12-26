/* The club's calendar, one date, and the president's Add a date (design/new-look-more-club.jpg and new-look-more-desk.jpg,
   the owner's yes 2026-12-24; design/club-life.jpg, screens 2 to 4). */
import { el, button, hidden } from "../messages/el.js";
import { gameCall } from "../account/auto.js";
import { icon } from "../frame/icons.js";
import { rink } from "../club/rink.js";
import { KINDS, kindWord, monthDays, monthWord, plusMonths, plusDays, daysTo, onDay, dayLong, dayBrief, clock, many, no } from "./model.js";
import { phoneSheet, oneDate } from "./phone.js";
import { wasThere, whoCame } from "./came.js";
import { card, note, field, input, pair, said, remindCard, part, list, dayRow, soft, go } from "./parts.js";

let kept = null; // the day chosen in the month, for coming back from a date
let shown = null; // the month last shown when it isn't this one, so Back from a date goes to it
const back = () => ["calendar", null, shown];
const SOON = 5;
export async function calendar(t) {
  const today = t.today(), month = t.at.month || today.slice(0, 7), days = monthDays(month), now = month === today.slice(0, 7), inMonth = (d) => d.slice(0, 7) === month;
  /* This month's page looks past its end too, so what's coming up isn't empty on the 30th. The database answers for 62 days. */
  const to = now ? [[days.at(-1), plusDays(today, 30)].sort().at(-1), plusDays(days[0], 62)].sort()[0] : days.at(-1);
  const [r, sales] = await Promise.all([t.call("club_calendar", { p_from: days[0], p_to: to }), gameCall("club_fundraisers_list", { p_club: t.club }).catch(() => null)]);
  if (!r) return;
  shown = now ? null : month;
  const mine = new Set((sales?.ok ? sales.list : []).filter((f) => f.mine).map((f) => f.id));
  const rowOf = (d) => {
    const from = now && d.day < today ? today : d.day, n = d.last_day ? daysTo(d.day, d.last_day) + 1 : 0;
    return dayRow({ day: from, by: inMonth(from) ? "weekday" : "month", kind: d.what === "order" ? "order" : d.kind, title: d.title, sub: [n && many(n, "day"), d.place, d.at && clock(d.at)].filter(Boolean).join(", "),
      href: t.href(d.what, d.ref), end: d.what === "fundraiser" && mine.has(d.ref) ? soft("Signed up") : go() });
  };
  const grid = el("div", "lk-card tm-month"), coming = el("section");
  const soon = now ? r.days.filter((d) => (d.last_day || d.day) >= today).slice(0, SOON) : r.days.filter((d) => days.some((x) => inMonth(x) && onDay([d], x).length));
  const pick = (d) => {
    kept = d;
    for (const b of grid.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.day === d));
    const on = d ? onDay(r.days, d) : soon;
    coming.replaceChildren(part(d ? dayLong(d) : now ? "Coming up" : `In ${monthWord(month, today).split(" ")[0]}`, d && button(now ? "Coming up" : "The month", null, () => {
      pick(null);
      coming.querySelector("h2").focus({ preventScroll: true });
    }), on.length ? list(...on.map(rowOf)) : note(d ? "Nothing on this day." : now ? "Nothing coming up yet." : "Nothing this month.")));
    coming.querySelector("h2").tabIndex = -1;
  };
  grid.append(...["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((d) => {
    const s = hidden(d[0], "tm-week");
    s.append(el("span", null, d.slice(1, 3)));
    return s;
  }), ...days.map((d) => {
    const on = onDay(r.days, d), out = !inMonth(d);
    const b = button(null, `tm-day${out ? " is-out" : ""}${d === today ? " is-today" : ""}`, () => (out ? ((kept = d), t.go("calendar", null, null, d.slice(0, 7))) : pick(d === kept ? null : d)), `${dayLong(d)}${d === today ? ", today" : ""}${on.length ? `: ${on.map((x) => x.title).join(", ")}` : ""}`);
    b.dataset.day = d;
    /* Dots on a phone, the names themselves on a computer (css/team.css). */
    const dots = hidden("", "tm-dots"), names = hidden("", "tm-chips");
    dots.append(...on.slice(0, 3).map((x) => el("i", `tm-k-${x.kind}`)));
    names.append(...on.slice(0, on.length > 3 ? 2 : 3).map((x) => el("span", `tm-chip tm-c-${x.kind}`, x.title)), ...(on.length > 3 ? [el("span", "tm-chip-more", `${on.length - 2} more`)] : []));
    b.append(el("span", "tm-num", String(+d.slice(8))), dots, names);
    return b;
  }));
  const turn = (n, name, text) => {
    const b = button(null, "tm-turn", () => ((kept = null), t.go("calendar", null, null, plusMonths(month, n))), text);
    b.append(icon(name));
    return b;
  };
  const bar = el("p", "tm-monthbar"), turns = el("span", "tm-turns"), here = new Set(days.filter(inMonth).flatMap((d) => onDay(r.days, d).map((x) => x.kind))), key = el("ul", "tm-key");
  turns.append(turn(-1, "back", "The month before"), turn(1, "go", "The month after"));
  const [named, year] = monthWord(month, today).split(" "), big = el("b", null, named);
  if (year) big.append(" ", el("small", null, year));
  bar.append(big, turns);
  key.append(...KINDS.filter(([k]) => here.has(k)).map(([k, , one]) => {
    const li = el("li");
    li.append(hidden("", `tm-dot tm-k-${k}`), one);
    return li;
  }));
  pick(kept && inMonth(kept) ? kept : null);
  const phone = button(null, "btn btn--card sf-wide", (e) => phoneSheet(t, e.currentTarget));
  phone.append(icon("phone"), "Add to my calendar");
  t.draw({ over: "", title: "Calendar", scene: "month", hero: [rink(), bar], left: [grid, here.size > 0 && key], right: [coming, r.can_edit && t.link("Add an event", "add-date"), phone] });
}

export async function date(t) {
  const d = await t.call("club_date", { p_id: t.at.id }, false);
  if (!d) return;
  const over = (d.last_day || d.day) < t.today(), r = over && d.kind !== "registration" ? await t.call("event_came", { p_what: "date", p_ref: d.id }, false) : {};
  if (!r) return;
  const was = await wasThere(r.mine), came = whoCame(t, d, r), when = el("p", "tm-when");
  when.append(el("b", null, dayBrief(d.day)), el("span", null, [d.last_day && `to ${dayBrief(d.last_day)}`, d.at && clock(d.at), d.place].filter(Boolean).join(", ") || kindWord(d.kind)));
  t.draw({ over: kindWord(d.kind), title: d.title, back: back(), scene: "take", hero: [when], left: [d.details && el("p", "lk-card tm-lines tm-pad", d.details), d.can_edit && t.link("Change or remove it", "add-date", d.id, "btn btn--card sf-wide")],
    right: over ? (was.length || came.length ? [...came, ...was] : [note("This is over.")]) : [remindCard({ what: "date", id: d.id, day: d.day, at: d.at, today: t.today(), remind: d.remind }), oneDate({ what: "date", ref: d.id, title: d.title, day: d.day, last_day: d.last_day, at: d.at, place: d.place })] });
}

export async function addDate(t) {
  const { id } = t.at, d = id ? await t.call("club_date", { p_id: id }, false) : { kind: "bonding", day: kept && kept >= t.today() ? kept : t.today() };
  if (!d || (id && !d.can_edit)) return d && t.away();
  const f = el("form", "stack"), what = input("text", d.title, { max: 60, need: true }), kinds = el("div", "cl-picks"), day = input("date", d.day, { need: true }), at = input("time", d.at?.slice(0, 5)), last = input("date", d.last_day), place = input("text", d.place, { max: 80 }), more = input("area", d.details, { max: 500 }), msg = said(), save = el("button", "btn sf-wide", "Save"), row = el("div", "sf-btns");
  let kind = d.kind;
  kinds.setAttribute("role", "group");
  kinds.setAttribute("aria-label", "Kind");
  const mark = () => [...kinds.children].forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.kind === kind)));
  kinds.append(...KINDS.map(([k, , one]) => {
    const b = button(k === "registration" ? "Registration" : one, null, () => ((kind = k), mark()));
    b.dataset.kind = k;
    return b;
  }));
  mark();
  save.type = "submit";
  const k = el("div", "field");
  k.append(el("span", null, "Kind"), kinds);
  if (id) row.append(button("Remove", "btn btn--plain", async (e) => {
    if (!confirm(`Remove ${d.title} from the calendar?${(d.last_day || d.day) < t.today() ? " Anyone marked as there in the last 14 days loses its XP." : ""}`)) return;
    if (await t.save(e.currentTarget, msg, "remove_club_date", { p_id: id })) t.go("calendar", null, null, shown);
  }));
  row.append(save);
  f.append(card(field("What", what), k, pair(field("Day", day), field("Time (optional)", at)), field("Last day (optional)", last), field("Where (optional)", place), field("Details (optional)", more)), msg, row);
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (last.value && (last.value < day.value || last.value > plusDays(day.value, 31))) return (msg.textContent = no("day"));
    const r = await t.save(save, msg, "save_club_date", { p_club: t.club, p_id: id, p_kind: kind, p_title: what.value, p_day: day.value, p_last: last.value || null, p_at: at.value || null, p_place: place.value, p_details: more.value });
    if (!r) return;
    kept = day.value;
    shown = kept.slice(0, 7) === t.today().slice(0, 7) ? null : kept.slice(0, 7);
    t.go("date", r.id);
  });
  t.draw({ over: "Calendar", title: id ? "Change an event" : "Add an event", back: id ? ["date", id] : back(), left: [f] });
}
