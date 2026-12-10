// Draws the two blades (design/blade-3d.js) into the finished pictures the app shows, and works out where the fill's edge
// falls at each percent (the owner's pick, draft 12, 2026-12-09). Run it on the Mac with Google Chrome installed, after
// changing the blades:   node tools/blades.mjs   then   npm run sw
// It writes public/img/blades/*.webp and public/js/skates/edges.js. The phone never loads 3-D for this.
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const APP = fileURLToPath(new URL("../", import.meta.url));
const PAGE = pathToFileURL(fileURLToPath(new URL("../../design/blade-export.html", import.meta.url))).href;
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const port = 9300 + Math.floor(Math.random() * 500);
const profile = mkdtempSync(join(tmpdir(), "blades-"));
const chrome = spawn(CHROME, [
  "--headless=new", "--allow-file-access-from-files", "--enable-unsafe-swiftshader", "--hide-scrollbars",
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--window-size=1200,800", "about:blank",
], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const done = async (code) => {
  const closed = new Promise((r) => chrome.once("exit", r));
  chrome.kill();
  await closed;
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  process.exit(code);
};

let target;
for (let i = 0; i < 80 && !target; i++) {
  await sleep(250);
  try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page"); } catch {}
}
if (!target) { console.error("Chrome didn't start."); await done(1); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const waiting = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && waiting.has(d.id)) { waiting.get(d.id)(d); waiting.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; waiting.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const value = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result?.result?.value;

await send("Page.navigate", { url: PAGE });
const t0 = Date.now();
while ((await value("document.title")) !== "done") {
  if (Date.now() - t0 > 300000) { console.error("The page didn't finish drawing in 5 minutes."); await done(1); }
  await sleep(500);
}
const out = await value("window.OUT");
const IMG = join(APP, "public/img/blades");
mkdirSync(IMG, { recursive: true });
for (const [name, url] of Object.entries(out.files)) {
  const bytes = Buffer.from(url.split(",")[1], "base64");
  writeFileSync(join(IMG, name), bytes);
  console.log(`public/img/blades/${name}  ${Math.round(bytes.length / 1024)} KB`);
}
mkdirSync(join(APP, "public/js/skates"), { recursive: true });
writeFileSync(join(APP, "public/js/skates/edges.js"), `/* Made by tools/blades.mjs: do not change by hand. Where the fill's edge falls on Home's blade picture at each percent,
   0 to 100, as [top x, top y, bottom x, bottom y], each a fraction of the picture's width or height. */
export const EDGES = ${JSON.stringify(out.edges).replace(/\],\[/g, "],\n  [")};
`);
console.log("public/js/skates/edges.js");
await done(0);
