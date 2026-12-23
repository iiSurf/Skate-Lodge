/* What Home adds in a wide window (design/desktop/1-home-side-menu.jpg, the owner's pick, 2026-12-22): the wide village,
   a line under the greeting, This week, your club's channels, and a fuller Your next ice. Fetched only for a wide
   window. It reads what this browser keeps and asks for your own week and your own chats: nothing here is new to the
   server, and Friends online says who, never where. Built with text, never HTML. */

import { scene } from "./scene.js";
import { icon } from "../frame/icons.js";
import { WIDE } from "../frame/side.js";
import { storedSession } from "../frame/cloud.js";
import { gameCall, myProgress, syncSoon } from "../account/auto.js";
import { cleanLog } from "../practice/log.js";
import { addDays, todayISO } from "../util.js";
import { fmtTime, kindName, toMin } from "../ice.js";
import { pastFor, BANDS } from "../crowd.js";
import { keyOf, dayWord } from "./logic.js";
import { stamp } from "../account/stamps.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const link = (text, href, cls) => {
  const a = el("a", cls, text);
  a.href = href;
  return a;
};
const head = (title, text, href) => {
  const d = el("div", "hw-head");
  d.append(el("h2", null, title), ...(text ? [link(text, href)] : []));
  return d;
};
const signedIn = () => Boolean(storedSession()?.ready);

const line = el("p", "hm-line");
const week = el("section", "hw-week"), club = el("section", "hw-club");
let up = false;
export function start() {
  if (!up) {
    up = true;
    document.querySelector(".village.pond").prepend(scene(1208, 330));
    document.querySelector(".top-words").append(line);
    $("hm-next").after(week, club);
    club.hidden = true;
  }
  drawWeek(null);
  if (!signedIn()) return void (club.hidden = true);
  myProgress().then((p) => p && !p.error && p.signedIn !== false && drawWeek(p)).catch(() => {});
  gameCall("my_chats").then(drawClub).catch(() => {});
}

