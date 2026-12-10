/* Two figure skate blades in 3-D, for the blade time drawings (2026-12-09). Their shapes follow the side photos of two real
   blades the owner linked (a one-piece steel blade, and a steel runner held in a carbon frame), with no names or logos.
   Units are about 0.85 mm: x runs from the tail (0) to the toe pick (270), y up from the ice.
     "classic": one piece of steel. A tail past the heel, a narrow heel neck, a deep runner on an 8 foot rocker, a toe stanchion
       with one big rounded window under the sole plate, and a cross-cut toe pick down the front.
     "frame": a slimmer steel runner held by a grey carbon frame. An open heel (a post and a long strut, with a slot in the
       steel under them), a toe frame with a long window over the runner and a small rounded triangle at the front, and rivets.
   How it looks real: polished steel lit by soft boxes (an environment map), brushed sides from a generated normal map, shading
   baked where parts meet (an ambient occlusion map), rounded edges that catch the light, and a soft contact shadow.
   renderBlade(options) draws one picture and gives back a PNG data URL. The steel runner is the progress bar: it fills from
   heel to toe, tinted, dulled or glowing, by `pct`. Made for drawings only: the app would ship finished pictures, not this. */

import * as THREE from "../app/public/vendor/three-0.160.0/three.module.min.js";

/* ---------- The profile ---------- */

const V = (x, y) => new THREE.Vector2(x, y);
// An 8 foot rocker, a tail that lifts, and a sharper curve near the toe (the spin rocker).
export function ybot(x) {
  let y = ((x - 150) * (x - 150)) / 5736;
  if (x < 25) y += (25 - x) * (25 - x) * 0.006;
  if (x > 202) y += (x - 202) * (x - 202) * 0.0024;
  return y;
}
const GLSL_YBOT = "float ybot(float x){ float d=x-150.; float y=d*d/5736.; if(x<25.) y+=(25.-x)*(25.-x)*.006; if(x>202.) y+=(x-202.)*(x-202.)*.0024; return y; }";
const RT = 20.6; // the classic runner's top edge, between the stanchions
const HEEL_Y = 44.5; // under the heel plate
export const soleY = (x) => 41.5 + (x - 149) * 0.0258; // under the sole plate, which rises a little toward the toe

function quad(pts, p0, c, p1, n = 10) {
  for (let i = 1; i <= n; i++) {
    const t = i / n, a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, d = t * t;
    pts.push(V(a * p0[0] + b * c[0] + d * p1[0], a * p0[1] + b * c[1] + d * p1[1]));
  }
}
const curve = (pts, closed) => new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), closed, "centripetal");
const run = (pts, n) => curve(pts, false).getPoints(n).map((p) => V(p.x, p.y));
const loop = (pts, n) => curve(pts, true).getPoints(n).slice(0, n).map((p) => V(p.x, p.y));
/* Cross-cut toe pick teeth: from each tip, back and up into a notch, then out to the next tip. */
function teeth(tips, depth) {
  const out = [];
  for (let i = 0; i < tips.length; i++) {
    const [x, y] = tips[i];
    out.push([x, y]);
    if (i === tips.length - 1) break;
    const [nx, ny] = tips[i + 1], dx = nx - x, dy = ny - y, l = Math.hypot(dx, dy);
    out.push([x + dx * 0.68 - (dy / l) * depth, y + dy * 0.68 + (dx / l) * depth]);
  }
  return out;
}
const CLASSIC_TIPS = [[251.5, 5.9], [256.4, 9.0], [259.4, 12.0], [262.2, 15.0], [264.8, 18.0], [267.0, 21.0], [268.8, 23.9], [270.6, 26.9]];
const FRAME_TIPS = [[258.5, 7.4], [261.8, 10.1], [264.6, 12.7], [267.0, 15.2], [269.6, 17.8]];

/* The classic blade's steel, all one piece. */
function classicSteel() {
  const p = [];
  const v = (x, y) => p.push(V(x, y));
  v(1.4, ybot(1.4) + 0.9);
  for (let x = 3; x <= 247.5; x += 2.5) v(x, ybot(x));
  // the drag pick, then the cross-cut teeth up the front, each pointing forward and down
  for (const [x, y] of teeth(CLASSIC_TIPS, 2.2)) v(x, y);
  // the toe sweeps up and back to the front of the sole plate
  p.push(...run([[270.6, 26.9], [268.4, 28.4], [265.6, 31.4], [262.6, 36], [258.8, 40.4], [253.6, 43.7], [247, 45.4]], 16).slice(1));
  for (let x = 242; x >= 166; x -= 6) v(x, soleY(x) + 0.4);
  v(164.5, soleY(164.5) + 0.4);
  // the toe stanchion's back edge curves down into the arch
  quad(p, [164.5, soleY(164.5) + 0.4], [163.8, 22.5], [142, RT], 18);
  for (let x = 138; x >= 93; x -= 3) v(x, RT);
  v(90, RT);
  // a wide curve up to the narrow heel neck, then a tight one down to the tail
  quad(p, [90, RT], [55.2, 20.9], [54.6, 35.5], 16);
  v(54.8, HEEL_Y + 0.4); v(45.6, HEEL_Y + 0.4); v(36.4, HEEL_Y + 0.4);
  v(36.7, 40);
  quad(p, [36.7, 40], [36.3, 22.6], [23.5, 21.5], 16);
  for (const x of [20, 15, 10, 5.5]) v(x, 21.5 - (23.5 - x) * 0.026);
  quad(p, [5.5, 21.03], [0.5, 21.0], [0.5, 17.5], 6);
  v(0.45, 11); v(0.7, 9.0);
  return p;
}
const CLASSIC_WINDOW = [[191, 41.3], [187.6, 39.4], [186, 35.5], [186.4, 30.5], [189, 26.2], [194.5, 23.4], [203, 22.2], [212, 21.9], [221, 22.4],
  [229, 23.9], [234.8, 26.6], [238.2, 30.4], [239.6, 35], [239, 39.6], [236.5, 42.3], [228, 42.1], [215, 41.8], [202, 41.5]];

