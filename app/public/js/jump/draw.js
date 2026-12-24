/* Drawing a skeleton, and a ghost of another jump laid over it. Everything is drawn on the phone into a canvas; nothing is
   sent anywhere. The milestone card is in celebrate/card.js. */

/* The body's lines between the 33 points MediaPipe gives (the face points, 0 to 10, are left out). */
export const BONES = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32],
  [15, 17], [15, 19], [15, 21], [17, 19], [16, 18], [16, 20], [16, 22], [18, 20],
];

const mid = (p, a, b) => [(p[a][0] + p[b][0]) / 2, (p[a][1] + p[b][1]) / 2];

/* Draws points p (0 to 1 across a picture) into a box of width W and height H at (x0, y0), via a point mapper. */
export function drawSkeleton(g, p, map, { color = "#7fd0ff", joint = true, dots = null, width = 3, minSeen = 0.3 } = {}) {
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
    g.fillStyle = dots || (n % 2 ? "#ffd36b" : "#ffffff");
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
