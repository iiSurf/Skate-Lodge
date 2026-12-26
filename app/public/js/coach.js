/* The Coach page (the owner's choices and approved drawing, 2026-11-30; its look is design/new-look-more-gear.jpg, the
   owner's yes 2026-12-24): a coach's students as faces, the jumps sent to them, what to send, and each one's lesson card
   from the lines they turned on (day by day, from the day before, never a rink or a time), homework from the skill
   list, and cue cards. The database decides (0015_clubs.sql, 0073); names and cues go on the page as text only. */

import { gameCall } from "./account/auto.js";
import { PICKS } from "./coachclip/cues.js";
import { onlyFor } from "./friends/same.js";
import { startShows, lostStudent } from "./coachclip/show.js";
import { dressStudents } from "./coachclip/dressed.js";
import { closeWatch, list as drawInbox } from "./coachclip/coach.js";
import { headOf } from "./pond/heads.js";
import { icon } from "./frame/icons.js";
import { openPersonMenu } from "./safety/menu.js";
import { loadSkills } from "./practice/skills.js";
import { levelPicker } from "./practice/picker.js";
import { readFirstDay, DEFAULT_LEVEL } from "./firstday/model.js";
import { explainNeed } from "./account/need.js";
import { todayIn } from "./schedule.js";
import { addDays, weekKey, onNewDay } from "./util.js";
import { hm } from "./sessions/model.js";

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

for (const n of document.querySelectorAll("[data-ic]")) n.append(icon(n.dataset.ic));

let skills = new Map(), levels = [], students = [], student = null, to = null, view = "home";
const skillName = (id) => (skills.get(id)?.name || id).split(" (")[0];
const find = (name) => students.find((s) => s.username === name) || null;

/* A student's card never stays for the next person at this computer (sweep 4, 2026-12-25). */
onlyFor("Coach", () => {
  $("card-head").replaceChildren();
  $("card-lines").replaceChildren();
});

async function start() {
  const [list, sk] = await Promise.all([gameCall("my_students"), loadSkills().catch(() => null)]);
  if (sk) ({ skills, levels } = sk);
  $("loading").hidden = true;
  if (!list || list.error) return explainNeed({ failed: Boolean(list?.error) });
  students = list;
  dressStudents(list);
  /* Their own videos of a skill (coachclip/show.js). A coach with no students now still finds the ones they made. */
  startShows({ students: list.map((s) => s.username), skills, levels });
  fillHomework();
  fillCues();
  drawHome();
  route();
}

/* ---------- home: the students' faces, and how each one's last seven days went ---------- */

function drawHome() {
  const any = students.length > 0;
  $("none").hidden = any || view !== "home";
  $("students").hidden = $("ch-week").hidden = !any || view !== "home";
  $("ch-send").hidden = !any;
  $("students").replaceChildren(...students.map((s) => {
    const a = el("a", "ch-face");
    a.href = `#${encodeURIComponent(s.username)}`;
    a.append(headOf(s), el("span", null, s.username));
    return a;
  }));
  $("student-list").replaceChildren(...students.map((s) => {
    const a = el("a", "lk-ln"), words = el("span", "lk-words"), w = s.week || {};
    a.href = `#${encodeURIComponent(s.username)}`;
    words.append(el("b", null, s.username), el("small", null, w.sessions == null ? (w.tries == null ? "Open their lesson card" : "Landed") : w.sessions ? `${w.sessions} ${w.sessions === 1 ? "session" : "sessions"}` : "No sessions"));
    a.append(headOf(s), words, w.tries ? landed(w.landed, w.tries) : goMark());
    return a;
  }));
}
const goMark = () => {
  const n = el("span", "lk-end is-mute");
  n.setAttribute("aria-hidden", "true");
  n.append(icon("go"));
  return n;
};
/* "12/20", read out as "12 of 20 landed". */
const landed = (n, of) => {
  const b = el("span", "ch-n"), seen = el("span", null, `${n}/${of}`);
  seen.setAttribute("aria-hidden", "true");
  b.append(seen, el("span", "sr", `${n} of ${of} landed`));
  return b;
};

