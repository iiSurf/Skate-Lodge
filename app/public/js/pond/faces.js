/* Small pictures of skaters: heads beside names, and the whole skater in the Wardrobe. Each is drawn once and kept on this
   device, so a page of them opens with the pictures already there and never fetches the 3-D library (the owner's note on
   slow menus, 2026-12-26). They're kept by what's worn, never by whose they are, beside your own skater's pictures
   (skill/pictures.js), and "Sign out and clear this device" removes them all. */

const STORE = "skater-pictures-v1"; // the same as in skill/pictures.js, which would bring every skill card with it
export const FACES = 1; // one more whenever a small picture is drawn differently
export const AT = "/skater-faces/", MOST = 240;

const sorted = (v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
/* What's worn, without what a small picture never shows: how they stand on the pond, and the stuffed animal they hold. */
export function faceKey(outfit, how) {
  const { toy, look, ...clothes } = outfit || {}, { stand, ...rest } = look || {};
  let a = 5381, b = 52711;
  for (const c of JSON.stringify(sorted({ ...clothes, look: rest }))) (a = ((a * 33) ^ c.charCodeAt(0)) >>> 0), (b = ((b * 31) ^ c.charCodeAt(0)) >>> 0);
  return `${AT}${FACES}/${how}/${a.toString(36)}${b.toString(36)}`;
}
/* The ones to drop: drawn the old way, then the oldest past the most kept. paths: in the order they were kept. */
export function tooMany(paths) {
  const mine = paths.filter((p) => p.startsWith(AT)), now = mine.filter((p) => p.startsWith(`${AT}${FACES}/`));
  return [...mine.filter((p) => !now.includes(p)), ...now.slice(0, Math.max(0, now.length - MOST))];
}

const wants = new WeakMap(); // canvas -> the picture it was last asked for
function paint(canvas, key, pic) {
  if (wants.get(canvas) !== key) return; // dressed again since
  canvas.width = pic.width;
  canvas.height = pic.height;
  canvas.getContext("2d").drawImage(pic, 0, 0);
  canvas.classList.add("is-in");
}
const open = async () => {
  try {
    return await caches.open(STORE);
  } catch {
    return null; // a private window: drawn again on each page
  }
};
let tidied = false;
async function keep(store, key, pic) {
  const blob = await new Promise((done) => pic.toBlob(done, "image/webp", 0.92));
  if (!blob) return;
  await store.put(key, new Response(blob, { headers: { "content-type": blob.type } }));
  if (tidied) return;
  tidied = true;
  for (const p of tooMany((await store.keys()).map((r) => new URL(r.url).pathname))) await store.delete(p);
}

/* list: [{ canvas, outfit }]: each canvas gets its picture and the class "is-in". how: head, big, whole, set, near, close, or up-wave, up-hips or up-still. */
export async function portraits(list, how = "head") {
  if (!list.length) return;
  const store = await open(), left = [];
  await Promise.all(list.map(async (x) => {
    const key = faceKey(x.outfit, how);
    wants.set(x.canvas, key);
    try {
      const r = await store?.match(key);
      if (r) return paint(x.canvas, key, await createImageBitmap(await r.blob()));
    } catch {
      /* it can't be read: drawn again */
    }
    left.push({ ...x, key });
  }));
  if (!left.length) return;
  const { drawFaces } = await import("./figures.js"), sent = new Set();
  await drawFaces(left, how, (x, pic, good) => {
    paint(x.canvas, x.key, pic);
    if (good && store && !sent.has(x.key)) sent.add(x.key), keep(store, x.key, pic).catch(() => {});
  });
}
