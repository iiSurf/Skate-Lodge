/* Your skater on Home's pond with their stuffed animal, a drawing that really runs. The easy glides are the ones Home has now
   (app/public/js/home/lap.js, story); the arms, the head and the slow spin are new. */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { loadModel, softSkater, poseSoft } from "/js/skill/soft.js"; import { looksReady } from "/js/skill/looks.js"; import { story, PLATE } from "/js/home/lap.js"; import { lids } from "/js/skill/lids.js"; import { buddy } from "/js/buddy/models.js";
import { holdAt, fitted, take, toyFor } from "./hold.js";
const ease = (t) => ((t = Math.min(1, Math.max(0, t))), t * t * (3 - 2 * t)), span = (t, a, b, s = 1.6) => ease((t - a) / s) * ease((b - t) / s), mix = (a, b, t) => a + (b - a) * t;
/* Waving with the toy in one arm; showing it to you with both; up in the air and round twice; a hug; swinging it by the ear; waving. */
export const KEYS = [[0, "one"], [1.6, "two"], [8.4, "up"], [17.6, "hug"], [23.8, "down"], [29.8, "two"], [32, "one"]];
const SPIN = [10.2, 17.2], TURNS = 2;
export async function skate(canvas, { outfit, toy = "teddy", pal = "penguin", plate = PLATE.home, dpr = 2 }) {
  const [model] = await Promise.all([loadModel(), looksReady(outfit)]), r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true }), s = new THREE.Scene(), all = new THREE.Group(), way = story({ plate, stand: "wave" });
  r.setPixelRatio(dpr); r.autoClear = false; r.setClearColor(0, 0); s.add(new THREE.HemisphereLight("#9fb0ff", "#3a43b0", 0.92), all);
  for (const [c, n, at] of [["#ffeedd", 1.05, [5, 7, 10]], ["#6fa8ff", 1.5, [-9, 7, -7]], ["#a26bff", 1.4, [10, 5, -8]]]) { const l = new THREE.DirectionalLight(c, n); l.position.set(...at); s.add(l); }
  const cam = new THREE.PerspectiveCamera(plate.fov, plate.size[0] / plate.size[1], .3, 60); cam.position.set(...plate.eye); cam.lookAt(...plate.look); cam.updateMatrixWorld();
  const sk = softSkater(model, outfit), t0 = toyFor(sk, toy), pet = pal && buddy(pal), lid = lids(sk.root); all.add(sk.root); if (pet) { pet.scale.setScalar(.56); all.add(pet); }
  const disc = (w) => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), f = g.createRadialGradient(32, 32, 2, 32, 32, 32); f.addColorStop(0, "rgba(20,30,80,.45)"); f.addColorStop(1, "rgba(20,30,80,0)"); g.fillStyle = f; g.fillRect(0, 0, 64, 64); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * .64), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = .004; s.add(m); return m; };
  const sh = disc(.95), sh2 = pet && disc(.55);
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { top: { value: 0 }, low: { value: -1 } }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor,
    vertexShader: "varying float y; void main() { y = position.y; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: "varying float y; uniform float top; uniform float low; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, 0.42 * smoothstep(low, top, y)); }" })), veiled = new THREE.Scene(), v = new THREE.Vector3(); veil.frustumCulled = false; veiled.add(veil);
  const blinkAt = (t) => { let b = 0; for (let i = 0, at = 1.7; at < 40; i++, at += 2.3 + 1.9 * Math.abs(Math.sin(i * 2.4 + 2))) b = Math.max(b, 1 - Math.abs(t - at) / .1); return Math.max(0, b); };
  const place = (t) => {
    const a = way.at(t), h = fitted(holdAt(KEYS, t), toy), q = a.q, up = span(t, 8.4, 18.2, 1.7), hug = span(t, 17.8, 24.4, 1.7), wave = Math.max(1 - ease(t / 1.5), ease((t - 32.4) / 1.8));
    /* Before the hold: the free arm hangs easy, or waves as on the still picture. */
    const easy = { rua: [-.12, 0, -.4], rfa: [-.4, 0, .04], rhand: [0, 0, 0], lua: [-.16, 0, .36], lfa: [-.42, 0, 0], lhand: [0, 0, 0] }, hi = { rua: [-.2, 0, -1.95], rfa: [-.2, 0, -.85 + .16 * Math.sin(t * 4.2)], rhand: [0, -1.57, 0] };
    for (const [k, x] of Object.entries(easy)) q[k] = x.map((n, i) => mix(n, hi[k]?.[i] ?? n, k[0] === "r" ? wave : 0));
    q.head = [0, 1, 2].map((i) => mix(q.head[i], [-.03, 0, 0][i], Math.max(up, hug * .8))); q.torso = [q.torso[0], mix(q.torso[1], 0, Math.max(up, hug * .7)), q.torso[2] + Math.sin(t * 1.5) * .05 * hug];
    q.laugh = [up > .5 || wave > .5 ? 1 : 0];
    h.head[2] += Math.sin(t * 1.5 + .5) * .04 * hug; take(q, h, sk.soft.build);
    const round = TURNS * 2 * Math.PI * ease((t - SPIN[0]) / (SPIN[1] - SPIN[0])) ;
    q.root = { ...(q.root || {}), ry: a.ry * (1 - hug * .5) + round, lean: a.lean * (1 - up) }; poseSoft(sk, q);
    sk.root.position.x = sh.position.x = a.x; sk.root.position.z = sh.position.z = a.z; lid(Math.max(blinkAt(t) * (1 - hug), h.shut));
    const down = span(t, 24.6, 30.6, 1.4); t0.place(h, Math.sin(t * 2.2) * .14 * down + Math.sin(t * 1.5) * .03);
    if (pet) { const [x, z] = way.after(t), look = ease(t / 3) * ease((way.END - t) / 3); pet.position.set(x, 0, z); pet.rotation.set(-.12 * up, mix(.1 * Math.sin(t * .8), Math.max(-.62, Math.min(.62, Math.atan2(a.x - x, a.z - z + 2))), look * .8), Math.sin(t * 1.25) * .06, "YXZ"); sh2.position.x = x; sh2.position.z = z; }
    return a;
  };
  r.setSize(canvas.clientWidth, canvas.clientHeight, false);
  return { END: way.END, sk, toy: t0.g, place, draw: (t) => { const a = place(t), flat = [sh, sh2].filter(Boolean); r.clear(); for (const m of flat) m.visible = false; all.scale.y = -1; r.render(s, cam); veil.material.uniforms.top.value = v.set(0, .02, a.z).project(cam).y; veil.material.uniforms.low.value = v.set(0, -.72, a.z).project(cam).y; r.render(veiled, cam); r.clearDepth(); for (const m of flat) m.visible = true; all.scale.y = 1; r.render(s, cam); } };
}
