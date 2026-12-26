/* This week as a ring and seven days, and the last eight weeks as bars: Home and Practice in a wide window
   (design/desktop/1-home-side-menu.jpg and 5-practice.jpg, 2026-12-22). Drawn from the practice log this browser keeps;
   the goal comes with the account's own progress. Built with text, never HTML. */

import { addDays } from "../util.js";

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const mondayOf = (iso) => addDays(iso, -((new Date(iso + "T12:00:00").getDay() + 6) % 7));

/* Which of this week's days have a session, Monday first. */
export function weekDays(sessions, today) {
  const from = mondayOf(today), skated = new Set((sessions || []).map((s) => s.date));
  return DAYS.map((name, i) => ({ name, on: skated.has(addDays(from, i)), today: addDays(from, i) === today }));
}
/* Sessions in each of the last eight weeks, this one last. */
export function eightWeeks(sessions, today) {
  const now = mondayOf(today);
  return Array.from({ length: 8 }, (_, i) => {
    const from = addDays(now, -7 * (7 - i)), to = addDays(from, 6);
    return { from, n: (sessions || []).filter((s) => s.date >= from && s.date <= to).length };
  });
}

function ring(done, of) {
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), box = el("div", "hw-ring");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("aria-hidden", "true");
  for (const cls of ["hw-track", "hw-fill"]) {
    const c = document.createElementNS(NS, "circle");
    for (const [k, v] of Object.entries({ cx: 50, cy: 50, r: 43, class: cls, transform: "rotate(-90 50 50)" })) c.setAttribute(k, v);
    if (cls === "hw-fill") c.setAttribute("stroke-dasharray", `${Math.round(270 * Math.min(1, of ? done / of : 0))} 271`);
    svg.append(c);
  }
  const words = el("p");
  words.append(el("b", null, String(done)), el("span", null, of ? ` of ${of}` : done === 1 ? " session" : " sessions"));
  box.append(svg, words);
  return box;
}
/* p: myProgress's answer, or null when signed out or not here yet. An answer from last week isn't this week's count. */
export function weekBody(sessions, today, p) {
  const days = weekDays(sessions, today), from = mondayOf(today), local = sessions.filter((s) => s.date >= from && s.date <= today).length;
  const w = p?.week?.start && p.week.start !== from ? null : p?.week, goal = p?.goal || 0, done = w ? (w.sessions || 0) + (w.off_ice || 0) : local, left = goal - done;
  const row = el("div", "hw-days"), skated = days.filter((d) => d.on).map((d) => d.name);
  row.setAttribute("role", "img");
  row.setAttribute("aria-label", skated.length ? `Skated ${skated.join(", ")}` : "No sessions yet this week");
  row.append(...days.map((d) => el("span", `${d.on ? "is-on" : ""}${d.today ? " is-today" : ""}`.trim(), d.name[0])));
  const words = el("div", "hw-week-words"), body = el("div", "hw-week-row");
  words.append(row, el("p", null, !goal ? (done ? "Every session you log lands here." : "Log a session and it lands here.") : left > 1 ? `${left} more sessions to close your ring.` : left === 1 ? "One more session to close your ring." : "Your ring is closed. Nice week."));
  body.append(ring(done, goal), words);
  return body;
}

/* Bars with their numbers on top. items: [{ n, label, say }]; the last is the one that's lit. */
export function bars(items, name) {
  const box = el("div", "bars"), most = Math.max(1, ...items.map((x) => x.n));
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", `${name}: ${items.map((x) => x.say).join(", ")}`);
  box.append(...items.map((x, i) => {
    const c = el("span", i === items.length - 1 ? "is-now" : ""), bar = el("i");
    bar.style.setProperty("height", `${Math.max(2, (100 * x.n) / most)}%`);
    c.append(el("b", null, String(x.show ?? x.n)), el("span", "bars-in"), el("small", null, x.label));
    c.querySelector(".bars-in").append(bar);
    return c;
  }));
  return box;
}
const short = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
export function eightBody(sessions, today) {
  /* A month's name where it starts: eight dates side by side ran into each other. */
  const month = (iso) => short(iso).split(" ")[0];
  return bars(eightWeeks(sessions, today).map((w, i, all) => ({ n: w.n, label: i === 7 ? "Now" : i && month(all[i - 1].from) === month(w.from) ? "" : month(w.from), say: `${i === 7 ? "this week" : `week of ${short(w.from)}`} ${w.n}` })), "Sessions a week");
}
