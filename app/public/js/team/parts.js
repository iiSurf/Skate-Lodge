/* Small pieces Club life's screens share (design/club-life.jpg). Words only ever go on the page as text. */
import { gameCall } from "../account/auto.js";
import { el, button, hidden } from "../messages/el.js";
import { LEADS, no, plusDays, dayLong, momentOf, placeInTime, clock } from "./model.js";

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
  a.append(w, ...(end ? [end] : []), ...(href ? [hidden("›", "tm-go")] : []));
  return a;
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
  const s = el("div", "tm-seg");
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

/* Remind me: a week before, the day before, that morning, or a day and time of your own. today: the club's day. */
export function remindCard({ what, id, day, today, remind, title = "Remind me" }) {
  const c = el("section", "card tm-card"), list = el("div"), msg = said();
  let mine = remind || {}, picking = false;
  const set = async (lead, on, at = null) => {
    for (const b of list.querySelectorAll("button")) b.disabled = true;
    const r = await gameCall("set_reminder", { p_what: what, p_ref: id, p_lead: lead, p_on: on, p_at: at }).catch(() => null);
    if (r?.ok) {
      mine = r.remind;
      picking = false;
      msg.textContent = on ? "Set." : "Taken off.";
    } else msg.textContent = no(r?.why);
    draw(lead);
  };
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
    const now = Date.now();
    const rows = LEADS.map(([lead, text, n]) => {
      const on = lead in mine, d = plusDays(day, -n), late = Date.parse(momentOf(d, "07:00")) <= now;
      return row(lead, text, late && !on ? "That has gone by" : dayLong(d), on, () => set(lead, !on), late && !on);
    });
    const own = mine.own && placeInTime(mine.own), b = row("own", "Pick a day and time", own ? `${dayLong(own.day)}, ${clock(own.time)}` : null, Boolean(own), () => {
      if (own) return set("own", false);
      picking = !picking;
      draw("own");
    });
    if (!own) {
      b.removeAttribute("aria-pressed");
      b.setAttribute("aria-expanded", String(picking));
      b.append(hidden("›", "tm-go"));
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
    list.replaceChildren(...rows);
    if (focus) list.querySelector(`[data-lead="${focus}"]`)?.focus({ preventScroll: true });
  };
  draw();
  c.append(small(title), list, msg);
  return c;
}
export const REMIND_NOTE = "Only you see your reminders. If the date moves, they move too. They come to your inbox, and to your lock screen if alerts are on, sometimes a little after the time.";
