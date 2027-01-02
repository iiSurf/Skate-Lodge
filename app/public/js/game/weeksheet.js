/* The week's sheet: your own 3-D skater in drawn places (the mix of the old sheet and the 3-D one, the owner's pick 2027-01-01,
   design/celebrations-mix.jpg). Four looks, one a week in turn by the week's Monday, so a week always shows the same one, even
   reopened from Sessions:
     A take a bow: the arena, you on the podium with the goal ring on its block, and a stuffed animal and flowers for your sessions;
     B lantern night: your pond, the goal ring as the moon, fireworks, and a lantern for each week in a row (a pale frost one for a
       week a freeze held);
     C you did it!: a sunburst, and you leaping over the goal ring;
     D scores are in: the lit-up board, the badges the week earned, and you beside them.
   Each has its own words for a small week. A tap skips to the finished scene; with Reduce Motion the finished scene is simply
   there. Nothing is put on the page as markup, and no style attribute is written: delays and lengths go in as CSS variables. */

import { hours } from "../season/model.js";
import { DEFAULT_GOAL } from "../season/week.js";
import { ORDER, picOfToy } from "../toy/list.js";
import { isBuddy, picOf } from "../buddy/list.js";
import { el, after, still, topOf, stats, note, friend, you, drawYou, partyDialog } from "../celebrate/party.js";
import { arena, lanternSky, sunburst, lamps, board, badgesFor, badge, pills } from "../celebrate/scenery.js";

export { still };
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
/* "2 hours 15 minutes", for a screen reader, where the screen shows "2h 15m". */
const spokenTime = (min) => [Math.floor(min / 60) && many(Math.floor(min / 60), "hour"), min % 60 && many(min % 60, "minute")].filter(Boolean).join(" ") || "0 minutes";
const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen",
  "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const word = (n) => (n >= 0 && n <= 20 ? WORDS[n] : String(n));
const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);

/* ---------- which look, and what kind of week (pure, tested) ---------- */

export const LOOKS = ["podium", "lanterns", "didit", "scores"];
/* A fixed Monday the turn counts from. */
const FIRST_MONDAY = "2024-01-01";
const DAY = 86400000;

/* The look for a week, from its Monday: weeks since a fixed Monday, in turn A, B, C, D. Any day of the week gives its
   week's look. */
export function lookFor(monday) {
  const days = Math.floor((Date.parse(`${monday}T00:00:00Z`) - Date.parse(`${FIRST_MONDAY}T00:00:00Z`)) / DAY);
  const n = Math.floor(days / 7);
  return LOOKS[((n % 4) + 4) % 4];
}

/* What the sheet needs to know about the week. ring: season/week.js's ringFor(), or null (signed out, or the account
   can't be reached), when the ring counts the log's sessions against the usual goal of 3 and the run is weeks in a row
   with a session. kind is one of: closed, first (one closed ring in a row: the first ever or a run starting again,
   so its words suit both), close (two or more, not closed), one, freeze (no sessions, a freeze held the run), none,
   sofar (this week, not closed yet). */
export function weekFacts(t, ring) {
  const goal = Math.max(1, ring?.goal || DEFAULT_GOAL);
  const count = Math.max(0, ring ? ring.count ?? t.sessions : t.sessions);
  const met = ring ? Boolean(ring.met) : count >= goal;
  let streak = Math.max(0, (ring ? ring.streak : t.inARow) || 0);
  if (met) streak = Math.max(1, streak);
  const freezes = ring && ring.freezes != null ? ring.freezes : null;
  /* A week gone by with the ring not closed and the run still going: a freeze was used on it. */
  const held = Boolean(ring) && !met && !t.thisWeek && streak > 0;
  const kind = met ? (streak <= 1 ? "first" : "closed") : t.thisWeek ? "sofar" : count === 0 ? (held ? "freeze" : "none") : count === 1 ? "one" : "close";
  /* An older week the account says didn't close, though the log has enough sessions for today's goal (they came late, or the goal was
     another one then): the sessions alone, never "3/3" on a ring that isn't closed. */
  const short = !met && count >= goal;
  return { goal, count, met, short, streak, freezes, held, kind, fill: met ? 1 : short ? 0 : count / goal,
    ringText: met && ring && ring.count == null ? "✓" : short ? String(count) : `${count}/${goal}` };
}

/* The line under the headline, for a week that isn't closed (or has just started a run): the same in all four looks. A longer run
   says itself, in the numbers. */
export function weekLine(f) {
  switch (f.kind) {
    case "closed": return "";
    case "first": return "Ring closed. This is how streaks start.";
    case "close": return `${cap(word(f.count))} sessions is a real week of skating.`;
    case "one": return "One session still counts. Next week, two?";
    case "freeze": return `Your freeze kept your ${many(f.streak, "week")} safe. Back at it Monday?`;
    case "none": return "Rest weeks happen. The pond will be here.";
    default: {
      const left = Math.max(1, f.goal - f.count);
      return `${cap(word(left))} more ${left === 1 ? "session" : "sessions"} to close your ring this week.`;
    }
  }
}

