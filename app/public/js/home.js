/* Home (the redesign, approved by the owner 2026-12-03, design/looks.html): blade time and New ice session (draft 12, the
   owner's pick, 2026-12-09, home/skates.js), your next picked ice, three small counts from your practice log, the village,
   the note of the day, and two big doors (Log today and Jump Lab). Everything shown
   is read from this phone (picks, the practice log) or from the same public week the Ice page shows; signed in, also
   your username and your picks of sessions skaters keep. Nothing new is sent anywhere. Built with text, never HTML. */

import { todayISO, addDays } from "./util.js";
import { fmtTime, kindName, toMin } from "./ice.js";
import { joinBlocks, todayIn, minutesIn } from "./schedule.js";
import { fromShared } from "./shared.js";
import { cleanLog } from "./practice/log.js";
import { getClient } from "./account/client.js";
import { gameCall, myName, autoSync } from "./account/auto.js";
import { WORDS } from "./words.js";
import { loadSkills } from "./practice/skills.js";
import { refresh as showSkates, iceIs } from "./home/skates.js";
import { maybeGuide } from "./home/hsguide.js";
import { showFirstDay, setupIfNew, signedIn, placed } from "./home/firstday.js";
import { MY_ICE } from "./myice.js";
import { isWide, WIDE, askOnce } from "./frame/side.js";
import { weekTarget, greeting, noteOfDay, notesForToday, nextPicked, dayWord, streakDays, minutesThisMonth, hoursWord, sessionsThisWeek, keyOf } from "./home/logic.js";

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const $ = (id) => document.getElementById(id);
/* What a wide window adds (home/wide.js), fetched only for one; made wide later, it's fetched then. */
let wide = null, lastNext = null, loads = 0;
const onWide = (f) => {
  if (isWide()) (wide ||= import("./home/wide.js")).then(f).catch(() => {});
};

function readJSON(key, fallback) {
  try {
    const t = localStorage.getItem(key);
    return t ? JSON.parse(t) : fallback;
  } catch {
    return fallback;
  }
}

/* The rinks' own time, as on the Ice page: a phone in New York at 1 am still has tonight's 10 pm Pacific session ahead
   (sweep 2, 2026-12-22). Your sessions and counts go by the phone's own day, as Practice does. */
const ZONE = "America/Los_Angeles";

function monday(today, offsetWeeks) {
  const back = (new Date(today + "T12:00:00").getDay() + 6) % 7;
  return addDays(today, -back + 7 * offsetWeeks);
}

/* This week and next, calendar sessions and sessions skaters keep, asked for all at once. Next week failing on its own
   leaves this one. got is what has come so far: { weeks, shared, server }; server is the account's own picks of kept
   sessions, or null. */
