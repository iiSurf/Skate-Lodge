/* Drawing a skeleton, a ghost of another jump laid over it, and the milestone card picture. Everything is drawn on the phone
   into a canvas; nothing is sent anywhere. */

/* The body's lines between the 33 points MediaPipe gives (the face points, 0 to 10, are left out). */
export const BONES = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32],
  [15, 17], [15, 19], [15, 21], [17, 19], [16, 18], [16, 20], [16, 22], [18, 20],
];

const mid = (p, a, b) => [(p[a][0] + p[b][0]) / 2, (p[a][1] + p[b][1]) / 2];

/* Draws points p (0 to 1 across a picture) into a box of width W and height H at (x0, y0), via a point mapper. */
export function drawSkeleton(g, p, map, { color = "#7fd0ff", joint = true, width = 3, minSeen = 0.3 } = {}) {
  g.lineWidth = width;
  g.lineCap = "round";
  g.strokeStyle = color;
  for (const [a, b] of BONES) {
    if (p[a][2] < minSeen || p[b][2] < minSeen) continue;
    const [ax, ay] = map(p[a]), [bx, by] = map(p[b]);
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(bx, by);
    g.stroke();
  }
  if (!joint) return;
  p.forEach((k, n) => {
    if (n < 11 || k[2] < minSeen) return;
    const [x, y] = map(k);
    g.fillStyle = n % 2 ? "#ffd36b" : "#ffffff";
    g.beginPath();
    g.arc(x, y, width * 1.3, 0, Math.PI * 2);
    g.fill();
  });
}

/* In pixels of a w-by-h picture: where the hips are and how long the torso is. */
export function bodyFrame(p, w, h) {
  const hip = mid(p, 23, 24), sh = mid(p, 11, 12);
  return { hx: hip[0] * w, hy: hip[1] * h, torso: Math.hypot((sh[0] - hip[0]) * w, (sh[1] - hip[1]) * h) };
}

/* The middle torso length over a jump's frames, so the ghost doesn't grow and shrink from frame to frame. */
export function steadyTorso(frames, w, h) {
  const t = frames.filter(Boolean).map((p) => bodyFrame(p, w, h).torso).filter((x) => x > 0).sort((a, b) => a - b);
  return t.length ? t[Math.floor(t.length / 2)] : null;
}

/* Maps a ghost's point into the current clip's picture: the ghost's hips onto the skater's hips, scaled so the torsos match.
   Returns points in 0 to 1 across the current picture. */
export function placeGhost(ghostP, ghost, here) {
  const gb = bodyFrame(ghostP, ghost.w, ghost.h), k = here.torso / ghost.torso;
  return ghostP.map(([x, y, seen]) => [(here.hx + (x * ghost.w - gb.hx) * k) / here.w, (here.hy + (y * ghost.h - gb.hy) * k) / here.h, seen]);
}

/* ---------- the milestone card ---------- */

/* Draws the card into a 1080 by 1350 canvas (a phone-friendly portrait picture). Only what is passed in appears: no rink,
   no time and no username unless the skater turned them on. `photo` is a picture of the moment (a video frame), or null to
   draw the skeleton alone, which shows nobody. */
export function drawCard(canvas, { title, line, frames, w, h, peak, photo = null, date = null }) {
  const W = 1080, H = 1350;
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d");
  g.fillStyle = "#0e2347";
  g.fillRect(0, 0, W, H);
  g.strokeStyle = "#f4c04e";
  g.lineWidth = 18;
  g.strokeRect(36, 36, W - 72, H - 72);

  /* The moment: a square window in the middle of the card. */
  const box = { x: 110, y: 300, s: 860 };
  g.fillStyle = "#132e5a";
  g.fillRect(box.x, box.y, box.s, box.s);
  const p = frames[peak];
  if (p) {
    const b = bodyFrame(p, w, h);
    const span = Math.max(b.torso * 3.6, 1); // the body is three to four torsos tall
    const scale = (box.s * 0.86) / span;
    const map = ([x, y]) => [box.x + box.s / 2 + (x * w - b.hx) * scale, box.y + box.s * 0.52 + (y * h - b.hy) * scale];
    g.save();
    g.beginPath();
    g.rect(box.x, box.y, box.s, box.s);
    g.clip();
    if (photo) {
      /* The same window cut from the video frame, so the skeleton sits on the skater. */
      const sx = b.hx - (box.s / 2) / scale, sy = b.hy - (box.s * 0.52) / scale;
      g.drawImage(photo, sx, sy, box.s / scale, box.s / scale, box.x, box.y, box.s, box.s);
      g.fillStyle = "rgba(14, 35, 71, 0.25)";
      g.fillRect(box.x, box.y, box.s, box.s);
    }
    /* A faint trail of the frames before, then the moment itself. */
    for (const [back, alpha] of [[12, 0.18], [8, 0.3], [4, 0.45]]) {
      const q = frames[peak - back];
      if (q) drawSkeleton(g, q, map, { color: `rgba(127, 208, 255, ${alpha})`, joint: false, width: 8 });
    }
    drawSkeleton(g, p, map, { width: 10 });
    g.restore();
  }

  g.fillStyle = "#f4c04e";
  g.font = "800 44px system-ui, -apple-system, sans-serif";
  g.fillText("FIRST LANDED", 110, 150);
  g.fillStyle = "#ffffff";
  g.font = "800 84px system-ui, -apple-system, sans-serif";
  g.fillText(title, 110, 245, W - 220);
  g.fillStyle = "#c8d6e6";
  g.font = "500 38px system-ui, -apple-system, sans-serif";
  if (line) g.fillText(line, 110, 1230, W - 220);
  if (date) g.fillText(date, 110, 1280, W - 220);
  g.font = "800 30px system-ui, -apple-system, sans-serif";
  g.fillStyle = "#f4c04e";
  g.textAlign = "right";
  g.fillText("SKATE LODGE", W - 110, 1280);
  g.textAlign = "left";
}

/* Saves the card: the phone's share sheet where it can take a picture (on an iPhone: Save Image), or else a download. */
export async function saveCard(canvas, name) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("The picture couldn't be made.");
  const file = new File([blob], `${name}.png`, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch (err) {
      if (err.name === "AbortError") return "cancelled";
    }
  }
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return "downloaded";
}
