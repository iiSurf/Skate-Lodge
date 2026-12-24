/* The replay of a clip sent to a coach, for the coach and for the skater who sent it: the same as Jump Lab's (frame by
   frame, slow, the skeleton on or off), drawn into a canvas. The video plays from a link that works for 2 minutes, in a
   hidden video element with no controls, no download and no picture-in-picture; only the canvas shows. Skeleton only:
   the points on a plain ice-blue background, and no video at all. A coach's drawing is laid over the frame it was made on.
   Text goes on the page as text only. */

import { drawSkeleton } from "../jump/draw.js";
import { countJump } from "../jump/turns.js";

export const PENS = { blue: "#3b7bf6", coral: "#f0735a", gold: "#f2b636" };
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Draws a coach's strokes (points 0 to 1 across the frame) into a canvas of width W and height H. */
export function paintStrokes(g, strokes, W, H) {
  g.lineCap = g.lineJoin = "round";
  g.lineWidth = Math.max(3, W / 90);
  for (const s of strokes || []) {
    if (!s?.pts?.length || !PENS[s.pen]) continue;
    g.strokeStyle = PENS[s.pen];
    g.beginPath();
    s.pts.forEach(([x, y], k) => (k ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H)));
    g.stroke();
  }
}

/* The background of a frame with no picture: ice, a board line, as in the drawing. */
function paintIce(g, W, H) {
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#43577e");
  sky.addColorStop(0.5, "#5a6f97");
  sky.addColorStop(0.5, "#dfe8f1");
  sky.addColorStop(1, "#cfdbe8");
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  g.fillStyle = "#d9534f";
  g.fillRect(0, H * 0.5 - 3, W, 3);
}

/* A stage for one clip. clip: { kind, points: { w, h, fps, from, frames } }; getUrl() resolves to a watch link (video
   only); draw({ video, points, at, bones }), if given, paints each frame instead. Resolves once the first frame is drawn. */
