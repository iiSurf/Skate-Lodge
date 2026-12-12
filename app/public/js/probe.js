/* The probe page: finds out what this phone and browser can do, for planning the next phases. It sends nothing anywhere,
   asks for each permission only after a tap, never starts listening to the microphone, and never shows or keeps a position. */

const $ = (id) => document.getElementById(id);
const say = (id, text, ok) => {
  const el = $(id);
  el.textContent = text;
  el.className = "result " + (ok === true ? "ok" : ok === false ? "no" : "");
};

say("ua", `Browser: ${navigator.userAgent}`);
const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
say("standalone", standalone ? "Opened from the Home Screen." : "Opened in the browser (add it to the Home Screen to test that too).", standalone);

/* A clip's frame rate: play it and time the frames the browser shows. */
$("clip").addEventListener("change", async () => {
  const file = $("clip").files[0];
  if (!file) return;
  const v = $("video");
  if (!("requestVideoFrameCallback" in HTMLVideoElement.prototype)) return say("fps", "This browser cannot time a video's frames.", false);
  const url = URL.createObjectURL(file);
  v.src = url;
  say("fps", "Timing the frames…");
  try {
    await v.play();
    const times = [];
    await new Promise((resolve) => {
      const cb = (now, meta) => {
        times.push(meta.mediaTime);
        if (times.length < 90 && !v.ended) v.requestVideoFrameCallback(cb);
        else resolve();
      };
      v.requestVideoFrameCallback(cb);
      setTimeout(resolve, 6000);
    });
    v.pause();
    const gaps = times.slice(1).map((t, i) => t - times[i]).filter((g) => g > 0).sort((a, b) => a - b);
    if (gaps.length < 5) return say("fps", "Could not time enough frames.", false);
    const fps = 1 / gaps[Math.floor(gaps.length / 2)];
    say("fps", `About ${Math.round(fps)} frames a second (${v.videoWidth} by ${v.videoHeight}). Jump Lab needs 60.`, fps >= 55);
  } catch {
    say("fps", "This video could not be played here.", false);
  } finally {
    URL.revokeObjectURL(url);
  }
});

$("persist").addEventListener("click", async () => {
  if (!navigator.storage || !navigator.storage.persist) return say("persist-r", "This browser cannot be asked to keep stored files.", false);
  const ok = await navigator.storage.persist();
  say("persist-r", ok ? "Stored files will be kept." : "The browser said no: stored files may be cleared after a while.", ok);
});

/* Program music, for the music room (the plan in LOG.md, 2026-12-11): is a slowed song kept at its pitch, can the
   screen be kept on, and does music keep playing once the phone is locked with the side button. The tone is made here. */
const pitchKept = "preservesPitch" in HTMLMediaElement.prototype || "webkitPreservesPitch" in HTMLMediaElement.prototype;
say("pitch", pitchKept ? "Slowed music keeps its pitch." : "Slowed music would sound lower: this browser can't keep the pitch.", pitchKept);

$("wake").addEventListener("click", async () => {
  if (!navigator.wakeLock) return say("wake-r", "This browser can't keep the screen on.", false);
  try {
    const lock = await navigator.wakeLock.request("screen");
    await lock.release();
    say("wake-r", "The screen can be kept on.", true);
  } catch (e) {
    say("wake-r", `The browser said no to keeping the screen on (${e && e.name ? e.name : "no reason given"}).`, false);
  }
});

