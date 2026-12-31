/* The coach's side of "show your students a skill" (the owner, 2026-12-01 and 2026-12-23; drawing design/coach-shows.jpg).
   SECURITY.md section 7.

   - Choose a video, trim it to 20 seconds, name the skill, pick up to 3 cues, tick who sees it. Nobody else ever can.
   - On the coach's own phone, before anything is sent: only the chosen seconds are drawn again into a smaller file with no
     sound, place or time (shrink.js), and the movement is read from them for the 3-D skater (moves.js).
   - Skills you've shown: open one to watch it, change who sees it, or delete it.
   Names go on the page as text only. */

import { gameCall } from "../account/auto.js";
import { clipCall, upload, sayShow } from "./api.js";
import { PICKS } from "./cues.js";
import { secondsOf, thumb } from "./shown.js";
import { levelPicker } from "../practice/picker.js";
import { readFirstDay, DEFAULT_LEVEL } from "../firstday/model.js";
import { icon } from "../frame/icons.js";
import { askFirst } from "../frame/ask.js";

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
const and = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);
const refused = (why) => Object.assign(new Error(why), { why });
const noWord = (x) => !x?.why || ["signal", "server"].includes(x.why);

let students = [], skills = new Map(), levels = [];
const nameOf = (id) => skills.get(id)?.name || "A skill";

/* Called by coach.js once it knows the students. Under 18, or switched off, nothing of it shows. */
export async function startShows(with_) {
  ({ students, skills, levels } = with_);
  $("cs-choose").addEventListener("click", () => $("cs-file").click());
  $("cs-file").addEventListener("change", (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (file) openSheet(file);
  });
  await list();
}
/* A student blocked on this page is one no more. */
export const lostStudent = (name) => ((students = students.filter((s) => s !== name)), list());

let listed = false;
async function list() {
  const r = await gameCall("shows_by_me");
  if (r?.error) { // no signal: what's here stays, and with nothing here yet it says so (2026-12-26)
    if (listed) return;
    const again = button("Try again", "btn btn--plain btn--small", () => ((again.disabled = true), list()));
    addEventListener("online", list, { once: true });
    return $("cs-msg").replaceChildren("The skills you've shown couldn't be loaded. ", again);
  }
  if (!listed && $("cs-msg").firstElementChild) $("cs-msg").replaceChildren();
  listed = true;
  const shows = r?.on ? r.shows || [] : [];
  $("cs-new").hidden = !r?.on || !students.length || !skills.size;
  $("cs-made").hidden = !shows.length;
  $("cs-list").replaceChildren(...shows.map((s) => {
    const row = button("", "lk-ln cs-shown", () => openShow(s)), words = el("span", "lk-words"), end = el("span", "lk-end is-mute");
    const who = !s.students.length ? "Nobody sees it now" : students.length > 2 && s.students.length === students.length ? `all ${students.length} students` : s.students.join(", ");
    words.append(el("b", null, nameOf(s.skill)), el("small", null, `${secondsOf(s.seconds)} · ${who}`));
    end.setAttribute("aria-hidden", "true");
    end.append(icon("go"));
    row.append(thumb(s), words, end);
    return row;
  }));
}

/* ---------- pieces both sheets use ---------- */

function sheet(title) {
  const dialog = el("dialog", "bell-sheet cc-sheet cc-sheet--tall"), inn = el("div", "bell-in"), h = el("h2", "cc-h", title), ends = [];
  h.id = "cs-h";
  h.tabIndex = -1;
  dialog.setAttribute("aria-labelledby", "cs-h");
  dialog.append(inn);
  document.body.append(dialog);
  /* keep: a tap beside it doesn't close it, once there's work in it to lose. */
  const s = { dialog, busy: false, keep: false, onClose: (f) => ends.push(f), fill: (...kids) => inn.replaceChildren(el("div", "bell-grab"), h, ...kids), close: () => dialog.open && dialog.close() };
  dialog.addEventListener("close", () => (ends.forEach((f) => f()), dialog.remove()));
  dialog.addEventListener("cancel", (e) => s.busy && e.preventDefault());
  dialog.addEventListener("click", (e) => e.target === dialog && !s.busy && !s.keep && dialog.close());
  dialog.showModal();
  return s;
}
/* Every student with a tick. onChange(names) after each tap. */
function whoList(chosen, onChange) {
  const box = el("div", "cc-coaches"), on = new Set(chosen);
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", "Who sees it");
  box.append(...students.map((name) => {
    const b = button("", "cc-who", () => (on.has(name) ? on.delete(name) : on.add(name), mark(), onChange(students.filter((s) => on.has(s)))));
    const words = el("span", "cc-who-words"), tick = el("i"), av = el("span", "sf-av", name.slice(0, 1).toUpperCase());
    av.setAttribute("aria-hidden", "true");
    tick.setAttribute("aria-hidden", "true");
    words.append(el("b", null, name));
    b.append(av, words, tick);
    b.setAttribute("role", "checkbox");
    const mark = () => {
      b.classList.toggle("is-on", on.has(name));
      b.setAttribute("aria-checked", String(on.has(name)));
      tick.textContent = on.has(name) ? "✓" : "";
    };
    mark();
    return b;
  }));
  return box;
}
/* ---------- a new one ---------- */

