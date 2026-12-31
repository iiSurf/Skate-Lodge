/* Club life (TEAM.md; design/club-life.jpg, approved by the owner 2026-12-23), its executive board (js/team/board.js): a club's calendar with reminders, fundraisers, volunteer
   hours and team orders. The database decides who sees and does what, every time (0060_club_life.sql, 0061_club_rewards.sql). Names and words only
   ever go on the page as text, and nothing here is kept on the phone. */
import { gameCall } from "./account/auto.js";
import { needWhy, explainNeed } from "./account/need.js";
import { onlyFor } from "./friends/same.js";
import { ringPush } from "./push.js";
import { onNewDay } from "./util.js";
import { WIDE, keepClub, lightSide } from "./frame/side.js";
import { el } from "./messages/el.js";
import { readPlace, placeOf, placeInTime, no } from "./team/model.js";
import { calendar, date, addDate } from "./team/calendar.js";
import { fundraisers, fundraiser, makeFundraiser, came } from "./team/fundraisers.js";
import { hours, addHours, approve, finish } from "./team/hours.js";
import { quarters } from "./team/quarters.js";
import { attended } from "./team/came.js";
import { board, person, boardCard, newBoard, seatFor } from "./team/board.js";
import { clubHead } from "./club/faces.js";
import { clubNames, calledApart, beside, inFull, firstWord, shortOf, NO_NAMES } from "./club/names.js";

const $ = (id) => document.getElementById(id);
/* How tall the top is, and what it is: the night rink, or the plain one (css/rink.css, css/team.css). */
const SHOW = "top rk-top rk-band bd-band"; // the board's own spotlights (css/board.css)
const TOPS = { board: "top bd-top", show: SHOW, ready: SHOW, run: SHOW, clear: SHOW, rink: "top rk-top rk-std" };
/* The bigger screens, fetched when one is opened: someone who only looks at the calendar was sent all of the board's too (2026-12-30). */
const later = (get, name) => Object.assign(async (t) => {
  const m = await get().catch(() => null);
  return m ? t.here() && m[name](t) : t.trouble();
}, { get });
const orders = (name) => later(() => import("./team/orders.js"), name), mine = (name) => later(() => import("./team/practice/mine.js"), name), boards = (name) => later(() => import("./team/practice/board.js"), name), place = (name) => later(() => import("./team/member.js"), name), running = later(() => import("./team/waiting.js"), "runTheClub");
const SCREENS = { calendar, date, "add-date": addDate, fundraisers, fundraiser, "make-fundraiser": makeFundraiser, came, hours, "add-hours": addHours, approve, quarters, attended, finish, board, person, "board-card": boardCard, "new-board": newBoard, seat: seatFor,
  orders: orders("orders"), order: orders("order"), yours: orders("yours"), run: orders("run"), build: orders("build"), bought: orders("bought"), title: place("member"), letin: place("letIn"), photo: later(() => import("./team/photo.js"), "photo"),
  waiting: running, people: running, club: running, history: later(() => import("./team/history.js"), "history"), practice: mine("practice"), "practice-ask": mine("practiceAsk"), "time-off": mine("timeOffPage"), ready: mine("ready"), medal: mine("medal"),
  leaders: boards("leaders"), skater: boards("skater"), look: boards("look"), "ice-check": boards("iceCheck"), "practice-goal": later(() => import("./team/practice/goal.js"), "practiceGoal") };
const quiet = (e) => `${e.tagName}|${e.getAttribute("aria-label") || e.textContent.trim() || e.type}`; // a control, by its words
const TROUBLE = "Can't reach your account. Check your signal and try again.", GONE = "This isn't here any more, it isn't open to you, or it's switched off for now.";
let clubs = null, turn = 0, back = "/club", shownAt = null, held = null;
onlyFor("Club", () => {
  $("team-over").textContent = "";
  $("team-hero").replaceChildren();
  $("view").replaceChildren();
});

