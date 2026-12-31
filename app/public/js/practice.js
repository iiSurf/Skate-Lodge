/* The practice log page: tonight's plan before skating, the log after, your skills, and the spreadsheet download. Everything
   is kept in this browser (localStorage) and cleaned every time it is read (practice/log.js). Nothing is sent anywhere. */

import { cheerFor } from "./practice/cheer.js";
import { cleanLog, emptyLog, OUTCOMES, OUTCOME_NAMES, STAR_NAMES, targetMet, targetText, sessionFromPlan, keepFilled, draftDate, nextDraftDate, skillStats, landedPercent, totalTries, toCSV, MAX_SESSIONS, FIRST_DAY } from "./practice/log.js";
import { loadSkills } from "./practice/skills.js";
import { starRow } from "./practice/stars.js";
import { fillPlaces, chosenPlace, placeIn, showPlace, rememberPlace, lastPlace } from "./place.js";
import { celebrate } from "./celebrate/celebrate.js";
import { buildUp, stampsFor, sinceLine, firstsIn, jumpForSkill } from "./celebrate/stamps.js";
import { listJumpHeads, keepStorage } from "./jump/history.js";
import { autoSync, syncSoon, forgetPlan, deleteRemoteAll, inAccount, myProgress, setWeeklyGoal, myName, canReport, reportSession, gameCall } from "./account/auto.js";
import { showKissAndCry } from "./game/kisscry.js";
import { readSkates, settleSkates, withPair, afterAsked } from "./skates/store.js";
import { sessionNumbers, levelFrom } from "./game/xp.js";
import { stamp, later } from "./account/stamps.js";
import { mountPunch, offerPunch } from "./practice/punchcard.js";
import { cardHref } from "./skill/link.js";
import { skillPic, nameOf } from "./home/tiles.js";
import { tonight } from "./practice/tonight.js";
import { planLine, noPlan, skillLine, lastLine } from "./practice/list.js";
import { levelPicker } from "./practice/picker.js";
import { fmtTime } from "./ice.js";
import { turnIn } from "./frame/turn.js";
import { todayIn, minutesIn } from "./schedule.js";
import { shownToMe } from "./coachclip/shown.js";
import { isWide, WIDE } from "./frame/side.js";
import { readFirstDay, writeFirstDay } from "./firstday/model.js";
import { onNewDay, weekKey } from "./util.js";
import { ACHES_KEY, SPOTS, SIDES, cleanAches, addAche, removeAche, toggleRest, repeated, repeatWords, acheWords, weekLine, restChoices, achesCSV, addDays } from "./practice/aches.js";
import { askFirst } from "./frame/ask.js";

const KEY = "skatelodge.practice.v1", DRAFT = "skatelodge.practice.v1.draft";
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const button = (text, cls, onClick, label) => {
  const b = el("button", cls, text);
  b.type = "button";
  if (label) b.setAttribute("aria-label", label);
  b.addEventListener("click", onClick);
  return b;
};
/* Drawing a list again drops the focus to the top of the page, where VoiceOver starts reading again (the screen-reader
   pass, 2026-12-13). Controls drawn again carry data-focus, and the one that had the focus gets it back; focusNext names
   another when that one is gone or can't be pressed. say() tells a screen reader what a tap changed, once. */
let focusNext = null;
const tag = (b, key) => ((b.dataset.focus = key), b);
function keepFocus(draw) {
  const key = focusNext || document.activeElement?.dataset?.focus;
  focusNext = null;
  draw();
  if (!key) return;
  const b = [...document.querySelectorAll("[data-focus]")].find((x) => x.dataset.focus === key);
  if (b && !b.disabled && !b.closest("[hidden]")) b.focus({ preventScroll: true });
}
const say = (text) => {
  const s = document.getElementById("pr-say");
  if (s) s.textContent = text;
};
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/* ---------- storage ---------- */

function read(key) {
  try {
    const text = localStorage.getItem(key);
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}
/* The log's text in storage as this page last read or wrote it, so a change made by another tab can be told apart. */
let known = null;
/* And tonight's draft, the same way. */
let knownDraft = null;
const draftText = () => {
  try {
    return localStorage.getItem(DRAFT);
  } catch {
    return knownDraft;
  }
};
function load() {
  let raw = null;
  try {
    const text = localStorage.getItem(KEY);
    known = text;
    if (text) raw = JSON.parse(text);
  } catch {
    /* A damaged store is kept aside, not lost, and the log starts fresh. */
    try {
      localStorage.setItem(KEY + ".damaged", localStorage.getItem(KEY));
    } catch {}
  }
  return cleanLog(raw);
}
let storageOk = true;
function save() {
  const plan = log.plan, sessions = log.sessions;
  try {
    takeOthers();
    const text = JSON.stringify(log);
    localStorage.setItem(KEY, text);
    if (text !== known || log.sessions !== sessions) setTimeout(wideWeek);
    known = text;
    const half = JSON.stringify(draft);
    localStorage.setItem(DRAFT, half);
    knownDraft = half;
    storageOk = true;
  } catch {
    storageOk = false;
  }
  /* Another plan came in: shown at once, so no row on screen is of the one before. */
  if (log.plan !== plan) showPlan();
}

/* Practice open in two tabs: each kept its own copy of the log and wrote it over the other's on every tap, so one tap
   in the older tab wiped a session saved in the newer one. Before writing, what was saved, changed or deleted elsewhere
   since this page last read the log is taken in (bug hunt, 2026-12-04). The other tab is also told at once, by the
   "storage" event below. A sync on this same page tells no one until it ends, and a tap meanwhile put the old plan back
   over the one it had just brought down (sweep 3, 2026-12-23): only what this page changed itself is kept as it is here. */
function takeOthers() {
  let theirs, was, text;
  try {
    text = localStorage.getItem(KEY);
    if (!text || text === known) return;
    theirs = cleanLog(JSON.parse(text));
    was = cleanLog(JSON.parse(known || "null"));
  } catch {
    return;
  }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), byId = (list) => new Map(list.map((s) => [s.id, s]));
  const before = byId(was.sessions), here = byId(log.sessions), there = byId(theirs.sessions);
  const mine = log.sessions.filter((s) => {
    const other = there.get(s.id);
    if (before.has(s.id) && same(s, before.get(s.id))) return false;
    return !other || s.savedAt >= other.savedAt;
  });
  const kept = new Set(mine.map((s) => s.id));
  const others = theirs.sessions.filter((s) => !kept.has(s.id) && (here.has(s.id) || !before.has(s.id)));
  /* This page's sessions first, so tonight's is never the one left out of a log that came in full. */
  log = { ...cleanLog({ ...log, sessions: [...mine, ...others] }), plan: same(log.plan, was.plan) && !same(log.plan, theirs.plan) ? theirs.plan : log.plan };
  known = text;
}

const showPlan = () => keepFocus(() => (renderPlan(), renderAdder()));
/* Changes tonight's plan as it is now, not as this page last drew it: a sync may have brought another one down since.
   work(items, k) gets the plan's skills and where this row's skill is; a skill no longer in the plan is left alone, and
   the new plan is shown. */
function onPlan(skillId, work) {
  const drawn = log.plan;
  takeOthers();
  const k = log.plan.items.findIndex((x) => x.skillId === skillId);
  if (k < 0) changed();
  else {
    work(log.plan.items, k);
    if (log.plan !== drawn) showPlan();
  }
}

let log = load(), skills = null, draft = null;
/* The videos their coaches filmed for them (coachclip/shown.js). */
let coachShows = [];
const skill = (id) => skills?.skills.get(id);
const isJump = (id) => skill(id)?.cat === "jumps";

