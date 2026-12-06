/* The milestone card: a picture shaped like the phone's screen (1080 wide, as tall as the screen's shape), drawn on the
   phone. A glowing "liquid glass" background fills it edge to edge, so in Photos it fills the screen with no black bars.
   drawCard(canvas, card, t, frame) draws it as it looks `t` milliseconds into the celebration (Infinity: finished).
   Nothing is sent anywhere. */

import { drawSkeleton, bodyFrame } from "../jump/draw.js";

export const W = 1080;
const GOLD = "#f4c04e", DIM = "#c8d6e6", FONT = "system-ui, -apple-system, sans-serif";

/* The card's height for a screen of this shape: as tall as the phone's screen in portrait, 9 by 16 otherwise. */
export function cardHeight(width = 390, height = 844) {
  const h = height > width ? Math.round((W * height) / width) : 1920;
  return Math.max(1920, Math.min(2400, h));
}

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const easeOut = (x) => 1 - Math.pow(1 - clamp01(x), 3);
/* Goes past 1 and settles, for a stamp landing. */
const thunk = (x) => {
  x = clamp01(x);
  return x < 0.6 ? easeOut(x / 0.6) * 1.08 : 1.08 - 0.08 * easeOut((x - 0.6) / 0.4);
};
const at = (t, start, dur) => (t === Infinity ? 1 : clamp01((t - start) / dur));

export const STAMP_TIMES = (n) => Array.from({ length: n }, (_, k) => 1500 + k * 380);
export const INTRO_MS = (n) => 1500 + n * 380 + 900;

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/* The background: deep navy with soft lights drifting slowly behind the glass. */
function backdrop(g, H, t) {
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#163a78");
  sky.addColorStop(0.45, "#0e2347");
  sky.addColorStop(1, "#071530");
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  const drift = t === Infinity ? 0 : t / 1000;
  const lights = [
    [170, 0.16, 560, "244, 192, 78", 0.5, 0.0],
    [960, 0.42, 640, "127, 208, 255", 0.38, 1.7],
    [140, 0.78, 560, "217, 56, 44", 0.26, 3.1],
    [930, 0.95, 520, "244, 192, 78", 0.34, 4.4],
  ];
  for (const [x, yf, r, rgb, a, phase] of lights) {
    const cx = x + Math.sin(drift * 0.35 + phase) * 40, cy = yf * H + Math.cos(drift * 0.3 + phase) * 50;
    const glow = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    glow.addColorStop(0, `rgba(${rgb}, ${a})`);
    glow.addColorStop(1, `rgba(${rgb}, 0)`);
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);
  }
}

/* The frosted glass panel the card sits in, with a gold edge drawn around as it arrives. */
function glass(g, x, y, w, h, t) {
  g.save();
  roundRect(g, x, y, w, h, 72);
  g.fillStyle = "rgba(255, 255, 255, 0.08)";
  g.fill();
  g.clip();
  const shine = g.createLinearGradient(0, y, 0, y + h * 0.35);
  shine.addColorStop(0, "rgba(255, 255, 255, 0.20)");
  shine.addColorStop(1, "rgba(255, 255, 255, 0)");
  g.fillStyle = shine;
  g.fillRect(x, y, w, h * 0.35);
  /* A sheen passing across the glass while the card arrives. */
  if (t !== Infinity && t > 500 && t < 2300) {
    const sx = ((t - 500) / 1800) * (w + 600) + x - 300, band = g.createLinearGradient(sx - 160, 0, sx + 160, 0);
    band.addColorStop(0, "rgba(255,255,255,0)");
    band.addColorStop(0.5, "rgba(255,255,255,0.16)");
    band.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = band;
    g.fillRect(x, y, w, h);
  }
  g.restore();
  roundRect(g, x, y, w, h, 72);
  g.lineWidth = 2;
  g.strokeStyle = "rgba(255, 255, 255, 0.35)";
  g.stroke();
  const per = 2 * (w + h);
  g.setLineDash([per * easeOut(at(t, 0, 900)), per]);
  roundRect(g, x + 14, y + 14, w - 28, h - 28, 60);
  g.lineWidth = 6;
  g.strokeStyle = GOLD;
  g.stroke();
  g.setLineDash([]);
}

