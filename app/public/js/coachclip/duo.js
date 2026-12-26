/* A coach's video of a skill beside the skater doing the same (drawing design/coach-shows.jpg): one slider moves both, frame
   by frame or slowly, and dragging the skater turns it to see what the camera couldn't. The skater follows the movement
   in the video (skill/follow.js); a video whose movement couldn't be read has the skill card's own skater instead.

   The video isn't fetched until it's used: until then its still picture shows. It plays from a link that works for 2 minutes,
   drawn into a canvas by the same player as a jump sent to a coach (view.js). With Reduce Motion the video still plays
   when asked, and the skater keeps still and catches up when it stops. */

import { clipCall, sayShow } from "./api.js";
import { makeStage } from "./view.js";
import { secondsOf } from "./shown.js";
import { stillTime } from "./moves.js";
import { skaterView } from "../skill/view.js";
import { follow } from "../skill/follow.js";
import { poseOn } from "../skill/poses.js";
import { CARDS } from "../skill/cards.js";
import { playIcon } from "../frame/icons.js";

const SPEEDS = [["¼×", 0.25, "quarter"], ["½×", 0.5, "half"], ["1×", 1, "full"]];
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const button = (text, cls, run, label = null) => {
  const b = el("button", cls, text);
  b.type = "button";
  if (label) b.setAttribute("aria-label", label);
  b.addEventListener("click", run);
  return b;
};