/* ---------- this week: a ring and seven days ---------- */

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
/* Which of this week's days have a session, Monday first. */
export function weekDays(sessions, today) {
  const back = (new Date(today + "T12:00:00").getDay() + 6) % 7, from = addDays(today, -back);
  const skated = new Set((sessions || []).map((s) => s.date));
  return DAYS.map((name, i) => ({ name, on: skated.has(addDays(from, i)), today: i === back }));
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
function drawWeek(p) {
  let log = null;
  try {
    log = JSON.parse(localStorage.getItem("skatelodge.practice.v1") || "null");
  } catch {}
  const today = todayISO(new Date()), days = weekDays(cleanLog(log).sessions, today), local = days.filter((d) => d.on).length;
  const w = p?.week, goal = p?.goal || 0, done = w ? (w.sessions || 0) + (w.off_ice || 0) : local, left = goal - done;
  const row = el("div", "hw-days");
  row.setAttribute("role", "img");
  row.setAttribute("aria-label", local ? `Skated ${days.filter((d) => d.on).map((d) => d.name).join(", ")}` : "No sessions yet this week");
  row.append(...days.map((d) => el("span", `${d.on ? "is-on" : ""}${d.today ? " is-today" : ""}`.trim(), d.name[0])));
  const words = el("div", "hw-week-words"), body = el("div", "hw-week-row");
  words.append(row, el("p", null, !goal ? (done ? "Every session you log lands here." : "Log a session and it lands here.") : left > 1 ? `${left} more sessions to close your ring.` : left === 1 ? "One more session to close your ring." : "Your ring is closed. Nice week."));
  body.append(ring(done, goal), words);
  week.replaceChildren(head("This week", "All sessions", "/sessions"), body);
}

/* ---------- your club's channels ---------- */

function drawClub(d) {
  if (!d || d.error) return;
  const c = d.clubs?.[0];
  club.hidden = false;
  if (!c) return club.replaceChildren(head("Your club"), el("p", "note", "Channels, members and one link that invites everyone."), link("Join or start a club", "/club", "btn btn--small"));
  const list = el("ul", "hw-list");
  list.append(...(d.on === false ? [] : c.channels || []).slice(0, 4).map((x) => {
    const li = el("li"), a = link("", `/messages#c=${x.id}`);
    a.append(el("b", null, `# ${x.name}`));
    if (x.new) {
      const n = el("span", "side-n", x.new > 99 ? "99+" : String(x.new));
      n.append(el("span", "sr", " new"));
      a.append(n);
    }
    li.append(a);
    return li;
  }));
  club.replaceChildren(head(c.name, "Open club", "/club"), list.children.length ? list : el("p", "note", "Its channels show here."));
}

/* ---------- your next ice ---------- */

export function heroLine(next, today, nowMin) {
  if (!next) return "Star a session in Ice, and your next one shows here.";
  const mins = next.date === today ? toMin(next.start) - nowMin : null, at = fmtTime(next.start);
  if (mins !== null && mins <= 0) return "Your ice is open now. Have a good skate.";
  if (mins !== null && mins <= 90) return `Your ice opens in ${mins} ${mins === 1 ? "minute" : "minutes"}. Time to warm up?`;
  return mins !== null ? `You skate today at ${at}.` : `Your next ice: ${dayWord(next.date, today)} at ${at}.`;
}
const long = (s) => {
  const m = toMin(s.end) - toMin(s.start), h = Math.floor(m / 60);
  return m <= 0 ? "" : !h ? `${m} minutes` : m % 60 ? `${h} h ${m % 60} min` : `${h} ${h === 1 ? "hour" : "hours"}`;
};
/* Stars it, as Ice does: this browser's own picks, or the account's for a session skaters keep. */
async function star(k, on) {
  if (k.startsWith("shared:") && signedIn()) return (await gameCall("pick_shared", { p_session: k.slice(7), p_on: on }).catch(() => null))?.ok !== false;
  try {
    const kept = JSON.parse(localStorage.getItem("skatelodge.picks.v1") || "[]"), set = new Set(Array.isArray(kept) ? kept : []);
    on ? set.add(k) : set.delete(k);
    localStorage.setItem("skatelodge.picks.v1", JSON.stringify([...set]));
    stamp("picks");
    syncSoon();
    return true;
  } catch {
    return false;
  }
}
export function showNext({ next, rink, today, nowMin, picked, crowd }) {
  line.textContent = heroLine(next, today, nowMin);
  if (!next) return;
  const box = $("hm-next"), acts = el("div", "hw-acts"), k = keyOf(next), past = pastFor(crowd, next.rinkId, next.date, next.start), usual = BANDS[past?.rows?.[0]?.band];
  const eye = el("p", "hm-eyebrow", "Your next ice");
  eye.setAttribute("role", "heading");
  eye.setAttribute("aria-level", "2");
  const go = el("button", "btn btn--small hw-go");
  go.type = "button";
  let on = picked;
  const say = () => {
    go.textContent = on ? "★ You're going" : "I'm going";
    go.setAttribute("aria-pressed", String(on));
  };
  say();
  go.addEventListener("click", async () => {
    go.disabled = true;
    if (await star(k, !on)) on = !on;
    go.disabled = false;
    say();
  });
  acts.append(go, link("See the week", "/", "btn btn--small hw-see"));
  if (rink.address) {
    const a = link("Directions", "https://maps.apple.com/?daddr=" + encodeURIComponent(rink.address), "btn btn--small hw-see");
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.setAttribute("aria-label", `Directions to ${rink.name}, in Maps`);
    acts.append(a);
  }
  box.replaceChildren(eye, el("p", "hm-when", `${kindName(next.kind)}, ${fmtTime(next.start)}`), el("p", "hm-what", [rink.name, dayWord(next.date, today), long(next)].filter(Boolean).join(" · ")), acts, ...(usual ? [el("p", "hm-what hw-usual", `Last time: ${usual.say}`)] : []));
}

/* A friend online, as a row: who, and a button to write to them. */
export function friendRow(p, face) {
  const row = el("div", "hw-friend"), who = link("", `/friends#u=${encodeURIComponent(p.username)}`, "hw-who"), words = el("span");
  words.append(el("b", null, p.username), el("small", null, "Online now"));
  who.append(face, words);
  const say = link("", `/messages#u=${encodeURIComponent(p.username)}`, "hw-say");
  say.setAttribute("aria-label", `Write to ${p.username}`);
  say.append(icon("bubble"));
  row.append(who, say);
  return row;
}
export const wideNow = () => matchMedia(WIDE).matches;
