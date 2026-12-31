/* Jump Lab (design/new-look-more-train.jpg and -desk.jpg, the owner's yes 2026-12-24): your jumps as pictures under the
   night rink, and one screen at a time for a new one: choose a clip, find the jump, tap yourself, then the replay with its
   turns, how it went, and Save. The clip is opened with a local address (blob:) and never sent anywhere; the page can only
   connect to its own site anyway. */

import { isWide } from "./frame/side.js";
import { onNewDay } from "./util.js";
import { measureFrameRate, frameRateVerdict, trackWindow } from "./jump/clip.js";
import { readTiming } from "./jump/container.js";
import { countJump, skaterShare, turnsText } from "./jump/turns.js";
import { saveJump, listJumpHeads, getJump, deleteJump, deleteAll, keepStorage } from "./jump/history.js";
import { createStatus } from "./jump/status.js";
import { drawSkeleton, bodyFrame, steadyTorso, placeGhost } from "./jump/draw.js";
import { getClip } from "./jump/history.js";
import { celebrate } from "./celebrate/celebrate.js";
import { buildUp, stampsFor, sinceLine, skillForJump, jumpForSkill, localDay } from "./celebrate/stamps.js";
import { fillPlaces, chosenPlace } from "./place.js";
import { cleanLog } from "./practice/log.js";
import { autoSync, syncSoon, forgetJump, deleteRemoteAll, inAccount } from "./account/auto.js";
import { bestOfEach, betterThan, bodiesIn, levelOf, sameJump } from "./jump/best.js";
import { JUMPS, KNOWN_TURNS, LEVELS, OUTCOMES, cardFor, dotOf, shortName, turnWord, turnWords, turnsOf } from "./jump/tiles.js";
import { loadSent, historyBits, keptNotes, coachLines, sentWords, whenChanged, openSendSheet, canSend, wasSent } from "./coachclip/send.js";
import { icon } from "./frame/icons.js";
import { skillPic } from "./home/tiles.js";
import { yourPictures } from "./skill/pictures.js";
import { askFirst } from "./frame/ask.js";

const $ = (id) => document.getElementById(id);
const video = $("video");
const status = createStatus();
let lastSaved = null;
const state = { openId: 0, file: null, url: null, fps: 60, measuredFps: null, rough: false, from: 0, to: 0, data: null, result: null, at: 0, bones: true, speed: 0.25, playing: false, stop: null, tracking: null, saving: false, savedId: null };

const show = (id, on = true) => ($(id).hidden = !on);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

/* ---------- one screen at a time ---------- */

/* What shows: "list" (your jumps), the steps of a new one ("find", "who", "jump"), or "saved" (one saved jump, #jump=<id>).
   A new one is #new in the address, so the phone's own Back goes to your jumps, and forward comes back to it. */
const TITLES = { list: "Jump Lab", find: "Find the jump", who: "Tap yourself", jump: "Your jump" };
const page = () => globalThis.location || { hash: "" };
let view = "list", step = null;
/* A jump or a new one opened from the list is one page further on, so going to the list goes back over it. Anything else
   (opened from Home, a jump just deleted) takes the list's place in the history: every Back used to land on the list again,
   and never left the page (2026-12-26). */
let deep = false, leaving = false;
function toAddress(at) {
  const h = globalThis.history;
  if (page().hash === at || (leaving && !at)) return;
  if (!h?.replaceState) return void (page().hash = at);
  if (!page().hash) return (deep = true), void (page().hash = at);
  if (!at && deep) return (leaving = true), h.back();
  h.replaceState(null, "", at || page().pathname);
  closeSaved(); // also on the way back to the list, or the same jump wouldn't open again
}
function go(to, title = TITLES[to]) {
  const was = view;
  view = to;
  if (to !== "list" && to !== "saved") step = to;
  document.body.dataset.view = to;
  $("jl-title").textContent = title;
  $("jl-back").hidden = to === "list";
  $("jl-home").hidden = to !== "list";
  const at = to === "list" ? "" : to === "saved" ? page().hash : "#new";
  toAddress(at);
  if (to === was) return;
  window.scrollTo?.(0, 0);
  if (was !== "list" || to !== "list") $("jl-title").focus?.({ preventScroll: true });
  if (to === "list") showYou();
}
/* Back, on the page itself: a step at a time, and straight to your jumps once it's saved. */
$("jl-back").addEventListener("click", () => {
  if (view === "jump" && state.savedId == null) return pause(), go("who");
  if (view === "who") return leaveWho(), go("find");
  pause();
  go("list");
});
function leaveWho() {
  whoRun++; // a search still running says nothing more
  if (state.tracking) state.tracking.abort();
  else status.finish(), hold(false);
}
function route() {
  const at = /^#jump=(\d+)$/.exec(page().hash);
  if (at) return openSaved(Number(at[1]));
  closeSaved();
  pause();
  go(page().hash === "#new" && state.file && step ? step : "list");
}

/* ---------- drawing ---------- */

/* Size a canvas to the clip's shape at the width it is shown, sharp on high-density screens. */
function fit(canvas, part = isWide() ? 0.6 : 0.48) {
  const w = canvas.parentElement.clientWidth || 320, ratio = video.videoHeight / video.videoWidth || 9 / 16;
  const h = Math.min(Math.round(w * ratio), Math.round(window.innerHeight * part));
  const cssW = Math.round(h / ratio), dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.style.width = cssW + "px";
  canvas.style.height = h + "px";
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(h * dpr);
  return canvas.getContext("2d");
}

function drawFrame(canvas, { person = null, ghost = null, others = [], label = "" } = {}) {
  const g = canvas.getContext("2d"), W = canvas.width, H = canvas.height;
  g.drawImage(video, 0, 0, W, H);
  const lw = Math.max(2, W / 220);
  for (const o of others) {
    g.strokeStyle = "rgba(255,255,255,0.9)";
    g.lineWidth = lw;
    g.setLineDash([lw * 3, lw * 2]);
    g.strokeRect(o.box[0] * W - 6, o.box[1] * H - 6, (o.box[2] - o.box[0]) * W + 12, (o.box[3] - o.box[1]) * H + 12);
    g.setLineDash([]);
  }
  const map = ([x, y]) => [x * W, y * H];
  if (ghost) drawSkeleton(g, ghost, map, { color: "rgba(244, 192, 78, 0.85)", joint: false, width: lw * 1.6 });
  if (person) drawSkeleton(g, person, map, { color: "#5ff0cc", dots: "#ffffff", width: lw * 1.4 });
  if (label) {
    g.font = `600 ${Math.round(W / 26)}px system-ui, sans-serif`;
    const pad = W / 60, th = W / 18;
    g.fillStyle = "rgba(0,0,0,0.6)";
    g.fillRect(0, 0, g.measureText(label).width + pad * 2, th);
    g.fillStyle = "#fff";
    g.fillText(label, pad, th * 0.72);
  }
}