async function openSheet(file) {
  const s = sheet("Show a skill"), url = URL.createObjectURL(file), small = el("video", "offstage"), video = el("video");
  document.body.append(small);
  s.onClose(() => {
    stop.abort();
    for (const v of [video, small]) (v.pause(), v.removeAttribute("src"), v.load(), v.remove());
    URL.revokeObjectURL(url);
  });
  let stop = new AbortController();
  s.fill(el("p", "note", "Opening your video…"));
  const cant = (text) => s.fill(el("p", null, text), button("Close", "btn btn--plain", s.close));

  const parts = await Promise.all([import("./mp4.js"), import("./shrink.js"), import("./trim.js"), import("./moves.js")]).catch(() => null);
  if (!s.dialog.open) return;
  if (!parts) return cant("This page couldn't load everything it needs. Check your signal and try again.");
  const [{ readMovie }, { makeShow, canRedraw, stillAt, wakeVideo, seek }, { trimStrip, snapTo }, { makeMoves, stillTime, whenStopped }] = parts;
  const track = await readMovie(file);
  if (!s.dialog.open) return;
  if (!track) return cant("This couldn't be read as a video. Videos from your phone's camera work best.");
  const redraws = await canRedraw(track);
  try {
    await Promise.all([wakeVideo(video, url), wakeVideo(small, url)]);
  } catch {
    return s.dialog.open ? cant("This device can't play that video, so you couldn't look at it before sending. Try from the phone that filmed it.") : undefined;
  }
  if (!s.dialog.open) return;

  /* The video and its trim. Tapping the picture plays the chosen part. */
  const look = button("", "cs-look", () => (video.paused ? video.play().catch(() => {}) : video.pause())), chosen = el("span", "cc-tag");
  look.setAttribute("aria-label", "Play or pause the chosen part");
  look.append(video, chosen);
  let part = null;
  video.addEventListener("timeupdate", () => part && !video.paused && (video.currentTime >= part.to || video.currentTime < part.from - 0.3) && (video.currentTime = part.from));
  const whole = track.samples.filter((x) => x.key && x.pts >= -1e-6 && x.pts < track.seconds - 0.05).map((x) => Math.max(0, x.pts)).sort((a, b) => a - b);
  const early = whole.filter((k) => k <= track.seconds - 1), keys = early.length ? early : whole.slice(0, 1); // a second is left after it
  /* A trimmed video whose only whole picture is in the part trimmed off: cutting it would send that part too. */
  if (!redraws && !keys.length) return cant("This browser can't cut that video without sending more than you chose. Try from the phone that filmed it.");
  let drawing = 0;
  const trim = trimStrip({
    seconds: track.seconds, snap: redraws ? null : snapTo(keys),
    onChange: (p, where) => {
      part = p;
      chosen.textContent = `${secondsOf(p.to - p.from)} chosen`;
      video.pause();
      video.currentTime = where;
    },
    pictures: async (times, draw) => {
      const mine = ++drawing;
      for (const [i, t] of times.entries()) {
        await seek(small, t);
        if (mine !== drawing || !s.dialog.open) return;
        draw(i, small, small.videoWidth, small.videoHeight);
      }
    },
  });

  const pick = el("select", "cl-select");
  pick.id = "cs-skill";
  const ofLevel = (l) => pick.replaceChildren(new Option("Choose a skill", ""), ...l.skillIds.map((id) => new Option(skills.get(id).name, id)));
  const level = levelPicker(levels, readFirstDay().level || DEFAULT_LEVEL, ofLevel);
  ofLevel(level.level());
  const pickLabel = el("label", "cc-lab", "Which skill");
  pickLabel.htmlFor = "cs-skill";

  let cues = [], to = students.length === 1 ? [...students] : [];
  const chips = el("div", "cl-chips");
  chips.setAttribute("role", "group");
  chips.setAttribute("aria-label", "Watch for, up to 3");
  const drawChips = () => {
    const had = [...chips.children].indexOf(document.activeElement);
    chips.replaceChildren(...PICKS.map((p) => {
      const on = cues.includes(p), b = button(p, "cl-chip", () => ((cues = on ? cues.filter((x) => x !== p) : [...cues, p].slice(0, 3)), drawChips()));
      b.setAttribute("aria-pressed", String(on));
      b.disabled = !on && cues.length >= 3;
      return b;
    }));
    chips.children[had]?.focus({ preventScroll: true });
  };
  drawChips();

  const warn = el("div", "cc-warn"), first = el("p");
  first.append(el("b", null, "Look before you send: "), "is anyone else in the background? Only send clips of you.");
  warn.append(first, el("p", null, "It has no sound, and never says which rink. Nobody can download it here, but a screen can always be filmed."));

  const msg = el("p", "note"), bar = el("div", "cs-bar"), fill = el("i"), acts = el("div", "cc-acts");
  msg.setAttribute("role", "status");
  bar.hidden = true;
  bar.setAttribute("aria-hidden", "true");
  bar.append(fill);
  const go = button("", "btn", () => send());
  const not = button("Not now", "btn btn--plain", () => (s.busy ? (stop.abort(), progress("Stopping…")) : s.close()));
  const label = () => {
    go.textContent = to.length ? `Show it to ${to.length} ${to.length === 1 ? "student" : "students"}` : "Choose who sees it";
    go.disabled = !to.length;
  };
  label();
  acts.append(not, go);
  const who = whoList(to, (names) => ((to = names), label()));
  s.keep = true;
  s.fill(look, trim.el, pickLabel, level.box, pick, el("p", "cc-lab", "Watch for, up to 3"), chips, el("p", "cc-lab", "Who sees it"), who, warn, msg, bar, acts);

  const progress = (text, f = null) => {
    msg.textContent = f == null ? text : `${text} ${Math.round(f * 100)}%`;
    bar.hidden = f == null;
    fill.style.width = `${Math.round((f || 0) * 100)}%`;
    /* The bar pushes the buttons down: Stop stays where it can be tapped. */
    if (s.busy) acts.scrollIntoView({ block: "nearest" });
  };
  const lock = (on) => {
    s.busy = on;
    for (const x of [trim.el, level.box, pick, chips, who]) x.toggleAttribute("inert", on);
    go.disabled = on;
    not.textContent = on ? "Stop" : "Not now";
  };

  async function send() {
    if (s.busy || !to.length) return;
    if (!pick.value) return (msg.textContent = "Choose which skill it is."), pick.focus();
    stop = new AbortController();
    const signal = stop.signal, stopped = whenStopped(signal), skill = pick.value, names = [...to], chosenPart = { ...part };
    video.pause();
    lock(true);
    let id = null, awake = null, asked = null;
    const halt = () => { if (signal.aborted) throw new DOMException("Stopped", "AbortError"); };
    try {
      awake = await navigator.wakeLock?.request("screen").catch(() => null);
      const { made, moves } = await makeMoves({ file, track, part: chosenPart, redraws, makeShow, signal, say: progress });
      halt();
      progress("Making it smaller…", 1);
      const still = await Promise.race([stillAt(made, stillTime(moves, made.seconds)).catch(() => { throw refused("type"); }), stopped]);
      halt();
      progress("Sending…", 0);
      asked = clipCall("show-start", { skill, bytes: made.bytes, seconds: made.seconds, fps: made.fps, cues, students: names, moves });
      const r = await Promise.race([asked, stopped]);
      asked = null;
      if (!r?.ok) throw refused(r?.why || "server");
      id = r.id;
      halt();
      const arrived = await upload(r.upload, made.blob, (f) => progress("Sending…", f), signal);
      halt();
      if (!arrived) throw refused("missing");
      progress("Checking it arrived safely…");
      let done = null;
      for (let k = 0; k < 3 && !signal.aborted && !done?.ok && (!done || noWord(done)); k++) done = await clipCall("show-done", { id, still });
      halt();
      /* An answer lost on its way: the list says whether it went (asked again, the server only says there's nothing left to
         do). With no signal for that either, nobody knows yet. */
      if (!done?.ok) {
        const now = await gameCall("shows_by_me");
        halt();
        if (!Array.isArray(now?.shows) && (noWord(done) || done.why === "gone")) throw refused("maybe");
        if (!now?.shows?.some((x) => x.id === id)) throw refused(done?.why || "server");
      }
      s.busy = false;
      s.close();
      $("cs-msg").textContent = `Shown to ${and(names)}. It's on their ${nameOf(skill).replace(/\s*\([^)]*\)\s*$/, "")} card.`;
      await list();
      $("cs-msg").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
    } catch (e) {
      /* Stopped before the server said which one it is: deleted when it does. */
      asked?.then((x) => x?.id && clipCall("show-delete", { id: x.id }));
      const off = id && e.why !== "maybe" ? await clipCall("show-delete", { id }) : null;
      const left = Boolean(off && !off.ok && off.why); // no answer: it may still be there
      progress(e.name === "AbortError" ? (left ? sayShow("stopped") : "Stopped. Nothing was sent.") : left ? sayShow("maybe") : e.why ? sayShow(e.why) : "This video couldn't be made ready. Try fewer seconds, or another video.");
      if (left || e.why === "maybe") list();
      lock(false);
      label();
    } finally {
      awake?.release().catch(() => {});
    }
  }
}

