/* The pond's stickers, now and in 3-D (a drawing, 2026-12-26). node sheet.mjs <folder of pictures> <now.png> <new.png> */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const R = new URL("../../", import.meta.url).pathname, { chromium } = createRequire(R + "demo/package.json")("playwright"), [dir, now, next] = process.argv.slice(2);
const src = (f) => `data:image/${f.endsWith("webp") ? "webp" : "png"};base64,${readFileSync(f).toString("base64")}`;
const SETS = [["Everyone's", "star flake skate heart pine fire"], ["Snowflakes", "snowman icecube snowcloud"], ["Tracings", "eight swirl loops"], ["Lodge lights", "bulb candle sparkles"], ["Winter lodge", "lodge cocoa scarf"], ["Pond friends", "penguin fox frog"], ["Aurora", "aurora moon comet"]];
const pic = (n) => (["penguin", "fox", "frog", "snowman"].includes(n) ? `${R}app/public/img/buddies/${n}.webp` : `${dir}/${n}.png`);
const html = `<style>*{box-sizing:border-box}body{margin:0;width:1900px;padding:46px;background:#eaf0ff;font:600 22px -apple-system,sans-serif;color:#12162b}h1{margin:0 0 28px;font-size:50px;letter-spacing:-.04em}.g{display:grid;grid-template-columns:380px 380px 1fr;gap:30px;align-items:start}h2{margin:0 0 12px;font-size:28px;letter-spacing:-.03em}.p{width:380px;border-radius:36px;display:block;box-shadow:0 12px 32px #1a2a6038}.s{display:grid;grid-template-columns:repeat(6,1fr);gap:14px 8px}.c{background:#fff;border-radius:30px;padding:14px 16px 8px}.c b{font-size:20px;color:#55608a}.c div{display:flex;justify-content:space-around}.c img{width:128px;height:128px;object-fit:contain}.s>.c{grid-column:span 3}.s>.c:first-child{grid-column:1/-1}.s>.c:first-child div{justify-content:space-between}</style>
<h1>The pond's stickers in 3-D</h1><div class="g"><section><h2>Now</h2><img class="p" src="${src(now)}"></section><section><h2>New</h2><img class="p" src="${src(next)}"></section><section><h2>All 24</h2><div class="s">${SETS.map(([t, l]) => `<div class="c"><b>${t}</b><div>${l.split(" ").map((n) => `<img src="${src(pic(n))}">`).join("")}</div></div>`).join("")}</div></section></div>`;
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1900, height: 900 } });
await p.setContent(html);
await p.waitForTimeout(500);
await p.screenshot({ path: `${R}design/pond-stickers.jpg`, type: "jpeg", quality: 87, fullPage: true });
await b.close();
