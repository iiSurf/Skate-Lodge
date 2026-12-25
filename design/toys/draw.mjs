/* node design/toys/draw.mjs [id ...] : every stuffed animal as a small clear picture, into app/public/img/toys/: <id>.webp, and <id>-on.webp
   on a round of snow. Run it after changing js/toy/plush.js or adding an animal, then npm run sw in app/. */
import { createRequire } from "node:module"; import { writeFileSync, mkdirSync } from "node:fs"; import { serve } from "../play/serve.mjs";
const { chromium } = createRequire(new URL("../../demo/package.json", import.meta.url))("playwright"), s = await serve(), b = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal"] }), p = await b.newPage();
p.on("pageerror", (e) => console.log("ERR", e.message)); p.on("console", (m) => m.type() === "error" && console.log("LOG", m.text().slice(0, 900)));
await p.goto(`${s.at}/design/toys/look.html`); await p.waitForFunction(() => document.title === "ready", null, { timeout: 30000 });
const to = new URL("../../app/public/img/toys/", import.meta.url), only = process.argv.slice(2); mkdirSync(to, { recursive: true });
for (const id of await p.evaluate(() => window.ORDER)) for (const on of [false, true]) {
  if (only.length && !only.includes(id)) continue;
  const bytes = Buffer.from((await p.evaluate(([id, on, size]) => window.shot(id, on, size), [id, on, on ? 720 : 420])).split(",")[1], "base64"); writeFileSync(new URL(`${id}${on ? "-on" : ""}.webp`, to), bytes); console.log(id, on ? "on snow" : "", Math.round(bytes.length / 1024), "KB");
}
await Promise.race([b.close(), new Promise((d) => setTimeout(d, 1500))]); process.exit(0);
