/* The week's sheet, with your own 3-D skater (the owner's pick 2027-01-01, design/week-sheet-new.jpg; before it, the drawn one of
   2026-12-13). Four looks, one a week in turn by the week's Monday, so a week always shows the same one, even reopened from
   Sessions:
     A take a bow: you on a podium under the spotlight, the goal ring on its block, and a stuffed animal on the ice for each session;
     B lantern night: your pond, with a lantern for each week in a row (a pale frost one for a week a freeze held);
     C you did it!: a sunset and confetti, and you leaping through the goal ring;
     D scores are in: the week's numbers on one board, and you beside it.
   Each has its own words for a small week. A tap skips to the finished scene; with Reduce Motion the finished scene is simply
   there. Nothing is put on the page as markup, and no style attribute is written: delays and lengths go in as CSS variables. */

import { hours } from "../season/model.js";
import { DEFAULT_GOAL } from "../season/week.js";
import { ORDER, picOfToy } from "../toy/list.js";
import { isBuddy, picOf } from "../buddy/list.js";
import { el, s, after, still, topOf, beams, stats, note, ring, confettiBits, friend, you, drawYou, partyDialog } from "../celebrate/party.js";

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
  return { goal, count, met, streak, freezes, held, kind, fill: met ? 1 : Math.min(1, count / goal),
    ringText: met && ring && ring.count == null ? "✓" : `${count}/${goal}` };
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
  scores: { closed: "Scores are in", first: "Scores are in", close: "Every score counts", one: "Every score counts", freeze: "Your streak is safe", none: "A rest week on the board", sofar: "The scores so far" },
};
export const headline = (look, kind) => HEADS[look][kind];

const SHORT = (day, year) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" });
/* "30 Nov to 6 Dec"; across two years, both years. */
export function shortSpan(week) {
  const two = week.start.slice(0, 4) !== week.end.slice(0, 4);
  return `${SHORT(week.start, two)} to ${SHORT(week.end, two)}`;
}

/* The animals on the ice: one for each session, three at most, and other ones each week. */
export function animalsFor(monday, sessions) {
  const n = Math.floor((Date.parse(`${monday}T00:00:00Z`) - Date.parse(`${FIRST_MONDAY}T00:00:00Z`)) / DAY / 7), all = ORDER.length;
  return Array.from({ length: Math.min(3, Math.max(0, sessions)) }, (_, i) => ORDER[(((n * 2 + i * 4) % all) + all) % all]);
}

/* ---------- the four scenes ---------- */

const GOLD = ["#ffd15c", "#ffab3d"];
const toys = (stage, week, t, from = 0.9) => animalsFor(week.start, t.sessions).forEach((id, i) => stage.append(after(friend(picOfToy(id), `pt-toy${i + 1}`), from + i * 0.15)));

function podium(stage, { f, t, week, pics }) {
  const block = el("div", "pt-block");
  block.append(ring({ size: 72, r: 29, w: 8, fill: f.fill, color: GOLD[1], track: "#e3e8f6", text: f.ringText, delay: 0.5 }));
  stage.append(block, you(f.met ? "party-cheer" : "party-wave", pics, "pt-up"));
  toys(stage, week, t);
}

/* The string of lanterns over the pond: one for each week in a row, seven at most. */
const MOST = 7;
function lanterns(stage, { f, pics }) {
  const g = s(null, "svg", { viewBox: "0 0 390 118", "aria-hidden": "true", focusable: "false" }, "pt-string"), d = s(g, "defs");
  const shade = (id, stops) => {
    const l = s(d, "linearGradient", { id, x1: 0, y1: 0, x2: 1, y2: 0 });
    stops.forEach((c, i) => s(l, "stop", { offset: i / (stops.length - 1), "stop-color": c }));
  };
  shade("pt-warm", ["#f29a2e", "#ffe08a", "#f08a22"]);
  shade("pt-frost", ["#8fc4ee", "#f2fbff", "#7fb2e4"]);
  const glow = s(d, "radialGradient", { id: "pt-glow" });
  s(glow, "stop", { offset: 0, "stop-color": "#ffc766", "stop-opacity": 0.75 });
  s(glow, "stop", { offset: 1, "stop-color": "#ffb04a", "stop-opacity": 0 });
  const y = (x) => 10 + 118 * (x / 390) * (1 - x / 390);
  s(g, "path", { d: "M0 10 Q195 69 390 10", fill: "none", stroke: "#c9a877", "stroke-width": 1.6 });
  const lit = Math.min(MOST, f.streak), gap = Math.min(73, 320 / Math.max(1, lit - 1));
  for (let i = 0; i < lit; i++) {
    const x = 195 + (i - (lit - 1) / 2) * gap, top = y(x), frost = f.held && i === lit - 1, one = s(g, "g", { transform: `translate(${x.toFixed(1)} ${top.toFixed(1)})` }), b = after(s(one, "g", {}, "pt-e pt-light"), 0.4 + i * 0.16);
    if (!frost) s(b, "circle", { cx: 0, cy: 27, r: 32, fill: "url(#pt-glow)" });
    s(b, "path", { d: "M0 0V9", stroke: "#e9d3a6", "stroke-width": 1.6 });
    s(b, "rect", { x: -12, y: 11, width: 24, height: 32, rx: 9, fill: `url(#pt-${frost ? "frost" : "warm"})` });
    s(b, "rect", { x: -7.5, y: 8, width: 15, height: 5, rx: 2, fill: frost ? "#47688f" : "#8a4b1c" });
    s(b, "rect", { x: -7.5, y: 41, width: 15, height: 4.5, rx: 2, fill: frost ? "#47688f" : "#8a4b1c" });
    s(b, "rect", { x: -6, y: 17, width: 4, height: 19, rx: 2, fill: "#fff", opacity: 0.55 });
  }
  stage.append(g, you("party-wave", pics));
}