const seekTo = (t) => new Promise((resolve) => {
  let done = false;
  const finish = () => { if (!done) { done = true; resolve(); } };
  video.onseeked = () => { requestAnimationFrame(finish); setTimeout(finish, 60); };
  setTimeout(finish, 1000);
  video.currentTime = Math.max(0, Math.min(t, (video.duration || 0) - 0.001));
});

/* ---------- 1. choose a clip ---------- */

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* Resolves when the video fires `event`; rejects with `message` on an error or after `ms`. */
function waitFor(event, ms, message) {
  return new Promise((resolve, reject) => {
    const finish = (fn, value) => {
      clearTimeout(timer);
      video.removeEventListener(event, ok);
      video.removeEventListener("error", bad);
      fn(value);
    };
    const ok = () => finish(resolve);
    const bad = () => finish(reject, new Error(message));
    const timer = setTimeout(bad, ms);
    video.addEventListener(event, ok);
    video.addEventListener("error", bad);
  });
}

function chooseAnother() {
  status.finish();
  reset();
  $("file").value = "";
  $("clip-facts").textContent = "";
  go("list"); // turning the picker down left a blank page (sweep 4, 2026-12-25)
  $("file").click();
}

$("file").addEventListener("change", () => {
  const file = $("file").files[0];
  $("file").value = ""; // so the same clip can be picked again, for another jump in it
  if (file) openClip(file);
});

async function openClip(file) {
  reset();
  const id = state.openId, stale = () => id !== state.openId;
  state.file = file;
  /* The note and how it went were about the last jump, and would be saved on this one unseen. Which jump, its level and the
     rink stay, for filming the same jump again (sweep 6, 2026-12-25). */
  $("save-note").value = "";
  outcome = null;
  for (const o of document.querySelectorAll("[data-outcome]")) o.setAttribute("aria-checked", "false");
  $("clip-facts").textContent = "";
  $("clip-facts").className = "result";
  status.start("Reading your clip's frame rate…", { retry: () => openClip(file), cancel: chooseAnother });
  /* The exact rate from the file's own timing table: only its headers are read, so this is quick. */
  const timing = await readTiming(file);
  if (stale()) return;
  /* When it was filmed: the clip's own header, else the file's date. A time within a few minutes of now is the moment the
     phone copied the clip for the page (iPhones do this), not when it was filmed, so it counts as unknown. */
  const filmed = timing?.created || (file.lastModified ? new Date(file.lastModified) : null);
  state.filmedKnown = !!filmed && Date.now() - filmed.getTime() > 10 * 60 * 1000 && filmedOk(filmed);
  state.filmed = state.filmedKnown ? filmed : new Date();
  status.say("Opening your clip on this device. Nothing is uploaded.");
  state.url = URL.createObjectURL(file);
  video.src = state.url;
  video.load();
  try {
    if (video.readyState < 1) await waitFor("loadedmetadata", 30000, "This device couldn't open that clip.");
    if (stale()) return;
    /* iPhone Safari shows no picture from a video until it has played, so it plays for a moment, silently. */
    await Promise.race([video.play().catch(() => {}), wait(3000)]);
    video.pause();
    await seekTo(0);
  } catch (err) {
    if (!stale()) status.fail(`${err.message} Try again, or choose another clip.`);
    return;
  }
  if (stale()) return;
  let fps = timing ? timing.fps : null;
  if (!fps) {
    /* No timing table (not an iPhone clip): time the frames as it plays. That needs the video on screen, so it shows small. */
    status.say("Timing the frames as your clip plays…");
    video.classList.add("measuring");
    fps = await measureFrameRate(video);
    video.classList.remove("measuring");
    if (stale()) return;
  }
  status.finish();
  const verdict = frameRateVerdict(fps);
  /* An unknown or very low rate is still stepped through as 60 frames a second, but only the rate measured (or none) is
     shown and saved, never 60 as if it had been measured (bug hunt, 2026-12-04). */
  state.measuredFps = fps || null;
  state.fps = fps && fps > 20 ? fps : 60;
  state.rough = verdict.rough;
  $("clip-facts").textContent = `${verdict.text} ${video.duration.toFixed(1)} seconds long.`;
  $("clip-facts").className = "result " + (verdict.ok ? "ok" : "no");
  if (!verdict.ok) {
    $("rate-title").textContent = fps ? `${Math.round(fps)} frames a second` : "Frame rate unknown";
    $("rate-text").textContent = fps ? "Jump Lab needs 60 to count turns well." : "It couldn't be measured on this device.";
    const answer = await new Promise((resolve) => {
      $("rate-dialog").onclose = () => resolve($("rate-dialog").returnValue);
      /* Closed without a button (Esc, or a back swipe), the pop-up keeps its last answer, which may be "Use it anyway"
         from the clip before (bug hunt, 2026-12-04). */
      $("rate-dialog").returnValue = "";
      $("rate-dialog").showModal();
    });
    if (answer !== "use") {
      reset();
      $("file").value = "";
      $("clip-facts").textContent = "Choose another clip.";
      return;
    }
  }
  startFind();
}

function reset() {
  /* Whatever was still running for the last clip (opening it, finding people, tracking) sees that the clip changed and
     ends quietly, so it can't open step 3 for the new clip at the old clip's time (bug hunt, 2026-12-04). */
  state.openId++;
  state.stop?.abort();
  dropResult();
  hold(false);
  if (state.url) URL.revokeObjectURL(state.url);
  Object.assign(state, { file: null, url: null, from: 0, to: 0, tracking: null });
  found = [];
  for (const id of ["step-find", "step-who"]) show(id, false);
}

/* The last tracking's jump, and the steps that show and save it. */
function dropResult() {
  pause();
  Object.assign(state, { data: null, result: null, savedId: null });
  for (const id of ["step-replay", "step-result", "step-save"]) show(id, false);
  $("save-msg").textContent = "";
}

/* While the tracker steps through the clip, step 2 can't move it: the wrong frames were measured, and "Start here" put the
   skeleton on other frames (sweep 3, 2026-12-23). */
