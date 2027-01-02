// Writes the list of files the phone keeps into public/sw.js (the owner, 2026-12-03: the bottom bar answers at once).
// Run it after changing anything in public/ or vercel.json:   npm run sw
// A stale list can't go out: tests/sw.test.js fails, and Vercel's build runs `node tools/sw-files.mjs --check`, which
// fails the deploy (the one before stays live).
//
// The list is every file the site publishes, except:
//   - 404.html: Vercel answers it as "404 Not Found", so a phone fetching it would give up on the whole new version;
//   - sw.js itself, hidden files, and licence or notice text files, which the app never asks for;
//   - the big libraries in ON_DEMAND (Jump Lab's body tracking, the 3D library, the 3D skater's shapes) and the ponds
//     of the fourteen themes that aren't Aurora and the pictures of buddies, trophies and stuffed animals, which the phone keeps
//     only the first time they're used;
//   - the app icons' PNG pictures in NOT_KEPT (public/icons, see tools/icons.mjs): over two megabytes that a phone asks for
//     only when Skate Lodge is added to its Home Screen, so they come from the site then. The small ones the pages show
//     (.webp), and the default icon's own copies (apple-touch-icon.png, icon-192.png) are kept: the alerts use icon-192.png;
//   - the skater's ready pictures (public/img/you), also in NOT_KEPT: js/skill/pictures.js keeps the ones a phone has shown, with those it drew.
// VERSION is made from the listed files' paths and contents and from vercel.json, because a kept page keeps the headers
// it was served with (the content security policy among them): a change to either reaches phones as a new version.
// LIBS_VERSION is made from the big libraries' paths and contents, so a library changed in place is fetched again, and an
// app change doesn't make phones fetch 23 MB again.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

export const PUBLIC = fileURLToPath(new URL("../public/", import.meta.url));
const ON_DEMAND = [/^vendor\/mediapipe-[^/]+\//, /^vendor\/three-[^/]+\//, /^models\//, /^img\/ponds\//, /^img\/buddies\//, /^img\/trophies\//, /^img\/toys\//];
const SKIP = [/^sw\.js$/, /^404\.html$/, /(^|\/)\./, /\.(txt|md|map)$/i];
const NOT_KEPT = [/^icons\/[^/]+\.png$/, /^icon-512\.png$/, /^img\/you\//];

function walk(dir, base = "") {
  const out = [];
  for (const d of readdirSync(join(dir, base), { withFileTypes: true })) {
    const rel = base ? `${base}/${d.name}` : d.name;
    if (d.isDirectory()) out.push(...walk(dir, rel));
    else if (d.isFile()) out.push(rel);
  }
  return out;
}

/* A file's address on the site: pages have clean addresses ("/practice"), and index.html is "/". */
const address = (f) => (f === "index.html" ? "/" : f.endsWith(".html") ? `/${f.slice(0, -5)}` : `/${f}`);

const digest = (pub, files, extra = []) => {
  const hash = createHash("sha256");
  for (const f of files) hash.update(`${f}\0`).update(readFileSync(join(pub, f))).update("\0");
  for (const x of extra) hash.update(x).update("\0");
  return hash.digest("hex").slice(0, 12);
};

/* A file's fingerprint (the first 16 letters of its SHA-256): the phone checks what it was sent against it. */
export const sumOf = (bytes) => createHash("sha256").update(bytes).digest("hex").slice(0, 16);

export function swList(pub = PUBLIC, config = join(pub, "../vercel.json")) {
  const files = walk(pub), copies = files.filter((f) => / \d+(\.[^/]*)?$/.test(f));
  /* iCloud keeps both versions of a file that changed twice at once, as "programs 2.js": such a copy would go out to everyone (2026-12-26). */
  if (copies.length) throw new Error(`A second copy of a file is in public/. Look at it, then delete it: ${copies.join(", ")}`);
  const all = files
    .filter((f) => !SKIP.some((r) => r.test(f)) && !NOT_KEPT.some((r) => r.test(f)))
    .sort();
  const onDemand = (f) => ON_DEMAND.some((r) => r.test(f));
  const libDirs = [...new Set(all.map((f) => ON_DEMAND.map((r) => f.match(r)?.[0]).find(Boolean)).filter(Boolean))].map((d) => `/${d}`).sort();
  const kept = all.filter((f) => !onDemand(f));
  return {
    version: digest(pub, kept, [readFileSync(config)]),
    libsVersion: digest(pub, all.filter(onDemand)),
    files: kept.map(address),
    libDirs,
    sums: Object.fromEntries(all.map((f) => [address(f), sumOf(readFileSync(join(pub, f)))])),
  };
}

const BEGIN = "// BEGIN FILES";
const END = "// END FILES";

export function listBlock(list) {
  return [
    `${BEGIN} (written by tools/sw-files.mjs: run \`npm run sw\` after changing anything in public/)`,
    `const VERSION = ${JSON.stringify(list.version)};`,
    `const LIBS_VERSION = ${JSON.stringify(list.libsVersion)};`,
    `const FILES = ${JSON.stringify(list.files, null, 2)};`,
    `const LIB_DIRS = ${JSON.stringify(list.libDirs)};`,
    `const SUMS = ${JSON.stringify(list.sums, null, 2)};`,
    END,
  ].join("\n");
}

/* The worker's text with its list replaced by this one. */
export function withList(sw, list) {
  const a = sw.indexOf(BEGIN);
  const b = sw.indexOf(END);
  if (a < 0 || b < a) throw new Error("sw.js has no list markers");
  return sw.slice(0, a) + listBlock(list) + sw.slice(b + END.length);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const file = join(PUBLIC, "sw.js");
  const list = swList();
  const now = readFileSync(file, "utf8");
  const next = withList(now, list);
  if (process.argv.includes("--check")) {
    /* Vercel's build: refuse to deploy a list that doesn't match the files being deployed. */
    if (next !== now) {
      console.error("sw.js: the list of kept files is out of date. Run `npm run sw` in app/ and commit sw.js.");
      process.exit(1);
    }
    console.log(`sw.js: list up to date (version ${list.version}).`);
  } else {
    writeFileSync(file, next);
    console.log(`sw.js: version ${list.version}, ${list.files.length} files kept, ${list.libDirs.length} libraries kept when first used (${list.libsVersion}).`);
  }
}
