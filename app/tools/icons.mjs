// Writes each app icon's install file, and the site's own copies of the default icon. The pictures themselves are 3-D renders
// (the owner's five, 2026-12-24), written into public/icons by design/appicons/icons.mjs. After changing one, in app/:
//   node tools/icons.mjs        then   npm run sw
// Each icon has <id>.webp (on the app's own pages), <id>-180.png (an iPhone's Home Screen), <id>-192.png and <id>-512.png (the
// install file's sizes), <id>-round.png (for phones that cut icons into a circle), and <id>.webmanifest (the install file,
// pointing at them). The default icon is also written under the site's own names (apple-touch-icon.png, icon-192.png,
// icon-512.png), which every page, the install file and the alerts already use. tests/icons.test.js checks that all of it is
// here and in step.
import { readdirSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const PUBLIC = fileURLToPath(new URL("../public/", import.meta.url));
/* The white skate (the owner, 2026-12-24). */
export const DEFAULT_ICON = "skate";
export const SIZES = [180, 192, 512];

export const iconIds = (pub = PUBLIC) =>
  readdirSync(join(pub, "icons"))
    .filter((f) => /^[a-z]+\.webp$/.test(f))
    .map((f) => f.slice(0, -5))
    .sort();

const pictures = (at, round) => [
  { src: `${at}-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
  { src: `${at}-512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
  { src: `/icons/${round}-round.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
];
/* An icon's own install file: the site's install file with only its pictures changed. */
export function manifestFor(id, pub = PUBLIC) {
  const base = JSON.parse(readFileSync(join(pub, "manifest.webmanifest"), "utf8"));
  return { ...base, icons: pictures(`/icons/${id}`, id) };
}
/* The site's own install file, pointing at the default icon under the site's own names. */
export const SITE_ICONS = pictures("/icon", DEFAULT_ICON);

const json = (v) => `${JSON.stringify(v, null, 2)}\n`;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const at = (...p) => join(PUBLIC, ...p), ids = iconIds();
  if (!ids.includes(DEFAULT_ICON)) throw new Error(`The default icon ${DEFAULT_ICON}.webp is missing.`);
  for (const id of ids) writeFileSync(at("icons", `${id}.webmanifest`), json(manifestFor(id)));
  writeFileSync(at("manifest.webmanifest"), json({ ...JSON.parse(readFileSync(at("manifest.webmanifest"), "utf8")), icons: SITE_ICONS }));
  copyFileSync(at("icons", `${DEFAULT_ICON}-180.png`), at("apple-touch-icon.png"));
  for (const n of [192, 512]) copyFileSync(at("icons", `${DEFAULT_ICON}-${n}.png`), at(`icon-${n}.png`));
  console.log(`${ids.length} icons; the site's own is ${DEFAULT_ICON}`);
}
