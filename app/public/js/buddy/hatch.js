/* A new blade buddy hatches (the owner, 2026-12-24: "the animal coming out of an egg that cracks open", and white eggs;
   design/hatching-eggs.jpg). Three taps, each a longer crack with the buddy's own color of light coming through; the top of the
   shell flies off; the buddy looks out with a bit of shell on its head, hops onto the ice, and glides up to you. Everything is
   worked out from the time alone: draw(t). hatchup.js puts it on the page. */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { quick } from "../skill/quick.js";
import { buddy } from "./models.js";
/* The light in each one's cracks. */
export const LIGHT = {
  penguin: "#38a4ff", bunny: "#ff6fa5", duck: "#ffb300", fox: "#ff7a1f", frog: "#4fd43f", bear: "#ff9d3f", kitten: "#a07bff", polar: "#5fc8ff",
  strawberry: "#ff3d62", avocado: "#8fd12f", owl: "#a05cff", hedgehog: "#ffa24d", panda: "#4fdc9a", seal: "#59b9ff", cocoa: "#ff5a4d", koala: "#8aa0ff",
  narwhal: "#35c3ff", lemon: "#ffd21f", unicorn: "#ff76d2", dragon: "#1fe0a0", snowman: "#7fd4ff", reindeer: "#ff4b3f", mushroom: "#ff4f4f", axolotl: "#ff7fae",
};
const mix = (a, b, t) => a + (b - a) * t, cl = (x) => Math.min(1, Math.max(0, x)), ease = (t) => (t = cl(t), t * t * (3 - 2 * t)), out = (t) => 1 - (1 - cl(t)) ** 3, back = (t) => (t = cl(t), 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2);
/* When things happen, in seconds. */
export const AT = { in: 1.1, taps: [1.7, 2.6, 3.5], open: 4.35, hop: 6.7, land: 7.3, name: 7.5, END: 10 };
/* The shell's pieces: one on top, six around it, seven under the zigzag, five at the foot. */
const SEEDS = (() => {
  const s = [], put = (n, lat, off) => { for (let i = 0; i < n; i++) {
    const a = (i + off + .16 * Math.sin(i * 7.3 + lat)) / n * 2 * Math.PI, l = (lat + 5 * Math.sin(i * 4.1 + lat)) * Math.PI / 180;
    s.push(new THREE.Vector3(Math.sin(a) * Math.cos(l), Math.sin(l), Math.cos(a) * Math.cos(l)));
  }
  };
  s.push(new THREE.Vector3(.05, 1, .08).normalize());
  put(6, 37, .1);
  put(7, -8, .55);
  put(5, -58, .2);
  return s;
})(), CAP = 7;
const H = .62, W = .475, MID = .6, shape = (d) => new THREE.Vector3(d.x * W * (1 - .15 * d.y), d.y * H, d.z * W * (1 - .15 * d.y));
const GEO = (() => {
  const g = new THREE.SphereGeometry(1, 80, 56), p = g.attributes.position, d = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i).normalize();
    d.set([v.x, v.y, v.z], i * 3);
    const q = shape(v);
    p.setXYZ(i, q.x, q.y, q.z);
  }
  g.setAttribute("dir", new THREE.BufferAttribute(d, 3));
  g.computeVertexNormals();
  return g;
})();
const GLSL = `varying vec3 vD; uniform vec3 uS[${SEEDS.length}]; uniform float uCell, uGrow, uWide, uLight, uOpen; uniform vec3 uGlow;
float tri(float x){return abs(fract(x)-.5)*2.-.5;}
vec3 bent(vec3 p){return normalize(p+.075*vec3(tri(p.y*2.7+p.z*1.3),tri(p.z*2.9+p.x*1.7),tri(p.x*2.3+p.y*2.1))+.035*vec3(tri(p.z*7.1+p.y*3.),tri(p.x*6.7+p.z*4.),tri(p.y*7.7+p.x*5.)));}
`;
function shell(u, cell) {
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: .36, side: THREE.DoubleSide }), own = { ...u, uCell: { value: cell } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, own);
    s.vertexShader = "attribute vec3 dir; varying vec3 vD;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvD = dir;");
    s.fragmentShader = GLSL + "uniform vec3 uOne;\n" + s.fragmentShader.replace("#include <color_fragment>", `
      vec3 p0 = normalize(vD), p = bent(p0); float best = -2.; int who = 0; for (int i = 0; i < ${SEEDS.length}; i++) { float d = dot(p, uS[i]); if (d > best) { best = d; who = i; } }
      if (uCell >= 0. && abs(float(who) - uCell) > .5) discard;
      float edge = 9.; vec3 a0 = uS[0]; for (int i = 0; i < ${SEEDS.length}; i++) if (i == who) a0 = uS[i]; for (int i = 0; i < ${SEEDS.length}; i++) if (i != who) edge = min(edge, dot(p, normalize(a0 - uS[i])));
      float from = acos(clamp(dot(p0, normalize(vec3(.22, .2, .95))), -1., 1.)) / 3.14159 + .05 * tri(p0.x * 3. + p0.y * 5.), here = clamp((uGrow - from) * 5., 0., 1.), wide = uWide * here;
      float core = here * (1. - smoothstep(wide * .55, wide, edge)), halo = here * exp(-edge / (.03 + .05 * uLight));
      vec3 skin = mix(uOne, uOne * .965, smoothstep(.2, .5, tri(p0.x * 9.) * tri(p0.y * 11.) * tri(p0.z * 10.) * 8.));
      if (!gl_FrontFacing) skin = vec3(1., .965, .91); else skin = mix(skin, vec3(1., .97, .92), uOpen * (1. - smoothstep(.022, .03, edge)));
      skin = mix(skin, uGlow, .82 * halo * min(1., uLight * 1.1) * (1. - uOpen)); diffuseColor.rgb = mix(skin, uGlow * .5, core);`).replace("#include <emissivemap_fragment>", `
      float hot = here * (1. - smoothstep(wide * .1, wide * .42, edge)); totalEmissiveRadiance += skin * .2 + uGlow * halo * uLight * .3 * (1. - uOpen) + mix(uGlow, vec3(1., .98, .94), .8 * hot * min(1., uLight)) * core * (.35 + .75 * uLight) + (gl_FrontFacing ? vec3(0.) : uGlow * .22 * uLight);`);
  };
  const g = new THREE.Group(), o = new THREE.Mesh(GEO, m), c = cell < 0 ? new THREE.Vector3() : shape(SEEDS[cell]).multiplyScalar(.96);
  o.position.copy(c).negate();
  g.add(o);
  g.userData = { c, own };
  return g;
}
function soft(size, stops) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d"), f = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([a, b]) => f.addColorStop(a, b));
  g.fillStyle = f;
  g.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}