function hold(on) {
  for (const id of ["find-at", "find-go"]) $(id).disabled = on;
}

/* ---------- 2. find the jump ---------- */

async function startFind() {
  show("step-find");
  go("find");
  const slider = $("find-at");
  slider.max = Math.max(1, Math.floor(video.duration * state.fps) - 1);
  slider.value = 0;
  fit($("find-canvas"));
  await showFind();
}

let finding = null, wanted = null;
function showFind() {
  wanted = +$("find-at").value;
  return (finding ||= showWanted().finally(() => (finding = null)));
}
async function showWanted() {
  while (wanted != null) {
    const i = wanted;
    wanted = null;
    await seekTo((i + 0.5) / state.fps);
    drawFrame($("find-canvas"), { label: `${((i + 0.5) / state.fps).toFixed(2)} s` });
    const w = trackWindow(i / state.fps, video.duration, state.fps);
    $("find-window").textContent = `Measures ${w.seconds.toFixed(1)} seconds, ${w.to - w.from} frames, from ${(w.from / state.fps).toFixed(2)} s.`;
  }
}
$("find-at").addEventListener("input", showFind);

$("find-go").addEventListener("click", async () => {
  if (state.tracking) return;
  dropResult(); // measured from the old start: it can't be replayed or saved against the new one
  const w = trackWindow(+$("find-at").value / state.fps, video.duration, state.fps);
  state.from = w.from;
  state.to = w.to;
  await startWho();
});

/* ---------- 3. tap yourself ---------- */

/* The people found in step 3. Kept after tracking, so the skater can scroll back and tap someone else (bug hunt,
   2026-12-04), and emptied by a new search or a new clip. */
let found = [], whoRun = 0;
async function startWho() {
  /* Only the latest search speaks: a new clip, or a second search (a double tap, "Try again"), quiets this one. */
  const id = state.openId, run = ++whoRun, stale = () => id !== state.openId || run !== whoRun;
  pause();
  found = [];
  show("step-who");
  go("who");
  const canvas = $("who-canvas");
  fit(canvas);
  $("who-note").textContent = "Getting body tracking ready…";
  status.start("Getting body tracking ready…", { slowAfterMs: 45000, retry: startWho, cancel: chooseAnother });
  try {
    const tracker = await import("./jump/tracker.js");
    if (stale()) return;
    await tracker.loadTracker({
      onProgress: (done, total) => {
        if (stale()) return;
        status.say(done < total ? "Downloading body tracking. Only the first time: your device keeps it." : "Starting body tracking…");
        status.progress(done, total, "MB");
      },
    });
    if (stale()) return;
    status.say("Looking for people in the picture…");
    hold(true);
    await finding;
    const people = await tracker.findPeople(video, (state.from + 0.5) / state.fps);
    if (stale()) return;
    hold(false);
    found = people;
  } catch (err) {
    if (stale()) return;
    hold(false);
    status.fail("Body tracking couldn't start: " + err.message);
    $("who-note").textContent = "Body tracking couldn't start.";
    return;
  }
  status.finish();
  drawFrame(canvas, { others: found });
  if (!found.length) {
    $("who-note").textContent = "Nobody was found in this frame. Go back and start a little earlier or later.";
    return;
  }
  if (found.length === 1) {
    $("who-note").textContent = "One person found. Tap them.";
  } else {
    $("who-note").textContent = `${found.length} people found. Tap yourself.`;
  }
}

$("who-canvas").addEventListener("click", async (e) => {
  if (!found.length || state.tracking) return;
  const r = e.currentTarget.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  const { nearest, hipCentre } = await import("./jump/tracker.js");
  const pick = nearest(found, x, y);
  if (!pick || state.tracking) return; // one tracking at a time: a double tap starts it once
  await runTracking(hipCentre(pick.person.p));
});

/* ---------- 4. track ---------- */

async function runTracking(target) {
  const id = state.openId, stale = () => id !== state.openId, stop = new AbortController();
  state.stop = state.tracking = stop;
  dropResult(); // and pauses: the tracker steps through the clip itself, and a replay left playing would fight it (bug hunt, 2026-12-04)
  hold(true);
  const total = state.to - state.from, t0 = performance.now();
  status.start("Tracking your body, frame by frame…", { slowAfterMs: Infinity, cancel: () => stop.abort(), cancelLabel: "Stop", actionsNow: true });
  status.progress(0, total, "frames");
  let data;
  try {
    const { track } = await import("./jump/tracker.js");
    await finding;
    data = await track(video, {
      fps: state.fps, from: state.from, to: state.to, target, signal: stop.signal,
      onProgress: (done, all) => {
        if (stale()) return;
        const left = Math.round((((performance.now() - t0) / done) * (all - done)) / 1000);
        status.say(`Tracking your body, frame by frame. About ${left} s left.`);
        status.progress(done, all, "frames");
      },
    });
  } catch (err) {
    /* Stopped because a new clip was chosen: that clip has the page now, so this ends quietly (bug hunt, 2026-12-04). */
    if (stale()) return;
    if (err.name === "AbortError") {
      status.finish();
      if (view === "who") startWho(); // so the skater can tap again, or go back
    } else status.fail("Tracking stopped: " + err.message, { retry: startWho, cancel: chooseAnother }); // not a Stop: a way on (bug hunt, 2026-12-04)
    return;
  } finally {
    if (state.tracking === stop) {
      state.tracking = null;
      hold(false);
    }
  }
  if (stale()) return;
  state.data = data;
  status.finish();
  state.result = countJump(state.data.frames, state.data);
  showResult();
  show("step-save");
  go("jump"); // on screen first, so the picture knows its room
  startReplay();
  /* One save for each tracking: a second tap on Save would keep the same jump twice (bug hunt, 2026-12-04). Deleting
     that saved jump allows it again (unsaved below). */
  unsaved();
  $("save-when").value = localStamp(state.filmed || new Date());
  $("save-when-note").hidden = !!state.filmedKnown;
  $("save-more").open = !state.filmedKnown;
}

/* ---------- 5. replay ---------- */

function frameAt(i) {
  return state.data.frames[i - state.from] || null;
}

async function showReplay(i) {
  state.at = Math.max(state.from, Math.min(state.to - 1, i));
  $("replay-at").value = state.at;
  const jump = state.data;
  await seekTo((state.at + 0.5) / state.fps);
  /* Another clip was chosen meanwhile: this jump is gone, and drawing it threw an error (GitHub's checks, 2026-12-22). */
  if (jump && state.data === jump) paintReplay(state.at);
}