/* The frame blade's steel: a slimmer runner whose top edge shows under the frame, and goes up inside it where it's held. */
function frameSteel() {
  const p = [];
  const v = (x, y) => p.push(V(x, y));
  v(1.6, ybot(1.6) + 0.8);
  for (let x = 3; x <= 255.5; x += 2.5) v(x, ybot(x));
  for (const [x, y] of [...teeth(FRAME_TIPS, 1.8), [267.4, 19.6], [264.8, 21.8], [262, 23.6], [250, 23.6], [240, 23.6], [232, 23.4], [229.6, 22.0]]) v(x, y);
  // under the toe frame, the steel's top edge is the bottom of the long window
  p.push(...run([[227.4, 20.6], [222.9, 19.6], [214, 17.6], [206.6, 16.1], [193, 13.4], [179.4, 12.3], [166, 12.0], [154, 12.4], [148.6, 13.6], [146, 15.4]], 36));
  for (const [x, y] of [[145.4, 18.5], [144.5, 21.5], [140, 22.0], [130, 22.0], [124, 21.8], [112, 21.5], [100, 21.0], [90, 20.4], [84, 20.0],
    [72, 19.4], [60, 18.8], [46, 18.0], [38, 17.4], [24, 16.8], [16, 16.2], [8, 15.8], [5, 15.7]]) v(x, y);
  quad(p, [5, 15.7], [0.8, 15.7], [0.8, 12.5], 6);
  v(0.8, 10.4); v(1.0, 9.0);
  return p;
}
// the slot through the steel under the open heel
const FRAME_SLOT = [[49.5, 15.6], [62, 16.4], [74, 17.3], [79.2, 17.6], [80.4, 17.0], [78.5, 15.9], [70, 13.6], [60, 11.2], [51.5, 9.9], [48.4, 10.6], [47.2, 12.6], [47.6, 14.6]];
// the heel frame: a post down the back, a long strut forward to the runner, the heel plate on top, and an open space between
const HEEL_FRAME = [[23.4, 13.6], [23.1, 17], [23.2, 25], [23.8, 34], [24.6, 41], [25.6, 44.6], [34, 45.2], [45, 45.2], [56, 45.2], [62.6, 45.0],
  [64.6, 43.2], [67.5, 40.2], [72, 35.6], [77, 31], [81.5, 27.4], [85.2, 24.6], [86.6, 23.2], [86.2, 21.4], [84.6, 19.7], [81, 20.0], [74, 23.0],
  [67.5, 26.2], [60, 29.6], [54.8, 31.6], [50, 32.6], [47.4, 31.6], [46.0, 28.5], [45.2, 24], [44.7, 19.6], [44.5, 16.2], [43.6, 13.4],
  [41.5, 12.2], [34, 12.0], [27, 12.1], [24.6, 12.6]];
const HEEL_SLIT = [[34.2, 41.6], [38.5, 41.9], [42.8, 41.6], [43.2, 40.6], [40.2, 33], [36.6, 25], [35.2, 22.4], [34.4, 22.6], [33.9, 25], [33.8, 33], [33.8, 40]];
// the toe frame: a strut up from the runner, a rail under the sole plate, the long window, and a nose down to the toe pick
const TOE_FRAME = [[133.6, 26.6], [130.2, 26.1], [128.2, 24.2], [127.8, 21.6], [128.8, 19.0], [131.2, 17.5], [134.5, 17.2], [138.5, 17.7],
  [142.5, 18.9], [145.6, 20.6], [147.6, 23.6], [152, 27.5], [160, 31.6], [172, 34.0], [188.4, 34.8], [204, 34.2], [215, 32.6], [222.9, 29.6],
  [226.2, 25.5], [227.6, 22.5], [229.2, 20.0], [234, 18.0], [243, 17.2], [254, 18.4], [261, 18.2], [263.8, 18.0], [265.6, 20.4], [266.6, 24],
  [267.0, 29], [266.6, 34], [265.0, 39.4], [262.6, 43.2], [260.0, 44.9], ...[250, 230, 210, 190, 170, 157].map((x) => [x, soleY(x) + 0.5]),
  [154, 41.4], [151, 39.4], [145, 34.6], [139, 30.2], [135.8, 27.6]];
const TOE_TRIANGLE = [[232.4, 40.0], [240.5, 40.6], [248.6, 40.8], [249.6, 39.6], [246.0, 35.0], [241.6, 30.2], [240.0, 29.6], [238.6, 30.6], [234.5, 35.5], [231.6, 38.8]];
const RIVETS = [[28.2, 22.6], [68.5, 29.2], [133, 22.2], [150.8, 33.6], [256.5, 39.4]];

