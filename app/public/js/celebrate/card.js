/* The milestone card: a 1080 by 1350 picture drawn on the phone. drawCard(canvas, card, t) draws it as it looks `t`
   milliseconds into the celebration (Infinity: finished). Nothing is sent anywhere. */

import { drawSkeleton, bodyFrame } from "../jump/draw.js";

export const W = 1080, H = 1350;
const GOLD = "#f4c04e", NAVY = "#0e2347", PANEL = "#132e5a", DIM = "#c8d6e6", FONT = "system-ui, -apple-system, sans-serif";

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const easeOut = (x) => 1 - Math.pow(1 - clamp01(x), 3);
/* Goes past 1 and settles, for a stamp landing. */
const thunk = (x) => {
  x = clamp01(x);
  return x < 0.6 ? easeOut(x / 0.6) * 1.08 : 1.08 - 0.08 * easeOut((x - 0.6) / 0.4);
};
/* 0 to 1 between start and start + dur ms. */
const at = (t, start, dur) => (t === Infinity ? 1 : clamp01((t - start) / dur));

export const STAMP_TIMES = (n) => Array.from({ length: n }, (_, k) => 1500 + k * 380);
export const INTRO_MS = (n) => 1500 + n * 380 + 900;

function stamp(g, x, y, r, { big, small }, rot, alpha, scale) {
  if (alpha <= 0) return;
  g.save();
  g.globalAlpha = alpha;
  g.translate(x, y);
  g.rotate(rot);
  g.scale(scale, scale);
  g.fillStyle = NAVY;
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 7;
  g.strokeStyle = GOLD;
  g.stroke();
  g.setLineDash([6, 7]);
  g.lineWidth = 2.5;
  g.beginPath();
  g.arc(0, 0, r - 15, 0, Math.PI * 2);
  g.stroke();
  g.setLineDash([]);
  g.textAlign = "center";
  g.fillStyle = GOLD;
  g.font = `800 ${big.length > 3 ? 46 : 60}px ${FONT}`;
  g.fillText(big, 0, -2, r * 1.5);
  g.fillStyle = "#ffffff";
  g.font = `700 21px ${FONT}`;
  /* The label on one or two lines. */
  const words = small.toUpperCase().split(" "), lines = [];
  for (const w of words) {
    const line = lines.length ? `${lines[lines.length - 1]} ${w}` : w;
    if (lines.length && g.measureText(line).width > r * 1.45) lines.push(w);
    else lines[Math.max(0, lines.length - 1)] = line;
  }
  lines.slice(0, 2).forEach((l, k) => g.fillText(l, 0, 34 + k * 24, r * 1.6));
  g.restore();
}

