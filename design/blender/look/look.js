/* The app's own skater, large, in the poses people see most: node design/blender/look/look.mjs out.jpg [shots...]. A shot
   is pose:light:frame:outfit. The app's files are used as they are, so what this shows is what the app draws. */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { loadModel, softSkater, poseSoft } from "/js/skill/soft.js";
import { looksReady } from "/js/skill/looks.js";
import { poseOf, poseOn } from "/js/skill/poses.js";
import { CARDS } from "/js/skill/cards.js";
import { STAND, HEADS } from "/js/skill/heads.js";
import { story, PLATE } from "/js/home/lap.js";
import { lids } from "/js/skill/lids.js";
import { DEFAULT } from "/js/skill/outfit.js";

const LIGHTS = {
  day: [["#ffffff", "#c3d2ea", 1.35], ["#fff6ec", 2.1, [2.6, 4, 3.4]], ["#bcd4ff", 1.5, [-3.5, 2.5, -2.5]]],
  pond: [["#9fb0ff", "#3a43b0", 0.92], ["#ffeedd", 1.05, [5, 7, 10]], ["#6fa8ff", 1.5, [-9, 7, -7]], ["#a26bff", 1.4, [10, 5, -8]]],
  night: [["#9fb0ff", "#2a2360", 0.9], ["#fff3e4", 2.2, [2.4, 3.6, 3.4]], ["#58d5ff", 4, [-3, 2.6, -3]], ["#a26bff", 4, [3.4, 1.2, -2.6]]],
  ...(window.LIGHTS || {}),
};
const BACK = { day: ["#e9effb", "#cfdcf4"], pond: ["#2a2f7c", "#8fa0e8"], night: ["#0d0f33", "#3a3fa8"] };
const FRAME = { body: [27, [0, 0.98, 4.6], [0, 0.98, 0], 0.72], bust: [27, [0, 1.52, 2.05], [0, 1.5, 0], 0.95], face: [24, [0, 1.72, 1.5], [0, 1.7, 0], 0.95], back: [27, [0, 1.42, 2.3], [0, 1.42, 0], 0.95], neck: [16, [0, 1.62, 2.1], [0, 1.45, 0], 1.3], hem: [18, [0, 1.0, 2.6], [0, 0.9, 0], 1], wide: [27, [0, 0.98, 5.4], [0, 0.95, 0], 1.2] };
export const FITS = {
  lodge: DEFAULT,
  owl: { ...DEFAULT, toque: "#f4c04e", jacket: "#7b4fc8", pants: "#f2e3b3", gloves: "#7b4fc8", skin: "#7c4e33", hair: "#1e1611" },
  uw: { ...DEFAULT, set: "varsity", toque: "#7b4fc8", jacket: "#f2e3b3", pants: "#22355a", gloves: "#7b4fc8", skin: "#d9a37e", hair: "#1e1611", look: { eyes: "#4f95d6", lashes: "on", cheeks: "#c9705a", freckles: "on" } },
  fair: { ...DEFAULT, jacket: "#e98fb5", toque: "#f4f4f0", pants: "#22355a", gloves: "#f4f4f0", skin: "#f6d8c4", hair: "#a0662c", look: { hat: "off", hair: "pony", eyes: "#5a9e5c", freckles: "on", lashes: "on" } },
  coils: { ...DEFAULT, jacket: "#f4c04e", skin: "#55342a", hair: "#1e1611", look: { hat: "off", hair: "coils", hoops: "on", lips: "#b3264a" } },
  boy: { ...DEFAULT, jacket: "#2a7fc1", skin: "#e4b08c", hair: "#3b2a20", look: { hat: "off", hair: "quiff", beard: "short", glasses: "on" } },
  night: { ...DEFAULT, jacket: "#22355a", skin: "#a9714b", hair: "#1e1611", look: { hat: "off", hair: "bun", shadow: "#8d5bd6", liner: "on", lashes: "on", lips: "#c2202f", gems: "on", hoops: "on", eyes: "#7c5bc0" } },
  ...(window.FITS || {}),
};
const laps = new Map();
const poseFor = (name) => {
  if (name.startsWith("lap@")) {
    if (!laps.has("home")) laps.set("home", story({ plate: PLATE.home, stand: STAND.wave }));
    const s = laps.get("home").at(+name.slice(4));
    return { q: s.q || s.pose || s, ry: 0 };
  }
  if (name.startsWith("card@")) { const [, id, t, ry] = name.split("@"); return { q: poseOn(CARDS[id], +t).q, ry: +ry || 0 }; }
  const [n, turned] = name.split("/"), o = STAND[n] || HEADS[n] || { pose: n, ry: 0 };
  const q = o.card ? poseOn(CARDS[o.card], o.t).q : poseOf(o.pose);
  return { q: { root: { y: 0 }, ...q }, ry: turned === undefined ? o.ry || 0 : +turned };
};
window.go = async (shots, { cols = 4, w = 420 } = {}) => {
  const model = await loadModel(), g = document.getElementById("g");
  g.style.gridTemplateColumns = `repeat(${cols}, ${w}px)`;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
  r.setPixelRatio(2);
  for (const shot of shots) {
    const [asked, light = "day", frame = "body", fit = "lodge"] = shot.split(":"), [fov, cam, look, ar] = FRAME[frame], h = Math.round(w / ar), [base, ...on] = fit.split("+"), o = { ...FITS[base], look: { ...FITS[base].look, ...Object.fromEntries(on.filter((x) => !x.startsWith("set=")).map((x) => x.split("="))) }, ...Object.fromEntries(on.filter((x) => x.startsWith("set=")).map((x) => x.split("="))) }; // lodge+hair=bun+beard=full
    const [pose, shut] = asked.split("!"); // hello!1 has its eyes closed, hello!.5 halfway
    await looksReady(o);
    const s = new THREE.Scene(), [sky, ...rest] = LIGHTS[light];
    const c2 = document.createElement("canvas"); c2.width = 4; c2.height = 256; const x = c2.getContext("2d"), gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, BACK[light][0]); gr.addColorStop(1, BACK[light][1]); x.fillStyle = gr; x.fillRect(0, 0, 4, 256);
    s.background = new THREE.CanvasTexture(c2); s.background.colorSpace = THREE.SRGBColorSpace;
    s.add(new THREE.HemisphereLight(...sky));
    for (const [c, n, at] of rest) { const l = new THREE.DirectionalLight(c, n); l.position.set(...at); s.add(l); }
    const sk = softSkater(model, o), { q, ry } = poseFor(pose);
    poseSoft(sk, q);
    if (shut) lids(sk.root)(+shut);
    sk.root.rotation.y = ry;
    s.add(sk.root);
    const C = new THREE.PerspectiveCamera(fov, ar, 0.05, 50);
    C.position.set(...cam); C.lookAt(...look);
    r.setSize(w, h, false); r.render(s, C);
    const f = document.createElement("figure"), v = document.createElement("canvas"), t = document.createElement("figcaption");
    v.width = r.domElement.width; v.height = r.domElement.height; v.getContext("2d").drawImage(r.domElement, 0, 0); v.style.height = `${h}px`;
    t.textContent = pose; f.append(v, t); g.append(f);
  }
  document.title = "ready";
};
document.title = "loaded";
