/* Further down Home (design/new-look-mix-home.jpg, the owner's yes 2026-12-23): the club's calendar (home/calendar.js), or what's
   coming up without one, the newest message (right under your level, and it opens Messages), your club's weekly challenge (challenge/home.js), its open order and hours, and your level. Asked of
   the account once Home itself is drawn, at most once a minute, and only what the Club page and Messages ask too: nothing
   here is new to the server, and "on now" says who, never where. Built with text, never HTML. */

import { forgetClub } from "../account/clear.js";
import { icon, thing } from "../frame/icons.js";
import { askOnce, newMessages, keepClub } from "../frame/side.js";
import { storedSession } from "../frame/cloud.js";
import { gameCall, myProgress } from "../account/auto.js";
import { fmtTime, kindName, toMin } from "../ice.js";
import { placeOf, clock as clubClock, kindWord, dayBrief, placeInTime, daysTo, weekday, many } from "../team/model.js";
import { rangeOf } from "../team/caldays.js";
import { waitingCount, waitingShort } from "../team/asked.js";
import { hAndM } from "../team/practice/words.js";
import { keepPractice } from "../account/practice.js";
import { parseISODate } from "../util.js";
import { newestIn } from "../messages/newest.js";
import { picOf, titleOf, yearsOf, seatOf } from "../team/seats.js";
import { levelFrom } from "../game/xp.js";
import { rings } from "../frame/ring.js";
import { placed } from "./firstday.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
export const head = (title, text, href) => {
  const d = el("div", "lk-h");
  d.append(el("h2", null, title));
  if (text) {
    const a = el("a", null, text);
    a.href = href;
    d.append(a);
  }
  return d;
};
const words = (first, then) => {
  const w = el("span", "lk-words");
  w.append(el("b", null, first), ...(then ? [el("small", null, then)] : []));
  return w;
};
const line = (href, ...parts) => {
  const li = el("li"), a = el("a", "lk-ln");
  a.href = href;
  a.append(...parts.filter(Boolean));
  li.append(a);
  return li;
};
const list = (rows) => {
  const ul = el("ul", "lk-card hm-list");
  ul.append(...rows);
  return ul;
};
const small = { small: true };

/* ---------- coming up ---------- */

/* Your ice and the club's calendar as one list, soonest first: { day, at, title, small, end, kind, href }. */
export function comingUp({ ice = [], rinks = new Map(), club = null, today, most = 4 }) {
  const mine = ice.map((s) => ({ day: s.date, at: toMin(s.start), title: kindName(s.kind), small: rinks.get(s.rinkId)?.name || "", end: fmtTime(s.start).toLowerCase(), kind: "ice", href: "/", s }));
  const ours = (club?.coming || []).filter((c) => (c.last_day || c.day) >= today).map((c) => ({
    day: c.day < today ? today : c.day, at: c.at ? toMin(c.at.slice(0, 5)) : -1, title: c.title, small: c.place || (c.what === "order" ? "Order closes" : kindWord(c.kind)), end: c.at ? clubClock(c.at) : "", kind: c.what === "order" ? "order" : c.kind || "other",
    href: `/team${placeOf({ club: c.club || club.id, view: c.what === "order" ? "order" : c.what === "fundraiser" ? "fundraiser" : "date", id: c.ref })}`, d: c,
  }));
  /* A skater who follows a kind of ice has some every day: the club's next dates still get two places. */
  return [...mine.slice(0, Math.max(1, most - Math.min(2, ours.length))), ...ours].sort((a, b) => (a.day === b.day ? a.at - b.at : a.day < b.day ? -1 : 1)).slice(0, most);
}
let ice = [], rinks = new Map(), day = "", club = null, calendar = null; // calendar: home/calendar.js, once the club's is on the page
export function iceComing(sessions, names, today) {
  [ice, rinks, day] = [sessions, names, today];
  calendar?.iceIs(ice, rinks);
  drawComing();
}
function drawComing() {
  const box = $("hm-coming"), rows = comingUp({ ice, rinks, club, today: day });
  box.hidden = Boolean(calendar) || !rows.length;
  if (box.hidden) return;
  box.replaceChildren(club ? head("Coming up", "Calendar", `/team${placeOf({ club: club.id, view: "calendar" })}`) : head("Coming up", "Ice", "/"), list(rows.map((r) => {
    const d = el("span", "lk-date"), bar = el("i", "lk-bar"), date = parseISODate(r.day);
    d.append(el("small", null, date.toLocaleDateString("en-US", { weekday: "short" })), String(date.getDate()));
    bar.dataset.k = r.kind;
    return line(r.href, d, bar, words(r.title, r.small), r.end && el("span", "lk-end", r.end));
  })));
}

