// The local server: serves public/ with the same security headers as vercel.json, and runs the functions in api/.
// It listens on this computer only (127.0.0.1). Without Supabase settings the functions use the local store in .data/.
// Settings (keys, secrets) come only from Doppler, never from a file: `doppler run --config dev -- node tools/dev.mjs`.
// The dev config holds the TESTING project's values, never the real one's, and this server refuses the production config.
//   node tools/dev.mjs                                   no settings: made-up data from the local store
//   doppler run --config dev -- node tools/dev.mjs       the testing project, http://127.0.0.1:8787
//   node tools/dev.mjs 9000                              another port
//   node tools/dev.mjs --clips                           also serves ../clips at /__clips/ and a demo-data page at /__demo/, so a
//                                                        browser test can hand Jump Lab a clip and made-up history.
//                                                        This computer only (127.0.0.1); clips are never in public/ or Git.
import { createServer } from "node:http";
import { readFileSync, readdirSync, existsSync, statSync, createReadStream } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join, normalize, extname, dirname, sep } from "node:path";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const pub = join(root, "public");
const port = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) || 8787);

/* No settings files (the owner's rule, 2026-11-22): secrets come from Doppler. A stray .env file is refused rather than read,
   so a key never sits in a file next to the code. The production config is refused too: this server is for testing.
   DOPPLER_CONFIG and DOPPLER_ENVIRONMENT are the names Doppler gives its own settings (from memory; checked on first run). */
const stray = readdirSync(root).filter((f) => /^\.env/.test(f));
if (stray.length) {
  console.error(`Remove ${stray.join(", ")} from app/: settings come from Doppler (doppler run --config dev -- node tools/dev.mjs).`);
  process.exit(1);
}
if (/^prd/.test(process.env.DOPPLER_CONFIG || "") || process.env.DOPPLER_ENVIRONMENT === "prd") {
  console.error("This is the production config. The local server only runs with the dev config (the testing project).");
  process.exit(1);
}

/* Only this server turns on the made-up local accounts for coach clips (server/clips.js): any other host without
   Supabase settings has no clip store at all (security review, 2026-12-13). */
if (!process.env.SUPABASE_URL) process.env.SKATE_LODGE_LOCAL = "1";

const vercel = JSON.parse(readFileSync(join(root, "vercel.json"), "utf8"));
/* The same headers as production, minus the two that only make sense over https. */
const headersFor = (path) => vercel.headers.filter((r) => new RegExp(`^${r.source}$`).test(path)).flatMap((r) => r.headers) // a later rule wins, as on Vercel
  .filter((h) => h.key !== "Strict-Transport-Security")
  .map((h) => (h.key === "Content-Security-Policy" ? { ...h, value: h.value.replace(/;\s*upgrade-insecure-requests/, "") } : h));

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".txt": "text/plain; charset=utf-8", ".ics": "text/calendar", ".wasm": "application/wasm" };

const CLIPS = process.argv.includes("--clips") ? normalize(join(root, "..", "clips")) + "/" : null;

createServer(async (req, res) => {
  /* A malformed address ("/%") threw here, outside any try, and the unhandled error stopped the whole server (bug hunt,
     2026-12-04). */
  let path;
  try {
    path = decodeURIComponent(new URL(req.url, "http://local").pathname);
  } catch {
    res.statusCode = 400;
    return res.end("Bad address");
  }
  for (const h of headersFor(path)) res.setHeader(h.key, h.value);
  res.setHeader("Cache-Control", "no-store");
  if (CLIPS && path.startsWith("/__demo/")) {
    /* Made-up demo data for trying the app on this computer (tools/demo/). Never in public/, so never on the live site. */
    const demo = { "/__demo/": "seed.html", "/__demo/seed.js": "seed.js", "/__demo/menu": "menu.html", "/__demo/menu.js": "menu.js", "/__demo/cards": "cards.html", "/__demo/cards.js": "cards.js", "/__demo/map": "map.html", "/__demo/map.js": "map.js" }[path];
    if (!demo) return notFound(res);
    res.setHeader("Content-Type", TYPES[extname(demo)]);
    return createReadStream(join(root, "tools", "demo", demo)).pipe(res);
  }
  if (CLIPS && path.startsWith("/__clips/")) {
    const clip = normalize(join(CLIPS, path.slice("/__clips/".length)));
    if (!clip.startsWith(CLIPS) || !existsSync(clip) || !statSync(clip).isFile()) return notFound(res);
    res.setHeader("Content-Type", "application/octet-stream");
    return createReadStream(clip).pipe(res);
  }
  const api = /^\/api\/([a-z-]+)$/.exec(path);
  if (api) {
    const file = join(root, "api", api[1] + ".js");
    if (!existsSync(file)) return notFound(res);
    try {
      const mod = await import(pathToFileURL(file).href);
      return await mod.default(req, res);
    } catch (err) {
      console.error(err);
      res.statusCode = 500;
      return res.end("Server error");
    }
  }
  let file = normalize(join(pub, path));
  /* The folder itself or inside it: a bare prefix check let "/..%2fpublic-other/x" through to a sibling folder (sweep, 2026-12-13). */
  if (file !== pub && !file.startsWith(pub + sep)) return notFound(res);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  else if (!extname(file) && existsSync(file + ".html")) file += ".html";
  if (!existsSync(file) || !statSync(file).isFile()) return notFound(res);
  res.setHeader("Content-Type", TYPES[extname(file)] || "application/octet-stream");
  /* As on Vercel: the browser asks again every time, so an old file is never mixed with a new one after an edit. */
  res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
  createReadStream(file).pipe(res);
}).listen(port, "127.0.0.1", () => console.log(`Skate Lodge on http://127.0.0.1:${port} (store: ${process.env.SUPABASE_URL ? "Supabase" : "local file"})`));

function notFound(res) {
  res.statusCode = 404;
  /* The page the site shows for an address that isn't there, as on Vercel. */
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  createReadStream(join(pub, "404.html")).pipe(res);
}
