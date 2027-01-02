/* Your own skater doing a jump, over and over, with Jump Lab's skeleton drawn on them (design/new-look-more-jump.jpg and
   its film, the owner's yes 2026-12-24): on Jump Lab, Home, Trophies and a friend's page. The whole jump is drawn once by the
   app's 3-D skater as a sheet of small pictures and kept on this device (pictures.js), so a page only plays pictures and
   never fetches the 3-D library again. It moves only while it's on screen, and with Reduce Motion it's one still picture,
   up in the air. Nothing is sent anywhere. */

import { openStore, inLine, wornName, MOVING } from "./pictures.js";

const N = 48, ACROSS = 8, SECONDS = 2.5, REST = 0.14; // the last part of the loop rests on the landing
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const sheets = new Map(); // key -> Promise of an <img>

/* Which picture of the sheet shows at `part` of the loop, 0 to 1, and how strongly: it fades in and out at the ends. */
export function shown(part) {
  const t = ((part % 1) + 1) % 1;
  return { i: Math.min(N - 1, Math.round((t / (1 - REST)) * (N - 1))), alpha: Math.min(1, t / 0.05, (1 - t) / 0.05) };
}

async function sheetFor({ card, size, light, bones, outfit, shelf, turn }) {
  const [w, h] = size, at = shelf ? `/skater-pictures-${shelf}/` : "/skater-pictures/";
  const key = `${at}${wornName(outfit)}/${encodeURIComponent(card)}~${w}x${h}-${light}${bones ? "-bones" : ""}${turn == null ? "" : `-${turn.toFixed(2)}`}-${MOVING}`;
  if (!sheets.has(key)) {
    sheets.set(key, (async () => {
      const store = await openStore(), was = await store?.match(key).catch(() => null);
      const blob = was ? await was.blob() : await inLine(async () => {
        const { drawer } = await import("./booth.js"), booth = await drawer();
        const b = await booth.sheet({ card, w, h, n: N, across: ACROSS, light, bones, turn }, outfit);
        booth.rest();
        await store?.put(key, new Response(b, { headers: { "content-type": b.type } })).catch(() => {});
        if (shelf) await dropOthers(store, at, `${at}${wornName(outfit)}/`).catch(() => {});
        return b;
      });
      const img = new Image(), url = URL.createObjectURL(blob);
      img.src = url;
      await img.decode();
      return img;
    })());
    sheets.get(key).catch(() => sheets.delete(key));
  }
  return sheets.get(key);
}

/* The same pictures for a canvas of the caller's own (celebrate/celebrate.js): { img, n, across, w, h }. turn: the side it's seen
   from. */
export const framesOf = async ({ card, size, outfit, turn, light = "night" }) => ({ img: await sheetFor({ card, size, light, bones: false, outfit, turn }), n: N, across: ACROSS, w: size[0], h: size[1] });

/* A friend's jumps: only the friend looked at last has theirs kept, by the clothes and never by whose they are. */
async function dropOthers(store, at, mine) {
  for (const r of (await store?.keys()) || []) {
    const was = new URL(r.url).pathname;
    if (was.startsWith(at) && !was.startsWith(mine)) await store.delete(r);
  }
}

/* Plays a jump in a canvas, at the size the page gives it. card: the jump's skill card; off: how far round the loop it
   starts, so several side by side aren't in step. Resolves to { stop() } once the first picture shows. */
export async function moving(canvas, { card, outfit, light = "night", bones = true, off = 0, sharp = 1.6, shelf = null }) {
  const w = Math.round(canvas.clientWidth * sharp), h = Math.round(canvas.clientHeight * sharp);
  if (!w || !h) return null;
  const [sheet, { CARDS }] = await Promise.all([sheetFor({ card, size: [w, h], light, bones, outfit, shelf }), import("./cards.js")]), g = canvas.getContext("2d"); // the cards: only once one is played
  Object.assign(canvas, { width: w, height: h });
  const draw = (i, alpha = 1) => {
    g.clearRect(0, 0, w, h);
    g.globalAlpha = alpha;
    g.drawImage(sheet, (i % ACROSS) * w, Math.floor(i / ACROSS) * h, w, h, 0, 0, w, h);
  };
  const up = CARDS[card]?.steps.findIndex((x) => /air|turn/i.test(x[1])) ?? -1, best = Math.round((up < 0 ? 0.5 : CARDS[card].steps[up][0] + 0.06) * (N - 1));
  draw(best);
  canvas.classList.add("is-in");
  let seen = true, frame = 0, last = -1, from = null;
  const tick = (now) => {
    frame = 0;
    if (!seen || still() || !canvas.isConnected) return;
    from ??= now;
    const { i, alpha } = shown((now - from) / 1000 / SECONDS + off);
    if (i !== last || alpha < 1) draw((last = i), alpha);
    frame = requestAnimationFrame(tick);
  };
  const go = () => (frame ||= requestAnimationFrame(tick));
  const eye = typeof IntersectionObserver === "function" ? new IntersectionObserver(([e]) => ((seen = e.isIntersecting), seen && go())) : null;
  const calm = matchMedia("(prefers-reduced-motion: reduce)"), changed = () => (calm.matches ? draw(best) : go());
  calm.addEventListener?.("change", changed);
  eye?.observe(canvas);
  if (!still()) go();
  return {
    stop() {
      cancelAnimationFrame(frame);
      seen = false;
      eye?.disconnect();
      calm.removeEventListener?.("change", changed);
    },
  };
}
