// Copies the app's poses into poses.json for Blender: node design/blender/poses.mjs
import fs from "node:fs";
const at = (p) => new URL(p, import.meta.url), P = /export const POSES = (\{[\s\S]*?\n\});/.exec(fs.readFileSync(at("../../app/public/js/skill/skater.js"), "utf8"))[1];
const code = fs.readFileSync(at("../../app/public/js/skill/poses.js"), "utf8").replace(/^import .*$/m, `const POSES = ${P};`).replace(/^export /gm, "");
fs.writeFileSync(at("poses.json"), JSON.stringify(new Function(`${code}\nconst o = {}; for (const k in BASE) o[k] = poseOf(k); return o;`)()));
