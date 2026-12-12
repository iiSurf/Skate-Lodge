// Makes the app icon pictures and install files from the approved drawings in public/icons/*.svg (design/icons-2.html,
// approved 2026-12-03; built 2026-12-11, the owner: "yes"). Run it on a Mac with Google Chrome after changing an icon:
//   node tools/icons.mjs        then   npm run sw
// For each icon it writes <id>-180.png (an iPhone's Home Screen), <id>-192.png and <id>-512.png (the install file's
// sizes), and <id>.webmanifest (the install file, pointing at them). The default icon is also written under the site's
// own names (icon.svg, apple-touch-icon.png, icon-192.png, icon-512.png), which every page, the install file and the
// alerts already use. tests/icons.test.js checks that all of it is here and in step.
import { readdirSync, readFileSync, writeFileSync, copyFileSync, mkdtempSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

export const PUBLIC = fileURLToPath(new URL("../public/", import.meta.url));
/* The owner's pick, 2026-12-11: icon 7, the chimney smoke curling into the S, in Night ice. */
export const DEFAULT_ICON = "smoke-night";
export const SIZES = [180, 192, 512];

export const iconIds = (pub = PUBLIC) =>
  readdirSync(join(pub, "icons"))
    .filter((f) => /^[a-z]+(-[a-z]+)?\.svg$/.test(f))
    .map((f) => f.slice(0, -4))
    .sort();

/* An icon's own install file: the site's install file with only its pictures changed. */
export function manifestFor(id, pub = PUBLIC) {
  const base = JSON.parse(readFileSync(join(pub, "manifest.webmanifest"), "utf8"));
  return {
    ...base,
    icons: [
      { src: `/icons/${id}.svg`, sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: `/icons/${id}-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `/icons/${id}-512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}

/* The site's own install file, pointing at the default icon under the site's own names. */
export const SITE_ICONS = [
  { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
  { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
  { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
];

const json = (v) => `${JSON.stringify(v, null, 2)}\n`;

function render(chrome, svg, size, out, work) {
  const page = join(work, "icon.html");
  writeFileSync(
    page,
    `<!doctype html><html><head><style>html,body{margin:0;padding:0;overflow:hidden;background:#000}` +
      `img{display:block;width:${size}px;height:${size}px}</style></head>` +
      `<body><img src="${pathToFileURL(svg).href}"></body></html>`,
  );
  const r = spawnSync(chrome, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
    `--window-size=${size},${size}`, `--screenshot=${out}`, pathToFileURL(page).href], { encoding: "utf8" });
  if (r.status !== 0 || !existsSync(out)) throw new Error(`Chrome couldn't draw ${svg} at ${size}: ${r.stderr}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const chrome = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  if (!existsSync(chrome)) throw new Error("Google Chrome is needed to draw the icons (or set CHROME to its path).");
  const work = mkdtempSync(join(tmpdir(), "skate-lodge-icons-"));
  try {
    const ids = iconIds();
    if (!ids.includes(DEFAULT_ICON)) throw new Error(`The default icon ${DEFAULT_ICON}.svg is missing.`);
    for (const id of ids) {
      for (const size of SIZES) render(chrome, join(PUBLIC, "icons", `${id}.svg`), size, join(PUBLIC, "icons", `${id}-${size}.png`), work);
      writeFileSync(join(PUBLIC, "icons", `${id}.webmanifest`), json(manifestFor(id)));
      console.log(`drew ${id}`);
    }
    const site = JSON.parse(readFileSync(join(PUBLIC, "manifest.webmanifest"), "utf8"));
    writeFileSync(join(PUBLIC, "manifest.webmanifest"), json({ ...site, icons: SITE_ICONS }));
    copyFileSync(join(PUBLIC, "icons", `${DEFAULT_ICON}.svg`), join(PUBLIC, "icon.svg"));
    copyFileSync(join(PUBLIC, "icons", `${DEFAULT_ICON}-180.png`), join(PUBLIC, "apple-touch-icon.png"));
    copyFileSync(join(PUBLIC, "icons", `${DEFAULT_ICON}-192.png`), join(PUBLIC, "icon-192.png"));
    copyFileSync(join(PUBLIC, "icons", `${DEFAULT_ICON}-512.png`), join(PUBLIC, "icon-512.png"));
    console.log(`the site's own icon is ${DEFAULT_ICON}`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
