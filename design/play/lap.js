/* A lap on Home, a drawing that really runs (the owner, 2026-12-24: "Should we having the skater skate around a little and then
   come up to the camera too and stand there for a moment and pose?"). Your skater pushes off, goes round the pond, does a move,
   comes right up to you, poses, and glides back to where the still picture stands. Then nothing runs until the next one. */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { loadModel, softSkater, poseSoft } from "/js/skill/soft.js";
import { looksReady } from "/js/skill/looks.js";
import { poseOf, poseOn } from "/js/skill/poses.js";
import { STAND } from "/js/skill/heads.js";
import { CARDS } from "/js/skill/cards.js";
import { buddy } from "./buddies.js";
/* The eye Home's pond pictures were drawn with (../themes/draw.mjs, home and wide). */
export const PLATE = { home: { size: [786, 1080], fov: 33, eye: [0, 1.6, 12.2], look: [0, 2.12, 0], at: [.97, 5.06], near: [.56, 8.1] }, wide: { size: [2428, 800], fov: 18.5, eye: [-3.9, 1.5, 16.5], look: [-3.9, 1.66, 0], at: [-1.35, 5.2], near: [-2.35, 10.6] } };
const mix = (a, b, t) => a + (b - a) * t, ease = (t) => (t = Math.min(1, Math.max(0, t)), t * t * (3 - 2 * t)), H = Math.PI / 2;
function blend(A, B, t) { const q = {}; for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) { if (k === "root") continue; const a = A[k] || [], b = B[k] || []; q[k] = [0, 1, 2].map((j) => mix(a[j] || 0, b[j] || 0, t)); } q.root = { y: mix(A.root?.y || 0, B.root?.y || 0, t) }; return q; }
const turnTo = (a, b, t) => a + (((b - a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) * t;
/* The strokes: push, glide, push the other way, glide. */
const STROKE = ["pushL", "glideL", "pushL~", "glideL~"].map(poseOf), stroke = (u) => { const n = ((u % 1) + 1) % 1 * 4, i = Math.floor(n); return blend(STROKE[i], STROKE[(i + 1) % 4], ease(n - i)); };
/* A skater's finish: one arm up, one open to the side, the back toe down. The low arm is on the clock's side, clear of it. */
const FINISH = { from: "stand", lua: [-0.1, 0, 2.78], lfa: [-0.2, 0, 0.22], lhand: [0, 1.57, 0], rua: [-0.3, 0, -1.12], rfa: [-0.3, 0, -0.1], torso: [-0.07, -0.08], head: [-0.13, 0.14, 0.1], rth: [0.22, 0, -0.1], rshn: [0.34], rft: [0.4] };
export async function lap(canvas, { outfit, plate = PLATE.home, stand = "wave", end = FINISH, pal = "penguin", trail = "#bfe6ff", move = "pre-free-skate.waltz-jump", dpr = 2 } = {}) {
  const [model] = await Promise.all([loadModel(), looksReady(outfit)]);
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true }), s = new THREE.Scene(), all = new THREE.Group(); r.setPixelRatio(dpr); r.autoClear = false;
  s.add(new THREE.HemisphereLight("#9fb0ff", "#3a43b0", .92), all); for (const [c, n, at] of [["#ffeedd", 1.05, [5, 7, 10]], ["#6fa8ff", 1.5, [-9, 7, -7]], ["#a26bff", 1.4, [10, 5, -8]]]) { const l = new THREE.DirectionalLight(c, n); l.position.set(...at); s.add(l); }
  const cam = new THREE.PerspectiveCamera(plate.fov, plate.size[0] / plate.size[1], .3, 60); cam.position.set(...plate.eye); cam.lookAt(...plate.look); cam.updateMatrixWorld();
  const sk = softSkater(model, outfit); all.add(sk.root); const pet = pal && buddy(pal); if (pet) { pet.scale.setScalar(.56); all.add(pet); }
  const disc = (w) => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), f = g.createRadialGradient(32, 32, 2, 32, 32, 32); f.addColorStop(0, "rgba(20,30,80,.45)"); f.addColorStop(1, "rgba(20,30,80,0)"); g.fillStyle = f; g.fillRect(0, 0, 64, 64); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * .64), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); m.rotation.x = -H; m.position.y = .004; s.add(m); return m; }, sh = disc(.95), sh2 = pet && disc(.55);
  /* The way round, in metres on the ice: from the spot, away along the left, round the far end, a jump across the middle, and up to you. */
  const [ax, az] = plate.at, [nx, nz] = plate.near, wide = plate === PLATE.wide, ox = wide ? -3 : 0;
  const P = [[ax, az], [ax - .9, az - .25], [ox - 1.1, 2.9], [ox - 1.65, .4], [ox - 1.2, -2.6], [ox + .8, -3.4], [ox + 1.95, -1.6], [ox + 1.45, .9], [ox + .3, 2.1], [ox - .95, 2.9], [ox - .8, 4.7], [mix(ox - .6, nx, .6), 6.7], [nx, nz]].map(([x, z]) => new THREE.Vector3(x, 0, z)), way = new THREE.CatmullRomCurve3(P, false, "centripetal"); way.arcLengthDivisions = 500; const L = way.getLength();
  /* The line the blade leaves. */
  const N = 420, tp = new Float32Array(N * 6), ta = new Float32Array(N * 2), tg = new THREE.BufferGeometry(), idx = []; for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); tg.setIndex(idx); tg.setAttribute("position", new THREE.BufferAttribute(tp, 3)); tg.setAttribute("a", new THREE.BufferAttribute(ta, 1));
  const line = new THREE.Mesh(tg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(trail) } }, vertexShader: "attribute float a; varying float v; void main(){v=a;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "varying float v; uniform vec3 c; void main(){gl_FragColor=vec4(c,v);\n#include <colorspace_fragment>\n}" })); line.frustumCulled = false; line.position.y = .008; if (trail) s.add(line);
  for (let i = 0; i < N; i++) { const p = way.getPointAt(i / (N - 1)), d = way.getTangentAt(i / (N - 1)), w = .012 + .012 * Math.sin(i * .35) ** 2; tp.set([p.x - d.z * w, 0, p.z + d.x * w, p.x + d.z * w, 0, p.z - d.x * w], i * 6); }
  /* Snow off the blade at the stop. */
  const M = 90, sp = new Float32Array(M * 3), sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(sp, 3)); const snow = new THREE.Points(sg, new THREE.PointsMaterial({ color: "#ffffff", size: .05, transparent: true, opacity: .9, depthWrite: false })); snow.frustumCulled = false; s.add(snow); const rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  /* What fades the reflection with depth (as in js/pond/figures.js). */
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { top: { value: 0 }, low: { value: -1 } }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor, vertexShader: "varying float y; void main(){y=position.y;gl_Position=vec4(position.xy,0.,1.);}", fragmentShader: "varying float y; uniform float top; uniform float low; void main(){gl_FragColor=vec4(0.,0.,0.,.42*smoothstep(low,top,y));}" })), over = new THREE.Scene(); veil.frustumCulled = false; over.add(veil);
  const face = Math.atan2(plate.eye[0] - nx, plate.eye[2] - nz) * .7, T = { off: .7, go: 7.6, pose: 2.9, back: 1.9 }, END = T.off + T.go + T.pose + T.back, jumpAt = [.565, .705];
  const speed = (u) => { const k = Math.min(1, Math.max(0, u)); return k < .1 ? 5 * k * k : k > .93 ? 1 - ((1 - k) ** 2) * (.535 / .0049) * .13 : .05 + (k - .1) * ((.93 - .05) / .83) ; }, along = (t) => Math.min(1, Math.max(0, speed((t - T.off) / T.go)));
  const standing = poseOf(STAND[stand].pose), ending = poseOf(STAND[end]?.pose || end), card = CARDS[move];
  const at = (t) => {
    const u = along(t), p = way.getPointAt(u), d = way.getTangentAt(Math.min(.999, u)); let q, ry = Math.atan2(d.x, d.z), x = p.x, z = p.z, lean = 0, y = 0;
    const d2 = way.getTangentAt(Math.min(.999, u + .02)), bend = d.x * d2.z - d.z * d2.x; lean = Math.max(-.2, Math.min(.2, bend * 1.3));
    if (t < T.off) { const e = ease(t / T.off); q = blend(standing, STROKE[0], e); ry = turnTo(0, ry, e); lean *= e; }
    else if (t < T.off + T.go) {
      q = stroke((t - T.off) / 1.5);
      if (u > jumpAt[0] && u < jumpAt[1]) { const v = (u - jumpAt[0]) / (jumpAt[1] - jumpAt[0]), c = poseOn(card, v), e = Math.min(1, v / .12, (1 - v) / .14); q = { ...blend(q, c.q, ease(e)) }; y = c.q.root.y; ry += v > .86 ? turnTo(c.q.root.ry, 2 * Math.PI, ease((v - .86) / .14)) : c.q.root.ry; lean *= 1 - e; q.root.y = mix(q.root.y, y, 1); }
      if (u > .955) { const e = ease((u - .955) / .035); q = blend(q, poseOf("hockey"), e); ry = turnTo(ry, ry + H * .8, e); lean = mix(lean, .1, e); }
    } else if (t < T.off + T.go + T.pose) { const v = t - T.off - T.go, e = ease(v / .55), from = Math.atan2(way.getTangentAt(.999).x, way.getTangentAt(.999).z) + H * .8; q = blend(poseOf("hockey"), ending, e); ry = turnTo(from, face, e); lean = .1 * (1 - e); const w = Math.sin(Math.min(1, Math.max(0, (v - .5) / 2)) * Math.PI); for (const k of ["lua", "rua"]) q[k][2] += Math.sin(v * 5.4) * .1 * w * (k === "lua" ? 1 : -1); q.head[1] += Math.sin(v * 1.6) * .1; }
    else { const v = Math.min(1, (t - T.off - T.go - T.pose) / T.back), e = ease(v); x = mix(nx, ax, e); z = mix(nz, az, e); q = blend(blend(ending, poseOf("twoFoot"), ease(v * 3)), standing, ease((v - .45) / .5)); ry = mix(face, 0, e); }
    return { q, x, z, ry, lean, u };
  };
  const place = (t) => {
    const a = at(t); a.q.root = { ...(a.q.root || {}), ry: a.ry, lean: a.lean }; poseSoft(sk, a.q); sk.root.position.x = sh.position.x = a.x; sk.root.position.z = sh.position.z = a.z; sh.material.opacity = 1 - Math.min(.7, Math.max(0, sk.root.position.y) * 1.4);
    if (pet) { const done = T.off + T.go, b = t < done + .35 ? at(Math.max(0, t - .62)) : null, home = wide ? [ax + .68, az + .5] : [ax - .72, az + .35], close = wide ? [-2.5, 6.3] : [-.24, 5.4]; let x, z, ry; if (t < T.off + .62) { const e = ease(t / (T.off + .62)); x = mix(home[0], P[0].x - .15, e); z = mix(home[1], P[0].z, e); ry = b.ry * e; } else if (b) { const e = ease((t - done + .5) / .85); x = mix(b.x, close[0], e); z = mix(b.z, close[1], e); ry = turnTo(b.ry, .1, e); } else { const e = ease((t - done - T.pose) / T.back); x = mix(close[0], home[0], e); z = mix(close[1], home[1], e); ry = .12; }
      const v = t - done, hop = v > .3 && v < T.pose ? Math.abs(Math.sin((v - .3) * 5.2)) * .12 : Math.abs(Math.sin(t * 5)) * .025; pet.position.set(x, hop, z); pet.rotation.set(0, ry, Math.sin(t * 5) * .06); sh2.position.x = x; sh2.position.z = z; }
    for (let i = 0; i < N; i++) { const f = i / (N - 1), old = a.u - f, gone = t > T.off + T.go ? Math.max(0, 1 - (t - T.off - T.go) / 3.6) : 1; ta[i * 2] = ta[i * 2 + 1] = old < 0 ? 0 : Math.max(0, .85 - old * 1.25) * Math.min(1, f * 14) * gone; } tg.attributes.a.needsUpdate = true;
    const w = t - (T.off + T.go * .967); snow.visible = w > 0 && w < 1.1; if (snow.visible) { const dir = wide ? 1 : 1; for (let i = 0; i < M; i++) { const k = .6 + rnd(i, 1) * 1.5; sp[i * 3] = nx + (rnd(i, 2) - .35) * w * k * 1.1 * dir; sp[i * 3 + 1] = Math.max(.01, (1.1 + rnd(i, 3) * 2.4) * w - 4.9 * w * w); sp[i * 3 + 2] = nz + (rnd(i, 4) - .1) * w * k * .7; } sg.attributes.position.needsUpdate = true; snow.material.opacity = 1 - w / 1.1; }
    return a;
  };
  const fit = () => { const w = canvas.clientWidth, h = canvas.clientHeight; r.setSize(w, h, false); }; fit();
  const v = new THREE.Vector3(), draw = (t) => { const a = place(t), parts = [sh, sh2, line, snow].filter(Boolean), was = parts.map((m) => m.visible); r.clear(); parts.forEach((m) => (m.visible = false)); all.scale.y = -1; r.render(s, cam); veil.material.uniforms.top.value = v.set(0, .02, a.z).project(cam).y; veil.material.uniforms.low.value = v.set(0, -.72, a.z).project(cam).y; r.render(over, cam); r.clearDepth(); parts.forEach((m, i) => (m.visible = was[i])); all.scale.y = 1; r.render(s, cam); };
  return { draw, END, renderer: r, L };
}