function stamp(g, x, y, r, { big, small }, rot, scale) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(scale, scale);
  g.fillStyle = "rgba(14, 35, 71, 0.85)";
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
  g.font = `800 ${Math.round((big.length > 3 ? 44 : 58) * (r / 96))}px ${FONT}`;
  g.fillText(big, 0, -2, r * 1.5);
  g.fillStyle = "#ffffff";
  g.font = `700 ${Math.round(20 * (r / 96))}px ${FONT}`;
  const lines = [];
  for (const w of small.toUpperCase().split(" ")) {
    const line = lines.length ? `${lines[lines.length - 1]} ${w}` : w;
    if (lines.length && g.measureText(line).width > r * 1.45) lines.push(w);
    else lines[Math.max(0, lines.length - 1)] = line;
  }
  lines.slice(0, 2).forEach((l, k) => g.fillText(l, 0, 32 * (r / 96) + k * 23 * (r / 96), r * 1.6));
  g.restore();
}

/* The emblem drawn when there is no skeleton (a skill from the practice log): a star burst and the kind of skill. */
function emblem(g, box, word, t) {
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2, spin = t === Infinity ? 0 : t / 4000, size = Math.min(box.w, box.h);
  g.save();
  g.translate(cx, cy);
  g.rotate(spin);
  g.fillStyle = "rgba(244, 192, 78, 0.13)";
  for (let k = 0; k < 12; k++) {
    g.rotate(Math.PI / 6);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(-30, -size * 0.5);
    g.lineTo(30, -size * 0.5);
    g.fill();
  }
  g.restore();
  g.save();
  g.translate(cx, cy - size * 0.04);
  g.fillStyle = GOLD;
  g.beginPath();
  for (let k = 0; k < 10; k++) {
    const r = (k % 2 ? 0.11 : 0.27) * size, a = -Math.PI / 2 + (k * Math.PI) / 5;
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  g.restore();
  g.fillStyle = "#ffffff";
  g.font = `800 42px ${FONT}`;
  g.textAlign = "center";
  g.fillText(word.toUpperCase(), cx, box.y + box.h - 44);
  g.textAlign = "left";
}

/* card: { H, label, title, when, rink, since, stamps: [{big, small}], measure, moment: { frames, w, h, peak } | null,
   emblem, photo }. frame: which skeleton frame to draw (the caller loops it through the jump); defaults to the peak. */
export function drawCard(canvas, card, t = Infinity, frame = null) {
  const H = card.H || 1920;
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d");
  g.textAlign = "left";
  backdrop(g, H, t);

  /* The glass panel, with room above and below for the phone's own edges. */
  const px = 52, py = Math.round(H * 0.05), pw = W - 2 * px, ph = H - 2 * py;
  glass(g, px, py, pw, ph, t);
  const x0 = px + 84, inner = pw - 168;

  /* The words at the top slide up into place. */
  const rise = (start) => {
    const p = easeOut(at(t, start, 600));
    g.globalAlpha = p;
    return (1 - p) * 30;
  };
  let y = py + 150, dy = rise(250);
  g.fillStyle = GOLD;
  g.font = `800 46px ${FONT}`;
  g.fillText(card.label, x0, y + dy, inner);
  y += 108;
  dy = rise(400);
  g.fillStyle = "#ffffff";
  /* A long name wraps onto a second (or third) line, smaller if it must, rather than being squeezed sideways to fit
     (simulator test, 2026-12-05). */
  const titleLines = wrapTitle(g, card.title, inner);
  titleLines.lines.forEach((l, k) => {
    if (k) y += titleLines.size * 1.08;
    g.fillText(l, x0, y + dy, inner);
  });
  dy = rise(650);
  g.fillStyle = DIM;
  g.font = `600 38px ${FONT}`;
  y += 72;
  if (card.when) g.fillText(card.when, x0, y + dy, inner);
  y += 50;
  if (card.rink) g.fillText(`at ${card.rink}`, x0, y + dy, inner);
  g.globalAlpha = 1;

  /* The moment fills the room left between the words and the stamps. */
  const bottom = py + ph, stampsY = bottom - 430, top = y + 50;
  const box = { x: x0, y: top, w: inner, h: Math.max(360, stampsY - 140 - top) };
  g.save();
  g.globalAlpha = easeOut(at(t, 450, 700));
  roundRect(g, box.x, box.y, box.w, box.h, 40);
  g.fillStyle = "rgba(255, 255, 255, 0.07)";
  g.fill();
  g.strokeStyle = "rgba(255, 255, 255, 0.14)";
  g.lineWidth = 2;
  g.stroke();
  g.clip();
  const m = card.moment;
  if (m && m.frames[m.peak]) {
    const anchor = bodyFrame(m.frames[m.peak], m.w, m.h);
    const scale = (Math.min(box.h, box.w * 1.25) * 0.86) / Math.max(anchor.torso * 3.6, 1);
    /* Every frame is centred on its own hips, at the size of the top of the jump: the skater travels across the ice during
       a jump, so pinning one spot would send the skeleton off the card. */
    const mapFor = (q) => {
      const b = bodyFrame(q, m.w, m.h);
      return ([x, yy]) => [box.x + box.w / 2 + (x * m.w - b.hx) * scale, box.y + box.h * 0.53 + (yy * m.h - b.hy) * scale];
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
      if (q) drawSkeleton(g, q, mapFor(q), { color: `rgba(127, 208, 255, ${alpha})`, joint: false, width: 9 });
    }
    const p = m.frames[i] || m.frames[m.peak];
    drawSkeleton(g, p, mapFor(p), { width: 11 });
  } else emblem(g, box, card.emblem || "skill", t);
  g.restore();

  /* The stamps land one by one. */
  const n = card.stamps.length, r = 92, times = STAMP_TIMES(n), rots = [-0.1, 0.07, -0.05, 0.11];
  const gap = n > 1 ? (inner - 2 * r) / (n - 1) : 0;
  card.stamps.forEach((s, k) => {
    const p = at(t, times[k], 420);
    if (p <= 0) return;
    stamp(g, n > 1 ? x0 + r + k * gap : W / 2, stampsY, r, s, rots[k % rots.length], t === Infinity ? 1 : 1.7 - 0.7 * thunk(p));
  });

  /* The last lines. */
  g.globalAlpha = easeOut(at(t, 1500 + n * 380, 600));
  g.fillStyle = DIM;
  g.font = `500 32px ${FONT}`;
  let ly = stampsY + 170;
  if (card.since) (g.fillText(card.since, x0, ly, inner), (ly += 48));
  if (card.measure) g.fillText(card.measure, x0, ly, inner);
  g.fillStyle = GOLD;
  g.font = `800 34px ${FONT}`;
  g.textAlign = "right";
  g.fillText("SKATE LODGE", x0 + inner, bottom - 70);
  g.textAlign = "left";
  g.globalAlpha = 1;
}

/* The title in as few lines as fit (at most 3), at the largest size that lets every word fit across: 98px for a short
   name, then 78, 64 and 54. Sets the context's font to the size chosen. */
function wrapTitle(g, title, width) {
  const words = String(title).split(/\s+/).filter(Boolean);
  const sizes = String(title).length > 16 ? [78, 64, 54] : [98, 78, 64, 54];
  let best = null;
  for (const size of sizes) {
    g.font = `800 ${size}px ${FONT}`;
    const lines = [];
    let line = "";
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (line && g.measureText(next).width > width) {
        lines.push(line);
        line = w;
      } else line = next;
    }
    if (line) lines.push(line);
    const fits = lines.every((l) => g.measureText(l).width <= width);
    best = { lines, size };
    if (fits && lines.length <= 3) break;
  }
  if (best.lines.length > 3) best.lines = [...best.lines.slice(0, 2), best.lines.slice(2).join(" ")];
  return best;
}
