/* Small pieces Club life's screens share (design/club-life.jpg). Words only ever go on the page as text. */
import { gameCall } from "../account/auto.js";
import { el, button, hidden, sheetOf } from "../messages/el.js";
import { icon, goIcon } from "../frame/icons.js";
import { LEADS, morningOf, no, plusDays, dayLong, dayBrief, momentOf, placeInTime, clock, many } from "./model.js";

export const card = (...kids) => {
  const c = el("section", "card stack tm-card");
  c.append(...kids.filter(Boolean));
  return c;
};
export const small = (text) => el("h2", "cl-small", text);
export const note = (text) => el("p", "note", text);
export const pill = (text, cls = "") => el("span", `tm-pill ${cls}`.trim(), text);
export const said = () => {
  const p = el("p", "note tm-said");
  p.setAttribute("role", "status");
  return p;
};
export const tick = (on) => hidden(on ? "✓" : "", `tm-tick${on ? " is-on" : ""}`);
export const row2 = (a, b, strong = false) => {
  const r = el("p", "tm-row");
  r.append(el("span", null, a), el(strong ? "b" : "span", null, b));
  return r;
};
/* A line that opens something: a coloured bar for its kind, words, and an arrow. */
export function line({ kind, title, sub, href, end }) {
  const a = el(href ? "a" : "div", "tm-line");
  if (href) a.href = href;
  if (kind) a.append(hidden("", `tm-bar tm-k-${kind}`));
  const w = el("span", "tm-words", title);
  if (sub) w.append(el("small", null, sub));
  a.append(w, ...(end ? [end] : []), ...(href ? [goIcon()] : []));
  return a;
}

/* ---------- the new look's pieces (design/new-look-mix-hours.jpg; frame.css's lk-) ---------- */

