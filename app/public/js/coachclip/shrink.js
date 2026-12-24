/* A coach's own video, made ready on their phone before anything is sent (LOG.md, 2026-12-23): only the chosen seconds, drawn
   again picture by picture into a new, smaller H.264 file with no sound. So what was cut off never leaves the phone, the
   file plays on every kind of phone and computer, and a whole picture every quarter second makes frame by frame quick. A
   browser that can't redraw video cuts the file instead (mp4.js, cutAt): the same rules, a bigger file, starting at the nearest whole picture. */

import { toRead, cutAt, writeMovie, h264Entry, moveBy } from "./mp4.js";
import { readTop, judge, SHOW } from "../jump/strip.js";

export const LONG_SIDE = 1280, MOST_FPS = 60, KEY_EVERY = 15;
const CODECS = ["avc1.64002a", "avc1.4d002a", "avc1.42002a"];
const STUCK_S = 20, WAITING = 10; // pictures waiting at most: a phone holds few

const even = (n) => 2 * Math.round(n / 2);
export function sizeFor(width, height, turn) {
  const [w, h] = turn % 180 ? [height, width] : [width, height], k = Math.min(1, LONG_SIDE / Math.max(w, h));
  return { w: even(w * k), h: even(h * k) };
}
/* About half a megabyte a second at 1280 by 720 and 60 pictures a second. */
export const bitrateFor = (w, h, fps) => Math.max(1200000, Math.round(w * h * fps * 0.075));

/* Whether this browser can redraw this clip. */
export async function canRedraw(track) {
  if (typeof VideoDecoder === "undefined" || typeof VideoEncoder === "undefined") return false;
  try {
    const { supported } = await VideoDecoder.isConfigSupported({ codec: track.codec, codedWidth: track.width, codedHeight: track.height, description: track.setup });
    return Boolean(supported && (await encoderFor(track)));
  } catch {
    return false;
  }
}
/* The settings to draw with: the first that really make pictures here. A browser can say yes to one and then never give
   anything back, or only at the very end (the iPhone simulator, 2026-12-23), so each is tried on a few plain pictures first. */
const tried = new Map();
async function encoderFor(track) {
  const { w, h } = sizeFor(track.width, track.height, track.turn), framerate = Math.min(MOST_FPS, Math.round(track.fps)), key = `${w} ${h} ${framerate}`;
  if (!tried.has(key)) tried.set(key, (async () => {
    for (const codec of CODECS) {
      const config = { codec, width: w, height: h, bitrate: bitrateFor(w, h, framerate), framerate, avc: { format: "avc" } };
      if ((await VideoEncoder.isConfigSupported(config).catch(() => null))?.supported && (await makesPictures(config))) return config;
    }
    return null;
  })());
  return tried.get(key);
}
async function makesPictures(config) {
  let encoder = null;
  try {
    return await new Promise((resolve) => {
      encoder = new VideoEncoder({ output: () => resolve(true), error: () => resolve(false) });
      encoder.configure(config);
      const c = Object.assign(document.createElement("canvas"), { width: config.width, height: config.height }), g = c.getContext("2d", { alpha: false });
      for (let i = 0; i < WAITING; i++) {
        g.fillStyle = i % 2 ? "#dfe9f2" : "#2a3a5a";
        g.fillRect(0, 0, c.width, c.height);
        const f = new VideoFrame(c, { timestamp: Math.round((i * 1e6) / config.framerate) });
        encoder.encode(f, { keyFrame: !i });
        f.close();
      }
      setTimeout(() => resolve(false), 2500);
    });
  } catch {
    return false;
  } finally {
    if (encoder && encoder.state !== "closed") encoder.close();
  }
}

/* The chosen part as it will be sent. onPicture(canvas, n, seconds) is called with each picture as it's drawn, upright, so
   the body tracker can look at the same ones (moves.js); onProgress(0 to 1). Resolves to { blob, bytes, seconds, fps, w, h }. */
