/* Draws the pictures the app shows of its buddies, trophies and egg, one at a time (stills.mjs saves them into app/public/img). */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
import { buddy, lit } from "/js/buddy/models.js"; import { trophy } from "./trophies3d.js"; import { hatch } from "/js/buddy/hatch.js";
/* How each trophy looks: its shape, its color and its picture (a watch: its metal and its minutes). The ids are badges_for's in 0080_level_road.sql. */
export const LOOKS = {
  "time-5": ["watch", "bronze", 5], "time-10": ["watch", "silver", 10], "time-25": ["watch", "gold", 25],
  "week-1": ["medal", "green", "ring"], "warm-1": ["medal", "coral", "flame"], "long-90": ["shield", "blue", "clock"], "pb-1": ["shield", "teal", "up"], "helped-1": ["cup", "berry", "heart"], "double-1": ["cup", "violet", "star"],
  "first-session": ["medal", "blue", "skate"], "sessions-5": ["medal", "green", "star"], "sessions-10": ["medal", "teal", "skate"], "sessions-25": ["cup", "gold", "skate"], "hour-1": ["medal", "navy", "clock"], "hours-10": ["cup", "gold", "clock"], marathon: ["cup", "coral", "star"],
  "stamp-1": ["medal", "gold", "pin"], "rinks-5": ["cup", "blue", "pin"], "report-5": ["cup", "berry", "heart"], "keeper-1": ["medal", "blue", "flake"], "keeper-10": ["shield", "teal", "flake"], "keeper-50": ["cup", "gold", "flake"],
  "first-landed": ["shield", "teal", "jump"], "landed-10": ["shield", "berry", "jump"], "landed-100": ["cup", "gold", "jump"], "solid-1": ["shield", "green", "star"], "solid-5": ["cup", "green", "star"], "pb-10": ["medal", "coral", "up"], "lab-1": ["shield", "navy", "lab"], "lab-10": ["medal", "navy", "lab"],
  "office-1": ["shield", "coral", "dumbbell"], "office-10": ["medal", "coral", "dumbbell"], "streak-2": ["medal", "coral", "flame"], "streak-4": ["cup", "coral", "flame"], "challenge-5": ["shield", "gold", "star"],
  "club-1": ["medal", "teal", "team"], "club-5": ["shield", "blue", "team"], "club-10": ["cup", "gold", "team"], "fund-1": ["medal", "berry", "hands"], "fund-5": ["cup", "berry", "hands"], "finish-1": ["cup", "gold", "flag"], "comp-1": ["shield", "coral", "flag"],
  double: ["token"], homework: ["shield", "berry", "star"],
};
let r = null;
function shot(id, size, ry = -.32) {
  r ||= new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(size, size, false);
  const s = new THREE.Scene(); lit(s); const b = buddy(id); b.rotation.y = -ry; s.add(b);
  const top = new THREE.Box3().setFromObject(b).max.y, mid = top / 2 + .02, far = Math.max(3.35, top * 2.86), c = new THREE.PerspectiveCamera(22, 1, .1, 20); c.position.set(0, mid + .33, far); c.lookAt(0, mid, 0); r.render(s, c); return r.domElement.toDataURL("image/png");
}
/* Drawn twice as big, then made smaller: smoother edges. */
const small = async (url, size) => { const i = new Image(); i.src = url; await i.decode(); const c = document.createElement("canvas"); c.width = c.height = size; const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(i, 0, 0, size, size); return c.toDataURL("image/webp", .86); };
window.still = async (kind, id, size) => {
  if (kind === "buddies" && id === "egg") { const c = document.createElement("canvas"); c.style.cssText = `position:fixed;left:0;top:0;width:${size}px;height:${size}px`; document.body.append(c); const h = hatch(c, "penguin", { dpr: 2, view: { fov: 25, y: .62, far: 3.75, up: .3 }, bare: true }); h.draw(1.6); const u = c.toDataURL("image/png"); h.stop(); c.remove(); return small(u, size); }
  return small(kind === "buddies" ? shot(id, size * 2) : await trophy(...[...LOOKS[id], null, null].slice(0, 3).map((x) => x ?? undefined), size * 2), size);
};
window.LOOKS = LOOKS; document.title = "ready";