/* The club's calendar takes its place, for anyone in a club (design/club-calendar.jpg). Whether there was one is kept, so its place is
   held next time (home/room.js). */
const CAL = "skatelodge.homecal.v1";
async function showCal(clubs, rows) {
  const me = user(), m = await import("./calendar.js");
  if (user() !== me) return;
  calendar = m;
  m.showCalendar($("hm-cal"), clubs, rows, comingUp);
  m.iceIs(ice, rinks);
  $("hm-coming").hidden = true;
  try {
    localStorage.setItem(CAL, "1");
  } catch {
    /* no place held next time */
  }
  placed("cal");
}
function noCal() {
  calendar?.gone();
  calendar = null;
  $("hm-cal").hidden = true;
  $("hm-cal").replaceChildren();
  try {
    localStorage.removeItem(CAL);
  } catch {
    /* nothing kept */
  }
  if (day) drawComing();
  placed("cal");
}
/* This month's events, asked for and shown. Gives the rows to keep for the next visit in this tab, or null. */
async function askCal(clubs, me, ms) {
  const m = await import("./calendar.js"), today = placeInTime(Date.now()).day, r = await m.askAll(clubs, ...rangeOf("month", today, today), ms);
  if (user() !== me) return null;
  if (r?.none) return noCal(), null; // switched off for now
  if (r) await showCal(clubs, r.rows);
  else placed("cal");
  return r?.rows || null;
}

/* ---------- your club ---------- */

/* "20 min ago", "3 h ago", "Yesterday", "Dec 20". */
export function agoWords(iso, now = Date.now()) {
  const min = Math.floor((now - Date.parse(iso)) / 60000);
  if (!(min >= 0)) return "Just now";
  if (min < 1) return "Just now";
  if (min < 60) return `${min} min ago`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} h ago`;
  /* By the days on the calendar: 40 hours ago can be the day before yesterday (the sweep, 2026-12-25). */
  return Math.round((new Date(now).setHours(12, 0, 0, 0) - new Date(iso).setHours(12, 0, 0, 0)) / 864e5) === 1 ? "Yesterday" : new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
/* The chat Home shows: whichever has the most new, else the first club's main channel, else the friend who wrote last. */
export function chatToShow(chats) {
  if (!chats || chats.on === false) return null;
  const all = [...(chats.clubs || []).flatMap((c) => (c.channels || []).map((x) => ({ id: x.id, name: `# ${x.name}`, new: x.new || 0, main: Boolean(x.main) }))),
    ...(chats.friends || []).filter((f) => f.chat).map((f) => ({ id: f.chat, name: f.username, new: f.new || 0, main: false }))];
  return all.sort((a, b) => b.new - a.new || Number(b.main) - Number(a.main))[0] || null;
}
export function closesIn(moment, now = Date.now()) {
  const to = placeInTime(moment).day, n = daysTo(placeInTime(now).day, to);
  return `Closes ${n <= 0 ? "today" : n === 1 ? "tomorrow" : n < 7 ? weekday(to) : dayBrief(to)}`;
}

/* One line: the newest words, where they are and when, and how many are new in all your chats. */
function drawMessages({ chat, unread }, last = null) {
  const box = $("hm-msgs"), n = unread ? el("span", "lk-n", unread > 99 ? "99+" : String(unread)) : null;
  n?.append(el("span", "sr", " new"));
  box.hidden = !chat;
  if (!chat) return;
  const w = last ? words(last.text, `${chat.name}, ${agoWords(last.at)}`) : words("Messages", unread ? many(unread, "new message") : "Say hello");
  if (last) w.prepend(el("span", "sr", "Messages: "));
  box.replaceChildren(thing("messages", small), w, ...(n ? [n] : []), icon("go"));
}

