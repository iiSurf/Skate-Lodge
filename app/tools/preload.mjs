// Writes each page's <link rel="modulepreload"> lines: every module its own scripts import, however deep (the owner's
// iPhone simulator check, 2026-12-13: a slow first paint and a lost tap). Without them the browser finds a page's modules
// one level at a time (a page imports a file that imports another...), up to 5 round trips one after the other before the
// page's buttons work; with them it asks for them all at once.
// Run by `npm run sw` (before the service worker's list, which includes the pages). `--check` only checks, for Vercel's
// build and the tests: a page whose lines are out of date fails the deploy.
// Only static imports are listed (`import ... from "./x.js"`, `export ... from`); a module loaded later with import()
// stays out, so a page doesn't fetch what it might never use.
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, posix } from "node:path";
import { fileURLToPath } from "node:url";

export const PUBLIC = fileURLToPath(new URL("../public/", import.meta.url));

/* Comments out first, so an example in a comment is never read as an import. */
const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
const IMPORT = /(?:^|[;\n}])\s*(?:import|export)\s+(?:[^"'`();]*?\s+from\s*)?["']([^"']+)["']/g;

/* The modules one file imports, as site paths ("/js/x.js"). */
export function importsOf(path, pub = PUBLIC) {
  const src = code(readFileSync(join(pub, path), "utf8"));
  const out = [];
  for (const m of src.matchAll(IMPORT)) {
    const spec = m[1];
    if (!spec.startsWith("./") && !spec.startsWith("../") && !spec.startsWith("/")) continue;
    const to = spec.startsWith("/") ? spec : posix.join(posix.dirname(path), spec);
    if (!existsSync(join(pub, to))) throw new Error(`${path} imports ${spec}, which isn't in public/`);
    out.push(to);
  }
  return out;
}

/* Every module a page's own module scripts need, nearest first, without the scripts themselves. */
export function preloadsOf(html, pub = PUBLIC) {
  const roots = [...html.matchAll(/<script type="module" src="([^"]+)"/g)].map((m) => m[1]);
  const seen = new Set(roots);
  const order = [];
  let level = roots;
  while (level.length) {
    const next = [];
    for (const f of level) {
      for (const d of importsOf(f, pub)) {
        if (seen.has(d)) continue;
        seen.add(d);
        order.push(d);
        next.push(d);
      }
    }
    level = next;
  }
  return order;
}

const LINE = /^[ \t]*<link rel="modulepreload" href="[^"]+">\n/gm;

/* The page with its modulepreload lines replaced: after its last stylesheet, so the styles the first paint waits for are
   asked for first, or else after its last module script. */
export function withPreloads(html, pub = PUBLIC) {
  const want = preloadsOf(html, pub);
  const rest = html.replace(LINE, "");
  const block = want.map((p) => `  <link rel="modulepreload" href="${p}">\n`).join("");
  if (!want.length) return rest;
  const after = [...rest.matchAll(/^[ \t]*<link rel="stylesheet" href="[^"]+">\n/gm)];
  const scripts = [...rest.matchAll(/^[ \t]*<script type="module" src="[^"]+"><\/script>\n/gm)];
  const last = (after.length ? after : scripts).at(-1);
  if (!last) return rest;
  const at = last.index + last[0].length;
  return rest.slice(0, at) + block + rest.slice(at);
}

export const pages = (pub = PUBLIC) => readdirSync(pub).filter((f) => f.endsWith(".html")).sort();

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes("--check");
  const stale = [];
  for (const f of pages()) {
    const html = readFileSync(join(PUBLIC, f), "utf8");
    const next = withPreloads(html);
    if (next === html) continue;
    if (check) stale.push(f);
    else writeFileSync(join(PUBLIC, f), next);
  }
  if (check && stale.length) {
    console.error(`Module preloads out of date in ${stale.join(", ")}: run \`npm run sw\` in app/.`);
    process.exit(1);
  }
  if (!check) console.log("Module preloads written.");
}