export async function makeShow(file, track, { from, to, onPicture = null, onProgress = null, signal = null }) {
  const made = (await canRedraw(track)) ? await redraw(file, track, { from, to, onPicture, onProgress, signal }) : cut(file, track, from, to);
  const { blob } = made, found = await readTop(async (a, b) => new Uint8Array(await blob.slice(a, b).arrayBuffer()), blob.size);
  const verdict = found ? judge(found, SHOW) : { ok: false, why: "type" };
  if (!verdict.ok) throw Object.assign(new Error(verdict.why), { why: verdict.why });
  return { ...made, bytes: blob.size, seconds: verdict.seconds, fps: verdict.fps };
}

export function cut(file, track, from, to) {
  const { samples, start } = cutAt(track, from, to);
  /* Never more than was chosen, whatever went wrong on the way here. */
  if (start < from - 0.02) throw new Error("It would start before the chosen part.");
  const { blob } = writeMovie({ samples: samples.map((s) => ({ ...s, data: file.slice(s.at, s.at + s.size) })), entry: track.entry, width: track.width, height: track.height, m: track.m, brand: track.brand });
  const { w, h } = sizeFor(track.width, track.height, track.turn);
  return { blob, w, h, redrawn: false };
}

async function redraw(file, track, { from, to, onPicture, onProgress, signal }) {
  const { w, h } = sizeFor(track.width, track.height, track.turn);
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h }), g = canvas.getContext("2d", { alpha: false });
  const ready = [], out = [];
  let trouble = null, setup = null, wake = () => {};
  const stop = (err) => ((trouble ||= err || new Error("It stopped.")), wake());
  const decoder = new VideoDecoder({ output: (f) => (ready.push(f), wake()), error: stop });
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      if (meta?.decoderConfig?.description && !setup) setup = bytesOf(meta.decoderConfig.description);
      out.push({ data, size: data.length, pts: chunk.timestamp / 1e6, key: chunk.type === "key" });
      wake();
    },
    error: stop,
  });
  /* Waits for the decoder or the encoder to do something: neither may stand still for 20 seconds. Looked at every tenth of a
     second too, since a queue can move with no picture coming out. The time is counted only while the page is in front: a phone
     stops everything behind another app. */
  let done = false, quiet = 0, was = "";
  const news = () => new Promise((resolve) => {
    const t = setTimeout(() => {
      const now = `${out.length} ${ready.length} ${decoder.decodeQueueSize} ${encoder.encodeQueueSize}`;
      quiet = now === was && !document.hidden ? quiet + 1 : 0;
      was = now;
      if (quiet > STUCK_S * 10) stop(new Error(`The video stopped being read (${now}).`));
      wake();
    }, 100);
    wake = () => (clearTimeout(t), (wake = () => {}), resolve());
  });
  const check = () => {
    if (signal?.aborted) throw new DOMException("Stopped", "AbortError");
    if (trouble) throw trouble;
  };
  const abort = () => wake();
  signal?.addEventListener("abort", abort);
  try {
    decoder.configure({ codec: track.codec, codedWidth: track.width, codedHeight: track.height, description: track.setup });
    encoder.configure(await encoderFor(track));
    let next = from, n = 0;
    /* A faster clip (slow motion is 120 or 240) keeps every second or fourth picture. */
    const step = track.fps > MOST_FPS * 1.05 ? 1 / MOST_FPS : 0;
    const draw = async () => {
      while (ready.length) {
        const f = ready.shift(), t = f.timestamp / 1e6;
        try {
          if (t < from - 1e-4 || t >= to - 1e-4 || t < next - 1e-3) continue;
          if (step) next = Math.max(next + step, t - step);
          upright(g, f, track.m, w, h);
        } finally {
          f.close();
        }
        const picture = new VideoFrame(canvas, { timestamp: Math.round((t - from) * 1e6) });
        encoder.encode(picture, { keyFrame: n % KEY_EVERY === 0 });
        picture.close();
        await onPicture?.(canvas, n, t - from);
        n++;
        onProgress?.(Math.min(1, (t - from) / (to - from)));
        check();
        while (encoder.encodeQueueSize >= WAITING) (await news(), check());
      }
    };
    /* A few megabytes of the file at a time, and never more than a handful of pictures waiting: a phone holds few. */
    let piece = null, start = 0;
    for (const s of toRead(track, from, to)) {
      if (!piece || s.at < start || s.at + s.size > start + piece.length) {
        start = s.at;
        piece = new Uint8Array(await file.slice(start, start + Math.max(s.size, 4 * 1024 * 1024)).arrayBuffer());
      }
      decoder.decode(new EncodedVideoChunk({ type: s.key ? "key" : "delta", timestamp: Math.round(s.pts * 1e6), data: piece.subarray(s.at - start, s.at - start + s.size) }));
      await draw();
      while (decoder.decodeQueueSize >= WAITING) (await news(), check(), await draw());
      check();
    }
    decoder.flush().then(() => ((done = true), wake()), stop);
    while (!done || ready.length) {
      if (!ready.length) await news();
      check();
      await draw();
    }
    let written = false;
    encoder.flush().then(() => ((written = true), wake()), stop);
    while (!written) (await news(), check());
    if (!out.length || !setup) throw new Error("No pictures came out.");
    return { ...writeMovie({ samples: out, entry: h264Entry(w, h, setup), width: w, height: h }), w, h, redrawn: true };
  } finally {
    signal?.removeEventListener("abort", abort);
    for (const f of ready) f.close();
    for (const x of [decoder, encoder]) if (x.state !== "closed") x.close();
  }
}

