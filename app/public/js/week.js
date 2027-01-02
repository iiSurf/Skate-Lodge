/* The week page: every rink's public sessions for this week or next, with filters, My picks, add to calendar, and
   directions. Text from rinks' calendars only reaches the page through the html tag, which escapes it.

   Phase 5 ("when the ice moves", design/ice-moves.html): sessions skaters keep sit beside the calendars', marked "From
   skaters". Skaters with a rink's stamp, coaches and club presidents may suggest a change; it goes live when someone else
   confirms it. Signed in, picks of those sessions are kept with the account so their changes reach the bell; with no
   account every pick stays on this phone. Every change is a choice from a list, and never shows a name. */

import { html, raw, addDays, fmtDate } from "./util.js";
import { turnIn } from "./frame/turn.js";
import { KINDS, kindName, fmtRange, fmtTime, toMin, buildIcs } from "./ice.js";
import { joinBlocks, todayIn, minutesIn } from "./schedule.js";
import { sayFor, reportFor, linesForRink, historyFor } from "./reports.js";
import { BANDS, nowAt, pastFor, isOnNow, sinceWords } from "./crowd.js";
import { openPersonMenu } from "./safety/menu.js";
import { getClient } from "./account/client.js";
import { gameCall, autoSync, syncSoon } from "./account/auto.js";
import { isWide, WIDE } from "./frame/side.js";
import { weekGrid, placeGrid } from "./ice/weekview.js";
import { storedSession } from "./frame/cloud.js";
import { stamp } from "./account/stamps.js";
import { followIce } from "./ice/follow.js";
import { movedIce } from "./ice/moved.js";
import { iceBar } from "./ice/bar.js";
import { NOTES, noteName, sharedKey, isSharedKey, keptPicks, fromShared, changeLine, waitingWords, dayChoices, TIMES, problemWith, countWords, slotWords, emptyWords, otherRinks } from "./shared.js";
import { ringPush } from "./push.js";
import { onlyFor } from "./friends/same.js";
import { daysHead, dayTitle, nextCard, line, rinkLine } from "./ice/phone.js";
import { nextPicked } from "./home/logic.js";
import { yourPictures } from "./skill/pictures.js";
import { readChoices, saveChoices, choiceKey, rinksByCalendar, kindsAt, iceOn, dayStrip, soonWords, titleTimes } from "./myice.js";

/* What skaters said about this slot: the headline, and tapped, the history of counts (no dates, no names). */
function reportBlock(r) {
  const head = sayFor(r);
  if (!head) return "";
  const h = historyFor(r);
  return html`<details class="said-more"><summary class="said">${head}</summary>
    <p class="sr-only">${h.sentence}</p>
    <div class="said-rows" aria-hidden="true">${h.rows.map((x) => html`<span class="said-k">${x.label}</span><span class="said-dots">${x.n ? "●".repeat(Math.min(x.n, 12)) + (x.n > 12 ? ` ${x.n}` : "") : "–"}</span>`)}</div>
    <p class="note">Last 8 weeks, ${h.reports} ${h.reports === 1 ? "report" : "reports"} from skaters after their session. No names are kept.</p>
  </details>`;
}

/* About how many are on the ice (the owner, 2026-12-22): now, on a session that's on, and the same slot on earlier dates.
   And who is there: friends and clubmates who chose to show it at their check-in, with the time. */
function nowBlock(rinkId, ctx) {
  const n = nowAt(ctx.crowd, rinkId);
  const people = (state.here?.people || []).filter((p) => p.rink === rinkId && Date.now() - Date.parse(p.at) < 3 * 3600000);
  return html`${n ? html`<div class="cr-now"><span class="cr-dots" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => html`<i class="${i < n.dots ? "on" : ""}"></i>`)}</span><span><b>${n.words}</b><span class="note">${n.by}</span></span></div>` : ""}
    ${people.length ? html`<div class="cr-who"><span class="note">Here now:</span>${people.map((p) => html`<button class="chip" type="button" data-act="person" data-id="${p.username}" aria-label="${p.username}, ${p.friend ? "friend" : "clubmate"}, checked in at ${sinceWords(p.at)}. Block or report">${p.username}<span class="note"> ${p.friend ? "" : "clubmate · "}since ${sinceWords(p.at)}</span></button>`)}</div>` : ""}`;
}
function crowdBlock(s, ctx) {
  const past = pastFor(ctx.crowd, s.rinkId, s.date, s.start);
  const row = (label, x) => html`<li><span>${label}</span><span class="cr-bar" aria-hidden="true"><i class="cr-w${x.band}"></i></span><b>${BANDS[x.band].short}</b></li>`;
  return html`${isOnNow(s, ctx.today, ctx.nowMin, toMin) ? nowBlock(s.rinkId, ctx) : ""}
    ${past ? html`<details class="said-more"><summary class="said">${past.last}</summary>
      <p class="cr-h">${past.title}</p>
      <ul class="cr-past">${past.rows.map((x) => row(fmtDate(x.day, { month: "short", day: "numeric" }), x))}${past.year ? row("Last year", past.year) : ""}</ul>
      <p class="note">About how many were on the ice, from skaters who were there. No names are kept.</p>
    </details>` : ""}`;
}

/* A wide window's first visit, signed out with nothing kept here yet, starts at the welcome page (home/welcome.js), once
   a tab; its "Ice times" comes back here. */
try {
  if (isWide() && !location.hash && !location.search && !storedSession() && !sessionStorage.getItem("skatelodge.welcomed") &&
    !["firstday", "practice", "myice", "skates", "picks"].some((k) => localStorage.getItem(`skatelodge.${k}.v1`))) location.replace("/home");
} catch {
  /* no storage: the week shows */
}

const state = { shape: "week", open: null, week: 0, data: null, kinds: new Set(), rinks: new Set(), picksOnly: false, filtersOpen: false, error: "",
  shared: [], moves: [], ice: null, serverPicks: null, unsure: new Set(), msg: "", form: null,
  /* My ice (design/my-ice.html): which view, the day tapped, and the ice chosen, kept on this phone. */
  view: "mine", day: null, chosen: null };
const VIEW = "skatelodge.iceview.v1";
try {
  if (localStorage.getItem(VIEW) === "all") state.view = "all";
} catch {
  /* no storage */
}
/* The ice chosen, read once from this device. Every use goes through here: "Choose my ice" opened from All ice started
   empty, and one tap then kept only that one (sweep 3, 2026-12-23). */
function chosenNow() {
  if (!state.chosen) {
    try {
      state.chosen = readChoices(state.data.rinks.map((r) => r.id));
    } catch {
      /* no storage: start with nothing chosen */
      state.chosen = new Set();
    }
  }
  return state.chosen;
}
function keepChoices() {
  try {
    choicesKept = true;
    saveChoices(state.chosen);
  } catch {
    choicesKept = false;
    /* no storage: the choices last until the page is closed */
  }
}
/* The choices as they're kept now, not as they were when this page opened: the first day's setup, or this page in another
   tab, may have changed them since (2026-12-26). Where nothing can be kept, the page's own go on. */
let choicesKept = true;
function chosenLatest() {
  if (choicesKept) state.chosen = null;
  return chosenNow();
}
/* Which view, said to the styles from the start, so the week buttons don't come or go as the week arrives. */
document.body.dataset.iceView = state.view;
function keepView() {
  forNow = false;
  try {
    localStorage.setItem(VIEW, state.view);
    stamp("settings");
    syncSoon();
  } catch {
    /* ignore */
  }
}
/* Today at the rinks. The answer's own day can be behind: a page left open past midnight, or an answer the network kept for
   a few minutes. The later of the two is right (sweep 3, 2026-12-23). */
const rinkToday = () => {
  const now = todayIn(ZONE), said = state.data?.today;
  return said > now ? said : now;
};
const PICKS = "skatelodge.picks.v1";
/* The week is the rinks' week, by Pacific time, as the server judges it: a phone whose clock is behind asked for last week
   early on a Monday, and was refused (bug hunt, 2026-12-04). */
const ZONE = "America/Los_Angeles";

/* My picks are kept in this browser, and in the account when signed in (account/records.js). Storage can be missing or
   full (private browsing), so every use is guarded. */
const picks = (() => {
  let set = new Set(), kept = true;
  const read = () => {
    try {
      set = new Set(keptPicks(JSON.parse(localStorage.getItem(PICKS) || "[]"), todayIn(ZONE)));
    } catch {
      /* no storage: picks last until the page is closed */
    }
  };
  read();
  const save = () => {
    try {
      localStorage.setItem(PICKS, JSON.stringify(keptPicks([...set], todayIn(ZONE))));
      kept = true;
      stamp("picks");
      syncSoon();
    } catch {
      kept = false; // this page's own go on
    }
  };
  /* Each tap changes the stars as they're kept now: one starred on Home since this page opened went with the next tap
     here, and from the account too (2026-12-26). */
  const latest = () => kept && read();
  return { has: (k) => set.has(k), toggle: (k) => {
    const on = !set.has(k); // as the page showed it
    latest();
    on ? set.add(k) : set.delete(k);
    save();
  }, keys: () => [...set], remove: (k) => (latest(), set.delete(k), save()), read, latest };
})();

const keyOf = (s) => (s.shared ? sharedKey(s.shared) : [s.rinkId, s.date, s.start, s.end, s.kind].join("|"));

/* Signed in, picks of shared sessions are the account's; everything else is this phone's. */
const isPick = (k) => (isSharedKey(k) && state.serverPicks ? state.serverPicks.has(k.slice(7)) : picks.has(k));
const mayAt = (rinkId) => Boolean(state.ice && state.ice.on && Array.isArray(state.ice.rinks) && state.ice.rinks.includes(rinkId));