/* ---------- one student: #their_name ---------- */

function route() {
  let name = "";
  try {
    name = decodeURIComponent(location.hash.slice(1));
  } catch {
    /* a broken address: every student */
  }
  const s = find(name);
  /* One tap is heard twice (popstate, then hashchange), and asked the account for the same card twice (2026-12-26). */
  if (s && student === s.username && document.body.dataset.view === "one") return;
  if (s) return openStudent(s.username);
  show("home");
}
function show(to_, name = null) {
  const moved = to_ !== view || name !== student;
  view = to_;
  student = name;
  document.body.dataset.view = to_;
  $("ch-back").hidden = to_ === "home";
  $("ch-title").textContent = name || "Coach";
  $("card").hidden = $("card-head").hidden = to_ !== "one";
  drawHome();
  if (!moved) return;
  scrollTo({ top: 0 });
  $("ch-title").focus({ preventScroll: true });
}
const SHARES = { sessions: "sessions", skills: "skills and ratings", landed: "landed counts", homework: "homework", notes: "notes" };
async function openStudent(name, { again = false } = {}) {
  const s = find(name);
  if (!again) {
    show("one", name);
    $("card-lines").replaceChildren();
    $("card-shares").textContent = "";
    drawHead(s, null);
  }
  const v = await gameCall("coach_view", { p_student: name });
  if (student !== name) return;
  if (!v?.ok) return ($("card-shares").textContent = v?.error || !v ? "Can't reach your account. Check your signal and try again." : `${name} isn't your student any more.`);
  drawHead(s, v);
  const on = Object.entries(v.shares).filter(([, x]) => x).map(([k]) => SHARES[k]);
  $("card-shares").textContent = on.length ? `${name} shares ${on.join(", ")}. You see each day from the next day on. Never a rink or a time.` : `${name} isn't sharing anything with you yet.`;
  const homework = (v.homework || []).map((h) => {
    const row = el("div", "lk-ln"), words = el("span", "lk-words"), end = el("span", `lk-end${h.done ? " is-done" : " is-mute"}`);
    const aim = h.target_landed ? `Land ${h.target_landed} of ${h.target_of}` : h.target_stars ? `${h.target_stars} stars` : "";
    words.append(el("b", null, skillName(h.skill)), el("small", null, [aim, h.done ? `done ${day(h.done)}` : `week of ${day(h.week)}`].filter(Boolean).join(" · ")));
    if (h.done) end.append(icon("check"));
    row.append(words, end);
    return row;
  });
  const days = (v.days || []).map((d) => {
    const row = el("div", "lk-ln ch-day"), words = el("div", "lk-words"), at = new Date(`${String(d.date).slice(0, 10)}T12:00:00`), mark = el("span", "lk-date");
    mark.setAttribute("aria-hidden", "true");
    mark.append(el("small", null, at.toLocaleDateString(undefined, { month: "short" })), String(at.getDate()));
    words.append(el("span", "sr", day(d.date)));
    if (d.minutes != null) words.append(el("b", null, `${hm(d.minutes)}${d.sessions > 1 ? ` · ${d.sessions} sessions` : ""}`));
    for (const k of d.skills || []) {
      const l = el("span", "ch-skill"), stars = k.stars ? el("span", "ch-stars", "★".repeat(k.stars)) : null;
      l.append(el("span", null, skillName(k.skill)));
      if (stars) (stars.setAttribute("role", "img"), stars.setAttribute("aria-label", `${k.stars} ${k.stars === 1 ? "star" : "stars"}`), l.append(stars));
      if (k.tries) l.append(landed(k.landed || 0, k.tries));
      if (k.stars || k.tries) words.append(l);
    }
    for (const n of d.notes || []) words.append(el("q", "ch-note", n));
    row.append(mark, words);
    return row;
  });
  const part = (title, rows) => {
    const box = el("section"), card = el("div", "lk-card");
    card.append(...rows);
    box.append(el("h2", "lk-h", title), card);
    return box;
  };
  $("card-lines").replaceChildren(...(homework.length ? [part("Homework", homework)] : []), ...(days.length ? [part("The last 4 weeks", days)] : []), ...(!homework.length && !days.length && on.length ? [el("p", "lk-card ch-empty", "Nothing in the last 4 weeks.")] : []));
}
/* Their face, the week in one big number, and ⋯ to block or report. */
function drawHead(s, v) {
  const w = s.week || {}, words = el("div", "ch-big");
  if (w.sessions != null) words.append(el("b", null, String(w.sessions)), el("span", null, w.sessions === 1 ? "session in 7 days" : "sessions in 7 days"));
  else if (w.tries) words.append(el("b", null, String(w.landed)), el("span", null, `landed of ${w.tries}`));
  else words.append(el("span", null, v || s.week ? `Your student since ${new Date(s.since).toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : ""));
  const dots = el("button", "top-btn ch-dots");
  dots.type = "button";
  dots.append(icon("dots"));
  dots.setAttribute("aria-label", `More for ${s.username}`);
  /* Blocked: they leave the list, and their card closes (bug hunt, 2026-12-04). */
  dots.addEventListener("click", () => openPersonMenu(s.username, dots, [], { onDone: (what) => {
    if (what !== "block") return;
    students = students.filter((x) => x !== s);
    lostStudent(s.username);
    if (to === s.username) to = null;
    history.replaceState(null, "", "/coach");
    show("home");
  } }));
  $("card-head").replaceChildren(headOf(s), words, dots);
}
addEventListener("hashchange", route);
/* Back to every student without loading the page again. */
$("ch-back").addEventListener("click", (e) => {
  e.preventDefault();
  if (document.body.dataset.view === "watch") return closeWatch();
  history.pushState(null, "", "/coach");
  route();
});
addEventListener("popstate", route);

/* ---------- the two sheets: homework and cue cards, each to one student ---------- */

function openSheet(id) {
  to = student || (find(to) ? to : students.length === 1 ? students[0].username : null);
  drawTo();
  $(id === "hw-sheet" ? "hw-msg" : "cue-msg").textContent = "";
  $(id).showModal();
}
/* Who it's for: tap a face. */
function drawTo() {
  for (const box of [$("hw-to"), $("cue-to")]) {
    const at = [...box.children].indexOf(document.activeElement);
    box.replaceChildren(...students.map((s) => {
      const b = el("button", "ch-pick");
      b.type = "button";
      b.setAttribute("aria-pressed", String(to === s.username));
      b.append(headOf(s), el("span", null, s.username));
      b.addEventListener("click", () => ((to = s.username), drawTo()));
      return b;
    }));
    box.children[at]?.focus({ preventScroll: true });
  }
}
$("do-hw").addEventListener("click", () => openSheet("hw-sheet"));
$("do-cue").addEventListener("click", () => openSheet("cue-sheet"));
for (const id of ["hw-sheet", "cue-sheet"]) $(id).addEventListener("click", (e) => e.target === $(id) && $(id).close());

/* ---------- homework: a skill from the list, a target, a week ---------- */

let target = "none", week = 0;
/* The program and level first (practice/picker.js), then the kind (jumps, spins, other skills), then the skill: a short list each time. */
const KINDS = [["jumps", "Jumps"], ["spins", "Spins"], ["skills", "Other skills"]];
let kind = "jumps", hwLevel = null;
function fillSkills() {
  const lv = hwLevel?.level();
  const here = (lv?.skillIds || []).map((id) => skills.get(id)).filter(Boolean);
  const has = new Set(here.map((s) => s.cat));
  if (!has.has(kind)) kind = KINDS.map(([k]) => k).find((k) => has.has(k)) || "jumps";
  $("hw-kind").replaceChildren(...KINDS.filter(([k]) => has.has(k)).map(([k, t]) => chip(`${t} (${here.filter((s) => s.cat === k).length})`, kind === k, () => {
    kind = k;
    fillSkills();
  })));
  $("hw-skill").replaceChildren(new Option("Choose a skill", ""), ...here.filter((s) => s.cat === kind).map((s) => new Option(s.name, s.id)));
  drawTarget();
}
/* Only a target the skater's log can record: "land some of some" for a jump (its log line counts tries), "4 stars" for
   anything else (rated with stars). Either kind was offered for any skill, and the other could never be met (bug hunt,
   2026-12-04). */
function drawTarget() {
  const offered = [["none", "No target"], kind === "jumps" ? ["landed", "Number landed"] : ["stars", "4 stars"]];
  if (!offered.some(([k]) => k === target)) target = "none";
  $("hw-target").replaceChildren(...offered.map(([k, t]) => chip(t, target === k, () => {
    target = k;
    drawTarget();
  })));
  $("hw-numbers").hidden = target !== "landed";
}
function fillHomework() {
  if (levels.length) {
    hwLevel = levelPicker(levels, readFirstDay().level || DEFAULT_LEVEL, fillSkills);
    $("hw-level").replaceChildren(hwLevel.box);
  }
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
  if (!to) return ($("hw-msg").textContent = "Tap who it's for.");
  if (!skill) return ($("hw-msg").textContent = "Choose a skill.");
  /* The week is the rinks' week, Pacific time, as the database checks it: a coach elsewhere was refused near the start
     of the week (bug hunt, 2026-12-04). */
  const iso = addDays(weekKey(todayIn("America/Los_Angeles")), week);
  const landed = target === "landed" ? Math.round(+$("hw-landed").value) : null, of = target === "landed" ? Math.round(+$("hw-of").value) : null;
  /* The student is named from before the send: a tap on another student meanwhile changes the global (sweep, 2026-12-13). */
  const name = to;
  const r = await gameCall("give_homework", { p_student: name, p_skill: skill, p_target_landed: landed, p_target_of: of, p_target_stars: target === "stars" ? 4 : null, p_week: iso });
  /* It arrives under "From your coach" on their Practice page, not in their plan (bug hunt, 2026-12-04). */
  $("hw-msg").textContent = r?.ok ? `Sent to ${name}. It's on their Practice page, under From your coach.` : r?.why || "That didn't go through. Try again in a minute.";
  if (r?.ok && student === name) openStudent(name, { again: true });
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
  $("cue-count").textContent = `${picked.length + own} of 3${own ? ` · your words ${$("cue-own").value.length} / 80` : ""}. Kept in the club's history.`;
}
$("cue-own").addEventListener("input", fillCues);
once($("cue"), async () => {
  const own = $("cue-own").value.trim();
  const cues = [...picked, ...(own ? [own] : [])];
  if (!to) return ($("cue-msg").textContent = "Tap who it's for.");
  if (!cues.length) return ($("cue-msg").textContent = "Pick a cue or write one.");
  if (cues.length > 3) return ($("cue-msg").textContent = "Three cues at most.");
  const name = to;
  const r = await gameCall("send_cue_card", { p_student: name, p_cues: cues });
  $("cue-msg").textContent = r?.ok ? `Sent to ${name}.` : r?.why || "That didn't go through. Try again in a minute.";
  if (r?.ok) {
    picked = [];
    $("cue-own").value = "";
    fillCues();
  }
});

start();
/* Left open overnight: "Last 7 days", the card that's open, and the jumps "sent today" are a day further on. */
onNewDay(async () => {
  if (!students.length) return;
  const now = document.querySelector("dialog[open]") ? null : await gameCall("my_students");
  if (!Array.isArray(now) || document.querySelector("dialog[open]")) return false;
  students = now;
  drawHome();
  if (document.body.dataset.view !== "watch") drawInbox({ again: true });
  if (student && find(student)) openStudent(student, { again: true });
  else if (student && document.body.dataset.view !== "watch") { // they unlinked: their card closes, as after a block (bug hunt, 2026-12-26)
    $("card-head").replaceChildren();
    $("card-lines").replaceChildren();
    history.replaceState(null, "", "/coach");
    show("home");
  }
});
