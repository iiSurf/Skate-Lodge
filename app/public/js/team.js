/* Club life (TEAM.md; design/club-life.jpg, approved by the owner 2026-12-23): a club's calendar with reminders, fundraisers, volunteer
   hours and team orders. The database decides who sees and does what, every time (0060_club_life.sql). Names and words only
   ever go on the page as text, and nothing here is kept on the phone. */
import { gameCall } from "./account/auto.js";
import { needWhy, explainNeed } from "./account/need.js";
import { onlyFor } from "./friends/same.js";
import { ringPush } from "./push.js";
import { el } from "./messages/el.js";
import { readPlace, placeOf, placeInTime, no } from "./team/model.js";
import { calendar, date, addDate } from "./team/calendar.js";
import { fundraisers, fundraiser, makeFundraiser, came } from "./team/fundraisers.js";
import { hours, addHours, approve, quarters } from "./team/hours.js";
import { orders, order, yours, run, build } from "./team/orders.js";

const $ = (id) => document.getElementById(id);
const SCREENS = { calendar, date, "add-date": addDate, fundraisers, fundraiser, "make-fundraiser": makeFundraiser, came, hours, "add-hours": addHours, approve, quarters, orders, order, yours, run, build };
const TROUBLE = "Can't reach your account. Check your signal and try again.", GONE = "This isn't here any more, or it isn't open to you.";
let clubs = null, turn = 0, back = "/club", shownAt = null;
onlyFor("Club", () => {
  $("team-over").textContent = "";
  $("view").replaceChildren();
});

/* What each screen is given: where it is, and the few things it can do. A late answer never draws over a newer screen. */
function screen(at, mine, name) {
  const here = () => turn === mine;
  const t = {
    at, club: at.club, name,
    today: () => placeInTime(Date.now()).day,
    href: (view, id = null, month = null) => placeOf({ club: at.club, view, id, month }),
    link(text, view, id = null, cls = "btn sf-wide") {
      const a = el("a", cls, text);
      a.href = t.href(view, id);
      return a;
    },
    /* The answer, or null with the reason already on the page. */
    async call(what, args = {}, withClub = true) {
      const r = await gameCall(what, withClub ? { p_club: at.club, ...args } : args).catch(() => null);
      if (!here()) return null;
      if (r?.ok && (withClub || !r.club || r.club === at.club)) return r;
      t.draw({ title: "Club", left: [el("p", "card", !r || r.error ? TROUBLE : GONE)] });
      return null;
    },
    /* A change: the button rests while it goes, and a no is said beside it. */
    async save(from, msg, what, args) {
      from.disabled = true;
      msg.textContent = "";
      const r = await gameCall(what, args).catch(() => null);
      from.disabled = false;
      if (r?.ok) return r;
      msg.textContent = no(r?.why);
      return null;
    },
    away: () => t.draw({ title: "Club", left: [el("p", "card", GONE)] }),
    go(view, id = null, month = null) {
      const to = t.href(view, id, month);
      if (location.hash === to) return show();
      history.pushState(null, "", to);
      return show();
    },
    redraw: () => (here() ? show(true) : null),
    say: (words) => ($("team-said").textContent = words || ""),
    draw({ over = name, title, left = [], right = [], back: to = null }) {
      if (!here()) return;
      back = to ? t.href(...[].concat(to)) : "/club";
      $("team-back").href = back;
      $("team-back").setAttribute("aria-label", to ? "Back" : "Back to the club");
      $("team-over").textContent = over;
      $("team-h").textContent = title;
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

async function show(same = false) {
  const mine = ++turn, at = readPlace(location.hash);
  $("team-said").textContent = "";
  if (!clubs) {
    const r = await gameCall("my_clubs").catch(() => null);
    if (turn !== mine) return;
    $("loading").hidden = true;
    if (!r || r.error) return explainNeed({ failed: Boolean(r?.error) });
    clubs = r.clubs;
  }
  const club = clubs.find((c) => c.id === at.club) || (at.club ? null : clubs[0]);
  if (!club) {
    screen(at, mine, "").draw({ over: "", title: "Club", left: [el("p", "card", clubs.length ? GONE : "Join a club first. Then its calendar, fundraisers, hours and orders are here.")] });
    return;
  }
  at.club = club.id;
  const y = window.scrollY;
  await SCREENS[at.view](screen(at, mine, club.name));
  if (turn !== mine) return;
  const now = placeOf(at), first = shownAt === null;
  if (same || shownAt === now) window.scrollTo(0, y);
  else {
    window.scrollTo(0, 0);
    if (!first) $("team-h").focus({ preventScroll: true });
  }
  shownAt = now;
}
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
show().then(() => clubs?.length && needWhy() !== "away" && ringPush()); // any reminder that is due goes out now