/* The ghost's points for frame i: its frame at the same time after takeoff, placed on the skater's hips at the skater's size. */
let lastBody = null;
function ghostAt(i, f) {
  const gh = state.ghost;
  if (!gh) return null;
  const d = state.data, start = state.result ? state.result.from : state.from;
  const k = Math.round(((i - start) * gh.fps) / state.fps), gp = gh.frames[gh.airFrom + k];
  if (f && f.p) lastBody = bodyFrame(f.p, d.w, d.h);
  if (!gp || !lastBody || !state.torso) return null;
  return placeGhost(gp, { w: gh.w, h: gh.h, torso: gh.torso }, { hx: lastBody.hx, hy: lastBody.hy, torso: state.torso, w: d.w, h: d.h });
}

function paintReplay(i) {
  const f = frameAt(i), r = state.result;
  const inAir = r && i >= r.from && i <= r.to;
  drawFrame($("replay-canvas"), { person: state.bones && f ? f.p : null, ghost: ghostAt(i, f), label: `${((i + 0.5) / state.fps).toFixed(2)} s${inAir ? "  in the air" : ""}` });
  $("replay-frame").textContent = `Frame ${i - state.from + 1} of ${state.to - state.from}${f && f.p ? "" : ". No body found in this frame"}.`;
}

const REPLAY = () => (isWide() ? 0.58 : 0.42);
function startReplay() {
  show("step-replay");
  state.torso = steadyTorso(state.data.frames.map((f) => f.p), state.data.w, state.data.h);
  lastBody = null;
  fillGhosts();
  fit($("replay-canvas"), REPLAY());
  const slider = $("replay-at");
  slider.min = state.from;
  slider.max = state.to - 1;
  showReplay(state.result ? Math.max(state.from, state.result.from - Math.round(state.fps * 0.3)) : state.from);
}

$("replay-at").addEventListener("input", () => { pause(); showReplay(+$("replay-at").value); });
$("replay-back").addEventListener("click", () => { pause(); showReplay(state.at - 1); });
$("replay-fwd").addEventListener("click", () => { pause(); showReplay(state.at + 1); });
$("replay-bones").addEventListener("click", (e) => {
  state.bones = !state.bones;
  e.currentTarget.setAttribute("aria-pressed", String(state.bones));
  paintReplay(state.at);
});
/* A phone shows the one speed it's at, and a tap goes on to the next; a wide window has room for all four. */
const speeds = [...document.querySelectorAll("[data-speed]")];
for (const [k, b] of speeds.entries()) {
  b.addEventListener("click", () => {
    const to = !isWide() && b.getAttribute("aria-pressed") === "true" ? speeds[(k + 1) % speeds.length] : b;
    state.speed = +to.dataset.speed;
    for (const o of speeds) o.setAttribute("aria-pressed", String(o === to));
    if (to !== b) to.focus?.();
    video.playbackRate = state.speed;
  });
}

function pause() {
  state.playing = false;
  video.pause();
  $("replay-play").textContent = "Play";
}

let playRun = 0;
$("replay-play").addEventListener("click", async () => {
  if (state.playing) return pause();
  const run = ++playRun, on = () => state.playing && run === playRun;
  state.playing = true;
  $("replay-play").textContent = "Pause";
  /* From the start again after the end, and from the frame shown when step 2 has moved the clip since. */
  if (state.at >= state.to - 1) await showReplay(state.from);
  else if (Math.abs(video.currentTime - (state.at + 0.5) / state.fps) > 2 / state.fps) await showReplay(state.at);
  if (!on()) return;
  video.playbackRate = state.speed;
  /* A clip can run out before the last frame counted, which left the button on Pause (sweep 3, 2026-12-23). */
  video.onended = () => on() && (pause(), showReplay(state.to - 1));
  const onFrame = (_now, meta) => {
    if (!on()) return;
    /* A frame's time can come a hair early (browsers keep it in whole microseconds), so it is rounded to the nearest
       frame, not floored to the one before (bug hunt, 2026-12-04). */
    const i = Math.round(meta.mediaTime * state.fps);
    if (i >= state.to - 1) {
      pause();
      showReplay(state.to - 1);
      return;
    }
    state.at = i;
    $("replay-at").value = i;
    paintReplay(i);
    video.requestVideoFrameCallback(onFrame);
  };
  video.requestVideoFrameCallback(onFrame);
  video.play().catch(() => on() && pause());
});

/* ---------- what was measured ---------- */

function showResult() {
  show("step-result");
  const facts = $("facts"), r = state.result, d = state.data;
  facts.replaceChildren();
  const add = (term, value, note) => {
    facts.append(el("dt", null, term));
    const dd = el("dd", null, value);
    if (note) dd.append(el("span", "note", " " + note));
    facts.append(dd);
    return dd;
  };
  const found = d.frames.filter((f) => f.p).length, share = skaterShare(d.frames, d), foundPct = Math.round((100 * found) / d.frames.length);
  /* Say exactly what was and wasn't found: following the body, and finding the jump, are two different things. */
  let turnsNote;
  if (r && r.clear) turnsNote = "Likely, still being tested.";
  /* No fast turning at all, only a long stretch that looked like the air (bug hunt, 2026-12-04). */
  else if (r && r.seen === "long-air") turnsNote = "Rough: Jump Lab didn't see the fast turning of a jump. It counted turns over more than a second that looked like time in the air, so this may be a spin or a glide.";
  else if (r) turnsNote = "Rough: Jump Lab saw the fast turning, but not clearly when you left the ice and landed. That happens when you're small in the picture or filmed from above.";
  else if (foundPct < 50) turnsNote = `Jump Lab could follow your body in only ${foundPct}% of these frames, so it couldn't look for the jump. Filming closer, with your whole body in the picture, helps.`;
  else turnsNote = `Jump Lab followed your body (the skeleton, in ${foundPct}% of frames) but didn't see the fast turning of a jump in these frames. Try starting about a second before you take off. A half turn, as in a waltz jump, is too short for it to count: pick the waltz jump below and it's a half turn.`;
  const turns = add("Turns", "");
  /* Said again when the jump is picked: a waltz jump is always half a turn. */
  state.sayTurns = (jump) => {
    const known = KNOWN_TURNS[jump];
    bigTurns(r ? { turnsLow: r.low, turnsHigh: r.high, turns: r.turns } : null, jump);
    turns.replaceChildren(known ? turnsText(known) : r ? `between ${turnsText(r.low)} and ${turnsText(r.high)}` : "no jump found",
      el("span", "note", ` ${known ? `A ${JUMPS[jump].toLowerCase()} is always half a turn, so this comes from the jump you picked.` : turnsNote}`));
  };
  naming();
  const rate = state.measuredFps;
  add("Frame rate", rate ? `${Math.round(rate)} frames a second` : "couldn't be measured on this device", state.rough ? (rate ? "Under 60, so these numbers are rough." : "So these numbers are rough.") : "");
  add("Body tracked", `in ${foundPct}% of frames`);
  if (share != null) add("Your size in the picture", `${Math.round(share * 100)}% of its height`, share < 0.25 ? "Small, so the numbers are rougher. Filming closer helps: aim for at least a quarter of the picture's height." : "");
  add("Tracking speed", `${d.msPerFrame} ms a frame on this device`);
  add("Time in the air, height, landing", "not measured yet");
}

