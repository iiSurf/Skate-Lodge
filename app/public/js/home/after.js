/* After skating (the owner approved the drawing, 2026-12-13, design/layout-before-after.html): End session on Home opens
   one sheet with the whole after-skating step, in the order you'd answer it: the minutes from the clock, the rink,
   tonight's skills from your plan, anything sore, "Used one punch" when you have a card at that rink, and a way to
   your journal. Save keeps exactly what the separate steps kept before, once: the timed session with its start and end
   (saveTimed), the sore spot with the session's id (aches.js), and the punch (punchcard.js). Nothing new is asked or
   sent anywhere. The full log, with every fall and note, stays on Practice. Built with DOM calls, never HTML strings. */

import * as S from "../skates/model.js";
import * as C from "../skates/clock.js";
import { readClock, readSkates, readLog, saveTimed, clearClock, tonightsDraft, markAfter } from "../skates/store.js";
import { el, btn, link, longDay, sheet } from "../skates/ui.js";
import { fillPlaces, fillPlacesFor, placeIn } from "../place.js";
import { loadSkills } from "../practice/skills.js";
import { sessionFromPlan } from "../practice/log.js";
import { starRow } from "../practice/stars.js";
import { ACHES_KEY, SPOTS, SIDES, cleanAches, addAche } from "../practice/aches.js";
import { punchChoice } from "../practice/punchcard.js";
import { stamp } from "../account/stamps.js";
import { thing, goIcon } from "../frame/icons.js";
import { clockTime } from "../sessions/model.js";
import { askCancel } from "../frame/go.js";

/* "4:10 to 5:15 pm", or "11:50 am to 1:05 pm" across noon. */
export function fromTo(startedAt, endedAt) {
  const a = clockTime(startedAt), b = clockTime(endedAt);
  return a.slice(-2) === b.slice(-2) ? `${a.slice(0, -3)} to ${b}` : `${a} to ${b}`;
}

/* Tonight's lines: one for each skill in the plan, keeping what was already logged for them tonight (as Practice does). */
export function tonightsLines(log, day, isJump) {
  const draft = tonightsDraft(day, log);
  return sessionFromPlan(log.plan, isJump, { id: "after", date: day }).entries.map((e) => {
    const old = draft?.entries.find((o) => o.skillId === e.skillId);
    return old ? { ...e, tries: e.tries ? old.tries || e.tries : null, stars: old.stars, note: old.note } : e;
  });
}

/* The sore spot, kept as Practice keeps it: on this phone, noted for the account, and sent a moment later. */
function keepAche(a) {
  try {
    const aches = cleanAches(JSON.parse(localStorage.getItem(ACHES_KEY) || "null"));
    localStorage.setItem(ACHES_KEY, JSON.stringify(addAche(aches, a)));
  } catch {
    return false;
  }
  stamp("aches");
  import("../account/auto.js").then((m) => m.syncSoon()).catch(() => {});
  return true;
}

/* A row of chips where one is picked (aria-pressed), as on Practice. */
function chipRow(label, pairs, onPick) {
  const g = el("div", "cluster");
  g.setAttribute("role", "group");
  g.setAttribute("aria-label", label);
  for (const [v, t] of pairs) {
    const b = btn(t, "chip", () => {
      for (const x of g.children) x.setAttribute("aria-pressed", String(x === b));
      onPick(v);
    });
    b.setAttribute("aria-pressed", "false");
    g.append(b);
  }
  return g;
}

/* The kiss and cry after Save, as Practice shows it (a decided rule: saving a session ends with the scoreboard), with
   the same numbers: this session against the rest of the log, its personal best by name, and its XP from the account.
   Resolves when it closes. */
