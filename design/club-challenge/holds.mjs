/* node design/club-challenge/holds.mjs out-folder : each hold, seen from the front and from the side (to check the hands). */
import { createRequire } from "node:module"; import { writeFileSync, mkdirSync } from "node:fs"; import { serve } from "../play/serve.mjs";
const { chromium } = createRequire(new URL("../../demo/package.json", import.meta.url))("playwright"), s = await serve(), b = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal"] }), p = await b.newPage(), out = process.argv[2];
p.on("pageerror", (e) => console.log("ERR", e.message)); p.on("console", (m) => m.type() === "error" && console.log("LOG", m.text().slice(0, 900)));
await p.goto(`${s.at}/design/club-challenge/holds.html`); await p.waitForFunction(() => document.title === "ready", null, { timeout: 30000 }); mkdirSync(out, { recursive: true });
const you = { toque: "#e0a23a", jacket: "#6a3fc0", pants: "#cdbb98", gloves: "#6a4bd6", skates: "#f7f7f4", skin: "#8a5a3c", hair: "#2a1d18" };
const save = async (n, o) => writeFileSync(`${out}/${n}.png`, Buffer.from((await p.evaluate((o) => window.shot(o), o)).split(",")[1], "base64"));
for (const [hold, toy] of [["two", "teddy"], ["one", "bunny"], ["up", "puppy"], ["hug", "teddy"], ["down", "elephant"]]) { await save(`${hold}-front`, { outfit: you, hold, toy, wave: hold === "one" }); await save(`${hold}-side`, { outfit: you, hold, toy, ry: -1.05, wave: hold === "one" }); }
await Promise.race([b.close(), new Promise((d) => setTimeout(d, 1500))]); process.exit(0);
