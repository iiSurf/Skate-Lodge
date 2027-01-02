/* Ice on a phone (design/new-look-mix-pages.jpg, the owner's yes 2026-12-23): the days in the night band, your next ice on
   a blue card with your own skater, then that day as one list: a big time, what and where, and a plus that turns into a
   star. A tap on a line opens the whole card (week.js), with everything that can be done to a session. Only words and
   choices come in here; the html tag escapes every one of them. */

import { iceBar } from "./bar.js";
import { html, raw, addDays, fmtDate } from "../util.js";
import { kindName, fmtTime, fmtRange, toMin } from "../ice.js";
import { BANDS, nowAt, pastFor, isOnNow } from "../crowd.js";
import { lasts, dayWord } from "../home/logic.js";

const PLUS = raw('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/></svg>');
const STAR = raw('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.5l6.1-.7z" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>');

/* "8:15" and "pm" apart, the hour big and the rest small. A whole hour is "7:00", so the times line up down the list. */
const clock = (t) => {
  const [at, half = ""] = fmtTime(t).split(" ");
  return [at.includes(":") ? at : `${at}:00`, half.toLowerCase()];
};
const many = (n) => `${n} ${n === 1 ? "session" : "sessions"}`;
const long = (d) => fmtDate(d, { weekday: "long", month: "long", day: "numeric" });

/* Every day from today that has been read: seven across, and the rest by swiping. */
export const daysHead = (strip, day) => html`${strip.map((x) => html`<button class="id" type="button" data-act="day" data-id="${x.date}" aria-pressed="${x.date === day}" aria-label="${long(x.date)}${x.count ? `, ${many(x.count)}` : ""}"><small>${fmtDate(x.date, { weekday: "short" })}</small><b>${Number(x.date.slice(8))}</b></button>`)}`;

/* "Tonight" from five on, or when only evening ice is left. */
export function dayTitle(date, today, list, nowMin) {
  if (date === today) return nowMin >= 17 * 60 || (list.length && list.every((s) => toMin(s.start) >= 17 * 60)) ? "Tonight" : "Today";
  return date === addDays(today, 1) ? "Tomorrow" : fmtDate(date, { weekday: "long", month: "short", day: "numeric" });
}

/* About how many to expect: on the ice now, or this slot last time. */
export function crowdWords(s, { crowd, today, nowMin }) {
  const now = isOnNow(s, today, nowMin, toMin) && nowAt(crowd, s.rinkId), past = pastFor(crowd, s.rinkId, s.date, s.start)?.rows?.[0]?.band;
  return now ? now.words.toLowerCase() : past ? BANDS[past].say : "";
}

/* The blue card: your next ice. Its picture is filled in by week.js. */
export function nextCard(s, key, ctx) {
  const [at, half] = clock(s.start), rink = ctx.rinkOf.get(s.rinkId)?.name || "A rink", how = lasts(s), who = crowdWords(s, ctx), day = s.date === ctx.today ? "" : dayWord(s.date, ctx.today);
  const wait = s.date === ctx.today ? toMin(s.start) - ctx.nowMin : null, soon = wait === null ? day : wait <= 0 ? "On now" : wait <= 90 ? `In ${wait} min` : "";
  return html`<button class="ic-next" type="button" data-act="open" data-key="${key}" aria-label="Your next ice: ${kindName(s.kind)} at ${rink}, ${long(s.date)}, ${fmtRange(s.start, s.end)}">
    <span class="ic-words">${soon ? html`<span class="ic-soon">${soon}</span>` : ""}<span class="ic-big">${at}<small>${half}</small></span><b>${kindName(s.kind)}${how ? `, ${how}` : ""}</b><span class="ic-where">${rink}${who ? `, ${who}` : ""}</span></span>
    <span class="ic-pic"><img alt=""></span></button>`;
}

/* One line. what: { key, pick, rink, note, ask, over } is worked out by week.js. */
export function line(s, { key, pick, rink, note = "", ask = "", over = false, change = s.change }) {
  const [at, half] = clock(s.start), how = lasts(s), name = kindName(s.kind), said = `${name} at ${rink}, ${fmtDate(s.date, { weekday: "long" })} ${fmtRange(s.start, s.end)}`;
  return html`<li class="ir-ln ${change ? "has-bar" : ""} ${over ? "is-over" : ""} ${s.cancelled ? "is-off" : ""}">
    <button class="ir-open" type="button" data-act="open" data-key="${key}" aria-label="${s.offCalendar ? "Off the calendar: " : s.cancelled ? "Canceled: " : ""}${said}${note ? `. ${note}` : ""}${ask ? `. ${ask}` : ""}">
      <span class="ir-t">${at}<small>${half}</small></span><i class="lk-bar" data-k="${s.kind}"></i>
      <span class="lk-words"><b>${name}</b><small>${rink}${how && !change ? `, ${how}` : ""}</small>${s.cancelled ? (change ? "" : html`<small class="ir-ask">Canceled</small>`) : ask ? html`<small class="ir-ask">${ask}</small>` : note ? html`<small>${note}</small>` : ""}</span>
    </button>
    ${s.pending ? "" : html`<button class="ir-star" type="button" data-act="pick" data-key="${key}" aria-pressed="${pick}" aria-label="${pick ? "Remove from My picks" : "Add to My picks"}: ${said}">${pick ? STAR : PLUS}</button>`}
    ${change ? html`<div class="ir-bar" data-act="open" data-key="${key}">${iceBar(change)}</div>` : ""}
  </li>`;
}

/* A rink as one line that opens: its own schedule, the way there, who's there now, and what skaters said. */
export function rinkLine(r, { now = "", said = [], see = false, small = "" }) {
  const host = r.schedule_page ? new URL(r.schedule_page).hostname.replace(/^www\./, "") : "";
  return html`<li><details class="ir-rink"><summary class="lk-ln"><i class="dot" data-rk="${r.color || ""}"></i><span class="lk-words"><b>${r.name}</b><small>${r.city}${small ? ` · ${small}` : ""}</small></span></summary>
    <div class="ir-in">${now}${said.map((x) => html`<p class="said">Skaters say: ${x}</p>`)}
      <div class="cluster">${see ? html`<button class="btn btn--small" type="button" data-act="rink-all" data-id="${r.id}" aria-label="See its ice: ${r.name}">See its ice</button>` : ""}
        ${host ? html`<a class="btn btn--plain btn--small" href="${r.schedule_page}" target="_blank" rel="noopener noreferrer" aria-label="Schedule on ${host}, for ${r.name}">Schedule on ${host}</a>` : ""}
        ${r.address ? html`<a class="btn btn--plain btn--small" href="${"https://maps.apple.com/?daddr=" + encodeURIComponent(r.address)}" target="_blank" rel="noopener noreferrer" aria-label="Directions to ${r.name}, in Maps">Directions</a>` : ""}</div>
    </div></details></li>`;
}