async function togglePick(k) {
  if (!(isSharedKey(k) && state.serverPicks)) return picks.toggle(k);
  const id = k.slice(7);
  const on = !state.serverPicks.has(id);
  on ? state.serverPicks.add(id) : state.serverPicks.delete(id);
  const r = await gameCall("pick_shared", { p_session: id, p_on: on }).catch(() => null);
  if (!r || r.error || r.ok === false) {
    on ? state.serverPicks.delete(id) : state.serverPicks.add(id);
    state.msg = r && r.why ? r.why : "That pick didn't save. Check your connection and try again.";
    render();
  }
}

/* Picks of shared sessions made on this phone before signing in move up to the account once, then leave the phone. One
   the account refuses (a session that has passed or gone) leaves the phone too: kept, it was asked about again on every
   visit, before the week was drawn, and fifty of them kept any newer pick from moving up (bug hunt, 2026-12-04). Only a
   call that didn't get through keeps it for next time. Runs after the week is drawn, one run at a time. */
let moving = false;
async function moveUp() {
  if (!state.serverPicks || moving) return false;
  moving = true;
  let moved = false;
  try {
    for (const k of picks.keys().filter(isSharedKey).slice(0, 50)) {
      const id = k.slice(7);
      if (!state.serverPicks.has(id)) {
        const r = await gameCall("pick_shared", { p_session: id, p_on: true }).catch(() => null);
        if (!r || r.error) continue;
        if (r.ok !== false) (state.serverPicks.add(id), (moved = true));
      }
      picks.remove(k);
    }
  } finally {
    moving = false;
  }
  return moved;
}

/* Sessions skaters keep, for anyone (signed out too). An empty list when accounts are off here or the call fails. */
async function loadShared(from, to) {
  try {
    const sb = await getClient();
    if (!sb) return [];
    const { data, error } = await sb.rpc("shared_week", { p_from: from, p_to: to });
    return error || !Array.isArray(data) ? [] : data.map(fromShared).filter(Boolean);
  } catch {
    return [];
  }
}

/* What a signed-in skater may do this week (null signed out, or before two-step sign-in). */
async function loadIce(from, to) {
  const r = await gameCall("my_ice", { p_from: from, p_to: to }).catch(() => null);
  return r && !r.error && typeof r === "object" ? r : null;
}
const STAR = raw('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.5l6.1-.7z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>');

function ago(iso) {
  if (!iso) return "";
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 2) return "just now";
  if (min < 60) return `${min} minutes ago`;
  const h = Math.round(min / 60);
  if (h < 36) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  return `${d} days ago`;
}

function monday(offsetWeeks) {
  const t = todayIn(ZONE);
  const d = new Date(t + "T12:00:00");
  const back = (d.getDay() + 6) % 7;
  return addDays(t, -back + 7 * offsetWeeks);
}

/* Each load is numbered: switching weeks quickly starts a new one before the last has answered, and only the newest may
   show, or the page could show one week under another week's dates (bug hunt, 2026-12-03). */
let loads = 0;

function showRange() {
  const start = monday(state.week);
  document.getElementById("range").textContent = `${fmtDate(start, { month: "short", day: "numeric" })} to ${fmtDate(addDays(start, 6), { month: "short", day: "numeric" })}`;
}

