/* Further down Home (design/new-look-mix-home.jpg, the owner's yes 2026-12-23): what's coming up (your ice and your club's
   calendar together), your club in three lines (the newest message, an open order, who's on now), and your level. Asked of
   the account once Home itself is drawn, at most once a minute, and only what the Club page and Messages ask too: nothing
   here is new to the server, and "on now" says who, never where. Built with text, never HTML. */

import { icon } from "../frame/icons.js";
import { askOnce } from "../frame/side.js";
import { storedSession } from "../frame/cloud.js";
import { gameCall, myProgress } from "../account/auto.js";
import { fmtTime, kindName, toMin } from "../ice.js";
import { placeOf, clock as clubClock, kindWord, dayBrief, placeInTime, daysTo, weekday, many } from "../team/model.js";
import { parseISODate } from "../util.js";
import { levelFrom } from "../game/xp.js";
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
const jelly = (name, c) => {
  const j = el("span", "jelly jelly--s");
  j.dataset.c = c;
  j.append(icon(name));
  return j;
};

/* ---------- coming up ---------- */

/* Your ice and the club's calendar as one list, soonest first: { day, at, title, small, end, kind, href }. */
export function comingUp({ ice = [], rinks = new Map(), club = null, today, most = 4 }) {
  const mine = ice.map((s) => ({ day: s.date, at: toMin(s.start), title: kindName(s.kind), small: rinks.get(s.rinkId)?.name || "", end: fmtTime(s.start).toLowerCase(), kind: "ice", href: "/" }));
  const ours = (club?.coming || []).filter((c) => (c.last_day || c.day) >= today).map((c) => ({
    day: c.day < today ? today : c.day, at: c.at ? toMin(c.at.slice(0, 5)) : -1, title: c.title, small: c.place || (c.what === "order" ? "Order closes" : kindWord(c.kind)), end: c.at ? clubClock(c.at) : "", kind: c.what === "order" ? "order" : c.kind || "other",
    href: `/team${placeOf({ club: club.id, view: c.what === "order" ? "order" : c.what === "fundraiser" ? "fundraiser" : "date", id: c.ref })}`,
  }));
  /* A skater who follows a kind of ice has some every day: the club's next dates still get two places. */
  return [...mine.slice(0, Math.max(1, most - Math.min(2, ours.length))), ...ours].sort((a, b) => (a.day === b.day ? a.at - b.at : a.day < b.day ? -1 : 1)).slice(0, most);
}
let ice = [], rinks = new Map(), day = "", club = null;
export function iceComing(sessions, names, today) {
  [ice, rinks, day] = [sessions, names, today];
  drawComing();
}
function drawComing() {
  const box = $("hm-coming"), rows = comingUp({ ice, rinks, club, today: day });
  box.hidden = !rows.length;
  if (!rows.length) return;
  box.replaceChildren(club ? head("Coming up", "Calendar", `/team${placeOf({ club: club.id, view: "calendar" })}`) : head("Coming up", "Ice", "/"), list(rows.map((r) => {
    const d = el("span", "lk-date"), bar = el("i", "lk-bar"), date = parseISODate(r.day);
    d.append(el("small", null, date.toLocaleDateString("en-US", { weekday: "short" })), String(date.getDate()));
    bar.dataset.k = r.kind;
    return line(r.href, d, bar, words(r.title, r.small), r.end && el("span", "lk-end", r.end));
  })));
}

/* ---------- your club ---------- */

