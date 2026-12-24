/* One saved jump's replay on Jump Lab (#jump=<id>), the same controls as a new one's: play, any frame, slower or faster,
   and the skeleton on or off. What stands beside it is jumplab.js's. DOM calls only; nothing leaves the device. */

import { jumpStage } from "./stage.js";

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const button = (text, label, run) => {
  const b = el("button", null, text);
  b.type = "button";
  if (label) b.setAttribute("aria-label", label);
  b.addEventListener("click", run);
  return b;
};
const SPEEDS = [[1, "1×", "Full speed"], [0.5, "½×", "Half speed"], [0.25, "¼×", "Quarter speed"], [0.125, "⅛×", "Eighth speed"]];

/* Fills box with the replay, and side beside it. Resolves to { close() }. */
export async function savedView(box, side, jump, clip) {
  const play = el("section", "jl-play jl-play--saved"), hold = el("div", "stage"), canvas = el("canvas");
  play.setAttribute("aria-label", "Replay");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", clip ? "Your jump, with the skeleton drawn over you" : "Your jump's skeleton: this device kept no clip of it");
  hold.append(canvas);
  play.append(hold);
  box.replaceChildren(play, side);
  if (!jump.points?.frames?.length) return { close() {} };
  const stage = await jumpStage(canvas, jump.points, clip);
  let speed = 0.25;
  const over = el("div", "jl-over"), tools = el("div", "jl-tools"), bar = el("div", "jl-bar"), slider = el("input"), rate = el("div", "jl-speed");
  const step = (n) => () => (stage.pause(), stage.seek(stage.at + n));
  const bones = button("Skeleton", null, () => {
    const on = bones.getAttribute("aria-pressed") !== "true";
    bones.setAttribute("aria-pressed", String(on));
    stage.setBones(on);
  });
  bones.setAttribute("aria-pressed", "true");
  tools.append(button("‹", "One frame back", step(-1)), button("›", "One frame forward", step(1)), bones);
  const go = button("Play", null, () => stage.play(speed));
  go.className = "jl-go";
  Object.assign(slider, { type: "range", min: String(stage.first), max: String(stage.last), value: String(stage.at) });
  slider.setAttribute("aria-label", "Frame");
  slider.addEventListener("input", () => (stage.pause(), stage.seek(+slider.value)));
  /* One speed at a time: a tap goes on to the next. */
  const fast = button("¼×", "Quarter speed", () => {
    const k = (SPEEDS.findIndex(([s]) => s === speed) + 1) % SPEEDS.length, on = go.textContent === "Pause";
    speed = SPEEDS[k][0];
    fast.textContent = SPEEDS[k][1];
    fast.setAttribute("aria-label", SPEEDS[k][2]);
    if (on) stage.pause(), stage.play(speed);
  });
  rate.append(fast);
  bar.append(go, slider, rate);
  over.append(tools, bar);
  play.append(over);
  stage.onFrame = (i) => (slider.value = String(i));
  stage.onPlay = (on) => {
    go.textContent = on ? "Pause" : "Play";
    go.dataset.on = String(on);
  };
  await stage.seek(stage.at);
  /* It plays by itself once, slowly, unless the phone asks for less motion. */
  if (!stage.reduced()) stage.play(speed);
  return stage;
}
