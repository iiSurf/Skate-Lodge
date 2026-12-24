/* Body tracking on the phone, with Google's MediaPipe pose model (Apache 2.0), served from our own site. Each frame of the
   chosen part of the clip is shown exactly, then the body is found in it. Nothing leaves the phone. */

import { FilesetResolver, PoseLandmarker } from "/vendor/mediapipe-1.2.3/vision_bundle.mjs";
import { checkedModel } from "./integrity.js";

const BASE = "/vendor/mediapipe-1.2.3";
export const CONNECTIONS = PoseLandmarker.POSE_CONNECTIONS;

let landmarker = null, loading = null;
const listeners = new Set();
let clock = 0; // the tracker wants times that only go up, so each call gets the next one

/* The two big files, with their sizes, so the download can show how far along it is even if the server gives no size. */
const FILES = [
  { path: `${BASE}/wasm/vision_wasm_internal.wasm`, size: 14665716 },
  { path: `${BASE}/pose_landmarker_full.task`, size: 9398198 },
];

/* Reads a file while reporting the bytes received so far. */
async function download(path, onBytes) {
  const res = await fetch(path);
  if (!res.ok || !res.body) throw new Error("The body tracking files couldn't be downloaded.");
  const reader = res.body.getReader(), chunks = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.byteLength;
    onBytes(got);
  }
  const out = new Uint8Array(got);
  let at = 0;
  for (const c of chunks) (out.set(c, at), (at += c.byteLength));
  return out.buffer;
}

/* onProgress(doneMB, totalMB) while the files download. The first time is about 24 MB; after that the phone keeps them, so
   it is quick. The tracking code (WebAssembly) is downloaded here so the phone keeps it, and handed to MediaPipe, which
   read all of it a second time by itself (sweep 3, 2026-12-23). A second call while the first is still loading (a double tap, or "Try again" while it is slow)
   waits for the same download instead of starting another, and hears its progress too (bug hunt, 2026-12-04). If loading
   fails, the next call starts over. */
export async function loadTracker({ onProgress } = {}) {
  if (landmarker) return landmarker;
  if (onProgress) listeners.add(onProgress);
  try {
    return await (loading ||= load().finally(() => (loading = null)));
  } finally {
    listeners.delete(onProgress);
  }
}

async function load() {
  const total = FILES.reduce((n, f) => n + f.size, 0), got = FILES.map(() => 0);
  const report = () => {
    for (const fn of listeners) fn(got.reduce((a, b) => a + b, 0) / 1e6, total / 1e6);
  };
  const [code, modelBytes] = await Promise.all(FILES.map((f, k) => download(f.path, (n) => ((got[k] = Math.min(n, f.size)), report()))));
  const model = await checkedModel(modelBytes);
  const files = await FilesetResolver.forVisionTasks(`${BASE}/wasm`);
  const [failed] = await handOver(code);
  try {
    landmarker = await Promise.race([failed, PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetBuffer: model, delegate: "CPU" },
      runningMode: "VIDEO",
      numPoses: 3,
      minPoseDetectionConfidence: 0.3,
      minPosePresenceConfidence: 0.3,
      minTrackingConfidence: 0.3,
    })]);
  } finally {
    globalThis.Module = undefined;
  }
  return landmarker;
}

/* MediaPipe starts its code with the global Module's instantiateWasm when there is one. That can't say it failed, so the
   promise returned (in a list, so it isn't waited for) does. Code that won't compile is left to MediaPipe to read itself. */
async function handOver(code) {
  let bad;
  const failed = new Promise((_, reject) => (bad = reject));
  failed.catch(() => {});
  try {
    const module = await WebAssembly.compile(code);
    globalThis.Module = { instantiateWasm: (imports, ready) => void WebAssembly.instantiate(module, imports).then(ready).catch(bad) };
  } catch {}
  return [failed];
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

/* Everyone in a picture already drawn (a canvas), each with where they are in it (p, box) and their body in three dimensions:
   `body` is the tracker's own estimate, in metres from the hips, across, down and away from the camera. For a coach's
   video (coachclip/moves.js), whose pictures come one after another. */
export function bodiesIn(canvas) {
  clock += 17;
  const r = landmarker.detectForVideo(canvas, clock);
  return (r.landmarks || []).map((lm, k) => {
    const p = lm.map((q) => [r4(q.x), r4(q.y), r4(q.visibility ?? 0)]), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
    return { p, body: (r.worldLandmarks?.[k] || []).map((q) => [q.x, q.y, q.z]), box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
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
