/* Jump Lab on the phone: choose a clip, check it, find the jump, tap yourself, track, replay, and save. The clip is opened
   with a local address (blob:) and never sent anywhere; the page can only connect to its own site anyway. */

import { measureFrameRate, frameRateVerdict, trackWindow } from "./jump/clip.js";
import { readTiming } from "./jump/container.js";
import { countJump, skaterShare, turnsText } from "./jump/turns.js";
import { saveJump, listJumps, deleteJump, deleteAll, keepStorage } from "./jump/history.js";

const $ = (id) => document.getElementById(id);
const video = $("video");
const state = { file: null, url: null, fps: 60, rough: false, from: 0, to: 0, data: null, result: null, at: 0, bones: true, speed: 0.25, playing: false, stop: null };

const show = (id, on = true) => ($(id).hidden = !on);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

/* ---------- drawing ---------- */

/* Size a canvas to the clip's shape at the width it is shown, sharp on high-density screens. */
function fit(canvas) {
  const w = canvas.parentElement.clientWidth || 320, ratio = video.videoHeight / video.videoWidth || 9 / 16;
  const h = Math.min(Math.round(w * ratio), Math.round(window.innerHeight * 0.62));
  const cssW = Math.round(h / ratio), dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.style.width = cssW + "px";
  canvas.style.height = h + "px";
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(h * dpr);
  return canvas.getContext("2d");
}

let CONNECTIONS = null; // filled in once the tracker loads

