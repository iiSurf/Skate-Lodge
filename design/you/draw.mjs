/* node design/you/draw.mjs: the pictures of a skater drawn beforehand (app/public/img/you, listed in app/public/js/skill/ready.js),
   by the app's own 3-D skater. Run it, then `npm run sw` in app/, whenever the skater's look, a scene or the lodge's own clothes change:
   a test fails until it has been. */
import { spawn } from "node:child_process"; import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"; import { fileURLToPath } from "node:url"; import { serve } from "../play/serve.mjs";
const OUT = fileURLToPath(new URL("../../app/public/img/you/", import.meta.url)), TMP = fileURLToPath(new URL("../../.tmp/", import.meta.url));
mkdirSync(TMP, { recursive: true });
/* The Chrome on this computer, with a profile of its own for this run, spoken to directly: nothing to install. */
const s = await serve(), profile = mkdtempSync(`${TMP}you-`), chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--use-angle=metal", `${s.at}/design/blender/look/look.html`], { stdio: ["ignore", "ignore", "pipe"] });
const port = await new Promise((done) => chrome.stderr.on("data", (d) => { const m = /127\.0\.0\.1:(\d+)\/devtools/.exec(d); if (m) done(m[1]); }));
let tab = null;
while (!tab) tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page" && t.url.startsWith(s.at));
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((done) => (ws.onopen = done));
const run = (f) => new Promise((done, no) => {
  ws.onmessage = (e) => { const { result: r } = JSON.parse(e.data); r.exceptionDetails ? no(new Error(r.exceptionDetails.exception?.description)) : done(r.result.value); };
  ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: `(${f})()`, awaitPromise: true, returnByValue: true } }));
});
while (!(await run(`() => location.origin === ${JSON.stringify(s.at)} && document.readyState === "complete"`))) await new Promise((done) => setTimeout(done, 100));
const made = await run(async () => {
  const [{ drawer }, { sceneOf }, { DEFAULT }, { READY, START }, { readyAt }] = await Promise.all([import("/js/skill/booth.js"), import("/js/skill/scenes.js"), import("/js/skill/outfit.js"), import("/js/skill/ready.js"), import("/js/skill/pictures.js")]);
  const booth = await drawer(), out = [];
  for (const [id, outfit] of [...READY.map((id) => [id, DEFAULT]), ...START]) {
    /* The face comes as a PNG. */
    const pic = await createImageBitmap(id === "face" ? await (await fetch(await booth.face(outfit))).blob() : await booth.take(sceneOf(id), outfit)), c = document.createElement("canvas");
    c.width = pic.width;
    c.height = pic.height;
    c.getContext("2d").drawImage(pic, 0, 0);
    out.push([readyAt(id, outfit), c.toDataURL("image/webp", 0.9)]);
  }
  return out;
});
mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(OUT)) if (f.endsWith(".webp")) rmSync(OUT + f);
for (const [at, url] of made) {
  const d = Buffer.from(url.split(",")[1], "base64");
  writeFileSync(OUT + at.split("/").pop(), d);
  console.log(at, `${Math.round(d.length / 102.4) / 10} KB`);
}
ws.close();
await new Promise((done) => { chrome.on("exit", done); chrome.kill(); });
rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
process.exit(0);
