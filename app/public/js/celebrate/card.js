/* The card for a first: a picture drawn on the phone (1080 wide), with your own 3-D skater doing the skill under the spotlight
   (the owner's pick 2027-01-01, design/celebrations-new.jpg), or Jump Lab's skeleton of your own jump. On the page it takes the room
   it's given; the one you save is as tall as the phone's screen, so in Photos it fills it with no black bars.
   drawCard(canvas, card, t, frame) draws it as it looks `t` milliseconds into the celebration (Infinity: finished).
   Nothing is sent anywhere. */

import { drawSkeleton, bodyFrame } from "../jump/draw.js";

export const W = 1080;
const GOLD = "#ffcf57", DIM = "#dfe6ff", FONT = "system-ui, -apple-system, sans-serif", EDGE = 17;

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

export const STAMP_TIMES = (n) => Array.from({ length: n }, (_, k) => 900 + k * 220);
/* How long the video is: the words, one whole jump, and a moment on the landing. */
export const INTRO_MS = 5200;
/* When your skater starts to come in. */
export const FIGURE_AT = 250;

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/* The night behind the skater: a spotlight from above and its pool on the ice, as on every celebration (css/game.css, .pt). */
function backdrop(g, H) {
  const sky = g.createLinearGradient(0, 0, 0, H);
  for (const [at, c] of [[0, "#0a0c30"], [0.36, "#171c68"], [0.7, "#3c55d2"], [1, "#2a33b0"]]) sky.addColorStop(at, c);
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  const light = g.createLinearGradient(0, 0, 0, H);
  light.addColorStop(0, "rgba(206, 220, 255, 0.42)");
  light.addColorStop(0.75, "rgba(190, 208, 255, 0.12)");
  light.addColorStop(1, "rgba(190, 208, 255, 0.03)");
  g.fillStyle = light;
  for (const wide of [0.42, 0.27]) {
    g.beginPath();
    g.moveTo(W * 0.43, 0);
    g.lineTo(W * 0.57, 0);
    g.lineTo(W * (0.5 + wide), H);
    g.lineTo(W * (0.5 - wide), H);
    g.closePath();
    g.fill();
  }
  const cx = W / 2, cy = H * 0.72, pool = g.createRadialGradient(cx, cy, 0, cx, cy, W * 0.62);
  pool.addColorStop(0, "rgba(160, 192, 255, 0.55)");
  pool.addColorStop(1, "rgba(120, 155, 255, 0)");
  g.fillStyle = pool;
  g.fillRect(0, 0, W, H);
}

/* The gold edge, drawn around as the card arrives. */
function edge(g, x, y, w, h, r, t) {
  const per = 2 * (w + h);
  g.setLineDash([per * easeOut(at(t, 0, 900)), per]);
  roundRect(g, x, y, w, h, r);
  g.lineWidth = EDGE;
  g.strokeStyle = GOLD;
  g.stroke();
  g.setLineDash([]);
}

/* A white pill with a number in it: "9 sessions". */
function pill(g, x, y, w, h, text, scale) {
  g.save();
  g.translate(x + w / 2, y + h / 2);
  g.scale(scale, scale);
  roundRect(g, -w / 2, -h / 2, w, h, 54);
  g.fillStyle = "rgba(255, 255, 255, 0.94)";
  g.fill();
  g.fillStyle = "#12162b";
  g.textAlign = "center";
  g.font = `740 52px ${FONT}`;
  g.fillText(text, 0, 18, w - 48);
  g.textAlign = "left";
  g.restore();
}

/* Confetti falling past the skater, in the video only: on the screen it falls over the whole page (confetti.js). */
function fall(g, H, t) {
  const c = ["#ffd15c", "#ffffff", "#ff8fa9", "#7fe3cf", "#b9a5ff"];
  for (let i = 0; i < 46; i++) {
    const u = (t - 350 - (i % 9) * 90) / 2600;
    if (u <= 0 || u >= 1) continue;
    g.save();
    g.globalAlpha = Math.min(1, (1 - u) * 4);
    g.translate(((i * 0.618) % 1) * W + Math.sin(u * 7 + i) * 34, (u * 1.15 - 0.08 - ((i * 0.37) % 0.25)) * H);
    g.rotate(i + u * 9);
    g.fillStyle = c[i % c.length];
    g.fillRect(-15, -8, 30, 16);
    g.restore();
  }
}

