/* Still pictures of your own skater, in what they wear, doing a skill: Home's night rink and every skill's tile (the new
   look, the owner, 2026-12-23, design/new-look-mix-home.jpg). Each is drawn once by the app's own 3-D skater and kept on
   this device, so the page opens with it next time and the 3-D library isn't even fetched. A change of clothes draws them
   again and drops the old ones. Nothing is sent anywhere. */

import { CARDS } from "./cards.js";
import { localWorn, knowsWorn, myOutfit } from "./outfit.js";
import { moveScene } from "./moves.js";
import { keptFace, keepFace } from "../frame/face.js";
import { STAND } from "./heads.js";
import { COVERS } from "./covers.js";

export const STORE = "skater-pictures-v1"; // not "skate-lodge-...": a new version of the app's files keeps them (sw.js)
const DRAWN = 6; // one more whenever a picture is drawn differently, so the kept ones are drawn again
export const MOVING = 2; // the same for the moving ones (moving.js), whose names have a ~

/* The moment that shows a skill best, where it isn't the usual one, and the side it's seen from. */
const H = Math.PI / 2;
const STILL = {
  "basic-6.fwd-spiral": [0.55, H * 0.8],
  "pre-free-skate.one-foot-upright-spin": [0.6, 0.5],
  "basic-4.fwd-crossovers": [0.45, H * 0.6],
  "basic-5.fo-three-turn": [0.3, 0.7],
  "pre-free-skate.waltz-jump": [0.5, 0.5],
  /* Every full turn looks the same in the air, so each of these shows what sets it apart: the swing, the pick, the edge. */
  "free-skate-2.salchow": [0.47, 0.95],
  "free-skate-1.toe-loop": [0.21, H * 0.72],
  "free-skate-4.flip": [0.24, H * 0.95],
  "free-skate-5.lutz": [0.12, -H * 0.85],
  "free-skate-6.beginning-axel": [0.41, 0.7],
};
/* Where to look on a card: a jump in the air, a spin once it's spinning, anything else a little past the middle. */
export function stillOf(id) {
  const c = CARDS[id];
  if (!c) return null;
  if (STILL[id] || c.still) return STILL[id] || c.still;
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
  /* Standing on the profile's picture, showing a set, and a layback for a program's cover (design/new-look-rest-*.jpg). */
  "night-stand": { pose: "glideL", ry: 0.35, light: "night", max: 900 },
  front: { pose: "glideL", ry: 0.35, max: 420 },
  "night-layback": { pose: "layback", ry: H * 0.7, light: "night", max: 700 },
  "night-stroke": { card: "basic-3.fwd-stroking", t: 0.55, ry: H * 0.9, light: "night", max: 700 },
};
/* Friends out on the ice, each doing something else: at night for the ones who are on, by day for the rest. */
const OUT = [{ pose: "layback", ry: H * 0.7 }, { card: "pre-free-skate.waltz-jump", t: 0.5, ry: 0.5 }, { pose: "glideL", ry: 0.3 }, { pose: "glideL", ry: -0.5 }, { card: "basic-6.fwd-spiral", t: 0.55, ry: H * 0.8 }];
for (const [i, o] of OUT.entries()) (SCENES[`out-${i}`] = { ...o, light: "night", max: 520 }), (SCENES[`tile-${i}`] = { ...o, max: 340 });
export const OUTS = OUT.length;
const MOVES = {
  spiral: { card: "basic-6.fwd-spiral", t: 0.55, ry: 1.25 }, "waltz-jump": { card: "pre-free-skate.waltz-jump", t: 0.5, ry: 0.5 }, "layback-spin": { pose: "layback", ry: 1.1 }, "sit-spin": { card: "free-skate-4.sit-spin", t: 0.55, ry: 1.2 },
  "camel-spin": { card: "free-skate-5.camel-spin", t: 0.55, ry: 1.4 }, "loop-jump": { card: "free-skate-3.loop-jump", t: 0.55, ry: 0.6 }, axel: { card: "free-skate-6.beginning-axel", t: 0.5, ry: 0.5 },
};
export const sceneOf = (id) => {
  if (SCENES[id]) return SCENES[id];
  /* "cover-pairs": a program's cover (covers.js). */
  if (id.startsWith("cover-") && Object.hasOwn(COVERS, id.slice(6))) return { max: 520, ...COVERS[id.slice(6)] };
  /* "head-wave": your headshot in a pose from the profile pictures (heads.js), on a clear background: the tour's guide. */
  if (/^head-[a-z]+$/.test(id)) return { head: id.slice(5) };
  /* "pond-wave", "rink-hips": the whole skater on the pond or the night rink, in one of the stands (heads.js). */
  const at = /^(pond|rink)-([a-z]+)$/.exec(id);
  if (at && Object.hasOwn(STAND, at[2])) return { ...STAND[at[2]], stand: at[2], light: at[1] === "pond" ? "pond" : "night", max: 900 };
  /* "jump-36": the waltz jump 36 hundredths of the way through, from the side: the frames of the tour's takeoff. */
  const cut = /^jump-(\d\d)$/.exec(id);
  if (cut) return { card: "pre-free-skate.waltz-jump", t: Number(cut[1]) / 100, ry: H * 0.9, box: [120, 20, 860, 940], max: 520 };
  /* "move-spiral": the moves from the level road (home/lap.js does them on Home). */
  if (id.startsWith("move-") && Object.hasOwn(MOVES, id.slice(5))) return { max: 420, ...MOVES[id.slice(5)] };
  const m = moveScene(id);
  if (m) return m;
  const s = stillOf(id);
  return s ? { card: id, t: s[0], ry: s[1], max: 360 } : { pose: "glideL", ry: H * 0.75, max: 360 };
};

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
    if (urls.has(key)) show(x.img, urls.get(key));
    else left.push({ ...x, key });
  }));
  for (const r of (await store?.keys().catch(() => [])) || []) {
    const was = new URL(r.url).pathname;
    if (was.startsWith(at) && !keys.has(was)) await store.delete(r);
  }
  if (!left.length) return;
  const work = line.then(async () => {
    const { drawer } = await import("./booth.js"), booth = await drawer();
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
const askWorn = () => (asked ??= import("../account/auto.js").then((m) => myOutfit(m.gameCall)).catch(() => null));
/* What to draw you in: known here at once, or asked for first on a device that hasn't heard (moving.js's callers). */
export const wornNow = async () => (knowsWorn() ? localWorn() : (await askWorn())?.worn || localWorn());
export async function yourPictures(list) {
  const worn = localWorn(), drawn = picturesFor(list, worn).catch(() => {});
  if (knowsWorn()) return drawn;
  const now = (await askWorn())?.worn;
  return now && wornName(now) !== wornName(worn) ? picturesFor(list, now).catch(() => {}) : drawn;
}
/* The face on the round button at the top of every page, drawn once for these clothes (frame/face.js keeps it). */
export async function drawFace(outfit) {
  if (keptFace()) return;
  /* In the same line as the pictures: they share one drawing surface, and each gives it back when it's done. */
  const work = line.then(async () => {
    if (keptFace()) return;
    const { drawer } = await import("./booth.js"), booth = await drawer();
    keepFace(await booth.face(outfit));
    booth.rest();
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

/* Every picture off this device: signing out and clearing it (account/clear.js). */
export const dropPictures = async () => globalThis.caches?.delete?.(STORE);
