/* Small things both of the rink map's pictures use: soft light, beams, a sky, and a rink's rounded shape. */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";

const sheet = (w, h, fill) => {
  const u = document.createElement("canvas");
  u.width = w;
  u.height = h;
  fill(u.getContext("2d"));
  return new THREE.CanvasTexture(u);
};
export const glowTex = sheet(128, 128, (g) => {
  const q = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [a, c] of [[0, "#fff"], [0.25, "#ffffff8c"], [0.6, "#ffffff24"], [1, "#fff0"]]) q.addColorStop(a, c);
  g.fillStyle = q;
  g.fillRect(0, 0, 128, 128);
});
const beamTex = sheet(64, 256, (g) => {
  for (let x = 0; x < 64; x++) {
    const k = Math.sin((x / 63) * Math.PI) ** 1.6, q = g.createLinearGradient(0, 256, 0, 0);
    for (const [a, o] of [[0, 0.85 * k], [0.35, 0.34 * k], [1, 0]]) q.addColorStop(a, `rgba(255,255,255,${o})`);
    g.fillStyle = q;
    g.fillRect(x, 0, 1, 256);
  }
});
export const glow = (color, size, opacity = 1) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
  s.scale.set(size, size * 0.8, 1);
  return s;
};
export const beam = (color, w, h, opacity) => {
  const b = new THREE.Sprite(new THREE.SpriteMaterial({ map: beamTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  b.center.set(0.5, 0);
  b.scale.set(w, h, 1);
  return b;
};
export const round = (w, h, q) => {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2, P = Math.PI;
  s.moveTo(x + q, y);
  s.lineTo(x + w - q, y);
  s.absarc(x + w - q, y + q, q, -P / 2, 0);
  s.lineTo(x + w, y + h - q);
  s.absarc(x + w - q, y + h - q, q, 0, P / 2);
  s.lineTo(x + q, y + h);
  s.absarc(x + q, y + h - q, q, P / 2, P);
  s.lineTo(x, y + q);
  s.absarc(x + q, y + q, q, P, P * 1.5);
  return s;
};
/* A band round a rink: the outside grown by a, the inside by b. */
export const band = (W, H, q, a, b, seg = 30) => {
  const e = round(W + a * 2, H + a * 2, q + a);
  e.holes.push(new THREE.Path(round(W + b * 2, H + b * 2, q + b).getPoints(seg).reverse()));
  return e;
};
export const sky = (stops) => {
  const t = sheet(16, 512, (g) => {
    const q = g.createLinearGradient(0, 0, 0, 512);
    for (const [a, c] of stops) q.addColorStop(a, c);
    g.fillStyle = q;
    g.fillRect(0, 0, 16, 512);
  });
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
/* Everything a picture made is given back; the shared soft lights stay for the next one. */
export function drop(scene) {
  scene.traverse((m) => {
    if (!m.isSkinnedMesh && !m.isSprite) m.geometry?.dispose();
    if (m.material && ![glowTex, beamTex].includes(m.material.map)) m.material.map?.dispose();
    m.material?.dispose?.();
    m.skeleton?.dispose();
  });
  scene.background?.dispose?.();
}
