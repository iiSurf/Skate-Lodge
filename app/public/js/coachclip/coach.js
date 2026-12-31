/* The coach's side of "send a jump to your coach" (drawing design/coach-clip.html, screens 3 and 4): the clips a linked
   student sent, each played from a link that works for 2 minutes, with the same replay as Jump Lab and what it measured,
   never a rink or a time. The coach answers with a marker on one paused frame (three pens, kept as points, never as a new
   picture) and up to 3 cues, picks or their own words, under the cue-card rules. The student's typed replies show here,
   each with Report; ⋯ blocks or reports the student, or hides the clip. Text goes on the page as text only. */

import { clipCall, say, ringSweep } from "./api.js";
import { makeStage, controls, PENS } from "./view.js";
import { PICKS } from "./cues.js";
import { turnsText } from "../jump/turns.js";
import { KNOWN_TURNS, cardFor, rangeWords } from "../jump/tiles.js";
import { skillPic } from "../home/tiles.js";
import { picturesIn } from "../skill/pictures.js";
import { wornBy } from "./dressed.js";
import { openPersonMenu } from "../safety/menu.js";
import { askFirst } from "../frame/ask.js";

const AS = { as: "rowan_edges" };
const JUMPS = { waltz: "Waltz jump", "toe-loop": "Toe loop", salchow: "Salchow", loop: "Loop", flip: "Flip", lutz: "Lutz", axel: "Axel", other: "Another jump" };
const LEVELS = { 1: "single", 2: "double", 3: "triple", 4: "quad" };
const OUTCOMES = { landed: "Landed", "two-footed": "Two footed", "stepped-out": "Stepped out", "under-rotated": "Under rotated", popped: "Popped", fell: "Fell" };
const MOST_STROKES = 20, MOST_POINTS = 2000, STROKE_POINTS = 400;
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const button = (text, cls, run) => {
  const b = el("button", cls, text);
  b.type = "button";
  b.addEventListener("click", run);
  return b;
};
const shortDay = (iso) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const whenSent = (iso) => (new Date(iso).toDateString() === new Date().toDateString() ? "today" : new Date(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }));
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Counts what the replay box was last asked to show, so a slower answer to an earlier tap never replaces it. */
let stage = null, turn = 0;
const ANSWERS = { "got-it": "got it", plan: "added it to their plan" };

/* again: drawn already, for a new day (coach.js), so with no answer it stays as it is. */
export async function list({ again = false } = {}) {
  const r = await clipCall("inbox", {}, AS);
  if (again && !r?.ok) return false;
  if (!r?.ok || !r.clips?.length) return ($("cc-inbox").hidden = true);
  $("cc-inbox").hidden = false;
  const pics = [];
  $("cc-inbox-list").replaceChildren(...r.clips.map((c, i) => {
    const li = el("li"), open = button("", "ch-jump", () => watch(c.id)), p = skillPic(cardFor(c.jump), i), jump = JUMPS[c.jump] || "Jump";
    const more = [c.kind === "skeleton" ? "Skeleton only" : "", c.note ? (ANSWERS[c.note.answer] ? `They ${ANSWERS[c.note.answer]}` : "Answered") : "", c.replies?.length ? `${c.replies.length} ${c.replies.length === 1 ? "reply" : "replies"}` : ""].filter(Boolean);
    if (!c.note) p.pic.append(el("span", "ch-new", "New"));
    open.append(p.pic, el("b", null, c.student), el("small", null, [jump, turnsIn(c)].filter(Boolean).join(" · ")));
    if (more.length) open.append(el("small", null, more.join(" · ")));
    open.append(el("span", "sr", `, sent ${whenSent(c.sent_at)}, deletes ${shortDay(c.deletes_at)}`));
    li.append(open);
    pics.push({ ...p, who: c.student });
    return li;
  }));
  const worn = await Promise.all(pics.map((p) => wornBy(p.who)));
  picturesIn("coach", pics.map((p, i) => ({ img: p.img, id: p.id, outfit: worn[i] }))).catch(() => {});
}
/* The range Jump Lab measured, as the open clip says it; a jump's name alone when it measured none. */
const turnsIn = (c) => (KNOWN_TURNS[c.jump] ? rangeWords(KNOWN_TURNS[c.jump], KNOWN_TURNS[c.jump]) : c.turns_low == null ? "" : rangeWords(+c.turns_low, +c.turns_high));