/* A draft that is already a saved session (saved in another tab) is done: a new one starts, as after a save
   (bug hunt, 2026-12-04). Except a session New ice session saved (the owner, 2026-12-09): Log today carries on with it,
   so what you practiced is added to it and its minutes are never counted twice. Only on its day or the day after. And a
   timed draft whose session isn't in the log is one deleted on the Sessions page: it goes too, or saving would bring it
   back on its old day (sweep 3, 2026-12-23). */
const yesterday = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const timedDraft = (d) => Boolean(d?.timed) && d.date >= yesterday() && log.sessions.some((s) => s.id === d.id && s.timed);
const notSaved = (d) => (d && (d.timed || log.sessions.some((s) => s.id === d.id)) && !timedDraft(d) ? null : d);

/* Tonight's draft log follows the plan: lines for skills still in it are kept, new ones are added, removed ones go. */
function syncDraft() {
  draft = notSaved(draft);
  const onPhone = draft ? null : read(DRAFT);
  if (!draft) knownDraft = draftText();
  const stored = draft || notSaved(cleanLog({ schema: 1, sessions: [onPhone] }).sessions[0]);
  if (stored && onPhone?.minutesHere === true) stored.minutesHere = true; // before its day is chosen: minutes alone keep last night's
  const fresh = sessionFromPlan(log.plan, isJump, { id: stored?.id || uid(), date: stored?.timed ? stored.date : nextDraftDate(draft, stored, today()) });
  if (stored) {
    if (onPhone?.rinkHere === true) stored.rinkHere = true;
    if (stored.minutesHere) fresh.minutesHere = true; // changed in Log today, not filled in from the plan
    fresh.minutes = stored.minutes;
    fresh.note = stored.note;
    fresh.skates = stored.skates;
    fresh.timed = stored.timed;
    /* A timed session's start and end come along, so saving it again here keeps them. */
    if (stored.startedAt) Object.assign(fresh, { startedAt: stored.startedAt, endedAt: stored.endedAt });
    /* A timed session changed on the Sessions page after this draft last changed: the log is newer, so its minutes, note
       and pair carry on here, and saving again doesn't undo the change (sweep, 2026-12-13). The draft's savedAt moves
       on each change made here, so a change made here after that one still wins. */
    const twin = stored.timed && log.sessions.find((s) => s.id === stored.id && s.timed);
    const newer = twin && twin.savedAt >= (stored.savedAt || "");
    /* Its rink is the session's own too, never the last one used (sweep 2, 2026-12-22). rinkHere: chosen in
       Log today, so "Not at a rink" counts as a choice. */
    if (stored.timed) Object.assign(fresh, newer ? { rink: twin.rink } : stored.rinkHere ? { rink: stored.rink, rinkHere: true } : { rink: stored.rink || twin?.rink || null });
    if (newer) Object.assign(fresh, { minutes: twin.minutes, note: twin.note, skates: twin.skates, savedAt: twin.savedAt });
    else if (stored.savedAt) fresh.savedAt = stored.savedAt;
    fresh.entries = fresh.entries.map((e) => {
      const old = stored.entries.find((o) => o.skillId === e.skillId);
      /* Without the skill lists a line can't tell whether it is a jump, so it keeps the tries it had rather than lose
         tonight's (bug hunt, 2026-12-04). */
      const tries = skills ? (e.tries ? old?.tries || e.tries : null) : old?.tries ?? null;
      return old ? { ...old, target: e.target, tries } : e;
    });
    /* A skill practiced in a timed session stays in it when it has left the plan since: saving the log again wiped its
       tries and stars (sweep 4, 2026-12-25). */
    if (stored.timed) {
      const here = new Set(fresh.entries.map((e) => e.skillId));
      for (const e of [...stored.entries, ...(twin?.entries || [])]) {
        if (here.has(e.skillId)) continue;
        here.add(e.skillId); // the draft's own line first, even emptied: a count set back to 0 stays 0
        if (!(e.stars > 0 || totalTries(e.tries) > 0 || e.note?.trim())) continue;
        fresh.entries.push({ ...e, tries: e.tries && { ...e.tries } });
      }
    }
  }
  draft = fresh;
}

/* ---------- tonight's plan ---------- */

/* Edit: the order, the targets and Remove. Otherwise the plan is a list of pictures (practice/list.js). */
let editing = false;
function renderPlan() {
  $("booked").value = String(log.plan.bookedMin);
  const list = $("plan-list"), n = log.plan.items.length;
  if (!n) editing = false;
  $("h-plan").textContent = n ? `${n} ${n === 1 ? "skill" : "skills"}` : "Tonight";
  $("plan-edit").hidden = !n;
  $("plan-edit").textContent = editing ? "Done" : "Edit";
  $("plan-edit").setAttribute("aria-pressed", String(editing));
  $("plan-more").hidden = !editing;
  renderLast();
  if (!n) {
    const none = noPlan(() => showView("skills", true));
    list.replaceChildren(none.box);
    pictures([none]);
    return pickBeside(view === "skills" ? besideOf : null);
  }
  if (!editing) {
    const lines = tonight(log.plan, log.sessions, draft, today()).map((x, i) => {
      const line = planLine(x, i, { s: skill(x.skillId), item: log.plan.items[i], coach: coachShows.find((v) => v.skill === x.skillId)?.coach });
      line.row.addEventListener("click", (e) => besideClick(e, x.skillId));
      return line;
    });
    list.replaceChildren(...lines.map((l) => l.row));
    pictures(lines);
    return pickBeside(besideOf && (view === "skills" || log.plan.items.some((it) => it.skillId === besideOf)) ? besideOf : log.plan.items[0].skillId);
  }
  list.replaceChildren(...log.plan.items.map((it) => {
    const s = skill(it.skillId), row = el("article", "planrow");
    const head = el("div", "planrow-head");
    const name = el("div", "stack0");
    name.append(el("strong", null, s ? s.name : it.skillId), el("span", "note", s ? s.level : "Not in the skill lists"));
    /* The coach's cues, added from their note on a clip (coachclip/send.js). */
    for (const c of it.cues || []) name.append(el("span", "cc-plan-cue", c));
    if (it.cues?.length && it.coach) name.append(el("span", "note", `Cues from ${it.coach}`));
    const moves = el("div", "cluster");
    const what = s ? s.name : it.skillId;
    moves.append(
      tag(button("↑", "btn btn--plain btn--small", () => move(it.skillId, -1), `Move ${what} up`), `plan|${it.skillId}|up`),
      tag(button("↓", "btn btn--plain btn--small", () => move(it.skillId, 1), `Move ${what} down`), `plan|${it.skillId}|down`),
      tag(button("Remove", "btn btn--plain btn--small", () => onPlan(it.skillId, (items, k) => {
        /* The focus goes to the next skill's Remove, or the one before, or Add skills. */
        const near = items[k + 1] || items[k - 1];
        focusNext = near ? `plan|${near.skillId}|remove` : "adder";
        say(`Removed ${what} from tonight's plan.`);
        log.plan.items.splice(k, 1);
        planChanged();
        /* The last one removed clears the plan in the account too, as "Clear" does. */
        if (!log.plan.items.length) forgetPlan();
      }), `Remove ${what}`), `plan|${it.skillId}|remove`),
    );
    head.append(name, moves);
    row.append(head, targetEditor(it));
    return row;
  }));
}
$("plan-edit").addEventListener("click", () => {
  editing = !editing;
  tag($("plan-edit"), "edit");
  keepFocus(renderPlan);
});
$("plan-add").addEventListener("click", () => showView("skills", true));