const PICK_NOTCHES = { classic: teeth(CLASSIC_TIPS, 2.2).filter((_, i) => i % 2), frame: teeth(FRAME_TIPS, 1.8).filter((_, i) => i % 2) };

/* ---------- Textures, in the profile's units: u = x / 280, v = y / 70 ---------- */

const TW = 4096, TH = 1024, MMX = TW / 280, MMY = TH / 70;
const px = (x) => x * MMX, py = (y) => TH - y * MMY;

function brushed() {
  const c = document.createElement("canvas"); c.width = TW; c.height = TH;
  const g = c.getContext("2d");
  g.fillStyle = "rgb(128,128,128)"; g.fillRect(0, 0, TW, TH);
  // brushed steel: long fine streaks along the blade
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 9000; i++) {
    const y = rnd() * TH, x = rnd() * TW, len = 200 + rnd() * 1800, k = rnd() < 0.5 ? 150 : 106;
    g.strokeStyle = `rgba(${k},${k},${k},${0.05 + rnd() * 0.12})`;
    g.lineWidth = 0.6 + rnd() * 1.4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y + (rnd() - 0.5) * 2); g.stroke();
  }
  return c;
}

function normalFromHeight(hc, strength) {
  const g = hc.getContext("2d");
  const W = hc.width, H = hc.height;
  const src = g.getImageData(0, 0, W, H).data;
  const out = document.createElement("canvas"); out.width = W; out.height = H;
  const og = out.getContext("2d");
  const img = og.createImageData(W, H), d = img.data;
  const h = (x, y) => src[(((y + H) % H) * W + ((x + W) % W)) * 4] / 255;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength, dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1), i = (y * W + x) * 4;
      d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
  }
  og.putImageData(img, 0, 0);
  return out;
}

/* A fine, even grain for the carbon frame's satin paint. */
function grain() {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "rgb(128,128,128)"; g.fillRect(0, 0, 1024, 256);
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26000; i++) { const k = rnd() < 0.5 ? 146 : 110; g.fillStyle = `rgba(${k},${k},${k},.5)`; g.fillRect(rnd() * 1024, rnd() * 256, 1.4, 1.4); }
  return c;
}

/* Shading where parts meet. */
function aoCanvas(type) {
  const c = document.createElement("canvas"); c.width = TW / 2; c.height = TH / 2;
  const g = c.getContext("2d");
  g.scale(0.5, 0.5);
  g.fillStyle = "#fff"; g.fillRect(0, 0, TW, TH);
  const path = (pts) => { const q = new Path2D(); pts.forEach(([x, y], i) => (i ? q.lineTo(px(x), py(y)) : q.moveTo(px(x), py(y)))); q.closePath(); return q; };
  const band = (x0, x1, y0, y1, a) => {
    const gr = g.createLinearGradient(0, py(y0), 0, py(y1));
    gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(px(x0), py(y0), px(x1) - px(x0), py(y1) - py(y0));
  };
  const spot = (x, y, r, a) => {
    const s = g.createRadialGradient(px(x), py(y), 0, px(x), py(y), r * MMX);
    s.addColorStop(0, `rgba(0,0,0,${a})`); s.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = s; g.fillRect(px(x) - r * MMX, py(y) - r * MMX, 2 * r * MMX, 2 * r * MMX);
  };
  const halo = (pts, a, blur) => { g.save(); g.filter = `blur(${blur * MMX}px)`; g.fillStyle = `rgba(0,0,0,${a})`; g.fill(path(pts)); g.restore(); };
  // Like a soft box above it in a product photo: each side is brightest near the top and falls off toward the edge it skates on.
  for (let x = 0; x < 280; x += 1) {
    const b = ybot(x), gr = g.createLinearGradient(0, py(b), 0, py(b + 30));
    gr.addColorStop(0, "rgba(0,0,0,.42)"); gr.addColorStop(0.12, "rgba(0,0,0,.38)"); gr.addColorStop(0.45, "rgba(0,0,0,.16)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(px(x), py(b + 30), MMX + 1, py(b) - py(b + 30));
  }
  if (type === "frame") {
    // on the steel, just under the frame's edges (kept off the frame itself)
    const frames = [HEEL_FRAME, TOE_FRAME].map(path);
    g.save();
    const outside = new Path2D(); outside.rect(0, 0, TW, TH); frames.forEach((f) => outside.addPath(f));
    g.clip(outside, "evenodd");
    g.filter = `blur(${2.6 * MMX}px)`; g.fillStyle = "rgba(0,0,0,.6)"; frames.forEach((f) => g.fill(f));
    g.restore();
    halo(FRAME_SLOT, 0.45, 1.6);
    // on the frame: under the plates, round the slit and the triangle, and round each rivet
    band(22, 66, HEEL_Y + 0.6, HEEL_Y - 7, 0.4);
    band(150, 266, soleY(200) + 0.6, soleY(200) - 7, 0.35);
    halo(HEEL_SLIT, 0.45, 1.8); halo(TOE_TRIANGLE, 0.45, 1.8);
    for (const [x, y] of RIVETS) spot(x, y, 3.2, 0.3);
  } else {
    // down the heel neck and the toe stanchion, under the plates
    band(28, 64, HEEL_Y + 0.6, HEEL_Y - 9, 0.5);
    band(150, 252, soleY(200) + 0.8, soleY(200) - 9, 0.45);
    halo(CLASSIC_WINDOW, 0.42, 2.2);
    // the corners where the stanchions meet the runner
    spot(29, 22.5, 7, 0.32); spot(60, 23, 9, 0.28); spot(149, 22.5, 10, 0.32);
  }
  for (const [x, y] of PICK_NOTCHES[type]) spot(x, y, 2.6, 0.5);
  return c;
}

const MAPS = {};
function maps(type) {
  if (MAPS[type]) return MAPS[type];
  const tex = (c, sx = 280, sy = 70) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / sx, 1 / sy);
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 8;
    return t;
  };
  MAPS.normal ??= tex(normalFromHeight(brushed(), 3.2));
  MAPS.grain ??= tex(normalFromHeight(grain(), 1.2), 70, 17.5);
  MAPS[type] = { normal: MAPS.normal, grain: MAPS.grain, ao: tex(aoCanvas(type)) };
  return MAPS[type];
}