/* Your skater, standing in the box: a still picture, or one picture of a whole jump's sheet (skill/moving.js). */
function figure(g, box, f, i, t) {
  const p = easeOut(at(t, FIGURE_AT, 600));
  g.save();
  g.globalAlpha = p;
  if (i != null && f.sheet) {
    /* A sheet's picture has room over and beside the skater for the jump: this much of it is the skater standing. */
    const s = f.sheet, h = box.h / 0.72, w = (h * s.w) / s.h;
    g.drawImage(s.img, (i % s.across) * s.w, Math.floor(i / s.across) * s.h, s.w, s.h, box.x + box.w / 2 - w / 2, box.y + box.h - h * 0.955, w, h);
  } else if (f.still) {
    const k = Math.min(box.w / f.still.width, box.h / f.still.height), w = f.still.width * k, h = f.still.height * k;
    g.drawImage(f.still, box.x + (box.w - w) / 2, box.y + box.h - h + (1 - p) * 60, w, h);
  }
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

/* card: { H, label, title, when, rink, since, stamps: [{big, small}], measure, moment: { frames, w, h, peak } | null, figure: { still,
   sheet } | null, late (how long after the card they were ready, in ms), waiting (the figure is still being drawn), emblem, photo, out }. out: to keep or share, in the shape of a phone's
   screen, with what it's for and the app's name on it; on the page both are around it already. frame: which picture of the jump to
   draw: the skeleton's (the caller loops it; the top of the jump if none), or your skater's. */
export function drawCard(canvas, card, t = Infinity, frame = null) {
  const H = card.H || 1920;
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d");
  g.textAlign = "left";
  backdrop(g, H);

  /* On a phone's own screen the edge leaves room above and below for its clock and its bar. */
  const px = card.out ? 46 : EDGE / 2, py = card.out ? Math.round(H * 0.055) : EDGE / 2, pw = W - 2 * px, ph = H - 2 * py;
  const x0 = card.out ? 128 : 88, inner = W - 2 * x0;

  /* The words at the top slide up into place. */
  const rise = (start) => {
    const p = easeOut(at(t, start, 600));
    g.globalAlpha = p;
    return (1 - p) * 30;
  };
  let y = py + 92, dy = rise(150);
  if (card.out) {
    y += 20;
    g.fillStyle = GOLD;
    g.font = `740 46px ${FONT}`;
    g.fillText(card.label, x0, y + dy, inner);
    y += 40;
  }
  y += 62;
  dy = rise(250);
  g.fillStyle = "#ffffff";
  /* A long name wraps onto a second (or third) line, smaller if it must, rather than being squeezed sideways to fit
     (simulator test, 2026-12-05). */
  const titleLines = wrapTitle(g, card.title, inner);
  titleLines.lines.forEach((l, k) => {
    if (k) y += titleLines.size * 1.08;
    g.fillText(l, x0, y + dy, inner);
  });
  g.letterSpacing = "0px";
  dy = rise(400);
  g.fillStyle = DIM;
  g.font = `600 44px ${FONT}`;
  y += 10;
  for (const line of [card.when, card.rink && `at ${card.rink}`]) if (line) g.fillText(line, x0, (y += 58) + dy, inner);
  /* Jump Lab's own number, and that it was measured and not judged. */
  g.font = `500 34px ${FONT}`;
  if (card.measure) for (const line of card.measure.split(" · ")) g.fillText(line, x0, (y += 48) + dy, inner);
  g.globalAlpha = 1;

  /* The moment fills the room left between the words and the numbers. */
  const bottom = py + ph - (card.out ? 130 : 70) - (card.since ? 62 : 0), pills = card.stamps.slice(0, 2), tall = pills.length ? 150 : 0, top = y + 40;
  const box = { x: x0, y: top, w: inner, h: Math.max(360, bottom - tall - (tall ? 42 : 20) - top) };
  const m = card.moment;
  if (m && m.frames[m.peak]) {
    g.save();
    g.globalAlpha = easeOut(at(t, 450, 700));
    if (card.photo) {
      roundRect(g, box.x, box.y, box.w, box.h, 54);
      g.clip();
    }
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
    g.restore();
  } else if (card.figure) figure(g, box, card.figure, frame, t - (card.late || 0));
  else if (!card.waiting) emblem(g, box, card.emblem || "skill", t);
  if (card.out && t !== Infinity) fall(g, H, t);

  if (card.since) {
    g.globalAlpha = easeOut(at(t, 900, 600));
    g.fillStyle = "#ffffff";
    g.font = `600 40px ${FONT}`;
    g.textAlign = "center";
    g.fillText(card.since, W / 2, bottom + 62, inner);
    g.textAlign = "left";
    g.globalAlpha = 1;
  }
  /* The numbers land one by one. */
  const gap = 26, wide = (inner - gap * (pills.length - 1)) / Math.max(1, pills.length), times = STAMP_TIMES(pills.length);
  pills.forEach((s, k) => {
    const p = at(t, times[k], 420);
    if (p > 0) pill(g, x0 + k * (wide + gap), bottom - tall, wide, tall, `${s.big} ${s.small}`, t === Infinity ? 1 : 0.6 + 0.4 * thunk(p));
  });
  if (card.out) {
    g.fillStyle = "rgba(255, 255, 255, 0.85)";
    g.font = `720 36px ${FONT}`;
    g.textAlign = "center";
    g.fillText("Skate Lodge", W / 2, py + ph - 56);
    g.textAlign = "left";
  }
  edge(g, px, py, pw, ph, card.out ? 96 : 84, t);
}

/* The title in as few lines as fit (at most 3), at the largest size that lets every word fit across: 116px for a short
   name, then down to 54. Sets the context's font to the size chosen. */
function wrapTitle(g, title, width) {
  const words = String(title).split(/\s+/).filter(Boolean);
  const sizes = String(title).length > 16 ? [88, 72, 60, 54] : [116, 98, 78, 64, 54];
  let best = null;
  for (const size of sizes) {
    g.font = `760 ${size}px ${FONT}`;
    g.letterSpacing = "-3px";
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
