/* The Coaching page (the owner's choices and approved drawing, 2026-11-30): a coach's students, each one's lesson card
   from the lines they turned on (day by day, from the day before, never a rink or a time), homework from the skill
   list, and cue cards. The database decides (0015_clubs.sql); names and cues go on the page as text only. */

import { gameCall } from "./account/auto.js";
import { PICKS } from "./coachclip/cues.js";
import { startShows, lostStudent } from "./coachclip/show.js";
import { openPersonMenu } from "./safety/menu.js";
import { loadSkills } from "./practice/skills.js";
import { explainNeed } from "./account/need.js";
import { todayIn } from "./schedule.js";
import { addDays, weekKey } from "./util.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const chip = (text, on, onClick) => {
  const b = el("button", "cl-chip", text);
  b.type = "button";
  b.setAttribute("aria-pressed", String(on));
  b.addEventListener("click", onClick);
  return b;
};
const day = (d) => new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

let skills = new Map(), levels = [], student = null;
const skillName = (id) => skills.get(id)?.name || id;

async function start() {
  const [list, sk] = await Promise.all([gameCall("my_students"), loadSkills().catch(() => null)]);
  if (sk) ({ skills, levels } = sk);
  $("loading").hidden = true;
  if (!list || list.error) return explainNeed({ failed: Boolean(list?.error) });
  /* Their own videos of a skill (coachclip/show.js). A coach with no students now still finds the ones they made. */
  startShows({ students: list.map((s) => s.username), skills, levels });
  if (!list.length) return ($("none").hidden = false);
  $("students").hidden = false;
  $("student-list").replaceChildren(...list.map((s) => {
    const row = el("div", "sf-person");
    const av = el("span", "sf-av", s.username.slice(0, 1).toUpperCase());
    if (/^#[0-9a-f]{6}$/.test(s.colour || "")) av.style.setProperty("--c", s.colour);
    const who = el("span", "sf-who", s.username);
    who.append(el("span", null, `${s.club} · since ${new Date(s.since).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`));
    const openB = el("button", "btn btn--small", "Open");
    openB.type = "button";
    openB.setAttribute("aria-label", `Open ${s.username}'s lesson card`);
    openB.addEventListener("click", () => openStudent(s.username));
    const dots = el("button", "btn btn--plain btn--small", "⋯");
    dots.type = "button";
    dots.setAttribute("aria-label", `More for ${s.username}`);
    /* Blocked: they leave the list, and their card closes (bug hunt, 2026-12-04). */
    dots.addEventListener("click", () => openPersonMenu(s.username, dots, [], { onDone: (what) => {
      if (what !== "block") return;
      row.remove();
      lostStudent(s.username);
      if (student === s.username) {
        $("card").hidden = $("hw").hidden = $("cue").hidden = true;
        student = null;
      }
      if (!$("student-list").children.length) ($("students").hidden = true), ($("none").hidden = false);
    } }));
    row.append(av, who, openB, dots);
    return row;
  }));
  fillHomework();
  fillCues();
}

async function openStudent(name) {
  const v = await gameCall("coach_view", { p_student: name });
  if (!v?.ok) return;
  student = name;
  $("card").hidden = $("hw").hidden = $("cue").hidden = false;
  $("card-head").replaceChildren(el("h2", null, `${name}'s lesson card`));
  const on = Object.entries(v.shares).filter(([, x]) => x).map(([k]) => ({ sessions: "sessions", skills: "skills and ratings", landed: "landed counts", homework: "homework", notes: "notes" })[k]);
  $("card-shares").textContent = on.length ? `${name} shares: ${on.join(", ")}. Never a rink or a time.` : `${name} hasn't turned anything on for you yet.`;
  const lines = [];
  for (const d of v.days || []) {
    lines.push(line(day(d.date), d.minutes != null ? `${d.minutes} min · ${d.sessions} ${d.sessions === 1 ? "session" : "sessions"}` : ""));
    for (const s of d.skills || []) {
      const parts = [];
      if (s.landed != null) parts.push(`${s.landed} of ${s.tries} landed`);
      if (s.stars) parts.push("★".repeat(s.stars));
      if (parts.length) lines.push(line(`  ${skillName(s.skill)}`, parts.join(" · ")));
    }
    for (const n of d.notes || []) lines.push(line("  Note", n));
  }
  for (const h of v.homework || []) lines.push(line(`Homework: ${skillName(h.skill)}`, h.done ? `done ${day(h.done)}` : `week of ${day(h.week)}`));
  if (!lines.length && on.length) lines.push(el("p", "note", "Nothing in the last 4 weeks."));
  $("card-lines").replaceChildren(...lines);
  $("hw-h").textContent = `Homework for ${name}`;
  $("card").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
const line = (a, b) => {
  const d = el("div", "cl-line");
  d.append(el("b", null, a), el("span", null, b));
  return d;
};

/* ---------- homework: a skill from the list, a target, a week ---------- */

let target = "none", week = 0;
/* Level first (grouped by program), then the kind (jumps, spins, other skills), then the skill: a short list each time. */
const KINDS = [["jumps", "Jumps"], ["spins", "Spins"], ["skills", "Other skills"]];
let kind = "jumps";
function fillSkills() {
  const lv = levels.find((l) => l.key === $("hw-level").value);
  const here = (lv?.skillIds || []).map((id) => skills.get(id)).filter(Boolean);
  const has = new Set(here.map((s) => s.cat));
  if (!has.has(kind)) kind = KINDS.map(([k]) => k).find((k) => has.has(k)) || "jumps";
  $("hw-kind").replaceChildren(...KINDS.filter(([k]) => has.has(k)).map(([k, t]) => chip(`${t} (${here.filter((s) => s.cat === k).length})`, kind === k, () => {
    kind = k;
    fillSkills();
  })));
  $("hw-skill").replaceChildren(new Option(lv ? "Choose a skill" : "Choose a level first", ""), ...here.filter((s) => s.cat === kind).map((s) => new Option(s.name, s.id)));
  drawTarget();
}
/* Only a target the skater's log can record: "land some of some" for a jump (its log line counts tries), "4 stars" for
   anything else (rated with stars). Either kind was offered for any skill, and the other could never be met (bug hunt,
   2026-12-04). */
function drawTarget() {
  const offered = [["none", "No target"], kind === "jumps" ? ["landed", "Land some of some"] : ["stars", "4 stars"]];
  if (!offered.some(([k]) => k === target)) target = "none";
  $("hw-target").replaceChildren(...offered.map(([k, t]) => chip(t, target === k, () => {
    target = k;
    drawTarget();
  })));
  $("hw-numbers").hidden = target !== "landed";
}
function fillHomework() {
  const groups = new Map();
  for (const l of levels) {
    if (!groups.has(l.list)) groups.set(l.list, []);
    groups.get(l.list).push(l);
  }
  $("hw-level").replaceChildren(new Option("Choose a level", ""), ...[...groups].map(([list, ls]) => {
    const g = document.createElement("optgroup");
    g.label = list;
    g.append(...ls.map((l) => new Option(l.name, l.key)));
    return g;
  }));
  $("hw-level").addEventListener("change", fillSkills);
  fillSkills();
  const drawWeek = () => $("hw-week").replaceChildren(...[[0, "This week"], [7, "Next week"]].map(([k, t]) => chip(t, week === k, () => {
    week = k;
    drawWeek();
  })));
  drawWeek();
}
/* One send per tap: a double tap gave the student the line twice, and both counted toward the limits (bug hunt,
   2026-12-04). */
const once = (form, run) => form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (form.dataset.busy) return;
  form.dataset.busy = "1";
  try {
    await run();
  } finally {
    delete form.dataset.busy;
  }
});
once($("hw"), async () => {
  const skill = $("hw-skill").value;
  if (!skill) return ($("hw-msg").textContent = "Choose a skill.");
  /* The week is the rinks' week, Pacific time, as the database checks it: a coach elsewhere was refused near the start
     of the week (bug hunt, 2026-12-04). */
  const iso = addDays(weekKey(todayIn("America/Los_Angeles")), week);
  const landed = target === "landed" ? Math.round(+$("hw-landed").value) : null, of = target === "landed" ? Math.round(+$("hw-of").value) : null;
  /* The student is named from before the send: a tap on another student meanwhile changes the global (sweep, 2026-12-13). */
  const to = student;
  const r = await gameCall("give_homework", { p_student: to, p_skill: skill, p_target_landed: landed, p_target_of: of, p_target_stars: target === "stars" ? 4 : null, p_week: iso });
  /* It arrives under "From your coach" on their Practice page, not in their plan (bug hunt, 2026-12-04). */
  $("hw-msg").textContent = r?.ok ? `Sent to ${to}. It shows on their Practice page, under From your coach.` : r?.why || "That didn't go through. Try again in a minute.";
  if (r?.ok && student === to) openStudent(to);
});