function rays() {
  const n = 512, c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d");
  g.translate(n / 2, n / 2);
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * 2 * Math.PI + .22 * Math.sin(i * 5.1), w = .05 + .045 * Math.abs(Math.sin(i * 2.7)), L = n * (.36 + .13 * Math.abs(Math.sin(i * 1.9))), f = g.createRadialGradient(0, 0, 0, 0, 0, L);
    f.addColorStop(0, "rgba(255,255,255,.75)");
    f.addColorStop(.3, "rgba(255,255,255,.28)");
    f.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = f;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a - w) * L, Math.sin(a - w) * L);
    g.lineTo(Math.cos(a + w) * L, Math.sin(a + w) * L);
    g.fill();
  }
  return new THREE.CanvasTexture(c);
}
export function hatch(canvas, id, { bare = false, dpr = 2, view = { fov: 25, y: .56, far: 7.3, up: .8 } } = {}) {
  const glow = new THREE.Color(LIGHT[id]);
  const r = quick(new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true }));
  r.setPixelRatio(dpr);
  r.setClearColor(0, 0); // see through from the very first frame
  r.autoClear = false;
  const s = new THREE.Scene(), all = new THREE.Group();
  s.add(all, new THREE.HemisphereLight("#eef2ff", "#6d74c4", 1.05));
  for (const [c, n, at] of [["#fff3e4", 1.75, [2.2, 4.4, 5]], ["#6fc4ff", 1.5, [-4, 3, -3]], ["#a883ff", 1.5, [4, 2, -3]]]) { const l = new THREE.DirectionalLight(c, n); l.position.set(...at); s.add(l); }
  const lamp = new THREE.PointLight(glow, 0, 6, 1.6);
  lamp.position.set(0, .75, .1);
  all.add(lamp);
  const cam = new THREE.PerspectiveCamera(view.fov, 1, .1, 40);
  const u = { uS: { value: SEEDS }, uGrow: { value: 0 }, uWide: { value: .02 }, uLight: { value: 0 }, uOpen: { value: 0 }, uGlow: { value: glow }, uOne: { value: new THREE.Color("#fffaf1") } };
  const egg = new THREE.Group(), whole = shell(u, -1), bits = SEEDS.map((_, i) => shell(u, i)), top = bits[0];
  whole.position.y = MID;
  egg.add(whole);
  all.add(egg, ...bits);
  for (const b of bits) b.visible = false;
  const pet = buddy(id), petBox = new THREE.Group();
  petBox.add(pet);
  all.add(petBox);
  const eyes = [];
  pet.traverse((m) => m.isMesh && m.userData.eye && eyes.push([m, m.scale.y]));
  /* Where a bit of shell sits: the highest point near the middle of the head. */
  let high = 0;
  { pet.updateMatrixWorld(true); const q = new THREE.Vector3(); pet.traverse((m) => { if (m.isMesh) for (let i = 0, p = m.geometry.attributes.position; i < p.count; i += 2) {
    q.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
    if (Math.hypot(q.x, q.z) < .15) high = Math.max(high, q.y);
  }
  }); high = Math.min(1.12, high); }
  const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }, spr = (map, o = {}) => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: glow, ...add, ...o }));
    all.add(m);
    return m;
  };
  const aura = spr(soft(128, [[0, "rgba(255,255,255,.9)"], [.35, "rgba(255,255,255,.32)"], [1, "rgba(255,255,255,0)"]])), beams = spr(rays()), beams2 = spr(beams.material.map);
  for (const b of [aura, beams, beams2]) { b.position.set(0, .78, -.7); b.renderOrder = -2; }
  const core = spr(aura.material.map, { color: "#ffffff" });
  core.position.set(0, .66, 0);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: soft(64, [[0, "rgba(12,16,60,.62)"], [.5, "rgba(12,16,60,.3)"], [1, "rgba(12,16,60,0)"]]), transparent: true, depthWrite: false }));
  shade.rotation.x = -Math.PI / 2;
  shade.position.y = .002;
  s.add(shade);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: aura.material.map, color: glow, ...add }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = .003;
  s.add(pool);
  /* Sparkles: from the break, and a few that keep drifting. */
  const N = 90, pp = new Float32Array(N * 3), pa = new Float32Array(N), pg = new THREE.BufferGeometry(), rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  pg.setAttribute("position", new THREE.BufferAttribute(pp, 3));
  pg.setAttribute("a", new THREE.BufferAttribute(pa, 1));
  const dust = new THREE.Points(pg, new THREE.ShaderMaterial({ ...add, uniforms: { c: { value: glow }, k: { value: 1 } }, vertexShader: "attribute float a; uniform float k; varying float v; void main(){v=a;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=k*(.35+a)*34./-m.z;}", fragmentShader: "varying float v; uniform vec3 c; void main(){vec2 q=abs(gl_PointCoord-.5)*2.;float s=pow(max(0.,1.-pow(q.x,.55)-pow(q.y,.55)),1.)*3.+.55*pow(max(0.,1.-length(q)),3.);gl_FragColor=vec4(mix(c,vec3(1.),.45),min(1.,s*v));\n#include <colorspace_fragment>\n}" }));
  dust.frustumCulled = false;
  all.add(dust);
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { top: { value: 0 }, low: { value: -1 } }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor, vertexShader: "varying float y; void main(){y=position.y;gl_Position=vec4(position.xy,0.,1.);}", fragmentShader: "varying float y; uniform float top, low; void main(){gl_FragColor=vec4(0.,0.,0.,.42*smoothstep(low,top,y));}" })), veiled = new THREE.Scene();
  veil.frustumCulled = false;
  veiled.add(veil);
  const T = AT, FALL = -5.2;
  /* A piece of shell after it breaks away: out, over, and gone into the snow. */
  const fly = (b, i, t, up, wide) => {
    const c = b.userData.c, a0 = Math.atan2(c.x, c.z), a = Math.sign(a0 || 1) * Math.max(Math.abs(a0), 1.25 + .3 * rnd(i, 6)), v = wide * (.8 + .5 * rnd(i, 1)), vy = up * (.8 + .4 * rnd(i, 2)), y0 = MID + c.y, land = (-vy - Math.sqrt(vy * vy - 2 * FALL * (y0 - .06))) / FALL, tt = Math.min(t, land), sl = land + .5 * (1 - Math.exp(-Math.max(0, t - land) * 3));
    const run = t < land ? t : sl;
    b.position.set(c.x + Math.sin(a) * v * run, y0 + vy * tt + .5 * FALL * tt * tt, c.z + Math.cos(a) * v * run * .8 - .25 * Math.min(1, run * 2) * (c.z > .1 ? 1 : 0));
    b.rotation.set((rnd(i, 3) - .3) * 5 * tt, (rnd(i, 4) - .5) * 4 * tt, (rnd(i, 5) - .5) * 5 * tt);
    b.scale.setScalar(1 - ease((t - land - .25) / .7));
  };
  const place = (t, w = 0) => {
    const slide = 1 - out(t / T.in), taps = T.taps.map((a) => Math.max(0, t - a)), n = T.taps.filter((a) => t >= a).length, knock = taps.reduce((k, x, i) => k + (t >= T.taps[i] ? Math.sin(x * 19) * Math.exp(-x * 4.6) * (.075 + .035 * i) * (i % 2 ? -1 : 1) : 0), 0), shiver = ease((t - T.taps[2] - .25) / .5) * (t < T.open ? 1 : 0), isOpen = t >= T.open;
    /* The egg glides in, settles, and rocks a little more with every tap. */
    egg.visible = !isOpen;
    egg.position.set(1.9 * slide, 0, 0);
    egg.rotation.z = -.16 * slide * 1.6 + Math.sin(Math.max(0, t - T.in * .6) * 7) * .05 * Math.exp(-Math.max(0, t - T.in * .6) * 3) * ease(t / .5) + knock + shiver * Math.sin(t * 46) * .016 + ease(w / 1.4) * (Math.sin(w * 2.3) * .7 + Math.sin(w * 3.7) * .3) * .045;
    egg.rotation.y = -1.2 * slide;
    const puff = taps.reduce((k, x, i) => k + (t >= T.taps[i] ? Math.exp(-x * 9) * Math.sin(Math.min(Math.PI, x * 16)) : 0), 0);
    egg.scale.set(1 + .035 * puff + .02 * shiver, 1 - .04 * puff + .02 * shiver, 1 + .035 * puff + .02 * shiver);
    const goal = [0, .2, .46, 1.25][n], was = [0, 0, .2, .46][n], g = n ? out((t - T.taps[n - 1]) / (n === 3 ? .8 : .45)) : 0;
    u.uGrow.value = mix(was, goal, g);
    u.uWide.value = isOpen ? mix(.05, .008, ease((t - T.open) / .9)) : [.02, .026, .036, mix(.036, .055, ease((t - T.taps[2]) / .8))][n];
    const beat = .5 + .5 * Math.sin(t * 5 + w * 3);
    u.uLight.value = isOpen ? .9 * (1 - ease((t - T.open) / 1.6)) : [0, .32, .6, mix(.7, 1.5, ease((t - T.taps[2]) / .8))][n] * (.86 + .14 * beat);
    u.uOpen.value = isOpen ? 1 : 0;
    const o = t - T.open, h = t - T.hop, L = t - T.land;
    /* The top flies off; one piece stays on as a hat until the hop. */
    const rise = isOpen ? back(o / .62) : 0, look = ease((o - .7) / .5) * ease((T.hop - t - .1) / .4), side = Math.sin((o - .7) * 2.5), sx = 1 + (o < .5 && isOpen ? -.09 * Math.sin(cl(o / .5) * Math.PI) : 0);
    const hopT = cl(h / (T.land - T.hop)), up = h > 0 ? mix(.3, 0, hopT) + .62 * 4 * hopT * (1 - hopT) * .62 : mix(-.42, .3, rise), squash = h > -.22 && h < 0 ? .1 * Math.sin((h + .22) / .22 * Math.PI) : L > 0 ? .15 * Math.exp(-L * 6) * Math.cos(L * 15) : 0, near = ease(L / 2.2);
    petBox.visible = isOpen;
    petBox.position.set(Math.sin(Math.max(0, L) * 1.25) * .16 * near, up + (o > 0 && h < 0 ? .012 * Math.sin(o * 5) : 0), ease(h / .6) * .35 + near * .3);
    const size = mix(.86, 1, ease(h / .5));
    petBox.scale.set(size * (sx + squash * .7), size * (2 - sx - squash), size * (sx + squash * .7));
    petBox.rotation.set(-.03 + .05 * look * Math.sin(o * 3.1), side * .42 * look + Math.sin(Math.max(0, L) * 1.25 + .5) * .16 * near, Math.sin((o - .7) * 2.5 + .7) * .07 * look + Math.sin(Math.max(0, L) * 1.25) * -.06 * near);
    let lid = 0;
    for (const b of [T.open + 1.35, T.open + 1.6, T.land + .75, T.land + 2.1]) lid = Math.max(lid, 1 - Math.abs(t - b) / .1);
    for (const [m, y] of eyes) m.scale.y = y * (1 - .9 * cl(lid));
    bits.forEach((b, i) => {
      b.visible = isOpen;
      if (!isOpen) return;
      if (i === 0) return;
      if (i < CAP) { fly(b, i, o, 2.7, 1.15); return; } if (h < 0) {
        b.position.set(b.userData.c.x, MID + b.userData.c.y, b.userData.c.z);
        const j = .02 * Math.exp(-o * 5) * Math.sin(o * 30);
        b.rotation.set(j, 0, j);
        b.scale.setScalar(1);
      } else fly(b, i, h, 1.15, .95);
    });
    if (isOpen) { if (h < .1) {
      const q = new THREE.Vector3(.03, high + .02, -.01).multiply(petBox.scale).applyEuler(petBox.rotation).add(petBox.position);
      top.position.copy(q);
      top.rotation.set(-.06 + petBox.rotation.x, petBox.rotation.y, .16 + petBox.rotation.z);
      top.scale.set(1.5, 2, 1.5);
    } else {
      const k = h - .1, y = petBox.position;
      top.position.set(-.75 * k * 1.1, Math.max(.05, high + .32 + 2.1 * k + .5 * FALL * k * k), -.35 * k);
      top.rotation.set(-2.4 * Math.min(k, 1), 0, .16 + 4.4 * Math.min(k, 1));
      const z = 1 - ease((k - 1.05) / .5);
      top.scale.set(1.5 * z, 2 * z, 1.5 * z);
    }
    }
    /* Light: through the cracks, then a burst that settles into a soft glow behind the buddy. */
    const inside = isOpen ? 0 : u.uLight.value, burst = isOpen ? Math.exp(-o * 2.2) : 0, after = isOpen ? .34 : 0;
    lamp.intensity = 2 * inside + 3.4 * burst + .5 * after;
    const A = .26 * inside + .95 * burst + after;
    aura.material.opacity = Math.min(1, A);
    aura.scale.setScalar(mix(2.2, 3.5, cl(burst + after)) + .3 * burst);
    beams.material.opacity = .5 * ease((inside - .45) * 1.2) + .85 * burst + .3 * after;
    beams2.material.opacity = .7 * beams.material.opacity;
    beams.material.rotation = t * .11;
    beams2.material.rotation = -t * .08 + 1;
    beams.scale.setScalar(3 + 1.7 * (isOpen ? out(o / .5) : 0) + .8 * inside);
    beams2.scale.setScalar(beams.scale.x * .8);
    core.material.opacity = isOpen ? .95 * Math.exp(-o * 6) : 0;
    core.scale.setScalar(1 + 2.6 * out(o / .3));
    pool.material.opacity = .35 * inside + .6 * burst + .6 * after;
    pool.scale.set(2.6, 2.6 * .8, 1);
    const sh = isOpen ? petBox.position : egg.position, sw = isOpen && h > 0 ? .82 - .3 * cl(up) : 1.08;
    shade.position.x = sh.x;
    shade.position.z = isOpen && h > 0 ? sh.z : 0;
    shade.scale.set(sw, sw * .72, 1);
    for (let i = 0; i < N; i++) {
      const lateI = i % 3 === 0, a = rnd(i, 7) * 2 * Math.PI;
      if (lateI) {
        const life = 2.6 + 2 * rnd(i, 8), k = ((t + w + life * rnd(i, 9)) % life) / life, on = isOpen ? .8 : .5 * cl(inside);
        pp.set([Math.sin(a) * (.5 + .7 * rnd(i, 10)) + .1 * Math.sin(t + i), .1 + 1.7 * k, Math.cos(a) * .6 - .1], i * 3);
        pa[i] = on * Math.sin(k * Math.PI) * (.35 + .65 * rnd(i, 11));
      } else {
        const k = Math.max(0, o), v = .7 + 1.9 * rnd(i, 8), vy = .7 + 2.7 * rnd(i, 9), d = (1 - Math.exp(-k * 1.7)) / 1.7;
        pp.set([Math.sin(a) * v * d, Math.max(.03, .8 + vy * d - .42 * k * k), Math.cos(a) * v * d * .7], i * 3);
        pa[i] = isOpen ? Math.max(0, 1 - k / (1.5 + 1.2 * rnd(i, 10))) * (.6 + .4 * Math.sin(k * 14 + i)) : 0;
      }
    }
    pg.attributes.position.needsUpdate = pg.attributes.a.needsUpdate = true;
  };
  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    r.setSize(w, h, false);
    cam.aspect = w / h;
    cam.position.set(0, view.y + view.up, view.far);
    cam.lookAt(0, view.y, 0);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    dust.material.uniforms.k.value = h * dpr / 620;
  };
  fit();
  const v = new THREE.Vector3(), extra = [shade, pool, aura, beams, beams2, core, dust];
  /* w: how long it has been waiting for a tap at t. The egg rocks softly meanwhile. */
  const draw = (t, w) => {
    place(t, w);
    const was = extra.map((m) => m.visible);
    r.clear();
    extra.forEach((m) => (m.visible = false));
    if (bare) return r.render(s, cam);
    all.scale.y = -1;
    r.render(s, cam);
    const z = petBox.visible ? petBox.position.z : 0;
    veil.material.uniforms.top.value = v.set(0, .02, z).project(cam).y;
    veil.material.uniforms.low.value = v.set(0, -.75, z).project(cam).y;
    r.render(veiled, cam);
    r.clearDepth();
    extra.forEach((m, i) => (m.visible = was[i]));
    all.scale.y = 1;
    r.render(s, cam);
  };
  const stop = () => {
    s.traverse((m) => { m.geometry?.dispose(); m.material?.map?.dispose(); m.material?.dispose?.(); });
    r.dispose();
    r.forceContextLoss();
  };
  return { draw, fit, stop };
}