/* The big number, to the nearest half turn; how sure it is is said under "How it was measured". */
function bigTurns(m, jump) {
  const n = turnsOf(m, jump);
  $("turns-n").textContent = n == null ? "–" : turnsText(n);
  $("turns-u").textContent = n == null ? "no jump found" : turnWord(n);
}
/* Beside it: the jump that was picked, and whether it's the best one of its kind so far. */
function naming() {
  const jump = $("save-jump").value, level = levelOf(jump, +$("save-level").value || 1), r = state.result;
  $("turns-name").textContent = jump ? shortName({ jump, level }) : "";
  $("save-level").parentElement.hidden = !jump || jump === "waltz";
  state.sayTurns?.(jump);
  const now = { jump, level, tried: triedTurns(jump, level), outcome, measured: r ? { clear: r.clear, turns: r.turns } : {} };
  const others = historyCache.filter((j) => j.id !== state.savedId && sameJump(j, now) && bodiesIn(j));
  $("turns-best").textContent = jump && jump !== "other" && outcome === "landed" && others.length && betterThan(now, others) ? "Your best yet" : "";
}

/* ---------- save and history ---------- */

let outcome = null;
for (const b of document.querySelectorAll("[data-outcome]")) {
  b.addEventListener("click", () => {
    outcome = b.dataset.outcome;
    for (const o of document.querySelectorAll("[data-outcome]")) o.setAttribute("aria-checked", String(o === b));
    naming();
  });
}

const triedTurns = (jump, level) => (jump === "waltz" ? 0.5 : level + (jump === "axel" ? 0.5 : 0));

$("save-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  await save();
});
/* Resolves to whether the jump on the page is kept now. */
async function save() {
  if (state.saving || state.savedId != null) return false;
  /* A waltz jump has no levels: it is saved as one whatever the level picker shows (second look, 2026-12-05). */
  const jump = $("save-jump").value, level = levelOf(jump, +$("save-level").value);
  const no = (words) => (($("save-msg").textContent = words), false);
  if (!jump) return no("Choose which jump it was.");
  if (!outcome) return no("Choose how it went.");
  const typed = $("save-when").value, whenTyped = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(typed);
  if (whenTyped && !filmedOk(new Date(typed))) return ($("save-more").open = true), no("Check the date under When. It must be between 2000 and 2099.");
  const r = state.result, d = state.data, file = state.file;
  const record = {
    savedAt: new Date().toISOString(), syncId: crypto.randomUUID(),
    jump, level, tried: triedTurns(jump, level), outcome,
    note: $("save-note").value.trim().slice(0, 200),
    when: whenTyped ? typed : localStamp(new Date()),
    rink: chosenPlace($("save-rink"), $("save-rink-other")),
    measured: {
      fps: state.measuredFps ? Math.round(state.measuredFps * 100) / 100 : null, rough: state.rough,
      turnsLow: r ? r.low : null, turnsHigh: r ? r.high : null, turns: r ? Math.round(r.turns * 100) / 100 : null, clear: r ? r.clear : null,
      share: skaterShare(d.frames, d), msPerFrame: d.msPerFrame,
    },
    points: { w: d.w, h: d.h, fps: d.fps, from: d.from, frames: d.frames.map((f) => f.p) },
  };
  /* A first pays once, whichever comes first: not again when the practice log already has it landed, nor for "Another
     jump", which is many jumps (bug hunt, 2026-12-04). */
  const firstLanded = outcome === "landed" && jump !== "other" && !historyCache.some((j) => sameJump(j, record) && j.outcome === "landed") && !landedInPractice(jump, level);
  state.saving = true;
  $("save-go").disabled = true;
  try {
    const id = await saveJump(record, $("save-clip").checked ? file : null);
    /* Unless "Start here" or another clip dropped this jump while it was being kept. */
    const current = state.data === d;
    if (current) state.savedId = id;
    /* Send to your coach: the jump just saved, with the clip still open on this page (coachclip/send.js). */
    if (current) lastSaved = { record: { ...record, id }, file };
    sendButton();
    keepStorage();
    const sent = syncSoon({ onChanged: renderHistory });
    const kept = $("save-clip").checked;
    const said = firstLanded ? "Saved on this device. You landed your first one! Here's its card." : "Saved on this device.";
    $("save-msg").textContent = said;
    /* "Saved to your account" once the account has it (the owner, 2026-12-03). The clip never goes there. */
    sent.then((ok) => {
      if (ok && $("save-msg").textContent === said) $("save-msg").textContent = said.replace("Saved on this device.", kept ? "Saved to your account. The clip stays on this device." : "Saved to your account.");
    });
    await renderHistory();
    if (firstLanded) await celebrateJump({ ...record, id, hasClip: kept }, { liveClip: state.data === d });
    return current;
  } catch (err) {
    return no("It couldn't be saved: " + (err?.name === "QuotaExceededError" ? "this device is out of room." : err?.message || "this browser wouldn't keep it."));
  } finally {
    state.saving = false;
    $("save-go").disabled = state.savedId != null;
    $("save-go").textContent = state.savedId != null ? "Saved" : "Save";
  }
}

/* Coach: sends the jump on the page to a coach, saving it first; gone once it was sent (its own page says so then). */
function sendButton() {
  $("send-coach").hidden = !canSend() || Boolean(lastSaved && wasSent(lastSaved.record));
}

/* The jump just tracked may be saved (again): after a new tracking, or once its saved copy is deleted. */
function unsaved() {
  state.savedId = null;
  lastSaved = null;
  sendButton();
  $("save-go").disabled = false;
  $("save-go").textContent = "Save";
}

