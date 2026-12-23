/* The club's calendar, one date, and the president's Add a date (design/club-life.jpg, screens 2 to 4). */
import { el, button, hidden } from "../messages/el.js";
import { KINDS, kindWord, monthDays, monthWord, plusMonths, plusDays, onDay, dayLong, whenWords, clock, placeOf, no } from "./model.js";
import { phoneSheet, oneDate } from "./phone.js";
import { wasThere, whoCame } from "./came.js";
import { card, small, note, line, field, input, pair, said, remindCard, REMIND_NOTE } from "./parts.js";

/* What a line on the calendar says, and where it goes. */
export const dateLine = (club, d, long = false) => line({
  kind: d.kind, title: d.title, sub: long ? whenWords(d) : [d.what !== "order" && d.at ? `${clock(d.at)}${d.until ? ` to ${clock(d.until)}` : ""}` : d.what === "order" ? clock(d.at) : null, d.place].filter(Boolean).join(" · "),
  href: `/team${placeOf({ club, view: d.what, id: d.ref })}`,
});

let kept = null; // the day chosen in the month, for coming back from a date
export async function calendar(t) {
  const today = t.today(), month = t.at.month || kept?.slice(0, 7) || today.slice(0, 7), days = monthDays(month);
  const r = await t.call("club_calendar", { p_from: days[0], p_to: days.at(-1) });
  if (!r) return;
  const inMonth = (d) => d.slice(0, 7) === month;
  let chosen = kept && inMonth(kept) ? kept : inMonth(today) ? today : days.find((d) => inMonth(d) && onDay(r.days, d).length) || `${month}-01`;
  const grid = el("div", "tm-month"), list = el("section", "card tm-card");
  const pick = (d) => {
    kept = chosen = d;
    for (const b of grid.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.day === d));
    const on = onDay(r.days, d);
    list.replaceChildren(small(dayLong(d)), ...(on.length ? on.map((x) => dateLine(t.club, x)) : [note("Nothing on this day.")]));
  };
  grid.append(...["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((d) => {
    const s = el("small", null, d[0]);
    s.setAttribute("aria-hidden", "true");
    return s;
  }), ...days.map((d) => {
    const on = onDay(r.days, d), out = !inMonth(d);
    const b = button(String(+d.slice(8)), `tm-day${out ? " is-out" : ""}${d === today ? " is-today" : ""}`, () => (out ? ((kept = d), t.go("calendar", null, null, d.slice(0, 7))) : pick(d)), `${dayLong(d)}${d === today ? ", today" : ""}${on.length ? `: ${on.map((x) => x.title).join(", ")}` : ""}`);
    b.dataset.day = d;
    const dots = hidden("", "tm-dots");
    dots.append(...on.slice(0, 3).map((x) => el("i", `tm-k-${x.kind}`)));
    b.append(dots);
    return b;
  }));
  const turn = (n, text) => button(n < 0 ? "‹" : "›", "tm-turn", () => ((kept = null), t.go("calendar", null, null, plusMonths(month, n))), text);
  const bar = el("div", "tm-monthbar"), key = el("ul", "tm-key");
  bar.append(turn(-1, "The month before"), el("b", null, monthWord(month, today)), turn(1, "The month after"));
  key.append(...KINDS.map(([k, many]) => {
    const li = el("li");
    li.append(hidden("", `tm-dot tm-k-${k}`), many);
    return li;
  }));
  pick(chosen);
  t.draw({ title: monthWord(month, today), left: [card(bar, grid), key], right: [list, r.can_edit && t.link("Add a date", "add-date"), button("Add to my phone's calendar", "btn btn--plain sf-wide", (e) => phoneSheet(t, e.currentTarget)), !r.can_edit && note("Only the president adds or changes dates.")] });
}

export async function date(t) {
  const d = await t.call("club_date", { p_id: t.at.id }, false);
  if (!d) return;
  const c = card(el("h3", null, whenWords({ ...d, at: null })), d.at && el("p", null, clock(d.at)), d.place && el("p", null, d.place), d.details && el("p", "note tm-lines", d.details));
  const over = (d.last_day || d.day) < t.today(), r = over && d.kind !== "registration" ? await t.call("event_came", { p_what: "date", p_ref: d.id }, false) : {};
  if (!r) return;
  const part = await wasThere(r.mine), list = whoCame(t, d, r);
  t.draw({ over: kindWord(d.kind), title: d.title, back: "calendar", left: [c, d.can_edit && t.link("Change or remove it", "add-date", d.id, "btn btn--plain sf-wide")],
    right: over ? (part.length || list.length ? [...list, ...part] : [note("This has been.")]) : [remindCard({ what: "date", id: d.id, day: d.day, today: t.today(), remind: d.remind }), note(REMIND_NOTE), oneDate({ what: "date", ref: d.id, title: d.title, day: d.day, last_day: d.last_day, at: d.at, place: d.place })] });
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
    if (!confirm(`Remove ${d.title} from the calendar?${(d.last_day || d.day) < t.today() ? " Anyone ticked for coming in the last 14 days loses its XP." : ""}`)) return;
    if (await t.save(e.currentTarget, msg, "remove_club_date", { p_id: id })) t.go("calendar");
  }));
  row.append(save);
  f.append(card(field("What", what), k, pair(field("Day", day), field("Time (optional)", at)), field("Last day (optional)", last), field("Where (optional)", place), field("Details (optional)", more)), msg, row);
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (last.value && (last.value < day.value || last.value > plusDays(day.value, 31))) return (msg.textContent = no("day"));
    const r = await t.save(save, msg, "save_club_date", { p_club: t.club, p_id: id, p_kind: kind, p_title: what.value, p_day: day.value, p_last: last.value || null, p_at: at.value || null, p_place: place.value, p_details: more.value });
    if (!r) return;
    kept = day.value;
    t.go("date", r.id);
  });
  t.draw({ over: "Calendar", title: id ? "Change a date" : "Add a date", back: id ? ["date", id] : "calendar", left: [f] });
}