/* show: { id, skill, seconds, fps, still }; moves: from show_detail, or null; outfit: what the skater wears. Returns { el, close }. */
export function makeDuo(show, { moves = null, outfit, whose, yours = "Your skater" }) {
  const seconds = Number(show.seconds), fps = Number(show.fps) || 30, total = Math.max(1, Math.floor(seconds * fps));
  let stage = null, opening = null, closed = false, sp = 0, at = Math.min(total - 1, Math.round(stillTime(moves, seconds) * fps)), fresh = true;
  const movement = moves ? follow(moves) : null, card = CARDS[show.skill];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const box = el("div", "stack cs-duo"), pair = el("div", "cs-pair"), left = el("div", "cs-pic"), right = el("div", "cs-pic cs-ice"), canvas = el("canvas");
  const msg = el("p", "note");
  msg.setAttribute("role", "status");
  left.append(el("span", "cc-tag", whose));
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", `${yours} doing the same. Drag to turn.`);
  right.append(canvas, el("span", "cc-tag", yours));
  pair.append(left, right);

  /* Both pictures have the video's own shape: side by side when it's upright, one over the other when it's wide. */
  let view = null;
  const shape = (w, h) => {
    const r = Math.min(1.8, Math.max(0.5, w / h));
    pair.classList.toggle("is-wide", r > 1.05);
    pair.style.setProperty("--shape", String(r));
    return r;
  };
  const showSkater = () => {
    const t = (at + 0.5) / fps;
    view?.show(movement ? movement.at(t) : poseOn(card, Math.min(1, t / seconds)).q);
  };
  const dress = (r) => {
    if (closed) return;
    /* Far enough back for wide arms, and for the top of a jump; a little high in the picture, so the label is under the
       skates. The ice behind is the box's own (shows.css): only the skater turns, never the view. */
    const high = (r > 1.05 ? 2.15 : 2.5) + (movement ? movement.high : card?.turns ? 0.45 : 0), wide = movement ? Math.min(2, Math.max(1.3, 2 * movement.reach + 0.15)) : 1.8, d = Math.max(wide / r, high) / 0.536;
    view = skaterView(canvas, outfit, { cam: [0, high / 2 + 0.05, d], look: [0, high / 2 - (r > 1.05 ? 0.15 : 0.35), 0], ry: 0, drag: true, ice: false });
    showSkater();
  };
  const still = typeof show.still === "string" && /^[A-Za-z0-9+/=]+$/.test(show.still) ? new Image() : null;
  if (still) {
    still.alt = "";
    still.onload = () => dress(shape(still.naturalWidth, still.naturalHeight));
    still.onerror = () => (still.remove(), dress(shape(9, 16)));
    still.src = `data:image/jpeg;base64,${show.still}`;
    left.prepend(still);
  } else requestAnimationFrame(() => dress(shape(9, 16)));

  const slider = el("input");
  slider.type = "range";
  slider.min = "0";
  slider.max = String(total - 1);
  slider.value = String(at);
  slider.setAttribute("aria-label", "Move through the video and your skater");
  const words = () => slider.setAttribute("aria-valuetext", `${((at + 0.5) / fps).toFixed(1)} of ${secondsOf(seconds)}`);
  words();
  const moved = (i, quiet = false) => {
    at = i;
    slider.value = String(i);
    words();
    if (!quiet) showSkater();
  };

  /* The video itself, the first time it's wanted. */
  const open = () => (opening ||= (async () => {
    msg.textContent = "Opening the video…";
    let why = null;
    try {
      const made = await makeStage({ kind: "video", points: { w: 9, h: 16, fps, from: 0, frames: [] } }, {
        getUrl: async () => { const r = await clipCall("show-watch", { id: show.id }); why = r?.ok ? null : r?.why || "show"; return r?.url; }, label: () => whose,
      });
      if (closed) return made.close();
      stage = made;
      stage.setBones(false);
      slider.max = String(stage.last);
      stage.onFrame = (i) => moved(i, reduce && playing);
      stage.onPlay = (on) => {
        playing = on;
        play.replaceChildren(playIcon(on));
        play.setAttribute("aria-label", on ? "Pause" : "Play");
        if (!on) showSkater();
      };
      left.replaceChildren(stage.el);
      stage.fit();
      msg.textContent = "";
    } catch (e) {
      opening = null;
      msg.textContent = why ? sayShow(why) : e.message.replace("The clip", "The video").replace("This clip", "This video");
    }
  })());
  let playing = false;
  /* The slider answers at once with the skater; the video's picture follows once it's here. */
  const go = async (i) => {
    fresh = false;
    turn++;
    stage?.pause();
    moved(Math.max(0, Math.min(Number(slider.max), i)));
    if (!stage) await open();
    if (stage && !closed) await stage.seek(at);
  };
  slider.addEventListener("input", () => go(+slider.value));
  const play = button("", "sk-play", () => playOrPause(), "Play");
  play.append(playIcon());
  /* One Play at a time: a second tap while the video opens changes nothing, and moving the slider or leaving the tab
     meanwhile means it no longer starts by itself. */
  let turn = 0, waiting = false;
  const playOrPause = async () => {
    if (stage && playing) return stage.pause();
    if (waiting) return;
    const mine = ++turn;
    waiting = true;
    try {
      if (!stage) await open();
      if (!stage || closed || mine !== turn) return;
      /* The first Play starts at the beginning, not at the moment the still picture is from. */
      await stage.seek(fresh ? 0 : at);
      if (closed || mine !== turn) return;
      fresh = false;
      stage.play(SPEEDS[sp][1]);
    } finally {
      waiting = false;
    }
  };
  const speed = button("", "sk-speed", () => {
    sp = (sp + 1) % SPEEDS.length;
    showSpeed();
    if (playing) (stage.pause(), stage.play(SPEEDS[sp][1]));
  });
  const showSpeed = () => {
    speed.textContent = SPEEDS[sp][0];
    speed.setAttribute("aria-label", `Speed: ${SPEEDS[sp][2]}`);
  };
  showSpeed();
  const ctrl = el("div", "sk-ctrl"), steps = el("div", "cc-acts");
  ctrl.append(play, slider, speed);
  steps.append(button("‹ Frame", "btn btn--plain btn--small", () => go(at - 1), "One frame back"), button("Frame ›", "btn btn--plain btn--small", () => go(at + 1), "One frame forward"));
  box.append(pair, ctrl, steps, msg);

  const resized = () => stage?.fit();
  addEventListener("resize", resized);
  return {
    el: box,
    pause: () => (turn++, stage?.pause()),
    /* Its tab was hidden when it was made, or the window changed. */
    fit: () => (stage?.fit(), view?.fit(), view?.draw()),
    close() {
      closed = true;
      removeEventListener("resize", resized);
      stage?.close();
      view?.close();
    },
  };
}

/* The gold chips under it. */
export function cueChips(cues) {
  const ul = el("ul", "cs-cues");
  ul.append(...cues.map((c) => el("li", null, c)));
  return ul;
}
