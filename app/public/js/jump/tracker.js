/* Body tracking on the phone, with Google's MediaPipe pose model (Apache 2.0), served from our own site. Each frame of the
   chosen part of the clip is shown exactly, then the body is found in it. Nothing leaves the phone. */

import { FilesetResolver, PoseLandmarker } from "/vendor/mediapipe-1.2.3/vision_bundle.mjs";
import { checkedModel } from "./integrity.js";

const BASE = "/vendor/mediapipe-1.2.3";
export const CONNECTIONS = PoseLandmarker.POSE_CONNECTIONS;

let landmarker = null;
let clock = 0; // the tracker wants times that only go up, so each call gets the next one

export async function loadTracker() {
  if (landmarker) return landmarker;
  const res = await fetch(`${BASE}/pose_landmarker_full.task`);
  if (!res.ok) throw new Error("The body-tracking model couldn't be loaded.");
  const model = await checkedModel(await res.arrayBuffer());
  const files = await FilesetResolver.forVisionTasks(`${BASE}/wasm`);
  landmarker = await PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: model, delegate: "CPU" },
    runningMode: "VIDEO",
    numPoses: 3,
    minPoseDetectionConfidence: 0.3,
    minPosePresenceConfidence: 0.3,
    minTrackingConfidence: 0.3,
  });
  return landmarker;
}

/* Show exactly the frame at time t. */
export function seek(video, t) {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    video.onseeked = () => {
      requestAnimationFrame(finish);
      setTimeout(finish, 60);
    };
    setTimeout(finish, 1000);
    video.currentTime = t;
  });
}

const r4 = (n) => Math.round(n * 10000) / 10000;
export const hipCentre = (p) => [(p[23][0] + p[24][0]) / 2, (p[23][1] + p[24][1]) / 2];

function people(video) {
  clock += 17;
  const r = landmarker.detectForVideo(video, clock);
  return (r.landmarks || []).map((lm) => {
    const p = lm.map((k) => [r4(k.x), r4(k.y), r4(k.visibility ?? 0)]);
    const xs = p.slice(11).map((k) => k[0]), ys = p.map((k) => k[1]);
    return { p, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  });
}

/* Everyone the tracker finds in the frame at time t, each with a box around them (0 to 1 across the picture). */
export async function findPeople(video, t) {
  await loadTracker();
  await seek(video, t);
  return people(video);
}

/* The person nearest a point (x, y from 0 to 1): the one whose box holds it, or else the one whose hips are closest. */
export function nearest(found, x, y) {
  const inside = found.filter((f) => x >= f.box[0] - 0.03 && x <= f.box[2] + 0.03 && y >= f.box[1] - 0.03 && y <= f.box[3] + 0.03);
  const pool = inside.length ? inside : found;
  let best = null, bestD = Infinity;
  for (const f of pool) {
    const [hx, hy] = hipCentre(f.p), d = Math.hypot(hx - x, hy - y);
    if (d < bestD) (best = f), (bestD = d);
  }
  return best ? { person: best, distance: bestD } : null;
}

/* Track frames [from, to) of the clip, following the person whose hips start at `target`. A frame where nobody is near
   where the skater just was is left empty rather than jumping to someone else. */
export async function track(video, { fps, from, to, target, onProgress, signal }) {
  await loadTracker();
  const frames = [];
  let where = target;
  const t0 = performance.now();
  for (let i = from; i < to; i++) {
    if (signal?.aborted) throw new DOMException("Stopped", "AbortError");
    await seek(video, (i + 0.5) / fps);
    const pick = nearest(people(video), where[0], where[1]);
    if (pick && pick.distance < 0.3) {
      frames.push({ i, p: pick.person.p });
      where = hipCentre(pick.person.p);
    } else frames.push({ i, p: null });
    onProgress?.(i - from + 1, to - from);
  }
  return { w: video.videoWidth, h: video.videoHeight, fps, from, to, frames, msPerFrame: Math.round((performance.now() - t0) / Math.max(1, frames.length)) };
}
