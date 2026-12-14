// Draws the demo video from the filmed scenes: opens stage.html, draws every frame (30 a second for exactly 120 seconds,
// 3,600 frames) and has ffmpeg join them into skate-lodge-demo.mp4. Then checks the file's length.
//   node render.mjs            the whole video
//   node render.mjs 12 47.5    only pictures of these moments, into .work/stills/ (for checking)
import { chromium } from "playwright";
import ffmpeg from "ffmpeg-static";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const PUBLIC = fileURLToPath(new URL("../app/public/", import.meta.url));
const WORK = HERE + ".work/";
const FPS = 30, LENGTH = 120, OUT = HERE + "skate-lodge-demo.mp4";
const ORIGIN = "http://stage.test";

const frames = {};
for (const s of readdirSync(WORK + "scenes")) {
  const f = WORK + `scenes/${s}/frames.json`;
  if (existsSync(f)) frames[s] = JSON.parse(readFileSync(f, "utf8"));
}

const TYPES = { html: "text/html", css: "text/css", js: "text/javascript", jpg: "image/jpeg", png: "image/png", woff2: "font/woff2" };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
/* The stage's files, the app's font and icon, and the filmed frames, all from this computer. */
await page.route(`${ORIGIN}/**`, (route) => {
  const path = decodeURIComponent(new URL(route.request().url()).pathname);
  const file = path.startsWith("/app/") ? PUBLIC + path.slice(5) : path.startsWith("/work/") ? WORK + path.slice(6) : path.startsWith("/demo/") ? HERE + path.slice(6) : null;
  if (!file || file.includes("..") || !existsSync(file)) return route.fulfill({ status: 404, body: "" });
  return route.fulfill({ path: file, contentType: TYPES[file.split(".").pop()] || "application/octet-stream" });
});
await page.goto(`${ORIGIN}/demo/stage.html`, { waitUntil: "load" });
await page.evaluate(() => document.fonts.ready);
await page.evaluate((f) => window.setup(f), frames);

const stills = process.argv.slice(2).map(Number);
if (stills.length) {
  mkdirSync(WORK + "stills", { recursive: true });
  for (const t of stills) {
    await page.evaluate((t) => window.draw(t), t);
    await page.screenshot({ path: `${WORK}stills/${String(t).padStart(6, "0")}.jpg`, type: "jpeg", quality: 90 });
  }
  console.log(`${stills.length} stills in .work/stills/`);
  await browser.close();
  process.exit(0);
}

const dir = WORK + "out/";
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
const total = FPS * LENGTH;
for (let i = 0; i < total; i++) {
  await page.evaluate((t) => window.draw(t), i / FPS);
  await page.screenshot({ path: `${dir}${String(i).padStart(5, "0")}.jpg`, type: "jpeg", quality: 93 });
  if (i % 300 === 0) console.log(`frame ${i} of ${total}`);
}
await browser.close();

/* Exactly `total` frames at 30 a second: 120.000 seconds. A silent stereo track, so every player treats it as a normal video. */
execFileSync(ffmpeg, [
  "-v", "error", "-y",
  "-framerate", String(FPS), "-i", `${dir}%05d.jpg`,
  "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
  "-frames:v", String(total), "-t", String(LENGTH),
  "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-pix_fmt", "yuv420p", "-r", String(FPS),
  "-c:a", "aac", "-b:a", "64k", "-shortest", "-movflags", "+faststart",
  OUT,
], { stdio: "inherit" });

/* The length, as ffmpeg reads it back from the finished file. */
const info = (() => {
  try {
    execFileSync(ffmpeg, ["-hide_banner", "-i", OUT], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    return String(e.stderr);
  }
})();
const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(info);
const secs = m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : NaN;
console.log(`${OUT}: ${secs} s`);
if (!(secs >= 60 && secs <= 120)) {
  console.error("The video must be from 60 to 120 seconds long.");
  process.exit(1);
}