/* ---------- The fill: the steel runner is the progress bar ---------- */

function patch(mat, U) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vBP;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvBP = position;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
varying vec3 vBP;
uniform float uFill, uTint, uDull, uGlow, uLine, uGlowLo, uGlowHi, uRamp, uKind;
uniform vec3 uSolid;
${GLSL_YBOT}
float topAt(float x){ return uKind < .5 ? min(28.5, max(21.6, 21.6 + (x - 250.) * .9)) : 24.; }
vec3 ramp(float t){ vec3 a=vec3(.0,.40,.38), b=vec3(.02,.50,.46), c=vec3(.98,.62,.10), d=vec3(.98,.36,.14), e=vec3(.92,.18,.16);
  if(t<.5) return mix(a,b,t/.5); if(t<.68) return mix(b,c,(t-.5)/.18); if(t<.88) return mix(c,d,(t-.68)/.2); return mix(d,e,(t-.88)/.12); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
  float rel = vBP.y - ybot(vBP.x);
  float inRunner = 1. - smoothstep(topAt(vBP.x) - .3, topAt(vBP.x) + .3, vBP.y);
  float used = step(vBP.x, uFill) * inRunner;
  vec3 rc = mix(uSolid, ramp(clamp((vBP.x - 3.) / 268., 0., 1.)), uRamp);
  diffuseColor.rgb = mix(diffuseColor.rgb, rc, used * uTint);
  diffuseColor.rgb *= mix(1., .6, used * uDull);`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, .6, used * uDull);
  roughnessFactor = mix(roughnessFactor, max(roughnessFactor, .2), used * uTint);`)
      .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>
  metalnessFactor = mix(metalnessFactor, .5, used * uTint);`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  float band = smoothstep(uGlowLo - .35, uGlowLo + .35, rel) * (1. - smoothstep(uGlowHi - .35, uGlowHi + .35, rel)) * step(vBP.x, uKind < .5 ? 249. : 256.);
  float front = exp(-pow((vBP.x - uFill) / .8, 2.)) * inRunner * step(4., uFill) * step(uFill, 268.);
  totalEmissiveRadiance += vec3(1., .96, .88) * front * uLine + rc * band * step(vBP.x, uFill) * uGlow + rc * used * uTint * .12;`);
  };
  mat.customProgramCacheKey = () => "bladefill";
}

/* ---------- Building a blade ---------- */

const FINISH = {
  chrome: { color: 0xeef1f5, rough: 0.11, plate: 0xe6eaf0 },
  gold: { color: 0xffdc96, rough: 0.16, plate: 0xffd88a },
  black: { color: 0x2a2f38, rough: 0.22, plate: 0x30353f },
};

/* A plate seen from above: x along the blade, z across it; `pts` is one side (z >= 0), mirrored for the other. */
function plateMesh(half, holes, mat, thick) {
  const side = half.map(([x, z]) => [x, z]);
  const other = half.slice(1, -1).reverse().map(([x, z]) => [x, -z]);
  const s = new THREE.Shape(loop([...side, ...other], 120));
  s.holes = holes.flatMap(([x, z]) => (z ? [[x, z], [x, -z]] : [[x, 0]])).map(([x, z]) => { const h = new THREE.Path(); h.absarc(x, z, 2.0, 0, Math.PI * 2, true); return h; });
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: 0.45, bevelSize: 0.55, bevelSegments: 3, curveSegments: 20 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0.45, 0);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  return m;
}
const PLATES = {
  classic: {
    sole: [[149, 0], [150.2, 9], [156, 15.5], [168, 20.5], [186, 24.5], [206, 28], [224, 29.5], [238, 27], [246.5, 19], [249.6, 9], [250.4, 0]],
    soleHoles: [[156.5, 8.5], [176, 16], [200, 20.5], [224, 21.5], [241, 13]],
    heel: [[26, 0], [26.8, 13], [30.5, 20.5], [39, 23.6], [52, 23.6], [60.5, 20.5], [64.4, 12.5], [65.2, 0]],
    heelHoles: [[33, 13], [57.5, 13], [45.5, 0]],
  },
  frame: {
    sole: [[152, 0], [153, 9], [160, 15.5], [176, 21.5], [200, 26.5], [228, 29], [248, 26], [258.5, 17], [262, 8], [262.8, 0]],
    soleHoles: [[159, 8.5], [180, 16.5], [206, 21], [232, 21], [250, 14], [212, 0]],
    heel: [[25, 0], [25.8, 13], [29.5, 20.5], [38, 23.6], [51, 23.6], [59.5, 20.5], [63, 12.5], [63.8, 0]],
    heelHoles: [[32, 13], [56.5, 13], [44.5, 0]],
  },
};