async function getWeek(start) {
  const res = await fetch(`/api/week?start=${encodeURIComponent(start)}`, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

/* Both weeks at once: My ice shows the seven days from today, which cross into next week from Tuesday on, and the week
   buttons then switch without waiting. Next week failing on its own leaves this week as it is: the one shown before stays,
   or the page says it couldn't be loaded, and it's asked for again in a minute (2026-12-26). */
const cutOff = (date) => Boolean(state.data?.missing) && date >= state.data.missing;
const cutCard = () => html`<section class="lk-card ir-none"><p>Next week couldn't be loaded</p><button class="btn btn--plain btn--small" type="button" data-act="retry">Try again</button></section>`;
/* Back on this page after a while away: who's here may have ended, so it's asked again. */
onlyFor("Ice", () => {}); // who's here goes with the sign-in (sweep 4, 2026-12-25)
let seenAt = Date.now();
document.addEventListener("visibilitychange", () => {
  if (document.hidden || newDay() || !state.data || Date.now() - seenAt < 60000) return;
  seenAt = Date.now();
  gameCall("who_checked_in").catch(() => null).then((r) => {
    state.here = r;
    if (!document.querySelector("dialog[open]") && state.data) render();
  });
});
/* The rinks' day has changed since the week was asked for, or it was asked for more than ten minutes ago (an app brought
   back at 5:30 still showed noon's list, with a canceled session on it: sweep 4, 2026-12-25): asked for again, once any sheet
   that's open is closed. */
const OLD = 600000;
let askedOn = "", gotAt = 0;
function newDay() {
  if (document.hidden || !state.data || !askedOn || document.querySelector("dialog[open]")) return false;
  if (askedOn === todayIn(ZONE) && Date.now() - gotAt < OLD) return false;
  load();
  return true;
}
/* Each minute, "In 40 min" and what's on now move along too. */
setInterval(() => newDay() || document.hidden || !state.data || document.querySelector("dialog[open]") || render(), 60000).unref?.();

/* Draws the page, first or again: the focus, the scroll and what was opened stay where they were, since the account's part
   and a new day come without a tap. */
function render() {
  const toRink = openRink(), main = document.getElementById("main"), at = document.activeElement, y = globalThis.scrollY || 0;
  const name = (n) => [n.dataset.act, n.dataset.view, n.dataset.id, n.dataset.key, n.getAttribute("href"), n.getAttribute("aria-label")].join("|");
  const box = at?.closest?.("#ice-card, #main"), focused = box && box !== at ? name(at) : null;
  const which = (d) => {
    const card = d.closest(".sess, .other");
    return `${card?.querySelector("[data-key]")?.dataset.key || card?.textContent.slice(0, 60)}|${d.querySelector("summary")?.textContent}`;
  };
  const open = [...main.querySelectorAll("details[open]")].map(which), across = main.querySelector(".mi-rinks")?.scrollLeft || 0;
  draw();
  if (across) main.querySelector(".mi-rinks").scrollLeft = across;
  if (open.length) for (const d of main.querySelectorAll("details")) if (open.includes(which(d))) d.open = true;
  if (focused) [...box.querySelectorAll("a, button, summary")].find((n) => name(n) === focused)?.focus({ preventScroll: true });
  if (globalThis.scrollY !== y && y) scrollTo(0, y);
  toRink?.();
}

/* One rink's ice, all of it: "See ice times" on its card, and a rink chosen in Find (/#rink=kraken), which opened Ice on something
   else (2026-12-26). A rink with no calendar here shows its own card, with the way to its schedule. */
function onlyRink(id) {
  state.view = "all";
  state.week = 0;
  showRange();
  state.rinks = new Set([id]);
  state.kinds.clear();
  state.picksOnly = false;
}
/* forNow: the view was opened by a link, not chosen, so what comes down from the account leaves it alone. */
let asked = null, forNow = false;
function takeRink() {
  const id = /^#rink=([\w-]{1,40})$/.exec(globalThis.location?.hash || "")?.[1];
  if (!id) return;
  history.replaceState(history.state, "", location.pathname + location.search);
  asked = id;
}
takeRink();
/* The day of an ice alert, from the inbox (/#day=2027-01-02), with nothing filtered out: My Ice on a phone, the week on a
   computer, which goes on after My Ice's seven days. */
function takeDay() {
  const day = /^#day=(20\d\d-\d\d-\d\d)$/.exec(globalThis.location?.hash || "")?.[1];
  if (!day) return false;
  history.replaceState(history.state, "", location.pathname + location.search);
  const today = rinkToday();
  if (day < today || day > addDays(monday(0), 13)) return false;
  forNow = true;
  state.view = isWide() ? "all" : "mine";
  state.week = day > addDays(monday(0), 6) ? 1 : 0;
  state.day = day;
  state.kinds.clear();
  state.rinks.clear();
  state.picksOnly = false;
  showRange();
  return true;
}
takeDay();
function openRink() {
  const r = asked && state.data?.rinks.find((x) => x.id === asked);
  if (state.data) asked = null;
  if (!r) return null;
  forNow = true;
  if (r.calendar) return onlyRink(r.id), () => scrollTo(0, 0);
  state.view = "mine";
  return () => {
    const box = [...document.querySelectorAll(".mi-rink, .ir-rinks > *")].find((x) => x.textContent.includes(r.name)), more = box?.querySelector("details");
    if (more) more.open = true;
    box?.scrollIntoView({ block: "center", inline: "center" });
  };
}

async function load() {
  const mine = ++loads;
  const had = state.data, day = todayIn(ZONE);
  state.error = "";
  showRange();
  const start = monday(0);
  const end = addDays(start, 13);
  let drawn = false;
  const extra = Promise.all([loadShared(start, end), loadIce(start, end), gameCall("who_checked_in").catch(() => null), gameCall("my_ice_moves").then((r) => (Array.isArray(r) ? r : []), () => [])]);
  try {
    const [one, two] = await Promise.all([getWeek(start), getWeek(addDays(start, 7)).catch(() => null)]);
    const later = addDays(start, 7), kept = !two && had?.from === start && !had.missing ? had.sessions.filter((s) => s.date >= later) : null;
    const data = { ...one, from: start, sessions: [...one.sessions, ...(two?.sessions || kept || [])], missing: two || kept ? null : later };
    const when = () => (two ? Date.now() : Date.now() - OLD + 50000);
    /* The rinks' own schedules show as soon as they're here; the account's part follows, however slow it is (sweep 3,
       2026-12-23). A page that already shows a week waits and changes once. */
    const early = had ? null : await Promise.race([extra, new Promise((go) => setTimeout(go, 0))]);
    if (mine !== loads) return;
    if (followIce(joinBlocks(data.sessions))) picks.read(), syncSoon();
    if (!had && !early) {
      state.data = data;
      askedOn = day;
      gotAt = when();
      render();
      drawn = true;
    }
    const more = await extra;
    if (mine !== loads) return;
    /* Nothing came with it (signed out, say): the page is right as it is. */
    if (drawn && !more[0].length && !more[1] && !more[2] && !more[3].length) return;
    state.data = data;
    askedOn = day;
    gotAt = when();
    [state.shared, state.ice, state.here, state.moves] = more;
    state.serverPicks = state.ice && Array.isArray(state.ice.picks) ? new Set(state.ice.picks) : null;
    /* Signed in: ask the server to send any alerts that are due, in case the tab that made a change closed first. */
    if (state.ice) ringPush();
  } catch {
    if (mine !== loads) return;
    /* No signal: what's here stays, with anything just said on it, and it's asked for again in a minute. */
    if (had) return (gotAt = 0), render();
    state.data = null;
    state.error = "Schedules couldn't be loaded";
  }
  if (mine !== loads) return;
  render();
  if (!state.error) moveUp().then((moved) => moved && mine === loads && render(), () => {});
}

/* "In 40 min" beside the next session today, in My ice only. */
function soonTag(s, ctx) {
  const words = ctx.mine ? soonWords(s, ctx.today, ctx.nowMin) : null;
  return words ? html` <span class="soon">${words}</span>` : "";
}

function sessionCard(s, ctx) {
  const rink = ctx.rinkOf.get(s.rinkId) || { name: "A rink" };
  const key = keyOf(s);
  const pick = picks.has(key);
  const over = s.date === ctx.today && toMin(s.end) <= ctx.nowMin;
  const src = ctx.sourceOf.get(s.sourceId);
  const check = ctx.checks[s.sourceId] || {};
  const stale = check.lastOk && Date.now() - new Date(check.lastOk).getTime() > 2 * 86400000;
  const what = `${kindName(s.kind)} at ${rink.name}, ${fmtDate(s.date, { weekday: "long" })} ${fmtRange(s.start, s.end)}`;
  const clash = ctx.clashes.get(key);
  /* A title that only repeats the kind ("Freestyle Session", "Public Skating") says nothing new. */
  const plainTitle = /^(free ?style( figure skating)?( session)?|public (skating|session|skate)|stick (n|and|&) puck|learn to skate|collegiate( ice| skate| session)?)$/i;
  /* A title that is only the times again ("10:30 AM -1:00 PM", Sprinker's Ice Lights) says nothing the card doesn't. If it
     names other times, the rink's calendar disagrees with itself, and the card says so. */
  const times = titleTimes(s.title, s.start, s.end);
  const showTitle = s.title && !plainTitle.test(s.title.trim()) && times !== "same";
  return html`<article class="sess ${pick ? "is-pick" : ""} ${over ? "is-over" : ""} ${s.offCalendar ? "is-cancelled" : ""}" data-rk="${rink.color || ""}">
    <div class="info">
      <span class="time">${s.offCalendar ? html`<s>${fmtRange(s.start, s.end)}</s>` : html`${fmtRange(s.start, s.end)}${soonTag(s, ctx)}`}</span>
      <span class="kind">${kindName(s.kind)}</span>
      <span class="rink"><i class="dot" data-rk="${rink.color || ""}"></i>${rink.name}</span>
      ${showTitle ? html`<span class="title">${times === "differs" ? `The rink's calendar also says ${s.title.trim()}. Check its page.` : s.title}</span>` : ""}
      ${slotWords(s.parts) ? html`<span class="slots">${slotWords(s.parts)}</span>` : ""}
      <span class="from ${stale ? "is-stale" : ""}">From ${rink.schedule_page ? html`<a href="${rink.schedule_page}" target="_blank" rel="noopener noreferrer">${src ? src.label : "the rink's calendar"}</a>` : src ? src.label : "the rink's calendar"}${check.lastOk ? html`, checked ${ago(check.lastOk)}` : ""}${stale ? ". It may be out of date." : ""}</span>
      ${over ? html`<span class="from">Finished for today</span>` : ""}
      ${s.offCalendar ? "" : crowdBlock(s, ctx)}
      ${s.offCalendar ? "" : reportBlock(reportFor(ctx.reports, s.rinkId, s.date, s.start))}
    </div>
    <button class="star" type="button" data-act="pick" data-key="${key}" aria-pressed="${pick}" aria-label="${pick ? "Remove from My picks" : "Add to My picks"}: ${what}">${STAR}</button>
    ${s.change || ctx.was?.get(key) ? html`<div class="sess-bar">${iceBar(s.change || ctx.was.get(key))}</div>` : ""}
    ${clash ? html`<p class="clash">Overlaps another pick: ${kindName(clash.kind)} at ${(ctx.rinkOf.get(clash.rinkId) || { name: "another rink" }).name}, ${fmtRange(clash.start, clash.end)}</p>` : ""}
    <div class="acts">
      ${s.offCalendar ? "" : html`<button class="btn btn--plain btn--small" type="button" data-act="ics" data-key="${key}" aria-label="Add to calendar: ${what}">Add to calendar</button>`}
      ${rink.address ? html`<a class="btn btn--plain btn--small" href="${"https://maps.apple.com/?daddr=" + encodeURIComponent(rink.address)}" target="_blank" rel="noopener noreferrer" aria-label="Directions to ${rink.name}, in Maps">Directions</a>` : ""}
    </div>
  </article>`;
}

const ICON_WAIT = "May have changed";

/* "Is this right?": a waiting suggestion, shown to those who may confirm it and to the skaters who picked the session. */
function askBlock(w) {
  if (!w || state.unsure.has(w.id)) return "";
  /* While schedule changes are switched off, nothing can be confirmed or called wrong (bug hunt, 2026-12-04). */
  const on = Boolean(state.ice && state.ice.on);
  const t = waitingWords(w);
  const said = html`${t.was ? html`<span class="was">${t.was}</span> → ` : ""}<b>${t.now}</b>`;
  if (w.mine) return html`<div class="ask" role="note"><p>You suggested: ${said}. It changes once someone else confirms it.</p></div>`;
  if (!w.may || !on) return html`<div class="ask" role="note"><p><b>May have changed.</b> A skater suggested: ${said}. Skaters with this rink's stamp, or a coach, will check it.</p></div>`;
  return html`<div class="ask"><p><b>Is this right?</b> A skater suggested: ${said}.</p>
    <div class="cluster">
      <button class="btn btn--small" type="button" data-act="confirm" data-id="${w.id}">Yes, confirm</button>
      <button class="btn btn--plain btn--small" type="button" data-act="wrong" data-id="${w.id}">This is wrong</button>
      <button class="btn btn--plain btn--small" type="button" data-act="unsure" data-id="${w.id}">Not sure</button>
    </div></div>`;
}

function sharedCard(s, ctx) {
  const rink = ctx.rinkOf.get(s.rinkId) || { name: "A rink" };
  const key = keyOf(s);
  const pick = isPick(key);
  const over = s.date === ctx.today && toMin(s.end) <= ctx.nowMin;
  const what = `${kindName(s.kind)} at ${rink.name}, ${fmtDate(s.date, { weekday: "long" })} ${fmtRange(s.start, s.end)}`;
  const clash = ctx.clashes.get(key);
  const w = ctx.waitingOf.get(s.shared);
  const recent = state.ice && state.ice.recent ? state.ice.recent[s.shared] : null;
  const line = changeLine(s);
  const count = countWords(state.ice && state.ice.counts ? state.ice.counts[s.shared] : null, pick);
  const may = mayAt(s.rinkId) && !over;
  return html`<article class="sess ${pick ? "is-pick" : ""} ${over ? "is-over" : ""} ${s.cancelled ? "is-cancelled" : ""}" data-rk="${rink.color || ""}">
    <div class="info">
      <span class="time">${s.cancelled ? html`<s>${fmtRange(s.start, s.end)}</s>` : fmtRange(s.start, s.end)}${soonTag(s, ctx)}</span>
      <span class="kind">${s.cancelled ? `Canceled: ${kindName(s.kind).toLowerCase()}` : kindName(s.kind)}</span>
      <span class="rink"><i class="dot" data-rk="${rink.color || ""}"></i>${rink.name}</span>
      <span class="tags"><span class="tag tag--people">From skaters</span>${s.waiting ? html` <span class="tag tag--maybe">${ICON_WAIT}</span>` : ""}${count ? html` <span class="count">· ${count}</span>` : ""}</span>
      ${line ? html`<span class="from">${line}</span>` : ""}
      ${s.note && !(s.cancelled && s.note === "cancelled") ? html`<span class="from">${noteName(s.note)}</span>` : ""}
      ${s.price !== null ? html`<span class="from">${s.price === 0 ? "Free" : `$${(s.price / 100).toFixed(2).replace(/\.00$/, "")}`}</span>` : ""}
      ${over ? html`<span class="from">Finished for today</span>` : ""}
      ${s.cancelled ? "" : crowdBlock(s, ctx)}
    </div>
    <button class="star" type="button" data-act="pick" data-key="${key}" aria-pressed="${pick}" aria-label="${pick ? "Remove from My picks" : "Add to My picks"}: ${what}">${STAR}</button>
    ${clash ? html`<p class="clash">Overlaps another pick: ${kindName(clash.kind)} at ${(ctx.rinkOf.get(clash.rinkId) || { name: "another rink" }).name}, ${fmtRange(clash.start, clash.end)}</p>` : ""}
    ${askBlock(w)}
    <div class="acts">
      ${s.cancelled ? "" : html`<button class="btn btn--plain btn--small" type="button" data-act="ics" data-key="${key}" aria-label="Add to calendar: ${what}">Add to calendar</button>`}
      ${rink.address ? html`<a class="btn btn--plain btn--small" href="${"https://maps.apple.com/?daddr=" + encodeURIComponent(rink.address)}" target="_blank" rel="noopener noreferrer" aria-label="Directions to ${rink.name}, in Maps">Directions</a>` : ""}
      ${may && !s.waiting ? html`<button class="btn btn--plain btn--small" type="button" data-act="suggest" data-key="${key}">Suggest a change</button>` : ""}
      ${recent && !recent.mine && !s.waiting && state.ice.on ? (state.ice.trusted
        ? html`<button class="btn btn--plain btn--small" type="button" data-act="undo" data-id="${recent.id}">Put it back</button>`
        : recent.reported ? html`<span class="from">You said the last change is wrong.</span>`
        : html`<button class="btn btn--plain btn--small" type="button" data-act="wrong" data-id="${recent.id}">Last change is wrong</button>`) : ""}
    </div>
  </article>`;
}

/* A new session someone suggested, still waiting. Shown only to those who may confirm it, and to the one who sent it. */
function pendingCard(w, ctx) {
  const rink = ctx.rinkOf.get(w.rink) || { name: "A rink" };
  return html`<article class="sess is-pending" data-rk="${rink.color || ""}">
    <div class="info">
      <span class="time">${fmtRange(w.start, w.end)}</span>
      <span class="kind">${kindName(w.kind)}</span>
      <span class="rink"><i class="dot" data-rk="${rink.color || ""}"></i>${rink.name}</span>
      <span class="tags"><span class="tag tag--maybe">Suggested, not confirmed</span></span>
    </div>
    ${askBlock(w)}
  </article>`;
}

/* ---------- a wide window: the week as a calendar (ice/weekview.js), or one day ---------- */

const inFilters = (s) => (!state.kinds.size || state.kinds.has(s.kind)) && (!state.rinks.size || state.rinks.has(s.rinkId));
const shapeSeg = () => html`<div class="seg iw-shape" role="group" aria-label="Show"><button type="button" data-act="shape" data-id="week" aria-pressed="${state.shape === "week"}">Week</button><button type="button" data-act="shape" data-id="day" aria-pressed="${state.shape === "day"}">Day</button></div>`;
const wideTools = ({ rinks, kinds, plus, picks }) => html`<div class="iw-tools">
  ${shapeSeg()}
  ${rinks.length > 1 || plus ? html`<div class="cluster" role="group" aria-label="Rinks">${rinks.map((r) => html`<button class="chip" type="button" data-act="rink" data-id="${r.id}" aria-pressed="${state.rinks.has(r.id)}"><i class="dot" data-rk="${r.color || ""}"></i>${r.name}</button>`)}${plus ? html`<button class="chip" type="button" data-act="choose">+ Rink</button>` : ""}</div>` : ""}
  <div class="cluster iw-kinds" role="group" aria-label="Kinds of ice">${picks == null ? "" : html`<button class="chip" type="button" data-act="${state.picksOnly ? "all" : "mine"}" aria-pressed="${state.picksOnly}">★ My picks · ${picks}</button>`}${kinds.length > 1 ? kinds.map((k) => html`<button class="chip" type="button" data-act="kind" data-id="${k.id}" aria-pressed="${state.kinds.has(k.id)}">${k.name}</button>`) : ""}${state.kinds.size || state.rinks.size ? html`<button class="chip" type="button" data-act="clear">Clear</button>` : ""}</div>
</div>`;
const strip7 = (strip) => html`<div class="mi-strip" role="group" aria-label="Day">${strip.map((x) => html`<button class="mi-day" type="button" data-act="day" data-id="${x.date}" aria-pressed="${x.date === state.day}" aria-label="${fmtDate(x.date, { weekday: "long", month: "long", day: "numeric" })}${x.count ? `, ${x.count} ${x.count === 1 ? "session" : "sessions"}` : ""}">
      <small>${fmtDate(x.date, { weekday: "short" })}</small><b>${Number(x.date.slice(8))}</b><i class="${x.count ? "on" : ""}"></i></button>`)}</div>`;

/* One session's card: over the calendar, or up from the bottom of a phone. It's drawn again whenever the page is. */
function drawOpen(list, ctx) {
  const dl = document.getElementById("ice-card");
  if (!state.open) return;
  const s = list.find((x) => (x.pending ? `wait:${x.id}` : keyOf(x)) === state.open);
  if (!s) return dl?.close();
  const box = dl || document.body.appendChild(Object.assign(document.createElement("dialog"), { id: "ice-card", className: "sg-dlg iw-card" }));
  box.setAttribute("aria-label", fmtDate(s.date, { weekday: "long", month: "long", day: "numeric" }));
  if (!dl) {
    box.addEventListener("close", () => {
      const k = state.open;
      state.open = null;
      document.querySelector(`#main [data-act="open"][data-key="${CSS.escape(k || "")}"]`)?.focus({ preventScroll: true });
    });
    box.addEventListener("click", (e) => e.target === box && box.close());
  }
  box.innerHTML = String(html`<div class="iw-card-top"><h2>${fmtDate(s.date, { weekday: "long", month: "long", day: "numeric" })}</h2><button type="button" class="btn btn--plain btn--small" data-act="card-close">Close</button></div>${s.pending ? pendingCard(s, ctx) : s.shared ? sharedCard(s, ctx) : sessionCard(s, ctx)}`);
  box.querySelectorAll("[data-rk]").forEach((el) => /^#[0-9a-f]{6}$/i.test(el.dataset.rk) && el.style.setProperty("--rk", el.dataset.rk));
  if (!box.open) box.showModal();
}
/* Choose my ice sits in the header here, as drawn, once there are rinks to choose from. */
function headChoose() {
  const acts = document.querySelector(".top-acts"), had = acts?.querySelector(".iw-choose");
  if (had) had.hidden = Boolean(state.error);
  if (!acts || had || state.error) return;
  const b = document.createElement("button");
  b.type = "button";
  b.className = "btn btn--small iw-choose";
  b.dataset.act = "choose";
  b.textContent = "Choose My Ice";
  acts.prepend(b);
}

