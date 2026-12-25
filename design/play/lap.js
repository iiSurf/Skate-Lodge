/* Your skater on Home, a drawing that really runs. The first one skated a fast lap with a jump; the owner (2026-12-24): "It should be
   more relaxing and flowing motion thats more peaceful. The kind of movement a skater may have while talking to someone on ice,
   and that someone is the user". So: they face you the whole time, drift back a little, glide up to you, talk with their hands,
   and drift back to where the still picture stands. No jump, no stop, no turn. The buddy drifts along after them. */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { loadModel, softSkater, poseSoft } from "/js/skill/soft.js";
import { looksReady } from "/js/skill/looks.js";
import { poseOf } from "/js/skill/poses.js";
import { STAND } from "/js/skill/heads.js";
import { buddy } from "./buddies.js";
/* The eye Home's pond pictures were drawn with (../themes/draw.mjs, home and wide). */
export const PLATE = {
  home: { size: [786, 1080], fov: 33, eye: [0, 1.6, 12.2], look: [0, 2.12, 0], at: [.97, 5.06], far: [.12, 2.2], near: [.72, 6.7], pal: [-.74, .34], close: 5.75, turn: [.04, .46, -.26] },
  wide: { size: [2428, 800], fov: 18.5, eye: [-3.9, 1.5, 16.5], look: [-3.9, 1.66, 0], at: [-1.35, 5.2], far: [-2.85, 1.6], near: [-2.05, 8.1], pal: [-.86, .4], close: 6.4, turn: [.04, .5, -.3] },
};
const mix = (a, b, t) => a + (b - a) * t, ease = (t) => (t = Math.min(1, Math.max(0, t)), t * t * (3 - 2 * t)), H = Math.PI / 2;
function blend(A, B, t) { const q = {}; for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) { if (k === "root") continue; const a = A[k] || [], b = B[k] || []; q[k] = [0, 1, 2].map((j) => mix(a[j] || 0, b[j] || 0, t)); } q.root = { y: mix(A.root?.y || 0, B.root?.y || 0, t) }; return q; }
const turnTo = (a, b, t) => a + (((b - a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) * t;
/* How fast a glide goes along its way: it gathers slowly, holds, and dies away, as a glide does. */
const GLIDE = (() => { const n = 400, a = [0]; for (let i = 1; i <= n; i++) { const u = (i - .5) / n; a.push(a[i - 1] + ease(u / .42) * ease((1 - u) / .46)); } return a.map((x) => x / a[n]); })();
const along = (u) => { const x = Math.min(1, Math.max(0, u)) * 400, i = Math.min(399, Math.floor(x)); return mix(GLIDE[i], GLIDE[i + 1], x - i); };
/* In slowly from a, held, and out slowly by b. */
const hold = (t, a, b, soft = 1.1) => ease((t - a) / soft) * ease((b - t) / soft);
/* Someone talking with you: arms easy and a little open; one hand telling the story; both hands; "come along". */
const EASY = { from: "stand", torso: [.03], lua: [-.16, 0, .36], lfa: [-.42, 0, -.06], rua: [-.16, 0, -.36], rfa: [-.42, 0, .06] };
const TELL = { rua: [-.5, 0, -.42], rfa: [-1.05, 0, -.42], rhand: [-.25, -1.2, 0] }, BOTH = { lua: [-.42, 0, .5], lfa: [-.95, 0, .34], lhand: [-.2, 1.2, 0], rua: [-.42, 0, -.5], rfa: [-.95, 0, -.34], rhand: [-.2, -1.2, 0] }, COME = { lua: [-.62, 0, .72], lfa: [-.5, 0, .42], lhand: [-.2, 1.3, 0] }, BACK = { lua: [.62, 0, .2], lfa: [-.1, 0, -1.05], lhand: [0, 0, -.2], rua: [.62, 0, -.2], rfa: [-.1, 0, 1.05], rhand: [0, 0, .2] }, GIGGLE = { lua: [-.62, 0, .16], lfa: [-1.72, 0, -.5], lhand: [0, .4, 0] };
const LEGS = ["lth", "lshn", "lft", "rth", "rshn", "rft"], over = (q, part, w) => { if (w > 0) for (const [k, v] of Object.entries(part)) if (k !== "from") q[k] = [0, 1, 2].map((j) => mix(q[k]?.[j] || 0, v[j] || 0, w)); return q; };
/* A blink every few seconds, never on a beat. */
const blinkAt = (t, seed) => { let b = 0; for (let i = 0, at = 1.3 + seed; at < 40; i++, at += 2.3 + 1.9 * Math.abs(Math.sin(i * 2.4 + seed * 5))) b = Math.max(b, 1 - Math.abs(t - at) / .1); return Math.max(0, b); };
function lids(mesh, u) { const g = mesh.geometry; g.computeBoundingBox(); const c = (g.boundingBox.min.y + g.boundingBox.max.y) / 2, m = mesh.material; m.onBeforeCompile = (sh) => { sh.uniforms.lid = u; sh.vertexShader = "uniform float lid;\n" + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\ntransformed.y = mix(transformed.y, ${c.toFixed(5)} - .006, lid * .92);`); }; m.needsUpdate = true; }

export async function lap(canvas, { outfit, plate = PLATE.home, stand = "wave", pal = "penguin", trail = "#bfe6ff", dpr = 2 } = {}) {
  const [model] = await Promise.all([loadModel(), looksReady(outfit)]);
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true }), s = new THREE.Scene(), all = new THREE.Group(); r.setPixelRatio(dpr); r.autoClear = false;
  s.add(new THREE.HemisphereLight("#9fb0ff", "#3a43b0", .92), all); for (const [c, n, at] of [["#ffeedd", 1.05, [5, 7, 10]], ["#6fa8ff", 1.5, [-9, 7, -7]], ["#a26bff", 1.4, [10, 5, -8]]]) { const l = new THREE.DirectionalLight(c, n); l.position.set(...at); s.add(l); }
  const cam = new THREE.PerspectiveCamera(plate.fov, plate.size[0] / plate.size[1], .3, 60); cam.position.set(...plate.eye); cam.lookAt(...plate.look); cam.updateMatrixWorld();
  const sk = softSkater(model, outfit); all.add(sk.root); const pet = pal && buddy(pal); if (pet) { pet.scale.setScalar(.56); all.add(pet); }
  const disc = (w) => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), f = g.createRadialGradient(32, 32, 2, 32, 32, 32); f.addColorStop(0, "rgba(20,30,80,.45)"); f.addColorStop(1, "rgba(20,30,80,0)"); g.fillStyle = f; g.fillRect(0, 0, 64, 64); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * .64), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); m.rotation.x = -H; m.position.y = .004; s.add(m); return m; }, sh = disc(.95), sh2 = pet && disc(.55);
  const lid = { value: 0 }; sk.root.traverse((m) => { if (["eye", "iris", "white"].includes(m.userData.mat)) lids(m, lid); });
  /* Three easy glides, always facing you: back and away, up to you, and back to where the still picture stands. Each is one soft
     curve, and each starts along the line the last one ended on, so the blades never have to turn. */
  const V = (x, z) => new THREE.Vector3(x, 0, z), [y0, y1, y2] = plate.turn, S = V(...plate.at), F = V(...plate.far), N = V(...plate.near), arc = (a, ya, b, yb, back) => { const n = a.distanceTo(b) * .4 * (back ? -1 : 1), c = new THREE.CubicBezierCurve3(a, a.clone().add(V(Math.sin(ya) * n, Math.cos(ya) * n)), b.clone().sub(V(Math.sin(yb) * n, Math.cos(yb) * n)), b); c.arcLengthDivisions = 200; return c; };
  const WAY = [[1.3, 8.6, arc(S, y0, F, y1, true), -1], [8.9, 20, arc(F, y1, N, y2, false), 1], [27.4, 34.4, arc(N, y2, S, y0, true), -1]], END = 36.5, LONG = WAY.map(([, , c]) => c.getLength());
  const spot = (t) => { let p = S.clone(), ry = y0, v = 0, went = 0, dir = 1; for (const [i, [a, b, c, d]] of WAY.entries()) { if (t < a) break; const u = along((t - a) / (b - a)), g = c.getTangentAt(Math.min(1, Math.max(0, u))); p = c.getPointAt(u); ry = Math.atan2(g.x * d, g.z * d); v = t > b ? 0 : (along((t + .05 - a) / (b - a)) - along((t - .05 - a) / (b - a))) * LONG[i] / .1; went = u * LONG[i]; dir = d; } return { p, ry, v, went, dir }; };
  const standing = poseOf(STAND[stand].pose), easy = poseOf(EASY), sw = { 1: [poseOf("swizzleIn"), poseOf("swizzleOut")], "-1": [poseOf("swizzleIn"), poseOf("bSwizzleOut")] };
  const at = (t) => {
    const { p, ry, v, went, dir } = spot(t), here = ease((t - .2) / 2.2) * ease((END - .2 - t) / 2.4), go = Math.min(1, v / .55), q = blend(standing, easy, here), [IN, OUT] = sw[dir];
    /* Legs: soft lemon shapes on the ice while gliding, and the weight on one foot, then the other, while standing. */
    const open = .5 - .5 * Math.cos(went / 1.35 * 2 * Math.PI), legs = blend(IN, OUT, open * .5), rest = Math.sin(t * .62 + .5), w = here * (1 - go);
    for (const k of LEGS) q[k] = [0, 1, 2].map((j) => mix(q[k]?.[j] || 0, legs[k]?.[j] || 0, go * .78)); q.root.y = mix(q.root.y, legs.root.y, go * .78); q.torso = [(q.torso?.[0] || 0) + legs.torso[0] * go * .4, q.torso?.[1] || 0, q.torso?.[2] || 0];
    q.lth[2] += .09 * w * Math.max(0, rest); q.rth[2] -= .09 * w * Math.max(0, -rest); q.lshn[0] += .16 * w * Math.max(0, rest); q.lth[0] -= .08 * w * Math.max(0, rest); q.rshn[0] += .16 * w * Math.max(0, -rest); q.rth[0] -= .08 * w * Math.max(0, -rest);
    /* Hands: they float out for balance on a glide, and talk. */
    q.lua[2] += .16 * go; q.rua[2] -= .16 * go; const tell = hold(t, 3.2, 7.6, 1.4), both = hold(t, 13.2, 18.2, 1.7), behind = hold(t, 7.8, 13.4, 1.8), gig = hold(t, 20, 23.6, 1.5), tell2 = hold(t, 22.8, 26.8, 1.5), come = hold(t, 26.4, 31.6, 1.8); over(q, BACK, behind); over(q, TELL, Math.max(tell, tell2)); over(q, BOTH, both); over(q, GIGGLE, gig); over(q, COME, come);
    const beat = Math.sin(t * 2.3) * .6 + Math.sin(t * 3.7 + 1) * .4; q.rfa[0] += beat * .13 * Math.max(tell, both, tell2); q.lfa[0] += Math.sin(t * 2.1 + 1.4) * .12 * Math.max(both, come); q.rfa[2] += Math.sin(t * 1.7) * .1 * Math.max(tell, both, tell2);
    /* The eyes stay on you: the chest turns part of the way and the head the rest. */
    const you = Math.atan2(plate.eye[0] - p.x, plate.eye[2] - p.z), off = (you - ry) * here, chest = Math.max(-.3, Math.min(.3, off * .4)); q.torso[1] += chest; q.torso[0] += Math.sin(t * 1.5) * .012 + gig * Math.sin(t * 9) * .012; q.torso[2] = (q.torso[2] || 0) + rest * .045 * w;
    const nod = hold(t, 9.6, 11.6, .6) + hold(t, 19.4, 21, .6) + hold(t, 25.2, 27, .6), hy = Math.max(-.8, Math.min(.8, off - chest)); q.head = [mix(q.head[0], -.05 + Math.sin(t * 1.3) * .025 + nod * Math.sin(t * 5) * .07 - gig * .1, here), mix(q.head[1], hy + Math.sin(t * .9) * .05, here), mix(q.head[2] || 0, Math.sin(t * .7 + .6) * .075 + gig * .1, here)];
    const d = spot(t + .25).ry - spot(t - .25).ry; return { q, x: p.x, z: p.z, ry, lean: Math.max(-.07, Math.min(.07, d * dir * v * .5)) - rest * .03 * w, v };
  };
  /* The buddy drifts after you in its own time: where you were a moment ago, smoothed, with a slow sway. */
  const trailing = (t) => { let x = 0, z = 0, n = 0; for (let i = -6; i <= 6; i++) { const k = Math.exp(-(i * i) / 12), s = spot(t - 1.15 + i * .28); x += s.p.x * k; z += s.p.z * k; n += k; } const w = ease(t / 3) * ease((END - t) / 3); const back = plate.close, zz = z / n + plate.pal[1]; return [x / n + plate.pal[0] + Math.sin(t * .72) * .13 * w, back - Math.log(1 + Math.exp((back - zz) * 3)) / 3 + Math.sin(t * .51) * .1 * w]; };
  /* The line the blade leaves, a few seconds long. */
  const N2 = 150, tp = new Float32Array(N2 * 6), ta = new Float32Array(N2 * 2), tg = new THREE.BufferGeometry(), idx = []; for (let i = 0; i < N2 - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); tg.setIndex(idx); tg.setAttribute("position", new THREE.BufferAttribute(tp, 3)); tg.setAttribute("a", new THREE.BufferAttribute(ta, 1));
  const line = new THREE.Mesh(tg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(trail) } }, vertexShader: "attribute float a; varying float v; void main(){v=a;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "varying float v; uniform vec3 c; void main(){gl_FragColor=vec4(c,v);\n#include <colorspace_fragment>\n}" })); line.frustumCulled = false; line.position.y = .008; if (trail) s.add(line);
  /* What fades the reflection with depth (as in js/pond/figures.js). */
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { top: { value: 0 }, low: { value: -1 } }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor, vertexShader: "varying float y; void main(){y=position.y;gl_Position=vec4(position.xy,0.,1.);}", fragmentShader: "varying float y; uniform float top; uniform float low; void main(){gl_FragColor=vec4(0.,0.,0.,.42*smoothstep(low,top,y));}" })), veiled = new THREE.Scene(); veil.frustumCulled = false; veiled.add(veil);
  const eyes = []; pet?.traverse((m) => m.isMesh && m.userData.eye && eyes.push([m, m.scale.y]));
  const place = (t) => {
    const a = at(t); a.q.root = { ...(a.q.root || {}), ry: a.ry, lean: a.lean }; poseSoft(sk, a.q); sk.root.position.x = sh.position.x = a.x; sk.root.position.z = sh.position.z = a.z; lid.value = blinkAt(t, .4);
    if (pet) { const [x, z] = trailing(t), [x1] = trailing(t + .2), [x0] = trailing(t - .2), side = (x1 - x0) / .4, w = ease(t / 3) * ease((END - t) / 3), look = w * Math.max(hold(t, 4.6, 8.4, 1.4), hold(t, 21.4, 25.4, 1.5)), to = Math.atan2(a.x - x, a.z + .5 - z); pet.position.set(x, 0, z); pet.rotation.set(-.1 * look, mix(Math.max(-.4, Math.min(.4, side * .9)) + .1 * Math.sin(t * .8) * w, Math.max(-.62, Math.min(.62, to)), look), Math.sin(t * 1.25) * .06 - side * .16 + .07 * look, "YXZ"); pet.scale.set(.56, .56 * (1 + .014 * Math.sin(t * 2.1)), .56); const b = blinkAt(t, .95); for (const [m, y] of eyes) m.scale.y = y * (1 - .9 * b); sh2.position.x = x; sh2.position.z = z; }
    for (let i = 0; i < N2; i++) { const age = i * .045, b = spot(Math.max(0, t - age)), wd = .013, c = Math.cos(b.ry), n = Math.sin(b.ry); tp.set([b.p.x - c * wd, 0, b.p.z + n * wd, b.p.x + c * wd, 0, b.p.z - n * wd], i * 6); ta[i * 2] = ta[i * 2 + 1] = t - age < 1.3 ? 0 : .7 * Math.min(1, i / 6) * (1 - i / (N2 - 1)) ** 1.4 * ease((END - .3 - t) / 2); } tg.attributes.position.needsUpdate = tg.attributes.a.needsUpdate = true;
    return a;
  };
  const fit = () => { const w = canvas.clientWidth, h = canvas.clientHeight; r.setSize(w, h, false); }; fit();
  const v = new THREE.Vector3(), draw = (t) => { const a = place(t), parts = [sh, sh2, line].filter(Boolean), was = parts.map((m) => m.visible); r.clear(); parts.forEach((m) => (m.visible = false)); all.scale.y = -1; r.render(s, cam); veil.material.uniforms.top.value = v.set(0, .02, a.z).project(cam).y; veil.material.uniforms.low.value = v.set(0, -.72, a.z).project(cam).y; r.render(veiled, cam); r.clearDepth(); parts.forEach((m, i) => (m.visible = was[i])); all.scale.y = 1; r.render(s, cam); };
  return { draw, END, renderer: r, L: LONG, at, trailing };
}
