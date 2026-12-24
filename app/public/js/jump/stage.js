/* One saved jump, playing: its clip if this device kept it, or its body points alone on the night rink, always with the
   skeleton. The picture follows the skater, so they fill it. For Jump Lab's own page of a jump, and You on a skill card
   (skill/you.js). Read from this device's own store and drawn into a canvas; nothing is sent anywhere. */

import { drawSkeleton } from "./draw.js";
import { makeStage } from "../coachclip/view.js";
import { follows } from "../skill/facts.js";

/* The line of the body, softly, under the skeleton of a jump with no clip. */
const LIMBS = [[11, 13, 15], [12, 14, 16], [23, 25, 27, 31], [24, 26, 28, 32]];
function figure(g, p, map, wide) {
  const at = (k) => map(p[k]), line = (pts, w) => {
    g.lineWidth = w;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  };
  g.save();
  g.lineCap = g.lineJoin = "round";
  g.strokeStyle = g.fillStyle = "rgba(148, 166, 235, 0.34)";
  for (const l of LIMBS) line(l.map(at), wide);
  g.beginPath();
  [11, 12, 24, 23].map(at).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fill();
  g.lineWidth = wide;
  g.stroke();
  const ears = [at(7), at(8)], nose = at(0);
  g.beginPath();
  g.arc((ears[0][0] + ears[1][0] + nose[0]) / 3, (ears[0][1] + ears[1][1] + nose[1]) / 3, wide * 0.95, 0, Math.PI * 2);
  g.fill();
  g.restore();
}
const night = (g, W, H) => {
  const sky = g.createRadialGradient(W / 2, H * 0.42, 0, W / 2, H * 0.42, H * 0.8);
  sky.addColorStop(0, "#3a4a9a");
  sky.addColorStop(1, "#11142e");
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
};

/* canvas: the picture, at the size the page gives it; points: the jump's; clip: its file or null; color: the skeleton's;
   dim: how much a clip is darkened under it. Resolves to coachclip/view.js's stage, whose close() lets go of it all. */
export async function jumpStage(canvas, points, clip, { color = "#5ff0cc", dim = 0 } = {}) {
  const pts = points;
  let url = null, look = null, shape = 0;
  const draw = ({ video, points: p, at, bones }) => {
    const dpr = Math.min(devicePixelRatio || 1, 2), W = Math.round(canvas.clientWidth * dpr), H = Math.round(canvas.clientHeight * dpr);
    if (!W || !H) return;
    if (canvas.width !== W || canvas.height !== H) Object.assign(canvas, { width: W, height: H });
    if (shape !== W / H) (shape = W / H), (look = follows(pts.frames, pts.w, pts.h, shape));
    const g = canvas.getContext("2d"), k = Math.max(0, Math.min(pts.frames.length - 1, at - (pts.from || 0))), see = look?.[k] || { x: pts.w / 2, y: pts.h / 2, h: pts.h }, scale = H / see.h;
    const left = see.x - W / scale / 2, top = see.y - see.h / 2, map = ([x, y]) => [(x * pts.w - left) * scale, (y * pts.h - top) * scale];
    night(g, W, H);
    if (video) {
      g.drawImage(video, -left * scale, -top * scale, pts.w * scale, pts.h * scale);
      if (dim) (g.fillStyle = `rgba(12, 14, 40, ${dim})`), g.fillRect(0, 0, W, H);
    } else if (p) figure(g, p, map, H / 13);
    if (p && bones) drawSkeleton(g, p, map, { color, dots: "#ffffff", width: Math.max(3, H / 105) });
  };
  const made = (kind) => makeStage({ kind, points: pts }, { getUrl: async () => (url ||= URL.createObjectURL(clip)), draw });
  /* A clip that can't be opened any more leaves its points. */
  const stage = await (clip ? made("video").catch(() => made("points")) : made("points"));
  const again = () => stage.paint(), shut = stage.close;
  addEventListener("resize", again);
  stage.close = () => {
    removeEventListener("resize", again);
    shut();
    if (url) URL.revokeObjectURL(url);
  };
  return stage;
}
