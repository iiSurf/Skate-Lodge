/* Home (the new look, the owner's yes 2026-12-23, design/new-look-mix-home.jpg and -computer.jpg): your next ice, big, over
   your pond or a night rink, with your own skater (home/hero.js, design/home-pond.jpg); three rings; tonight's skills as pictures (home/firstday.js); what's
   coming up, your club and your level (home/club.js); every tool; your blades (home/skates.js); and the note of the day. Everything shown is read from this phone (picks, the practice log), from the same public week the Ice page
   shows, or, signed in, from what the Club page, Messages and Trophies ask for too. Nothing new is sent anywhere. Built
   with text, never HTML. */

import { todayISO, addDays } from "./util.js";
import { toMin } from "./ice.js";
import { joinBlocks, todayIn, minutesIn } from "./schedule.js";
import { fromShared } from "./shared.js";
import { followIce } from "./ice/follow.js";
import { cleanLog } from "./practice/log.js";
import { getClient } from "./account/client.js";
import { gameCall, autoSync, syncSoon } from "./account/auto.js";
import { WORDS } from "./words.js";
import { loadSkills } from "./practice/skills.js";
import { refresh as showSkates, iceIs, endNow } from "./home/skates.js";
import { firstTime, drawCard } from "./addhome.js";
import { showFirstDay, setupIfNew, signedIn, placed, tonightNow, doneNow, clubIs } from "./home/firstday.js";
import { heroIs, drawHero, showBuddy, showSkater, drawFace, flips, glide } from "./home/hero.js";
import { showRings } from "./home/rings.js";
import { MY_ICE } from "./myice.js";
import { isWide } from "./frame/side.js";
import { localWorn, holding } from "./skill/outfit.js";
import { onlyFor } from "./friends/same.js";
import { weekTarget, noteOfDay, notesForToday, nextPicked, laterIce, keyOf } from "./home/logic.js";

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const $ = (id) => document.getElementById(id);
let lastNext = null, loads = 0;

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
   leaves this one, with the next week shown before if there was one, and it's asked for again in a minute (2026-12-26). got is what has come so far: { weeks, shared, server }; server is the account's own picks of kept
   sessions, or null. */