export async function showScoreboard(session) {
  const [{ showKissAndCry }, { sessionNumbers }, auto] = await Promise.all([import("../game/kisscry.js"), import("../game/xp.js"), import("../account/auto.js")]);
  const numbers = sessionNumbers(session, readLog().sessions.filter((x) => x.id !== session.id));
  let pbName = null;
  if (numbers.pb) {
    try {
      pbName = ((await loadSkills()).skills.get(numbers.pb.skillId)?.name || numbers.pb.skillId).split(" (")[0];
    } catch {
      pbName = numbers.pb.skillId.split(" (")[0];
    }
  }
  const day = new Date(session.date + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  await showKissAndCry({ numbers, when: [day, session.rink?.name].filter(Boolean).join(" · "), who: auto.myName(), pbName, progress: auto.myProgress(session.id) });
}

/* Opens the sheet for the running clock. rink: the picked session's rink, if the clock ran during one. done(session)
   runs once the session is saved and the sheet is closed. */
export function openAfter(clock, { rink = null, done = () => {} } = {}) {
  const skates = readSkates();
  const log = readLog();
  const booked = log.plan.bookedMin;
  const end = C.ending(clock, booked);
  let min = end.min;
  const { d, in_ } = sheet("After skating", end.forgot
    ? end.overnight
      ? `It was started ${longDay(end.day)} at ${C.sinceWords(clock)}. Did you forget to end it? Here are the ${booked} minutes you planned instead.`
      : `That's ${S.hm(end.counted)}. Did you forget to end it? Here are the ${booked} minutes you planned instead.`
    : end.times
      ? `From the clock: ${fromTo(end.times.startedAt, end.times.endedAt)}. Fix anything, then save.`
      : `On the ice since ${C.sinceWords(clock)}. Fix anything, then save.`);
  d.classList.add("af-dlg");

  /* The minutes, with − and +. */
  const out = el("output", "sk-big");
  const show = () => (out.textContent = S.hm(min));
  show();
  const step = el("div", "sk-step");
  step.append(
    btn("−", "sk-round", () => ((min = C.nudge(min, -C.STEP_MIN)), show())),
    out,
    btn("+", "sk-round", () => ((min = C.nudge(min, C.STEP_MIN)), show())),
  );
  step.firstChild.setAttribute("aria-label", "5 minutes less");
  step.lastChild.setAttribute("aria-label", "5 minutes more");
  out.setAttribute("aria-live", "polite");
  in_.append(step);

  /* Which skates, when there's more than one pair (as End session asked). */
  let pairId = skates.pairs.some((p) => p.id === clock.pairId) ? clock.pairId : skates.current;
  if (skates.pairs.length > 1) {
    const lab = el("label", "field");
    const sel = el("select");
    for (const p of skates.pairs) {
      const o = el("option", null, `${p.blades || S.KIND_NAMES[p.kind]}${S.bootsOn(skates, p.id)?.name ? ` · ${S.bootsOn(skates, p.id).name}` : ""}`);
      o.value = p.id;
      sel.append(o);
    }
    sel.value = pairId;
    sel.addEventListener("change", () => (pairId = sel.value));
    lab.append(el("span", null, "Skates"), sel);
    in_.append(lab);
  }

  /* Where: the picked session's rink, else tonight's or the last one used (as Practice's log). */
  const where = el("label", "field");
  const place = el("select");
  where.append(el("span", null, "Where"), place);
  const otherLab = el("label", "field");
  const other = el("input");
  Object.assign(other, { type: "text", maxLength: 80, placeholder: "The rink's name", autocomplete: "off" });
  otherLab.append(el("span", "sr", "Another rink's name"), other);
  const known = rink || tonightsDraft(end.day, log)?.rink || null;
  if (known) fillPlacesFor(place, other, known);
  else fillPlaces(place, other).then(() => offerPunch(), () => {});
  in_.append(where, otherLab);

  /* What you practiced: tonight's plan, landed jumps counted and everything else rated, as the log has them. */
  let lines = null;
  const skillsBox = el("div", "af-skills");
  in_.append(skillsBox);
  loadSkills().then((sk) => {
    const isJump = (id) => sk.skills.get(id)?.cat === "jumps";
    lines = tonightsLines(log, end.day, isJump);
    if (!lines.length) return;
    const list = el("div", "af-list");
    for (const e of lines) {
      const name = (sk.skills.get(e.skillId)?.name || e.skillId).split(" (")[0];
      const row = el("div", "af-row");
      row.append(el("b", null, name));
      if (e.tries) {
        const count = el("output", "count", String(e.tries.landed));
        const set = (by) => {
          e.tries.landed = Math.max(0, Math.min(999, e.tries.landed + by));
          count.textContent = String(e.tries.landed);
        };
        const less = btn("−", "btn btn--plain btn--small", () => set(-1));
        const more = btn("+", "btn btn--small", () => set(1));
        less.setAttribute("aria-label", `One fewer landed ${name.toLowerCase()}`);
        more.setAttribute("aria-label", `One more landed ${name.toLowerCase()}`);
        const tl = el("div", "tryline af-try");
        tl.append(el("span", null, "Landed"), less, count, more);
        row.append(tl);
      } else row.append(starRow(e.stars, (v) => (e.stars = v), `How ${name} went`, true));
      list.append(row);
    }
    skillsBox.replaceChildren(el("span", "label", "What you practiced"), list);
  }, () => {});

  /* More detail, and the journal: both save first, so nothing typed here is lost on the way. */
  const goAfterSave = (a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    if (save()) location.href = a.href;
  });
  const more = link("Add falls and notes ", "af-more", "/practice#log");
  more.append(goIcon());
  goAfterSave(more);
  in_.append(more);

  /* Anything sore? A spot, then a side (as Practice asks after a save), or Nothing sore. */
  let spot = null, side = null;
  const sides = chipRow("Which side", SIDES, (v) => (side = v));
  sides.hidden = true;
  const spots = chipRow("Where it's sore", [...SPOTS, ["", "Nothing sore"]], (v) => {
    spot = v || null;
    side = null;
    for (const x of sides.children) x.setAttribute("aria-pressed", "false");
    sides.hidden = !spot;
  });
  /* Nothing sore is where it starts: nothing is noted unless a spot is picked. */
  spots.lastChild.setAttribute("aria-pressed", "true");
  in_.append(el("span", "label", "Anything sore?"), spots, sides);

  /* Used one punch, when there's a card at the rink chosen. Kept until Save. */
  const punchBox = el("div", "stack af-punchbox");
  in_.append(punchBox);
  let usePunch = () => true, asked = 0;
  let punchFor = null; // the rinks arriving late don't draw it again for the same one: its choice was dropped (sweep 4, 2026-12-25)
  function offerPunch() {
    const here = JSON.stringify(placeIn(place, other));
    if (here === punchFor) return;
    punchFor = here;
    const mine = ++asked;
    usePunch = () => true;
    punchChoice(punchBox, placeIn(place, other)).then((use) => mine === asked && (usePunch = use), () => {});
  }
  if (known) offerPunch();
  place.addEventListener("change", offerPunch);

  /* Write in your journal: to the journal, which ties its page to the session just saved (journal/model.js, sessionFor). */
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const jn = link("", "af-journal", end.day === today ? "/journal" : `/journal#d=${end.day}`);
  const words = el("span");
  words.append(el("b", null, "Write in your journal"), el("span", null, "How your program went. Only you read it."));
  jn.append(thing("journal", { small: true }), words);
  goAfterSave(jn);
  in_.append(jn);

  const msg = el("p", "sk-msg");
  msg.setAttribute("role", "alert");
  const acts = el("div", "sk-row2");
  let saved = null;
  /* Offered under Save only while there's nothing in it, and asked first: it comes up under a finger that taps Save twice. */
  const drop = btn("Cancel the session", "btn btn--warn", () => (readClock()?.startedAt === clock.startedAt ? askCancel(drop, () => d.close()) : d.close())); // never a clock started since, in another tab
  in_.addEventListener("click", (e) => {
    if (!drop.isConnected || acts.contains(e.target) || e.target === drop || !e.target.closest("button")) return;
    drop.remove();
    msg.textContent = "";
  });
  function save() {
    if (saved) return saved;
    if (spot && !side) {
      msg.textContent = "Pick which side is sore, or tap Nothing sore.";
      return null;
    }
    /* Ended in another tab since: saving it again counted the ice twice (sweep 4, 2026-12-25). */
    if (readClock()?.startedAt !== clock.startedAt) {
      msg.textContent = "This one is already saved or canceled, on another page.";
      return null;
    }
    const r = saveTimed({ day: end.day, minutes: min, pairId: skates.pairs.length ? pairId : "", rink: placeIn(place, other), times: end.times, entries: lines });
    if (r.error) {
      msg.textContent = r.error;
      if (r.empty) acts.after(drop), drop.scrollIntoView({ block: "end" });
      return null;
    }
    saved = r.session;
    clearClock();
    if (spot && side) keepAche({ date: saved.date, spot, side, session: saved.id });
    usePunch();
    markAfter(saved.id);
    return saved;
  }
  acts.append(btn("Back", "btn btn--plain", () => d.close()), btn("Save", "btn", () => {
    if (!save()) return;
    d.close();
  }));
  in_.append(msg, acts);
  d.addEventListener("close", () => done(saved));
  d.showModal();
  return d;
}
