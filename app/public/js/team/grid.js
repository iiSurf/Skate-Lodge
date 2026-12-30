/* The club calendar itself, on Home and on its own page (design/club-calendar.jpg, the owner's yes 2026-12-29): Today, back and on,
   the month's name, Week, Month and Schedule, laid out like the calendar the team knows. Titles and places only ever go on the page
   as text. What is asked for, and what a tap on an event opens, is up to the page it is on. */
import { el, button, hidden, sheetOf } from "../messages/el.js";
import { icon } from "../frame/icons.js";
import { WIDE, isWide } from "../frame/side.js";
import { monthDays, monthWord, plusDays, onDay, dayLong, weekday } from "./model.js";
import { VIEW_NAMES, colourOf, dayList, lanes, leftOver, weekOf, rangeOf, step, scheduleDays, timeShort, underLine, inFull } from "./caldays.js";
import { note, seg, go } from "./parts.js";

const soonest = (a, b) => a.day.localeCompare(b.day) || (a.at || "").localeCompare(b.at || "");
const MOST = { wide: 4, phone: 2 }; // events a day in the month, before "+2"
const shortDay = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short" });
const dated = (day, today) => {
  const d = el("span", `cal-dt${day === today ? " is-today" : ""}`);
  d.append(el("small", null, shortDay(day)), String(+day.slice(8)));
  return d;
};

/* today(): the club's own day. ask(from, to): the events, or null. open(event, button). start: { view, day, rows }.
   shows(event): whether its kind is ticked. extra(from, to): your own ice. soon(events): how "Coming up" is made, for a page that
   has more to put in it. end(event): a word at the end of its line. panel: where a day's list goes ("always", "phone": a small
   window on a computer). day(d): what the small window of a day ends with. moved({ view, day }): kept by the page. */
