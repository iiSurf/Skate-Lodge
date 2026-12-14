// Makes demo/skate-lodge-demo.mp4 from nothing: films the app (record.mjs), then draws and joins the video (render.mjs).
//   cd demo && npm install && npm run video
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
for (const step of ["record.mjs", "render.mjs"]) execFileSync(process.execPath, [step], { cwd: here, stdio: "inherit" });
