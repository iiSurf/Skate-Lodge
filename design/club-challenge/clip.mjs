/* node design/club-challenge/clip.mjs out.mp4 [toy] : the skater with a toy on Home's pond, as a clip. node ... frames folder t t t : single moments. */
import { createRequire } from "node:module"; import { writeFileSync, mkdirSync, rmSync } from "node:fs"; import { spawnSync } from "node:child_process"; import { tmpdir } from "node:os"; import { serve } from "../play/serve.mjs";
const need = createRequire(new URL("../../demo/package.json", import.meta.url)), { chromium } = need("playwright"), [out, a, ...rest] = process.argv.slice(2), s = await serve(), b = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal"] });
const open = async (toy) => { const p = await b.newPage({ viewport: { width: 393, height: 540 }, deviceScaleFactor: 2 }); p.on("pageerror", (e) => console.log("ERR", e.message)); p.on("console", (m) => m.type() === "error" && console.log("LOG", m.text().slice(0, 600))); await p.goto(`${s.at}/design/club-challenge/skate.html?toy=${toy || "teddy"}`); await p.waitForFunction(() => document.title === "ready", null, { timeout: 30000 }); return p; };
if (out === "frames") { mkdirSync(a, { recursive: true }); const p = await open(); for (const t of rest) { await p.evaluate((t) => window.L.draw(t), Number(t)); await p.screenshot({ path: `${a}/${t}.png` }); } }
else {
  const FPS = 30, END = 36, N = END * FPS, W = 4, dir = `${tmpdir()}/skate-toy-${process.pid}`; mkdirSync(dir);
  await Promise.all(Array.from({ length: W }, async (_, w) => { const p = await open(a); for (let i = w; i < N; i += W) { await p.evaluate((t) => window.L.draw(t), i / FPS); await p.screenshot({ path: `${dir}/${String(i).padStart(5, "0")}.jpg`, type: "jpeg", quality: 93 }); } }));
  const r = spawnSync(need("ffmpeg-static"), ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", `${dir}/%05d.jpg`, "-c:v", "libx264", "-crf", "20", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out]); if (r.status) console.log(String(r.stderr)); rmSync(dir, { recursive: true });
}
await Promise.race([b.close(), new Promise((d) => setTimeout(d, 1500))]); process.exit(0);