/* What each screen is given: where it is, and the few things it can do. A late answer never draws over a newer screen. */
function screen(at, mine, name, turned = false, same = false) {
  const here = () => turn === mine;
  const t = {
    here, at, club: at.club, name, turned, same, // same: drawn again, not a new visit; turned: because the window is wide now, or narrow
    /* The club's names (0064), here once the first answer is: what to call someone, with the username small beside it. */
    held: NO_NAMES,
    who: (username, other) => calledApart(t.held, username, other), // the username too, where two have the same name
    short: (username) => shortOf(t.held, username), // { name, user }
    small: (username, ...more) => [calledApart(t.held, username) === inFull(t.held, username) ? null : beside(t.held, username), ...more].filter(Boolean).join(" · "),
    full: (username) => inFull(t.held, username),
    first: firstWord, // all the club sees of the name of someone under 18
    head: (p, on) => clubHead(p, t.held, on), // their picture inside this club: a photo, if they put one up
    today: () => placeInTime(Date.now()).day,
    href: (view, id = null, month = null, who = null) => placeOf({ club: at.club, view, id, month, who }),
    link(text, view, id = null, cls = "btn sf-wide") {
      const a = el("a", cls, text);
      a.href = t.href(view, id);
      return a;
    },
    /* The answer, or null with the reason already on the page. */
    async call(what, args = {}, withClub = true) {
      const [r, held] = await Promise.all([gameCall(what, withClub ? { p_club: at.club, ...args } : args).catch(() => null), at.club ? clubNames(at.club) : NO_NAMES]);
      t.held = held;
      if (!here()) return null;
      if (r?.ok && (withClub || !r.club || r.club === at.club)) return r;
      t.draw({ title: "Club", left: [el("p", "card", !r || r.error ? TROUBLE : GONE)] });
      return null;
    },
    /* A change: the button rests while it goes, and a no is said beside it. After a yes it stays at rest until the next
       screen is drawn, so a second tap can't do it twice; again is for a button that is still needed. */
    async save(from, msg, what, args, { again = false } = {}) {
      if (from.disabled) return null;
      from.disabled = true;
      t.why = t.whom = null;
      msg.textContent = "";
      const r = await gameCall(what, args).catch(() => null);
      if (!r?.ok || again) from.disabled = false;
      if (r?.ok) return r;
      [t.why, t.whom] = [r?.why || null, r?.username || null];
      msg.textContent = no(r?.why);
      return null;
    },
    trouble: () => t.draw({ title: "Club", left: [el("p", "card", TROUBLE)] }),
    away: () => t.draw({ title: "Club", left: [el("p", "card", GONE)] }),
    /* Only from the screen that is still showing: a slow answer never pulls anyone back. words: said once it's drawn. */
    go(view, id = null, words = null, month = null, who = null) {
      if (!here()) return null;
      const to = t.href(view, id, month, who);
      if (location.hash !== to) history.pushState(null, "", to);
      return show(false, words);
    },
    redraw: async (words = null) => (here() ? show(true, words) : null),
    /* The same, for an answer that came after this screen was left for the one before it at the same address. */
    late: async (words = null) => (placeOf(readPlace(location.hash)) === placeOf(at) ? show(true, words) : null),
    /* As go, and when Back was already pressed to the screen it goes to, that one is drawn again, or it kept showing the old board. */
    arrive: (view, words) => (here() ? t.go(view, null, words) : placeOf(readPlace(location.hash)) === t.href(view) ? show(true, words) : null),
    leave: (href) => here() && location.assign(href),
    /* The same screen, by its new name: an order that has just been kept. */
    rename(id) {
      at.id = id;
      if (here()) history.replaceState(null, "", t.href(at.view, id, null, at.who));
      shownAt = placeOf(at);
    },
    /* The calendar turned to another month by itself: the address follows, so Back and a new visit come to it. */
    month(m) {
      at.month = m;
      if (here()) history.replaceState(null, "", t.href(at.view, null, m));
      shownAt = placeOf(at);
    },
    /* Whose photo shows changed here: the names are asked for again. */
    fresh: async () => (t.held = await clubNames(at.club, { fresh: true })),
    say: (words) => here() && ($("team-said").textContent = words || ""),
    /* scene: how the band is drawn (css/team.css): "hours" and "finish" are the night rink, "rink" the same
       with a big number, "take" a big day, "cal" the club's calendar; hero: what's in it. */
    draw({ over = name, title, left = [], right = [], back: to = null, scene = "", hero = [] }) {
      if (!here()) return;
      back = !to || to === "/club" ? (at.club ? `/club#roster=${at.club}` : "/club") : typeof to === "string" && to.startsWith("/") ? to : t.href(...[].concat(to));
      $("team-back").href = back;
      $("team-back").setAttribute("aria-label", to ? "Back" : "Back to the club");
      $("team-back").classList.toggle("is-in", Boolean(to)); // a computer's menu already goes to the club
      $("team-over").textContent = over;
      $("team-h").textContent = title;
      document.body.dataset.scene = scene;
      document.querySelector("header").className = TOPS[scene] || "top";
      $("team-hero").replaceChildren(...hero.filter(Boolean));
      document.title = `Skate Lodge: ${title}`;
      const sides = [left, right].map((kids) => {
        const d = el("div", "stack tm-side");
        d.append(...kids.filter(Boolean));
        return d;
      }).filter((d) => d.childElementCount);
      $("view").className = `tm-view${sides.length > 1 ? " is-two" : ""}`;
      $("view").replaceChildren(...sides);
      $("loading").hidden = true;
      $("view").hidden = false;
    },
  };
  return t;
}