export function buildBlade(o) {
  const type = o.type === "frame" ? "frame" : "classic";
  const m = maps(type);
  const f = FINISH[o.finish || "chrome"];
  const fillX = 3 + (Math.max(0, Math.min(100, o.pct ?? 0)) / 100) * 268;
  const U = {
    uFill: { value: fillX }, uTint: { value: o.tint ?? 0 }, uDull: { value: o.dull ?? 0 }, uGlow: { value: o.glow ?? 0 },
    uLine: { value: o.line ?? 0 }, uGlowLo: { value: o.glowLo ?? -1 }, uGlowHi: { value: o.glowHi ?? 1.4 },
    uRamp: { value: o.solid ? 0 : 1 }, uSolid: { value: new THREE.Color(o.solid || 0xffffff) }, uKind: { value: type === "frame" ? 1 : 0 },
  };
  const env = o.envBoost ?? 1;
  const group = new THREE.Group();

  // the steel
  const shape = new THREE.Shape(type === "frame" ? frameSteel() : classicSteel());
  shape.holes = [new THREE.Path(loop(type === "frame" ? FRAME_SLOT : CLASSIC_WINDOW, 90))];
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 3.7, bevelEnabled: true, bevelThickness: 0.5, bevelSize: 0.42, bevelSegments: 4, curveSegments: 18 });
  geo.translate(0, 0, -1.85);
  const caps = new THREE.MeshPhysicalMaterial({
    color: f.color, metalness: 1, roughness: f.rough, normalMap: m.normal, normalScale: new THREE.Vector2(0.5, 0.5),
    aoMap: m.ao, aoMapIntensity: 1, anisotropy: 0.22, envMapIntensity: env,
  });
  const walls = new THREE.MeshPhysicalMaterial({ color: f.color, metalness: 1, roughness: f.rough * 0.6, envMapIntensity: env * 1.1 });
  patch(caps, U); patch(walls, U);
  const body = new THREE.Mesh(geo, [caps, walls]);
  body.castShadow = true;
  group.add(body);

  // A freshly ground edge: on a gold blade the sharpening leaves a steel band along the bottom.
  const end = type === "frame" ? 254 : 246;
  if (o.finish === "gold") {
    const pts = [];
    for (let x = 6; x <= end; x += 2) pts.push(V(x, ybot(x) - 0.2));
    for (let x = end; x >= 6; x -= 2) pts.push(V(x, ybot(x) + 1.5));
    const eg = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 4.76, bevelEnabled: false, curveSegments: 4 });
    eg.translate(0, 0, -2.38);
    const em = new THREE.MeshPhysicalMaterial({ color: 0xf4f6fa, metalness: 1, roughness: 0.06, envMapIntensity: env });
    patch(em, U);
    group.add(new THREE.Mesh(eg, em));
  }

  // The hollow: a shallow channel between the two edges, dark from below.
  {
    const pts = [];
    for (let x = 8; x <= end; x += 2) pts.push(V(x, ybot(x) - 0.47));
    for (let x = end; x >= 8; x -= 2) pts.push(V(x, ybot(x) + 0.4));
    const hg = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 2.0, bevelEnabled: false });
    hg.translate(0, 0, -1.0);
    group.add(new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ color: 0x1a1f27, metalness: 0.6, roughness: 0.5 })));
  }

  // the carbon frame, with its rivets
  let plateMat = new THREE.MeshPhysicalMaterial({ color: f.plate, metalness: 1, roughness: f.rough + 0.1, envMapIntensity: env });
  if (type === "frame") {
    const fc = o.frameColor ?? 0x9fa5ad;
    const fcaps = new THREE.MeshPhysicalMaterial({
      color: fc, metalness: 0.45, roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.22, normalMap: m.grain, normalScale: new THREE.Vector2(0.18, 0.18),
      aoMap: m.ao, aoMapIntensity: 1, envMapIntensity: env,
    });
    const fwalls = new THREE.MeshPhysicalMaterial({ color: fc, metalness: 0.45, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2, envMapIntensity: env });
    for (const [outline, holes] of [[HEEL_FRAME, [HEEL_SLIT]], [TOE_FRAME, [TOE_TRIANGLE]]]) {
      const s = new THREE.Shape(loop(outline, 260));
      s.holes = holes.map((h) => new THREE.Path(loop(h, 60)));
      const g = new THREE.ExtrudeGeometry(s, { depth: 5.4, bevelEnabled: true, bevelThickness: 1.3, bevelSize: 1.0, bevelSegments: 6, curveSegments: 12 });
      g.translate(0, 0, -2.7);
      const mesh = new THREE.Mesh(g, [fcaps, fwalls]);
      mesh.castShadow = true;
      group.add(mesh);
    }
    const rg = new THREE.CylinderGeometry(1.45, 1.75, 0.8, 28);
    rg.rotateX(Math.PI / 2);
    const rm = new THREE.MeshPhysicalMaterial({ color: 0x8e969f, metalness: 1, roughness: 0.28, envMapIntensity: env });
    for (const [x, y] of RIVETS) for (const z of [-4.15, 4.15]) { const r = new THREE.Mesh(rg, rm); r.position.set(x, y, z); group.add(r); }
    plateMat = fwalls;
  }

  // the plates, wider than the blade, with screw holes
  const P = PLATES[type];
  const heel = plateMesh(P.heel, P.heelHoles, plateMat, type === "frame" ? 2.8 : 2.3);
  heel.position.y = HEEL_Y;
  const sole = plateMesh(P.sole, P.soleHoles, plateMat, type === "frame" ? 2.8 : 2.3);
  const x0 = P.sole[0][0], a = Math.atan(0.0258);
  sole.geometry.translate(-x0, 0, 0); sole.geometry.rotateZ(a); sole.geometry.translate(x0, soleY(x0), 0);
  group.add(heel, sole);
  return group;
}