/* Your skater in the pictures: the clothes this browser remembers (home.js does the same). */
const pictures = (list) => {
  if (globalThis.caches) import("./skill/pictures.js").then((m) => m.yourPictures(list)).catch(() => {});
};
function renderLast() {
  const box = $("last-one"), parts = lastLine(log.sessions, today());
  box.hidden = !parts;
  if (parts) box.replaceChildren(...parts);
}

/* ---------- Tonight, Log, All skills ---------- */

const VIEWS = ["tonight", "log", "skills"];
let view = "tonight";
function showView(v, focus = false) {
  view = VIEWS.includes(v) ? v : "tonight";
  for (const b of document.querySelectorAll(".pr-seg [data-view]")) b.setAttribute("aria-pressed", String(b.dataset.view === view));
  for (const n of document.querySelectorAll(".pr-main [data-in]")) n.hidden = !n.dataset.in.split(" ").includes(view);
  if (document.body) document.body.dataset.view = view;
  if (view !== "log") pickBeside(besideOf);
  if (view === "skills") {
    renderAdder();
    renderSkills();
  }
  if (focus && view === "skills") adding?.focus();
}
for (const b of document.querySelectorAll(".pr-seg [data-view]")) b.addEventListener("click", () => {
  if (b.dataset.view === view) return;
  showView(b.dataset.view);
  turnIn([...document.querySelectorAll(".pr-main [data-in]")]);
});

/* On a computer a skill opens beside the list, on the same page (skill.js's openBeside). Anywhere else, and with a new tab
   asked for, its link does what a link does. */