/* The emblem drawn when there is no skeleton (a skill from the practice log): a star burst and the kind of skill. */
function emblem(g, box, word, t) {
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2, spin = t === Infinity ? 0 : t / 4000;
  g.save();
  g.translate(cx, cy);
  g.rotate(spin);
  g.fillStyle = "rgba(244, 192, 78, 0.12)";
  for (let k = 0; k < 12; k++) {
    g.rotate(Math.PI / 6);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(-28, -box.h * 0.48);
    g.lineTo(28, -box.h * 0.48);
    g.fill();
  }
  g.restore();
  g.save();
  g.translate(cx, cy - 20);
  g.fillStyle = GOLD;
  g.beginPath();
  for (let k = 0; k < 10; k++) {
    const r = k % 2 ? 62 : 150, a = -Math.PI / 2 + (k * Math.PI) / 5;
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  g.restore();
  g.fillStyle = "#ffffff";
  g.font = `800 40px ${FONT}`;
  g.textAlign = "center";
  g.fillText(word.toUpperCase(), cx, box.y + box.h - 40);
  g.textAlign = "left";
}

/* card: { label, title, when, rink, since, stamps: [{big, small}], measure, moment: { frames, w, h, peak } | null,
   emblem: "jump" | "spin" | "skill", photo: an image or video frame | null }. frame: which skeleton frame to draw (the
   caller loops it through the jump); defaults to the peak. */
export function drawCard(canvas, card, t = Infinity, frame = null) {
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d");
  g.textAlign = "left";
  g.fillStyle = NAVY;
  g.fillRect(0, 0, W, H);

  /* The gold border, drawn around as it arrives, with a shine passing along it. */
  const border = at(t, 0, 700);
  g.strokeStyle = GOLD;
  g.lineWidth = 18;
  const per = 2 * (W - 72) + 2 * (H - 72);
  g.setLineDash([per * easeOut(border), per]);
  g.strokeRect(36, 36, W - 72, H - 72);
  g.setLineDash([]);
  if (t !== Infinity && t > 600 && t < 2200) {
    const x = ((t - 600) / 1600) * (W + 400) - 200, shine = g.createLinearGradient(x - 120, 0, x + 120, 0);
    shine.addColorStop(0, "rgba(255,255,255,0)");
    shine.addColorStop(0.5, "rgba(255,255,255,0.55)");
    shine.addColorStop(1, "rgba(255,255,255,0)");
    g.strokeStyle = shine;
    g.lineWidth = 18;
    g.strokeRect(36, 36, W - 72, H - 72);
  }

  /* The words at the top slide up into place. */
  const rise = (start) => {
    const p = easeOut(at(t, start, 600));
    g.globalAlpha = p;
    return (1 - p) * 30;
  };
  let dy = rise(250);
  g.fillStyle = GOLD;
  g.font = `800 42px ${FONT}`;
  g.fillText(card.label, 110, 130 + dy, W - 220);
  dy = rise(400);
  g.fillStyle = "#ffffff";
  g.font = `800 ${card.title.length > 18 ? 70 : 86}px ${FONT}`;
  g.fillText(card.title, 110, 220 + dy, W - 220);
  dy = rise(650);
  g.fillStyle = DIM;
  g.font = `600 34px ${FONT}`;
  if (card.when) g.fillText(card.when, 110, 278 + dy, W - 220);
  if (card.rink) g.fillText(`at ${card.rink}`, 110, 322 + dy, W - 220);
  g.globalAlpha = 1;

  /* The moment: the skeleton (over the video picture if chosen), or an emblem. */
  const box = { x: 110, y: 352, w: W - 220, h: 560 };
  const reveal = easeOut(at(t, 450, 700));
  g.save();
  g.globalAlpha = reveal;
  g.fillStyle = PANEL;
  g.fillRect(box.x, box.y, box.w, box.h);
  g.beginPath();
  g.rect(box.x, box.y, box.w, box.h);
  g.clip();
  const m = card.moment;
  if (m && m.frames[m.peak]) {
    const anchor = bodyFrame(m.frames[m.peak], m.w, m.h);
    const scale = (box.h * 0.88) / Math.max(anchor.torso * 3.6, 1);
    /* Every frame is centred on its own hips, at the size of the top of the jump: the skater travels across the ice during
       a jump, so pinning one spot would send the skeleton off the card. The card shows the turning, like a camera following. */
    const mapFor = (q) => {
      const b = bodyFrame(q, m.w, m.h);
      return ([x, y]) => [box.x + box.w / 2 + (x * m.w - b.hx) * scale, box.y + box.h * 0.53 + (y * m.h - b.hy) * scale];
    };
    if (card.photo) {
      const sx = anchor.hx - box.w / 2 / scale, sy = anchor.hy - (box.h * 0.53) / scale;
      g.drawImage(card.photo, sx, sy, box.w / scale, box.h / scale, box.x, box.y, box.w, box.h);
      g.fillStyle = "rgba(14, 35, 71, 0.25)";
      g.fillRect(box.x, box.y, box.w, box.h);
    }
    /* Over a still picture only the top of the jump is drawn, so the skeleton sits on the skater. */
    const i = frame == null || card.photo ? m.peak : frame;
    for (const [back, alpha] of [[12, 0.16], [8, 0.28], [4, 0.42]]) {
      const q = m.frames[i - back];
      if (q) drawSkeleton(g, q, mapFor(q), { color: `rgba(127, 208, 255, ${alpha})`, joint: false, width: 8 });
    }
    const p = m.frames[i] || m.frames[m.peak];
    drawSkeleton(g, p, mapFor(p), { width: 10 });
  } else emblem(g, box, card.emblem || "skill", t);
  g.restore();

  /* The stamps land one by one. */
  const n = card.stamps.length, r = 96, times = STAMP_TIMES(n), rots = [-0.1, 0.07, -0.05, 0.11];
  const gap = n > 1 ? (box.w - 2 * r) / (n - 1) : 0;
  card.stamps.forEach((s, k) => {
    const p = at(t, times[k], 420);
    const x = n > 1 ? box.x + r + k * gap : W / 2;
    stamp(g, x, 1040, r, s, rots[k % rots.length], p > 0 ? 1 : 0, t === Infinity ? 1 : 1.7 - 0.7 * thunk(p));
  });

  /* The last lines. */
  const end = easeOut(at(t, 1500 + n * 380, 600));
  g.globalAlpha = end;
  g.fillStyle = DIM;
  g.font = `500 28px ${FONT}`;
  if (card.since) g.fillText(card.since, 110, 1186, W - 220);
  if (card.measure) g.fillText(card.measure, 110, card.since ? 1226 : 1196, W - 220);
  g.fillStyle = GOLD;
  g.font = `800 30px ${FONT}`;
  g.textAlign = "right";
  g.fillText("SKATE LODGE", W - 110, 1282);
  g.textAlign = "left";
  g.globalAlpha = 1;
}
