/* What Home adds in a wide window (design/desktop/1-home-side-menu.jpg, the owner's pick, 2026-12-22): the wide village,
   a line under the greeting, This week, your club's channels, and a fuller Your next ice. Fetched only for a wide
   window. It reads what this browser keeps and asks for your own week and your own chats: nothing here is new to the
   server, and Friends online says who, never where. Built with text, never HTML. */

import { scene } from "./scene.js";
import { icon } from "../frame/icons.js";
import { WIDE, askOnce } from "../frame/side.js";
import { storedSession } from "../frame/cloud.js";
import { gameCall, myProgress, syncSoon } from "../account/auto.js";
import { cleanLog } from "../practice/log.js";
import { weekBody } from "../practice/weekcard.js";
import { todayISO } from "../util.js";
import { fmtTime, kindName, toMin } from "../ice.js";
import { pastFor, BANDS } from "../crowd.js";
import { keyOf, dayWord } from "./logic.js";
import { stamp } from "../account/stamps.js";
import { placed } from "./firstday.js";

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

const line = $("hm-line"), week = $("hm-week"), club = $("hm-club");
let up = false;
/* fresh: something new came down from the account, so your week is asked for again; otherwise the last minute's answers do. */
export function start({ fresh = false } = {}) {
  if (!up) {
    up = true;
    document.querySelector(".village.pond").prepend(scene(1208, 330));
  }
  drawWeek(null);
  if (!signedIn()) return void (club.hidden = true, placed("club"));
  askOnce("progress", myProgress, fresh ? { ms: 0 } : {}).then((p) => p && !p.error && p.signedIn !== false && drawWeek(p)).catch(() => {});
  askOnce("chats", () => gameCall("my_chats")).then(drawClub).catch(() => {}).finally(() => placed("club"));
}

/* ---------- this week: a ring and seven days ---------- */

function drawWeek(p) {
  let log = null;
  try {
    log = JSON.parse(localStorage.getItem("skatelodge.practice.v1") || "null");
  } catch {}
  week.replaceChildren(head("This week", "All sessions", "/sessions"), weekBody(cleanLog(log).sessions, todayISO(new Date()), p));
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
  if (k.startsWith("shared:") && signedIn()) {
    const r = await gameCall("pick_shared", { p_session: k.slice(7), p_on: on }).catch(() => null);
    return Boolean(r) && !r.error && r.ok !== false;
  }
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
/* The line under the greeting, said again as the minutes pass (home.js). */
export const sayLine = ({ next, today, nowMin }) => {
  const words = heroLine(next, today, nowMin);
  if (line.textContent !== words) line.textContent = words;
};
export function showNext(d) {
  const { next, rink, today, picked, crowd } = d;
  sayLine(d);
  if (!next) return;
  const box = $("hm-next"), acts = el("div", "hw-acts"), k = keyOf(next), past = pastFor(crowd, next.rinkId, next.date, next.start), usual = BANDS[past?.rows?.[0]?.band];
  const eye = el("p", "hm-eyebrow", "Your next ice");
  eye.setAttribute("role", "heading");
  eye.setAttribute("aria-level", "2");
  const go = el("button", "btn btn--small hw-go");
  go.type = "button";
  let on = picked;
  const note = el("p", "hm-what hw-note");
  note.setAttribute("role", "status");
  const say = () => {
    go.textContent = on ? "★ You're going" : "I'm going";
    go.setAttribute("aria-pressed", String(on));
  };
  say();
  go.addEventListener("click", async () => {
    go.disabled = true;
    const ok = await star(k, !on);
    if (ok) d.picked = on = !on;
    note.textContent = ok ? "" : "That didn't save. Check your connection and try again.";
    go.disabled = false;
    say();
    go.focus({ preventScroll: true });
  });
  acts.append(go, link("See the week", "/", "btn btn--small hw-see"));
  if (rink.address) {
    const a = link("Directions", "https://maps.apple.com/?daddr=" + encodeURIComponent(rink.address), "btn btn--small hw-see");
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.setAttribute("aria-label", `Directions to ${rink.name}, in Maps`);
    acts.append(a);
  }
  box.replaceChildren(eye, el("p", "hm-when", `${kindName(next.kind)}, ${fmtTime(next.start)}`), el("p", "hm-what", [rink.name, dayWord(next.date, today), long(next)].filter(Boolean).join(" · ")), acts, note, ...(usual ? [el("p", "hm-what hw-usual", `Last time: ${usual.say}`)] : []));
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