function didit(stage, { f, pics }) {
  const big = ring({ size: 280, r: 122, w: 32, fill: f.fill, color: "url(#pt-sun)", track: "rgba(255, 255, 255, 0.2)", cls: "pt-hoop", delay: 0.2 }), d = s(big, "defs"), g = s(d, "linearGradient", { id: "pt-sun", x1: 0, y1: 0, x2: 1, y2: 1 });
  s(g, "stop", { offset: 0, "stop-color": "#ffe27a" });
  s(g, "stop", { offset: 1, "stop-color": "#ffa03a" });
  stage.append(big);
  if (f.met) stage.append(confettiBits());
  stage.append(you(f.met ? "party-leap" : "party-glide", pics));
}

function scores(stage, { f, t, week, pics }) {
  stage.append(you(f.met ? "party-hips" : "party-wave", pics));
  const id = animalsFor(week.start, t.sessions)[0];
  if (id) stage.append(after(friend(picOfToy(id), "pt-toy1"), 1));
}
const SCENES = { podium, lanterns, didit, scores };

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

/* week: season/week.js's weekFrom(); totals: weekTotals(); best: momentWords() or null, with skillId when it's about a skill;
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
    /* A small week's kind word, and the freeze that kept a run going, in every look. */
    const kept = f.held && f.kind !== "freeze" ? `A freeze kept your ${many(f.streak, "week")}.` : "", lines = [weekLine(f), look === "lanterns" ? "" : kept].filter(Boolean);
    for (const x of lines) top.append(el("p", "pt-line", x));
    const stage = el("div", "pt-stage"), cards = el("div", "pt-cards");
    SCENES[look](stage, { f, t, week, pics });

    const xpOrSkills = xp != null ? [`+${xp.toLocaleString("en-US")}`, "XP"] : [String(t.skills), t.skills === 1 ? "skill" : "skills"], sessions = t.sessions === 1 ? "session" : "sessions";
    if (look === "scores") {
      const board = el("div", "pt-board");
      for (const [k, v] of [["Sessions", String(t.sessions)], ["On the ice", hours(t.minutes)], ["Weeks in a row", String(f.streak)]]) {
        const row = el("div");
        row.append(el("span", null, k), el("b", null, v));
        board.append(row);
      }
      const sum = el("p", `pt-sum${xp > 999 ? " is-long" : ""}`);
      sum.append(el("b", null, xpOrSkills[0]), ` ${xpOrSkills[1]}`);
      board.append(sum);
      sheet.append(beams(), top, board, stage, cards);
    } else {
      if (look === "podium") sheet.append(beams());
      sheet.append(top, stage, cards);
      if (look === "lanterns" && f.streak) {
        const run = el("div", "pt-card pt-run");
        run.append(el("b", null, `${many(f.streak, "week")} in a row`), el("small", null, f.held ? "The frost lantern is the week a freeze kept" : f.streak > MOST ? "Look at that glow" : f.streak === 1 ? "One lantern, lit" : "One lantern for each"));
        cards.append(run);
      }
      cards.append(stats([[String(t.sessions), sessions], [hours(t.minutes), "on the ice"], xpOrSkills]));
    }
    if (best && look !== "lanterns") {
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
      weekLine(f), kept,
      `${t.sessions} ${sessions}, ${spokenTime(t.minutes)} on the ice${xp != null ? `, ${xp} XP` : `, ${t.skills} ${xpOrSkills[1]}`}.`,
      f.streak ? `${many(f.streak, "week")} in a row.` : "",
      best ? `Best moment: ${best.title[0].toLowerCase()}${best.title.slice(1)}, ${best.sub}.` : "",
    ].filter(Boolean).join(" ").replace(/\.(\s*\.)+/g, ".");
    sheet.append(acts, said);
    document.body.append(dialog);

    sheet.addEventListener("click", (e) => {
      if (!e.target.closest("button, a")) dialog.classList.add("pt-now");
    });
    done.addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve();
    });
    dialog.showModal();
    done.focus({ preventScroll: true });
    dialog.scrollTop = 0; // opening scrolls to its first button on a small phone: the scene comes first
    drawYou(pics);
    /* The blade buddy you picked comes out too, when the account answers. */
    if (look === "lanterns" || look === "scores") Promise.resolve(buddy).then((id) => isBuddy(id) && stage.append(friend(picOf(id), "pt-buddy"))).catch(() => {});
    const sayAt = setTimeout(() => (said.textContent = sayWords), 400);
    dialog.addEventListener("close", () => clearTimeout(sayAt));
  });
}
