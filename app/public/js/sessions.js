/* Sessions (the owner, 2026-12-12: "a page of finished session history with all of the stats"; drawn anew in
   design/new-look-more-train.jpg and -desk.jpg, the owner's yes 2026-12-24). Three views of one page:
   /sessions           every session, newest first by week, with a week, month or year summary
   /sessions#s=<id>    one session opened: its times (only you see them), the blade time it added, skills, the journal
                       page, run-throughs and aches, with Edit and Delete
   /sessions#week, #month, #year   the same, with that summary chosen (Home's counts open these)
   /sessions#days      "Days in a row": the streak, the longest one, and a calendar of the days skated
   /sessions#report=<day>   that week's report card (report/view.js): sessions, skills, what needs work, and next week
   /sessions#stats     "Your ice time": hours a week, by rink, by skates, and how long a session usually lasts
   Everything here is the skater's own, read from this phone (the practice log, skates, aches, journal pages and
   programs, all synced to the account when signed in). Built with DOM calls, never HTML strings; nothing moves, so
   there is nothing to turn off for Reduce Motion. The address holds only a session's own random id, after the #, which
   the browser never sends anywhere. */

import * as M from "./sessions/model.js";
import * as S from "./skates/model.js";
import { readSkates, settleSkates, readLog, PRACTICE_KEY, DRAFT_KEY } from "./skates/store.js";
import { later } from "./account/stamps.js";
import { el, btn, link, sheet } from "./skates/ui.js";
import { cleanLog, STAR_NAMES, targetMet, targetText, totalTries, firstSavedAt, MAX_SESSIONS } from "./practice/log.js";
import { ACHES_KEY, cleanAches, acheWords } from "./practice/aches.js";
import { loadSkills } from "./practice/skills.js";
import { readPrograms, PROGRAMS_KEY } from "./account/records.js";
import { journalStore } from "./journal/store.js";
import { feelWord } from "./journal/model.js";
import { fillPlacesFor, placeIn } from "./place.js";
import { streakDays } from "./home/logic.js";
import * as Z from "./season/model.js";
import { readMonth, openSeason } from "./season/open.js";
import * as W from "./season/week.js";
import { openWeek } from "./season/weekopen.js";
import { drawReport } from "./report/view.js";
import { isWide } from "./frame/side.js";
import { columns } from "./frame/columns.js";
import { WEEK_PICKS_KEY } from "./report/picks.js";
import { icon } from "./frame/icons.js";
import { GOAL } from "./home/rings.js";
import { onNewDay, once } from "./util.js";

const $ = (id) => document.getElementById(id);
const main = $("main");
const NS = "http://www.w3.org/2000/svg";
const today = () => M.isoDay(new Date());
const svg = (tag, attrs = {}) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
};
/* One of the marks drawn in the page's <defs>. */
const mark = (name) => {
  const s = svg("svg", { "aria-hidden": "true", focusable: "false" });
  s.append(svg("use", { href: `#ss-i-${name}` }));
  return s;
};
const readJSON = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key) || "null");
  } catch {
    return null;
  }
};
/* Once it's sent, the account counts the week again. */
const syncSoon = () => import("./account/auto.js").then((m) => m.syncSoon()).then(askWeek).catch(() => {});

/* ---------- what's kept ---------- */

const state = { period: "week", goal: GOAL, week: null, shown: 20, skills: null, pages: [], more: false, month: null };
let log, skates, aches, programs, colors, got;
/* What the page draws from, as text: whether any of it changed since it was drawn. */
const SHOWN = [PRACTICE_KEY, ACHES_KEY, WEEK_PICKS_KEY, S.SKATES_KEY, PROGRAMS_KEY];
let drawn = [];
const shownNow = () => SHOWN.map((k) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
});
function load() {
  drawn = shownNow();
  log = readLog();
  skates = readSkates();
  aches = cleanAches(readJSON(ACHES_KEY)).aches;
  try {
    programs = readPrograms();
  } catch {
    programs = [];
  }
  colors = M.rinkColors(log.sessions);
  got = M.recorded(log.sessions, { aches, pages: state.pages, programs });
}
/* A skill's name without its long note in brackets ("One-foot upright spin"), as the kiss and cry says it. */
const skillName = (id) => state.skills?.skills.get(id)?.name.split(" (")[0] || id.split(".").pop().replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
const isJump = (id) => state.skills?.skills.get(id)?.cat === "jumps";
/* A pair's short name: its blades and boots, or the kind of blade. */
function pairName(id) {
  const p = skates.pairs.find((x) => x.id === id);
  if (!p) return "A pair you removed";
  return [p.blades, S.bootsOn(skates, p.id)?.name].filter(Boolean).join(" · ") || `${S.KIND_NAMES[p.kind]} blades`;
}
const programName = (id) => programs.find((p) => p.id === id)?.name || "A program";

