/* The prints on the wardrobe's ten sets, laid on the same 3-D skater (the owner's designs, redrawn simply for a small
   figure; design/wardrobe/sets.js drew the approved picture). Each print is drawn once on a small canvas and kept. The UW
   Figure Skating logo is on all of them, for everyone (the owner, 2026-12-22). "Huskies", "Washington" and the block W are
   the University's own marks and are left out. */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";

const P = "#32006e", B = "#f5db8b", G = "#d4af37", C = "#fbf6ea", GOLD = "#85754d", L = "#c5b4e3";
/* front(g), back(g): 600 wide and 1000 tall, the body from collar to hem. sleeve(g): 800 x 100 from shoulder to cuff.
   leg(g): 100 x 800 down the outer side. */
const txt = (g, s, x, y, size, fill, { font = "800", fam = "Rockwell, Georgia, serif", stroke, sw = 8, align = "center", ls = "0px" } = {}) => { g.font = `${font} ${size}px ${fam}`; g.textAlign = align; g.letterSpacing = ls; if (stroke) { g.strokeStyle = stroke; g.lineWidth = sw; g.lineJoin = "round"; g.strokeText(s, x, y); } g.fillStyle = fill; g.fillText(s, x, y); };
const tape = (c1, c2, c3) => (g, w, h) => { const L = w > h; const band = (a, b, c) => { g.fillStyle = c; L ? g.fillRect(0, h * a, w, h * (b - a)) : g.fillRect(w * a, 0, w * (b - a), h); }; band(.12, .88, c1); band(.26, .4, c2); band(.6, .74, c3); };
const words = (s, col, stroke) => (g, w, h) => { if (w > h) txt(g, s, w * .5, h * .72, 74, col, { stroke, sw: 5, ls: "5px" }); else { g.save(); g.translate(w * .72, h * .55); g.rotate(-Math.PI / 2); txt(g, s, 0, 0, 62, col, { stroke, sw: 5, ls: "4px" }); g.restore(); } };
const blossom = (g, x, y, r, col, lw = 5) => { g.strokeStyle = col; g.lineWidth = lw; for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * .4; g.beginPath(); g.arc(x + Math.cos(a) * r * .62, y + Math.sin(a) * r * .62, r * .42, a - 1.9, a + 1.9); g.stroke(); } };
const sprig = (col, dot) => (g, w, h) => { g.strokeStyle = col; g.lineWidth = 5; g.beginPath(); const L = w > h, n = L ? w : h, m = L ? h : w; const pt = (t) => { const u = t * n, v = m * (.5 + .22 * Math.sin(t * 9)); return L ? [u, v] : [v, u]; }; for (let t = .4; t < .95; t += .02) g.lineTo(...pt(t)); g.stroke(); for (let t = .42; t < .95; t += .13) { const [x, y] = pt(t); g.fillStyle = dot; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(x + 12 * Math.cos(i * 1.257), y + 12 * Math.sin(i * 1.257), 9, 0, 7); g.fill(); } g.fillStyle = "#fff"; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); } };
const boot = (g, col, blade) => { g.save(); g.translate(150, 330); g.strokeStyle = col; g.lineWidth = 9; g.lineJoin = "round"; g.beginPath(); g.moveTo(70, 0); g.lineTo(175, 0); g.quadraticCurveTo(170, 110, 200, 150); g.quadraticCurveTo(300, 175, 300, 235); g.lineTo(60, 235); g.quadraticCurveTo(80, 120, 70, 0); g.stroke(); for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(140, 25 + i * 28); g.lineTo(182, 15 + i * 28); g.stroke(); } g.strokeStyle = blade; g.lineWidth = 13; g.beginPath(); g.moveTo(40, 290); g.lineTo(290, 290); g.quadraticCurveTo(325, 288, 322, 262); g.moveTo(100, 240); g.lineTo(100, 288); g.moveTo(240, 240); g.lineTo(240, 288); g.stroke(); g.restore(); };
const rink = (g, col, gold) => { g.strokeStyle = col; g.lineWidth = 8; for (const d of [0, 26, 52]) { g.setLineDash(d ? [16, 9] : []); g.beginPath(); g.roundRect(150 + d, 230 + d, 300 - 2 * d, 430 - 2 * d, 110 - d); g.stroke(); } g.setLineDash([]); g.strokeStyle = gold; g.lineWidth = 6; g.beginPath(); for (let t = 0; t < 6.3; t += .05) g.lineTo(300 + 75 * Math.sin(t), 445 + 95 * Math.sin(2 * t) * .7); g.stroke(); };
const board = (g) => { g.fillStyle = P; g.beginPath(); g.roundRect(95, 270, 410, 260, 26); g.fill(); const f = { fam: "Menlo, monospace" }; txt(g, "KISS & CRY", 300, 355, 62, "#f6c343", f); txt(g, "FIGURE SKATING", 300, 425, 38, "#f6c343", f); txt(g, "2026-27", 300, 485, 38, "#f6c343", f); };
const quilt = (g, col, y = 300) => { g.save(); g.beginPath(); g.rect(-300, -400, 1200, 400 + y); g.clip(); g.fillStyle = col; g.fillRect(-300, -400, 1200, 700); g.strokeStyle = "#5b35a0"; g.lineWidth = 4; for (let i = -10; i < 24; i++) { g.beginPath(); g.moveTo(i * 45 - 400, -400); g.lineTo(i * 45 + 300, 300); g.moveTo(i * 45 + 400, -400); g.lineTo(i * 45 - 300, 300); g.stroke(); } g.restore(); };

