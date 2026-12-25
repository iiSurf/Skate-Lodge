// node trim.mjs <folder of sculptures.py's pictures>: the same crop for each (taller for a whole block), as small WebP pictures in art/
import { readFileSync, writeFileSync, readdirSync } from "node:fs"; import { createRequire } from "node:module";
const { chromium } = createRequire(new URL("../../demo/package.json", import.meta.url))("playwright"), dir = process.argv[2];
const b = await chromium.launch({ channel: "chrome" }), p = await b.newPage();
for (const f of readdirSync(dir).filter((f) => /^(swan|bear|orca|lodge|skate|flake)[-a-z0-9]*\.png$/.test(f))) {
  const url = await p.evaluate(async ([src, top]) => { const im = new Image(); im.src = src; await im.decode(); const k = im.width / 1000, c = Object.assign(document.createElement("canvas"), { width: 740 * k, height: (895 - top) * k }); c.getContext("2d").drawImage(im, -130 * k, -top * k); return c.toDataURL("image/webp", 0.88); }, ["data:image/png;base64," + readFileSync(`${dir}/${f}`).toString("base64"), /-100/.test(f) ? 145 : 205]);
  writeFileSync(new URL("./art/" + f.replace(".png", ".webp"), import.meta.url), Buffer.from(url.split(",")[1], "base64"));
}
await Promise.race([b.close(), new Promise((d) => setTimeout(d, 1500))]); process.exit(0);