/* ---------- cue cards: picks or the coach's own words, up to 3 ---------- */

let picked = [];
/* At most 3 cues: the count shows as they're picked, and once 3 are chosen the rest can't be (with your own words counting as one). */
function fillCues() {
  const own = $("cue-own").value.trim() ? 1 : 0;
  $("cue-picks").replaceChildren(...PICKS.map((p) => {
    const b = chip(p, picked.includes(p), () => {
      picked = picked.includes(p) ? picked.filter((x) => x !== p) : picked.length + own < 3 ? [...picked, p] : picked;
      fillCues();
    });
    b.disabled = !picked.includes(p) && picked.length + own >= 3;
    return b;
  }));
  $("cue-count").textContent = `${picked.length + own} of 3 cues chosen${own ? ` · your words ${$("cue-own").value.length} / 80` : ""}. Kept in the club's history.`;
}
$("cue-own").addEventListener("input", fillCues);
once($("cue"), async () => {
  const own = $("cue-own").value.trim();
  const cues = [...picked, ...(own ? [own] : [])];
  if (!cues.length) return ($("cue-msg").textContent = "Pick a cue or write one.");
  if (cues.length > 3) return ($("cue-msg").textContent = "Three cues at most.");
  const to = student;
  const r = await gameCall("send_cue_card", { p_student: to, p_cues: cues });
  $("cue-msg").textContent = r?.ok ? `Sent to ${to}.` : r?.why || "That didn't go through. Try again in a minute.";
  if (r?.ok) {
    picked = [];
    $("cue-own").value = "";
    fillCues();
  }
});

start();
