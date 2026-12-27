/* The first-day setup (design/first-setup.jpg, the owner's yes 2026-12-24; three steps since 2026-12-13): your rinks, your
   blades and what you're learning, each with Skip, then "You're in!" with the tour. Shown by itself once to a new skater
   (home/firstday.js), and any time from Profile.

   Each step is the short form of a page that already exists, and keeps exactly what that page keeps:
   - your rinks: Choose my ice's choices (myice.js), from the same week the Ice page reads. A tap on a rink takes the ice a
     figure skater goes to there, which the tile names; Ice has the finer choice;
   - your blades: a pair, as Set up your skates makes it (skates/model.js, skates/store.js);
   - what you're learning: tonight's plan, the same list Practice has (practice/log.js), with the level remembered.
   Signed out, all of it stays on this device; signed in, each goes to the account the way its own page sends it. The
   age question is asked at sign-up only (the owner, 2026-12-13), so it isn't here. Built with DOM calls, never HTML. */

import { kindName, isDay } from "./ice.js";
import { addDays } from "./util.js";
import { joinBlocks } from "./schedule.js";
import { readChoices, saveChoices, choiceKey, rinksByCalendar, kindsAt } from "./myice.js";
import * as S from "./skates/model.js";
import { readSkates, writeSkates, readLog, PRACTICE_KEY } from "./skates/store.js";
import { el, btn, link, choices } from "./skates/ui.js";
import { levelPicker } from "./practice/picker.js";
import { loadSkills } from "./practice/skills.js";
import { cleanLog } from "./practice/log.js";
import { icon } from "./frame/icons.js";
import { tileName } from "./map/layout.js";
import { skillPic, nameOf } from "./home/tiles.js";
import { yourPictures } from "./skill/pictures.js";
import { keepTour, startTour } from "./tour/plan.js";
import { signedInAs, syncSoon, forgetPlan } from "./account/auto.js";
import { stamp } from "./account/stamps.js";
import { STEPS, DEFAULT_LEVEL, SINCE, sinceMinutes, iceToTake, readFirstDay, writeFirstDay, togglePlan } from "./firstday/model.js";

const $ = (id) => document.getElementById(id);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/* Each step's words in two lines, as drawn. */
const INFO = {
  rinks: { q: ["Where do", "you skate?"], skip: "your rinks" },
  skates: { q: ["Your", "blades"], skip: "your blades" },
  skills: { q: ["What are", "you learning?"], skip: "what you're learning" },
};

let step = STEPS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "rinks";
/* Step 2's answers until Next keeps them. */
const form = { kind: "classic", since: "unsure", limit: 25 };

/* Shown once by itself: from now on Home offers "Start here" instead. The first time through ends with "You're in!"; coming
   back for one step ends at Home. */
const first = !readFirstDay().seen;
if (first) writeFirstDay({ seen: true });

function say(body, text) {
  let m = body.querySelector(".fd-msg");
  if (!m) {
    m = el("p", "note fd-msg");
    m.setAttribute("role", "alert");
    body.append(m);
  }
  m.textContent = text;
}

/* ---------- step 1: your rinks ---------- */