let got = null;
async function loadWeeks(starts) {
  const week = async (start) => {
    const res = await fetch(`/api/week?start=${encodeURIComponent(start)}`, { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
  };
  const [one, two] = await Promise.all([week(starts[0]), week(starts[1]).catch(() => null)]), kept = got?.starts[0] === starts[0] ? got.weeks[1] : null;
  return { weeks: [one, two || kept].filter(Boolean), half: !two };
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
/* The last next ice this tab showed, so coming back to Home has its time there at once, before the week has loaded. Not
   when it has ended, or was a star taken off since. */
const LAST = "skatelodge.nextice.v1";
function lastShown() {
  try {
    const k = JSON.parse(sessionStorage.getItem(LAST) || "null"), now = new Date(), today = todayIn(ZONE, now), nowMin = minutesIn(ZONE, now);
    if (!k?.next || k.next.date < today || (k.next.date === today && toMin(k.next.end) <= nowMin)) return null;
    if (k.starred && !readJSON("skatelodge.picks.v1", []).includes(keyOf(k.next))) return null;
    return { next: k.next, rink: k.rink, today, nowMin, picked: k.picked, crowd: null };
  } catch {
    return null;
  }
}

/* A new skater, with nothing set up and nothing logged: "Welcome". */
const firstDay = () => !Object.values(doneNow()).some(Boolean);
const readLog = () => cleanLog(readJSON("skatelodge.practice.v1", null));

/* The schedules didn't come: what's coming up is your club's dates alone, which waited for them for good (2026-12-26). */
const noIce = () => signedIn() && void (club ||= import("./home/club.js")).then((m) => m.iceComing([], new Map(), todayIn(ZONE))).catch(() => {});
/* Draws your next ice from what has come. part: the account's answers aren't here yet, so "none" isn't said while they could
   still bring one. */
function drawNext({ part = false } = {}) {
  if (!got) return;
  const { rinks, sessions, isPick, chosen, crowd, maybeMore } = iceNow();
  iceIs({ rinks, sessions, isPick });
  const now = new Date(), today = todayIn(ZONE, now), nowMin = minutesIn(ZONE, now), next = nextPicked(sessions, isPick, today, nowMin, chosen);
  if (!next && part && maybeMore) return;
  /* Nothing in what came, and next week didn't come: not known, so not "Find your ice". */
  if (!next && got.weeks.length < 2) {
    lastNext = null;
    heroIs({ failed: true }, { first: false, picked: onPick });
    noIce();
    return skater();
  }
  const rink = (next && rinks.get(next.rinkId)) || { name: "A rink" }, picked = Boolean(next && isPick(keyOf(next)));
  lastNext = { next, rink, today, nowMin, picked, crowd };
  try {
    sessionStorage.setItem(LAST, JSON.stringify({ next, rink: { name: rink.name, address: rink.address }, picked, starred: picked && !next.shared }));
  } catch {
    /* looked for again next time */
  }
  heroIs(lastNext, { first: firstDay(), picked: onPick });
  const later = laterIce(sessions, isPick, next, chosen);
  club?.then((m) => m.iceComing(later, rinks, today)).catch(() => {});
  skater();
}
/* Starred, or not, from the sheet on Home: the account's own list follows, and the next one is found again. */
function onPick(k, on) {
  if (got?.server && k.startsWith("shared:")) on ? got.server.add(k.slice(7)) : got.server.delete(k.slice(7));
  drawNext();
}
/* The minutes pass while Home stays open: "In 20 minutes" counts down, and a session that has ended, or a new day, gives
   its place to the next one (sweep 3, 2026-12-23). */
function tick() {
  if (document.visibilityState === "hidden") return;
  /* A new day on this phone: the note, tonight's skills and the rings are drawn for it, before anything is asked again (the sweep, 2026-12-25). */
  if (drawnDay && drawnDay !== todayISO(new Date())) return void start();
  /* So are your club and its challenge, when you come back to a Home left open: the app on a phone stays open for days (the sweep, 2026-12-25). */
  if (!toSetup && clubAt && (Date.now() - clubAt > 600000 || clubDay !== todayIn(ZONE))) askClub(true);
  /* The schedule itself is asked for again every ten minutes, and each minute while it couldn't load (sweep 4, 2026-12-25). */
  if (loads && Date.now() - askedAt > (iceFailed ? 50000 : 600000)) return void loadIce();
  if (!lastNext) return drawHero();
  const now = new Date(), today = todayIn(ZONE, now), nowMin = minutesIn(ZONE, now), { next } = lastNext;
  if (today !== lastNext.today && got?.starts[0] !== monday(today, 0)) return void start();
  if (today !== lastNext.today || (next && next.date === today && toMin(next.end) <= nowMin)) return drawNext();
  lastNext.nowMin = nowMin;
  drawHero();
}

/* Your three rings: what this phone knows at once, then the account's week and your club's hours. */
const facts = { week: null, goal: null, hours: null };
function rings() {
  showRings({ sessions: readLog().sessions, today: todayISO(new Date()), skills: tonightNow(), ...facts });
}

/* Your skater on the pond or the night rink, in what you wear. The account's clothes
   come a moment after the page, and only when they differ is anything drawn again. */
let worn = null;
function skater() {
  if (!worn) return;
  const day = todayISO(new Date());
  showSkater(holding(worn), readLog().sessions.some((s) => s.date === day)).catch(() => {});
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

/* The jump saved last in Jump Lab. */
const lastJump = () => void import("./home/jump.js").then((m) => m.showJump(localWorn())).catch(() => {});

let drawnDay = ""; // the phone's own day, when Home was last drawn whole
async function start({ fresh = false } = {}) {
  const now = new Date(), day = todayISO(now), skatedToday = readLog().sessions.some((s) => s.date === day);
  /* A new week: the account's count for the last one isn't this week's, even while there's no signal to ask again. */
  if (drawnDay && monday(drawnDay, 0) !== monday(day, 0)) facts.week = null;
  drawnDay = day;
  $("hm-note-words").textContent = noteOfDay(day, notesForToday(WORDS.any.lines, skatedToday));
  if (!lastNext) {
    const old = lastShown();
    if (old) heroIs(old, { first: false, picked: onPick });
  }
  showSkates();
  showFirstDay();
  showTarget(day);
  rings();
  skater();
  askClub(fresh);
  lastJump();
  await loadIce();
}

let askedAt = 0, iceFailed = false;
async function loadIce() {
  const iceDay = todayIn(ZONE);
  askedAt = Date.now();
  const mine = ++loads, starts = [monday(iceDay, 0), monday(iceDay, 1)];
  const kept = loadKept(starts[0], addDays(starts[1], 6));
  try {
    const { weeks, half } = await loadWeeks(starts);
    if (mine !== loads) return;
    /* The rinks' own sessions show as soon as they're here; the account's part follows. */
    const old = got?.starts[0] === starts[0] ? got : { shared: [], server: null };
    got = { starts, weeks, shared: old.shared, server: old.server };
    iceFailed = half;
    if (followIce(weeks.flatMap((w) => joinBlocks(Array.isArray(w.sessions) ? w.sessions : [])))) syncSoon();
    drawNext({ part: true });
    const more = await kept;
    if (mine !== loads) return;
    Object.assign(got, more);
    drawNext();
  } catch {
    if (mine !== loads) return;
    iceFailed = true;
    /* No signal: a schedule that's still for this week stays (sweep 4, 2026-12-25). */
    if (got?.starts[0] === starts[0]) return drawNext();
    lastNext = null;
    heroIs({ failed: true }, { first: false, picked: onPick });
    noIce();
    skater();
  }
}

/* What's coming up, your club and your level: signed in, asked once the page itself is drawn. */
let club = null, clubAt = 0, clubDay = "";
function askClub(fresh = false) {
  clubAt = Date.now();
  clubDay = todayIn(ZONE);
  club ||= import("./home/club.js");
  club.then((m) => m.start((t) => {
    if (t.held) return skater(), void glide().catch(() => {}); // the stuffed animal they just picked up
    if ("club" in t) clubIs(t.club);
    Object.assign(facts, "hours" in t ? { hours: t.hours } : { week: t.week, goal: t.goal });
    rings();
  }, { fresh })).catch(() => placed("club", "msgs", "chal", "seat", "level", "cal"));
}

/* Your skater on the pond, friends who are on now, and what you wear by the account: after everything the page is for, so
   they never slow it. */
worn = localWorn();
import("./home/pond.js").then((m) => {
  m.start();
  return m.outfitNow();
}).then((mine) => {
  worn = mine.worn;
  showFirstDay();
  skater();
  if (!toSetup) lastJump();
  return drawFace(worn);
}).catch(() => {}).then(() => new Promise((r) => setTimeout(r, 900))).then(() => !toSetup && glide()).catch(() => {}); // last of all, they skate a little

/* A new skater with nothing set up gets the first-day setup once instead (home/firstday.js); signed in, only after the
   account's records have come down below. */
/* A wide window shows the welcome page first; its "Look around" goes to the same setup. */
/* On a phone, "Make it your app" comes before anything is set up or signed up for: the copy on the Home Screen keeps its own
   things, so what's set up here would have to be set up again there (js/addhome.js). */
const toFirstDay = () => location.replace("/first-day"), yours = firstTime(), then = (go) => () => (yours ? yours.finally(go) : go());
const toSetup = !signedIn() && setupIfNew(then(isWide() ? () => import("./home/welcome.js").then((m) => m.showWelcome()).catch(toFirstDay) : toFirstDay));
$("hm-join").hidden = toSetup || signedIn();
placed("join", ...(toSetup ? [] : ["first"]));
if (!toSetup) {
  start();
  drawCard();
}
/* What this browser keeps has changed: everything that shows it follows (sweep 3, 2026-12-23). */
function follow(fresh) {
  worn = localWorn();
  asPicked();
  showSkates();
  showFirstDay();
  rings();
  drawNext();
  skater();
  lastJump();
  if (fresh) askClub(true);
}
/* Your skates, sessions and picks saved on another phone come down when Home opens, and the card follows. */
autoSync({ onChanged: () => follow(true) }).then((r) => {
  if (r && !r.ask && signedIn() && !toSetup) setupIfNew();
}).catch(() => {});
/* Back from a page where a session was saved brought Home back from the browser's cache with the old counts and next ice
   (bug hunt, 2026-12-04). */
addEventListener("pageshow", (e) => {
  if (!e.persisted) return;
  worn = localWorn(); // dressed again in Wardrobe, or with another buddy (sweep 4, 2026-12-25)
  showBuddy({ fresh: true }).catch(() => {});
  start({ fresh: true }); // a chat just read, or a session just saved, is asked about again
});
/* The newest message is here now, a friend's words too: signed out or someone else, in another tab, and it's gone (review, 2026-12-24). */
onlyFor("Home", () => {});
/* Skates, the clock, the log or a pick changed in another tab (or brought down from the account): the card follows. */
addEventListener("storage", (e) => {
  if (e.key === null || e.key === "skatelodge.hometop.v1") asPicked();
  if (e.key === null || /^skatelodge\.(skates|clock|practice|myice|firstday|picks|outfit|wearing|toy)\.v1(\.draft)?$/.test(e.key)) follow(false);
});
document.addEventListener("visibilitychange", tick);
setInterval(tick, 60000).unref?.();
/* Your pond or the night rink, from the little switch, or as the account has it. */
const asPicked = flips(skater);
$("hm-all").addEventListener("click", () => dispatchEvent(new Event("skatelodge:all")));
/* The skate button on another page, "End session": it's ended here. */
if (location.hash === "#end" && !toSetup) {
  history.replaceState(null, "", "/home");
  endNow();
}

/* The season just finished, or else the week just finished: its sheet, once (season/open.js, season/weekopen.js). */
import("./season/open.js").then((m) => m.maybeShowSeason() || import("./season/weekopen.js").then((w) => w.maybeShowWeek())).catch(() => {});