const bytesOf = (b) => (ArrayBuffer.isView(b) ? new Uint8Array(b.buffer, b.byteOffset, b.byteLength).slice() : new Uint8Array(b).slice());

/* Phones film lying on their side and note how to turn it: drawn the right way up here. */
function upright(g, f, m, w, h) {
  const own = m[0] ? [w, h] : [h, w];
  g.setTransform(...m, ...moveBy(m, ...own));
  g.drawImage(f, 0, 0, ...own);
}

/* ---------- looking at a video on this device ---------- */

/* Opens a video so its pictures can be drawn. iPhone Safari has none to draw until it has played, so it plays for a moment,
   silently (as in view.js). */
export async function wakeVideo(v, url) {
  v.muted = v.playsInline = true;
  v.preload = "auto";
  v.setAttribute("playsinline", "");
  v.setAttribute("muted", "");
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("slow")), 30000);
    v.onloadedmetadata = () => (clearTimeout(t), resolve());
    v.onerror = () => (clearTimeout(t), reject(new Error("can't")));
    v.src = url;
    v.load();
  });
  await Promise.race([v.play().catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);
  v.pause();
}
export const seek = (v, t) => new Promise((resolve) => {
  const end = setTimeout(resolve, 1500);
  v.onseeked = () => (clearTimeout(end), requestAnimationFrame(() => resolve()));
  v.currentTime = Math.min(Math.max(0, t), Math.max(0, (v.duration || 0) - 0.01));
});

/* A small still for the lists, in base64, at most 200 across: from the finished file itself, so it's known to play too. */
export async function stillAt(made, t) {
  const v = Object.assign(document.createElement("video"), { className: "offstage" }), url = URL.createObjectURL(made.blob);
  document.body.append(v);
  try {
    await wakeVideo(v, url);
    await seek(v, t);
    const w = v.videoWidth, h = v.videoHeight, k = Math.min(1, 200 / Math.max(w, h));
    const c = Object.assign(document.createElement("canvas"), { width: Math.round(w * k), height: Math.round(h * k) });
    c.getContext("2d", { alpha: false }).drawImage(v, 0, 0, c.width, c.height);
    for (const q of [0.8, 0.6, 0.4]) {
      const b64 = c.toDataURL("image/jpeg", q).split(",")[1] || "";
      if (b64.length <= 56000) return b64;
    }
    return null;
  } finally {
    v.removeAttribute("src");
    v.load();
    v.remove();
    URL.revokeObjectURL(url);
  }
}