/* ---------- the ghost: your best of each jump ---------- */

/* In a sentence, and on a card, the single is said too: "First landed single toe loop!" */
const nameOf = (j) => (j.jump === "waltz" ? JUMPS.waltz : j.jump === "other" ? `Other ${LEVELS[j.level].toLowerCase()} jump` : `${LEVELS[j.level]} ${JUMPS[j.jump].toLowerCase()}`);
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

let historyCache = [];
/* Fills the Ghost menu. Returns true when the ghost being drawn is no longer offered (it was deleted, or a newer best
   took its place) and so was dropped too, not left on screen under a menu saying "None" (bug hunt, 2026-12-04). */
function fillGhosts() {
  const pick = $("ghost-pick"), keep = pick.value;
  pick.replaceChildren(el("option", null, "Ghost"));
  pick.firstChild.value = "";
  for (const j of bestOfEach(historyCache)) {
    const o = el("option", null, `Your best ${nameOf(j).toLowerCase()} (${OUTCOMES[j.outcome].toLowerCase()})`);
    o.value = String(j.id);
    pick.append(o);
  }
  const still = [...pick.options].some((o) => o.value === keep);
  pick.value = still ? keep : "";
  pick.parentElement.hidden = pick.options.length < 2; // none to lay over it yet
  if (still || !state.ghost) return false;
  state.ghost = null;
  ghostSays("");
  return true;
}

function ghostSays(words) {
  $("ghost-note").textContent = words;
  $("ghost-note").hidden = !words;
}
$("ghost-pick").addEventListener("change", async () => {
  const picked = $("ghost-pick").value;
  const j = picked && (await getJump(Number(picked)).catch(() => null));
  if ($("ghost-pick").value !== picked) return; // another was picked, or this one deleted, meanwhile
  state.ghost = null;
  if (j) {
    const pts = j.points, frames = pts.frames.map((p, k) => ({ i: pts.from + k, p }));
    const r = countJump(frames, pts);
    state.ghost = { w: pts.w, h: pts.h, fps: pts.fps, frames: pts.frames, airFrom: r ? r.from - pts.from : 0, torso: steadyTorso(pts.frames, pts.w, pts.h) };
    ghostSays(`Gold: your best ${nameOf(j).toLowerCase()}, lined up at takeoff and sized to you.${r ? "" : " Its takeoff wasn't found, so it starts at its first frame."}`);
  } else ghostSays("");
  if (state.data) paintReplay(state.at);
});

/* ---------- the celebration ---------- */

const localStamp = (d) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const whenText = (v) => {
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" })} · ${d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }).replace(/\s?([AP])M$/, (_, x) => ` ${x.toLowerCase()}m`)}`;
};
function practiceSessions() {
  try {
    return cleanLog(JSON.parse(localStorage.getItem("skatelodge.practice.v1") || "null")).sessions;
  } catch {
    return [];
  }
}

/* The account keeps filming times from 2000 to 2100 and refuses any other, which would stop every sync (bug hunt,
   2026-12-04). */
const filmedOk = (d) => d instanceof Date && d.getTime() >= Date.UTC(2000, 0, 1) && d.getTime() <= Date.UTC(2100, 0, 1);

/* Whether the practice log has this jump landed (only singles and the waltz jump are in its lists), under any of
   the skills that are the same jump (sweep 4, 2026-12-25), on any day or only on
   days before `beforeDay` ("YYYY-MM-DD"). */
function landedInPractice(jump, level, beforeDay = null, sessions = practiceSessions()) {
  if (!skillForJump(jump, level)) return false;
  return sessions.some((s) => (!beforeDay || s.date < beforeDay) && s.entries.some((e) => jumpForSkill(e.skillId) === jump && e.tries && e.tries.landed > 0));
}

/* Whether a saved landed jump is the first of its kind and level: none landed earlier in Jump Lab, nor on an earlier
   day in the practice log. Its milestone card says "First landed"; a later one's says "Landed" (bug hunt, 2026-12-04). */
function firstLandedOf(j, jumps, sessions) {
  const at = (x) => Date.parse(x.when || x.savedAt) || Date.parse(x.savedAt) || 0;
  const earlier = jumps.some((x) => x !== j && sameJump(x, j) && x.outcome === "landed" && (at(x) < at(j) || (at(x) === at(j) && x.savedAt < j.savedAt)));
  return !earlier && !landedInPractice(j.jump, j.level, localDay(j.when || j.savedAt), sessions);
}

/* A picture of the clip at frame `abs`: the clip just tracked, or one kept on the phone. */
async function framePicture(j, abs, liveClip) {
  const fps = j.points.fps;
  const grab = (v) => {
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d").drawImage(v, 0, 0);
    return c;
  };
  if (liveClip) {
    await seekTo((abs + 0.5) / fps);
    return grab(video);
  }
  const blob = await getClip(j.id);
  if (!blob) return null;
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.className = "offstage";
  document.body.append(v);
  v.src = URL.createObjectURL(blob);
  await new Promise((resolve) => ((v.onloadedmetadata = resolve), setTimeout(resolve, 8000)));
  await Promise.race([v.play().catch(() => {}), wait(2000)]);
  v.pause();
  await new Promise((resolve) => ((v.onseeked = resolve), (v.currentTime = (abs + 0.5) / fps), setTimeout(resolve, 2000)));
  const c = grab(v);
  URL.revokeObjectURL(v.src);
  v.remove();
  return c;
}

/* The celebration for a landed jump: its card, with when, where, the stamps and what built up to it. */
async function celebrateJump(j, { liveClip = false, heading, first = true } = {}) {
  const pts = j.points, frames = pts.frames, all = frames.map((p, k) => ({ i: pts.from + k, p }));
  const r = countJump(all, pts);
  let peak = r ? Math.round((r.from + r.to) / 2) - pts.from : Math.floor(frames.length / 2);
  while (peak > 0 && !frames[peak]) peak--;
  const when = j.when || j.savedAt;
  const built = buildUp({ skillId: skillForJump(j.jump, j.level), jump: j.jump, level: j.level, sessions: practiceSessions(), jumps: historyCache, when, savedAt: j.savedAt });
  const m = j.measured;
  const agrees = m.turnsLow != null && m.turnsLow <= j.tried && j.tried <= m.turnsHigh && m.clear !== false && !m.rough;
  await celebrate({
    heading: heading || `First landed ${nameOf(j).toLowerCase()}!`,
    name: `skate-lodge-${j.jump}-${first ? "first-" : ""}landed`,
    card: {
      /* Every landed jump can make its card again (the plan of 2026-11-26); only the first says "First landed" (bug
         hunt, 2026-12-04). */
      label: first ? "FIRST LANDED" : "LANDED",
      title: cap(nameOf(j)),
      when: whenText(when),
      rink: j.rink?.name || null,
      since: sinceLine(built),
      stamps: stampsFor("landed", built),
      measure: agrees ? `Jump Lab: ${turnsText(m.turnsLow)} to ${turnsText(m.turnsHigh)} turns · measured by Jump Lab, not judged` : null,
      moment: { frames, w: pts.w, h: pts.h, peak, from: r ? r.from - pts.from : null, to: r ? r.to - pts.from : null },
      emblem: "jump",
    },
    photo: liveClip || j.hasClip ? () => framePicture(j, pts.from + peak, liveClip) : null,
  });
}