export async function makeStage(clip, { getUrl = null, label = null, draw = null } = {}) {
  const pts = clip.points && Array.isArray(clip.points.frames) ? clip.points : { w: 9, h: 16, fps: 60, from: 0, frames: [] };
  const fps = Number(pts.fps) > 0 ? Number(pts.fps) : Number(clip.fps) || 60;
  const from = Math.max(0, Math.round(Number(pts.from) || 0));
  const air = (() => {
    try {
      return countJump(pts.frames.map((p, k) => ({ i: from + k, p })), pts);
    } catch {
      return null;
    }
  })();
  const box = el("div", "cc-stage");
  const canvas = el("canvas");
  const tag = el("span", "cc-tag");
  box.append(canvas, tag);
  const state = { at: from, bones: true, strokes: [], playing: false, timer: 0, video: null, total: from + pts.frames.length, refreshed: 0, run: 0 };

  let video = null;
  if (clip.kind === "video" && getUrl) {
    video = el("video", "offstage");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.disablePictureInPicture = true;
    video.controlsList = "nodownload noplaybackrate noremoteplayback";
    video.setAttribute("controlslist", "nodownload noplaybackrate noremoteplayback");
    video.addEventListener("contextmenu", (e) => e.preventDefault());
    document.body.append(video);
    state.video = video;
    const open = async () => {
      const url = await getUrl();
      if (!url) throw new Error("This clip can't be watched now.");
      video.src = url;
      video.load();
      await new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error("The clip took too long to open.")), 30000);
        video.onloadedmetadata = () => (clearTimeout(t), resolve());
        video.onerror = () => (clearTimeout(t), reject(new Error("The clip couldn't be opened.")));
      });
      /* iPhone Safari shows no picture until a video has played, so it plays for a moment, silently. */
      await Promise.race([video.play().catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);
      video.pause();
    };
    try {
      await open();
    } catch (e) {
      /* Nothing plays, so nothing stays in the page. */
      video.onloadedmetadata = video.onerror = null;
      video.removeAttribute("src");
      video.load();
      video.remove();
      throw e;
    }
    state.total = Math.max(1, Math.floor(video.duration * fps));
    /* A watch link lasts 2 minutes: when it runs out mid-replay, ask for a fresh one once and carry on at the same frame. */
    video.addEventListener("error", async () => {
      if (state.refreshed > 3) return;
      state.refreshed++;
      const at = state.at;
      try {
        await open();
        await seek(at);
      } catch {
        tag.textContent = "This clip can't be watched now.";
      }
    });
  }

  const ratio = () => (video && video.videoWidth ? video.videoHeight / video.videoWidth : pts.h / pts.w || 16 / 9);
  function fit() {
    const w = box.clientWidth || 320, r = ratio();
    const h = Math.min(Math.round(w * r), Math.round(window.innerHeight * 0.5));
    const cssW = Math.round(h / r), dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = cssW + "px";
    canvas.style.height = h + "px";
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(h * dpr);
  }

  function paint() {
    /* Drawn by the page itself (jump/stage.js). */
    if (draw) return draw({ video, points: Array.isArray(pts.frames[state.at - from]) ? pts.frames[state.at - from] : null, at: state.at, bones: state.bones });
    const g = canvas.getContext("2d"), W = canvas.width, H = canvas.height, i = state.at;
    if (video) g.drawImage(video, 0, 0, W, H);
    else paintIce(g, W, H);
    const p = pts.frames[i - from];
    if (state.bones && Array.isArray(p)) drawSkeleton(g, p, ([x, y]) => [x * W, y * H], { width: Math.max(2, W / 160) });
    paintStrokes(g, state.strokes, W, H);
    const inAir = air && i >= air.from && i <= air.to;
    tag.textContent = label ? label(i) : `${((i + 0.5) / fps).toFixed(2)} s${inAir ? " · in the air" : ""}`;
  }

  const seekVideo = (t) => new Promise((resolve) => {
    let done = false;
    const finish = () => !done && ((done = true), resolve());
    video.onseeked = () => requestAnimationFrame(finish);
    setTimeout(finish, 1000);
    video.currentTime = Math.max(0, Math.min(t, (video.duration || 0) - 0.001));
  });
  async function seek(i) {
    state.at = Math.max(video ? 0 : from, Math.min(state.total - 1, Math.round(i)));
    if (video) await seekVideo((state.at + 0.5) / fps);
    paint();
    stage.onFrame?.(state.at);
  }

  function pause() {
    state.playing = false;
    clearInterval(state.timer);
    video?.pause();
    stage.onPlay?.(false);
  }
  async function play(speed = 0.25) {
    if (state.playing) return pause();
    const run = ++state.run, on = () => state.playing && run === state.run;
    state.playing = true;
    stage.onPlay?.(true);
    /* From the start again after the end. The video must be there before it plays: left at its last frame, the first new
       frame was the end again, and Play took three taps (sweep 3, 2026-12-23). */
    if (state.at >= state.total - 1) await seek(stage.first);
    if (!on()) return;
    if (video) {
      video.playbackRate = speed;
      /* The file can run out before the last frame counted, so its end is the end too. Either way it stops on the last
         frame, or the next Play would only play what was left. */
      const over = () => on() && (pause(), seek(state.total - 1));
      video.onended = over;
      const onFrame = (_n, meta) => {
        if (!on()) return;
        const i = Math.round(meta.mediaTime * fps);
        if (i >= state.total - 1) return over();
        state.at = i;
        paint();
        stage.onFrame?.(i);
        video.requestVideoFrameCallback(onFrame);
      };
      if ("requestVideoFrameCallback" in video) video.requestVideoFrameCallback(onFrame);
      video.play().catch(() => on() && pause());
    } else {
      state.timer = setInterval(() => {
        if (state.at >= state.total - 1) return pause();
        state.at++;
        paint();
        stage.onFrame?.(state.at);
      }, 1000 / (fps * speed));
    }
  }

  const stage = {
    el: box, canvas, fps, from, air,
    get at() {
      return state.at;
    },
    get first() {
      return video ? 0 : from;
    },
    get last() {
      return state.total - 1;
    },
    poseAt: (i) => (Array.isArray(pts.frames[i - from]) ? pts.frames[i - from] : null),
    seek, play, pause, paint,
    fit: () => (fit(), paint()),
    setBones(on) {
      state.bones = on;
      paint();
    },
    setStrokes(s) {
      state.strokes = s;
      paint();
    },
    onFrame: null,
    onPlay: null,
    close() {
      pause();
      if (video) {
        video.removeAttribute("src");
        video.load();
        video.remove();
      }
    },
    reduced,
  };
  /* Start just before the takeoff, as Jump Lab does. */
  state.at = air ? Math.max(stage.first, air.from - Math.round(fps * 0.3)) : stage.first;
  return stage;
}

/* The controls under a stage: a slider, Frame back, Play at a quarter speed, Frame forward, and the skeleton switch. */
export function controls(stage) {
  const wrap = el("div", "stack cc-controls");
  const slider = el("input");
  slider.type = "range";
  slider.min = String(stage.first);
  slider.max = String(stage.last);
  slider.value = String(stage.at);
  slider.className = "cc-slider";
  slider.setAttribute("aria-label", "Frame");
  slider.addEventListener("input", () => (stage.pause(), stage.seek(+slider.value)));
  const btn = (text, cls, label, run) => {
    const b = el("button", cls, text);
    b.type = "button";
    if (label) b.setAttribute("aria-label", label);
    b.addEventListener("click", run);
    return b;
  };
  const back = btn("◀ Frame", "btn btn--plain btn--small", "One frame back", () => (stage.pause(), stage.seek(stage.at - 1)));
  const playB = btn("Play ¼×", "btn btn--small cc-play", null, () => stage.play(0.25));
  const fwd = btn("Frame ▶", "btn btn--plain btn--small", "One frame forward", () => (stage.pause(), stage.seek(stage.at + 1)));
  const bones = btn("Skeleton", "chip", null, (e) => {
    const on = e.currentTarget.getAttribute("aria-pressed") !== "true";
    e.currentTarget.setAttribute("aria-pressed", String(on));
    stage.setBones(on);
  });
  bones.setAttribute("aria-pressed", "true");
  stage.onFrame = (i) => (slider.value = String(i));
  stage.onPlay = (on) => (playB.textContent = on ? "Pause" : "Play ¼×");
  const row = el("div", "cc-ctrl");
  row.append(back, playB, fwd);
  wrap.append(slider, row, bones);
  return wrap;
}
