// node design/themes/draw.mjs [theme ...] : draws the app's pond pictures, one set for each theme (ponds.js), into
// app/public/img/pond (Aurora, which every phone keeps) and app/public/img/ponds (the others and
// the picker's sheet, kept by a phone the first time they're used).
// Afterwards, in app/: npm run sw
import { createServer } from "node:http"; import { readFileSync, existsSync, statSync, writeFileSync, mkdirSync } from "node:fs"; import { createRequire } from "node:module"; import { extname } from "node:path"; import { fileURLToPath } from "node:url";
const R = fileURLToPath(new URL("../../", import.meta.url)), { chromium } = createRequire(R + "demo/package.json")("playwright");
/* The five views. home, page and wide are the same places css/rink.css and css/pond.css put skaters and stickers on. */
const VIEWS = {
  home: { W: 786, H: 1080, fov: 33, cam: [0, 1.6, 12.2], look3: [0, 2.12, 0], hz: .6 },
  page: { W: 786, H: 1300, fov: 36, cam: [0, 1.7, 12.6], look3: [0, 2.12, 0], hz: .58 },
  tile: { W: 420, H: 470, fov: 30, cam: [0, 1.6, 12.2], look3: [0, 1.7, 0], hz: .6 },
  wide: { W: 2428, H: 800, fov: 18.5, cam: [-3.9, 1.5, 16.5], look3: [-3.9, 1.66, 0], hz: .62 },
};
const T = { ".js": "text/javascript", ".html": "text/html" }, OUT = R + "app/public/img/", put = (f, u) => writeFileSync(OUT + f, Buffer.from(u.split(",")[1], "base64")), only = process.argv.slice(2);
mkdirSync(OUT + "ponds", { recursive: true });
const s = createServer((q, r) => { const u = q.url.split("?")[0], f = u.startsWith("/design/") ? R + u.slice(1) : R + "app/public" + u; if (!existsSync(f) || statSync(f).isDirectory()) return (r.statusCode = 404), r.end(); r.setHeader("content-type", T[extname(f)] || "application/octet-stream"); r.end(readFileSync(f)); }); await new Promise((d) => s.listen(0, "127.0.0.1", d));
const b = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal"] }), p = await b.newPage(); p.on("pageerror", (e) => console.log(e.message)); await p.goto(`http://127.0.0.1:${s.address().port}/design/themes/ponds.html`); await p.waitForFunction(() => document.title === "ready", null, { timeout: 15000 });
const all = await p.evaluate(() => THEME_NAMES);
for (const [i, t] of all.entries()) {
  if (only.length && !only.includes(t)) continue;
  const name = (k) => (t === "aurora" ? `pond/${k}.webp` : `ponds/${t}-${k}.webp`);
  for (const [k, v] of Object.entries(VIEWS)) put(name(k), await p.evaluate(([t, v]) => pondPic(t, v), [t, v]));
  put(name("head"), await p.evaluate(() => stripOf()));
  await p.evaluate((i) => smallOf(i, 5, 3, 320, 226), i);
}
if (!only.length) put("ponds/themes.webp", await p.evaluate(() => sheetOf()));
await Promise.race([b.close(), new Promise((d) => setTimeout(d, 1500))]); process.exit(0);
