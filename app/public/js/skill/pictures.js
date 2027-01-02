/* Still pictures of your own skater, in what they wear, doing a skill: Home's night rink and every skill's tile (the new
   look, the owner, 2026-12-23, design/new-look-mix-home.jpg). Each is drawn once by the app's own 3-D skater and kept on
   this device, so the page opens with it next time and the 3-D library isn't even fetched. A change of clothes draws them
   again and drops the old ones. Nothing is sent anywhere. */

import { DEFAULT, localWorn, knowsWorn, myOutfit } from "./outfit.js";
import { READY, START } from "./ready.js";
import { keptFace, keepFace } from "../frame/face.js";

export const STORE = "skater-pictures-v1"; // not "skate-lodge-...": a new version of the app's files keeps them (sw.js)
const DRAWN = 6; // one more whenever a picture is drawn differently, so the kept ones are drawn again
export const MOVING = 2; // the same for the moving ones (moving.js), whose names have a ~

/* How many ways friends stand out on the ice: "out-0" on (scenes.js, which is only fetched when a picture has to be drawn). */
export const OUTS = 5;
const toDraw = () => Promise.all([import("./booth.js"), import("./scenes.js")]);

/* A short name for what the skater wears, so a picture is only ever used for the clothes it was drawn in. */
export function wornName(outfit) {
  let h = 5381;
  /* How they stand picks a picture and changes none, so it isn't part of the name. */
  const { stand, ...look } = outfit?.look || {}, { toy, ...clothes } = outfit || {}; // nor is what they hold (heldIn)
  const worn = { ...clothes, look: Object.keys(look).length ? look : undefined };
  for (const c of JSON.stringify(Object.entries(worn).filter(([, v]) => v !== undefined).sort())) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return h.toString(36);
}
/* A stuffed animal is only held standing on the pond or the rink, so only those pictures are drawn again for another. */
const heldIn = (id, outfit) => (outfit?.toy && /^(pond|rink)-/.test(id) ? `+${outfit.toy}` : "");
const keyOf = (id, outfit) => `/skater-pictures/${wornName(outfit)}/${encodeURIComponent(id)}${heldIn(id, outfit)}-${DRAWN}`;

/* A picture drawn beforehand (ready.js), or null: its name has the clothes and DRAWN in it, so it never stands in for another. */
export function readyAt(id, outfit) {
  if (heldIn(id, outfit)) return null;
  const worn = wornName(outfit), there = worn === wornName(DEFAULT) ? READY.includes(id) : START.some(([x, o]) => x === id && wornName(o) === worn);
  return there ? `/img/you/${worn}-${id}-${DRAWN}.webp` : null;
}
async function ready(id, outfit) {
  const at = readyAt(id, outfit), r = at && (await fetch(at).catch(() => null));
  return r?.ok && /^image\/webp/.test(r.headers.get("content-type") || "") ? r.blob().catch(() => null) : null;
}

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
  const store = blob.plain ? null : await open();
  await store?.put(key, new Response(blob, { headers: { "content-type": blob.type } })).catch(() => {});
  return url;
}
/* Other clothes' pictures go once this skater's are being drawn, and so do the ones drawn the old way. */
export const outOfDate = (at) => !at.endsWith(`-${at.includes("~") ? MOVING : DRAWN}`);
let swept = null;
async function sweep(outfit) {
  const mine = `/skater-pictures/${wornName(outfit)}/`;
  if (swept === mine) return;
  swept = mine;
  const store = await open();
  for (const r of (await store?.keys().catch(() => [])) || []) {
    const at = new URL(r.url).pathname;
    if (at.startsWith("/skater-pictures/") && (!at.startsWith(mine) || outOfDate(at))) await store.delete(r);
  }
}

/* Skaters in other clothes than yours now: friends, each in theirs, and you in the sets on the level road. list: [{ img, id,
   outfit }]. They're kept on their own shelf, by what's worn and never by whose it is, and one nobody on the page wears
   any more goes. */