/* A quiet 440 Hz tone, 60 seconds, as a WAV file made on the phone. */
function toneWav(seconds = 60, rate = 8000) {
  const n = seconds * rate, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const text = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF"), v.setUint32(4, 36 + n * 2, true), text(8, "WAVEfmt "), v.setUint32(16, 16, true), v.setUint16(20, 1, true), v.setUint16(22, 1, true);
  v.setUint32(24, rate, true), v.setUint32(28, rate * 2, true), v.setUint16(32, 2, true), v.setUint16(34, 16, true), text(36, "data"), v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.sin((2 * Math.PI * 440 * i) / rate) * 1200), true);
  return new Blob([buf], { type: "audio/wav" });
}
let lockTest = null;
$("locktest").addEventListener("click", async () => {
  const audio = new Audio(URL.createObjectURL(toneWav()));
  try {
    await audio.play();
  } catch {
    return say("lock-r", "This browser wouldn't play the tone.", false);
  }
  lockTest = { audio, start: performance.now(), hidden: false };
  say("lock-r", "Playing. Lock the phone now, wait about 15 seconds, then come back.");
});
/* The music room's countdown: the tap starts the tone silently and pauses it (as js/music.js does), and five seconds
   later, with no tap, it is played for real. */
$("cdtest").addEventListener("click", () => {
  const audio = new Audio(URL.createObjectURL(toneWav(20)));
  audio.muted = true;
  Promise.resolve(audio.play()).catch(() => {}).then(() => {
    audio.pause();
    audio.muted = false;
  });
  let left = 5;
  say("cd-r", `Starting in ${left}…`);
  const t = setInterval(async () => {
    left -= 1;
    if (left > 0) return say("cd-r", `Starting in ${left}…`);
    clearInterval(t);
    audio.currentTime = 0;
    try {
      await audio.play();
    } catch {
      return say("cd-r", "The phone wouldn't start the music after the countdown.", false);
    }
    const from = audio.currentTime;
    setTimeout(() => {
      const ok = !audio.paused && audio.currentTime > from + 1;
      audio.pause();
      say("cd-r", ok ? "The music started by itself after the countdown." : "The music didn't play after the countdown.", ok);
    }, 2000);
  }, 1000);
});
document.addEventListener("visibilitychange", () => {
  if (!lockTest) return;
  if (document.hidden) return void (lockTest.hidden = true);
  if (!lockTest.hidden) return;
  const wall = (performance.now() - lockTest.start) / 1000, played = lockTest.audio.currentTime;
  lockTest.audio.pause();
  const kept = played >= Math.min(wall, 60) - 2;
  say("lock-r", kept ? `The music kept playing while the phone was locked (${Math.round(played)} of ${Math.round(wall)} seconds).` : `The music stopped when the phone was locked: it played ${Math.round(played)} of ${Math.round(wall)} seconds.`, kept);
  lockTest = null;
});

$("motion").addEventListener("click", async () => {
  try {
    if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
      const r = await DeviceOrientationEvent.requestPermission();
      return say("motion-r", r === "granted" ? "Motion allowed." : "Motion was refused.", r === "granted");
    }
    say("motion-r", typeof DeviceOrientationEvent !== "undefined" ? "Motion works without asking here." : "No motion on this device.", typeof DeviceOrientationEvent !== "undefined");
  } catch {
    say("motion-r", "Asking for motion failed.", false);
  }
});

$("geo").addEventListener("click", () => {
  if (!navigator.geolocation) return say("geo-r", "No location on this device.", false);
  say("geo-r", "Asking…");
  navigator.geolocation.getCurrentPosition(
    (pos) => say("geo-r", `Location works, exact to about ${Math.round(pos.coords.accuracy)} metres.`, true),
    (err) => say("geo-r", err.code === 1 ? "Location was refused." : "Location did not work.", false),
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
  );
});

const push = "PushManager" in window && "serviceWorker" in navigator && "Notification" in window;
say("push", push ? "Alerts from a website look possible here." : standalone ? "No website alerts, even from the Home Screen." : "No website alerts in the browser. On an iPhone, try again from the Home Screen.", push);
/* Only whether speech recognition exists. It is never started, so no sound is recorded or sent. */
const speech = "SpeechRecognition" in window || "webkitSpeechRecognition" in window;
say("speech", speech ? "Speech recognition exists in this browser (not started)." : "No speech recognition in this browser.", speech);
