/* node design/blender/look/welcome.mjs <folder>: the welcome page's two skaters (app/public/img/welcome-*.webp), drawn by the
   app itself on a clear background, each in the place the one before it had. */
import { createRequire } from "node:module"; import { writeFileSync, readFileSync } from "node:fs"; import { serve } from "../../play/serve.mjs";
const { chromium } = createRequire(new URL("../../../demo/package.json", import.meta.url))("playwright");
const s = await serve(), b = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal"] }), p = await b.newPage();
p.on("pageerror", (e) => console.log("ERR", e.message));
await p.goto(`${s.at}/design/blender/look/look.html`);
const UW = { toque: "#7b4fc8", gloves: "#f2b83c" };
for (const [name, w, h, [x, y, bw, bh], o, wears] of [
  ["spiral", 620, 560, [92, 122, 434, 412], { card: "basic-6.fwd-spiral", t: 0.55, ry: 1.02 }, { set: "signature" }],
  ["stroke", 460, 560, [88, 30, 220, 506], { card: "basic-4.fwd-crossovers", t: 0.1, ry: Math.PI / 2 }, { set: "six-minute" }],
]) {
  const url = await p.evaluate(async ([w, h, box, o, wears, extra]) => {
    const { drawer } = await import("/js/skill/booth.js"), { DEFAULT } = await import("/js/skill/outfit.js"), { poseOf } = await import("/js/skill/poses.js");
    const pic = await createImageBitmap(await (await drawer()).take({ ...(extra || o), max: 1000 }, { ...DEFAULT, ...wears })), c = document.createElement("canvas"), k = Math.min(box[2] / pic.width, box[3] / pic.height);
    c.width = w; c.height = h;
    const g = c.getContext("2d"); g.imageSmoothingQuality = "high";
    g.drawImage(pic, box[0] + (box[2] - pic.width * k) / 2, box[1] + box[3] - pic.height * k, pic.width * k, pic.height * k);
    return c.toDataURL("image/webp", 0.88);
  }, [w, h, [x, y, bw, bh], o, { ...UW, ...wears }, name === "stroke" ? { pose: { from: "stand", torso: [0.16, 0.1], head: [-0.1, 0.1], lua: [0.62, 0, 0.35], lfa: [-0.35], rua: [0.75, 0, -0.45], rfa: [-0.35], lth: [-0.42, 0, 0.04], lshn: [0.62], lft: [-0.2], rth: [0.62, 0, -0.1], rshn: [0.42], rft: [0.25] }, ry: 0.82 } : null]);
  writeFileSync(`${process.argv[2]}/welcome-${name}.webp`, Buffer.from(url.split(",")[1], "base64"));
}
await Promise.race([b.close(), new Promise((d) => setTimeout(d, 1500))]); process.exit(0);
