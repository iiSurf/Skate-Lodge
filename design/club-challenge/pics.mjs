/* node design/club-challenge/pics.mjs : every stuffed animal as a small clear picture, into art/. */
import { createRequire } from "node:module"; import { writeFileSync, mkdirSync } from "node:fs"; import { serve } from "../play/serve.mjs";
const { chromium } = createRequire(new URL("../../demo/package.json", import.meta.url))("playwright"), s = await serve(), b = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal"] }), p = await b.newPage();
p.on("pageerror", (e) => console.log("ERR", e.message)); p.on("console", (m) => m.type() === "error" && console.log("LOG", m.text().slice(0, 900)));
await p.goto(`${s.at}/design/club-challenge/look.html`); await p.waitForFunction(() => document.title === "ready", null, { timeout: 30000 });
mkdirSync(new URL("./art/", import.meta.url), { recursive: true });
const only = process.argv.slice(2);
for (const n of [...await p.evaluate(() => window.IDS), "teddy-stand"]) { if (only.length && !only.includes(n)) continue; const id = n.split("-")[0], stand = n !== id; const u = await p.evaluate(async ([id, stand]) => { const i = new Image(); i.src = window.shot(id, 1280, stand ? .3 : .42, stand ? .09 : .12, stand); await i.decode(); const c = document.createElement("canvas"); c.width = c.height = 640; const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(i, 0, 0, 640, 640); return c.toDataURL("image/webp", .88); }, [id, stand]); writeFileSync(new URL(`./art/${n}.webp`, import.meta.url), Buffer.from(u.split(",")[1], "base64")); }
/* The scenes: the skater with their toy, through the same eye as the app's own pond pictures. */
const you = { toque: "#e0a23a", jacket: "#6a3fc0", pants: "#cdbb98", gloves: "#6a4bd6", skates: "#f7f7f4", skin: "#8a5a3c", hair: "#2a1d18" }, rnd = (i) => { const x = Math.sin(i * 127.1 + 31.7) * 43758.5; return x - Math.floor(x); };
const HOME = { size: [786, 1080], fov: 33, eye: [0, 1.6, 12.2], look: [0, 2.12, 0] }, PAGE = { size: [786, 1300], fov: 36, eye: [0, 1.7, 12.6], look: [0, 2.12, 0] }, WIDE = { size: [2428, 800], fov: 18.5, eye: [-3.9, 1.5, 16.5], look: [-3.9, 1.66, 0], big: 1.4 };
/* The toss: one teddy bear for each of the 21 who skated. */
const ice = [[-1.02, 6.5, .5], [-.98, 5.0, .4], [.98, 6.3, -.5], [1.22, 4.9, -.3], [-.4, 7.1, .2], [.42, 6.9, -.2], [-1.6, 4.0, .6], [.62, 3.6, 0], [-.55, 3.3, .1]].map(([x, z, ry], i) => ({ id: "teddy", at: [x, i === 1 ? .02 : 0, z], turn: i === 2 ? [-1.25, 0, .5] : i === 6 ? [-1.2, 0, -.4] : [0, ry, 0] }));
const air = [[-.78, 2.05, 5.6], [.86, 2.35, 5.4], [-1.25, 2.95, 4.8], [.3, 2.95, 5.2], [1.3, 1.55, 5.0], [-1.42, 1.5, 5.2], [-.42, 3.35, 4.4], [1.35, 3.3, 4.2], [-.1, 3.95, 4.0], [.9, 4.1, 3.6], [-1.15, 4.15, 3.6], [.72, 1.3, 7.2]].map(([x, y, z], i) => ({ id: "teddy", at: [x, y, z], turn: [(rnd(i) - .5) * 1.7, (rnd(i + 9) - .5) * 1.4, (rnd(i + 20) - .5) * 2.6] }));
const SCENES = {
  "s-home": { ...HOME, people: [{ outfit: you, toy: "teddy", hold: "one", wave: true, at: [.97, 5.06] }] },
  "s-pond": { ...PAGE, people: [{ outfit: you, toy: "teddy", hold: "two", laugh: true, at: [.1, 5.6] }] },
  "s-toss": { ...PAGE, people: [{ outfit: you, cheer: true, at: [0, 5.2] }], toys: [...ice, ...air] },
  "s-hug": { ...PAGE, people: [{ outfit: you, toy: "teddy", hold: "hug", at: [0, 7.3] }], toys: [[-.95, 4.2, .5], [.95, 4.0, -.5], [-1.35, 3.0, .2], [.5, 2.6, 0]].map(([x, z, ry]) => ({ id: "teddy", at: [x, 0, z], turn: [0, ry, 0] })) },
  "s-giant": { ...PAGE, people: [{ outfit: you, laugh: true, hold: "one", reach: { l: [.42, .4, .27], lw: 1, el: [.5, -1, -.4], head: [0, .1, -.12] }, wave: true, at: [-.42, 5.3] }], toys: [{ id: "teddy", at: [.32, 0, 5.5], k: 1.55, turn: [0, -.16, 0] }] },
  "s-wide": { ...WIDE, people: [{ outfit: you, toy: "teddy", hold: "one", wave: true, at: [-1.35, 5.2] }] },
};
await p.goto(`${s.at}/design/club-challenge/holds.html`); await p.waitForFunction(() => document.title === "ready", null, { timeout: 30000 });
const keep = async (n, u) => writeFileSync(new URL(`./art/${n}.webp`, import.meta.url), Buffer.from((await p.evaluate(async (u) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; c.getContext("2d").drawImage(i, 0, 0); return c.toDataURL("image/webp", .86); }, u)).split(",")[1], "base64"));
for (const [n, spec] of Object.entries(SCENES)) if (!only.length || only.includes(n)) await keep(n, await p.evaluate((x) => window.scene(x), spec));
if (!only.length || only.includes("s-wardrobe")) await keep("s-wardrobe", await p.evaluate((o) => window.shot(o), { outfit: you, toy: "teddy", hold: "two" }));
await Promise.race([b.close(), new Promise((d) => setTimeout(d, 1500))]); process.exit(0);