/* The club's logo (design/uwfs-logo.svg), without its purple square: the letters in one colour, the ring of words in another. */
const U = "M46 102 V127 A21 21 0 0 0 88 127 V92 H77 V127 A10.5 10.5 0 0 1 56 127 V102 Z", W = "M90.5 102 H101 L107.5 120 L119.5 92 H129.5 L142 120 L148.5 102 H158 L141.5 148 L124.5 106 L108 148 Z";
function logo(g, x, y, size, [letters, ring]) {
  g.save();
  g.translate(x - size / 2, y - size / 2);
  g.scale(size / 225, size / 225);
  g.fillStyle = letters;
  g.fill(new Path2D(U));
  g.fill(new Path2D(W));
  g.fillStyle = ring;
  g.font = "600 15.4px 'Avenir Next', Futura, sans-serif";
  g.textAlign = "center";
  g.letterSpacing = "0px";
  const text = [..."FIGURE SKATING"], wide = text.map((c) => g.measureText(c).width), all = wide.reduce((a, b) => a + b, 0);
  let at = 0;
  text.forEach((c, i) => {
    const a = -2.7404 + ((at + wide[i] / 2) / all) * 4.0147;
    at += wide[i];
    g.save();
    g.translate(152.51 + Math.cos(a) * 35.2, 95.50 + Math.sin(a) * 35.2);
    g.rotate(a + Math.PI / 2);
    g.fillText(c, 0, 0);
    g.restore();
  });
  g.restore();
}

const PRINTS = {
  "signature": { logo: [P, P], sleeve: words("FIGURE SKATING", P, GOLD), leg: words("SKATING", B), back: (g) => { txt(g, "UWFS", 300, 270, 130, P, { stroke: GOLD, sw: 14 }); boot(g, P, P); } },
  "six-minute": { logo: [B, C], sleeve: tape("#f4ecd8", P, GOLD), leg: tape("#f4ecd8", P, GOLD), back: (g) => { txt(g, "UWFS", 300, 260, 110, B, { stroke: GOLD, sw: 12 }); txt(g, "6:00", 300, 460, 200, B, { stroke: GOLD, sw: 16 }); txt(g, "SIX MINUTE WARM UP", 300, 540, 36, C, { fam: "Menlo, monospace" }); } },
  "varsity": { logo: [P, P], sleeve: words("FIGURE SKATING", P), leg: words("SKATING", P, GOLD), back: (g) => { txt(g, "UWFS", 300, 300, 140, P, { stroke: "#e0bd5c", sw: 16 }); txt(g, "FIGURE SKATING", 300, 370, 42, GOLD); } },
  "kiss-cry": { logo: [P, P], sleeve: (g, w, h) => txt(g, "FIGURE SKATING", w / 2, h * .7, 66, P, { fam: "Menlo, monospace" }), back: board },
  "home-ice": { logo: [P, P], sleeve: (g, w, h) => { g.fillStyle = "#c9a653"; g.fillRect(0, h * .44, w, h * .12); }, leg: words("SKATING", P), back: (g) => rink(g, P, "#c9a653") },
  "atelier": { logo: ["#7a62bd", "#7a62bd"], sleeve: words("FIGURE SKATING", "#4b3390"), leg: (g, w, h) => { g.fillStyle = G; g.fillRect(w * .44, h * .5, w * .1, h * .4); }, back: (g) => boot(g, "#6a50b4", G) },
  "rink-layer": { logo: [P, P], logoY: 400, sleeve: words("FIGURE SKATING", P), leg: words("SKATING", B), front: (g) => quilt(g, "#3b1a73"), back: (g) => { txt(g, "UWFS", 300, 470, 140, P, { stroke: GOLD, sw: 12 }); txt(g, "FIGURE SKATING", 300, 540, 44, P); } },
  "sakura": { logo: [B, C], sleeve: sprig(L, "#e8b7d8"), leg: sprig(P, "#c98bc0"), back: (g) => { blossom(g, 300, 420, 230, L, 9); blossom(g, 300, 420, 205, L, 4); logo(g, 300, 420, 220, [B, C]); } },
  "bow-down": { logo: [P, P], sleeve: words("FIGURE SKATING", P), leg: words("SKATING", P), back: (g) => { txt(g, "BOW", 300, 300, 135, P, { fam: "Futura, Arial Black, sans-serif" }); txt(g, "DOWN", 300, 425, 135, P, { fam: "Futura, Arial Black, sans-serif" }); g.fillStyle = G; g.fillRect(150, 500, 300, 14); } },
  "archive": { logo: ["#f1e6cc", "#f1e6cc"], logoX: 300, logoY: 420, front: (g) => { "UWFS".split("").forEach((c, i) => { const a = [-.36, -.1, .14, .32][i]; g.save(); g.translate(300 + Math.sin(a) * 330, 590 - Math.cos(a) * 330); g.rotate(a); txt(g, c, 0, 0, 92, "#f1e6cc", { stroke: "#b39b5e", sw: 8 }); g.restore(); }); }, sleeve: words("SKATING", "#f1e6cc"), back: (g) => txt(g, "UWFS", 300, 230, 90, "#f1e6cc") },
};