/* ---------- Light: soft boxes the chrome reflects ---------- */

/* Each light: [x, y, z, width, height, depth, colour, strength]. The front bands sit behind the camera: flat polished steel
   mirrors them, so they decide how bright the blade's sides are, and the dark gaps between them give the chrome its lines. */
const front = (top) => [[0, 7.6, 11.9, 22, 1.6, 0.2, 0xffffff, top]];
export const ENVS = {
  studio: { room: 0x1a1e26, roomK: 0.4, floor: 0x9aa3b2, floorK: 0.6, panels: [
    [0, 9, 0, 14, 0.2, 8, 0xffffff, 6], [-11.9, 2, 2, 0.2, 6, 12, 0xffffff, 3.5], [11.9, 3, -2, 0.2, 5, 10, 0xffffff, 2.6],
    [0, 3.5, -11.9, 14, 2.4, 0.2, 0xffffff, 2], ...front(2.2)], wallK: 1.6 },
  warm: { room: 0x1a120a, roomK: 0.35, floor: 0x6b4a22, floorK: 0.45, panels: [
    [0, 9, 0, 14, 0.2, 8, 0xfff0d6, 5.5], [-11.9, 2, 2, 0.2, 6, 12, 0xffd79a, 3.4], [11.9, 3, -2, 0.2, 5, 10, 0xfff3e0, 2.4],
    [0, 3.5, -11.9, 14, 2.4, 0.2, 0xffe2b0, 1.8], ...front(1.6)], wallColor: 0xffe2b8, wallK: 1.25 },
  aurora: { room: 0x10142a, roomK: 0.5, floor: 0x2a2f55, floorK: 0.6, panels: [
    [0, 9, 0, 14, 0.2, 8, 0xffffff, 4.5], [-11.9, 2, 2, 0.2, 6, 12, 0x2fe0c4, 4.5], [11.9, 3, -2, 0.2, 5, 10, 0x9b6bff, 4.5],
    [0, 3.5, -11.9, 14, 2.4, 0.2, 0x3b7bff, 3.2], ...front(2)], wallColor: 0xc9f2ea, wallK: 1.4, wall: [[0, 0.1], [0.22, 1], [0.42, 0.2], [0.52, 0.12], [0.66, 1], [0.84, 0.3], [1, 0.08]] },
  night: { room: 0x05070d, roomK: 0.25, floor: 0x0c1220, floorK: 0.4, panels: [
    [0, 9, 0, 5, 0.2, 5, 0xeaf2ff, 8], [-11.9, 2, 2, 0.2, 3, 12, 0x3b7bff, 2.2], [11.9, 3, -2, 0.2, 3, 10, 0x2fe0c4, 2],
    [0, 3.5, -11.9, 14, 1.2, 0.2, 0x6544b8, 1.4], ...front(0.6)], wallColor: 0x9db4f0, wallK: 0.8 },
  ice: { room: 0xcfe3f2, roomK: 1.0, floor: 0xf4f9ff, floorK: 1.4, panels: [
    [0, 9, 0, 16, 0.2, 10, 0xffffff, 4.5], [-11.9, 2, 2, 0.2, 6, 12, 0xeaf6ff, 2.6], [11.9, 3, -2, 0.2, 5, 10, 0xfff4e6, 2.2],
    [0, 3.5, -11.9, 14, 2.4, 0.2, 0xffffff, 1.6], ...front(2)], wallColor: 0xf4faff, wallK: 1.6 },
  ember: { room: 0x1a0c0c, roomK: 0.35, floor: 0x3a1a16, floorK: 0.5, panels: [
    [0, 9, 0, 14, 0.2, 8, 0xffe6dc, 5], [-11.9, 2, 2, 0.2, 6, 12, 0xff7a5c, 4], [11.9, 3, -2, 0.2, 5, 10, 0xffc38a, 2.6],
    [0, 3.5, -11.9, 14, 2.4, 0.2, 0xff9a7a, 1.8], ...front(1.5)], wallColor: 0xffd0c0, wallK: 1.3 },
};
/* The wall behind the camera is what the blade's flat sides mirror. `vc` is the height on that wall (0 top, 1 bottom) the
   sides see from this camera angle; the wall darkens just below it, so the sides go from bright at the top to darker
   toward the edge, the way polished steel looks in a product photo. */
