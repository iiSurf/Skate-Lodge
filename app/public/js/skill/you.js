/* You, beside your skater (design/new-look-mix-pages.jpg, the owner's yes 2026-12-23): your best saved jump of this kind from
   Jump Lab, with its skeleton, moving as the skill's slider does. It's read from this device's own store and drawn into a
   canvas; nothing is sent anywhere. A jump saved without its clip is its body points alone. */

import { listJumpHeads, getJump, getClip } from "../jump/history.js";
import { bestOfEach } from "../jump/best.js";
import { drawSkeleton } from "../jump/draw.js";
import { makeStage } from "../coachclip/view.js";
import { frameFor, follows, jumpsOf } from "./facts.js";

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

/* canvas: the picture; id: the skill; card: its card. Resolves to { show(t), close() }, or null with no jump saved. */
export async function openYou(canvas, id, card) {
  const heads = await listJumpHeads().catch(() => []), best = bestOfEach(jumpsOf(id, heads))[0];
  if (!best) return null;
  const jump = await getJump(best.id), pts = jump?.points;
  if (!pts?.frames?.length) return null;
  const clip = jump.hasClip ? await getClip(best.id).catch(() => null) : null;
  let url = null, look = null, shape = 0;
  const night = (g, W, H) => {
    const sky = g.createRadialGradient(W / 2, H * 0.42, 0, W / 2, H * 0.42, H * 0.8);
    sky.addColorStop(0, "#3a4a9a");
    sky.addColorStop(1, "#11142e");
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
  };
  const draw = ({ video, points, at }) => {
    const dpr = Math.min(devicePixelRatio || 1, 2), W = Math.round(canvas.clientWidth * dpr), H = Math.round(canvas.clientHeight * dpr);
    if (!W || !H) return;
    if (canvas.width !== W || canvas.height !== H) Object.assign(canvas, { width: W, height: H });
    if (shape !== W / H) (shape = W / H), (look = follows(pts.frames, pts.w, pts.h, shape));
    const g = canvas.getContext("2d"), k = Math.max(0, Math.min(pts.frames.length - 1, at - (pts.from || 0))), see = look?.[k] || { x: pts.w / 2, y: pts.h / 2, h: pts.h }, scale = H / see.h;
    const left = see.x - W / scale / 2, top = see.y - see.h / 2, map = ([x, y]) => [(x * pts.w - left) * scale, (y * pts.h - top) * scale];
    night(g, W, H);
    if (video) {
      g.drawImage(video, -left * scale, -top * scale, pts.w * scale, pts.h * scale);
      g.fillStyle = "rgba(12, 14, 40, 0.34)";
      g.fillRect(0, 0, W, H);
    } else if (points) figure(g, points, map, H / 13);
    if (points) drawSkeleton(g, points, map, { color: "#ffd24a", dots: "#ffffff", width: Math.max(3, H / 105) });
  };
  const made = (kind) => makeStage({ kind, points: pts }, { getUrl: async () => (url ||= URL.createObjectURL(clip)), draw });
  /* A clip that can't be opened any more leaves its points. */
  const stage = await (clip ? made("video").catch(() => made("points")) : made("points"));
  let want = null, busy = false;
  const next = async () => {
    if (busy) return;
    busy = true;
    while (want !== null) {
      const i = want;
      want = null;
      await stage.seek(i);
    }
    busy = false;
  };
  const show = (t) => {
    want = frameFor(t, card, stage.air, stage);
    return next();
  };
  const again = () => stage.paint();
  addEventListener("resize", again);
  return {
    show,
    when: jump.when || jump.savedAt,
    close() {
      want = null;
      removeEventListener("resize", again);
      stage.close();
      if (url) URL.revokeObjectURL(url);
    },
  };
}