/* Which club, for someone in more than one: on the four main screens. */
function tabs(at) {
  if (clubs.length < 2 || !["calendar", "fundraisers", "hours", "orders", "board"].includes(at.view)) return null;
  const nav = el("nav", "tm-clubs");
  nav.setAttribute("aria-label", "Your clubs");
  nav.append(...clubs.map((c) => {
    const a = el("a", null, c.name);
    a.href = placeOf({ club: c.id, view: at.view });
    if (c.id === at.club) a.setAttribute("aria-current", "page");
    return a;
  }));
  return nav;
}
/* The control last used, so drawing the same screen again gives the focus back to it. */
$("view").addEventListener("focusin", (e) => (held = quiet(e.target)));

async function show(same = false, words = null, turned = false) {
  const mine = ++turn, at = readPlace(location.hash);
  if (!same) for (const d of document.querySelectorAll("dialog[open]")) d.close();
  const inside = same && ($("view").contains(document.activeElement) || document.activeElement === document.body) && held;
  $("team-said").textContent = "";
  if (!clubs) {
    const r = await gameCall("my_clubs").catch(() => null);
    if (turn !== mine) return;
    if (!r || r.error) return ($("loading").hidden = true), explainNeed({ failed: Boolean(r?.error) }); // otherwise it stays until the screen is drawn
    clubs = r.clubs;
    keepClub(clubs.length);
  }
  const club = clubs.find((c) => c.id === at.club) || (at.club ? null : clubs[0]);
  if (!club) {
    screen(at, mine, "").draw({ over: "", title: "Club", left: [el("p", "card", clubs.length ? GONE : "Join a club first. Then its calendar, fundraisers, hours and orders are here.")] });
    return;
  }
  at.club = club.id;
  const y = window.scrollY, nav = tabs(at);
  $("team-clubs").replaceChildren(...(nav ? [nav] : []));
  await SCREENS[at.view](screen(at, mine, club.name, turned, same));
  if (turn !== mine) return;
  const now = placeOf(at), first = shownAt === null;
  if (words) $("team-said").textContent = words;
  if (same || shownAt === now) {
    window.scrollTo(0, y);
    if (inside && !$("view").contains(document.activeElement) && !document.querySelector("dialog[open]"))
      ([...$("view").querySelectorAll("button, a, input, select")].find((e) => !e.disabled && !e.hidden && quiet(e) === inside) || $("team-h")).focus({ preventScroll: true });
  }
  else {
    window.scrollTo(0, 0);
    if (!first) $("team-h").focus({ preventScroll: true });
  }
  shownAt = now;
  lightSide();
}
/* The title menu is two steps on a phone and one page on a computer, and Run the club three parts there. */
matchMedia(WIDE).addEventListener?.("change", () => clubs && readPlace(location.hash).view.match(/^(title|letin|waiting|people|club)$/) && show(true, null, true));
window.addEventListener("hashchange", () => show());
window.addEventListener("popstate", () => placeOf(readPlace(location.hash)) !== shownAt && show());
/* A link to the same page's other screen: the page moves by itself, with no jump. */
document.addEventListener("click", (e) => {
  const a = e.target.closest?.("a[href]");
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const u = new URL(a.href);
  if (u.origin !== location.origin || u.pathname !== location.pathname || !u.hash) return;
  e.preventDefault();
  if (u.hash !== location.hash) history.pushState(null, "", u.hash);
  show();
});
/* Left open overnight: today's mark, "Closes tomorrow" and the reminders are drawn again, by the club's own day. Only on the
   screens that say them, never over a sheet or something being filled in, and only once the account answers. */
const DAILY = ["calendar", "date", "fundraisers", "fundraiser", "hours", "orders", "order", "yours"];
const free = () => clubs && DAILY.includes(readPlace(location.hash).view) && !document.querySelector("dialog[open], #view form :is(input, textarea, select)");
onNewDay(async () => {
  if (!free()) return false;
  const r = await gameCall("my_clubs").catch(() => null);
  return r && !r.error && free() ? show(true) : false;
}, () => placeInTime(Date.now()).day);
SCREENS[readPlace(location.hash).view].get?.().catch(() => {}); // beside the first question, not after it
show().then(() => clubs?.length && needWhy() !== "away" && ringPush()); // any reminder that is due goes out now