export const list = (...rows) => {
  const c = el("div", "lk-card");
  c.append(...rows.filter(Boolean));
  return c;
};
/* A part with its heading, and one link or word beside it. */
export function part(title, beside, ...kids) {
  const s = el("section"), h = el("div", "lk-h");
  h.append(el("h2", null, title), ...(beside ? [beside] : []));
  s.append(h, ...kids.filter(Boolean));
  return s;
}
export const words = (first, then) => {
  const w = el("span", "lk-words");
  w.append(el("b", null, first), ...(then ? [el("small", null, then)] : []));
  return w;
};
export const jelly = (name, c, cls = "jelly jelly--s") => {
  const j = hidden("", cls);
  j.dataset.c = c;
  j.append(icon(name));
  return j;
};
export const ends = (text, cls = "") => el("span", `lk-end ${cls}`.trim(), text);
export const soft = (text) => el("span", "lk-pill lk-pill--soft", text);
export const solid = (text) => el("span", "lk-pill", text);
/* The arrow at the end of a line that opens something. */
export const go = () => {
  const g = hidden("", "tm-arrow");
  g.append(icon("go"));
  return g;
};
/* One line: a picture, words, and what's at the end; href makes it a link, run a button. */
export function row(first, w, end, { href = null, run = null, say = null } = {}) {
  const r = run ? button(null, "lk-ln", run, say) : el(href ? "a" : "div", "lk-ln");
  if (href) r.href = href;
  r.append(...[first, w, end].flat().filter(Boolean));
  return r;
}
/* A line with its day in front: the weekday or the month over the number, and a bar in its kind's colour. */
export function dayRow({ day, by = "weekday", kind, title, sub, href, end }) {
  const d = el("span", "lk-date"), bar = hidden("", "lk-bar");
  d.append(el("small", null, new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", ...(by === "month" ? { month: "short" } : { weekday: "short" }) })), String(+day.slice(8)));
  bar.dataset.k = kind;
  return row([d, bar], words(title, sub), end, { href });
}
/* A big number on the night rink, with its words under it, or beside it where there is room: one digit. */
export function bigOn(n, text, one = false) {
  const beside = one && n.length === 1;
  const p = el("p", `tm-big${beside ? " is-beside" : ""}`), b = el("b", null, n), s = el("span", null, text);
  p.append(b, " ", s);
  return [p, b, s];
}
/* Asks before something is taken away, in the app's own sheet: true for yes, false for Cancel or closing it. The browser's own
   question can stay away without a word, and then the button does nothing (seen on the simulated iPhone, 2026-12-30). */
export function askFirst(opener, title, text, yes) {
  return new Promise((done) => {
    const w = sheetOf(opener, title), box = el("div", "stack"), answer = (v) => () => (done(v), w.close());
    box.append(button(yes, "btn sf-wide", answer(true)), button("Cancel", "btn btn--plain sf-wide", answer(false)));
    w.fill(el("h2", "ms-more", title), note(text), box);
    box.closest("dialog").addEventListener("close", () => done(false)); // after an answer, this one changes nothing
  });
}
/* Things to do, as jelly icons in a row: [icon, colour, name, where to go or what to do]. */
export function tools(label, items) {
  const nav = el("nav"), ul = el("ul", "lk-card lk-tools");
  nav.setAttribute("aria-label", label);
  ul.append(...items.map(([name, c, text, go]) => {
    const li = el("li"), a = typeof go === "string" ? el("a") : button(null, null, (e) => go(e.currentTarget));
    if (typeof go === "string") a.href = go;
    a.append(jelly(name, c, "jelly"), text);
    li.append(a);
    return li;
  }));
  nav.append(ul);
  return nav;
}

let n = 0;
export function field(label, input, { hint = null } = {}) {
  const l = el("label", "field"), id = `tm-f${++n}`;
  l.append(el("span", null, label), input);
  if (hint) {
    const h = el("small", "note", hint);
    h.id = id;
    input.setAttribute("aria-describedby", id);
    l.append(h);
  }
  return l;
}
export function input(type, value = "", { max = null, min = null, last = null, mode = null, need = false, place = null, label = null } = {}) {
  const i = el(type === "area" ? "textarea" : "input");
  if (type === "area") i.rows = 3;
  else i.type = type;
  i.value = value ?? "";
  if (max) i.maxLength = max;
  if (min) i.min = min;
  if (last) i.max = last;
  if (mode) i.inputMode = mode;
  if (place) i.placeholder = place;
  if (label) i.setAttribute("aria-label", label);
  i.required = need;
  i.autocomplete = "off";
  return i;
}
export function select(options, value) {
  const s = el("select");
  s.append(...options.map(([v, t]) => new Option(t, v, false, String(v) === String(value))));
  return s;
}
export const pair = (...kids) => {
  const d = el("div", "tm-two");
  d.append(...kids);
  return d;
};
export const seg = (options, value, pick, label) => {
  const s = el("div", "seg tm-seg");
  s.setAttribute("role", "group");
  s.setAttribute("aria-label", label);
  s.append(...options.map(([v, t]) => {
    const b = button(t, null, () => pick(v));
    b.setAttribute("aria-pressed", String(v === value));
    return b;
  }));
  return s;
};
export function check(text, on, sub = null) {
  const l = el("label", "tm-check"), i = el("input"), w = el("span", "tm-words", text);
  i.type = "checkbox";
  i.checked = Boolean(on);
  if (sub) w.append(el("small", null, sub));
  l.append(i, w);
  return [l, i];
}
/* Hours and minutes in two boxes. */
export function lengthBoxes(min) {
  const h = input("text", min == null ? "" : String(Math.floor(min / 60)), { max: 3, mode: "numeric" }), m = input("text", min == null ? "" : String(min % 60), { max: 2, mode: "numeric" });
  return [pair(field("Hours", h), field("Minutes", m)), h, m];
}

/* Remind me: a switch for the usual one (6 in the evening, the day before), and every other time under it: a week before, the day
   before, that morning, or a day and time of your own. at: when it starts, if it says; today: the club's day. */
export function remindCard({ what, id, day, at: starts = null, today, remind, title = "Remind me" }) {
  const c = el("section", "lk-card tm-remindcard"), list = el("div", "tm-times"), msg = said(), top = el("label", "lk-ln"), on = el("input", "lk-switch"), said1 = el("small"), w = el("span", "lk-words"), more = button("Other times", "linkish tm-more", () => {
    open = !open;
    draw();
  });
  let mine = remind || {}, picking = false, open = false;
  const EVENING = "18:00", before = plusDays(day, -1), morning = morningOf(day, starts), rings = placeInTime(morning);
  const MORNING = `${rings.day === day ? "That morning" : "The night before"}, ${clock(rings.time)}`; // an hour before 12:30 am is the night before
  /* What the switch turns on: null when it's too close. */
  const usual = () => {
    const at = momentOf(before, EVENING);
    if (Date.parse(at) > Date.now()) return { lead: "own", at, words: "The day before, 6 pm" };
    return Date.parse(morning) > Date.now() ? { lead: "morning", at: null, words: MORNING } : null;
  };
  const mineWords = () => {
    const names = Object.keys(mine).map((k) => {
      if (k === "morning" && rings.time !== "07:00") return MORNING;
      if (k !== "own") return LEADS.find(([l]) => l === k)?.[1];
      const p = placeInTime(mine.own);
      return p.day === before ? `The day before, ${clock(p.time)}` : p.day === day ? `That day, ${clock(p.time)}` : `${dayBrief(p.day)}, ${clock(p.time)}`;
    }).filter(Boolean);
    return names.length > 2 ? many(names.length, "reminder") : names.join(", ");
  };
  const send = async (lead, want, at = null) => {
    const r = await gameCall("set_reminder", { p_what: what, p_ref: id, p_lead: lead, p_on: want, p_at: at }).catch(() => null);
    if (r?.ok) mine = r.remind;
    return r;
  };
  const rest = (is) => {
    on.disabled = is;
    for (const b of list.querySelectorAll("button")) b.disabled = is;
  };
  const set = async (lead, want, at = null) => {
    rest(true);
    const r = await send(lead, want, at);
    if (r?.ok) {
      picking = false;
      msg.textContent = want ? "Reminder set." : "Reminder removed.";
    } else msg.textContent = no(r?.why);
    draw(lead);
  };
  on.type = "checkbox";
  on.setAttribute("role", "switch");
  on.addEventListener("change", async () => {
    const u = usual();
    if (on.checked) return void (u ? await set(u.lead, true, u.at) : draw());
    rest(true);
    let r = null;
    for (const lead of Object.keys(mine)) if (!(r = await send(lead, false))?.ok) break;
    msg.textContent = r?.ok ? "Reminder removed." : no(r?.why);
    draw();
  });
  w.append(el("b", null, title), said1);
  top.append(jelly("cal", "ice"), w, on);
  const row = (lead, text, sub, on, run, off = false) => {
    const b = button(null, "tm-line tm-remind", run), w = el("span", "tm-words", text);
    b.dataset.lead = lead;
    b.setAttribute("aria-pressed", String(on));
    if (sub) w.append(el("small", null, sub));
    b.append(tick(on), w);
    b.disabled = off;
    return b;
  };
  const draw = (focus) => {
    const now = Date.now(), any = Object.keys(mine).length > 0;
    on.checked = any;
    on.disabled = !any && !usual();
    said1.textContent = any ? mineWords() : usual()?.words || "Too late for the usual reminder";
    more.setAttribute("aria-expanded", String(open));
    list.hidden = !open;
    const rows = LEADS.map(([lead, text, n]) => {
      const on = lead in mine, early = lead === "morning" && rings.time !== "07:00", d = early ? rings.day : plusDays(day, -n), late = Date.parse(early ? morning : momentOf(d, "07:00")) <= now;
      return row(lead, text, late && !on ? "Already passed" : `${dayLong(d)}${early ? `, ${clock(rings.time)}` : ""}`, on, () => set(lead, !on), late && !on);
    });
    const own = mine.own && placeInTime(mine.own), b = row("own", "Pick a day and time", own ? `${dayLong(own.day)}, ${clock(own.time)}` : null, Boolean(own), () => {
      if (own) return set("own", false);
      picking = !picking;
      draw("own");
    });
    if (!own) {
      b.removeAttribute("aria-pressed");
      b.setAttribute("aria-expanded", String(picking));
      b.append(goIcon());
    }
    rows.push(b);
    if (picking) {
      const f = el("form", "stack"), d = input("date", plusDays(day, -2) < today ? today : plusDays(day, -2), { min: today, need: true }), t = input("time", "18:00", { need: true }), go = el("button", "btn sf-wide", "Set it");
      go.type = "submit";
      f.append(pair(field("Day", d), field("Time", t)), go);
      f.addEventListener("submit", (e) => {
        e.preventDefault();
        const at = momentOf(d.value, t.value);
        if (at) set("own", true, at);
      });
      rows.push(f);
    }
    list.replaceChildren(...rows, note(REMIND_NOTE));
    if (focus) list.querySelector(`[data-lead="${focus}"]`)?.focus({ preventScroll: true });
  };
  draw();
  c.append(top, more, list, msg);
  return c;
}
const REMIND_NOTE = "Only you see your reminders. If the date moves, they move too. They come to your inbox, and to your lock screen if alerts are on, sometimes a little after the time.";