const tex = (w, h, f) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  f?.(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  /* Kept with its color already thinned by how solid it is, and turned into light in the shader (lay): a letter's edge then
     has its own color at every size, with no dark or bright line round it. */
  t.colorSpace = THREE.NoColorSpace;
  t.premultiplyAlpha = true;
  t.anisotropy = 8;
  return t;
};
const kept = new Map();
function sheets(id) {
  if (kept.has(id)) return kept.get(id);
  const o = PRINTS[id];
  const made = {
    uF: { value: tex(600, 1000, (g) => { o.front?.(g); logo(g, o.logoX || 378, o.logoY || 250, 205, o.logo); }) },
    uK: { value: tex(600, 1000, (g) => {
      if (id === "rink-layer") quilt(g, "#3b1a73", 300);
      /* A little smaller than the back is wide, so no letter runs round the side. */
      g.translate(300, 380);
      g.scale(0.68, 0.68);
      g.translate(-300, -380);
      o.back?.(g);
    }) },
    uS: { value: tex(800, 100, o.sleeve) },
    uL: { value: tex(100, 800, o.leg) },
  };
  kept.set(id, made);
  return made;
}

/* Lays the prints on a cloth's own shading: where each point of the cloth was before the pose says which print is on it. The
   cloth is let out along its own normal, before the pose bends it (objectNormal is already bent by then). Every print is
   looked up at every point and then hidden where it doesn't belong: looked up only inside its own box, a print gets a
   dotted line all round it (the owner saw it on the sleeves, 2026-12-24). */
function patch(m, uniforms, code, puff) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vB; varying vec3 vBN;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvBN = normal; transformed += normal * float(${puff});`)
      // Where the point is once the shoulder has its shape (soft.js), so letters stay straight however an arm is held.
      .replace("#include <morphtarget_vertex>", `#include <morphtarget_vertex>\nvB = transformed - normal * float(${puff});`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vB; varying vec3 vBN; uniform sampler2D uF, uK, uS, uL;
void lay(inout vec4 d, vec4 t, float on){ d.rgb = mix(d.rgb, pow(clamp(t.rgb / max(t.a, .001), 0., 1.), vec3(2.2)), t.a * clamp(on, 0., 1.)); }
float within(vec2 u){ vec2 e = smoothstep(vec2(0.), vec2(.02, .06), u) * smoothstep(vec2(0.), vec2(.02, .06), 1. - u); return e.x * e.y; }`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${code}`);
  };
  m.customProgramCacheKey = () => code + puff;
}
/* side: 1 on the skater's left. The arm is a line from the shoulder down to the wrist; round it, 0 is the front and a quarter
   turn is the outside. The words sit between the two, so they read from the front and from the side, left to right on both
   arms when the arms are out. */
const TOP = `float side = vB.x < 0. ? -1. : 1., ax = abs(vB.x);
  vec2 tv = vec2(vB.x / .345 + .5, (vB.y - 1.0) / .5);
  vec4 pF = texture2D(uF, tv), pK = texture2D(uK, vec2(1. - tv.x, tv.y));
  float body = 1. - smoothstep(.140, .149, ax);
  lay(diffuseColor, pF, body * smoothstep(.04, .16, vBN.z));
  lay(diffuseColor, pK, body * smoothstep(.04, .16, -vBN.z));
  vec2 r = vec2(ax - .1229, vB.y - 1.426), z = vec2(dot(r, vec2(.5, .866)), vB.z + .006);
  float along = (dot(r, vec2(.866, -.5)) / .458 - .07) / .87;
  vec2 sv = vec2(side > 0. ? along : 1. - along, .5 + (atan(z.x, z.y) - .8) * length(z) / .0526);
  lay(diffuseColor, texture2D(uS, sv), within(sv) * (1. - smoothstep(.07, .09, length(z))));`;
const LEGS = `float side = vB.x < 0. ? -1. : 1.; vec2 z = vec2(abs(vB.x) - .075 - (.96 - vB.y) * .07, vB.z);
  vec2 lv = vec2(.5 + side * (atan(z.x, z.y) - 1.) * length(z) / .0775, (vB.y - .39) / .56);
  lay(diffuseColor, texture2D(uL, lv), within(lv.yx));`;

/* The set's prints on a skater's two cloths. The sweatshirt has no zip, and both fit looser than the plain clothes. */
export function printOn(id, top, legs) {
  if (!PRINTS[id]) return;
  const s = sheets(id);
  patch(top, s, TOP, ".013");
  patch(legs, s, LEGS, ".011 * smoothstep(.43, .53, position.y)");
}