function writeLog(next) {
  try {
    localStorage.setItem(PRACTICE_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

/* ---------- the header ---------- */

/* The chart button, first in the top bar, before the frame's cloud and You. */
const statsBtn = link("", "top-btn ss-stats-btn", "#stats");
statsBtn.setAttribute("aria-label", "Your ice time: stats");
statsBtn.append(mark("chart"));
statsBtn.firstChild.setAttribute("class", "ic");
document.querySelector(".top-acts")?.prepend(statsBtn);

/* The night at the top: the page's name, the way back, and one huge number. view "list" is the rink on a computer. */
function header(view, title, ...hero) {
  $("ss-back").hidden = view === "list";
  $("ss-top").classList.toggle("rk-std", view === "list");
  $("ss-title").textContent = title;
  $("ss-hero").dataset.view = view;
  $("ss-hero").replaceChildren(...hero);
  statsBtn.hidden = view !== "list";
  document.title = `Skate Lodge: ${title}`;
}
function big([n, words]) {
  const p = el("p", "rk-big");
  p.append(el("b", null, n), " ", words);
  return p;
}

/* ---------- 1. every session ---------- */

/* "3 of 3 this week, 1 off the ice": counted as Home's ring and Practice's are, off-ice work too, or the page Home's
   count opens said another number (the sweep, 2026-12-25). The account's count, once it's here, only for this week. */
function weekWords(count) {
  const w = state.week?.start === M.weekOf(today()) ? state.week : null, off = w?.off_ice || 0;
  return `${Math.max(count, (w?.sessions || 0) + off)} of ${state.goal} this week${off ? `, ${off} off the ice` : ""}`;
}
/* The time on the ice, a bar for each day (or week, or month), and how many sessions. */
function listHero() {
  const seg = el("div", "seg ss-seg");
  seg.setAttribute("role", "group");
  seg.setAttribute("aria-label", "Show");
  for (const [v, t] of M.PERIODS) {
    const b = btn(t, null, () => {
      state.period = v;
      history.replaceState(null, "", `#${v}`); // so drawing again, and Back, keep it
      drawList();
      /* Drawn again: the focus stays on the period just chosen (the screen-reader pass, 2026-12-13). */
      $("ss-hero").querySelector('[aria-pressed="true"]')?.focus();
    });
    b.setAttribute("aria-pressed", String(state.period === v));
    seg.append(b);
  }
  const sum = M.summary(log.sessions, state.period, today()), days = M.bars(log.sessions, state.period, today());
  const chart = el("div", "ss-bars"), most = Math.max(1, ...days.map((d) => d.minutes));
  chart.dataset.n = String(days.length);
  chart.setAttribute("role", "img");
  chart.setAttribute("aria-label", days.filter((d) => d.minutes).map((d) => `${d.name}: ${M.brief(d.minutes)}`).join(", ") || "Nothing yet");
  chart.append(...days.map((d) => {
    const x = el("span", d.minutes ? "is-on" : ""), i = el("i");
    i.style.setProperty("--h", `${d.minutes ? Math.max(8, Math.round((100 * d.minutes) / most)) : 0}%`);
    x.append(i, d.label);
    return x;
  }));
  const words = state.period === "week" ? weekWords(sum.count) : `${M.countWords(sum.count, "session")} this ${state.period}`;
  return [seg, big(M.bigTime(sum.minutes)), chart, el("p", "rk-gold", words)];
}

function drawList() {
  main.classList.remove("is-cols");
  header("list", "Sessions", ...listHero());
  if (!log.sessions.length) {
    const card = el("div", "lk-card is-empty ss-none"), acts = el("div", "ss-two"), pic = el("span", "jelly");
    pic.dataset.c = pic.dataset.pic = "sessions";
    pic.setAttribute("aria-hidden", "true");
    acts.append(link("Log one", "btn btn--plain", "/practice#log"), link("Home", "btn", "/home"));
    card.append(pic, el("h2", null, "No sessions yet"), el("p", null, "Start one on Home when you step on the ice."), acts);
    main.replaceChildren(card);
    return;
  }
  const weeks = el("div", "ss-weeks");
  let left = state.shown;
  for (const w of M.byWeek(log.sessions, today())) {
    if (left <= 0) break;
    const part = el("section"), head = el("div", "lk-h"), card = el("div", "lk-card");
    head.append(el("h2", null, w.label), el("span", "ss-wk", M.brief(w.minutes)));
    card.append(...w.sessions.slice(0, left).map(row));
    part.append(head, card);
    weeks.append(part);
    left -= w.sessions.length;
  }
  const rest = [];
  if (log.sessions.length > state.shown) {
    rest.push(btn("Show older sessions", "ss-older", () => {
      const was = main.querySelectorAll("a.ss-row").length;
      state.shown += 40;
      drawList();
      /* The focus goes to the first of the older sessions, where reading carries on. */
      main.querySelectorAll("a.ss-row")[was]?.focus();
    }));
  }
  main.replaceChildren(doors(), weeks, ...rest);
}

/* The report card: this week's, or last week's while this one has nothing in it yet. The season: this one, or a list
   when there are past ones. */
function doors() {
  const acts = el("div", "ss-two ss-doors"), now = W.weekFrom(today());
  const has = (w) => log.sessions.some((s) => s.date >= w.start && s.date <= w.end);
  const report = !has(now) && has(W.weekBefore(today())) ? W.weekBefore(today()) : now;
  const rc = link("", "btn", `#report=${report.start}`), se = btn("", "btn btn--card", () => openSeasons());
  rc.append(icon("page"), "Report card");
  se.append(icon("star"), "Season");
  acts.append(rc, se);
  return acts;
}

function drawWeekReport(day) {
  main.classList.remove("is-cols");
  const week = W.weekFrom(day, today());
  const parts = drawReport(week, { log, colors, skills: state.skills, skillName, today: today(), syncSoon, hero: (card) => {
    const nums = el("div", "ss-nums2");
    for (const [n, t] of [[card.count, card.count === 1 ? "session" : "sessions"], [card.skills.length, card.skills.length === 1 ? "skill" : "skills"]]) {
      const d = el("span");
      d.append(el("b", null, String(n)), ` ${t}`);
      nums.append(d);
    }
    header("report", W.weekLabel(week, today()), big(M.bigTime(card.minutes)), nums);
  } });
  /* The week's celebration (season/weekopen.js), any time again. */
  const again = btn("", "btn btn--card", once(() => openWeek(week, today()).catch(() => {})));
  again.append(icon("star"), "Celebrate the week");
  again.dataset.col = "right";
  main.replaceChildren(...parts, again);
  if (isWide()) columns(main);
}

/* The season sheet (season/open.js): this season so far, or first which one, when there are past seasons with a session. */
const seasonSheet = once((se) => openSeason(se, today()).catch(() => {}));
function openSeasons() {
  const month = readMonth(), now = Z.seasonOf(today(), month);
  const past = Z.seasonsWithSessions(log.sessions, month, today()).filter((se) => se.start !== now.start).slice(0, 10);
  const open = seasonSheet;
  if (!past.length) return open(now);
  const { d, in_ } = sheet("Your seasons");
  const list = el("div", "lk-card");
  list.append(...[now, ...past].map((se) => {
    const b = btn("", "lk-ln", () => {
      d.close();
      open(se);
    }), words = el("span", "lk-words"), end = el("span", "lk-end is-mute");
    words.append(el("b", null, se === now ? "This season" : `${se.name} season`), el("small", null, se.span));
    end.append(icon("go"));
    b.append(words, end);
    return b;
  }));
  in_.append(list, btn("Close", "btn btn--plain", () => d.close()));
  d.showModal();
}

const dot = (color) => {
  const i = el("i", "ss-rk");
  if (color) i.style.setProperty("--c", color);
  i.setAttribute("aria-hidden", "true");
  return i;
};

/* What was worked on, in a few words: the tries landed, or the first two skills, or the skates. */
function worked(s) {
  const tries = s.entries.reduce((n, e) => n + (e.tries ? totalTries(e.tries) : 0), 0), landed = s.entries.reduce((n, e) => n + (e.tries?.landed || 0), 0);
  if (tries) return `${landed} of ${tries} landed`;
  if (s.entries.length) return s.entries.slice(0, 2).map((e, i) => (i ? skillName(e.skillId).toLowerCase() : skillName(e.skillId))).join(", ") + (s.entries.length > 2 ? ` +${s.entries.length - 2}` : "");
  return s.skates ? pairName(s.skates) : M.whenLine(s);
}
function row(s) {
  const a = el("a", "lk-ln ss-row"), bar = el("i", "lk-bar"), day = el("span", "lk-date"), words = el("span", "lk-words"), { wd, n } = M.dayParts(s.date);
  a.href = `#s=${encodeURIComponent(s.id)}`;
  const c = colors.get(s.rink?.name);
  if (c) bar.style.setProperty("--c", c);
  day.append(el("small", null, wd), String(n));
  words.append(el("b", null, s.rink?.name || "On the ice"), el("small", null, worked(s)));
  a.append(day, bar, words, el("span", "lk-end", M.brief(s.minutes)));
  return a;
}

/* ---------- 2. one session ---------- */

function drawOne(s) {
  main.classList.remove("is-cols");
  const r = got.get(s.id), out = [], hero = [big(M.bigTime(s.minutes)), el("p", "ss-at", s.rink?.name || "No rink chosen")];
  const range = M.timeRange(s);
  if (range) {
    const p = el("p", "ss-lock");
    p.append(mark("lock"), el("b", null, range), " Only you see these times.");
    hero.push(p);
  } else hero.push(el("p", "ss-lock", M.whenLine(s)));
  header("one", M.titleDay(s.date, today()), ...hero);

  /* Skates, the blade time it added, and the session's note. */
  const facts = el("div", "card ss-facts");
  const fact = (k, v) => {
    const f = el("div", "ss-fact");
    f.append(el("span", null, k), v);
    facts.append(f);
  };
  fact("Skates", el("b", null, s.skates ? pairName(s.skates) : "None chosen"));
  const blade = M.bladeAdded(s, skates, S, log.sessions);
  if (blade) {
    const b = el("b", null, blade.removed ? `${M.hm(blade.min)}` : blade.counts ? `+${M.hm(blade.min)}` : M.hm(blade.min));
    if (blade.removed) b.append(el("small", "ss-quiet", "on a pair you removed"));
    else if (blade.counts) b.append(el("small", null, `now ${M.hm(blade.now)} of ${Math.round(blade.limit / 60)} h`));
    else b.append(el("small", "ss-quiet", blade.sharpened ? "before the last sharpening" : "before you set these up"));
    fact("Blade time", b);
  }
  if (s.note) fact("Session note", el("b", "ss-plain", s.note));
  out.push(facts);

  /* Skills, three at first. */
  const sk = section("sk", "Skills", s.entries.length ? `${s.entries.length} practiced` : "");
  if (!s.entries.length) sk.append(el("p", "note", "No skills logged in this session."));
  else {
    const list = el("div");
    const shown = state.more ? s.entries : s.entries.slice(0, 3);
    for (const e of shown) list.append(skillLine(e));
    if (s.entries.length > shown.length) {
      const more = btn(`+ ${s.entries.length - shown.length} more`, "ss-more", () => {
        state.more = true;
        drawOne(s);
      });
      list.append(more);
    }
    sk.append(list);
  }
  out.push(sk);

  /* The journal page written for it (or that day). */
  const jn = section("jn", "Journal", r.pages.length ? M.countWords(r.pages.length, "page") : "");
  if (!r.pages.length) jn.append(el("p", "note", "No journal page that day."));
  for (const p of r.pages) {
    const page = el("a", "ss-page");
    page.href = `/journal#p=${encodeURIComponent(p.program)}&d=${p.day}`;
    const h = el("div", "ss-page-h");
    h.append(el("span", null, programName(p.program)), el("span", null, p.feel ? `Feeling: ${feelWord(p.feel).toLowerCase()}` : ""));
    page.append(h);
    if (p.words.trim()) page.append(el("p", null, p.words.length > 280 ? `${Array.from(p.words).slice(0, 280).join("").trim()}…` : p.words));
    if (p.next) page.append(el("p", "ss-nx", `Next time: ${p.next}`));
    jn.append(page);
  }
  out.push(jn);

  /* Run-throughs and aches, side by side. */
  const two = el("div", "ss-two");
  const mu = section("mu", "Program runs");
  if (r.runs.all) {
    const p = el("p", "ss-big2");
    p.append(el("b", null, String(r.runs.all)), " run, ", el("b", null, String(r.runs.clean)), " clean");
    mu.append(p);
  } else mu.append(el("p", "note ss-big2", "None that day"));
  const ac = section("ac", "Aches");
  if (r.aches.length) for (const a of r.aches) ac.append(el("p", "ss-big2", acheWords(a).replace(/^./, (c) => c.toUpperCase())));
  else ac.append(el("p", "note ss-big2", "None noted"));
  two.append(mu, ac);
  out.push(two);

  const acts = el("div", "ss-two");
  acts.append(btn("Delete", "btn btn--plain ss-btn", () => removeSession(s)), btn("Edit", "btn ss-btn", () => openEdit(s)));
  out.push(acts);
  const msg = el("p", "note");
  msg.id = "ss-msg";
  msg.setAttribute("aria-live", "polite");
  out.push(msg);
  main.replaceChildren(...out);
  /* A wide window: the skates and the skills, with everything else beside them. */
  if (!isWide()) return;
  for (const n of [jn, two, acts, msg]) n.dataset.col = "right";
  columns(main);
}

function section(kind, title, aside = "") {
  const c = el("section", "card ss-sec");
  const h = el("div", "ss-sec-h");
  const h2 = el("h2");
  if (kind) {
    const i = el("i", `ss-ic ss-ic--${kind}`);
    i.append(mark(kind));
    h2.append(i);
  }
  h2.append(title);
  h.append(h2);
  if (aside) h.append(el("span", null, aside));
  c.append(h);
  return c;
}

function skillLine(e) {
  const d = el("div", "ss-sk");
  d.append(el("b", null, skillName(e.skillId)));
  if (e.stars) {
    const st = el("span", "ss-st", "★".repeat(e.stars));
    st.append(el("em", null, "★".repeat(5 - e.stars)));
    st.setAttribute("aria-label", `${e.stars} of 5 stars`);
    st.setAttribute("role", "img");
    d.append(st);
  } else d.append(el("span"));
  const bits = [];
  if (e.tries && totalTries(e.tries)) bits.push(`${e.tries.landed} of ${totalTries(e.tries)} landed`);
  else if (e.stars) bits.push(STAR_NAMES[e.stars]);
  if (e.target) {
    const met = targetMet(e);
    bits.push(`target ${targetText(e.target)}${met === null ? "" : met ? ", met" : ", not yet"}`);
  }
  if (e.note) bits.push(`“${e.note}”`);
  if (bits.length) d.append(el("small", null, bits.join(" · ")));
  const bar = M.triesBar(e.tries);
  if (bar) {
    const t = el("div", "ss-tries");
    t.setAttribute("aria-hidden", "true");
    for (const k of ["landed", "nearly", "not"]) {
      const i = el("i", `ss-t-${k}`);
      i.style.setProperty("--w", `${bar[k]}%`);
      t.append(i);
    }
    d.append(t);
  }
  return d;
}

/* Delete: from this phone and, when signed in, from the account (as Practice does). */
async function removeSession(s) {
  if (!confirm("Delete this session? Its skills, minutes and times go too. Journal pages and sore spots stay.")) return;
  const next = cleanLog({ ...readLog(), sessions: readLog().sessions.filter((x) => x.id !== s.id) });
  if (!writeLog(next)) return ($("ss-msg").textContent = "This browser isn't saving the change. Are you in a private window?");
  /* Log today carries on with a timed session, so its half-written copy goes too, or saving there brought the session
     back (sweep 3, 2026-12-23). */
  try {
    if (readJSON(DRAFT_KEY)?.id === s.id) localStorage.removeItem(DRAFT_KEY);
  } catch {}
  try {
    (await import("./account/auto.js")).forgetSession(s.id);
  } catch {}
  /* The account's count of this week goes down with it, before the account answers again. */
  if (state.week?.sessions && s.date >= state.week.start) state.week = { ...state.week, sessions: state.week.sessions - 1 };
  syncSoon();
  settleSkates();
  /* Back to where it was opened from, or in its place: a step more each time made the phone's Back do nothing (2026-12-26). */
  if (state.opened) return history.back();
  history.replaceState(null, "", location.pathname);
  draw();
  scrollTo(0, 0);
}

/* Edit: the minutes, the day (not for a timed session, whose times say when it was), the skates, the rink and the note.
   The blade time follows by itself. Saved again with a new saved time, so the account gets the change. */
function openEdit(s) {
  const { d, in_ } = sheet("Change this session", s.timed ? "Timed with New ice session. Its start and end stay as they were." : null);
  const field = (label, input) => {
    const l = el("label", "field");
    l.append(el("span", null, label), input);
    in_.append(l);
    return input;
  };
  const min = el("input");
  Object.assign(min, { type: "number", min: "0", max: "600", inputMode: "numeric", value: String(s.minutes) });
  field("Minutes on the ice", min);
  const date = el("input");
  Object.assign(date, { type: "date", min: "2000-01-02", max: today(), value: s.date, disabled: s.timed });
  field("Day", date);
  const pair = el("select");
  pair.append(new Option("No skates chosen", ""));
  for (const p of skates.pairs) pair.append(new Option(pairName(p.id), p.id));
  if (s.skates && !skates.pairs.some((p) => p.id === s.skates)) pair.append(new Option("A pair you removed", s.skates));
  pair.value = s.skates;
  field("Skates", pair);
  const rink = el("select"), other = el("input");
  Object.assign(other, { type: "text", maxLength: 80, placeholder: "The rink's name", autocomplete: "off" });
  other.setAttribute("aria-label", "Another rink's name");
  field("Where", rink);
  in_.append(other);
  fillPlacesFor(rink, other, s.rink);
  const note = el("input");
  Object.assign(note, { type: "text", maxLength: 1000, value: s.note, autocomplete: "off" });
  field("Note on the session (optional)", note);
  const msg = el("p", "sk-msg");
  msg.setAttribute("role", "alert");
  const acts = el("div", "ss-two");
  acts.append(btn("Back", "btn btn--plain", () => d.close()), btn("Save", "btn", () => {
    const m = Math.round(Number(min.value));
    /* An empty box isn't 0 minutes (sweep 3, 2026-12-23). */
    if (!String(min.value).trim() || !Number.isFinite(m) || m < 0 || m > 600) return (msg.textContent = "Enter 0 to 600 minutes.");
    if (!s.timed && (!/^\d{4}-\d{2}-\d{2}$/.test(date.value) || date.value > today() || date.value < "2000-01-02")) return (msg.textContent = "Pick today or an earlier day.");
    const now = readLog();
    const was = now.sessions.find((x) => x.id === s.id);
    if (!was) return (msg.textContent = "This session isn't in your log anymore.");
    const changed = { ...was, minutes: m, date: s.timed ? was.date : date.value, skates: pair.value, rink: placeIn(rink, other), note: note.value.slice(0, 1000), firstSaved: firstSavedAt(was), savedAt: later(was.savedAt) };
    const next = cleanLog({ ...now, sessions: [...now.sessions.filter((x) => x.id !== s.id), changed] });
    if (next.sessions.length > MAX_SESSIONS || !writeLog(next)) return (msg.textContent = "This browser isn't saving the change. Are you in a private window?");
    syncSoon();
    settleSkates();
    d.close();
    draw();
    const said = $("ss-msg");
    if (said) said.textContent = "Saved.";
  }));
  in_.append(msg, acts);
  d.showModal();
}

/* ---------- 3. the days you skated ---------- */

function drawDays() {
  const now = today(), run = streakDays(log.sessions, now), best = M.bestRun(log.sessions, now);
  const first = log.sessions.reduce((a, s) => (s.date < a ? s.date : a), now).slice(0, 7), last = now.slice(0, 7);
  const month = state.month && state.month >= first && state.month <= last ? state.month : last;
  const cal = M.monthDays(log.sessions, month, now);
  const nums = el("div", "ss-nums2");
  for (const [n, t] of [[best.days, "longest"], [cal.skated, `in ${M.monthName(month).split(" ")[0]}`]]) {
    const x = el("span");
    x.append(el("b", null, String(n)), ` ${t}`);
    nums.append(x);
  }
  header("days", "Days in a row", big([String(run), run === 1 ? "day in a row" : "days in a row"]), nums);
  const skatedToday = log.sessions.some((s) => s.date === now);
  const says = !log.sessions.length ? "Each day with a session is marked here. Your first one starts the count."
    : skatedToday ? "Today counts already." : run ? "Not yet today. A session today adds one." : "A session today starts a new count.";

  const card = el("section", "card ss-cal");
  const head = el("div", "ss-cal-h");
  const step = (n, word, mark, off) => {
    const b = btn("", "ss-cal-go", () => {
      state.month = M.addMonths(month, n);
      drawDays();
      /* The focus stays on the arrow just used, or moves to the other when this one has nowhere left to go. */
      (main.querySelector(`[data-step="${n}"]:not([disabled])`) || main.querySelector(".ss-cal-go:not([disabled])"))?.focus();
    });
    b.append(icon(mark));
    b.dataset.step = n;
    b.disabled = off;
    b.setAttribute("aria-label", word);
    return b;
  };
  const h2 = el("h2", null, M.monthName(month));
  h2.setAttribute("aria-live", "polite");
  head.append(step(-1, "The month before", "back", month <= first), h2, step(1, "The month after", "go", month >= last));
  const table = el("table", "ss-cal-t"), tr = el("tr");
  table.setAttribute("aria-label", `Days skated in ${M.monthName(month)}`);
  for (const d of ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]) {
    const th = el("th", null, d[0]);
    th.scope = "col";
    th.setAttribute("aria-label", d);
    tr.append(th);
  }
  const thead = el("thead"), tbody = el("tbody");
  thead.append(tr);
  for (const week of cal.weeks) {
    const line = el("tr");
    for (const c of week) {
      const td = el("td");
      if (c) {
        const x = c.id === null ? el("span", "ss-cal-d", String(c.n)) : link(String(c.n), "ss-cal-d is-skated", `#s=${encodeURIComponent(c.id)}`);
        if (c.today) {
          x.classList.add("is-today");
          x.setAttribute("aria-current", "date");
        }
        if (c.id !== null) x.setAttribute("aria-label", `${M.titleDay(c.day, now)}: ${M.hm(c.minutes)} on the ice`);
        td.append(x);
      }
      line.append(td);
    }
    tbody.append(line);
  }
  table.append(thead, tbody);
  card.append(head, table);
  main.replaceChildren(el("p", "note ss-says", says), card);
}

/* ---------- 4. your ice time ---------- */

function drawStats() {
  main.classList.remove("is-cols");
  const st = M.iceStats(log.sessions, today(), { pairName });
  const out = [], sums = el("div", "ss-nums2");
  for (const [n, t] of [[String(st.count), st.count === 1 ? "session" : "sessions"], [st.usual ? M.brief(st.usual) : "–", "is usual"]]) {
    const x = el("span");
    x.append(el("b", null, n), ` ${t}`);
    sums.append(x);
  }
  const since = st.since ? `since ${M.shortDate(st.since)}${st.since.slice(0, 4) === today().slice(0, 4) ? "" : ` ${st.since.slice(0, 4)}`}` : "on the ice";
  header("stats", "Your ice time", big([M.hours(st.total), since]), sums);
  if (!st.count) {
    out.push(el("p", "note", "Your ice time shows here after your first session."));
    main.replaceChildren(...out);
    return;
  }

  /* Hours a week, the last 12, this week solid with its number; every week's number in the list under it. */
  const wk = section(null, "Hours a week", "last 12 weeks");
  wk.classList.add("ss-chart");
  const top = M.chartTop(st.week);
  const chart = svg("svg", { viewBox: "0 0 330 150", role: "img", "aria-label": `Hours on the ice each week, last 12 weeks. This week: ${M.hm(st.week.at(-1).minutes)}.` });
  const y = (min) => 130 - (110 * min) / (top * 60);
  const grid = svg("g", { class: "ss-grid" });
  const labels = svg("g", { class: "ss-axis" });
  for (const h of [top, (top * 2) / 3, top / 3].map((v) => Math.round(v))) {
    grid.append(svg("line", { x1: 22, y1: y(h * 60), x2: 330, y2: y(h * 60) }));
    const t = svg("text", { x: 0, y: y(h * 60) + 4 });
    t.textContent = `${h}h`;
    labels.append(t);
  }
  chart.append(grid, svg("line", { x1: 22, y1: 130, x2: 330, y2: 130, class: "ss-base" }), labels);
  const bars = svg("g", { class: "ss-cols" });
  st.week.forEach((w, i) => {
    const h = Math.max(w.minutes ? 2 : 0, 130 - y(w.minutes));
    const rect = svg("rect", { x: 28 + i * 25, y: 130 - h, width: 18, height: h, rx: 4, class: i === st.week.length - 1 ? "on" : "" });
    const t = svg("title");
    t.textContent = `Week of ${M.shortDate(w.start)}: ${M.hm(w.minutes)}`;
    rect.append(t);
    bars.append(rect);
  });
  chart.append(bars);
  const last = st.week.at(-1);
  const lbl = svg("text", { x: 324, y: Math.max(14, y(last.minutes) - 6), "text-anchor": "end", class: "ss-val" });
  lbl.textContent = M.hm(last.minutes);
  chart.append(lbl);
  const ax = svg("g", { class: "ss-axis", "text-anchor": "middle" });
  for (const [x, text, anchor] of [[37, M.shortDate(st.week[0].start), "middle"], [187, M.shortDate(st.week[6].start), "middle"], [324, "This week", "end"]]) {
    const t = svg("text", { x, y: 146, "text-anchor": anchor });
    t.textContent = text;
    ax.append(t);
  }
  chart.append(ax);
  wk.append(chart);
  const nums = el("details", "ss-nums");
  nums.append(el("summary", null, "Every week's hours"));
  const ul = el("ul", "ss-numlist");
  for (const w of [...st.week].reverse()) {
    const li = el("li");
    li.append(el("span", null, `Week of ${M.shortDate(w.start)}`), el("b", null, M.hm(w.minutes)));
    ul.append(li);
  }
  nums.append(ul);
  wk.append(nums);
  out.push(wk);

  out.push(hbars("By rink", st.byRink, (n) => colors.get(n)), hbars("By skates", st.bySkates, () => null));

  /* How long a session usually lasts: six groups, the usual ones solid, each with its count. */
  const len = section(null, "Session length", st.usualWords);
  const most = Math.max(1, ...st.lengths.map((g) => g.count));
  const row = el("div", "ss-len");
  row.setAttribute("role", "list");
  for (const g of st.lengths) {
    const col = el("div");
    col.setAttribute("role", "listitem");
    col.setAttribute("aria-label", `${g.label}: ${M.countWords(g.count, "session")}`);
    const i = el("i", g.usual ? "on" : "");
    i.style.setProperty("--h", `${Math.max(g.count ? 5 : 2, Math.round((58 * g.count) / most))}px`);
    col.append(el("span", "ss-len-n", String(g.count)), i, el("small", null, g.label));
    row.append(col);
  }
  len.append(row);
  out.push(len);
  main.replaceChildren(...out);
  if (!isWide()) return;
  for (const n of out.slice(1)) n.dataset.col = "right";
  columns(main);
}

/* Bars across, each with its name before it and its hours after it. */
function hbars(title, list, colorOf) {
  const c = section(null, title, "hours");
  if (!list.length) c.append(el("p", "note", title === "By rink" ? "No rink chosen on any session yet." : "No skates chosen on any session yet."));
  const most = Math.max(1, ...list.map((x) => x.minutes));
  const box = el("div");
  for (const x of list.slice(0, 8)) {
    const r = el("div", "ss-hb");
    const color = colorOf(x.name);
    if (color) r.style.setProperty("--c", color);
    const n = el("span", "ss-n");
    if (color) n.append(dot(color));
    n.append(x.name);
    const bar = el("span", "ss-bar");
    bar.setAttribute("aria-hidden", "true");
    const fill = el("i");
    fill.style.setProperty("--w", `${Math.max(2, Math.round((100 * x.minutes) / most))}%`);
    bar.append(fill);
    r.append(n, bar, el("span", "ss-v", M.hours(x.minutes)));
    box.append(r);
  }
  c.append(box);
  return c;
}

/* ---------- the page ---------- */

function draw() {
  main.classList.remove("is-cols");
  load();
  const h = location.hash;
  if (h === "#stats") return drawStats();
  if (h === "#days") return drawDays();
  const rep = /^#report=(\d{4}-\d{2}-\d{2})$/.exec(h);
  if (rep && !Number.isNaN(Date.parse(`${rep[1]}T12:00:00Z`)) && rep[1] <= today()) return drawWeekReport(rep[1]);
  if (M.PERIODS.some(([v]) => h === `#${v}`)) state.period = h.slice(1);
  const m = /^#s=(.+)$/.exec(h);
  if (m) {
    let id = "";
    try {
      id = decodeURIComponent(m[1]);
    } catch {}
    const s = log.sessions.find((x) => x.id === id);
    if (s) return drawOne(s);
    history.replaceState(null, "", location.pathname);
  }
  state.more = false;
  drawList();
}

/* Drawn again with nobody tapping: the place on the page stays, and so does the focus. */
function redraw() {
  const y = scrollY, at = document.activeElement, inside = at && (main.contains(at) || $("ss-hero").contains(at));
  const same = (x) => x.textContent === at.textContent && x.getAttribute("href") === at.getAttribute("href");
  const unfolded = main.querySelector("details")?.open;
  draw();
  if (unfolded && main.querySelector("details")) main.querySelector("details").open = true;
  if (inside) [...document.querySelectorAll("#ss-hero button, #main a, #main button")].find(same)?.focus({ preventScroll: true });
  scrollTo(0, y);
}
/* Left open overnight, last week was still "This week" (the sweep, 2026-12-25). Not under an open sheet: what's typed in
   Edit stays. */
onNewDay(() => (document.querySelector("dialog[open]") ? false : redraw()));

addEventListener("hashchange", (e) => {
  const one = (u) => /#s=/.test(u || "");
  state.opened = one(e.newURL) && !one(e.oldURL);
  state.more = false;
  draw();
  scrollTo(0, 0);
  /* A session opened or closed: the focus goes to the page's title, so a screen reader reads where it is. */
  const title = $("ss-title");
  title.tabIndex = -1;
  title.focus({ preventScroll: true });
});
/* Changed in another tab, or brought down from the account: the page follows. */
addEventListener("storage", (e) => {
  if (e.key === null || SHOWN.includes(e.key)) draw();
});
/* Back can show the page as it was left, and not every browser says what changed in between: anything that did is read
   and drawn again (sweep 3, 2026-12-23). */
const readPages = () => (globalThis.indexedDB ? journalStore.all().then((p) => (state.pages = p)) : Promise.resolve());
addEventListener("pageshow", (e) => {
  if (!e.persisted) return;
  const now = shownNow(), pages = JSON.stringify(state.pages);
  if (now.some((t, i) => t !== drawn[i])) draw();
  readPages().then(() => JSON.stringify(state.pages) !== pages && draw()).catch(() => {});
});

draw();
/* The skill names and the journal pages arrive a moment later. */
Promise.allSettled([
  loadSkills().then((k) => (state.skills = k)),
  readPages(),
]).then(draw);
import("./account/auto.js").then((m) => {
  m.autoSync({ onChanged: () => (draw(), askWeek()) });
  return askWeek();
}).catch(() => {});
/* Your own weekly goal, when you've set one, and this week as the account counts it. False when it can't be asked now. */
async function askWeek() {
  const p = await (await import("./account/auto.js")).myProgress();
  if (!p || p.error) return false;
  if (!p.goal) return;
  const was = JSON.stringify([state.goal, state.week]);
  state.goal = p.goal;
  state.week = p.week || null;
  if (JSON.stringify([state.goal, state.week]) !== was && $("ss-hero").dataset.view === "list") redraw();
}
/* The account's week begins at midnight Pacific time. */
onNewDay(askWeek, () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }));