async function watch(id) {
  const mine = ++turn;
  stage?.close();
  stage = null;
  const box = $("cc-watch");
  box.hidden = false;
  only(true);
  box.replaceChildren(el("p", "note", "Opening…"));
  const r = await clipCall("detail", { id }, AS);
  if (mine !== turn) return;
  if (!r?.ok) return box.replaceChildren(el("p", null, r?.why ? say(r.why) : "This clip has been deleted, or isn't yours to watch."));
  const c = r.clip;
  const head = el("div", "cc-head");
  const words = el("div");
  const title = el("h2", null, JUMPS[c.jump] || "Jump");
  title.tabIndex = -1;
  words.append(el("p", "cc-lab", c.student), title, el("p", "note", `Sent ${whenSent(c.sent_at)} · deletes ${shortDay(c.deletes_at)}`));
  const hide = {
    label: "Delete this clip", sub: `It's deleted for you and for ${c.student}.`, icon: "bin",
    run: async () => {
      const d = await clipCall("delete", { id: c.id }, AS);
      if (d?.ok) close();
      return d?.ok ? "Deleted." : null;
    },
  };
  const dots = button("⋯", "btn btn--plain btn--small cc-dots", () => openPersonMenu(c.student, dots, [hide], { onDone: (what) => what === "block" && (ringSweep(), close()) }));
  dots.setAttribute("aria-label", `More for ${c.student}: delete, block or report`);
  head.append(words, dots);
  box.replaceChildren(head, el("p", "note", "Opening the clip…"));
  let made;
  try {
    made = await makeStage(c, { getUrl: c.kind === "video" ? async () => (await clipCall("watch", { id }, AS))?.url : null });
  } catch (e) {
    return mine === turn ? box.replaceChildren(head, el("p", null, e.message)) : undefined;
  }
  if (mine !== turn) return made.close();
  stage = made;
  const ctrl = controls(stage);
  const measured = facts(c);
  const replies = repliesOf(c);
  const acts = el("div", "cc-acts");
  acts.append(button("Draw on it", "btn cc-line", () => answer(c, "draw")), button("Write cues", "btn", () => answer(c, "cues")));
  box.replaceChildren(head, stage.el, ctrl, measured, replies, acts);
  stage.fit();
  /* Back from the note screen, whose button is gone: the focus goes to the jump's name. */
  if (!document.activeElement || document.activeElement === document.body) title.focus({ preventScroll: true });
  await made.seek(made.at);
  if (mine !== turn) return;
  globalThis.scrollTo?.({ top: 0 });
}

/* While a jump is open, it's the only thing on the page. */
let was = "home";
function only(on) {
  const d = document.body.dataset;
  if (on && d.view !== "watch") {
    was = d.view || "home";
    /* The browser's Back closes the jump, not the page. */
    history.pushState?.({ jump: true }, "");
  }
  d.view = on ? "watch" : was;
  const back = $("ch-back");
  if (back) back.hidden = d.view === "home";
}
export const closeWatch = () => (history.state?.jump ? history.back() : close());
addEventListener("popstate", () => document.body.dataset.view === "watch" && close());
function close() {
  only(false);
  turn++;
  stage?.close();
  stage = null;
  $("cc-watch").hidden = true;
  list({ again: true });
}