let besideOf = null;
function besideClick(e, id) {
  if (!isWide() || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  e.preventDefault();
  pickBeside(id);
}
function pickBeside(id) {
  besideOf = id;
  for (const a of document.querySelectorAll(".pr-left [data-skill]")) a.dataset.skill === id ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current");
  $("pane").hidden = !id || !isWide() || view === "log";
  if (!id || !isWide() || view === "log") return;
  $("pane-link").href = cardHref(id);
  import("./skill.js").then((m) => besideOf === id && m.openBeside(id)).catch(() => ($("pane").hidden = true));
}

/* "Tonight, 8:15 pm": the ice picked for today that's still to come, or the day. */
function renderWhen() {
  let next = null;
  /* The rinks' own day and clock, as on Home: a phone set to another time zone missed tonight's ice (2026-12-26). */
  const now = new Date(), day = todayIn("America/Los_Angeles", now), at = minutesIn("America/Los_Angeles", now), hm = `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`;
  try {
    next = JSON.parse(localStorage.getItem("skatelodge.picks.v1") || "[]").map((k) => String(k).split("|")).filter((k) => k[1] === day && k[3] > hm).map((k) => k[2]).sort()[0];
  } catch {}
  /* The next ice Home has already found today, which counts My Ice as well as stars: the two pages said different times
     (2026-12-26). Not when what chose it has been taken off since. */
  try {
    const k = JSON.parse(sessionStorage.getItem("skatelodge.nextice.v1") || "null"), n = k?.next;
    const still = k?.picked && !k.starred || JSON.parse(localStorage.getItem("skatelodge.myice.v1") || "[]").includes(`${n?.rinkId}|${n?.kind}`);
    if (n?.date === day && n.end > hm && still && !(next < n.start)) next = n.start;
  } catch {}
  $("pr-when").textContent = next ? `${next >= "17:00" ? "Tonight" : "Today"}, ${fmtTime(next).toLowerCase()}` : now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
}

function targetEditor(it) {
  const box = el("div", "cluster target");
  if (isJump(it.skillId)) {
    box.append(el("span", "note", "Target: land"));
    const landed = el("input"), of = el("input");
    for (const [inp, val, label] of [[landed, it.target?.landed, "how many to land"], [of, it.target?.of, "out of how many tries"]]) {
      inp.type = "number";
      inp.min = "0";
      inp.max = "99";
      inp.inputMode = "numeric";
      inp.className = "num";
      inp.value = val ?? "";
      inp.setAttribute("aria-label", label);
    }
    const set = () => {
      const l = Math.round(+landed.value), o = Math.round(+of.value);
      onPlan(it.skillId, (items, k) => {
        items[k].target = l > 0 && o >= l && o <= 99 ? { landed: l, of: o } : null;
        planChanged(false);
      });
    };
    landed.addEventListener("change", set);
    of.addEventListener("change", set);
    box.append(landed, el("span", "note", "of"), of);
  } else {
    const stars = starRow(it.target?.stars || 0, (v) => {
      onPlan(it.skillId, (items, k) => {
        items[k].target = v ? { stars: v } : null;
        planChanged(false);
      });
    }, "Target rating", true);
    box.append(el("span", "note", "Target:"), stars);
  }
  return box;
}

function move(skillId, by) {
  onPlan(skillId, (items, k) => {
    const j = k + by;
    if (j < 0 || j >= items.length) return;
    [items[k], items[j]] = [items[j], items[k]];
    say(`${skill(items[j].skillId)?.name || items[j].skillId}: ${j + 1} of ${items.length}.`);
    planChanged();
  });
}

$("booked").addEventListener("change", () => {
  const min = +$("booked").value;
  takeOthers();
  log.plan.bookedMin = min;
  if (draft && !draft.timed) Object.assign(draft, { minutes: log.plan.bookedMin, minutesHere: false }); // a timed session's minutes are the clock's (sweep 4, 2026-12-25)
  planChanged();
});

let adding = null; // the program and the level shown (practice/picker.js)
const tookOff = new Map(); // taken off here by mistake and put back, a line keeps its target and its coach's words
function fillLevels() {
  /* The level last picked here or in the first-day setup, remembered for next time (firstday/model.js); Pre-Free Skate
     until one is. */
  const kept = readFirstDay().level;
  const start = skills.levels.find((l) => l.key === kept) || skills.levels.find((l) => l.name === "Pre-Free Skate");
  adding = levelPicker(skills.levels, start?.key, (level) => {
    renderAdder();
    writeFirstDay({ level: level.key });
  });
  $("add-level").replaceChildren(adding.box);
  renderAdder();
}

function renderAdder() {
  /* The skill lists didn't load: the page says so in place of the adder, and everything else still works. This ran
     anyway and stopped the page, so no sessions were listed and Save said nothing (bug hunt, 2026-12-04). */
  if (!skills) return;
  const level = adding?.level();
  const box = $("add-list");
  if (!level) return box.replaceChildren();
  const stats = new Map(skillStats(log.sessions).map((st) => [st.skillId, st]));
  const lines = level.skillIds.map((id, i) => {
    const s = skill(id), planned = log.plan.items.some((it) => it.skillId === id);
    const line = skillLine(s, i, { said: stats.has(id) ? statWords(stats.get(id), true) : "", planned, focus: `add|${id}`, onAdd: () => {
      takeOthers();
      /* What this button showed when it was pressed is what it changes: another tab may have changed the plan since. */
      const at = log.plan.items.findIndex((it) => it.skillId === id);
      focusNext = `add|${id}`;
      if (planned ? at < 0 : at >= 0 || log.plan.items.length >= 30) {
        if (!planned && at < 0) say("Tonight's plan holds 30 skills.");
        return changed();
      }
      if (planned) tookOff.set(id, log.plan.items.splice(at, 1)[0]);
      else log.plan.items.push(tookOff.get(id) || { skillId: id, target: null });
      say(planned ? `Took ${s.name} off tonight's plan.` : `Added ${s.name} to tonight's plan.`);
      planChanged();
      if (!log.plan.items.length) forgetPlan();
    } });
    line.row.children[0].addEventListener("click", (e) => besideClick(e, id));
    return line;
  });
  box.replaceChildren(...lines.map((l) => l.row));
  if (view === "skills") pictures(lines);
}

$("plan-clear").addEventListener("click", async () => {
  if (!log.plan.items.length || !(await askFirst($("plan-clear"), "Clear tonight's plan?", null, "Clear it"))) return;
  log.plan.items = [];
  changed();
  stamp("plan");
  /* Cleared in the account too, or the next sync would bring it back (waiting.js). */
  forgetPlan();
});

/* The printed plan holds skills and targets only: never a rink, a session or a time (ROADMAP.md, Decided). */
$("plan-print").addEventListener("click", () => {
  const sheet = $("print-sheet");
  sheet.replaceChildren(el("h2", null, "Practice plan"));
  const ol = el("ol");
  for (const it of log.plan.items) {
    const s = skill(it.skillId);
    ol.append(el("li", null, `${s ? s.name : it.skillId}${s ? ` (${s.level})` : ""}${it.target ? `: ${targetText(it.target)}` : ""}`));
  }
  sheet.append(ol);
  window.print();
});

/* ---------- after skating ---------- */

/* The timed session's rink as the box last showed it: drawn again only when it changed elsewhere, so "Another rink…" with
   its name half typed stays as it is. */
let rinkShown = null;
const rinkKey = () => JSON.stringify([draft.id, draft.rink]);

function renderLog() {
  $("log-date").value = draft.date;
  $("log-minutes").value = String(draft.minutes);
  if (!draft.timed) rinkShown = null;
  else if (rinkShown !== rinkKey()) {
    showPlace($("log-rink"), $("log-rink-other"), draft.rink);
    rinkShown = rinkKey();
  }
  $("log-note").value = draft.note;
  const list = $("log-list");
  $("log-timed").hidden = !draft.timed;
  $("log-date").disabled = draft.timed;
  if (!draft.entries.length) {
    list.replaceChildren(el("p", "note", "No skills in tonight's plan. You can still save your minutes or a note."));
    return;
  }
  const fresh = [];
  list.replaceChildren(...draft.entries.map((e, i) => {
    const s = skill(e.skillId), row = el("article", "lk-card logrow");
    const what = s ? s.name : e.skillId, head = el("div", "log-top"), words = el("div", "lk-words"), said = summary(e);
    /* The picture is kept between taps, so a count going up never makes it blink. */
    if (!logPics.has(e.skillId)) fresh.push(logPics.set(e.skillId, skillPic(e.skillId, i)).get(e.skillId));
    words.append(el("h3", null, nameOf(s, e.skillId)));
    if (said) words.append(el("small", null, said));
    head.append(logPics.get(e.skillId).pic, words);
    if (targetMet(e)) head.append(el("span", "lk-end is-done", "Done"));
    row.append(head);
    if (e.tries) {
      const grid = el("div", "tries");
      for (const k of OUTCOMES) {
        const line = el("div", "tryline");
        const count = el("output", "count", String(e.tries[k]));
        line.append(el("span", null, OUTCOME_NAMES[k]),
          tag(button("−", "log-step", () => { e.tries[k] = Math.max(0, e.tries[k] - 1); stepped(`${OUTCOME_NAMES[k]}: ${e.tries[k]}`); }, `One fewer ${OUTCOME_NAMES[k].toLowerCase()}, ${what}`), `log|${e.skillId}|${k}|-`),
          count,
          tag(button("+", "log-step is-add", () => { e.tries[k] = Math.min(999, e.tries[k] + 1); stepped(`${OUTCOME_NAMES[k]}: ${e.tries[k]}`); }, `One more ${OUTCOME_NAMES[k].toLowerCase()}, ${what}`), `log|${e.skillId}|${k}|+`));
        grid.append(line);
      }
      row.append(grid);
    } else {
      const stars = starRow(e.stars, (v) => { e.stars = v; stepped(); }, `How ${what} went`);
      stars.querySelectorAll("button").forEach((b, i) => tag(b, `log|${e.skillId}|star|${i}`));
      row.append(stars);
    }
    const note = el("input");
    note.type = "text";
    note.maxLength = 500;
    note.placeholder = "Note";
    note.setAttribute("aria-label", `Note on ${s ? s.name : "this skill"}`);
    note.value = e.note;
    note.className = "lognote";
    note.addEventListener("input", () => { e.note = note.value; save(); });
    row.append(note);
    return row;
  }));
  if (fresh.length) pictures(fresh);
}
const logPics = new Map();

/* "4 of 6 landed · Target: land 6 of 10": what's in, then the target until it's met. */
function summary(e) {
  const parts = [];
  if (e.tries) {
    const total = totalTries(e.tries);
    if (total) parts.push(`${e.tries.landed} of ${total} landed`);
  } else if (e.stars) parts.push(STAR_NAMES[e.stars]);
  if (e.target && !targetMet(e)) parts.push(`Target: ${targetText(e.target)}`);
  return parts.join(" · ");
}

function stepped(said) {
  $("log-cheer").hidden = true;
  save();
  keepFocus(renderLog);
  if (!editing) renderPlan();
  if (said) say(said);
}

/* Each change stamps the draft, so it is known to be newer than a change made on the Sessions page before it. */
const touched = () => {
  /* Already later than the session it changes, and ahead of a slow clock: every letter typed needn't push it further. */
  const at = draft.savedAt || "", twin = log.sessions.find((s) => s.id === draft.id)?.savedAt || "";
  if (at <= twin || Date.parse(at) <= Date.now()) draft.savedAt = later(draft.savedAt);
};
/* The draft whose day the skater picked here: that day stays (newDay). */
let dayPicked = null;
$("log-date").addEventListener("change", () => { if (/^\d{4}-\d{2}-\d{2}$/.test($("log-date").value)) { draft.date = $("log-date").value; dayPicked = draft.id; } touched(); save(); });
const typedMinutes = () => Math.max(0, Math.min(600, Math.round(+$("log-minutes").value) || 0));
/* As it's typed too: the planned number typed again tells no "change", and a redraw in between put the plan's hour back. */
$("log-minutes").addEventListener("input", () => { if ($("log-minutes").value !== "") Object.assign(draft, { minutes: typedMinutes(), minutesHere: true }); });
$("log-minutes").addEventListener("change", () => { draft.minutes = typedMinutes(); draft.minutesHere = true; touched(); save(); });
$("log-note").addEventListener("input", () => { draft.note = $("log-note").value.slice(0, 1000); touched(); save(); });

/* One save per tap: a quick second tap, while the first waited on Jump Lab's store, opened a second kiss and cry and sent
   the report twice (bug hunt, 2026-12-04). From the end of that wait to the kiss and cry opening, nothing waits. */
let saving = false;
/* A timed session deleted on another device while its log is open here isn't brought back by saving it. */
function deletedElsewhere() {
  const drawn = log.plan;
  takeOthers();
  if (log.plan !== drawn) showPlan();
  if (!draft.timed || log.sessions.some((s) => s.id === draft.id)) return false;
  changed();
  $("log-msg").textContent = "This session was deleted on another page or device, so it wasn't saved.";
  return true;
}
$("log-save").addEventListener("click", async () => {
  if (saving || deletedElsewhere()) return;
  if (draft.date > today()) return ($("log-msg").textContent = "The date is in the future.");
  /* The account keeps sessions from 2 January 2000 on; one dated earlier was kept here and stopped every sync after it
     (bug hunt, 2026-12-04). */
  if (draft.date < FIRST_DAY) return ($("log-msg").textContent = "The date is before 2000. Check the year.");
  /* A full log said "Saved." and then dropped tonight's session. Nothing is deleted to make room: the skater chooses
     (bug hunt, 2026-12-04). */
  const again = draft.timed && log.sessions.some((s) => s.id === draft.id);
  if (!again && log.sessions.length >= MAX_SESSIONS) return ($("log-msg").textContent = `Your log is full: it keeps ${MAX_SESSIONS.toLocaleString("en-US")} sessions. Delete an old session to make room for this one.`);
  /* Saved again: always later than the copy it changes, whatever this device's clock says (account/stamps.js). */
  const savedAt = later([draft.savedAt, again && log.sessions.find((s) => s.id === draft.id)?.savedAt].filter(Boolean).sort().at(-1));
  /* The pair you skate in, unless the session already says (a timed one keeps the pair chosen at End session). */
  const was = again && log.sessions.find((s) => s.id === draft.id);
  const session = withPair(keepFilled({ ...draft, savedAt, ...(was ? { firstSaved: was.firstSaved || was.savedAt } : {}), rink: draft.timed ? draft.rink : chosenPlace($("log-rink"), $("log-rink-other")) }), readSkates());
  if (draft.timed) rememberPlace(session.rink);
  /* A night with only its minutes or a note is a session too (2026-12-27). The minutes fill themselves in from the plan, so on their
     own they count only once they've been changed: one tap on Save never keeps an hour nobody skated. */
  const own = session.note.trim() || (session.minutes > 0 && draft.minutesHere === true);
  if (!session.entries.length && !again && !own) return ($("log-msg").textContent = "Log a skill, change the minutes or write a note first.");
  saving = true;
  let jumps = [];
  try {
    jumps = await listJumpHeads();
  } catch {}
  saving = false;
  if (deletedElsewhere()) return;
  const others = log.sessions.filter((s) => s.id !== session.id);
  const firsts = firstsIn(session, others, jumps);
  const cheer = cheerFor(session, others, firsts);
  /* A timed session saved again replaces itself. */
  log = cleanLog({ ...log, sessions: [...others, session] });
  draft = null;
  try {
    localStorage.removeItem(DRAFT);
  } catch {}
  syncDraft();
  changed();
  /* Marked as waiting at once, and sent a moment later: not only when the kiss and cry closes, since a phone pocketed with
     it open may never get there (the separate review, 2026-12-03). */
  const sent = syncSoon({ onChanged: reloadFromStore });
  settleSkates(); // a timed session saved again with fewer minutes
  const met = session.entries.filter((e) => targetMet(e) === true).length, targets = session.entries.filter((e) => targetMet(e) !== null).length;
  const said = storageOk ? `Saved.${targets ? ` Targets met: ${met} of ${targets}.` : ""}` : "This browser isn't saving the log. Are you in a private window?";
  $("log-msg").textContent = said;
  /* A short line of encouragement, taped in under the message (design/journal.html). */
  if (storageOk) {
    $("log-cheer").textContent = cheer.line;
    $("log-cheer").hidden = false;
  }
  /* Anything sore? Two taps, optional, about this session's day (aches.js). A punch card at this rink: one tap to use a
     punch (punchcard.js), never on its own. Not again for a session Home's After skating sheet already asked about. */
  const asked = again && afterAsked(session.id);
  if (storageOk && !asked) askSore(session.date, session.id);
  if (storageOk && !asked) offerPunch($("punch-ask"), session.rink, () => punchCard.reload());
  /* "Saved to your account" once the account has it (the owner, 2026-12-03). */
  sent.then((ok) => {
    if (ok && storageOk && $("log-msg").textContent === said) $("log-msg").textContent = said.replace(/^Saved\./, "Saved to your account.");
  });
  /* The kiss and cry: the session's own numbers at once, then its XP from the database (after it syncs). */
  const day = new Date(session.date + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const numbers = sessionNumbers(session, log.sessions.filter((x) => x.id !== session.id));
  const pbName = numbers.pb ? (skill(numbers.pb.skillId)?.name || numbers.pb.skillId).split(" (")[0] : null;
  /* A session report first (if the skater chose both answers), so its 5 XP are on the scoreboard. */
  const answer = reportAnswer();
  const progress = (async () => {
    if (answer) await reportSession(session.id, answer.busy, answer.ice);
    return myProgress(session.id);
  })();
  const who = myName();
  resetReport();
  await showKissAndCry({ numbers, when: [day, session.rink?.name].filter(Boolean).join(" · "), who, pbName, progress });
  /* Ask the browser not to clear this phone's log when space runs low or the site goes unused (the owner, 2026-12-03). */
  keepStorage();
  showProgress();
  for (const f of firsts) await celebrateFirst(f, session, jumps);
});

/* ---------- the session report: two taps, only when checked in at this rink ---------- */

for (const id of ["rp-busy", "rp-ice"]) {
  $(id).addEventListener("click", (e) => {
    const b = e.target.closest("button[data-v]");
    if (!b) return;
    const on = b.getAttribute("aria-pressed") !== "true";
    for (const x of $(id).querySelectorAll("button")) x.setAttribute("aria-pressed", String(x === b && on));
  });
}
const picked = (id) => $(id).querySelector('button[aria-pressed="true"]')?.dataset.v || null;
function reportAnswer() {
  if ($("report").hidden) return null;
  const busy = picked("rp-busy"), ice = picked("rp-ice");
  return busy && ice ? { busy, ice } : null;
}
function resetReport() {
  for (const b of $("report").querySelectorAll("button")) b.setAttribute("aria-pressed", "false");
  showReport();
}
async function showReport() {
  const v = $("log-rink").value;
  $("report").hidden = !(v && v !== "other" && (await canReport(v)));
}
$("log-rink").addEventListener("change", showReport);
/* A timed session carries its own rink, so a change to it is part of the session, like its minutes. */
const rinkChosen = () => {
  if (!draft?.timed) return;
  Object.assign(draft, { rink: placeIn($("log-rink"), $("log-rink-other")), rinkHere: true });
  rinkShown = rinkKey();
  touched();
  save();
};
$("log-rink").addEventListener("change", rinkChosen);
$("log-rink-other").addEventListener("input", rinkChosen);

/* ---------- off the ice, and this week's two challenges (signed in only) ---------- */

/* The three days, worked out when they are drawn: the list was built once when the page opened, so a page left open past
   midnight still offered yesterday as "Today" (sweep, 2026-12-13). It is drawn again whenever the list is opened, the
   page comes back into view, or the card is saved; a day the skater chose stays chosen while it is still offered. The
   "Today" the page chose itself moves to the new day (the sweep, 2026-12-25). */
function ofDays() {
  const out = [];
  for (let k = 0; k < 3; k++) {
    const d = new Date();
    d.setDate(d.getDate() - k);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    out.push([iso, k === 0 ? "Today" : k === 1 ? "Yesterday" : d.toLocaleDateString(undefined, { weekday: "long" })]);
  }
  return out;
}
let ofPicked = false, ofGone = false; // a day the skater chose; and one that has left the list since, to say so once
function drawOfDays() {
  const sel = $("of-day"), was = sel.value, days = ofDays();
  if (sel.children.length === days.length && days.every(([v], k) => sel.children[k]?.value === v)) return;
  sel.replaceChildren(...days.map(([v, t]) => new Option(t, v)));
  const still = days.some(([v]) => v === was);
  sel.value = ofPicked && still ? was : days[0][0];
  if (!ofPicked || still) return;
  ofPicked = false;
  ofGone = true;
}
drawOfDays();
$("of-day").addEventListener("change", () => {
  ofPicked = true;
  ofGone = false;
});
$("of-day").addEventListener("focus", drawOfDays);
$("of-day").addEventListener("pointerdown", drawOfDays);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  newDay();
  drawOfDays();
});
$("of-kinds").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-k]");
  if (!b) return;
  for (const x of $("of-kinds").querySelectorAll("button")) x.setAttribute("aria-pressed", String(x === b));
  $("of-min").closest("label").hidden = b.dataset.k === "rest";
});
$("of-save").addEventListener("click", async () => {
  const kind = $("of-kinds").querySelector('[aria-pressed="true"]')?.dataset.k || "stretching";
  const minutes = kind === "rest" ? 0 : Math.round(+$("of-min").value) || 0;
  drawOfDays();
  if (ofGone) {
    ofGone = false;
    return ($("of-msg").textContent = "The day has changed since you chose. Check the day, then save again.");
  }
  const day = $("of-day").value;
  $("of-save").disabled = true;
  $("of-msg").textContent = "Saving…";
  const before = ringCount(await myProgress(), day);
  const r = await gameCall("log_off_ice", { p_day: day, p_kind: kind, p_minutes: minutes });
  $("of-save").disabled = false;
  if (!r || r.error || !r.ok) return ($("of-msg").textContent = r?.why || "That couldn't be saved right now. Try again in a minute.");
  ofPicked = false;
  const said = kind === "rest" ? "Rest day saved." : "Saved.";
  $("of-msg").textContent = said;
  showChallenges();
  /* Only one entry a day counts, and a rest day not always, so it says so only when the ring's own count went up (the
     sweep, 2026-12-25). Nothing more when that can't be told. */
  const after = ringCount(await showProgress(), day);
  if (before === null || after === null || $("of-msg").textContent !== said) return;
  if (after > before) $("of-msg").textContent = `${said} It counts toward your goal ring.`;
  else if (kind !== "rest") $("of-msg").textContent = "Saved. One off ice entry a day counts toward your ring.";
});
/* What the ring counts in a day's week: ice sessions and off-ice work. Null when the account's answer doesn't say. */
function ringCount(p, day) {
  const w = [p?.week, p?.last_week].find((x) => x?.start === weekKey(day));
  return w ? (w.sessions || 0) + (w.off_ice || 0) : null;
}