let got = null;
async function loadWeeks(starts) {
  const week = async (start) => {
    const res = await fetch(`/api/week?start=${encodeURIComponent(start)}`, { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
  };
  return (await Promise.all([week(starts[0]), week(starts[1]).catch(() => null)])).filter(Boolean);
}
async function loadKept(from, to) {
  const [shared, ice] = await Promise.all([
    (async () => {
      try {
        const sb = await getClient();
        if (!sb) return [];
        const { data, error } = await sb.rpc("shared_week", { p_from: from, p_to: to });
        return error || !Array.isArray(data) ? [] : data.map(fromShared).filter(Boolean);
      } catch {
        return [];
      }
    })(),
    gameCall("my_ice", { p_from: from, p_to: to }).catch(() => null),
  ]);
  return { shared, server: ice && !ice.error && Array.isArray(ice.picks) ? new Set(ice.picks) : null };
}
/* What has come, with this browser's picks as they are now. */
function iceNow() {
  const rinks = new Map();
  const sessions = [];
  for (const w of got.weeks) {
    for (const r of Array.isArray(w.rinks) ? w.rinks : []) rinks.set(r.id, r);
    sessions.push(...joinBlocks(Array.isArray(w.sessions) ? w.sessions : []));
  }
  sessions.push(...got.shared);
  const stored = readJSON("skatelodge.picks.v1", []);
  const local = new Set((Array.isArray(stored) ? stored : []).filter((k) => typeof k === "string").slice(0, 500));
  const server = got.server;
  const isPick = (k) => (server && k.startsWith("shared:") ? server.has(k.slice(7)) : local.has(k));
  /* The rinks and kinds of ice chosen in My ice (or the first-day setup) count too (design/first-day.html). */
  const mine = readJSON(MY_ICE, []);
  const chosen = new Set((Array.isArray(mine) ? mine : []).filter((k) => typeof k === "string").slice(0, 200));
  return { rinks, sessions, isPick, chosen, crowd: got.weeks[0]?.crowd, maybeMore: signedIn() || chosen.size > 0 || [...local].some((k) => k.startsWith("shared:")) };
}
/* Draws Your next ice from what has come. part: the account's answers aren't here yet, so "none" isn't said while they could
   still bring one. Nothing is drawn again when it would say the same: the card is read out, and may hold the focus. */
function drawNext({ part = false } = {}) {
  if (!got) return;
  const { rinks, sessions, isPick, chosen, crowd, maybeMore } = iceNow();
  iceIs({ rinks, sessions, isPick });
  const now = new Date(), today = todayIn(ZONE, now), nowMin = minutesIn(ZONE, now), next = nextPicked(sessions, isPick, today, nowMin, chosen);
  if (!next && part && maybeMore) return;
  const rink = (next && rinks.get(next.rinkId)) || { name: "A rink" }, picked = Boolean(next && isPick(keyOf(next)));
  const says = JSON.stringify([next && keyOf(next), rink, today, picked]);
  if (lastNext?.says === says) return void (lastNext.nowMin = nowMin);
  showNext(next, rinks, today);
  lastNext = { next, rink, today, nowMin, picked, crowd, says };
  onWide((m) => m.showNext(lastNext));
}
/* The minutes pass while Home stays open: "opens in 20 minutes" counts down, and a session that has ended, or a new day,
   gives the card its next one (sweep 3, 2026-12-23). */
function tick() {
  if (document.visibilityState === "hidden" || !lastNext) return;
  const now = new Date(), today = todayIn(ZONE, now), nowMin = minutesIn(ZONE, now), { next } = lastNext;
  if (today !== lastNext.today && got?.starts[0] !== monday(today, 0)) return void start();
  if (today !== lastNext.today || (next && next.date === today && toMin(next.end) <= nowMin)) return drawNext();
  lastNext.nowMin = nowMin;
  onWide((m) => m.sayLine(lastNext));
}

/* "Your next ice" is a heading to a screen reader (its rotor jumps by headings), drawn as the small line it is. */
function nextEyebrow() {
  const p = el("p", "hm-eyebrow", "Your next ice");
  p.setAttribute("role", "heading");
  p.setAttribute("aria-level", "2");
  return p;
}

function showNext(next, rinks, today) {
  const box = $("hm-next");
  box.replaceChildren();
  box.append(nextEyebrow());
  if (!next) {
    box.append(el("p", "hm-when hm-when--none", "No ice picked yet"));
    box.append(el("p", "hm-what", "Tap the star on a session in Ice, and your next one shows here."));
    const a = el("a", "btn btn--small hm-go", "Find ice");
    a.href = "/";
    box.append(a);
    return;
  }
  const rink = rinks.get(next.rinkId) || { name: "A rink" };
  const when = el("p", "hm-when");
  when.append(el("span", null, dayWord(next.date, today) + " "), el("span", null, fmtTime(next.start)));
  box.append(when, el("p", "hm-what", `${kindName(next.kind)} · ${rink.name}`));
  if (rink.address) {
    const a = el("a", "btn btn--small hm-go", "Directions");
    a.setAttribute("aria-label", `Directions to ${rink.name}, in Maps`);
    a.href = "https://maps.apple.com/?daddr=" + encodeURIComponent(rink.address);
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    box.append(a);
  } else {
    const a = el("a", "btn btn--small hm-go", "See the week");
    a.href = "/";
    box.append(a);
  }
}

/* Each opens the page behind its number (the owner, 2026-12-22): the days you skated, this month, this week. */
function showCounts(today) {
  const log = cleanLog(readJSON("skatelodge.practice.v1", null));
  const streak = streakDays(log.sessions, today), week = sessionsThisWeek(log.sessions, today);
  const items = [
    [streak, streak === 1 ? "day in a row" : "days in a row", "/sessions#days"],
    [hoursWord(minutesThisMonth(log.sessions, today)), "this month", "/sessions#month"],
    [week, week === 1 ? "session this week" : "sessions this week", "/sessions#week"],
  ];
  const box = $("hm-counts");
  box.replaceChildren(...items.map(([n, words, to]) => {
    const d = el("a", "hm-count");
    d.href = to;
    d.append(el("b", null, String(n)), " ", el("span", null, words));
    return d;
  }));
}

/* The journal's target card: the first jump target in tonight's plan, ticked off from the best session this week. */
function showTarget(today) {
  if (document.documentElement.getAttribute("data-theme") !== "journal") return;
  const t = weekTarget(cleanLog(readJSON("skatelodge.practice.v1", null)), today);
  if (!t) return;
  const what = (name) => `Land ${t.want} of ${t.of}: ${name}`;
  $("hm-goal-what").textContent = what("your jump");
  $("hm-ticks").replaceChildren(...Array.from({ length: Math.min(t.want, 12) }, (_, i) => el("span", i < t.best ? "on" : null)));
  $("hm-goal-left").textContent = t.best === 0 ? "Not landed yet this week." : t.left ? `${t.best} so far, ${t.left} to go!` : `${t.best} landed. Target met!`;
  $("hm-goal").hidden = false;
  loadSkills().then((sk) => {
    const s = sk.skills.get(t.skillId);
    if (s) $("hm-goal-what").textContent = what(s.name.split(" (")[0].toLowerCase());
  }).catch(() => {});
}

async function start() {
  const now = new Date();
  const day = todayISO(now), iceDay = todayIn(ZONE, now);
  $("hm-hello").textContent = greeting(now.getHours());
  const skatedToday = cleanLog(readJSON("skatelodge.practice.v1", null)).sessions.some((s) => s.date === day);
  $("hm-note-words").textContent = noteOfDay(day, notesForToday(WORDS.any.lines, skatedToday));
  showSkates();
  showFirstDay();
  showTarget(day);
  showCounts(day);
  onWide((m) => m.start());
  askOnce("name", myName).then((me) => {
    if (me && me.username) $("hm-hello").textContent = greeting(new Date().getHours(), me.username);
  }).catch(() => {});
  const mine = ++loads, starts = [monday(iceDay, 0), monday(iceDay, 1)];
  const kept = loadKept(starts[0], addDays(starts[1], 6));
  try {
    const weeks = await loadWeeks(starts);
    if (mine !== loads) return;
    /* The rinks' own sessions show as soon as they're here; the account's part follows. */
    const old = got?.starts[0] === starts[0] ? got : { shared: [], server: null };
    got = { starts, weeks, shared: old.shared, server: old.server };
    drawNext({ part: true });
    const more = await kept;
    if (mine !== loads) return;
    Object.assign(got, more);
    drawNext();
  } catch {
    if (mine !== loads) return;
    lastNext = null;
    const box = $("hm-next");
    box.replaceChildren(nextEyebrow(), el("p", "hm-what", "Schedules couldn't load just now. Your picks are safe on this device."));
    const a = el("a", "btn btn--small btn--plain hm-go", "Try Ice");
    a.href = "/";
    box.append(a);
  }
}

/* Your skater on the pond and friends online: after everything the page is for, so they never slow it. */
import("./home/pond.js").then((m) => m.start()).catch(() => {});

/* A new skater with nothing set up gets the first-day setup once instead (home/firstday.js); signed in, only after the
   account's records have come down below. */
/* A wide window shows the welcome page first; its "Look around" goes to the same setup. */
const toSetup = !signedIn() && setupIfNew(isWide() ? () => import("./home/welcome.js").then((m) => m.showWelcome()).catch(() => location.replace("/first-day")) : undefined);
$("hm-join").hidden = toSetup || signedIn();
placed("join");
if (!toSetup) {
  start();
  /* On an iPhone in Safari: how to add Skate Lodge to the Home Screen, on first use and once after the first sign-in. */
  try {
    maybeGuide();
  } catch {
    /* The page works without it; the You page has the same steps. */
  }
}
/* What this browser keeps has changed: the cards that show it follow, Your next ice with them (sweep 3, 2026-12-23). */
function follow(fresh) {
  showSkates();
  showFirstDay();
  showCounts(todayISO(new Date()));
  drawNext();
  onWide((m) => m.start({ fresh }));
}
/* Your skates, sessions and picks saved on another phone come down when Home opens, and the card follows. */
autoSync({ onChanged: () => follow(true) }).then((r) => {
  if (r && !r.ask && signedIn() && !toSetup) setupIfNew();
}).catch(() => {});
/* Back from a page where a session was saved brought Home back from the browser's cache with the old counts and next ice
   (bug hunt, 2026-12-04). */
addEventListener("pageshow", (e) => e.persisted && start());
/* Skates, the clock, the log or a pick changed in another tab (or brought down from the account): the card follows. */
addEventListener("storage", (e) => {
  if (e.key === null || /^skatelodge\.(skates|clock|practice|myice|firstday|picks)\.v1$/.test(e.key)) follow(false);
});
document.addEventListener("visibilitychange", tick);
setInterval(tick, 60000).unref?.();
if (typeof matchMedia === "function") matchMedia(WIDE).addEventListener?.("change", () => !toSetup && onWide((m) => {
  m.start();
  if (lastNext) m.showNext(lastNext);
}));

/* The season just finished, or else the week just finished: its sheet, once (season/open.js, season/weekopen.js). */
import("./season/open.js").then((m) => m.maybeShowSeason() || import("./season/weekopen.js").then((w) => w.maybeShowWeek())).catch(() => {});
