/* The week's sheet, now and new (a drawing, 2026-12-26). node design/week-sheet-new.mjs <folder with now-1..4.png and new-1..4.png> [title] [file name] [how many]:
   also design/celebrations-new.jpg */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const R = new URL("../", import.meta.url).pathname, { chromium } = createRequire(R + "demo/package.json")("playwright"), [dir, title = "Your week's sheet, with your own skater", to = "week-sheet-new", many = "4"] = process.argv.slice(2);
const src = (f) => `data:image/png;base64,${readFileSync(`${dir}/${f}.png`).toString("base64")}`;
const row = (t, k) => `<h2>${t}</h2><div class="g">${[1, 2, 3, 4].slice(0, +many).map((i) => `<img src="${src(`${k}-${i}`)}">`).join("")}</div>`;
const html = `<style>body{margin:0;width:${450 * many}px;padding:44px;box-sizing:border-box;background:#eaf0ff;font-family:-apple-system,sans-serif;color:#12162b}h1{margin:0 0 6px;font-size:50px;letter-spacing:-.04em}h2{margin:26px 0 14px;font-size:30px;letter-spacing:-.03em}.g{display:grid;grid-template-columns:repeat(${many},1fr);gap:28px}img{width:100%;border-radius:38px;display:block;box-shadow:0 12px 32px #1a2a6038}</style><h1>${title}</h1>${row("New", "new")}${row("Now", "now")}`;
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 450 * many, height: 900 } });
await p.setContent(html);
await p.waitForTimeout(500);
await p.screenshot({ path: `${R}design/${to}.jpg`, type: "jpeg", quality: 86, fullPage: true });
await b.close();
