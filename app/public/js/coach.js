/* The Coaching page (the owner's choices and approved drawing, 2026-11-30): a coach's students, each one's lesson card
   from the lines they turned on (day by day, from the day before, never a rink or a time), homework from the skill
   list, and cue cards. The database decides (0015_clubs.sql); names and cues go on the page as text only. */

import { gameCall } from "./account/auto.js";
import { openPersonMenu } from "./safety/menu.js";
import { loadSkills } from "./practice/skills.js";

const $ = (id) => document.getElementById(id);
const PICKS = ["Knees bent on landing", "Arms in fast", "Look up", "Check the free leg", "Stay on the edge", "Hold the landing", "Push from the knee", "Breathe and relax"];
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

let skills = new Map(), student = null;
const skillName = (id) => skills.get(id)?.name || id;

async function start() {
  const [list, sk] = await Promise.all([gameCall("my_students"), loadSkills().catch(() => null)]);
  if (sk) skills = sk.skills;
  $("loading").hidden = true;
  if (!list || list.error) return ($("need").hidden = false);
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
    dots.addEventListener("click", () => openPersonMenu(s.username, dots));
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
function fillHomework() {
  const sel = $("hw-skill");
  sel.replaceChildren(new Option("Choose a skill", ""), ...[...skills.values()].sort((a, b) => a.order - b.order).map((s) => new Option(`${s.name} (${s.level})`, s.id)));
  const drawTarget = () => {
    $("hw-target").replaceChildren(...[["none", "No target"], ["landed", "Land some of some"], ["stars", "4 stars"]].map(([k, t]) => chip(t, target === k, () => {
      target = k;
      drawTarget();
    })));
    $("hw-numbers").hidden = target !== "landed";
  };
  const drawWeek = () => $("hw-week").replaceChildren(...[[0, "This week"], [7, "Next week"]].map(([k, t]) => chip(t, week === k, () => {
    week = k;
    drawWeek();
  })));
  drawTarget();
  drawWeek();
}
$("hw").addEventListener("submit", async (e) => {
  e.preventDefault();
  const skill = $("hw-skill").value;
  if (!skill) return ($("hw-msg").textContent = "Choose a skill.");
  const now = new Date(), monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) + week);
  const iso = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, "0")}-${String(monday.getDate()).padStart(2, "0")}`;
  const landed = target === "landed" ? Math.round(+$("hw-landed").value) : null, of = target === "landed" ? Math.round(+$("hw-of").value) : null;
  const r = await gameCall("give_homework", { p_student: student, p_skill: skill, p_target_landed: landed, p_target_of: of, p_target_stars: target === "stars" ? 4 : null, p_week: iso });
  $("hw-msg").textContent = r?.ok ? `Added to ${student}'s plan.` : r?.why || "That didn't go through. Try again in a minute.";
  if (r?.ok) openStudent(student);
});

/* ---------- cue cards: picks or the coach's own words, up to 3 ---------- */

let picked = [];
function fillCues() {
  $("cue-picks").replaceChildren(...PICKS.map((p) => chip(p, picked.includes(p), () => {
    picked = picked.includes(p) ? picked.filter((x) => x !== p) : picked.length < 3 ? [...picked, p] : picked;
    fillCues();
  })));
}
$("cue-own").addEventListener("input", () => ($("cue-count").textContent = `${$("cue-own").value.length} / 80 · up to 3 cues. Kept in the club's history.`));
$("cue").addEventListener("submit", async (e) => {
  e.preventDefault();
  const own = $("cue-own").value.trim();
  const cues = [...picked, ...(own ? [own] : [])];
  if (!cues.length) return ($("cue-msg").textContent = "Pick a cue or write one.");
  if (cues.length > 3) return ($("cue-msg").textContent = "Three cues at most.");
  const r = await gameCall("send_cue_card", { p_student: student, p_cues: cues });
  $("cue-msg").textContent = r?.ok ? `Sent to ${student}.` : r?.why || "That didn't go through. Try again in a minute.";
  if (r?.ok) {
    picked = [];
    $("cue-own").value = "";
    fillCues();
  }
});

start();
