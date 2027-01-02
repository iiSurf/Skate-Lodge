// node design/icons3d/sheet.mjs <folder of icons.py's pictures> : puts them all in one picture, app/public/img/things.webp,
// each trimmed and made about the same size. The order here is the order of --at in css/frame.css.
// With a name after the folder (calendar), only that one, as its own picture: app/public/img/thing-calendar.webp.
// Afterwards, in app/: npm run sw
import { readFileSync, writeFileSync } from "node:fs"; import { createRequire } from "node:module"; import { fileURLToPath } from "node:url";
const R = fileURLToPath(new URL("../../", import.meta.url)), { chromium } = createRequire(R + "demo/package.json")("playwright");
const ONE = process.argv[3], NAMES = ONE ? [ONE] : "home ice map practice sessions messages passport skates warmup jumplab friends music coach programs journal club trophies pond shops explore wardrobe account learn skill privacy bake cool star bell heart".split(" "), FILE = { map: "rinkmap" }, CELL = 180, COLS = ONE ? 1 : 5;
const b = await chromium.launch({ channel: "chrome" }), p = await b.newPage();
const url = await p.evaluate(async ([pics, CELL, COLS]) => {
  const c = Object.assign(document.createElement("canvas"), { width: CELL * COLS, height: CELL * Math.ceil(pics.length / COLS) }), g = c.getContext("2d"); g.imageSmoothingQuality = "high";
  for (const [i, src] of pics.entries()) {
    const im = new Image(); im.src = src; await im.decode(); const W = im.width, H = im.height, t = Object.assign(document.createElement("canvas"), { width: W, height: H }), q = t.getContext("2d"); q.drawImage(im, 0, 0); const d = q.getImageData(0, 0, W, H).data;
    let x0 = W, y0 = H, x1 = 0, y1 = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 20) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, k = Math.min(CELL * .95 / Math.max(w, h), Math.sqrt(CELL * CELL * .7 / (w * h)));
    g.drawImage(t, x0, y0, w, h, (i % COLS) * CELL + (CELL - w * k) / 2, Math.floor(i / COLS) * CELL + (CELL - h * k) / 2, w * k, h * k);
  }
  return c.toDataURL("image/webp", .86);
}, [NAMES.map((n) => "data:image/png;base64," + readFileSync(`${process.argv[2]}/${FILE[n] || n}.png`).toString("base64")), CELL, COLS]);
writeFileSync(R + (ONE ? `app/public/img/thing-${ONE}.webp` : "app/public/img/things.webp"), Buffer.from(url.split(",")[1], "base64")); console.log(NAMES.map((n, i) => `${n} ${(i % COLS) * 25}% ${Math.floor(i / COLS) * 25}%`).join("\n"));
await Promise.race([b.close(), new Promise((d) => setTimeout(d, 1500))]); process.exit(0);