function drawFrame(canvas, { person = null, others = [], label = "" } = {}) {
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
  if (person && CONNECTIONS) {
    g.lineWidth = lw * 1.4;
    g.strokeStyle = "#7fd0ff";
    for (const { start, end } of CONNECTIONS) {
      if (start < 11 || end < 11) continue;
      const a = person[start], b = person[end];
      if (a[2] < 0.3 || b[2] < 0.3) continue;
      g.beginPath();
      g.moveTo(a[0] * W, a[1] * H);
      g.lineTo(b[0] * W, b[1] * H);
      g.stroke();
    }
    person.forEach((k, n) => {
      if (n < 11 || k[2] < 0.3) return;
      g.fillStyle = n % 2 ? "#ffd36b" : "#ffffff";
      g.beginPath();
      g.arc(k[0] * W, k[1] * H, lw * 1.8, 0, Math.PI * 2);
      g.fill();
    });
  }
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

$("file").addEventListener("change", async () => {
  const file = $("file").files[0];
  if (!file) return;
  reset();
  state.file = file;
  state.url = URL.createObjectURL(file);
  $("clip-facts").textContent = "Opening the clip…";
  video.src = state.url;
  try {
    await new Promise((resolve, reject) => {
      video.onloadeddata = resolve;
      video.onerror = () => reject(new Error("This phone can't play that clip."));
    });
  } catch (err) {
    $("clip-facts").textContent = err.message;
    return;
  }
  $("clip-facts").textContent = "Reading the frame rate…";
  /* The exact rate from the file's own timing table; if it has none, time the frames as it plays. */
  const timing = await readTiming(file);
  let fps = timing ? timing.fps : null;
  if (!fps) {
    /* Timing frames needs the video on screen, so it shows small while it plays. */
    $("clip-facts").textContent = "Timing the frames…";
    video.classList.add("measuring");
    video.hidden = false;
    fps = await measureFrameRate(video);
    video.hidden = true;
    video.classList.remove("measuring");
  }
  const verdict = frameRateVerdict(fps);
  state.fps = fps && fps > 20 ? fps : 60;
  state.rough = verdict.rough;
  $("clip-facts").textContent = `${verdict.text} ${video.duration.toFixed(1)} seconds long.`;
  $("clip-facts").className = "result " + (verdict.ok ? "ok" : "no");
  if (!verdict.ok) {
    $("rate-text").textContent = verdict.text;
    const answer = await new Promise((resolve) => {
      $("rate-dialog").onclose = () => resolve($("rate-dialog").returnValue);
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
});

function reset() {
  state.stop?.abort();
  if (state.url) URL.revokeObjectURL(state.url);
  Object.assign(state, { file: null, url: null, data: null, result: null, playing: false });
  for (const id of ["step-find", "step-who", "step-track", "step-replay", "step-result", "step-save"]) show(id, false);
  $("save-msg").textContent = "";
}

/* ---------- 2. find the jump ---------- */

async function startFind() {
  show("step-find");
  const slider = $("find-at");
  slider.max = Math.max(1, Math.floor(video.duration * state.fps) - 1);
  slider.value = 0;
  fit($("find-canvas"));
  await showFind();
}

let finding = false, wanted = null;
async function showFind() {
  wanted = +$("find-at").value;
  if (finding) return;
  finding = true;
  while (wanted != null) {
    const i = wanted;
    wanted = null;
    await seekTo((i + 0.5) / state.fps);
    drawFrame($("find-canvas"), { label: `${((i + 0.5) / state.fps).toFixed(2)} s` });
    const w = trackWindow(i / state.fps, video.duration, state.fps);
    $("find-window").textContent = `Measures ${w.seconds.toFixed(1)} seconds, ${w.to - w.from} frames, from ${(w.from / state.fps).toFixed(2)} s.`;
  }
  finding = false;
}
$("find-at").addEventListener("input", showFind);

$("find-go").addEventListener("click", async () => {
  const w = trackWindow(+$("find-at").value / state.fps, video.duration, state.fps);
  state.from = w.from;
  state.to = w.to;
  await startWho();
});

/* ---------- 3. tap yourself ---------- */

let found = [];
async function startWho() {
  show("step-who");
  $("step-who").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  const canvas = $("who-canvas");
  fit(canvas);
  $("who-note").textContent = "Getting body tracking ready. The first time, this downloads about 24 MB, which your phone then keeps.";
  try {
    const tracker = await import("./jump/tracker.js");
    CONNECTIONS = tracker.CONNECTIONS;
    found = await tracker.findPeople(video, (state.from + 0.5) / state.fps);
  } catch (err) {
    $("who-note").textContent = "Body tracking couldn't start: " + err.message;
    return;
  }
  drawFrame(canvas, { others: found });
  if (!found.length) {
    $("who-note").textContent = "Nobody was found in this frame. Go back to step 2 and start a little earlier or later.";
    return;
  }
  if (found.length === 1) {
    $("who-note").textContent = "One person found. Tap them to start, or start a little earlier or later in step 2.";
  } else {
    $("who-note").textContent = `${found.length} people found. Tap yourself.`;
  }
}

$("who-canvas").addEventListener("click", async (e) => {
  if (!found.length) return;
  const r = e.currentTarget.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  const { nearest, hipCentre } = await import("./jump/tracker.js");
  const pick = nearest(found, x, y);
  if (!pick) return;
  found = [];
  await runTracking(hipCentre(pick.person.p));
});

/* ---------- 4. track ---------- */

async function runTracking(target) {
  show("step-track");
  show("step-replay", false);
  show("step-result", false);
  show("step-save", false);
  const total = state.to - state.from, bar = $("track-bar");
  bar.max = total;
  bar.value = 0;
  state.stop = new AbortController();
  const t0 = performance.now();
  try {
    const { track } = await import("./jump/tracker.js");
    state.data = await track(video, {
      fps: state.fps, from: state.from, to: state.to, target, signal: state.stop.signal,
      onProgress: (done, all) => {
        bar.value = done;
        const each = (performance.now() - t0) / done, left = Math.round(((all - done) * each) / 1000);
        $("track-note").textContent = `Frame ${done} of ${all}. About ${left} seconds left.`;
      },
    });
  } catch (err) {
    $("track-note").textContent = err.name === "AbortError" ? "Stopped." : "Tracking stopped: " + err.message;
    return;
  }
  show("step-track", false);
  state.result = countJump(state.data.frames, state.data);
  showResult();
  startReplay();
  show("step-save");
}
$("track-stop").addEventListener("click", () => state.stop?.abort());

/* ---------- 5. replay ---------- */

function frameAt(i) {
  return state.data.frames[i - state.from] || null;
}

async function showReplay(i) {
  state.at = Math.max(state.from, Math.min(state.to - 1, i));
  $("replay-at").value = state.at;
  await seekTo((state.at + 0.5) / state.fps);
  paintReplay(state.at);
}

function paintReplay(i) {
  const f = frameAt(i), r = state.result;
  const inAir = r && i >= r.from && i <= r.to;
  drawFrame($("replay-canvas"), { person: state.bones && f ? f.p : null, label: `${((i + 0.5) / state.fps).toFixed(2)} s${inAir ? "  in the air" : ""}` });
  $("replay-frame").textContent = `Frame ${i - state.from + 1} of ${state.to - state.from}${f && f.p ? "" : ". No body found in this frame"}.`;
}

function startReplay() {
  show("step-replay");
  fit($("replay-canvas"));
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
for (const b of document.querySelectorAll("[data-speed]")) {
  b.addEventListener("click", () => {
    state.speed = +b.dataset.speed;
    for (const o of document.querySelectorAll("[data-speed]")) o.setAttribute("aria-pressed", String(o === b));
    video.playbackRate = state.speed;
  });
}

function pause() {
  state.playing = false;
  video.pause();
  $("replay-play").textContent = "Play";
}

$("replay-play").addEventListener("click", async () => {
  if (state.playing) return pause();
  if (state.at >= state.to - 1) await showReplay(state.from);
  state.playing = true;
  $("replay-play").textContent = "Pause";
  video.playbackRate = state.speed;
  const onFrame = (_now, meta) => {
    if (!state.playing) return;
    const i = Math.floor(meta.mediaTime * state.fps);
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
  video.play().catch(pause);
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
  };
  const found = d.frames.filter((f) => f.p).length, share = skaterShare(d.frames, d);
  add("Turns", r ? `between ${turnsText(r.low)} and ${turnsText(r.high)}` : "no jump found", r ? "Likely, still being tested." : "Try starting a little earlier, with your whole body in the picture.");
  add("Frame rate", `${Math.round(state.fps)} frames a second`, state.rough ? "Under 60, so these numbers are rough." : "");
  add("Body found", `in ${Math.round((100 * found) / d.frames.length)}% of frames`);
  if (share != null) add("Your size in the picture", `${Math.round(share * 100)}% of its height`, share < 0.25 ? "Closer is better: aim for at least a quarter." : "");
  add("Tracking speed", `${d.msPerFrame} ms a frame on this phone`);
  add("Time in the air, height, landing", "not measured yet");
}

/* ---------- save and history ---------- */

let outcome = null;
for (const b of document.querySelectorAll("[data-outcome]")) {
  b.addEventListener("click", () => {
    outcome = b.dataset.outcome;
    for (const o of document.querySelectorAll("[data-outcome]")) o.setAttribute("aria-checked", String(o === b));
  });
}

const JUMPS = { waltz: "Waltz jump", "toe-loop": "Toe loop", salchow: "Salchow", loop: "Loop", flip: "Flip", lutz: "Lutz", axel: "Axel", other: "Another jump" };
const LEVELS = { 1: "Single", 2: "Double", 3: "Triple", 4: "Quad" };
const OUTCOMES = { landed: "Landed", "two-footed": "Two-footed", "stepped-out": "Stepped out", "under-rotated": "Under-rotated", popped: "Popped", fell: "Fell" };
const triedTurns = (jump, level) => (jump === "waltz" ? 0.5 : level + (jump === "axel" ? 0.5 : 0));

$("save-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const jump = $("save-jump").value, level = +$("save-level").value;
  if (!jump) return ($("save-msg").textContent = "Choose which jump it was.");
  if (!outcome) return ($("save-msg").textContent = "Choose how it went.");
  const r = state.result, d = state.data;
  const record = {
    savedAt: new Date().toISOString(),
    jump, level, tried: triedTurns(jump, level), outcome,
    note: $("save-note").value.trim().slice(0, 200),
    measured: {
      fps: Math.round(state.fps * 100) / 100, rough: state.rough,
      turnsLow: r ? r.low : null, turnsHigh: r ? r.high : null, turns: r ? Math.round(r.turns * 100) / 100 : null,
      share: skaterShare(d.frames, d), msPerFrame: d.msPerFrame,
    },
    points: { w: d.w, h: d.h, fps: d.fps, from: d.from, frames: d.frames.map((f) => f.p) },
  };
  try {
    await saveJump(record, $("save-clip").checked ? state.file : null);
    keepStorage();
    $("save-msg").textContent = "Saved on this phone.";
    renderHistory();
  } catch (err) {
    $("save-msg").textContent = "It couldn't be saved: " + err.message;
  }
});

async function renderHistory() {
  const box = $("history");
  let jumps = [];
  try {
    jumps = await listJumps();
  } catch {
    box.replaceChildren(el("p", "note", "This browser isn't letting Jump Lab keep a history (a private window does this)."));
    return;
  }
  show("history-clear", jumps.length > 0);
  if (!jumps.length) return box.replaceChildren(el("p", "note", "Nothing saved yet."));
  box.replaceChildren(...jumps.map((j) => {
    const item = el("article", "jumprow");
    const name = j.jump === "waltz" ? JUMPS.waltz : `${LEVELS[j.level]} ${JUMPS[j.jump].toLowerCase()}`;
    item.append(el("h3", null, name));
    const when = new Date(j.savedAt).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    item.append(el("p", "dim", `${OUTCOMES[j.outcome]} · ${when}`));
    const m = j.measured;
    item.append(el("p", "note", m.turnsLow != null ? `Jump Lab counted between ${turnsText(m.turnsLow)} and ${turnsText(m.turnsHigh)} turns${m.rough ? " (rough)" : ""}. Tried: ${turnsText(j.tried)}.` : "Jump Lab found no jump in this clip."));
    if (j.note) item.append(el("p", null, j.note));
    const del = el("button", "btn btn--plain btn--small", "Delete");
    del.type = "button";
    del.addEventListener("click", async () => { await deleteJump(j.id); renderHistory(); });
    item.append(del);
    return item;
  }));
}

$("history-clear").addEventListener("click", async () => {
  if (!confirm("Delete every jump and clip Jump Lab keeps on this phone? This can't be undone.")) return;
  await deleteAll();
  renderHistory();
});

window.addEventListener("resize", () => {
  if (!$("step-replay").hidden && state.data) { fit($("replay-canvas")); paintReplay(state.at); }
});

renderHistory();
