/* Still pictures of your own skater, in what they wear, doing a skill: Home's night rink and every skill's tile (the new
   look, the owner, 2026-12-23, design/new-look-mix-home.jpg). Each is drawn once by the app's own 3-D skater and kept on
   this device, so the page opens with it next time and the 3-D library isn't even fetched. A change of clothes draws them
   again and drops the old ones. Nothing is sent anywhere. */

import { CARDS } from "./cards.js";
import { localWorn, knowsWorn, myOutfit } from "./outfit.js";

export const STORE = "skater-pictures-v1"; // not "skate-lodge-...": a new version of the app's files keeps them (sw.js)
const DRAWN = 1; // one more whenever a picture is drawn differently, so the kept ones are drawn again

/* The moment that shows a skill best, where it isn't the usual one, and the side it's seen from. */
const H = Math.PI / 2;
const STILL = {
  "basic-6.fwd-spiral": [0.55, H * 0.8],
  "pre-free-skate.one-foot-upright-spin": [0.6, 0.5],
  "basic-4.fwd-crossovers": [0.45, H * 0.6],
  "basic-5.fo-three-turn": [0.3, 0.7],
  "pre-free-skate.waltz-jump": [0.5, 0.5],
};
/* Where to look on a card: a jump in the air, a spin once it's spinning, anything else a little past the middle. */
export function stillOf(id) {
  const c = CARDS[id];
  if (!c) return null;
  if (STILL[id]) return STILL[id];
  if (c.turns === "jump") {
    const up = c.steps.findIndex((s) => /air/i.test(s[1])), from = c.steps[up]?.[0], to = c.steps[up + 1]?.[0];
    return [up < 0 ? (c.turnFrom || 0.3) + 0.15 : (from + (to ?? 1)) / 2, 0.5];
  }
  return [c.turns === "spin" ? 0.6 : 0.55, 0.75];
}
/* The big ones: Home's night rink, and the round button's face. */
const SCENES = {
  "night-spiral": { card: "basic-6.fwd-spiral", t: 0.55, ry: H * 0.8, light: "night", max: 800 },
  "night-land": { card: "pre-free-skate.waltz-jump", t: 0.95, ry: H * 1.2, light: "night", max: 800 },
  "night-cheer": { cheer: true, ry: 0.15, light: "night", max: 900 },
  land: { card: "pre-free-skate.waltz-jump", t: 0.95, ry: H * 1.2, max: 500 },
  sit: { card: "free-skate-4.sit-spin", t: 0.55, ry: H * 0.7, max: 420 },
};
export const sceneOf = (id) => {
  if (SCENES[id]) return SCENES[id];
  const s = stillOf(id);
  return s ? { card: id, t: s[0], ry: s[1], max: 360 } : { pose: "glideL", ry: H * 0.75, max: 360 };
};

/* A short name for what the skater wears, so a picture is only ever used for the clothes it was drawn in. */
export function wornName(outfit) {
  let h = 5381;
  for (const c of JSON.stringify(Object.entries(outfit || {}).sort())) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return h.toString(36);
}
const keyOf = (id, outfit) => `/skater-pictures/${wornName(outfit)}/${encodeURIComponent(id)}-${DRAWN}`;

const urls = new Map(); // key -> object URL, for this page
const open = async () => {
  try {
    return await caches.open(STORE);
  } catch {
    return null; // a private window: drawn again on each page
  }
};
async function kept(id, outfit) {
  const key = keyOf(id, outfit);
  if (urls.has(key)) return urls.get(key);
  const r = await (await open())?.match(key).catch(() => null);
  if (!r) return null;
  const url = URL.createObjectURL(await r.blob());
  urls.set(key, url);
  return url;
}
async function keep(id, outfit, blob) {
  const key = keyOf(id, outfit), url = URL.createObjectURL(blob);
  urls.set(key, url);
  const store = await open();
  await store?.put(key, new Response(blob, { headers: { "content-type": blob.type } })).catch(() => {});
  return url;
}
/* Other clothes' pictures go once this skater's are being drawn. */
let swept = null;
async function sweep(outfit) {
  const mine = `/skater-pictures/${wornName(outfit)}/`;
  if (swept === mine) return;
  swept = mine;
  const store = await open();
  for (const r of (await store?.keys().catch(() => [])) || []) if (!new URL(r.url).pathname.startsWith(mine)) await store.delete(r);
}

/* list: [{ img, id }]. Each <img> gets its picture and the class "is-in": the kept ones at once, the rest one after another
   as they're drawn. An <img> given another id meanwhile keeps the later one. */
let line = Promise.resolve();
export async function picturesFor(list, outfit) {
  const left = [];
  await Promise.all(list.map(async ({ img, id }) => {
    const key = keyOf(id, outfit);
    img.dataset.pic = key;
    const url = await kept(id, outfit);
    if (img.dataset.pic !== key) return;
    if (url) show(img, url);
    else left.push({ img, id, key });
  }));
  if (!left.length) return;
  const work = line.then(async () => {
    const { drawer } = await import("./booth.js");
    const booth = await drawer();
    sweep(outfit).catch(() => {});
    for (const { img, id, key } of left) {
      if (img.dataset.pic !== key) continue;
      const url = urls.get(key) || (await keep(id, outfit, await booth.take(sceneOf(id), outfit)));
      if (img.dataset.pic === key) show(img, url);
    }
    booth.rest();
  });
  line = work.catch(() => {});
  return line;
}
/* The same, in what you wear by this device. A new phone opened on Practice before Home hasn't heard yet: it asks the
   account once, and draws them again if that's something else. */
let asked = null;
export async function yourPictures(list) {
  const worn = localWorn(), drawn = picturesFor(list, worn).catch(() => {});
  if (knowsWorn()) return drawn;
  asked ??= import("../account/auto.js").then((m) => myOutfit(m.gameCall)).catch(() => null);
  const now = (await asked)?.worn;
  return now && wornName(now) !== wornName(worn) ? picturesFor(list, now).catch(() => {}) : drawn;
}
function show(img, url) {
  img.src = url;
  img.classList.add("is-in");
}

/* Every picture off this device: signing out and clearing it (account/clear.js). */
export const dropPictures = async () => globalThis.caches?.delete?.(STORE);