async function showChallenges() {
  const list = await gameCall("my_challenges");
  if (!Array.isArray(list)) return false;
  $("of-challenges").replaceChildren(...list.map((c) => {
    const row = document.createElement("div");
    row.className = "lk-ln of-ch";
    const done = c.days >= c.target;
    const ring = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    ring.setAttribute("viewBox", "0 0 80 80");
    ring.setAttribute("class", "of-ring");
    ring.setAttribute("aria-hidden", "true");
    /* The track's colour and the number's come from game.css, so they suit the look. */
    const arc = (stroke, dash) => {
      const k = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      for (const [a, v] of [["cx", 40], ["cy", 40], ["r", 32], ["fill", "none"], ["stroke-width", 10], ["stroke-linecap", "round"], ["transform", "rotate(-90 40 40)"]]) k.setAttribute(a, v);
      if (stroke) k.setAttribute("stroke", stroke);
      else k.setAttribute("class", "ring-track");
      if (dash) k.setAttribute("stroke-dasharray", dash);
      return k;
    };
    ring.append(arc());
    if (c.days > 0) ring.append(arc(done ? "#1f7a4f" : "#2a7fc1", `${Math.round((Math.min(c.days, c.target) / c.target) * 201)} 201`));
    const t = document.createElementNS("http://www.w3.org/2000/svg", "text");
    for (const [a, v] of [["x", 40], ["y", 47], ["text-anchor", "middle"], ["font-size", 20], ["font-weight", 800]]) t.setAttribute(a, v);
    t.textContent = `${Math.min(c.days, c.target)}/${c.target}`;
    ring.append(t);
    const words = document.createElement("span");
    words.className = "lk-words";
    const b = document.createElement("b");
    b.textContent = c.title;
    const sub = document.createElement("small");
    sub.textContent = done ? `Done · ${c.xp} XP` : `${c.target - c.days} more by Sunday · ${c.xp} XP`;
    words.append(b, sub);
    row.append(ring, words);
    return row;
  }));
}

