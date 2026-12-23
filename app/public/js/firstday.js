/* The first-day setup (design/first-day.html, the owner's yes 2026-12-13): your rinks, your skates and tonight's skills,
   each with Skip, then Home. Shown by itself once to a new skater (home/firstday.js), and any time from You.

   Each step is the short form of a page that already exists, and keeps exactly what that page keeps:
   - your rinks: Choose my ice's choices (myice.js), from the same week the Ice page reads;
   - your skates: a pair, as Set up your skates makes it (skates/model.js, skates/store.js);
   - tonight's skills: tonight's plan, the same list Practice has (practice/log.js), with the level remembered.
   Signed out, all of it stays on this phone; signed in, each goes to the account the way its own page sends it. The
   age question is asked at sign-up only (the owner, 2026-12-13), so it isn't here. Built with DOM calls, never HTML. */

import { todayISO, addDays } from "./util.js";
import { kindName } from "./ice.js";
import { joinBlocks } from "./schedule.js";
import { readChoices, saveChoices, choiceKey, rinksByCalendar, kindsAt } from "./myice.js";
import * as S from "./skates/model.js";
import { readSkates, writeSkates, readLog, PRACTICE_KEY } from "./skates/store.js";
import { el, btn, link, sheet, choices, kindCards } from "./skates/ui.js";
import { loadSkills } from "./practice/skills.js";
import { cleanLog, STAR_NAMES } from "./practice/log.js";
import { signedInAs, syncSoon, forgetPlan } from "./account/auto.js";
import { stamp } from "./account/stamps.js";
import { STEPS, DEFAULT_LEVEL, SINCE, sinceMinutes, readFirstDay, writeFirstDay, togglePlan, setTarget, shortTarget } from "./firstday/model.js";

const $ = (id) => document.getElementById(id);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

const INFO = {
  rinks: { q: "Where do you skate?", sub: "Pick your rinks and the ice you'd go to. Your next ice shows on Home.", next: "Next: your skates" },
  skates: { q: "Add your skates", sub: "Skate Lodge counts the time on your blades and tells you when to sharpen.", next: "Next: tonight's skills" },
  skills: { q: "What will you work on?", sub: "", next: "Done: to Home" },
};

let step = STEPS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "rinks";
/* Step 2's answers until Next keeps them. */
const form = { kind: "classic", since: "unsure", limit: 25 };

/* Shown once by itself: from now on Home offers the "One step left" card instead. */
if (!readFirstDay().seen) writeFirstDay({ seen: true });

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

function monday(today) {
  const back = (new Date(today + "T12:00:00").getDay() + 6) % 7;
  return addDays(today, -back);
}