const envCache = {};
function envMap(renderer, name, vc) {
  const key = `${name}:${vc.toFixed(2)}`;
  if (envCache[key]) return envCache[key];
  const e = ENVS[name];
  const scene = new THREE.Scene();
  const box = new THREE.Mesh(new THREE.BoxGeometry(24, 20, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(e.room).multiplyScalar(e.roomK), side: THREE.BackSide }));
  box.position.y = 4; scene.add(box);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(e.floor).multiplyScalar(e.floorK) }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -5.9; scene.add(floor);
  {
    const c = document.createElement("canvas"); c.width = 512; c.height = 256;
    const g = c.getContext("2d");
    const hz = g.createLinearGradient(0, 0, 512, 0);
    for (const [t, v] of e.wall || [[0, 0.8], [0.2, 1], [0.5, 0.78], [0.8, 1], [1, 0.8]]) hz.addColorStop(t, `rgba(255,255,255,${v})`);
    g.fillStyle = hz; g.fillRect(0, 0, 512, 256);
    const vt = g.createLinearGradient(0, 0, 0, 256);
    const k = e.vtK ?? 1;
    const stops = e.vt || [[0, 0.15], [vc - 0.2, 0], [vc - 0.03, 0.02], [vc + 0.03, 0.3 * k], [vc + 0.1, 0.52 * k], [vc + 0.2, 0.66 * k], [1, 0.72 * k]];
    let last = -1;
    for (const [t, a] of stops) { const u = Math.min(1, Math.max(0, t)); if (u <= last) continue; last = u; vt.addColorStop(u, `rgba(0,0,0,${a})`); }
    g.fillStyle = vt; g.fillRect(0, 0, 512, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(24, 14), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(e.wallColor ?? 0xffffff).multiplyScalar(e.wallK ?? 3) }));
    wall.position.set(0, 0, 11.8); wall.rotation.y = Math.PI; scene.add(wall);
  }
  for (const [x, y, z, w, h, d, c, k] of e.panels) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }));
    p.position.set(x, y, z); scene.add(p);
  }
  const pm = new THREE.PMREMGenerator(renderer);
  envCache[key] = pm.fromScene(scene, 0.02).texture;
  pm.dispose();
  return envCache[key];
}

/* ---------- Ice, for the pictures where the blade stands on it ---------- */