function facts(c) {
  const box = el("div", "stack cc-facts");
  box.append(el("p", "cc-lab", "What Jump Lab measured"));
  const dl = el("dl", "facts");
  const add = (t, v, small) => {
    const dd = el("dd", null, v);
    if (small) dd.append(el("small", null, small));
    dl.append(el("dt", null, t), dd);
  };
  add("Jump", `${JUMPS[c.jump] || "Jump"}${c.jump === "waltz" ? "" : `, ${LEVELS[c.level]}`}`);
  add("They said", OUTCOMES[c.outcome] || "Not said");
  if (KNOWN_TURNS[c.jump]) add("Turns", turnsText(KNOWN_TURNS[c.jump]), `A ${JUMPS[c.jump].toLowerCase()} is always half a turn.`);
  else add("Turns", c.turns_low != null ? `between ${turnsText(+c.turns_low)} and ${turnsText(+c.turns_high)}` : "no jump found", c.turns_low != null ? (c.clear && !c.rough ? "Likely, still being tested." : "Rough.") : null);
  add("Frame rate", c.fps ? `${Math.round(c.fps)} frames a second` : "not measured");
  if (c.body_pct != null) add("Body tracked", `in ${c.body_pct}% of frames`);
  add("Time in the air, height", "not measured yet");
  box.append(dl);
  return box;
}

/* The student's typed replies, each with Report (to Skate Lodge's review; the student isn't told). */
function repliesOf(c) {
  const box = el("div", "stack");
  if (ANSWERS[c.note?.answer]) box.append(el("p", "note", `${c.student} ${ANSWERS[c.note.answer]}.`));
  if (!c.replies?.length) return box;
  box.append(el("p", "cc-lab", `${c.student} replied`));
  for (const r of c.replies) {
    const row = el("div", "cc-said-row");
    const rep = button("Report", "btn btn--plain btn--small", async () => {
      if (!(await askFirst(rep, "Send this reply to Skate Lodge to look at?", `${c.student} isn't told.`, "Send it"))) return;
      const x = await clipCall("report-reply", { reply: r.id }, AS);
      rep.textContent = x?.ok ? "Reported" : "Try again";
      rep.disabled = Boolean(x?.ok);
    });
    row.append(el("p", "cc-said", r.body), rep);
    box.append(row);
  }
  return box;
}

/* ---------- screen 4: the answer ---------- */