export async function picturesIn(shelf, list) {
  const at = `/skater-pictures-${shelf}/`, store = await open(), left = [], keys = new Set();
  await Promise.all(list.map(async (x) => {
    const key = `${at}${wornName(x.outfit)}/${encodeURIComponent(x.id)}${heldIn(x.id, x.outfit)}-${DRAWN}`;
    keys.add(key);
    x.img.dataset.pic = key;
    if (!urls.has(key)) {
      const r = await store?.match(key).catch(() => null);
      if (r) urls.set(key, URL.createObjectURL(await r.blob()));
    }
    if (x.img.dataset.pic !== key) return;
    if (!urls.has(key)) {
      const blob = await ready(x.id, x.outfit);
      if (blob) {
        urls.set(key, URL.createObjectURL(blob));
        await store?.put(key, new Response(blob, { headers: { "content-type": blob.type } })).catch(() => {});
      }
    }
    if (x.img.dataset.pic !== key) return;
    if (urls.has(key)) show(x.img, urls.get(key));
    else left.push({ ...x, key });
  }));
  for (const r of (await store?.keys().catch(() => [])) || []) {
    const was = new URL(r.url).pathname;
    if (was.startsWith(at) && !keys.has(was)) await store.delete(r);
  }
  if (!left.length) return;
  const work = line.then(async () => {
    const [{ drawer }, { sceneOf }] = await toDraw(), booth = await drawer();
    for (const { img, id, outfit, key } of left) {
      if (img.dataset.pic !== key) continue;
      if (!urls.has(key)) {
        const blob = await booth.take(sceneOf(id), outfit);
        urls.set(key, URL.createObjectURL(blob));
        if (!blob.plain) await store?.put(key, new Response(blob, { headers: { "content-type": blob.type } })).catch(() => {});
      }
      if (img.dataset.pic === key) show(img, urls.get(key));
    }
    booth.rest();
  });
  line = work.catch(() => {});
  return line;
}

/* list: [{ img, id }]. Each <img> gets its picture and the class "is-in": the kept ones at once, the rest one after another
   as they're drawn. An <img> given another id meanwhile keeps the later one. */
let line = Promise.resolve();
/* Work that shares the one drawing surface, after what's being drawn already (moving.js). */
export const inLine = (work) => {
  const mine = line.then(work);
  line = mine.catch(() => {});
  return mine;
};
export { open as openStore };
export async function picturesFor(list, outfit) {
  const left = [];
  await Promise.all(list.map(async ({ img, id }) => {
    const key = keyOf(id, outfit);
    img.dataset.pic = key;
    let url = await kept(id, outfit);
    if (!url) {
      const blob = await ready(id, outfit);
      if (blob) {
        url = urls.get(key) || (await keep(id, outfit, blob));
        sweep(outfit).catch(() => {});
      }
    }
    if (img.dataset.pic !== key) return;
    if (url) show(img, url);
    else left.push({ img, id, key });
  }));
  if (!left.length) return;
  const work = line.then(async () => {
    const [{ drawer }, { sceneOf }] = await toDraw(), booth = await drawer();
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
const askWorn = () => (asked ??= import("../account/auto.js").then((m) => myOutfit(m.gameCall)).catch(() => null));
/* What to draw you in: known here at once, or asked for first on a device that hasn't heard (moving.js's callers). */
export const wornNow = async () => (knowsWorn() ? localWorn() : (await askWorn())?.worn || localWorn());
export async function yourPictures(list) {
  const worn = localWorn(), drawn = picturesFor(list, worn).catch(() => {});
  if (knowsWorn()) return drawn;
  const now = (await askWorn())?.worn;
  return now && wornName(now) !== wornName(worn) ? picturesFor(list, now).catch(() => {}) : drawn;
}
/* One picture of you, ready for a canvas (celebrate/celebrate.js). */
export async function stillOfYou(id) {
  const img = new Image();
  await yourPictures([{ img, id }]);
  await img.decode();
  return img;
}
const dataOf = (blob) => new Promise((done, no) => {
  const f = new FileReader();
  f.onload = () => done(f.result);
  f.onerror = () => no(f.error);
  f.readAsDataURL(blob);
});
/* The face on the round button at the top of every page, drawn once for these clothes (frame/face.js keeps it). */
export async function drawFace(outfit) {
  if (keptFace()) return;
  /* In the same line as the pictures: they share one drawing surface, and each gives it back when it's done. */
  const work = line.then(async () => {
    if (keptFace()) return;
    const blob = await ready("face", outfit);
    if (blob) keepFace(await dataOf(blob));
    else {
      const { drawer } = await import("./booth.js"), booth = await drawer();
      keepFace(await booth.face(outfit));
      booth.rest();
    }
    window.dispatchEvent(new Event("skatelodge:face"));
  });
  line = work.catch(() => {});
  return work;
}
/* The same face in an <img> of a page's own. */
export async function yourFace(img) {
  if (!knowsWorn()) await askWorn();
  await drawFace(localWorn()).catch(() => {});
  const f = keptFace();
  if (f) show(img, f);
}
function show(img, url) {
  img.src = url;
  img.classList.add("is-in");
}

/* Everyone else's skaters, off this device: nobody is signed in (account.js). Your own stay, as your clothes do: they're the
   shelves named here, so a new kind of picture of someone else goes too without being named (the separate review, 2026-12-24). The small faces
   (pond/faces.js) don't say whose they are, so all of them go. */
export async function dropOthers() {
  const store = globalThis.caches && (await open());
  for (const r of (await store?.keys().catch(() => [])) || []) if (/^\/skater-(faces\/|pictures-(?!(sets|sets-one|start)\/))/.test(new URL(r.url).pathname)) await store.delete(r);
}

