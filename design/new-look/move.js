/* "Jump Lab in more places" (more.js, ?jump) with its jumps in motion, skeletons and all (the owner, 2026-12-24). For the
   drawing's short film: window.frame(t) draws one moment, t from 0 to 1 round the loop. */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { softSkater, poseSoft } from "/js/skill/soft.js";
import { poseOn } from "/js/skill/poses.js";
import { CARDS } from "/js/skill/cards.js";
import { model, draw3d as r, canvas3d as c } from "./hair.js";
await import("./more.js");
const BONE = [["neck", "hips"], ["neck", "lua", "lfa", "lhand"], ["neck", "rua", "rfa", "rhand"], ["hips", "lth", "lshn", "lft"], ["hips", "rth", "rshn", "rft"]], ALL = [...new Set(BONE.flat())];
const me = { toque: "#7b4fd0", jacket: "#e9d08c", pants: "#3b1d7a", gloves: "#f0c24b", skates: "#f7f7f4", skin: "#8a5a3c", hair: "#3b2a20" }, lark = { toque: "#f4c04e", jacket: "#f1ece1", pants: "#57457c", gloves: "#a33b72", skates: "#f4f4f0", skin: "#5f3b27", hair: "#1d1512" };
const CARD = { waltz: "pre-free-skate.waltz-jump", salchow: "free-skate-2.salchow", loop: "free-skate-3.loop-jump" };
const all = [];
function put(img, kind, outfit, box, off, night) {
  const k = document.createElement("canvas"), scale = 3; k.width = box[0] * scale; k.height = box[1] * scale; k.style.cssText = `position:absolute;left:0;top:0;width:${box[0]}px;height:${box[1]}px;max-width:none;max-height:none`;
  const s = new THREE.Scene(); for (const [col, n, at] of night ? [["#fff3e4", 2.2, [2.4, 3.6, 3.4]], ["#58d5ff", 3.4, [-3, 2.6, -3]], ["#a26bff", 3.4, [3.4, 1.2, -2.6]]] : [["#fff6ec", 2.1, [2.6, 4, 3.4]], ["#bcd4ff", 1.5, [-3.5, 2.5, -2.5]]]) { const l = new THREE.DirectionalLight(col, n); l.position.set(...at); s.add(l); }
  s.add(new THREE.HemisphereLight("#ffffff", night ? "#5a62b8" : "#c3d2ea", night ? 1 : 1.35)); const p = softSkater(model, outfit); s.add(p.root);
  const cam = new THREE.PerspectiveCamera(27, box[0] / box[1], 0.05, 50); cam.position.set(0, 1.2, 5.25); cam.lookAt(0, 1.17, 0); img.parentElement.style.position = "relative"; img.style.visibility = "hidden"; img.after(k); if (img.nextElementSibling?.nextElementSibling?.tagName === "svg") img.nextElementSibling.nextElementSibling.remove();
  all.push({ k, s, p, cam, card: CARDS[CARD[kind]], off, box });
}
const [H, T, F] = document.querySelectorAll(".f"), find = (f, n) => [...f.querySelectorAll("img")].find((x) => x.src.includes(`/${n}.webp`));
const hero = find(H, "you-n"); put(hero, "salchow", me, [150, 170], 0, 1); hero.closest(".cd").style.position = "relative";
put(find(T, "jump-n"), "waltz", me, [110, 128], 0.0, 1); put(find(T, "lark-jump-n"), "salchow", me, [110, 128], 0.33, 1); put(find(T, "land-n"), "loop", me, [110, 128], 0.62, 1);
put(find(F, "jump"), "waltz", lark, [113, 128], 0.5, 0); put(find(F, "lark-jump"), "salchow", lark, [113, 128], 0.12, 0); put(find(F, "land"), "loop", lark, [113, 128], 0.8, 0);
window.frame = (at) => { for (const a of all) {
  const t = (at + a.off) % 1, u = Math.min(1, t / 0.86), { q } = poseOn(a.card, u); poseSoft(a.p, q); a.p.root.rotation.y = 0.5 + (q.root?.ry || 0); a.p.root.updateMatrixWorld(true);
  const W = a.k.width, Q = a.k.height; r.setSize(W, Q, false); r.render(a.s, a.cam); const g = a.k.getContext("2d"); g.clearRect(0, 0, W, Q); g.globalAlpha = Math.min(1, t / 0.05, (1 - t) / 0.05); g.drawImage(c, 0, 0);
  const at2 = Object.fromEntries(ALL.map((n) => { const v = new THREE.Vector3(); a.p[n].getWorldPosition(v).project(a.cam); return [n, [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * Q]]; }));
  g.lineCap = g.lineJoin = "round"; g.strokeStyle = "#5ff0cc"; g.lineWidth = Q / 88; for (const l of BONE) { g.beginPath(); l.forEach((n, i) => g[i ? "lineTo" : "moveTo"](...at2[n])); g.stroke(); } g.fillStyle = "#fff"; for (const n of ALL) { g.beginPath(); g.arc(...at2[n], Q / 86, 0, 7); g.fill(); }
} };
window.frame(0.3); document.title = "moving";