function draw() {
  if (isWide()) headChoose();
  const main = document.getElementById("main");
  main.classList?.remove("is-waiting");
  document.querySelectorAll("[data-week]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.week) === state.week)));
  if (state.error) {
    main.innerHTML = String(html`<section class="lk-card is-empty"><span class="jelly" data-c="ice" data-pic="ice" aria-hidden="true"></span><h2>${state.error}</h2><p>Check your signal and try again. Your picks are safe.</p><button class="btn" type="button" data-act="retry">Try again</button></section>`);
    return;
  }
  const d = state.data;
  const today = rinkToday();
  const now = new Date();
  const nowMin = minutesIn(ZONE, now);
  const rinkOf = new Map(d.rinks.map((r) => [r.id, r]));
  const sourceOf = new Map((d.sources || []).map((s) => [s.id, s]));
  const checks = d.checks || {};

  document.body.dataset.iceView = state.view;
  document.querySelectorAll("button[data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === state.view)));
  if (!isWide()) return renderPhone(d, today, nowMin);
  if (state.view === "mine") return renderMine(d, today, now);
  const wk = monday(state.week);
  const inWeek = (s) => s.date >= wk && s.date <= addDays(wk, 6);
  const shared = state.shared.filter((s) => s.date >= today && inWeek(s));
  const weekSessions = d.sessions.filter(inWeek);
  const blocks = joinBlocks(weekSessions.filter((s) => s.date >= today)), moved = movedIce(state.moves, blocks, isPick), all = [...blocks, ...moved.gone.filter((s) => s.date >= today && inWeek(s)), ...shared];
  const waitingOf = new Map();
  const pendingAdds = [];
  for (const w of (state.ice && Array.isArray(state.ice.waiting) ? state.ice.waiting : [])) {
    if (w.session) waitingOf.set(w.session, w);
    else if (w.action === "add" && w.date >= today && inWeek(w)) pendingAdds.push({ ...w, rinkId: w.rink, pending: true });
  }
  /* Picks that overlap on the same day (a cancelled one overlaps nothing). Two sessions of one rink, time and kind share one
     pick, so one never overlaps the other. */
  const picked = all.filter((s) => !s.cancelled && isPick(keyOf(s)));
  const clashes = new Map();
  for (const a of picked) for (const b of picked) if (keyOf(a) !== keyOf(b) && a.date === b.date && a.start < b.end && b.start < a.end && !clashes.has(keyOf(a))) clashes.set(keyOf(a), b);
  const shown = all.filter((s) => (!state.kinds.size || state.kinds.has(s.kind)) && (!state.rinks.size || state.rinks.has(s.rinkId)) && (!state.picksOnly || isPick(keyOf(s))));
  const pendingShown = state.picksOnly ? [] : pendingAdds.filter((s) => (!state.kinds.size || state.kinds.has(s.kind)) && (!state.rinks.size || state.rinks.has(s.rinkId)));

  const withSessions = new Set([...weekSessions, ...shared].map((s) => s.rinkId));
  /* "My picks · N" is this week's picks from today on, the ones My picks lists: it counted every pick ever kept on the
     phone, past ones and other weeks' (bug hunt, 2026-12-04). */
  const pickCount = all.filter((s) => isPick(keyOf(s))).length;
  const kindsHere = KINDS.filter((k) => all.some((s) => s.kind === k.id));
  const rinksHere = d.rinks.filter((r) => withSessions.has(r.id));
  const ctx = { today, nowMin, rinkOf, sourceOf, checks, clashes, waitingOf, was: moved.was, reports: d.reports || [], crowd: d.crowd };

  const days = [], ahead = Array.from({ length: 7 }, (_, i) => addDays(wk, i)).filter((x) => x >= today);
  if (!ahead.includes(state.day)) state.day = ahead[0];
  for (let i = 0; i < 7; i++) {
    const date = addDays(wk, i);
    if (date < today || state.shape === "week" || date !== state.day) continue;
    const list = [...shown, ...pendingShown].filter((s) => s.date === date).sort((a, b) => a.start.localeCompare(b.start));
    if (!list.length) continue;
    days.push(html`<section class="day" aria-label="${fmtDate(date, { weekday: "long", month: "long", day: "numeric" })}">
      <h2>${fmtDate(date, { weekday: "long", month: "short", day: "numeric" })}${date === today ? html` <span class="today">Today</span>` : ""}</h2>
      <div class="sessions">${list.map((s) => (s.pending ? pendingCard(s, ctx) : s.shared ? sharedCard(s, ctx) : sessionCard(s, ctx)))}</div>
    </section>`);
  }

  const active = state.kinds.size + state.rinks.size;
  /* Rinks whose schedule isn't read this week, with their own page's link. Sessions skaters added don't take a rink out
     of this list, or its link would go with it (bug hunt, 2026-12-03). */
  const others = rinksByCalendar(otherRinks(d.rinks, weekSessions, d.sources, checks), d.sources);
  const unread = others.filter((r) => !r.read);
  const addRinks = d.rinks.filter((r) => mayAt(r.id));
  /* Stamps that don't count for schedule changes yet (0019): a second day and a week are needed. */
  const soonIds = state.ice && state.ice.on && Array.isArray(state.ice.soon) ? state.ice.soon : [];
  const soon = d.rinks.filter((r) => soonIds.includes(r.id) && !mayAt(r.id));
  main.innerHTML = String(html`
    ${d.demo ? html`<p class="banner">Made up sessions for testing on this computer. These are not real times.</p>` : ""}
    ${state.msg ? html`<p class="banner" role="status">${state.msg}</p>` : ""}
    ${wideTools({ rinks: rinksHere, kinds: kindsHere, picks: pickCount })}
    ${state.shape === "day" ? strip7(ahead.map((date) => ({ date, count: shown.filter((s) => s.date === date).length }))) : ""}
    ${state.shape === "week" ? weekGrid(Array.from({ length: 7 }, (_, i) => addDays(wk, i)), [...shown, ...pendingShown], { ...ctx, keyOf, isPick, missing: d.missing }) : ""}
    <div class="days">${cutOff(state.shape === "week" ? wk : state.day) ? cutCard() : state.shape === "week" && shown.length + pendingShown.length ? "" : days.length ? days : html`<section class="card empty"><p class="dim">${emptyWords({ picksOnly: state.picksOnly, filters: active > 0, shown: all.length, picks: pickCount, read: withSessions.size > 0 })}</p></section>`}</div>
    ${addRinks.length && !state.picksOnly ? html`<div class="cluster"><button class="btn btn--plain" type="button" data-act="add">+ Add a session${addRinks.length === 1 ? ` at ${addRinks[0].name}` : ""}</button></div>` : ""}
    ${soon.length && !state.picksOnly ? html`<p class="note">You can suggest schedule changes at ${soon.map((r) => r.name).join(", ")} once your stamp there is a week old and you've checked in on two different days.</p>` : ""}
    ${others.length ? html`<section class="stack" aria-labelledby="others-h">
      <h2 id="others-h">More rinks</h2>
      <p class="note">${unread.length === others.length ? "We don't read these schedules yet. Check each rink's own page." : unread.length ? "We don't read some of these schedules yet, and the others have nothing this week. Check each rink's own page." : "Their calendars have nothing this week. Check each rink's own page."}</p>
      <div class="others">${others.map((r) => html`<article class="other" data-rk="${r.color || ""}">
        <span class="name"><i class="dot" data-rk="${r.color || ""}"></i>${r.name}</span>
        <span class="note">${r.city}${r.note ? html` · ${r.note}` : ""}${r.read ? " · Nothing on its calendar this week" : ""}</span>
        ${nowBlock(r.id, ctx)}
        ${linesForRink(d.reports, r.id).map((line) => html`<span class="said">Skaters say: ${line}</span>`)}
        <div class="cluster">
          ${r.schedule_page ? html`<a class="btn btn--plain btn--small" href="${r.schedule_page}" target="_blank" rel="noopener noreferrer" aria-label="Schedule on ${new URL(r.schedule_page).hostname.replace(/^www\./, "")}, for ${r.name}">Schedule on ${new URL(r.schedule_page).hostname.replace(/^www\./, "")}</a>` : ""}
          ${r.address ? html`<a class="btn btn--plain btn--small" href="${"https://maps.apple.com/?daddr=" + encodeURIComponent(r.address)}" target="_blank" rel="noopener noreferrer" aria-label="Directions to ${r.name}, in Maps">Directions</a>` : ""}
        </div>
      </article>`)}</div>
    </section>` : ""}
  `);
  /* Rink colors are set from code, since the page's security rules allow no inline styles. Only real colors get through. */
  main.querySelectorAll("[data-rk]").forEach((el) => {
    if (/^#[0-9a-f]{6}$/i.test(el.dataset.rk)) el.style.setProperty("--rk", el.dataset.rk);
  });
  state.lastShown = { all, rinkOf, addRinks };
  placeGrid(main);
  drawOpen([...all, ...pendingAdds], ctx);
}

function downloadIcs(key) {
  const { all, rinkOf } = state.lastShown || {};
  const s = (all || []).find((x) => keyOf(x) === key);
  if (!s) return;
  const rink = rinkOf.get(s.rinkId) || { id: s.rinkId, name: "Rink", city: "" };
  const text = buildIcs([{ id: key.replace(/[^a-z0-9-]/gi, "-"), rinkId: rink.id, kind: s.kind, date: s.date, days: [], start: s.start, end: s.end, note: s.title || "", price: null, skip: [] }], [{ ...rink, url: rink.schedule_page || rink.website || "" }]).replace("-//MySkate//Ice times//EN", "-//Skate Lodge//Rink schedules//EN");
  const url = URL.createObjectURL(new Blob([text], { type: "text/calendar" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${rink.name} ${s.date}.ics`.replace(/[^\w .-]/g, "");
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ---------- Suggest a change, or add a session: a sheet of choices, no typing (design/ice-moves.html, screen 2) ---------- */

/* My ice: a strip of seven days from today, and the chosen ice on the day tapped. */
function renderMine(d, today, now) {
  const main = document.getElementById("main");
  const nowMin = minutesIn(ZONE, now);
  const rinkOf = new Map(d.rinks.map((r) => [r.id, r]));
  const sourceOf = new Map((d.sources || []).map((s) => [s.id, s]));
  const checks = d.checks || {};
  chosenNow();
  const shared = state.shared.filter((s) => s.date >= today);
  const blocks = joinBlocks(d.sessions.filter((s) => s.date >= today)), moved = movedIce(state.moves, blocks, isPick), all = [...blocks, ...moved.gone.filter((s) => s.date >= today), ...shared];
  /* As on a phone: the kinds you chose, and anything you starred. An iPad turned on its side lost the starred ones (2027-01-01). */
  const starred = (s) => isPick(keyOf(s)), strip = dayStrip(all, state.chosen, today, starred);
  const some = state.chosen.size > 0 || strip.some((x) => iceOn(all, state.chosen, x.date, starred).length);
  if (!strip.some((x) => x.date === state.day)) state.day = today;
  const week = state.shape === "week";
  const list = iceOn(all, state.chosen, state.day, starred).filter(inFilters);
  const picked = all.filter((s) => !s.cancelled && isPick(keyOf(s)));
  const clashes = new Map();
  for (const a of picked) for (const b of picked) if (keyOf(a) !== keyOf(b) && a.date === b.date && a.start < b.end && b.start < a.end && !clashes.has(keyOf(a))) clashes.set(keyOf(a), b);
  const waitingOf = new Map();
  for (const w of state.ice && Array.isArray(state.ice.waiting) ? state.ice.waiting : []) if (w.session) waitingOf.set(w.session, w);
  /* Only the first session today that hasn't finished says how soon. */
  const next = list.find((s) => soonWords(s, today, nowMin));
  const ctx = { today, nowMin, rinkOf, sourceOf, checks, clashes, waitingOf, was: moved.was, reports: d.reports || [], crowd: d.crowd, mine: true };
  const cardCtx = (s) => (s === next ? ctx : { ...ctx, mine: false });
  const dayName = state.day === today ? "Today" : state.day === addDays(today, 1) ? "Tomorrow" : fmtDate(state.day, { weekday: "long", month: "short", day: "numeric" });
  const rinks = rinksByCalendar(d.rinks, d.sources);
  const anyCal = rinks.some((r) => r.calendar);
  main.innerHTML = String(html`
    ${d.demo ? html`<p class="banner">Made up sessions for testing on this computer. These are not real times.</p>` : ""}
    ${state.msg ? html`<p class="banner" role="status">${state.msg}</p>` : ""}
    ${some ? wideTools({ rinks: d.rinks.filter((r) => [...state.chosen].some((k) => k.startsWith(`${r.id}|`)) || picked.some((s) => s.rinkId === r.id)), kinds: KINDS.filter((k) => [...state.chosen].some((c) => c.endsWith(`|${k.id}`)) || picked.some((s) => s.kind === k.id)), plus: true }) : ""}
    ${week && some ? weekGrid(strip.map((x) => x.date), strip.flatMap((x) => iceOn(all, state.chosen, x.date, starred)).filter(inFilters), { ...ctx, keyOf, isPick, missing: d.missing }) : strip7(strip)}
    ${some && cutOff(week ? strip.at(-1).date : state.day) ? cutCard() : week && some ? "" : some ? html`
      <div class="mi-head"><h2>${dayName}</h2><button class="linkish" type="button" data-act="choose">Choose My Ice</button></div>
      ${list.length ? html`<div class="sessions">${list.map((s) => (s.shared ? sharedCard(s, cardCtx(s)) : sessionCard(s, cardCtx(s))))}</div>`
        : html`<section class="card empty"><p class="dim">Nothing in My Ice ${state.day === today ? "today" : `on ${fmtDate(state.day, { weekday: "long" })}`}. <button class="linkish" type="button" data-view="all">See All Ice</button></p></section>`}`
    : html`<section class="lk-card is-empty">
      <span class="jelly" data-c="ice" data-pic="ice" aria-hidden="true"></span>
      <h2>Which ice do you skate?</h2>
      <p>Choose the rinks and kinds of ice you'd go to, and each day shows just those.</p>
      <button class="btn" type="button" data-act="choose">Choose My Ice</button>
      <button class="linkish" type="button" data-view="all">Or see All Ice</button>
    </section>`}
    <section class="stack" aria-labelledby="mi-rinks-h">
      <h2 class="mi-rinks-h" id="mi-rinks-h">${anyCal ? "Rinks · with calendars first" : "Rinks"}</h2>
      <div class="mi-rinks">${rinks.map((r) => html`<article class="mi-rink" data-rk="${r.color || ""}">
        <b>${r.name}</b><span class="note">${r.city}</span>
        ${r.calendar ? html`<span class="mi-cal">Calendar</span>` : ""}
        ${r.calendar ? html`<button class="btn btn--plain btn--small" type="button" data-act="rink-all" data-id="${r.id}" aria-label="See ice times: ${r.name}">See ice times</button>`
          : r.schedule_page ? html`<a class="btn btn--plain btn--small" href="${r.schedule_page}" target="_blank" rel="noopener noreferrer" aria-label="Its schedule: ${r.name}, on the rink's own site">Its schedule</a>` : ""}
      </article>`)}</div>
    </section>
  `);
  main.querySelectorAll("[data-rk]").forEach((el) => {
    if (/^#[0-9a-f]{6}$/i.test(el.dataset.rk)) el.style.setProperty("--rk", el.dataset.rk);
  });
  state.lastShown = { all, rinkOf, addRinks: d.rinks.filter((r) => mayAt(r.id)), rinks, mineAll: all };
  placeGrid(main);
  drawOpen(all, ctx);
}

/* ---------- a phone: the days in the band, your next ice, and one day as a list (ice/phone.js) ---------- */

const COLOUR = /^#[0-9a-f]{6}$/i;
/* Every day from today to the end of next week, each with how many sessions it has. */
const daysAhead = (today, count) => {
  const last = addDays(monday(0), 13), out = [];
  for (let d = today; d <= last && out.length < 14; d = addDays(d, 1)) out.push({ date: d, count: count(d) });
  return out;
};
let headSaid = "";
function drawDays(strip) {
  const box = document.getElementById("ice-days"), says = JSON.stringify([strip, state.day]);
  if (!box || says === headSaid) return;
  headSaid = says;
  box.innerHTML = String(html`${daysHead(strip, state.day)}`);
  const on = box.querySelector('[aria-pressed="true"]');
  /* A day picked further on, from a link in the page, is brought into view. */
  if (on && box.clientWidth && (on.offsetLeft < box.scrollLeft || on.offsetLeft + on.offsetWidth > box.scrollLeft + box.clientWidth)) box.scrollLeft = on.offsetLeft - 10;
}
function renderPhone(d, today, nowMin) {
  const main = document.getElementById("main"), mine = state.view === "mine", rinkOf = new Map(d.rinks.map((r) => [r.id, r]));
  chosenNow();
  const blocks = joinBlocks(d.sessions.filter((s) => s.date >= today)), moved = movedIce(state.moves, blocks, isPick), all = [...blocks, ...moved.gone.filter((s) => s.date >= today), ...state.shared.filter((s) => s.date >= today)];
  const waitingOf = new Map(), pendingAdds = [];
  for (const w of state.ice && Array.isArray(state.ice.waiting) ? state.ice.waiting : []) {
    if (w.session) waitingOf.set(w.session, w);
    else if (w.action === "add" && w.date >= today) pendingAdds.push({ ...w, rinkId: w.rink, pending: true });
  }
  const picked = all.filter((s) => !s.cancelled && isPick(keyOf(s))), clashes = new Map();
  for (const a of picked) for (const b of picked) if (keyOf(a) !== keyOf(b) && a.date === b.date && a.start < b.end && b.start < a.end && !clashes.has(keyOf(a))) clashes.set(keyOf(a), b);
  /* My ice: the kinds you chose, and anything you starred. All ice: everything, or what the filters leave. */
  const wanted = mine ? (s) => state.chosen.has(choiceKey(s.rinkId, s.kind)) || isPick(keyOf(s)) : (s) => inFilters(s) && (!state.picksOnly || isPick(keyOf(s)));
  const shown = all.filter(wanted), waiting = mine || state.picksOnly ? [] : pendingAdds.filter(inFilters);
  const strip = daysAhead(today, (x) => shown.filter((s) => s.date === x && !s.cancelled).length);
  if (!strip.some((x) => x.date === state.day)) state.day = today;
  drawDays(strip);
  const ctx = { today, nowMin, rinkOf, sourceOf: new Map((d.sources || []).map((s) => [s.id, s])), checks: d.checks || {}, clashes, waitingOf, was: moved.was, reports: d.reports || [], crowd: d.crowd };
  const over = (s) => s.date === today && toMin(s.end) <= nowMin, ofDay = [...shown, ...waiting].filter((s) => s.date === state.day).sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  const done = ofDay.filter(over), list = state.past ? ofDay : ofDay.filter((s) => !over(s)), title = dayTitle(state.day, today, list, nowMin), started = mine && !state.chosen.size && !shown.length && !(d.missing && picks.keys().some((k) => k.split("|")[1] >= d.missing));
  const next = mine && !started ? nextPicked(all, isPick, today, nowMin, state.chosen) : null, showNext = next && (state.day === today || next.date === state.day);
  const row = (s) => {
    const key = s.pending ? `wait:${s.id}` : keyOf(s), w = s.pending ? s : waitingOf.get(s.shared), clash = clashes.get(key), count = s.shared && state.ice?.counts ? countWords(state.ice.counts[s.shared], isPick(key)) : "";
    const ask = s.pending || (w && w.may && !w.mine && state.ice?.on && !state.unsure.has(w.id)) ? "Is this right?" : s.waiting ? ICON_WAIT : clash ? `Overlaps your ${fmtTime(clash.start).toLowerCase()}` : "";
    return line(s, { key, pick: !s.pending && isPick(key), rink: (rinkOf.get(s.rinkId) || { name: "A rink" }).name, over: over(s), ask, note: count, change: s.change || moved.was.get(key) });
  };
  const later = strip.find((x) => x.date > state.day && x.count), kindsHere = KINDS.filter((k) => all.some((s) => s.kind === k.id)), rinksHere = d.rinks.filter((r) => all.some((s) => s.rinkId === r.id));
  const active = state.kinds.size + state.rinks.size + (state.picksOnly ? 1 : 0), count = list.filter((s) => !s.cancelled).length, says = cutOff(state.day) && !count ? "Not loaded" : `${count} ${count === 1 ? "session" : "sessions"}`;
  const cal = rinksByCalendar(mine ? d.rinks : otherRinks(d.rinks, d.sessions, d.sources, d.checks || {}), d.sources), addRinks = d.rinks.filter((r) => mayAt(r.id));
  const soonIds = state.ice && state.ice.on && Array.isArray(state.ice.soon) ? state.ice.soon : [], soon = d.rinks.filter((r) => soonIds.includes(r.id) && !mayAt(r.id));
  const where = state.day === today ? title.toLowerCase() : state.day === addDays(today, 1) ? "tomorrow" : `on ${fmtDate(state.day, { weekday: "long" })}`;
  main.innerHTML = String(html`
    ${d.demo ? html`<p class="banner">Made up sessions for testing on this computer. These are not real times.</p>` : ""}
    ${state.msg ? html`<p class="banner" role="status">${state.msg}</p>` : ""}
    ${showNext ? nextCard(next, keyOf(next), ctx) : ""}
    ${started ? html`<section class="lk-card is-empty"><span class="jelly" data-c="ice" data-pic="ice" aria-hidden="true"></span><h2>Which ice do you skate?</h2><p>Choose your rinks and kinds of ice, and each day shows just those.</p><button class="btn" type="button" data-act="choose">Choose My Ice</button></section>` : html`<section class="ir-sec" aria-labelledby="ir-h">
      <div class="lk-h"><h2 id="ir-h">${title}</h2><button type="button" data-act="${mine ? "choose" : "filters"}" ${mine ? "" : html`aria-expanded="${state.filtersOpen}"${state.filtersOpen ? html` aria-controls="filter-panel"` : ""}`} aria-label="${says}. ${mine ? "Choose My Ice" : "Filter"}">${says}${!mine && active ? " · filtered" : ""}</button></div>
      ${!mine && state.filtersOpen ? html`<div class="lk-card ir-filters stack" id="filter-panel">
        <div class="cluster"><button class="chip" type="button" data-act="${state.picksOnly ? "all" : "mine"}" data-id="picks" aria-pressed="${state.picksOnly}">★ My picks · ${all.filter((s) => isPick(keyOf(s))).length}</button>${active ? html`<button class="chip" type="button" data-act="clear">Clear</button>` : ""}</div>
        ${kindsHere.length > 1 ? html`<span class="label" id="f-kind">Type</span><div class="cluster" role="group" aria-labelledby="f-kind">${kindsHere.map((k) => html`<button class="chip" type="button" data-act="kind" data-id="${k.id}" aria-pressed="${state.kinds.has(k.id)}">${k.name}</button>`)}</div>` : ""}
        ${rinksHere.length > 1 ? html`<span class="label" id="f-rink">Rink</span><div class="cluster" role="group" aria-labelledby="f-rink">${rinksHere.map((r) => html`<button class="chip" type="button" data-act="rink" data-id="${r.id}" aria-pressed="${state.rinks.has(r.id)}"><i class="dot" data-rk="${r.color || ""}"></i>${r.name}</button>`)}</div>` : ""}
      </div>` : ""}
      ${list.length ? html`<ul class="lk-card ir">${list.map(row)}</ul>` : cutOff(state.day) ? cutCard() : html`<div class="lk-card ir-none"><p>${done.length ? `No more ice ${where}` : `No ice ${where}`}</p>${later ? html`<button class="btn btn--plain btn--small" type="button" data-act="day" data-id="${later.date}">See ${fmtDate(later.date, { weekday: "long" })}</button>` : active ? html`<button class="btn btn--plain btn--small" type="button" data-act="clear">Clear filters</button>` : mine ? html`<button class="btn btn--plain btn--small" type="button" data-view="all">See All Ice</button>` : ""}</div>`}
      ${done.length && !state.past ? html`<button class="ir-past" type="button" data-act="past">${done.length} earlier today</button>` : ""}
      ${addRinks.length && !mine && !state.picksOnly ? html`<div class="cluster"><button class="btn btn--plain" type="button" data-act="add">+ Add a session${addRinks.length === 1 ? ` at ${addRinks[0].name}` : ""}</button></div>` : ""}
      ${soon.length && !mine && !state.picksOnly ? html`<p class="note">You can suggest schedule changes at ${soon.map((r) => r.name).join(", ")} once your stamp there is a week old and you've checked in on two different days.</p>` : ""}
    </section>`}
    ${cal.length ? html`<section aria-labelledby="ir-r"><div class="lk-h"><h2 id="ir-r">${mine ? "Rinks" : "More rinks"}</h2></div>
      <ul class="lk-card ir-rinks">${cal.map((r) => rinkLine(r, { now: nowBlock(r.id, ctx), said: linesForRink(d.reports, r.id), see: mine && r.calendar, small: r.note || (mine ? (r.calendar ? "Calendar" : "") : r.read ? "Nothing on its calendar this week" : "") }))}</ul></section>` : ""}
  `);
  main.querySelectorAll("[data-rk]").forEach((x) => COLOUR.test(x.dataset.rk) && x.style.setProperty("--rk", x.dataset.rk));
  state.lastShown = { all, rinkOf, addRinks, rinks: cal, mineAll: all };
  const you = main.querySelector(".ic-pic img");
  if (you) yourPictures([{ img: you, id: "sit" }]).catch(() => {});
  drawOpen([...all, ...pendingAdds], ctx);
}
if (!isWide()) {
  state.day ||= todayIn(ZONE); // a link's day stays (takeDay)
  drawDays(daysAhead(todayIn(ZONE), () => 0));
}


/* Choose my ice: one row per rink (calendar rinks first), a chip for each kind of ice that rink has. */
function chooserEl() {
  let dl = document.getElementById("myice");
  if (!dl) {
    dl = document.createElement("dialog");
    dl.id = "myice";
    dl.className = "sg-dlg";
    dl.setAttribute("aria-labelledby", "mi-h");
    dl.addEventListener("close", () => render());
    document.body.appendChild(dl);
  }
  return dl;
}

const doneWords = (n) => (n ? `Done · ${n} ${n === 1 ? "kind" : "kinds"} of ice` : "Done");

function renderChooser() {
  const d = state.data;
  if (!d) return;
  const all = (state.lastShown && state.lastShown.mineAll) || d.sessions;
  const rinks = rinksByCalendar(d.rinks, d.sources);
  const row = (r) => html`<div class="mi-row" data-rk="${r.color || ""}">
    <span class="mi-name">${r.name}${r.calendar ? html` <span class="mi-cal">Calendar</span>` : ""}</span>
    <div class="cluster" role="group" aria-label="${r.name}">${kindsAt(r.id, all, state.chosen).map((k) => html`<button class="chip" type="button" data-act="mi-kind" data-id="${choiceKey(r.id, k)}" aria-pressed="${state.chosen.has(choiceKey(r.id, k))}">${kindName(k)}</button>`)}</div>
  </div>`;
  const cal = rinks.filter((r) => r.calendar);
  const rest = rinks.filter((r) => !r.calendar);
  const n = state.chosen.size;
  const dl = chooserEl();
  dl.innerHTML = String(html`<div class="sg">
    <h2 id="mi-h">Choose My Ice</h2>
    <p class="sg-sub">Tap the kinds of ice you'd go to. Only these show in My Ice. If you're signed in, they're kept in your account. If not, on this device.</p>
    ${cal.length ? html`<h3 class="label">Read from the rink's calendar</h3>${cal.map(row)}` : ""}
    ${rest.length ? html`<h3 class="label">Updated by skaters</h3>${rest.map(row)}` : ""}
    <button class="btn" type="button" data-act="mi-done">${doneWords(n)}</button>
  </div>`);
  dl.querySelectorAll("[data-rk]").forEach((el) => {
    if (/^#[0-9a-f]{6}$/i.test(el.dataset.rk)) el.style.setProperty("--rk", el.dataset.rk);
  });
}

function sheetEl() {
  let d = document.getElementById("suggest");
  if (!d) {
    d = document.createElement("dialog");
    d.id = "suggest";
    d.className = "sg-dlg";
    d.setAttribute("aria-labelledby", "sg-h");
    d.addEventListener("close", () => (state.form = null));
    d.addEventListener("change", (e) => {
      if (!state.form || !e.target.matches("select[data-field]")) return;
      state.form[e.target.dataset.field] = e.target.value;
      state.form.error = "";
    });
    document.body.appendChild(d);
  }
  return d;
}

function openSheet(form) {
  state.form = { error: "", busy: false, more: false, note: null, ...form };
  const today = rinkToday();
  if (state.form.date && state.form.date > addDays(today, 6)) state.form.more = true;
  renderSheet();
  const d = sheetEl();
  if (!d.open) d.showModal();
  d.querySelector("button")?.focus();
}

function renderSheet() {
  const f = state.form;
  if (!f) return;
  const { rinkOf, addRinks } = state.lastShown;
  const s = f.session;
  const rink = rinkOf.get(f.rink) || { name: "this rink" };
  const today = rinkToday();
  const days = dayChoices(today).filter((x) => x.date <= addDays(monday(0), 13)).slice(0, f.more ? 36 : 7) /* only days this page shows, or nobody could confirm it (sweep 4, 2026-12-25) */;
  const opts = (v) => [...new Set([...(TIMES.includes(v) ? [] : v ? [v] : []), ...TIMES])].sort().map((t) => html`<option value="${t}" ${t === v ? "selected" : ""}>${fmtTime(t)}</option>`);
  sheetEl().innerHTML = String(html`<form method="dialog" class="sg">
    <h2 id="sg-h">${f.action === "add" ? "Add a session" : "Suggest a change"}</h2>
    ${s ? html`<p class="sg-sub">${kindName(s.kind)} · ${fmtDate(s.date, { weekday: "short", month: "short", day: "numeric" })}, ${fmtRange(s.start, s.end)} · ${rink.name}</p>` : ""}
    ${s ? html`<div class="seg sg-seg" role="group" aria-label="What changed">
      <button type="button" data-act="sg-action" data-id="move" aria-pressed="${f.action === "move"}">Moved</button>
      <button type="button" data-act="sg-action" data-id="cancel" aria-pressed="${f.action === "cancel"}" ${s.cancelled ? "disabled" : ""}>Canceled</button>
    </div>` : ""}
    ${f.action === "add" && addRinks.length > 1 ? html`<span class="label" id="sg-rink">Rink</span><div class="cluster" role="group" aria-labelledby="sg-rink">${addRinks.map((r) => html`<button class="chip" type="button" data-act="sg-rink" data-id="${r.id}" aria-pressed="${f.rink === r.id}">${r.name}</button>`)}</div>` : ""}
    ${f.action === "add" ? html`<span class="label" id="sg-kind">Kind</span><div class="cluster" role="group" aria-labelledby="sg-kind">${KINDS.map((k) => html`<button class="chip" type="button" data-act="sg-kind" data-id="${k.id}" aria-pressed="${f.kind === k.id}">${k.name}</button>`)}</div>` : ""}
    ${f.action !== "cancel" ? html`
      <span class="label" id="sg-day">Day</span>
      <div class="cluster" role="group" aria-labelledby="sg-day">${days.map((x) => html`<button class="chip" type="button" data-act="sg-day" data-id="${x.date}" aria-pressed="${f.date === x.date}">${x.label}</button>`)}${f.more ? "" : html`<button class="chip" type="button" data-act="sg-more">More…</button>`}</div>
      <span class="label">Time</span>
      <div class="sg-times">
        <label>Starts <select data-field="start">${opts(f.start)}</select></label>
        <label>Ends <select data-field="end">${opts(f.end)}</select></label>
      </div>` : ""}
    <span class="label" id="sg-why">Why <span class="note">(optional)</span></span>
    <div class="cluster" role="group" aria-labelledby="sg-why">${NOTES.map(([id, name]) => html`<button class="chip" type="button" data-act="sg-note" data-id="${id}" aria-pressed="${f.note === id}">${name}</button>`)}</div>
    <p class="rule">${state.ice?.trusted ? "You're a coach or club president, so it changes at once." : `It changes once another skater with a stamp at ${rinkOf.has(f.rink) ? rink.name : "that rink"}, or a coach, confirms it.`} Your name is never shown.</p>
    ${f.error ? html`<p class="banner banner--error" role="alert">${f.error}</p>` : ""}
    <div class="cluster">
      <button class="btn" type="button" data-act="sg-send" ${f.busy ? "disabled" : ""}>${f.busy ? "Sending…" : f.action === "add" ? "Send the new session" : "Send suggestion"}</button>
      <button class="btn btn--plain" type="button" data-act="sg-close">Not now</button>
    </div>
  </form>`);
}

async function sendSheet() {
  const f = state.form;
  const today = rinkToday();
  const problem = problemWith(f, today);
  if (problem) return ((f.error = problem), renderSheet());
  f.busy = true;
  renderSheet();
  const args = f.action === "cancel" ? { p_action: "cancel", p_session: f.session.shared, p_note: f.note }
    : { p_action: f.action, p_rink: f.action === "add" ? f.rink : null, p_session: f.session ? f.session.shared : null, p_kind: f.kind,
        p_day: f.date, p_start: f.start, p_end: f.end, p_price: f.session ? f.session.price : null, p_note: f.note };
  const r = await gameCall("suggest_change", args).catch(() => null);
  f.busy = false;
  f.error = !r ? "Sign in again (with your 6 digit code) to send this." : r.error ? "That didn't send. Check your connection and try again." : !r.ok ? r.why || "That didn't send." : "";
  /* The sheet was closed, or another opened, while this one was sending: what happened goes on the page, and the sheet
     now open is left alone. It closed the new sheet, and a change that went through said nothing (bug hunt, 2026-12-04). */
  const here = state.form === f;
  if (f.error && here) return renderSheet();
  if (here) sheetEl().close();
  /* A new session has no one who picked it yet, so no one to hear (bug hunt, 2026-12-04). */
  state.msg = f.error ? `Your suggestion didn't send. ${f.error}` : r.live ? (f.action === "add" ? "Done. It's live now." : "Done. It's live now, and skaters who picked it will be told.") : "Sent. It changes once someone else confirms it.";
  if (!f.error && r.live) ringPush();
  if (f.error) return render();
  load();
}

/* Confirm, "This is wrong", or put back: each goes to the server, which decides; the page only says what came back. */
/* One at a time for each change: a double tap sent it twice, and the second answer ("That change isn't waiting any more")
   replaced the first (bug hunt, 2026-12-04). */
const deciding = new Set();
async function decide(name, id, said) {
  if (deciding.has(id)) return;
  deciding.add(id);
  const r = await gameCall(name, { p_id: Number(id) }).catch(() => null).finally(() => deciding.delete(id));
  state.msg = !r ? "Sign in again (with your 6 digit code) to do this." : r.error ? "That didn't go through. Check your connection and try again." : !r.ok ? r.why || "That didn't go through." : said(r);
  /* A confirm, an undo or a "this is wrong" may have made a change live: the server sends what's due, if anything. */
  if (r && !r.error && r.ok) ringPush();
  load();
}

document.addEventListener("click", (e) => {
  const sg = e.target.closest("#suggest [data-act]");
  if (sg) {
    const f = state.form;
    if (!f) return;
    const act = sg.dataset.act;
    if (act === "sg-close") return sheetEl().close();
    if (act === "sg-send") return sendSheet();
    if (act === "sg-action") f.action = sg.dataset.id;
    else if (act === "sg-rink") f.rink = sg.dataset.id;
    else if (act === "sg-kind") f.kind = sg.dataset.id;
    else if (act === "sg-day") f.date = sg.dataset.id;
    else if (act === "sg-more") f.more = true;
    else if (act === "sg-note") f.note = f.note === sg.dataset.id ? null : sg.dataset.id;
    f.error = "";
    renderSheet();
    const again = document.querySelector(`#suggest [data-act="${act}"]${sg.dataset.id ? `[data-id="${CSS.escape(sg.dataset.id)}"]` : ""}`) || document.querySelector('#suggest [data-act="sg-day"]:last-of-type');
    if (again) again.focus();
    return;
  }
  const mi = e.target.closest("#myice [data-act]");
  if (mi) {
    if (mi.dataset.act === "mi-done") return chooserEl().close();
    if (mi.dataset.act === "mi-kind") {
      const k = mi.dataset.id;
      const on = !chosenNow().has(k);
      chosenLatest();
      on ? state.chosen.add(k) : state.chosen.delete(k);
      keepChoices();
      /* Changed in place: drawing the sheet again would replay its slide-in on every tap. */
      mi.setAttribute("aria-pressed", String(state.chosen.has(k)));
      const done = document.querySelector('#myice [data-act="mi-done"]');
      if (done) done.textContent = doneWords(state.chosen.size);
    }
    return;
  }
  const weekBtn = e.target.closest("[data-week]");
  if (weekBtn) {
    state.week = Number(weekBtn.dataset.week);
    showRange();
    if (state.data) render();
    return;
  }
  const viewBtn = e.target.closest("button[data-view]");
  if (viewBtn) {
    state.view = viewBtn.dataset.view === "all" ? "all" : "mine";
    keepView();
    /* In a wide window both views use the same filters: one set for All ice emptied My ice (review, 2026-12-23). */
    if (isWide()) (state.rinks.clear(), state.kinds.clear());
    if (state.data) (render(), turnIn([...document.getElementById("main").children]));
    return;
  }
  const b = e.target.closest("[data-act]");
  if (!b) return;
  const act = b.dataset.act;
  if (act === "retry") return load();
  if (act === "person") return openPersonMenu(b.dataset.id, b, [], { onDone: () => load() });
  if (act === "card-close") return document.getElementById("ice-card")?.close();
  if (act === "open") {
    state.open = b.dataset.key;
    return render();
  }
  if (act === "open-day" || act === "shape") {
    state.shape = act === "shape" ? b.dataset.id : "day";
    if (act === "open-day") state.day = b.dataset.id;
    render();
    document.querySelector(act === "shape" ? `[data-act="shape"][data-id="${state.shape}"]` : `[data-act="day"][data-id="${CSS.escape(state.day)}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (act === "choose") {
    if (!state.data) return;
    chosenNow();
    /* A new sheet each time, so it never keeps where it was scrolled last time. */
    const old = document.getElementById("myice");
    if (old) old.remove();
    renderChooser();
    const dl = chooserEl();
    dl.showModal();
    return;
  }
  if (act === "day") {
    state.day = b.dataset.id;
    render();
    const again = document.querySelector(`[data-act="day"][data-id="${CSS.escape(state.day)}"]`);
    if (again) again.focus();
    return;
  }
  if (act === "rink-all") {
    onlyRink(b.dataset.id);
    keepView();
    render();
    window.scrollTo(0, 0);
    return;
  }
  state.msg = "";
  /* What opens another sheet, or says how it went on the page, closes the card first. */
  if (["suggest", "confirm", "wrong", "undo"].includes(act)) document.getElementById("ice-card")?.close();
  if (act === "suggest" || act === "add") {
    const s = act === "suggest" ? (state.lastShown.all || []).find((x) => keyOf(x) === b.dataset.key) : null;
    if (act === "suggest" && !s) return;
    const rink = s ? s.rinkId : state.lastShown.addRinks.length === 1 ? state.lastShown.addRinks[0].id : null;
    return openSheet(s ? { action: "move", session: s, rink, kind: s.kind, date: s.date, start: s.start, end: s.end }
      : { action: "add", session: null, rink, kind: null, date: null, start: "18:00", end: "19:00" });
  }
  if (act === "confirm") {
    /* A new session that someone suggested has no one who picked it yet (bug hunt, 2026-12-04). */
    const w = (state.ice && Array.isArray(state.ice.waiting) ? state.ice.waiting : []).find((x) => String(x.id) === b.dataset.id);
    return decide("confirm_change", b.dataset.id, () => (w && w.action === "add" ? "Confirmed. It's live now." : "Confirmed. It's live, and skaters who picked it will be told."));
  }
  if (act === "wrong") {
    /* A waiting suggestion is turned down by two skaters, or one coach or club president (the owner, 2026-12-13; 0047). */
    const waiting = (state.ice && Array.isArray(state.ice.waiting) ? state.ice.waiting : []).some((x) => String(x.id) === b.dataset.id);
    return decide("report_change", b.dataset.id, (r) => (r.done === "declined" ? "Thanks. That suggestion won't go live." : r.done === "undone" ? "Thanks. It's back as it was."
      : waiting ? "Thanks. It's turned down once one more skater, or a coach, says so." : "Thanks. It goes back once 3 skaters, or a coach, say so."));
  }
  if (act === "undo") return decide("undo_change", b.dataset.id, () => "Put back as it was. Skaters who picked it will be told.");
  if (act === "past") state.past = true;
  else if (act === "unsure") state.unsure.add(Number(b.dataset.id));
  else if (act === "pick") togglePick(b.dataset.key);
  else if (act === "ics") return downloadIcs(b.dataset.key);
  else if (act === "all") state.picksOnly = false;
  else if (act === "mine") state.picksOnly = true;
  else if (act === "filters") state.filtersOpen = !state.filtersOpen;
  else if (act === "clear") (state.kinds.clear(), state.rinks.clear(), isWide() || (state.picksOnly = false));
  else if (act === "kind") state.kinds.has(b.dataset.id) ? state.kinds.delete(b.dataset.id) : state.kinds.add(b.dataset.id);
  else if (act === "rink") state.rinks.has(b.dataset.id) ? state.rinks.delete(b.dataset.id) : state.rinks.add(b.dataset.id);
  render();
  /* Keep the focus on the control that was used, after the page is drawn again. */
  const again = document.querySelector(`[data-act="${act}"]${b.dataset.key ? `[data-key="${CSS.escape(b.dataset.key)}"]` : ""}${b.dataset.id ? `[data-id="${CSS.escape(b.dataset.id)}"]` : ""}`);
  /* "My picks" is one chip in a wide window, and turns into its opposite. */
  const turned = !again && (act === "mine" || act === "all") && document.querySelector('.iw-kinds [data-act="mine"], .iw-kinds [data-act="all"]');
  if (again || turned) (again || turned).focus();
});

if (typeof matchMedia === "function") matchMedia(WIDE).addEventListener?.("change", () => {
  document.getElementById("ice-card")?.close();
  if (state.view === "mine") (state.rinks.clear(), state.kinds.clear());
  if (state.data) render();
});
load();
/* Back from Home, or changed in another tab: the stars and choices are as they're kept now (2026-12-26). */
const reread = () => {
  picks.latest();
  state.chosen = null;
  if (state.data && !document.querySelector("dialog[open]")) render();
};
addEventListener("pageshow", (e) => e.persisted && (reread(), load()));
addEventListener("hashchange", () => {
  takeRink();
  const day = takeDay();
  if (state.data && (asked || day)) render();
  if (day) scrollTo(0, 0);
});
addEventListener("storage", (e) => (e.key === null || e.key === PICKS || e.key === "skatelodge.myice.v1") && reread());
/* Picks, choices and the view changed on another phone come down, and the page is drawn again with them. */
autoSync({
  onChanged: () => {
    picks.read();
    state.chosen = null;
    if (!forNow) try {
      state.view = localStorage.getItem(VIEW) === "all" ? "all" : "mine";
    } catch {
      /* no storage */
    }
    document.body.dataset.iceView = state.view;
    if (state.data || state.error) render();
  },
});
