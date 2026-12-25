/* node design/blender/look/look.mjs out.jpg cols width shot... : the app's skater, large (look.js). MODEL=file and
   SOFT=file try a shapes file or a soft.js that isn't in the app yet. */
import { createRequire } from "node:module"; import { readFileSync } from "node:fs"; import { serve } from "../../play/serve.mjs"; const { chromium } = createRequire(new URL("../../../demo/package.json", import.meta.url))("playwright");
const [out, cols, w, ...shots] = process.argv.slice(2), s = await serve(), b = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal"] }), p = await b.newPage({ viewport: { width: cols * (+w + 10) + 10, height: 900 }, deviceScaleFactor: 1.5 });
p.on("pageerror", (e) => console.log("ERR", e.message)); p.on("console", (m) => m.type() === "error" && console.log(m.text()));
for (const [env, path, type] of [["MODEL", "/models/skater-1.bin", "application/octet-stream"], ["SOFT", "/js/skill/soft.js", "text/javascript"], ["LOOKS", "/js/skill/looks.js", "text/javascript"], ["HEADS", "/js/skill/heads.js", "text/javascript"], ["LAP", "/js/home/lap.js", "text/javascript"]]) if (process.env[env]) await p.route(`**${path}`, (r) => r.fulfill({ body: readFileSync(process.env[env]), contentType: type }));
if (process.env.LOOKDIR) await p.route("**/models/looks/*.bin", (r) => r.fulfill({ body: readFileSync(process.env.LOOKDIR + "/" + r.request().url().split("/").pop()), contentType: "application/octet-stream" }));
await p.goto(`${s.at}/design/blender/look/look.html`); await p.waitForFunction(() => document.title === "loaded", null, { timeout: 20000 });
await p.evaluate(([a, o]) => window.go(a, o), [shots, { cols: +cols, w: +w }]); await p.screenshot({ path: out, fullPage: true, type: out.endsWith("png") ? "png" : "jpeg", ...(out.endsWith("png") ? {} : { quality: 90 }) });
await Promise.race([b.close(), new Promise((d) => setTimeout(d, 1500))]); process.exit(0);