function drawClub(c, life) {
  const box = $("hm-club"), rows = [];
  if (life?.order) rows.push(line(`/team${placeOf({ club: c.id, view: "orders" })}`, thing("wardrobe", small), words(life.order.name, closesIn(life.order.closes)), el("span", `lk-pill${life.order.sent ? " lk-pill--soft" : ""}`, life.order.sent ? "Sent" : "Order")));
  const p = life?.practice, left = p?.state ? Math.max(0, p.state.goal - p.state.done) : 0, over = Boolean(p?.ends) && p.ends < placeInTime(Date.now()).day;
  if (p?.mine && (!p.started || p.state)) rows.push(line(`/team${placeOf({ club: life.practiceOf || c.id, view: "practice" })}`, thing("practice", small), words("Practice hours", !p.started ? "Your club asks for them" : left ? (over ? `This ${p.term} is over` : `${hAndM(left)} to go this ${p.term}`) : `All done this ${p.term}`), el("span", p.started ? "lk-end" : "lk-pill", p.started ? (over && left ? `${hAndM(left)} short` : p.state.behind ? `${hAndM(p.state.behind)} behind` : left ? "On pace" : "Done") : "Start")));
  if (!rows.length) rows.push(line("/club", thing("club", small), words(c.name, "Calendar, fundraisers, orders")));
  box.replaceChildren(head(c.name, "Club", "/club"), list(rows));
  box.hidden = false;
}
function noClub() {
  const box = $("hm-club");
  box.replaceChildren(head("Your club"), list([line("/club", thing("club", small), words("Join or start a club", "Channels, a calendar, who's skating"), el("span", "lk-pill lk-pill--soft", "Open"))]));
  box.hidden = false;
}

/* ---------- your level ---------- */

function drawLevel(p) {
  const box = $("hm-level");
  if (!Number.isFinite(p?.total)) return;
  const l = levelFrom(p.total), ring = el("span", "hm-lv"), n = el("b", null, String(l.level)), said = el("span", "hm-lw");
  ring.setAttribute("aria-hidden", "true");
  n.dataset.long = String(n.textContent.length);
  ring.append(rings(66, [{ r: 28.5, w: 7.5, c: "b", v: l.into / l.need }]).svg, n);
  said.append(el("b", null, `Level ${l.level}`), el("small", null, `${l.need - l.into} XP to go`));
  box.replaceChildren(ring, said);
  box.hidden = false;
}

/* ---------- all of it ---------- */

/* What the last visit in this tab was told, so the club is there at once when you come back to Home. Never the words of a
   message: those are only ever on the page. */
const KEPT = "skatelodge.homeclub.v1";
const user = () => storedSession()?.ready && storedSession().user;
function kept() {
  try {
    const k = JSON.parse(sessionStorage.getItem(KEPT) || "null");
    return k && k.user === user() && Date.now() - k.at < 6 * 3600000 ? k : null;
  } catch {
    return null;
  }
}
/* How many of someone's clubs Home asks: the title of someone in five was never found when it was in the fifth (2026-12-26). */
const MOST = 8;
const life = (id, ms) => askOnce(`life${id}`, () => gameCall("club_life", { p_club: id }), ms).catch(() => null);

/* The weekly challenge's small card. Whether there was one is kept, so its place is held next time (home/room.js). */
const CHAL = "skatelodge.chal.v1";
const askChallenge = (id, ms) => askOnce(`challenge${id}`, () => gameCall("club_challenge", { p_club: id }), ms).catch(() => null);
/* In more than one club: the one with something to pick up, or else the first that has a challenge running. Gives { r, id, clubs }. */
const waits = (r) => Boolean(r?.ok && r.open?.length);
async function challenge(mine, ms) {
  const clubs = mine.slice(0, 4).map(({ id }) => ({ id })), all = await Promise.all(clubs.map(async ({ id }) => ({ id, clubs, r: await askChallenge(id, ms) })));
  return all.find((x) => waits(x.r)) || all.find((x) => x.r?.ok && !x.r.small) || all.find((x) => x.r?.ok) || all[0];
}
/* In more than one club: the one with something for you to do (an order you haven't sent, hours to approve), else the first; the
   dates of them all; and the hours of the first that asks for any (2026-12-26: only the first club by name was looked at). */