async function loadWeek() {
  const res = await fetch(`/api/week?start=${encodeURIComponent(monday(todayISO()))}`, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(String(res.status));
  const w = await res.json();
  return { rinks: Array.isArray(w.rinks) ? w.rinks : [], sources: Array.isArray(w.sources) ? w.sources : [], sessions: joinBlocks(Array.isArray(w.sessions) ? w.sessions : []) };
}

const safePage = (u) => (typeof u === "string" && /^https:\/\/[^\s"'<>]+$/.test(u) ? u : null);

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
  const keep = () => {
    try {
      saveChoices(chosen);
    } catch {
      say(body, "This browser isn't letting anything be kept (a private window does this).");
    }
  };
  const chipsFor = (r) => {
    const g = el("div", "fd-chips");
    g.setAttribute("role", "group");
    g.setAttribute("aria-label", `Ice at ${r.name}`);
    for (const k of kindsAt(r.id, week.sessions, chosen)) {
      const key = choiceKey(r.id, k);
      const b = btn(kindName(k), "chip fd-chip", () => {
        chosen.has(key) ? chosen.delete(key) : chosen.add(key);
        b.setAttribute("aria-pressed", String(chosen.has(key)));
        keep();
      });
      b.setAttribute("aria-pressed", String(chosen.has(key)));
      g.append(b);
    }
    return g;
  };
  const card = (r, open) => {
    const c = el("section", "card fd-rink");
    if (/^#[0-9a-f]{6}$/i.test(r.color || "")) c.style.setProperty("--rk", r.color);
    const head = el("div", "fd-rink-h");
    head.append(el("i", "fd-dot"), el("b", null, r.name));
    if (r.calendar) head.append(el("small", "fd-pill", "Times shown here"));
    c.append(head);
    if (!r.calendar) {
      const page = safePage(r.schedule_page);
      const sub = page ? link("Opens the rink's own page", "fd-sub-link", page) : el("span", "note", "Times kept by skaters");
      if (page) {
        sub.target = "_blank";
        sub.rel = "noopener noreferrer";
      }
      c.append(sub);
    }
    if (open) c.append(chipsFor(r));
    else {
      c.classList.add("fd-rink--shut");
      const plus = btn("+", "fd-plus", () => {
        plus.remove();
        c.classList.remove("fd-rink--shut");
        const g = chipsFor(r);
        c.append(g);
        g.querySelector("button")?.focus();
      });
      plus.setAttribute("aria-label", `Choose ice at ${r.name}`);
      head.append(plus);
    }
    return c;
  };
  const mine = (r) => [...chosen].some((k) => k.startsWith(`${r.id}|`));
  const cal = rinks.filter((r) => r.calendar);
  const rest = rinks.filter((r) => !r.calendar);
  /* Calendar rinks first, open; then the others, shut, with one showing and the rest under More rinks. A rink already
     chosen at is always open. */
  const shown = rest.filter(mine);
  const others = rest.filter((r) => !mine(r));
  const list = [...cal.map((r) => card(r, true)), ...shown.map((r) => card(r, true)), ...others.slice(0, 1).map((r) => card(r, false))];
  const later = others.slice(1);
  body.replaceChildren(...list);
  if (later.length) {
    const more = btn("", "card fd-morerinks", () => {
      const cards = later.map((r) => card(r, false));
      more.replaceWith(...cards);
      cards[0].querySelector("button")?.focus();
    });
    more.append(el("b", null, "More rinks"), el("span", "fd-chev", "›"));
    more.setAttribute("aria-label", `More rinks: ${later.length} more`);
    body.append(more);
  }
  if (!rinks.length) say(body, "No rinks are listed yet. Skip this step, and choose your ice later in Ice.");
}

/* ---------- step 2: your skates ---------- */

function drawSkates(body) {
  const skates = readSkates();
  const pair = S.currentPair(skates);
  if (pair) {
    const c = el("section", "card fd-done");
    c.append(el("b", null, "Your skates are set up"), el("span", "note", `${S.KIND_NAMES[pair.kind]} blades, sharpen every ${Math.round(pair.limitMin / 60)} h.`), link("Open My skates", "btn btn--plain btn--small", "/skates"));
    body.replaceChildren(c);
    return;
  }
  const kinds = el("div", "fd-blades");
  kinds.setAttribute("role", "radiogroup");
  kinds.setAttribute("aria-label", "Which blades are on your skates?");
  const pick = (k) => {
    form.kind = k;
    kindCards(kinds, k, pick);
  };
  pick(form.kind);
  const c = el("section", "card fd-form");
  const since = choices("Since they were last sharpened", SINCE, form.since, (v) => (form.since = v));
  const limit = choices("Sharpen every", S.LIMIT_HOURS.map((h) => [h, `${h} h`]), form.limit, (v) => (form.limit = v));
  for (const g of [since.g, limit.g]) g.classList.add("fd-chips");
  const l1 = el("p", "fd-label", "Since they were last sharpened");
  const l2 = el("p", "fd-label", "Sharpen every");
  c.append(l1, since.g, l2, limit.g, el("p", "note", "Most skaters sharpen every 20 to 35 hours. Use what your sharpener or coach says."));
  body.replaceChildren(kinds, c);
}

/* Next on step 2: the pair, as Set up your skates keeps it. Names and boot colour wait for My skates. */
function keepSkates(body) {
  const skates = readSkates();
  if (S.currentPair(skates)) return true;
  const id = uid();
  const next = S.addPair(skates, { id, bootId: uid(), kind: form.kind, bladeMin: sinceMinutes(form.since), limitHours: form.limit });
  if (!next.pairs.some((p) => p.id === id) || !writeSkates(next)) {
    say(body, "These skates couldn't be kept (a private window does this). Skip, and set them up later in My skates.");
    return false;
  }
  return true;
}

/* ---------- step 3: tonight's skills ---------- */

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
    say(body, "This browser isn't letting the plan be kept (a private window does this).");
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
  const list = el("section", "card fd-skills");
  const row = (id) => {
    const s = skills.get(id);
    const it = readPlan().items.find((x) => x.skillId === id);
    const r = el("div", "fd-sk");
    const tick = btn("", "fd-tick", () => {
      /* The plan as it is now: other rows may have filled it since this one was drawn. */
      if (!it && readPlan().items.length >= 30) return say(body, "Tonight's plan holds 30 skills.");
      if (savePlan(togglePlan(readPlan(), id), body)) r.replaceWith(row(id));
      list.querySelector(`[data-skill="${CSS.escape(id)}"]`)?.focus();
    });
    tick.dataset.skill = id;
    tick.setAttribute("role", "checkbox");
    tick.setAttribute("aria-checked", String(Boolean(it)));
    /* The short name, as Home's cards show it; the whole name is read out. */
    tick.append(el("span", "fd-box", it ? "✓" : ""), el("b", null, s ? s.name.split(" (")[0] : id));
    if (s && s.name.includes(" (")) tick.setAttribute("aria-label", s.name);
    r.append(tick);
    if (it) {
      const tag = btn(it.target ? shortTarget(it.target) : "Add target", it.target ? "fd-tag" : "fd-tag fd-tag--add", () => targetSheet(s, it, body, () => r.replaceWith(row(id))));
      tag.setAttribute("aria-label", it.target ? `Target for ${s ? s.name : id}: ${shortTarget(it.target)}. Change it` : `Add a target for ${s ? s.name : id}`);
      r.append(tag);
    }
    return r;
  };
  const fill = () => list.replaceChildren(...level.skillIds.map(row));
  const lv = choices("Your level", levels.map((l) => [l.key, l.name]), level.key, (key) => {
    level = levels.find((l) => l.key === key) || level;
    writeFirstDay({ level: level.key });
    fill();
  });
  lv.g.classList.add("fd-levels");
  fill();
  body.replaceChildren(lv.g, list);
  lv.g.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: "nearest", inline: "center" });
}

