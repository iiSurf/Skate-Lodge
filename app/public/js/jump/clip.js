/* Checks on a clip before it is measured. Everything here runs on the phone; the clip is never sent anywhere. */

/* The clip's real frame rate: play it for a moment and time the gaps between the frames the browser shows. The middle gap
   is used, so one late frame does not change the answer. Resolves to frames a second, or null if it can't be timed. */
export function measureFrameRate(video, { frames = 45, timeout = 4000 } = {}) {
  if (!("requestVideoFrameCallback" in HTMLVideoElement.prototype)) return Promise.resolve(null);
  return new Promise((resolve) => {
    const times = [];
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      video.pause();
      resolve(rateFromTimes(times));
    };
    const onFrame = (_now, meta) => {
      times.push(meta.mediaTime);
      if (times.length < frames && !video.ended) video.requestVideoFrameCallback(onFrame);
      else finish();
    };
    video.currentTime = 0;
    video.requestVideoFrameCallback(onFrame);
    video.play().catch(finish);
    setTimeout(finish, timeout);
  });
}

/* Frames a second from the times of frames shown one after another (pure, so it can be tested). */
export function rateFromTimes(times) {
  const gaps = [];
  for (let k = 1; k < times.length; k++) if (times[k] > times[k - 1]) gaps.push(times[k] - times[k - 1]);
  if (gaps.length < 5) return null;
  gaps.sort((a, b) => a - b);
  const gap = gaps[Math.floor(gaps.length / 2)];
  return Math.round((1 / gap) * 100) / 100;
}

/* What to say about a frame rate. Jump Lab needs 60; anything clearly under is "rough". */
export function frameRateVerdict(fps) {
  if (!fps) return { ok: false, rough: true, text: "The frame rate couldn't be measured on this device, so the numbers are rough." };
  const shown = Math.round(fps);
  if (fps >= 55) return { ok: true, rough: false, text: `${shown} frames a second.` };
  return { ok: false, rough: true, text: `About ${shown} frames a second. Jump Lab needs 60.` };
}

/* The most frames one jump keeps: 8 seconds at 60 frames a second, all that the account keeps of its body points. */
export const MOST_FRAMES = 480;

/* How many frames to track, from a start time: up to `most` seconds and MOST_FRAMES frames, and never past the end. A
   clip at 120 or 240 frames a second gets a shorter window, so none of its frames is lost on the way to the account and
   the ghost and milestone card work the same on a new phone (bug hunt, 2026-12-04). */
export function trackWindow(start, duration, fps, most = 8) {
  /* The page passes frame i as i / fps seconds, which can come back as just under i; the small nudge keeps it on the frame
     the slider shows, not the one before (second look, 2026-12-05). */
  const from = Math.max(0, Math.floor(start * fps + 1e-6));
  const to = Math.min(Math.floor(duration * fps), from + Math.min(Math.round(most * fps), MOST_FRAMES));
  return { from, to, seconds: (to - from) / fps };
}
