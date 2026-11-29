/* Confetti and stars over the whole screen for a few seconds. Never runs when the phone asks for less motion. */

export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const COLORS = ["#f4c04e", "#ffd98a", "#7fd0ff", "#ffffff", "#d9382c", "#2a7fc1"];

export function confetti(canvas, { pieces = 140, ms = 3200 } = {}) {
  if (reducedMotion()) return () => {};
  const dpr = Math.min(window.devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const g = canvas.getContext("2d");
  g.scale(dpr, dpr);
  const parts = Array.from({ length: pieces }, (_, k) => {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9, v = 7 + Math.random() * 9;
    return { x: w / 2 + (Math.random() - 0.5) * 60, y: h * 0.55, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.4, s: 5 + Math.random() * 8, c: COLORS[k % COLORS.length], star: k % 5 === 0 };
  });
  const start = performance.now();
  let raf = 0;
  const step = (now) => {
    const t = now - start;
    g.clearRect(0, 0, w, h);
    if (t > ms) return;
    g.globalAlpha = t > ms - 700 ? (ms - t) / 700 : 1;
    for (const p of parts) {
      p.vy += 0.28;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.r);
      g.fillStyle = p.c;
      if (p.star) {
        g.beginPath();
        for (let k = 0; k < 10; k++) {
          const rr = k % 2 ? p.s * 0.45 : p.s, a = (k * Math.PI) / 5;
          g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        g.fill();
      } else g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      g.restore();
    }
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => (cancelAnimationFrame(raf), g.clearRect(0, 0, w, h));
}