export function clubToShow(clubs, lives) {
  const all = clubs.slice(0, MOST).map((c, i) => ({ c, l: lives[i] })), here = all.filter((x) => x.l?.ok);
  const pick = here.find((x) => (x.l.order && !x.l.order.sent) || waitingCount(x.l) > 0) || all[0], timed = pick.l?.hours ? pick : here.find((x) => x.l.hours), skates = pick.l?.practice?.mine ? pick : here.find((x) => x.l.practice?.mine);
  if (here.length < 2) return pick;
  return { c: pick.c, l: { ...(pick.l || {}), ok: true, coming: here.flatMap((x) => (x.l.coming || []).map((d) => ({ ...d, club: x.c.id }))), ...(timed && { hours: timed.l.hours, hoursOf: timed.c.id }), ...(skates && { practice: skates.l.practice, practiceOf: skates.c.id }) } };
}
/* The first club with something waiting for this person's answer: { club, words, n }, or null. */
export function clubToRun(clubs, lives) {
  const i = clubs.slice(0, MOST).findIndex((c, k) => lives[k]?.ok && waitingCount(lives[k]) > 0);
  return i < 0 ? null : { club: clubs[i].id, words: waitingShort(lives[i]), n: waitingCount(lives[i]) };
}
/* The gold bar over your level: "Run the club" while something waits for you (design/run-the-club.jpg), else your title, and the
   year you were voted in for. Whether there was one is kept, so its place is held next time (home/room.js). */
const SEAT = "skatelodge.homeseat.v1";
function drawSeat(seat, sure = true, run = null) {
  const a = $("hm-seat");
  a.hidden = !seat && !run;
  a.replaceChildren();
  a.classList.toggle("is-run", Boolean(run));
  if (run) {
    const n = el("span", "hm-run-n", run.n > 99 ? "99+" : String(run.n));
    a.href = `/team${placeOf({ club: run.club, view: "waiting" })}`;
    a.classList.remove("is-long");
    n.append(el("span", "sr", " waiting"));
    a.append(thing("star", { cls: "hm-seat-pic" }), words("Run the club", run.words), n);
  } else if (seat) {
    const title = titleOf(seat), years = yearsOf(seat.year);
    a.href = `/team${placeOf({ club: seat.club, view: "board" })}`;
    a.classList.toggle("is-long", title.length > 17);
    a.append(thing(picOf(seat), { cls: "hm-seat-pic" }), el("b", null, title), ...(years ? [el("span", null, years)] : []));
  }
  try {
    if (seat || run) localStorage.setItem(SEAT, run ? "2" : "1");
    else if (sure) localStorage.removeItem(SEAT);
  } catch {
    /* no place held next time */
  }
  placed("seat");
}
/* What this tab keeps for the next visit. */
const keep = (k) => {
  try {
    sessionStorage.setItem(KEPT, JSON.stringify(k));
  } catch {
    /* asked for again next time */
  }
};
const noChallenge = () => {
  $("hm-chal").hidden = true;
  try {
    localStorage.removeItem(CHAL);
  } catch {
    /* nothing kept */
  }
};
async function drawChallenge({ r, id, clubs }, { me, told, now = true }) {
  const m = r?.ok ? await import("../challenge/home.js").catch(() => null) : null, box = $("hm-chal");
  if (user() !== me) return;
  box.href = `/club#challenge=${id}`;
  const redo = async (held) => {
    if (held) told({ held });
    /* What was kept still has it waiting: not for the next visit. */
    const old = kept();
    if (old) keep({ ...old, x: null });
    const again = await challenge(clubs, { ms: 0 });
    if (!again?.r?.ok || user() !== me) return;
    const now = kept();
    if (now) keep({ ...now, x: again });
    drawChallenge(again, { me, told });
  };
  const is = m ? m.drawMini(box, r, redo) : ((box.hidden = true), false);
  if (m && now) m.showNow(box, redo);
  try {
    is ? localStorage.setItem(CHAL, "1") : localStorage.removeItem(CHAL);
  } catch {
    /* no place held next time */
  }
  placed("chal");
}

/* Signed out, or someone else signed in: nothing of the last account stays on the page (review, 2026-12-24). */
function clear() {
  club = null;
  for (const id of ["hm-chal", "hm-msgs", "hm-club", "hm-level", "hm-seat"]) $(id).replaceChildren(), ($(id).hidden = true);
  noCal();
  forgetClub();
}
/* told({ club, hours, week, goal }): what the rings and "Start here" need, said once it's known; { held }: their skater holds
   something new. fresh: something new came
   down from the account, so your week is asked for again. */