/* "20 min ago", "3 h ago", "Yesterday", "Dec 20". */
export function agoWords(iso, now = Date.now()) {
  const min = Math.floor((now - Date.parse(iso)) / 60000);
  if (!(min >= 0)) return "Just now";
  if (min < 1) return "Just now";
  if (min < 60) return `${min} min ago`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} h ago`;
  return min < 48 * 60 ? "Yesterday" : new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
/* The channel to show: the one with the most new, else the club's main one. */
export const channelToShow = (channels) => [...(channels || [])].sort((a, b) => (b.new || 0) - (a.new || 0) || Number(b.main || 0) - Number(a.main || 0))[0] || null;
/* The newest message you can still read, in a few words, from the messages server's answer (it unlocks them). */
export function newest(d) {
  const m = (d?.messages || []).filter((x) => !x.gone && (x.words || x.photo || x.forwarded)).at(-1);
  return m ? { text: m.words ? String(m.words).replace(/\s+/g, " ").trim().slice(0, 90) : m.photo ? "A photo" : "A forwarded message", at: m.at } : null;
}
export function closesIn(moment, now = Date.now()) {
  const to = placeInTime(moment).day, n = daysTo(placeInTime(now).day, to);
  return `Closes ${n <= 0 ? "today" : n === 1 ? "tomorrow" : n < 7 ? weekday(to) : dayBrief(to)}`;
}

function drawClub(c, life, chats, last) {
  const box = $("hm-club"), rows = [], channel = channelToShow(chats?.on === false ? [] : c.channels);
  if (channel) {
    const n = channel.new ? el("span", "lk-n", channel.new > 99 ? "99+" : String(channel.new)) : null;
    n?.append(el("span", "sr", " new"));
    rows.push(line(`/messages#c=${channel.id}`, jelly(channel.locked ? "bubble" : "horn", "music"), last ? words(last.text, `# ${channel.name}, ${agoWords(last.at)}`) : words(`# ${channel.name}`, channel.new ? many(channel.new, "new message") : "Say hello"), n));
  }
  if (life?.order) rows.push(line(`/team${placeOf({ club: c.id, view: "orders" })}`, jelly("shirt", "club"), words(life.order.name, closesIn(life.order.closes)), el("span", `lk-pill${life.order.sent ? " lk-pill--soft" : ""}`, life.order.sent ? "Sent" : "Order")));
  if (life?.to_approve > 0) rows.push(line(`/team${placeOf({ club: c.id, view: "approve" })}`, jelly("sessions", "sessions"), words("Club hours", `${life.to_approve} to approve`), el("span", "lk-pill", "Look")));
  if (!rows.length) rows.push(line("/club", jelly("flag", "club"), words(c.name, "Calendar, fundraisers, orders")));
  box.replaceChildren(head(c.name, "Club", "/club"), list(rows));
  box.hidden = false;
}
function noClub() {
  const box = $("hm-club");
  box.replaceChildren(head("Your club"), list([line("/club", jelly("flag", "club"), words("Join or start a club", "Channels, a calendar, who's skating"), el("span", "lk-pill lk-pill--soft", "Open"))]));
  box.hidden = false;
}

/* ---------- your level ---------- */

function drawLevel(p) {
  const box = $("hm-level");
  if (!Number.isFinite(p?.total)) return;
  const l = levelFrom(p.total), bar = el("span", "lk-meter"), i = el("i");
  i.style.setProperty("--p", `${Math.round((100 * l.into) / l.need)}%`);
  bar.dataset.c = "gold";
  bar.append(i);
  box.replaceChildren(el("b", null, `Level ${l.level}`), icon("trophy"), bar, el("small", null, `${l.need - l.into} XP to go`));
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
const life = (id, ms) => askOnce(`life${id}`, () => gameCall("club_life", { p_club: id }), ms).catch(() => null);

/* told({ club, hours, week, goal }): what the rings and "Start here" need, said once it's known. fresh: something new came
   down from the account, so your week is asked for again. */
export async function start(told, { fresh = false } = {}) {
  const me = user();
  if (!me) return void placed("club");
  const show = (c, l, chats, last) => {
    club = c && { id: c.id, coming: l?.ok ? l.coming : [] };
    if (day) drawComing();
    c ? drawClub(c, l, chats, last) : noClub();
    placed("club");
    told({ club: c || null, hours: l?.ok && l.hours ? { club: c.id, ...l.hours } : null });
  };
  const old = kept();
  if (old) show(old.c, old.l, old.chats, null);
  askOnce("progress", myProgress, fresh ? { ms: 0 } : {}).then((p) => {
    if (!p || p.error || p.signedIn === false || user() !== me) return;
    drawLevel(p);
    told({ week: p.week, goal: p.goal });
  }).catch(() => {});
  const chats = await askOnce("chats", () => gameCall("my_chats")).catch(() => null);
  if (!chats || chats.error || user() !== me) return void placed("club");
  const c = chats.clubs?.[0] || null;
  if (!c) return show(null);
  const channel = channelToShow(chats.on === false ? [] : c.channels), l = await life(c.id, fresh ? { ms: 0 } : {});
  if (user() !== me) return;
  show(c, l, { on: chats.on }, null);
  try {
    sessionStorage.setItem(KEPT, JSON.stringify({ user: me, at: Date.now(), c: { id: c.id, name: c.name, channels: c.channels }, l, chats: { on: chats.on } }));
  } catch {
    /* asked for again next time */
  }
  if (!channel) return;
  const { ask } = await import("../messages/api.js"), last = newest(await askOnce(`last${channel.id}`, async () => {
    const r = await ask("read", { chat: channel.id });
    return r.ok ? r : { error: true };
  }).catch(() => null));
  if (last && user() === me) drawClub(c, l, { on: chats.on }, last);
}