export function makeCalendar({ today, ask, open, start = {}, shows = () => true, extra = () => [], soon = null, end = () => null, panel = "always", day: dayEnds = () => null, moved = () => {}, tail = null, most = 5 }) {
  const s = { view: VIEW_NAMES.some(([v]) => v === start.view) ? start.view : "month", day: start.day || today(), picked: null, rows: start.rows || null, next: null, failed: false };
  const box = el("div", `cal${tail ? " has-tail" : ""}`), bar = el("div", "cal-bar"), title = el("h2", "cal-title"), views = el("div", "cal-views"), two = el("div", "cal-two"), body = el("div", "cal-body"), list = el("section", "cal-list");
  let turn = 0;
  const holdsToday = ([from, to]) => from <= today() && to >= plusDays(today(), 6);
  const known = new Map(); // months seen since the page opened, so going back to one shows it at once
  const rows = () => [...(s.rows || []), ...extra()].filter(shows);

  /* ---------- the bar ---------- */

  const round = (name, text, n) => {
    const b = button(null, "cal-round", () => move({ day: step(s.view, s.day, n, today()) }), text);
    b.append(icon(name));
    return b;
  };
  const jump = el("input", "cal-jump"), named = el("span", "cal-named"), before = round("back", "", -1), after = round("go", "", 1);
  jump.type = "month";
  /* Safari and Firefox on a computer have no month box, only an empty line nobody can see: the arrows do it there. */
  const canJump = jump.type === "month";
  jump.setAttribute("aria-label", "Go to a month");
  jump.addEventListener("change", () => /^20\d\d-(0[1-9]|1[0-2])$/.test(jump.value) && move({ day: jump.value === today().slice(0, 7) ? today() : `${jump.value}-01` }));
  title.setAttribute("aria-live", "polite");
  named.append(title, ...(canJump ? [icon("go"), jump] : []));
  bar.append(button("Today", "cal-pill", () => move({ day: today(), picked: null })), before, after, named, views, ...(tail ? [tail] : []));
  const drawBar = () => {
    const [name, year] = [monthWord(s.day.slice(0, 7), "").split(" ")[0], s.day.slice(0, 4)], what = s.view === "week" ? "week" : "month";
    title.replaceChildren(name, " ", el("span", year === today().slice(0, 4) ? "cal-year" : null, year));
    jump.value = s.day.slice(0, 7);
    before.setAttribute("aria-label", `The ${what} before`);
    after.setAttribute("aria-label", `The ${what} after`);
    const old = views.querySelector?.("button[aria-pressed='true']") === document.activeElement;
    views.replaceChildren(seg(VIEW_NAMES, s.view, (view) => view !== s.view && move({ view }), "How it's shown"));
    if (old) views.querySelector("button[aria-pressed='true']")?.focus();
  };

  /* ---------- one event ---------- */

  const tap = (d, cls, day) => {
    const b = button(null, cls, () => open(d, b), inFull(d));
    b.dataset.c = colourOf(d);
    b.dataset.ref = `${d.what}${d.ref}`;
    b.title = inFull(d);
    if (day) b.dataset.on = day;
    return b;
  };
  const line = (d, day) => {
    const b = tap(d, "cal-ln", day), w = el("span", "lk-words"), more = end(d);
    w.append(el("b", null, d.title), el("small", null, underLine(d, day)));
    b.append(dated(day, today()), hidden("", "cal-line"), w, more || go());
    return b;
  };
  const block = (d, day, brief) => {
    const b = tap(d, "cal-ev cal-block", day);
    b.append(el("b", null, d.title), el("small", null, underLine(d, day, brief)));
    return b;
  };

  /* ---------- the month ---------- */

  const month = () => {
    const wide = isWide(), max = wide ? MOST.wide : MOST.phone, all = rows(), days = monthDays(s.day.slice(0, 7)), grid = el("div", "cal-month"), names = hidden(null, "cal-names");
    names.append(...weekOf(days[0]).map((d) => el("span", null, shortDay(d))));
    grid.append(names);
    for (let i = 0; i < days.length; i += 7) {
      const week = days.slice(i, i + 7), w = el("div", "cal-week"), cells = el("div", "cal-cells"), evs = el("div", "cal-evs"), placed = lanes(week, all), over = leftOver(placed, max);
      cells.append(...week.map((d) => {
        const on = onDay(all, d), out = d.slice(0, 7) !== s.day.slice(0, 7);
        const b = button(null, `cal-day${out ? " is-out" : ""}${d === today() ? " is-today" : ""}`, () => pick(d === s.picked ? null : d, b), `${dayLong(d)}${d === today() ? ", today" : ""}${on.length ? `: ${on.map((x) => x.title).join(", ")}` : ""}`);
        b.dataset.day = d;
        b.setAttribute("aria-pressed", String(d === s.picked));
        b.append(el("span", null, String(+d.slice(8))));
        return b;
      }));
      /* On a phone an event is too small to tap by itself: the day under it is what's tapped. */
      evs.append(...placed.filter((p) => p.lane < max).map(({ d, from, to, lane, begins, ends }) => {
        const cls = `cal-ev${begins ? "" : " is-on"}${ends ? "" : " is-off"}`, b = wide ? tap(d, cls) : hidden(null, cls);
        b.dataset.c = colourOf(d);
        b.append(d.title, ...(d.at && begins ? [" ", el("em", null, timeShort(d.at))] : []));
        b.style.gridColumn = `${from + 1} / ${to + 2}`;
        b.style.gridRow = String(lane + 1);
        return b;
      }), ...over.map((n, i) => {
        if (!n) return null;
        const more = hidden(`+${n}`, "cal-more");
        more.style.gridColumn = String(i + 1);
        more.style.gridRow = String(max + 1);
        return more;
      }).filter(Boolean));
      w.append(cells, evs);
      grid.append(w);
    }
    return grid;
  };

  /* ---------- a week, and the schedule ---------- */

  const days = (each, cls) => {
    const d = el("div", `cal-days ${cls}`);
    let last = s.day.slice(0, 7);
    for (const [day, on] of each) {
      if (cls === "is-list" && day.slice(0, 7) !== last) d.append(el("h3", null, monthWord((last = day.slice(0, 7)), today())));
      const one = el("section", "cal-one"), blocks = el("div", "cal-blocks");
      one.setAttribute("aria-label", dayLong(day));
      blocks.append(...(on.length ? on.map((x) => block(x, day, cls === "is-week" && isWide())) : [el("span", "cal-none", "Nothing")]));
      one.append(dated(day, today()), blocks);
      d.append(one);
    }
    return d;
  };
  const schedule = () => {
    const each = scheduleDays(rows(), s.day, today());
    return each.length ? days(each, "is-list") : note(s.day.slice(0, 7) === today().slice(0, 7) ? "Nothing coming up yet." : "Nothing this month.");
  };

  /* ---------- what's coming up, or on the day picked ---------- */

  const dayRows = (d) => dayList(rows(), d).map((x) => line(x, d));
  const drawList = () => {
    const wide = isWide(), d = s.picked, month = s.day.slice(0, 7), other = s.view === "month" && month !== today().slice(0, 7);
    list.hidden = (panel !== "always" && wide) || s.view === "schedule" || (s.view === "week" && !wide);
    if (list.hidden) return list.replaceChildren();
    const inMonth = other && rows().filter((x) => x.day.slice(0, 7) === month).sort(soonest), name = other ? `In ${monthWord(month, "").split(" ")[0]}` : "Coming up";
    const h = el("h3", null, d ? dayLong(d) : name), t = today(), top = el("div", "cal-list-h");
    h.tabIndex = -1;
    top.append(h, ...(d ? [button(other ? "The month" : "Coming up", null, () => {
      pick(null);
      list.querySelector("h3")?.focus({ preventScroll: true });
    })] : []));
    const next = () => {
      const all = [...(s.next || []), ...(soon ? [] : extra())].filter(shows).filter((x) => (x.last_day || x.day) >= t).sort(soonest);
      return (soon ? soon(all) : all.slice(0, most)).map((x) => line(x, x.day < t ? t : x.day));
    };
    const on = d ? dayRows(d) : other ? inMonth.slice(0, 8).map((x) => line(x, x.day)) : next(), ends = d && dayEnds(d);
    list.replaceChildren(top, ...(on.length ? on : [note(d ? "Nothing on this day." : s.failed ? "Couldn't load." : !(other ? s.rows : s.next) ? "Loading…" : other ? "Nothing this month." : "Nothing coming up yet.")]), ...(!d && inMonth?.length > 8 ? [button(`All ${inMonth.length}`, "linkish cal-all", () => move({ view: "schedule" }))] : []), ...(ends ? [ends] : []));
  };
  /* A day: its list beside the month or under it, or in a small window on the calendar's own page on a computer. */
  function pick(d, from = null) {
    if (d && panel !== "always" && isWide()) {
      const w = sheetOf(from, dayLong(d)), h = el("h2", "ms-more", dayLong(d)), on = dayRows(d), ends = dayEnds(d), inside = el("div", "cal-sheet");
      inside.append(...(on.length ? on : [note("Nothing on this day.")]), ...(ends ? [ends] : []));
      inside.addEventListener("click", (e) => e.target.closest("button, a") && w.close(), true);
      return w.fill(h, inside, button("Close", "btn btn--plain sf-wide", w.close));
    }
    s.picked = d;
    for (const b of body.querySelectorAll("[data-day]")) b.setAttribute("aria-pressed", String(b.dataset.day === d));
    drawList();
    /* On a phone the day's list is under the month, behind the bottom bar: a tap looked as if it did nothing (2026-12-29). */
    if (d && from && !isWide()) list.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    moved({ view: s.view, day: s.day, picked: d });
  }

  /* ---------- all of it ---------- */

  function draw() {
    /* What was in use keeps the focus when it's drawn again. */
    const was = document.activeElement, key = body.contains(was) && (was.dataset.day ? `[data-day="${was.dataset.day}"]` : was.dataset.ref && `[data-ref="${was.dataset.ref}"]`);
    drawBar();
    box.dataset.view = s.view;
    const shown = s.view === "month" ? month() : !s.rows ? note("Loading…") : s.view === "week" ? days(weekOf(s.day).map((d) => [d, dayList(rows(), d)]), "is-week") : schedule();
    body.replaceChildren(...(s.failed ? [trouble()] : []), shown);
    drawList();
    if (key) body.querySelector(key)?.focus({ preventScroll: true });
  }
  const trouble = () => {
    const p = el("p", "note cal-trouble", "Couldn't load these days. ");
    p.setAttribute("role", "status");
    p.append(button("Try again", "linkish", () => load()));
    return p;
  };
  /* A week knows only its own days, so what's coming up beside it on a computer's Home is asked for as well (the sweep, 2026-12-29:
     one just taken off stayed in that list). */
  const asksNext = () => s.view === "week" && panel === "always" && isWide();
  async function load() {
    const mine = ++turn, [from, to] = rangeOf(s.view, s.day, today()), key = `${from} ${to}`, soonToo = asksNext();
    const [r, n] = await Promise.all([ask(from, to).catch(() => null), soonToo ? ask(...rangeOf("month", today(), today())).catch(() => null) : null]);
    if (mine !== turn) return;
    s.failed = !r || (soonToo && !n);
    if (n) s.next = n;
    if (r) {
      known.set(key, (s.rows = r));
      if (s.view !== "week" && holdsToday([from, to])) s.next = r;
    }
    s.rows ||= [];
    draw();
  }
  function move({ view = s.view, day = s.day, picked = null }) {
    /* From a month to its week: the week of the day picked, or this one, or the first. */
    if (view !== s.view && s.picked) day = s.picked;
    Object.assign(s, { view, day, picked, failed: false });
    s.rows = known.get(rangeOf(view, day, today()).join(" ")) || null;
    draw();
    moved({ view, day, picked });
    return load();
  }
  globalThis.matchMedia?.(WIDE).addEventListener?.("change", function again() {
    if (box.isConnected) draw(), asksNext() && !s.next && load();
    else this.removeEventListener("change", again);
  });
  two.append(body, list);
  box.append(bar, two);
  if (start.rows) {
    const range = rangeOf(s.view, s.day, today());
    known.set(range.join(" "), start.rows);
    if (s.view !== "week" && holdsToday(range)) s.next = start.rows;
  }
  if (start.picked) s.picked = start.picked;
  draw();
  return { box, draw, load, list: drawList, go: (day) => move({ day }), at: () => ({ ...s }) };
}

/* The key: each kind in its color, as on the team's own sheet. */
export function keyOf(kinds) {
  const ul = el("ul", "cal-key");
  ul.setAttribute("aria-label", "What each color is");
  ul.append(...kinds.map(([kind, name]) => {
    const li = el("li", null, name);
    li.dataset.c = colourOf({ kind });
    return li;
  }));
  return ul;
}
/* The small month at the side: a day opens the big one there. */
export function miniMonth(day, today, run) {
  const box = el("div", "cal-mini"), days = monthDays(day.slice(0, 7));
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", "Go to a day");
  box.append(...weekOf(days[0]).map((d) => hidden(weekday(d)[0])), ...days.map((d) => button(String(+d.slice(8)), `${d.slice(0, 7) !== day.slice(0, 7) ? "is-out" : ""}${d === today ? " is-today" : ""}`.trim(), () => run(d), dayLong(d))));
  return box;
}
