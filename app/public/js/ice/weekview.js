/* Ice as a week calendar, in a wide window (design/desktop/3-ice-week.jpg, the owner's pick, 2026-12-22): seven days side
   by side, each session at its own hour in its rink's colour, your picks dark. A tap opens the same card a phone shows
   (week.js), so everything that can be done to a session is done there. Built with the escaping html tag; the places on
   the grid are numbers set from code, since the page's rules allow no inline styles. */

import { html, fmtDate } from "../util.js";
import { kindName, fmtRange, fmtTime, toMin } from "../ice.js";

export const HOUR = 44; // pixels
const LANES = 3;

/* The hours shown: from the week's first session to 10 pm, wider when one is later, and eight hours at least. It was always
   from 6 am, so a week of evening ice opened on twelve empty hours, with every session below the screen (2026-12-26). */
export function hoursFor(sessions) {
  if (!sessions.length) return { from: 6, to: 22 };
  const to = Math.max(22, ...sessions.map((s) => Math.ceil(endOf(s) / 60)));
  return { from: Math.min(to - 8, ...sessions.map((s) => Math.floor(toMin(s.start) / 60))), to };
}
/* A session that ends at midnight or after is drawn to midnight. */
const endOf = (s) => {
  const a = toMin(s.start), b = toMin(s.end);
  return b > a ? b : 1440;
};

/* Side by side when they overlap: each group of overlapping sessions is cut into lanes. More than three lanes would be
   too thin to read, so the last lane then says how many more there are, and opens that day. first: the ones to keep in
   view (your picks). Gives [{ s, lane, of }] and [{ more, start, end, lane, of }]. */
export function lanes(list, first = () => false) {
  const out = [], sorted = [...list].sort((a, b) => a.start.localeCompare(b.start) || endOf(b) - endOf(a));
  let group = [], until = -1;
  const flush = () => {
    if (!group.length) return;
    const fit = (items) => {
      const ends = [];
      return { put: items.map((s) => {
        let lane = ends.findIndex((e) => e <= toMin(s.start));
        if (lane < 0) lane = ends.push(0) - 1;
        ends[lane] = endOf(s);
        return { s, lane };
      }), of: ends.length };
    };
    let { put, of } = fit(group);
    if (of > LANES) {
      /* Picks take the lanes there are before anything else. */
      const keep = [];
      for (const s of [...group].sort((a, b) => first(b) - first(a) || a.start.localeCompare(b.start))) {
        const next = [...keep, s].sort((a, b) => a.start.localeCompare(b.start) || endOf(b) - endOf(a));
        if (fit(next).of <= LANES - 1) keep.push(s);
      }
      keep.sort((a, b) => a.start.localeCompare(b.start) || endOf(b) - endOf(a));
      ({ put } = fit(keep));
      const rest = group.filter((s) => !keep.includes(s));
      of = LANES;
      out.push({ more: rest.length, start: Math.min(...rest.map((s) => toMin(s.start))), end: Math.max(...rest.map(endOf)), lane: LANES - 1, of });
    }
    out.push(...put.map((x) => ({ ...x, start: toMin(x.s.start), end: endOf(x.s), of })));
    group = [];
  };
  for (const s of sorted) {
    if (group.length && toMin(s.start) >= until) {
      flush();
      until = -1;
    }
    group.push(s);
    until = Math.max(until, endOf(s));
  }
  flush();
  return out;
}

const short = (t) => fmtTime(t).replace(/ ?[ap]m$/i, "");

/* days: dates; sessions: everything to draw. ctx: { today, nowMin, rinkOf, keyOf, isPick }. */
export function weekGrid(days, sessions, ctx) {
  const { from, to } = hoursFor(sessions);
  const hour = (h) => `${h % 12 || 12} ${h % 24 < 12 ? "am" : "pm"}`;
  const going = (s) => !s.pending && !s.cancelled && ctx.isPick(ctx.keyOf(s));
  return html`<div class="iw" data-from="${from}" data-to="${to}">
    <div class="iw-hours" aria-hidden="true">${Array.from({ length: to - from }, (_, i) => html`<span data-top="${i * 60}">${hour(from + i)}</span>`)}</div>
    ${days.map((date) => {
      const list = sessions.filter((s) => s.date === date), past = date < ctx.today;
      return html`<section class="iw-day ${date === ctx.today ? "is-today" : ""} ${past ? "is-past" : ""}" aria-label="${fmtDate(date, { weekday: "long", month: "long", day: "numeric" })}${date === ctx.today ? ", today" : ""}">
        <button type="button" class="iw-date" data-act="open-day" data-id="${date}" aria-label="Open ${fmtDate(date, { weekday: "long", month: "long", day: "numeric" })}" ${past ? "disabled" : ""}><small>${fmtDate(date, { weekday: "short" })}</small><b>${Number(date.slice(8))}</b></button>
        <div class="iw-body">
          ${list.length ? "" : html`<p class="iw-none">${past ? "" : ctx.missing && date >= ctx.missing ? "Not loaded" : "No ice here"}</p>`}
          ${lanes(list, going).sort((a, b) => a.start - b.start || a.lane - b.lane).map((x) => {
            const at = html`data-top="${x.start - from * 60}" data-long="${x.end - x.start}" data-lane="${x.lane}" data-of="${x.of}"`;
            if (x.more) return html`<button type="button" class="iw-s iw-more" data-act="open-day" data-id="${date}" ${at} aria-label="${x.more} more on ${fmtDate(date, { weekday: "long" })}: open the day">+${x.more}</button>`;
            const s = x.s, rink = ctx.rinkOf.get(s.rinkId) || { name: "A rink" }, on = going(s), over = date === ctx.today && x.end <= ctx.nowMin;
            const state = s.offCalendar ? "Off the calendar" : s.cancelled ? "Canceled" : s.pending ? "Suggested, waiting" : on ? "★ You're going" : "";
            return html`<button type="button" class="iw-s ${on ? "is-pick" : ""} ${s.cancelled ? "is-off" : ""} ${s.pending ? "is-wait" : ""} ${over ? "is-over" : ""}" data-act="open" data-key="${s.pending ? `wait:${s.id}` : ctx.keyOf(s)}" data-rk="${rink.color || ""}" ${at}
              aria-label="${fmtRange(s.start, s.end)}, ${kindName(s.kind)} at ${rink.name}${state ? `. ${state.replace("★ ", "")}` : ""}${over ? ". Finished" : ""}"><b>${short(s.start)} ${kindName(s.kind)}</b><span>${s.offCalendar ? "Off calendar" : state || rink.name}</span></button>`; /* short enough for an iPad's narrow day */
          })}
        </div>
      </section>`;
    })}
  </div>`;
}

/* The grid's places, from its numbers. */
export function placeGrid(root) {
  const wk = root.querySelector(".iw");
  if (!wk) return;
  wk.style.setProperty("--tall", `${(Number(wk.dataset.to) - Number(wk.dataset.from)) * HOUR}px`);
  wk.style.setProperty("--hour", `${HOUR}px`);
  for (const n of wk.querySelectorAll("[data-top]")) {
    const px = (min) => `${(Number(min) / 60) * HOUR}px`;
    n.style.setProperty("top", px(n.dataset.top));
    if (!n.dataset.long) continue;
    n.style.setProperty("height", `${Math.max(24, (Number(n.dataset.long) / 60) * HOUR - 3)}px`);
    n.classList.toggle("is-thin", Number(n.dataset.long) < 50);
    n.style.setProperty("left", `${(100 * n.dataset.lane) / n.dataset.of}%`);
    n.style.setProperty("width", `${100 / n.dataset.of}%`);
  }
}