/* Each look's own headline, by the kind of week. */
const HEADS = {
  podium: { closed: "Take a bow", first: "Take a bow", close: "So close", one: "You showed up", freeze: "Your spot is saved", none: "Take a breath", sofar: "Warming up" },
  lanterns: { closed: "The whole pond came out", first: "Your lantern is lit", close: "The pond is glowing", one: "You still lit a lantern",
    freeze: "A frost lantern saved your streak", none: "A quiet night on the pond", sofar: "The lanterns are going up" },
  didit: { closed: "You did it!", first: "You did it!", close: "So close!", one: "You showed up!", freeze: "Still going!", none: "Rest counts!", sofar: "Keep going!" },
  scores: { closed: "The scores are in", first: "The scores are in", close: "Every score counts", one: "Every score counts", freeze: "Your streak is safe", none: "A rest week", sofar: "The scores so far" },
};
export const headline = (look, kind) => HEADS[look][kind];

const SHORT = (day, year) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" });
/* "30 Nov to 6 Dec"; across two years, both years. */
export function shortSpan(week) {
  const two = week.start.slice(0, 4) !== week.end.slice(0, 4);
  return `${SHORT(week.start, two)} to ${SHORT(week.end, two)}`;
}

/* The week's number in its year, as a rink's board would show it (ISO: the year of its Thursday). */
export function weekNumber(monday) {
  const thu = new Date(Date.parse(`${monday}T00:00:00Z`) + 3 * DAY);
  return Math.floor((thu - Date.UTC(thu.getUTCFullYear(), 0, 1)) / DAY / 7) + 1;
}
const clock = (min) => `${Math.floor(min / 60)}:${String(Math.round(min) % 60).padStart(2, "0")}`;
const comma = (n) => n.toLocaleString("en-US");

/* The weeks in a row, and the freezes: what one just did, or how many are left. */
export function factsOf(f) {
  const out = f.streak ? [["flame", `${many(f.streak, "week")} in a row`]] : [];
  if (f.held) out.push(["flake", "Kept by a freeze"]);
  else if (f.freezes) out.push(["flake", `${many(f.freezes, "freeze")} left`]);
  return out;
}

/* The animals on the ice: one for each session, three at most, and other ones each week. */
export function animalsFor(monday, sessions) {
  const n = Math.floor((Date.parse(`${monday}T00:00:00Z`) - Date.parse(`${FIRST_MONDAY}T00:00:00Z`)) / DAY / 7), all = ORDER.length;
  return Array.from({ length: Math.min(3, Math.max(0, sessions)) }, (_, i) => ORDER[(((n * 2 + i * 4) % all) + all) % all]);
}

/* ---------- the four scenes ---------- */

const SCENES = {
  podium(stage, { f, t, week, pics }) {
    const box = arena(f, t.sessions);
    box.append(you(f.met ? "party-cheer" : "party-wave", pics));
    animalsFor(week.start, t.sessions).forEach((id, i) => box.append(after(friend(picOfToy(id), `pt-toy${i + 1}`), 0.9 + i * 0.15)));
    stage.append(box);
  },
  lanterns(stage, { f, t, pics }) {
    const box = lanternSky(f, t.sessions);
    box.append(you("party-wave", pics));
    stage.append(box);
  },
  didit(stage, { f, pics }) {
    const box = sunburst(f);
    box.append(you(f.met ? "party-leap" : "party-glide", pics));
    stage.append(box);
  },
  scores(stage, { f, pics, best, cards }) {
    const won = badgesFor(f, best?.first), row = el("div", "pt-badges");
    row.setAttribute("aria-hidden", "true"); // the board and the card below say the same in words
    won.forEach((id, i) => {
      const b = badge(id, f);
      b.classList.add("pt-e", "pt-slam");
      row.append(after(b, 1.5 + i * 0.25));
    });
    const side = el("div", "pt-earned"), facts = factsOf(f).filter(([id]) => id === "flake");
    side.append(row);
    /* Nothing to stand beside: you're in the middle. */
    stage.classList.toggle("is-bare", !won.length);
    if (facts.length) (won.length ? side : cards).append(pills(facts));
    stage.append(you(f.met ? "party-hips" : "party-wave", pics), side);
  },
};

/* ---------- the sheet ---------- */

/* The styles, for a page that doesn't have them already (Sessions). */
function ensureStyles() {
  if ([...document.styleSheets].some((x) => (x.href || "").endsWith("/css/game.css"))) return Promise.resolve();
  return new Promise((ok) => {
    const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: "/css/game.css" });
    link.addEventListener("load", ok);
    link.addEventListener("error", ok);
    document.head.append(link);
  });
}

/* week: season/week.js's weekFrom(); totals: weekTotals(); best: momentWords() or null, with skillId when it's about a skill and
   first: true when it's a first landing;
   ring: ringFor() or null; xp: the week's XP signed in, or null; buddy: a promise of the id of the blade buddy you picked, or null;
   look: one of LOOKS to show another week's look (pictures), else the week's own. first: waited for just before it opens.
   Resolves when closed. */