/* A target is optional: land so many of so many for a jump, a rating for anything else (as Practice has). */
function targetSheet(s, it, body, done) {
  const name = s ? s.name : it.skillId;
  const jump = s?.cat === "jumps";
  const { d, in_ } = sheet(`Target: ${name}`, jump ? "How many to land, out of how many tries." : "The rating you'd like to reach tonight.");
  let target = it.target;
  if (jump) {
    const row = el("div", "cluster fd-target");
    const landed = el("input"), of = el("input");
    for (const [inp, val, label] of [[landed, it.target?.landed, "How many to land"], [of, it.target?.of, "Out of how many tries"]]) {
      inp.type = "number";
      inp.min = "1";
      inp.max = "99";
      inp.inputMode = "numeric";
      inp.className = "num";
      inp.value = val ?? "";
      inp.setAttribute("aria-label", label);
    }
    row.append(el("span", null, "Land"), landed, el("span", null, "of"), of);
    in_.append(row);
    target = () => {
      const l = Math.round(+landed.value), o = Math.round(+of.value);
      return l > 0 && o >= l && o <= 99 ? { landed: l, of: o } : null;
    };
  } else {
    let stars = it.target?.stars || 3;
    const c = choices("Target rating", [1, 2, 3, 4, 5].map((n) => [n, `${n} · ${STAR_NAMES[n]}`]), stars, (v) => (stars = v));
    c.g.classList.add("fd-chips");
    in_.append(c.g);
    target = () => ({ stars });
  }
  const acts = el("div", "sk-row2");
  acts.append(
    btn(it.target ? "No target" : "Cancel", "btn btn--plain", () => {
      if (it.target && savePlan(setTarget(readPlan(), it.skillId, null), body)) done();
      d.close();
    }),
    btn("Save target", "btn", () => {
      const t = target();
      if (!t) return;
      if (savePlan(setTarget(readPlan(), it.skillId, t), body)) done();
      d.close();
    }),
  );
  in_.append(acts);
  d.showModal();
}

/* ---------- the walk ---------- */

function draw(focus = false) {
  const i = STEPS.indexOf(step);
  STEPS.forEach((_, k) => $(`fd-bar-${k + 1}`).classList.toggle("on", k <= i));
  $("fd-n").textContent = `Step ${i + 1} of ${STEPS.length}`;
  $("fd-q").textContent = INFO[step].q;
  $("fd-sub").textContent = INFO[step].sub;
  $("fd-sub").hidden = !INFO[step].sub;
  $("fd-next").textContent = INFO[step].next;
  $("fd-skip").setAttribute("aria-label", `Skip ${step === "rinks" ? "your rinks" : step === "skates" ? "your skates" : "tonight's skills"}`);
  $("fd-club").hidden = step !== "rinks" || Boolean(signedInAs());
  /* Signed out, the last step says where it's all kept. */
  $("fd-phone").hidden = step !== "skills" || Boolean(signedInAs());
  const body = $("fd-body");
  body.classList.remove("fd-in");
  void body.offsetWidth;
  body.classList.add("fd-in");
  if (step === "rinks") drawRinks(body);
  else if (step === "skates") drawSkates(body);
  else drawSkills(body);
  if (focus) {
    scrollTo({ top: 0 });
    $("fd-q").focus();
  }
}

function go(next) {
  if (!next) {
    location.href = "/home";
    return;
  }
  step = next;
  history.replaceState(null, "", `#${step}`);
  draw(true);
}
const after = () => STEPS[STEPS.indexOf(step) + 1] || null;

$("fd-skip").addEventListener("click", () => go(after()));
$("fd-next").addEventListener("click", () => {
  if (step === "skates" && !keepSkates($("fd-body"))) return;
  go(after());
});

draw();