/* Left open overnight: "Sent today" is yesterday now. Not under an open sheet. */
onNewDay(() => (document.querySelector?.("dialog[open]") ? false : renderHistory()));

/* Your jumps: a picture each, newest first, with your own skater doing it. A tap opens it. */
async function renderHistory() {
  const box = $("history");
  let jumps = [];
  try {
    jumps = await listJumpHeads();
  } catch {
    box.replaceChildren();
    $("history-note").textContent = "This browser isn't saving your jumps. Are you in a private window?";
    keptNotes($("cc-kept"));
    return;
  }
  historyCache = jumps;
  sendButton();
  keptNotes($("cc-kept"), jumps);
  const lines = coachLines();
  $("cc-lines").replaceChildren(...lines);
  $("cc-notes").hidden = !lines.length;
  if (state.data && fillGhosts() && !$("step-replay").hidden) paintReplay(state.at);
  if (state.data) naming();
  show("history-clear", jumps.length > 0);
  $("jl-n").textContent = String(jumps.length);
  $("jl-n").dataset.long = String(String(jumps.length).length);
  $("jl-u").textContent = jumps.length === 1 ? "jump" : "jumps";
  $("history-note").textContent = jumps.length ? "" : "Your first jump lands here.";
  $("history-all").hidden = jumps.length <= SOME;
  lastOnes();
  const pics = [];
  box.replaceChildren(...jumps.map((j, i) => {
    const li = el("li"), a = el("a", "jl-tile"), p = skillPic(cardFor(j.jump), i), words = el("small"), dot = el("i", "jl-dot"), turns = turnWords(j.measured, j.jump), went = OUTCOMES[j.outcome] || "", sent = sentWords(j);
    a.href = `#jump=${j.id}`;
    dot.dataset.o = String(dotOf(j.outcome));
    dot.setAttribute("aria-hidden", "true");
    words.append(dot, turns || went);
    words.append(el("span", "sr", `${turns ? `, ${went}` : ""}, ${new Date(j.when || j.savedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`));
    if (sent) {
      p.pic.append(Object.assign(el("span", "jl-sent"), { ariaHidden: "true" }));
      p.pic.children[p.pic.children.length - 1].append(icon("whistle"));
      words.append(el("span", "sr", `. ${sent}`));
    }
    a.append(p.pic, el("b", null, shortName(j)), words);
    li.append(a);
    pics.push({ img: p.img, id: cardFor(j.jump) });
    return li;
  }));
  if (globalThis.caches) yourPictures(pics.slice(0, SOME * 2)).then(() => yourPictures(pics.slice(SOME * 2))).catch(() => {});
  if (view === "list") showYou();
  if (savedSide) fillSaved();
}
const SOME = 9;
$("history-all").addEventListener("click", () => {
  const all = !$("history").classList.contains("is-all");
  $("history").classList[all ? "add" : "remove"]("is-all");
  $("history-all").textContent = all ? "See fewer" : "See all";
});

/* Your skater on the rink, doing the jump you filmed last, with the skeleton Jump Lab draws. */
let you = null, doing = null;
async function showYou() {
  const canvas = $("jl-you"), card = cardFor(historyCache[0]?.jump);
  if (!canvas.clientWidth || !globalThis.caches || doing === card) return;
  doing = card;
  const [{ moving }, { wornNow }] = await Promise.all([import("./skill/moving.js"), import("./skill/pictures.js")]);
  const next = await moving(canvas, { card, outfit: await wornNow(), sharp: 1.4 }).catch(() => null);
  if (doing !== card) return next?.stop();
  you?.stop();
  you = next;
}

/* ---------- one saved jump ---------- */