export async function showWeekSheet({ week, totals: t, best, ring: r, xp, buddy = null, look = lookFor(week.start), first = null }) {
  await ensureStyles();
  await first?.(); // right before it opens, so nothing can come between
  const f = weekFacts(t, r), pics = [];
  return new Promise((resolve) => {
    const { dialog, sheet } = partyDialog(`pt-${look}`, "wk-title");
    dialog.dataset.look = look;
    dialog.dataset.kind = f.kind;
    const title = headline(look, f.kind), top = topOf(t.thisWeek ? `This week, ${shortSpan(week)}` : shortSpan(week), title, "wk-title");
    if (weekLine(f)) top.append(el("p", "pt-line", weekLine(f)));
    const stage = el("div", "pt-stage"), cards = el("div", "pt-cards"), sessions = t.sessions === 1 ? "session" : "sessions", facts = factsOf(f);
    SCENES[look](stage, { f, t, week, pics, best, cards });
    let rolls = [];
    if (look === "scores") {
      const b = board({ f, head: [t.thisWeek ? "This week" : `Week ${weekNumber(week.start)}`, shortSpan(week)],
        rows: [["Sessions", t.sessions, String], ["On the ice", t.minutes, clock], ["Weeks in a row", f.streak, String], xp != null ? ["XP this week", xp, (n) => `+${comma(n)}`] : ["Skills practiced", t.skills, String]] });
      rolls = b.rolls;
      top.querySelector(".pt-small").remove(); // the dates are on the board
      sheet.append(lamps(), top, b.board, stage, cards);
    } else {
      sheet.append(top, stage, cards);
      if (facts.length) cards.append(pills(facts));
      cards.append(stats([[String(t.sessions), sessions], [hours(t.minutes), "on the ice"], xp != null ? [`+${comma(xp)}`, "XP"] : [String(t.skills), t.skills === 1 ? "skill" : "skills"]]));
    }
    if (best) {
      const img = el("img");
      img.alt = "";
      pics.push({ img, id: best.skillId || "front" });
      cards.append(note(img, best.title, best.sub));
    }
    [...cards.children].forEach((c, i) => after(c, 0.5 + i * 0.12).classList.add("pt-e", "pt-rise"));

    const acts = el("div", "pt-acts"), done = el("button", "btn pt-go", "Done");
    done.type = "button";
    /* The report card for the same week: each session, each skill, and what's next (the owner, 2026-12-22). */
    const card = el("a", "btn pt-quiet", "Report card");
    card.href = `/sessions#report=${week.start}`;
    card.addEventListener("click", () => dialog.close());
    acts.append(card, done);

    /* Said once to a screen reader as the sheet opens: the scene is pictures only (the screen-reader pass, 2026-12-13). */
    const said = el("p", "sr-only");
    said.setAttribute("role", "status");
    const sayWords = [
      title.replace(/([^!?.])$/, "$1."),
      weekLine(f), f.held && f.kind !== "freeze" ? "A freeze kept your run going." : "",
      `${t.sessions} ${sessions}, ${spokenTime(t.minutes)} on the ice${xp != null ? `, ${xp} XP` : `, ${many(t.skills, "skill")}`}.`,
      f.streak ? `${many(f.streak, "week")} in a row.` : "", f.freezes && !f.held ? `${many(f.freezes, "freeze")} left.` : "",
      best ? `Best moment: ${best.title[0].toLowerCase()}${best.title.slice(1)}, ${best.sub}.` : "",
    ].filter(Boolean).join(" ").replace(/\.(\s*\.)+/g, ".");
    sheet.append(acts, said);
    document.body.append(dialog);

    /* The board's numbers roll up, row by row. */
    let finished = still();
    const finish = () => {
      finished = true;
      for (const x of rolls) x.v.textContent = x.show(x.value);
    };
    if (!finished && rolls.length) {
      const t0 = performance.now(), step = (now) => {
        if (finished) return;
        rolls.forEach((x, i) => (x.v.textContent = x.show(Math.round(x.value * (1 - (1 - Math.min(1, Math.max(0, (now - t0 - 250 - i * 250) / 600))) ** 3)))));
        if (now - t0 < 850 + rolls.length * 250) requestAnimationFrame(step);
        else finish();
      };
      for (const x of rolls) x.v.textContent = x.show(0);
      requestAnimationFrame(step);
    }
    sheet.addEventListener("click", (e) => {
      if (e.target.closest("button, a")) return;
      dialog.classList.add("pt-now");
      finish();
    });
    done.addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => {
      finished = true;
      dialog.remove();
      resolve();
    });
    dialog.showModal();
    done.focus({ preventScroll: true });
    dialog.scrollTop = 0; // opening scrolls to its first button on a small phone: the scene comes first
    drawYou(pics);
    /* The blade buddy you picked comes out too, when the account answers. */
    if (look === "lanterns") Promise.resolve(buddy).then((id) => isBuddy(id) && stage.querySelector(".pt-art").append(friend(picOf(id), "pt-buddy"))).catch(() => {});
    const sayAt = setTimeout(() => (said.textContent = sayWords), 400);
    dialog.addEventListener("close", () => clearTimeout(sayAt));
  });
}