/* ---------- your level and this week (signed in only) ---------- */

let p_week = "";
/* This week, the last eight weeks and New ice session: a wide window only (practice/wide.js). */
const wideWeek = (p) => {
  if (isWide()) import("./practice/wide.js").then((m) => m.showWide(log.sessions, today(), p)).catch(() => {});
};
wideWeek();
if (typeof matchMedia === "function") matchMedia(WIDE).addEventListener?.("change", () => (wideWeek(), pickBeside(besideOf)));
/* keep: with no answer, the card stays as it is. Resolves to the answer, or true when the card is hidden. */
async function showProgress(keep = false) {
  const p = await myProgress();
  if (keep && (!p || p.error)) return p;
  wideWeek(p);
  if (!p || p.signedIn === false || p.error) return ($("progress").hidden = true);
  const lv = levelFrom(p.total);
  $("lv-level").textContent = String(lv.level);
  $("lv-xp").textContent = `${lv.into} of ${lv.need} XP`;
  $("lv-today").textContent = `${p.today} of ${p.cap} XP today`;
  $("lv-fill").style.setProperty("--w", `${Math.min(100, (lv.into / lv.need) * 100)}%`);
  const w = p.week || { sessions: 0, minutes: 0, xp: 0, goal: p.goal, met: false };
  p_week = w.start || "";
  /* The ring counts ice sessions and off-ice work (as the server does). */
  const count = (w.sessions || 0) + (w.off_ice || 0);
  const done = Math.min(count, p.goal);
  $("lv-ring").setAttribute("stroke-dasharray", `${Math.round((done / p.goal) * 201)} 201`);
  $("lv-ring-text").textContent = `${count}/${p.goal}`;
  $("lv-week-title").textContent = w.met ? "Ring closed" : `${p.goal - done} to go this week`;
  $("lv-streak").textContent = `${p.streak} ${p.streak === 1 ? "week" : "weeks"} in a row · ${p.freezes} ${p.freezes === 1 ? "freeze" : "freezes"} left${w.off_ice ? ` · ${w.off_ice} off the ice` : ""}`;
  $("lv-sessions").textContent = String(w.sessions);
  $("lv-sessions").nextElementSibling.textContent = w.sessions === 1 ? "session" : "sessions";
  $("lv-minutes").textContent = w.minutes >= 60 ? `${Math.floor(w.minutes / 60)}h ${w.minutes % 60}m` : `${w.minutes}m`;
  $("lv-week-xp").textContent = String(w.xp || 0);
  for (const b of $("lv-goal").children) b.setAttribute("aria-pressed", String(b.textContent === String(p.goal)));
  $("progress").hidden = false;
  if ($("office").hidden) {
    $("office").hidden = false;
    showChallenges();
  }
  return p;
}
$("lv-goal").replaceChildren(...[1, 2, 3, 4, 5, 6, 7].map((n) => button(String(n), "lv-n", async () => {
  const r = await setWeeklyGoal(n);
  if (!r?.ok) return ($("lv-last").textContent = "That couldn't be saved right now. Try again in a minute.");
  await showProgress();
  /* A change in a week with sessions starts next week, so it never rewrites this week or a past one. */
  $("lv-last").textContent = r.from_week > (p_week || "") ? `Your goal of ${r.goal} starts next week.` : "";
}, n === 1 ? "1 session a week" : `${n} sessions a week`)));
showProgress();
/* A page left open overnight: the ring, today's XP and the challenges are the new day's (the sweep, 2026-12-25). The account
   counts its days in Pacific time, so this waits for that midnight; with no signal it's asked again in a minute. */
onNewDay(async () => {
  const p = await showProgress(true);
  if (!p || p.error) return false;
  if (p !== true && !$("office").hidden) return showChallenges();
}, () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }));