async function loadWeek() {
  /* No day is asked for, as on Skate shops: the server knows the rinks' own week, and this device's Monday can be a day
     behind it (the sweep, 2026-12-25). */
  const ask = async (q = "") => {
    const res = await fetch(`/api/week${q}`, { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
  };
  const w = await ask();
  /* Days gone by aren't in the list, so on a Sunday this week has only what is left of it, and a rink's freestyle was never
     followed. Next week's is read too, for the kinds of ice (2026-12-26). Without it, this week's will do. */
  const next = isDay(w.start) ? await ask(`?start=${addDays(w.start, 7)}`).catch(() => null) : null;
  w.sessions = [w.sessions, next?.sessions].flatMap((l) => (Array.isArray(l) ? l : []));
  return { rinks: Array.isArray(w.rinks) ? w.rinks : [], sources: Array.isArray(w.sources) ? w.sources : [], sessions: joinBlocks(Array.isArray(w.sessions) ? w.sessions : []) };
}

async function drawRinks(body) {
  body.replaceChildren(el("p", "note", "Looking up rinks…"));
  let week;
  try {
    week = await loadWeek();
  } catch {
    if (step !== "rinks") return; // skipped meanwhile: the next step is on screen
    body.replaceChildren();
    say(body, "Rinks couldn't load just now. Skip this step, and choose your ice later in Ice.");
    return;
  }
  if (step !== "rinks") return;
  const rinks = rinksByCalendar(week.rinks, week.sources);
  let chosen;
  try {
    chosen = readChoices(rinks.map((r) => r.id));
  } catch {
    chosen = new Set();
  }
  const at = (r) => [...chosen].filter((k) => k.startsWith(`${r.id}|`));
  /* One tile a rink. Chosen before, it keeps the ice picked then; tapped off, all of it goes. */
  const tile = (r, i) => {
    const had = at(r), take = had.length ? had : iceToTake(kindsAt(r.id, week.sessions, new Set())).map((k) => choiceKey(r.id, k));
    const b = btn("", "fd-rink", () => {
      const off = at(r).length > 0;
      for (const k of off ? at(r) : take) off ? chosen.delete(k) : chosen.add(k);
      paint();
      try {
        saveChoices(chosen);
      } catch {
        say(body, "This browser isn't letting anything be saved (private windows do this).");
      }
    }), tick = el("span", "fd-tick");
    const paint = () => {
      const on = at(r).length > 0;
      b.setAttribute("aria-pressed", String(on));
      tick.replaceChildren(icon(on ? "check" : "plus"));
    };
    b.dataset.t = String(i % 8);
    const kinds = take.map((k) => kindName(k.split("|")[1]));
    b.append(el("b", null, tileName(r.name)), el("small", null, kinds.slice(0, 2).join(", ") + (kinds.length > 2 ? ` +${kinds.length - 2}` : "")), tick);
    b.setAttribute("aria-label", `${r.name}: ${kinds.join(", ")}`);
    paint();
    return b;
  };
  const grid = el("div", "fd-rinks");
  grid.setAttribute("role", "group");
  grid.setAttribute("aria-label", "Your rinks");
  grid.append(...rinks.map(tile));
  body.replaceChildren(grid);
  if (!rinks.length) say(body, "No rinks are listed yet. Skip this step, and choose your ice later in Ice.");
}

/* ---------- step 2: your blades ---------- */

function drawSkates(body) {
  const skates = readSkates();
  const pair = S.currentPair(skates);
  if (pair) {
    const c = el("section", "lk-card lk-ln"), words = el("span", "lk-words");
    words.append(el("b", null, "Your skates are set up"), el("small", null, `${S.KIND_NAMES[pair.kind]} blades, sharpen every ${Math.round(pair.limitMin / 60)} h`));
    c.append(words, link("My skates", "btn btn--plain btn--small", "/skates"));
    $("fd-blade").src = `/img/blades/${pair.kind}-side.webp`;
    $("fd-blade").hidden = false;
    body.replaceChildren(c);
    return;
  }
  const blade = (k) => {
    form.kind = k;
    $("fd-blade").src = `/img/blades/${k}-side.webp`;
  };
  const kinds = el("div", "seg fd-kinds");
  kinds.setAttribute("role", "group");
  kinds.setAttribute("aria-label", "Which blades are on your skates?");
  kinds.append(...S.KINDS.map((k) => {
    const b = btn(S.KIND_NAMES[k], null, () => {
      blade(k);
      for (const o of kinds.children) o.setAttribute("aria-pressed", String(o === b));
    });
    b.setAttribute("aria-pressed", String(k === form.kind));
    return b;
  }));
  blade(form.kind);
  $("fd-blade").hidden = false;
  const since = choices("Last sharpened", SINCE, form.since, (v) => (form.since = v)), limit = choices("Sharpen every", S.LIMIT_HOURS.map((h) => [h, `${h} h`]), form.limit, (v) => (form.limit = v));
  for (const g of [since.g, limit.g]) g.classList.add("fd-chips");
  limit.g.classList.add("fd-chips--even");
  body.replaceChildren(kinds, el("h2", "fd-h", "Last sharpened"), since.g, el("h2", "fd-h", "Sharpen every"), limit.g);
}

/* Next on step 2: the pair, as Set up your skates keeps it. Names and boot colour wait for My skates. */
function keepSkates(body) {
  const skates = readSkates();
  if (S.currentPair(skates)) return true;
  const id = uid();
  const next = S.addPair(skates, { id, bootId: uid(), kind: form.kind, bladeMin: sinceMinutes(form.since), limitHours: form.limit });
  if (!next.pairs.some((p) => p.id === id) || !writeSkates(next)) {
    say(body, "These skates couldn't be saved (private windows do this). Skip, and set them up later in My skates.");
    return false;
  }
  return true;
}

/* ---------- step 3: what you're learning ---------- */

let skillsList = null;

function readPlan() {
  return readLog().plan;
}
/* Tonight's plan, kept as Practice keeps it, and sent to the account the same way (a plan emptied here is cleared there). */
function savePlan(plan, body) {
  try {
    const next = cleanLog({ ...readLog(), plan });
    localStorage.setItem(PRACTICE_KEY, JSON.stringify(next));
    stamp("plan");
    if (next.plan.items.length) syncSoon();
    else forgetPlan();
    return true;
  } catch {
    say(body, "This browser isn't letting the plan be saved (private windows do this).");
    return false;
  }
}

async function drawSkills(body) {
  if (!skillsList) {
    body.replaceChildren(el("p", "note", "Looking up skills…"));
    try {
      skillsList = await loadSkills();
    } catch {
      body.replaceChildren();
      say(body, "The skill lists couldn't load just now. Skip this step, and plan tonight in Practice.");
      return;
    }
    if (step !== "skills") return;
  }
  const { skills, levels } = skillsList;
  const remembered = readFirstDay().level;
  let level = levels.find((l) => l.key === remembered) || levels.find((l) => l.key === DEFAULT_LEVEL) || levels[0];
  /* Each skill is a picture of your own skater doing it. A tap puts it on tonight's plan, or takes it off. */
  const grid = el("div", "fd-skills");
  grid.setAttribute("role", "group");
  grid.setAttribute("aria-label", "Skills");
  const planned = (id) => readPlan().items.some((x) => x.skillId === id);
  const tile = (id, i) => {
    const s = skills.get(id), p = skillPic(id, i), tick = el("span", "fd-tick");
    const b = btn("", "fd-sk", () => {
      /* The plan as it is now: another tab or another tile may have filled it since. */
      if (!planned(id) && readPlan().items.length >= 30) return say(body, "Tonight's plan holds 30 skills.");
      if (savePlan(togglePlan(readPlan(), id), body)) paint();
    });
    const paint = () => {
      const on = planned(id);
      b.setAttribute("aria-pressed", String(on));
      tick.replaceChildren(icon(on ? "check" : "plus"));
    };
    p.pic.append(tick);
    b.append(p.pic, el("b", null, nameOf(s, id)));
    if (s && s.name.includes(" (")) b.setAttribute("aria-label", s.name);
    paint();
    return { b, img: p.img, id };
  };
  const fill = () => {
    const tiles = level.skillIds.map(tile);
    grid.replaceChildren(...tiles.map((t) => t.b));
    yourPictures(tiles);
  };
  const lv = levelPicker(levels, level.key, (l) => {
    level = l;
    writeFirstDay({ level: level.key });
    fill();
  });
  body.replaceChildren(lv.box, grid);
  fill();
}

/* ---------- the walk ---------- */

function draw(focus = false) {
  const i = STEPS.indexOf(step), last = i === STEPS.length - 1, q = $("fd-q");
  document.body.dataset.step = step;
  STEPS.forEach((_, k) => $(`fd-bar-${k + 1}`).classList.toggle("on", k <= i));
  $("fd-n").textContent = `Step ${i + 1} of ${STEPS.length}`;
  q.replaceChildren(el("span", null, `${INFO[step].q[0]} `), el("span", null, INFO[step].q[1]));
  $("fd-next").textContent = last ? "Done" : "Next";
  $("fd-skip").setAttribute("aria-label", `Skip ${INFO[step].skip}`);
  $("fd-blade").hidden = true;
  $("fd-club").hidden = step !== "rinks" || Boolean(signedInAs());
  /* Signed out, the last step says where it's all kept. */
  $("fd-phone").hidden = !last || Boolean(signedInAs());
  const body = $("fd-body");
  body.classList.remove("fd-come");
  void body.offsetWidth;
  body.classList.add("fd-come");
  if (step === "rinks") drawRinks(body);
  else if (step === "skates") drawSkates(body);
  else drawSkills(body);
  if (focus) {
    scrollTo({ top: 0 });
    q.focus();
  }
}

/* The end: the tour, or straight to Home. Either way the tour has been offered, so Home doesn't ask again. */
function youAreIn() {
  keepTour();
  document.body.dataset.step = "in";
  $("fd-end").hidden = false;
  $("fd-end-h").focus();
  yourPictures([$("fd-you"), $("fd-under")].map((img) => ({ img, id: "night-cheer" })));
}

function go(next) {
  if (!next) return first ? youAreIn() : void (location.href = "/home");
  step = next;
  turned = Date.now();
  history.replaceState(null, "", `#${step}`);
  draw(true);
}
const after = () => STEPS[STEPS.indexOf(step) + 1] || null;
/* The buttons stay in the same place, so a double tap would answer the next question too, unseen (2026-12-26). */
let turned = 0;
const tooSoon = () => Math.abs(Date.now() - turned) < 450;

$("fd-skip").addEventListener("click", () => tooSoon() || go(after()));
$("fd-next").addEventListener("click", () => {
  if (tooSoon()) return;
  if (step === "skates" && !keepSkates($("fd-body"))) return;
  go(after());
});
$("fd-tour").addEventListener("click", () => startTour());

draw();