let drawnFor = null; // whose club, level and newest words are on the page
export async function start(told, { fresh = false } = {}) {
  const me = user();
  if (drawnFor && drawnFor !== me) clear();
  drawnFor = me || null;
  if (!me) return forgetClub(), placed("club", "msgs", "chal", "seat"), void placed("level", "cal");
  const show = (c, l) => {
    club = c && { id: c.id, coming: l?.ok ? l.coming : [] };
    if (day) drawComing();
    c ? drawClub(c, l) : noClub();
    placed("club");
    told({ club: c || null, hours: l?.ok && l.hours ? { club: l.hoursOf || c.id, ...l.hours } : null });
  };
  const old = kept();
  if (old) {
    show(old.c, old.l);
    if (old.cal && old.on === placeInTime(Date.now()).day) showCal(old.clubs, old.cal).catch(() => {});
    if (old.seat || old.sure || old.run) drawSeat(old.seat || null, true, old.run || null); // not known yet: the place held for it stays
    if (old.m) drawMessages(old.m), placed("msgs");
    if (old.x?.r) drawChallenge(old.x, { me, told, now: false });
  }
  askOnce("progress", myProgress, fresh ? { ms: 0 } : {}).then((p) => {
    if (!p || p.error || p.signedIn === false || user() !== me) return;
    drawLevel(p);
    told({ week: p.week, goal: p.goal });
  }).catch(() => {}).finally(() => placed("level"));
  const chats = await askOnce("chats", () => gameCall("my_chats"), fresh ? { ms: 0 } : {}).catch(() => null);
  if (!chats || chats.error || user() !== me) return void placed("club", "msgs", "cal", "chal", "seat");
  /* With Messages switched off for everyone, that answer has no clubs in it, and Home said "Join or start a club" (2026-12-26). */
  const clubs = chats.clubs || (await gameCall("my_clubs").catch(() => null))?.clubs || null;
  if (!clubs || user() !== me) return void placed("club", "msgs", "cal", "chal", "seat");
  keepClub(clubs.length);
  const first = clubs[0] || null, m = { chat: chatToShow(chats), unread: newMessages(chats) };
  drawMessages(m);
  placed("msgs");
  if (m.chat) newestIn(m.chat.id).then((last) => last && user() === me && drawMessages(m, last)).catch(() => {});
  if (!first) {
    /* In no club any more: what this tab kept goes too, or the old title came back at every visit (the sweep, 2026-12-26). */
    try {
      sessionStorage.removeItem(KEPT);
    } catch {
      /* nothing kept */
    }
    return noChallenge(), noCal(), drawSeat(null), placed("chal"), show(null);
  }
  const mine = clubs.slice(0, MOST).map(({ id, name }) => ({ id, name })), asked = askCal(mine, me, fresh ? { ms: 0 } : {}).catch(() => (placed("cal"), null));
  const [lives, x, cal] = await Promise.all([Promise.all(clubs.slice(0, MOST).map((k) => life(k.id, fresh ? { ms: 0 } : {}))), challenge(clubs, fresh ? { ms: 0 } : {}), asked]);
  if (user() !== me) return;
  /* The first time on this device it's learned here, after the rest of Home was drawn: the practice card follows (home/skates.js). */
  const turned = clubs.slice(0, MOST).filter((k, i) => lives[i]?.ok && "practice" in lives[i] && keepPractice(Boolean(lives[i].practice?.mine && lives[i].practice.started), k.id));
  if (turned.length) dispatchEvent(new Event("skatelodge:practice"));
  const { c, l } = clubToShow(clubs, lives), run = clubToRun(clubs, lives), sure = lives.every((x) => x && !x.error), found = seatOf(clubs, lives), was = kept()?.seat || null;
  /* A club that didn't answer may be the one with the title: what was kept stays until every one has said. */
  const seat = found || (sure ? null : was && clubs.some((k) => k.id === was.club) ? was : null);
  show(c, l);
  drawSeat(seat, sure, run);
  if (!x.r?.error) drawChallenge(x, { me, told });
  else placed("chal");
  keep({ user: me, at: Date.now(), c: { id: c.id, name: c.name }, l, m, seat, sure, run, ...(x.r?.ok && { x }), ...(cal && { cal, clubs: mine, on: placeInTime(Date.now()).day }) });
}