let savedJump = null, savedStage = null, savedSide = null, savedRun = 0;
function closeSaved() {
  savedRun++;
  savedStage?.close();
  savedJump = savedStage = savedSide = null;
  $("saved").hidden = true;
  $("saved").replaceChildren();
}
async function openSaved(id) {
  if (savedJump?.id === id) return;
  closeSaved();
  pause();
  const run = savedRun, whole = await getJump(id).catch(() => null);
  if (run !== savedRun) return;
  if (!whole) return go("list"); // deleted, here or in another tab
  savedJump = whole;
  go("saved", shortName(whole));
  const [{ savedView }, clip] = await Promise.all([import("./jump/saved.js"), whole.hasClip ? getClip(id).catch(() => null) : null]);
  if (run !== savedRun) return;
  const box = $("saved");
  box.hidden = false;
  savedSide = el("div", "jl-side");
  fillSaved();
  const made = await savedView(box, savedSide, whole, clip).catch(() => null);
  if (run !== savedRun) return made?.close();
  savedStage = made;
}
/* Everything beside its replay, again whenever your jumps, or what was sent to a coach, change. */
function fillSaved() {
  const j = historyCache.find((x) => x.id === savedJump.id), side = savedSide;
  if (!j || !side) return;
  const m = j.measured, turns = turnsOf(m, j.jump), line = el("p", "jl-big"), what = el("p", "jl-what"), kids = [];
  line.append(el("b", null, turns == null ? "–" : turnsText(turns)), " ", el("span", null, turns == null ? "no jump found" : turnWord(turns)));
  what.append(el("span", null, OUTCOMES[j.outcome]));
  const kind = historyCache.filter((x) => sameJump(x, j) && bodiesIn(x));
  if (j.outcome === "landed" && j.jump !== "other" && kind.length > 1 && bestOfEach(kind)[0]?.id === j.id) what.append(el("em", null, "Your best yet"));
  const top = el("div", "jl-turns");
  top.append(line, what);
  const when = new Date(j.when || j.savedAt).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const facts = el("div", "lk-card"), row = (a, b) => {
    const r = el("div", "lk-ln");
    r.append(el("span", "jl-k", a), el("span", "lk-end", b));
    return r;
  };
  facts.append(row("When", when), ...(j.rink?.name ? [row("Where", j.rink.name)] : []), ...(turns == null || KNOWN_TURNS[j.jump] ? [] : [row("Counted", `${turnsText(m.turnsLow)} to ${turnsText(m.turnsHigh)} turns${m.rough || m.clear === false ? ", rough" : ""}`)]), row("Tried", `${turnsText(j.tried)} ${turnWord(j.tried)}`), ...(j.note ? [row("Note", j.note)] : []));
  kids.push(top, facts);
  /* Sent to a coach, or Send to your coach (coachclip/send.js). */
  const bits = historyBits(j, () => (j.hasClip ? getClip(j.id) : Promise.resolve(lastSaved?.record.id === j.id ? lastSaved.file : null)));
  const acts = bits.filter((b) => b.tagName !== "SPAN");
  kids.push(...bits.filter((b) => b.tagName === "SPAN"));
  const two = el("div", "jl-two");
  two.append(...acts);
  /* "Another jump" is many jumps, so it has no card (bug hunt, 2026-12-04). */
  if (j.outcome === "landed" && j.jump !== "other" && bodiesIn(j)) {
    const card = el("button", "btn", "Milestone card");
    card.type = "button";
    card.addEventListener("click", async () => {
      const whole = await getJump(j.id).catch(() => null);
      if (whole) await celebrateJump(whole, { heading: "Your milestone", first: firstLandedOf(j, historyCache, practiceSessions()) });
      else renderHistory(); // deleted in another tab
    });
    two.append(card);
  }
  if (two.children.length) kids.push(two);
  const last = el("section", "lk-card jl-last");
  last.setAttribute("aria-label", "Compared with your last ones");
  nextTo(last, j.jump, j.level);
  const del = el("button", "jl-clear", "Delete");
  del.type = "button";
  del.addEventListener("click", async () => {
    if (!(await askFirst(del, `Delete this ${shortName(j).toLowerCase()}?`, "This can't be undone.", "Delete"))) return;
    closeSaved();
    go("list");
    await removeJump(j);
  });
  side.replaceChildren(...kids, last, del);
}

/* The last seven of one jump side by side (design/desktop/6-jump-lab.jpg, 2026-12-22). The bars are the turns Jump Lab
   counted, the same number as on the jump itself: height and time in the air aren't measured yet, so nothing here says they are. */
export function lastSeven(jumps, jump, level) {
  if (KNOWN_TURNS[jump]) return []; // the same number every time: nothing to compare
  return jumps.filter((j) => sameJump(j, { jump, level }) && j.measured?.turnsLow != null)
    .sort((a, b) => new Date(a.when || a.savedAt) - new Date(b.when || b.savedAt)).slice(-7)
    .map((j) => ({ n: turnsOf(j.measured), when: j.when || j.savedAt }));
}
async function nextTo(box, jump, level) {
  const seven = jump ? lastSeven(historyCache, jump, level) : [];
  box.hidden = seven.length < 2;
  if (box.hidden) return;
  const { bars } = await import("./practice/weekcard.js"), day = (v) => new Date(v).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const one = shortName({ jump, level });
  box.replaceChildren(el("h2", null, "Compared with your last ones"), bars(seven.map((x) => ({ n: x.n, show: turnsText(x.n), label: day(x.when), say: `${day(x.when)} ${turnsText(x.n)} turns` })), `Your last ${seven.length}: ${one}`), el("p", "note", `Turns counted, last ${seven.length}. Still being tested.`));
}
const lastOnes = () => nextTo($("last-ones"), state.data ? $("save-jump").value : "", Number($("save-level").value) || 1);
for (const id of ["save-jump", "save-level"]) $(id).addEventListener("change", () => (naming(), lastOnes()));

/* Deletes a jump from this phone, and from the account at the next sync. The sync id is the one kept on the phone: a sync
   may have given an older jump its id after this list was drawn, and without it the account would send the jump back
   (bug hunt, 2026-12-04). */
async function removeJump(listed) {
  const j = (await deleteJump(listed.id)) || listed;
  forgetJump(j.syncId);
  if (listed.id === state.savedId) unsaved();
  renderHistory();
}

$("history-clear").addEventListener("click", async () => {
  const account = await inAccount();
  if (!(await askFirst($("history-clear"), ...(account
    ? ["Delete every Jump Lab result?", "They're deleted from this device and from your account, and so is every clip on this device. This can't be undone."]
    : ["Delete every jump and clip?", "Everything Jump Lab keeps on this device is deleted. This can't be undone."]), "Delete it all"))) return;
  /* The phone's jumps and clips go inside the same step as the account's, so a sync can't start in between and send them
     back up (bug hunt, 2026-12-04). */
  if (!(await deleteRemoteAll("jumps", deleteAll))) return alert("Your account couldn't be reached, so nothing was deleted. Try again in a minute.");
  if (state.savedId != null) unsaved();
  try {
    localStorage.removeItem("skatelodge.lastRink.v1");
  } catch {}
  renderHistory();
});

window.addEventListener("resize", () => {
  if (view === "jump" && state.data) { fit($("replay-canvas"), REPLAY()); paintReplay(state.at); }
});
window.addEventListener("hashchange", () => {
  const was = leaving;
  leaving = false;
  deep = Boolean(page().hash);
  if (was && deep) (globalThis.history.replaceState(null, "", page().pathname), (deep = false));
  route();
});
$("how-open").addEventListener("click", () => $("how-dialog").showModal());
$("how-close").addEventListener("click", () => $("how-dialog").close());
$("how-dialog").addEventListener("click", (e) => e.target === $("how-dialog") && $("how-dialog").close());

for (const n of document.querySelectorAll("[data-ic]")) n.append(icon(n.dataset.ic));
renderHistory().then(route);
fillPlaces($("save-rink"), $("save-rink-other"));
/* What was sent to a coach, and their notes: the rows say so once the list is in. */
whenChanged(renderHistory);
loadSent().then(renderHistory).catch(() => {});
$("send-coach").addEventListener("click", async () => {
  if (lastSaved || (await save())) openSendSheet(lastSaved.record, async () => lastSaved.file);
});
/* Signed in: bring down jumps saved on other devices. */
autoSync({ onChanged: renderHistory });