/* ---------- one already shown ---------- */

async function openShow(show) {
  const s = sheet(nameOf(show.skill)), msg = el("p", "note");
  let duo = null, now = [...show.students], was = [...show.students];
  const same = () => now.length === was.length && now.every((n) => was.includes(n));
  s.onClose(() => duo?.close());
  msg.setAttribute("role", "status");
  s.fill(el("p", "note", "Opening…"));
  const got = await Promise.all([import("./duo.js"), import("../skill/outfit.js"), gameCall("show_detail", { p_id: show.id })]).catch(() => null);
  const worn = got && (await got[1].myOutfit(gameCall).catch(() => null))?.worn;
  if (!s.dialog.open) return;
  const [{ makeDuo, cueChips } = {}, , r] = got || [];
  if (!r?.ok) return s.fill(el("p", null, r?.error || !r ? "It couldn't be opened. Check your signal and try again." : sayShow(r.why || "show")), button("Close", "btn btn--plain", s.close));
  duo = makeDuo(show, { moves: r.moves, outfit: worn, whose: "Your video", yours: "Your skater" });
  const save = button("Save who sees it", "btn", async () => {
    save.disabled = true;
    /* What was sent, not what's ticked by the time the answer comes: it could say "Nobody sees it" while someone did
       (2026-12-26). */
    const sent = [...now], x = await gameCall("show_who", { p_id: show.id, p_students: sent });
    if (x?.ok) was = sent;
    save.disabled = same();
    msg.textContent = x?.ok ? (sent.length ? `Saved. ${and(sent)} ${sent.length === 1 ? "sees" : "see"} it.` : "Saved. Nobody sees it now.") : sayShow(x?.why);
    if (x?.ok) list();
  });
  save.disabled = true;
  const del = button("Delete this video", "btn btn--plain cc-del", async () => {
    if (!(await askFirst(del, "Delete this video?", "It's gone from every student's card at once, and it can't be brought back.", "Delete"))) return;
    del.disabled = true;
    const x = await clipCall("show-delete", { id: show.id });
    if (!x?.ok) return (del.disabled = false), (msg.textContent = sayShow(x?.why));
    s.close();
    $("cs-msg").textContent = "Deleted, and gone from every student's card.";
    list();
  });
  const who = whoList(now, (names) => ((now = names), (save.disabled = same())));
  const acts = el("div", "cc-acts");
  acts.append(del, save);
  s.fill(duo.el, ...(show.cues?.length ? [el("p", "cc-lab", "Watch for"), cueChips(show.cues)] : []), el("p", "cc-lab", "Who sees it"), who, msg, acts, button("Close", "btn btn--plain", s.close));
}