function iceTexture(tint) {
  const c = document.createElement("canvas"); c.width = c.height = 1024;
  const g = c.getContext("2d");
  const grd = g.createLinearGradient(0, 0, 0, 1024);
  grd.addColorStop(0, tint[0]); grd.addColorStop(1, tint[1]);
  g.fillStyle = grd; g.fillRect(0, 0, 1024, 1024);
  let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) {
    g.strokeStyle = `rgba(255,255,255,${0.08 + r() * 0.3})`; g.lineWidth = 0.5 + r() * 1.6;
    const x = r() * 1024, y = r() * 1024, rad = 200 + r() * 900, a = r() * Math.PI * 2, sweep = 0.1 + r() * 0.5;
    g.beginPath(); g.arc(x, y, rad, a, a + sweep); g.stroke();
  }
  for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(255,255,255,${r() * 0.35})`; g.fillRect(r() * 1024, r() * 1024, 1.5, 1.5); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

/* ---------- One picture ---------- */

let RENDERER = null;
function renderer() {
  if (RENDERER) return RENDERER;
  RENDERER = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  RENDERER.setPixelRatio(1);
  RENDERER.toneMapping = THREE.ACESFilmicToneMapping;
  RENDERER.toneMappingExposure = 1;
  RENDERER.shadowMap.enabled = true;
  RENDERER.shadowMap.type = THREE.PCFSoftShadowMap;
  RENDERER.localClippingEnabled = true;
  return RENDERER;
}

function fit(camera, objects, dir, target, margin) {
  const box = new THREE.Box3();
  objects.forEach((o) => box.expandByObject(o));
  const corners = [];
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) corners.push(new THREE.Vector3(x, y, z));
  let d = 600;
  for (let i = 0; i < 6; i++) {
    camera.position.copy(target).addScaledVector(dir, d);
    camera.lookAt(target); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    let m = 0;
    for (const c of corners) { const p = c.clone().project(camera); m = Math.max(m, Math.abs(p.x), Math.abs(p.y)); }
    d *= m / margin;
  }
  camera.position.copy(target).addScaledVector(dir, d);
  camera.lookAt(target);
}

/* Options: w, h (pixels); view: side | high | threeq | low | toe | pair | top; finish; env; pct; tint, dull, glow, line,
   glowLo, glowHi, solid; ground: shadow | ice | none; bg (a colour, or none for a clear background); margin; bloom;
   exposure; key: [x, y, z] for the light that makes the glints and the shadow; shift: [x, y] to move the blade in the frame. */
export function renderBlade(o, font = '"Atkinson Hyperlegible Next", sans-serif') {
  const r = renderer();
  r.setSize(o.w, o.h, false);
  r.toneMappingExposure = o.exposure ?? 1;
  const scene = new THREE.Scene();
  const views = {
    side: [0, 0.1, 1], high: [0, 0.32, 1], threeq: [0.95, 0.42, 1], low: [0.55, -0.05, 1], toe: [0.7, 0.3, 0.6],
    pair: [0.35, 0.95, 1], top: [0.15, 1.6, 1], back: [-0.9, 0.35, 1],
  };
  const dir = new THREE.Vector3(...(o.dir || views[o.view || "high"])).normalize();
  const vc = Math.round(((7 + (dir.y * 11.8) / Math.max(0.2, Math.abs(dir.z))) / 14) * 50) / 50;
  scene.environment = envMap(r, o.env || "studio", o.vc ?? vc);
  if (o.bg) scene.background = new THREE.Color(o.bg);

  const blades = [];
  const one = buildBlade(o);
  one.position.set(-136, 0, 0);
  if (o.view === "pair") {
    const two = buildBlade(o);
    two.position.set(-118, 0, -78);
    scene.add(two); blades.push(two);
  }
  scene.add(one); blades.push(one);

  const key = new THREE.DirectionalLight(0xffffff, o.keyK ?? 2.2);
  key.position.set(...(o.key || [-60, 260, 160]));
  key.target.position.set(0, 0, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -200, right: 200, top: 200, bottom: -200, near: 10, far: 900 });
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.6; key.shadow.radius = 6;
  scene.add(key, key.target);

  const ground = o.ground || "shadow";
  if (ground === "shadow") {
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.ShadowMaterial({ opacity: o.shadowK ?? 0.28 }));
    pl.rotation.x = -Math.PI / 2; pl.position.y = -0.55; pl.receiveShadow = true; scene.add(pl);
    // a soft contact shadow right under the runner
    const c = document.createElement("canvas"); c.width = 512; c.height = 64;
    const g = c.getContext("2d");
    const gr = g.createRadialGradient(256, 32, 0, 256, 32, 256);
    gr.addColorStop(0, "rgba(0,0,0,.55)"); gr.addColorStop(0.6, "rgba(0,0,0,.18)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.setTransform(1, 0, 0, 0.125, 0, 28); g.fillRect(0, 0, 512, 512);
    const ct = new THREE.CanvasTexture(c);
    for (const b of blades) {
      const cs = new THREE.Mesh(new THREE.PlaneGeometry(300, 26), new THREE.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, opacity: o.contactK ?? 0.7 }));
      cs.rotation.x = -Math.PI / 2; cs.position.set(b.position.x + 150, -0.5, b.position.z); scene.add(cs);
    }
  } else if (ground === "ice") {
    for (const b of blades) {
      const m = buildBlade(o);
      m.position.copy(b.position); m.scale.y = -1; m.position.y = -1.2;
      scene.add(m);
    }
    const ice = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), new THREE.MeshPhysicalMaterial({
      map: iceTexture(o.iceTint || ["#e4f1fa", "#c9def0"]), roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05,
      transparent: true, opacity: o.iceK ?? 0.8, envMapIntensity: 0.6,
    }));
    ice.material.map.repeat.set(3, 3);
    ice.rotation.x = -Math.PI / 2; ice.position.y = -0.6; ice.receiveShadow = true; scene.add(ice);
    if (o.spot) {
      const sp = new THREE.SpotLight(0xeaf2ff, 900000, 0, 0.32, 0.6, 2);
      sp.position.set(0, 900, 120); sp.target.position.set(0, 0, 0); scene.add(sp, sp.target);
    }
  }

  const cam = new THREE.PerspectiveCamera(o.fov ?? 14, o.w / o.h, 1, 6000);
  const target = new THREE.Vector3(...(o.target || [o.view === "pair" ? 8 : 0, 24, o.view === "pair" ? -39 : 0]));
  fit(cam, blades, dir, target, o.margin ?? 0.92);
  if (o.shift) { cam.setViewOffset(o.w, o.h, -o.shift[0] * o.w, -o.shift[1] * o.h, o.w, o.h); }
  r.setClearColor(0x000000, 0);
  r.render(scene, cam);

  const out = document.createElement("canvas"); out.width = o.w; out.height = o.h;
  const og = out.getContext("2d");
  og.drawImage(r.domElement, 0, 0);
  if (o.bloom) {
    // Bloom: draw the glowing parts alone, blur them, and add them on top.
    const env = scene.environment, bgc = scene.background;
    scene.environment = null; scene.background = null; key.visible = false;
    // With no environment and no lights, everything is black but what glows; black is dropped below.
    const spots = [];
    scene.traverse((x) => { if (x.isSpotLight && x.visible) { spots.push(x); x.visible = false; } });
    r.render(scene, cam);
    scene.environment = env; scene.background = bgc; key.visible = true; spots.forEach((x) => (x.visible = true));
    const gc = document.createElement("canvas"); gc.width = o.w; gc.height = o.h;
    const gg = gc.getContext("2d"); gg.drawImage(r.domElement, 0, 0);
    const id = gg.getImageData(0, 0, o.w, o.h), d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const mx = Math.max(d[i], d[i + 1], d[i + 2]);
      if (mx < 8) { d[i + 3] = 0; continue; }
      d[i] = (d[i] * 255) / mx; d[i + 1] = (d[i + 1] * 255) / mx; d[i + 2] = (d[i + 2] * 255) / mx; d[i + 3] = mx;
    }
    gg.putImageData(id, 0, 0);
    og.globalCompositeOperation = "lighter";
    for (const [b, k] of o.bloom) { og.filter = `blur(${b}px)`; og.globalAlpha = k; og.drawImage(gc, 0, 0); }
    og.filter = "none"; og.globalAlpha = 1; og.globalCompositeOperation = "source-over";
  }
  const at = {};
  for (const [k, v] of Object.entries(o.points || {})) {
    const q = new THREE.Vector3(...v).add(one.position).project(cam);
    at[k] = [(q.x + 1) / 2, (1 - q.y) / 2];
  }
  return o.points ? { url: out.toDataURL("image/png"), at } : out.toDataURL("image/png");
}