function answer(c, start) {
  stage.pause();
  const shown = turn;
  const box = $("cc-watch");
  const frame = stage.at;
  let pen = "blue", strokes = [], picked = [];
  stage.setStrokes(strokes);
  const total = () => strokes.reduce((n, s) => n + s.pts.length, 0);

  const head = el("div", "cc-head");
  const words = el("div");
  const title = el("h2", null, "Your note");
  title.tabIndex = -1;
  words.append(el("p", "cc-lab", JUMPS[c.jump] || "Jump"), title, el("p", "note", `For ${c.student} only`));
  head.append(words);
  stage.canvas.classList.add("cc-drawing");
  let live = null;
  const at = (e) => {
    const r = stage.canvas.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))].map((v) => Math.round(v * 1e4) / 1e4);
  };
  const down = (e) => {
    if (strokes.length >= MOST_STROKES || total() >= MOST_POINTS) return;
    e.preventDefault();
    stage.canvas.setPointerCapture?.(e.pointerId);
    live = { pen, pts: [at(e)] };
    strokes.push(live);
  };
  const move = (e) => {
    if (!live) return;
    const p = at(e), last = live.pts[live.pts.length - 1];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.004 || live.pts.length >= STROKE_POINTS || total() >= MOST_POINTS) return;
    live.pts.push(p);
    stage.setStrokes(strokes);
  };
  const up = () => {
    if (live && live.pts.length < 2) strokes.pop();
    live = null;
    stage.setStrokes(strokes);
  };
  stage.canvas.addEventListener("pointerdown", down);
  stage.canvas.addEventListener("pointermove", move);
  stage.canvas.addEventListener("pointerup", up);
  stage.canvas.addEventListener("pointercancel", up);

  const pens = el("div", "cc-pens");
  pens.setAttribute("role", "group");
  pens.setAttribute("aria-label", "Pen");
  const drawPens = () => pens.replaceChildren(...Object.keys(PENS).map((k) => {
    const b = button("", `cc-pen${pen === k ? " is-on" : ""}`, () => ((pen = k), drawPens()));
    const dot = el("i");
    dot.style.setProperty("--c", PENS[k]);
    b.append(dot, k[0].toUpperCase() + k.slice(1));
    b.setAttribute("aria-pressed", String(pen === k));
    return b;
  }), button("Undo", "cc-pen cc-undo", () => (strokes.pop(), stage.setStrokes(strokes))));
  drawPens();

  const cuesBox = el("div", "stack cc-cuebox");
  const chips = el("div", "cl-chips");
  chips.setAttribute("role", "group");
  chips.setAttribute("aria-label", "Cues");
  const own = el("input", "cl-input");
  own.type = "text";
  own.maxLength = 80;
  own.autocomplete = "off";
  own.setAttribute("aria-label", "Or your own words");
  own.placeholder = "Or your own words";
  const count = el("p", "note");
  const drawChips = () => {
    const mine = own.value.trim() ? 1 : 0;
    chips.replaceChildren(...PICKS.map((p) => {
      const on = picked.includes(p);
      const b = button(p, "cl-chip", () => {
        picked = on ? picked.filter((x) => x !== p) : picked.length + mine < 3 ? [...picked, p] : picked;
        drawChips();
      });
      b.setAttribute("aria-pressed", String(on));
      b.disabled = !on && picked.length + mine >= 3;
      return b;
    }));
    own.disabled = !mine && picked.length >= 3;
    count.textContent = `${picked.length + mine} of 3 cues${mine ? ` · your own words ${own.value.length} / 80` : ""}. ${c.student} keeps it, and can report a note.`;
  };
  own.addEventListener("input", drawChips);
  drawChips();
  cuesBox.append(el("p", "cc-lab", "Cues, up to 3"), chips, own, count);

  const msg = el("p", "note");
  msg.setAttribute("aria-live", "polite");
  const send = button(`Send back to ${c.student}`, "btn cc-wide", async () => {
    if (send.disabled) return;
    const cues = [...picked, ...(own.value.trim() ? [own.value.trim()] : [])];
    if (!cues.length && !strokes.length) return (msg.textContent = "Draw on the frame or choose a cue.");
    if (cues.length > 3) return (msg.textContent = "Three cues at most: take one off, or clear your own words.");
    send.disabled = true;
    const r = await clipCall("note", { id: c.id, frame, pose: stage.poseAt(frame), drawing: strokes, cues }, AS);
    /* Once it went it stays off: a second tap would send the note again, and use up one of its two changes. */
    send.disabled = Boolean(r?.ok);
    msg.textContent = r?.ok ? `Sent to ${c.student}. It shows in their Jump Lab, and the cues under From your coach on Practice.` : r?.why && r.why.length > 12 ? r.why : say(r?.why);
    if (r?.ok) setTimeout(() => shown === turn && close(), 1500);
  });
  const back = button("Back to the replay", "btn btn--plain btn--small", () => watch(c.id));
  const frameTag = el("p", "note", `Frame ${frame - stage.first + 1} of ${stage.last - stage.first + 1}. Draw with your finger.`);
  box.replaceChildren(head, stage.el, frameTag, pens, cuesBox, msg, send, back);
  stage.fit();
  title.focus({ preventScroll: true });
  (start === "cues" ? own : stage.el).scrollIntoView?.({ behavior: reduced() ? "auto" : "smooth", block: "center" });
}

window.addEventListener("resize", () => stage?.fit());
list();