/* A first in the practice log: a jump's first landed try, or a skill's first "Solid". */
async function celebrateFirst({ kind, entry }, session, jumps) {
  const k = skill(entry.skillId), name = (k ? k.name : entry.skillId).split(" (")[0];
  const sameDay = session.date === today();
  const day = new Date(session.date + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const when = sameDay ? `${day} · ${new Date().toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }).replace(/\s?([AP])M$/, (_, x) => ` ${x.toLowerCase()}m`)}` : day;
  const built = buildUp({ skillId: entry.skillId, jump: jumpForSkill(entry.skillId), level: 1, sessions: log.sessions, jumps, when: session.date });
  const cat = k?.cat === "jumps" ? "jump" : k?.cat === "spins" ? "spin" : "skill";
  await celebrate({
    heading: kind === "landed" ? `First landed ${name.toLowerCase()}!` : `${name} is solid!`,
    name: `skate-lodge-${entry.skillId.replace(/[^a-z0-9-]/gi, "-")}-${kind}`,
    card: {
      label: kind === "landed" ? "FIRST LANDED" : "NOW SOLID",
      title: name,
      when,
      rink: session.rink?.name || null,
      since: sinceLine(built),
      stamps: stampsFor(kind, built),
      measure: null,
      moment: null,
      emblem: cat,
    },
  });
}

/* "3 sessions · 8 of 13 landed · last: solid", with the percent at the end of its line; short: the percent, no targets. */
function statWords(st, short = false) {
  const bits = [`${st.sessions} session${st.sessions === 1 ? "" : "s"}`], pct = landedPercent(st.tries);
  if (pct !== null) bits.push(short ? `${pct}% landed` : `${st.tries.landed} of ${totalTries(st.tries)} landed`);
  if (st.lastStars) bits.push(`last: ${STAR_NAMES[st.lastStars].toLowerCase()}`);
  if (st.targets && !short) bits.push(`targets met ${st.met} of ${st.targets}`);
  return bits.join(short ? ", " : " · ");
}
function renderSkills() {
  const box = $("skills"), stats = skillStats(log.sessions);
  if (!stats.length) return box.replaceChildren(el("p", "note pr-pad", "Log a session and your skills land here."));
  stats.sort((a, b) => (skill(a.skillId)?.order ?? 1e9) - (skill(b.skillId)?.order ?? 1e9));
  const lines = stats.map((st, i) => {
    const k = skill(st.skillId), row = el(k ? "a" : "div", "lk-ln pl-ln"), p = skillPic(st.skillId, i), words = el("span", "lk-words"), pct = landedPercent(st.tries);
    if (k) row.href = cardHref(st.skillId);
    words.append(el("b", null, nameOf(k, st.skillId)), el("small", null, statWords(st)));
    row.append(p.pic, words);
    if (pct !== null) row.append(el("span", "lk-end", `${pct}%`));
    return { row, img: p.img, id: st.skillId };
  });
  box.replaceChildren(...lines.map((l) => l.row));
  if (view === "skills") pictures(lines);
}

/* ---------- aches and rest: saved to the account when signed in, a copy on this phone (practice/aches.js, 0038) ---------- */

let aches = cleanAches(read(ACHES_KEY)), soreDay = null, soreSpot = null, soreSession = null;
/* Each change is made to what is kept now, not to the copy read when the page opened: a sore spot noted on Home since then
   stays (sweep 3, 2026-12-23). In a private window nothing is kept, so the page's own copy goes on. */
let achesKept = true;
const latestAches = () => (achesKept ? cleanAches(read(ACHES_KEY)) : aches);
function saveAches(next) {
  aches = next;
  try {
    localStorage.setItem(ACHES_KEY, JSON.stringify(aches));
    achesKept = true;
    /* Noted for the account (stamps.js), and sent a moment later; a removal goes the same way. */
    stamp("aches");
    syncSoon({ onChanged: reloadFromStore });
  } catch {
    achesKept = false;
    $("aches-msg").textContent = "This browser isn't saving this. Are you in a private window?";
  }
  renderAches();
}
const chips = (box, pairs, onPick) => box.replaceChildren(...pairs.map(([v, t]) => {
  const b = button(t, "chip", () => onPick(v, b));
  b.setAttribute("aria-pressed", "false");
  return b;
}));
chips($("sore-spot"), SPOTS, (v, b) => {
  soreSpot = v;
  for (const x of $("sore-spot").children) x.setAttribute("aria-pressed", String(x === b));
  $("sore-side").hidden = false;
});
chips($("sore-side"), SIDES, (side) => {
  if (!soreDay || !soreSpot) return;
  /* Kept with the session it was noted after, so the session's history shows it (0039). */
  const a = { date: soreDay, spot: soreSpot, side, session: soreSession };
  saveAches(addAche(latestAches(), a));
  $("sore").hidden = true;
  $("aches-msg").textContent = `Noted: ${acheWords(a)}.`;
});
function askSore(day, session = null) {
  soreDay = day;
  soreSession = session;
  soreSpot = null;
  for (const x of $("sore").querySelectorAll("button[aria-pressed]")) x.setAttribute("aria-pressed", "false");
  $("sore-side").hidden = true;
  $("sore").hidden = false;
}
$("sore-skip").addEventListener("click", () => ($("sore").hidden = true));

function renderAches() {
  const now = today();
  const rep = repeated(aches, now);
  $("aches-warn").hidden = !rep.length;
  $("aches-warn").textContent = rep.map(repeatWords).join(" ");
  /* The last two weeks' notes, newest first, each with a Remove button in case of a wrong tap. It was a full-width bar
     showing only "×" (simulator run, 2026-12-13); now a small button beside the words, its spoken name saying which. */
  const from = addDays(now, -13);
  const recent = aches.aches.map((a, i) => [a, i]).filter(([a]) => a.date >= from).reverse();
  $("aches-list").replaceChildren(...(recent.length ? recent.map(([a, i], k) => {
    const row = el("div", "lk-ln");
    const day = new Date(a.date + "T12:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
    const words = el("span", "lk-words");
    words.append(el("b", null, acheWords(a).replace(/^./, (c) => c.toUpperCase())), el("small", null, day));
    row.append(words,
      tag(button("Remove", "lk-pill lk-pill--soft", () => {
        const all = latestAches();
        const at = all.aches.findIndex((x) => x.date === a.date && x.spot === a.spot && x.side === a.side && (x.session || null) === (a.session || null));
        /* The one now in its place gets the focus, or the one above it, or the first rest day (2026-12-26). */
        focusNext = recent.length > 1 ? `ache|${Math.min(k, recent.length - 2)}` : `rest|${restChoices(now)[0]}`;
        keepFocus(() => saveAches(removeAche(all, at)));
      }, `Remove ${acheWords(a)}, ${day}`), `ache|${k}`));
    return row;
  }) : []));
  $("rest-days").replaceChildren(...restChoices(now).map((d, k) => {
    const at = new Date(d + "T12:00:00"), t = k === 0 ? "Today" : k === 1 ? "Tomorrow" : at.toLocaleDateString(undefined, { weekday: "long", day: "numeric" });
    const b = tag(button("", "pr-day", () => keepFocus(() => saveAches(toggleRest(latestAches(), d))), `${t}, ${at.toLocaleDateString(undefined, { weekday: "short", day: "numeric" })}`), `rest|${d}`);
    b.append(el("small", null, at.toLocaleDateString(undefined, { weekday: "short" })), String(at.getDate()));
    b.setAttribute("aria-pressed", String(aches.rest.includes(d)));
    return b;
  }));
  $("rest-week").textContent = weekLine(aches, log.sessions.map((s) => s.date), now);
}
$("aches-csv").addEventListener("click", () => {
  if (!aches.aches.length && !aches.rest.length) return ($("aches-msg").textContent = "Nothing to download yet.");
  const url = URL.createObjectURL(new Blob([achesCSV(aches)], { type: "text/csv" })), a = el("a");
  a.href = url;
  a.download = `skate-lodge-aches-${today()}.csv`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  $("aches-msg").textContent = "Downloaded.";
});
$("aches-wipe").addEventListener("click", async () => {
  if (!(await askFirst($("aches-wipe"), "Delete every sore spot and rest day?", "They're deleted here and in your account. This can't be undone.", "Delete them all"))) return;
  /* An empty record, noted as the latest change, so the account's copy is emptied at the next sync too. */
  saveAches(cleanAches(null));
  $("aches-msg").textContent = "Deleted.";
});
renderAches();

/* ---------- punch cards and passes: saved to the account when signed in, a copy on this phone (practice/punch.js, 0040) ---------- */

const punchCard = mountPunch();

/* ---------- your data ---------- */

$("csv").addEventListener("click", () => {
  if (!log.sessions.length) return ($("data-msg").textContent = "Nothing to download yet.");
  const blob = new Blob([toCSV(log, (id) => skill(id))], { type: "text/csv" });
  const url = URL.createObjectURL(blob), a = el("a");
  a.href = url;
  a.download = `skate-lodge-practice-${today()}.csv`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  $("data-msg").textContent = "Downloaded.";
});

$("wipe").addEventListener("click", async () => {
  const account = await inAccount();
  if (!(await askFirst($("wipe"), "Delete your whole practice log?", account
    ? "Tonight's plan and every session are deleted, on this device and in your account. This can't be undone."
    : "Tonight's plan and every session on this device are deleted. This can't be undone.", "Delete it all"))) return;
  /* The phone's log goes inside the same step as the account's, so a sync can't start in between and send it back up
     (bug hunt, 2026-12-04). */
  const cleared = await deleteRemoteAll("practice", () => {
    log = emptyLog();
    draft = null;
    try {
      for (const k of [KEY, DRAFT, KEY + ".damaged", "skatelodge.lastRink.v1"]) localStorage.removeItem(k);
    } catch {}
  });
  if (!cleared) return ($("data-msg").textContent = "Your account couldn't be reached, so nothing was deleted. Try again in a minute.");
  syncDraft();
  changed();
  $("data-msg").textContent = "Deleted.";
});

/* ---------- start ---------- */

function changed(full = true) {
  syncDraft();
  save();
  keepFocus(() => {
    if (full) renderPlan();
    renderLog();
    renderAdder();
    renderSkills();
    renderAches();
  });
}

/* The report question waits for the rink list: the checked-in rink is only chosen once the list has loaded. */
fillPlaces($("log-rink"), $("log-rink-other"), () => (draft?.timed ? draft.rink : lastPlace())).then(showReport, () => {});
try {
  skills = await loadSkills();
  fillLevels();
} catch {
  $("add-list").replaceChildren(el("p", "note pr-pad", "The skill lists couldn't be loaded. Check your connection and reload."));
}
showView(view);
renderWhen();
changed();
openOnLog();
shownToMe().then((list) => {
  coachShows = list;
  if (log.plan.items.some((it) => list.some((x) => x.skill === it.skillId))) showPlan();
});
try {
  navigator.storage?.persist?.();
} catch {}

/* Home's "Log today" opens on the log (/practice#log). */
function openOnLog() {
  if (location.hash !== "#log") return;
  showView("log");
}
addEventListener("hashchange", openOnLog);

/* Signed in: bring down sessions logged on other devices. */
/* A change to tonight's plan goes to the account a moment later too, not only at the next visit (the separate review,
   2026-12-03). */
function planChanged(full = true) {
  stamp("plan");
  changed(full);
  syncSoon({ onChanged: reloadFromStore });
}

/* The day changed while the page stayed open: an untouched log on yesterday's date moves to today, and "Today" among the
   rest days means today again. A day the skater picked, a log with something in it and a timed session keep their day
   (sweep 3, 2026-12-23). */
let shownDay = today();
function newDay() {
  const was = shownDay;
  shownDay = today();
  if (shownDay === was) return;
  /* After Back this can run before the page looks at the store again ("pageshow", below), and saving would write what it
     showed before over what was logged since. */
  if (staleStore()) reloadFromStore();
  if (draft && !draft.timed && draft.date === was && dayPicked !== draft.id && draftDate(draft, shownDay) === shownDay) {
    draft.date = shownDay;
    $("log-date").value = shownDay;
    save();
  }
  drawOfDays();
  renderAches();
  renderWhen();
  /* What was done yesterday isn't done tonight, and the last session, the passes and this week move on too (the sweep,
     2026-12-25). A target half typed in Edit stays. */
  if (editing) renderLast();
  else keepFocus(renderPlan);
  punchCard.newDay();
  wideWeek();
}
/* A page left on screen all night gets no other sign of the new day. */
setInterval(newDay, 60000)?.unref?.();

/* Whether the log or tonight's draft was written elsewhere since this page read or wrote it. */
function staleStore() {
  try {
    return localStorage.getItem(KEY) !== known || draftText() !== knownDraft;
  } catch {
    return false;
  }
}

/* Whether a draft written elsewhere since this page wrote its own takes its place: a timed one (New ice session) does, and
   so does another Practice's, unless something filled in here isn't in it: another tab's empty log wiped the stars and
   tries just given in this one (sweep 3, 2026-12-23). */
function takesDraft(stored) {
  if (!draft || stored?.timed) return true;
  const mine = keepFilled(draft).entries, theirs = cleanLog({ schema: 1, sessions: [stored] }).sessions[0];
  if (draft.minutesHere === true && draft.minutes > 0 && stored?.minutesHere !== true) return false; // minutes changed by hand here
  const there = new Map((theirs?.entries || []).map((e) => [e.skillId, e]));
  const filled = (e) => [e?.stars > 0, totalTries(e?.tries) > 0, Boolean(e?.note.trim())];
  return mine.every((e) => filled(there.get(e.skillId)).every((has, i) => has || !filled(e)[i])) && (!draft.note.trim() || Boolean(theirs?.note.trim()));
}

function reloadFromStore() {
  if (draftText() !== knownDraft && takesDraft(read(DRAFT))) draft = null;
  log = load();
  changed();
  /* Aches and rest brought down by a sync (records.js). */
  aches = cleanAches(read(ACHES_KEY));
  renderAches();
  /* And punch cards. */
  punchCard.reload();
}
autoSync({ onChanged: reloadFromStore });

/* Practice open in another tab: what it saves or deletes shows here at once (bug hunt, 2026-12-04). */
addEventListener("storage", (e) => {
  if ((e.key === KEY || e.key === null) && e.newValue !== known) reloadFromStore();
  else if (e.key === ACHES_KEY) {
    aches = cleanAches(read(ACHES_KEY));
    renderAches();
  }
});

/* Back can show the page as it was left, and not every browser says what changed in between (sweep 3, 2026-12-23). The
   store is read again, never the page loaded again, so words half typed in the punch card form stay; the log is drawn
   again only when it changed. */
addEventListener("pageshow", (e) => {
  if (!e.persisted) return;
  if (staleStore()) reloadFromStore();
  else {
    aches = latestAches();
    renderAches();
    punchCard.reload();
  }
  newDay();
});

/* The season just finished, or else the week just finished: its sheet, once (season/open.js, season/weekopen.js). */
import("./season/open.js").then((m) => m.maybeShowSeason() || import("./season/weekopen.js").then((w) => w.maybeShowWeek())).catch(() => {});
