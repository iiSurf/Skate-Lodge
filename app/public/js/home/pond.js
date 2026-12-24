/* Home's pond: your own 3-D skater, the stickers friends left, and which friends are on now (the owner's approved drawing,
   2026-12-22). Fetched only once Home's own work is done. Without the 3-D library the pond is simply empty. */
import { gameCall } from "../account/auto.js";
import { localWorn, myOutfit, dressedAs } from "../skill/outfit.js";
import { layStickers } from "../pond/stickers.js";
import { headOf } from "../pond/heads.js";
import { tellOnce } from "../account/online.js";
import { isWide, keepFriends, askOnce } from "../frame/side.js";
import { icon } from "../frame/icons.js";
import { placed } from "./firstday.js";

const $ = (id) => document.getElementById(id);
const settled = () => new Promise((done) => {
  const go = () => (window.requestIdleCallback ? requestIdleCallback(done, { timeout: 1500 }) : setTimeout(done, 300));
  if (document.readyState === "complete") go();
  else addEventListener("load", go, { once: true });
});

/* "4 friends on now": their faces beside it say who, and each face's name is read out. */
export const onLine = (n) => (n ? `${n} ${n === 1 ? "friend" : "friends"} online` : "No friends online");

/* A wide window has room for a friend who is online to skate beside you. A picture only: it says they're online, never
   that they're at a rink. */
let view = null, beside = null;
function company(p) {
  const outfit = p && isWide() ? dressedAs(p.outfit, p.wearing) : null;
  document.querySelector(".village-tag").textContent = outfit ? `Your pond, ${p.username} is online` : "Your pond";
  beside = outfit;
  if (view && isWide()) view.dress(1, outfit || undefined);
}

/* What you wear, from the account: the pond, the night rink and every skill's picture draw it. */
export const outfitNow = () => askOnce("outfit", () => myOutfit(gameCall));

/* Asked for again on coming back, at most once a minute. */
let askedAt = 0;
async function friends() {
  askedAt = Date.now();
  const d = await gameCall("my_friends").catch(() => null);
  if (d?.error) return placed("friends"); // no signal: what is here stays
  if (!d || !Array.isArray(d.friends) || !d.friends.length || d.show_online === undefined || d.show_online === null) {
    company(null);
    keepFriends(false);
    $("hm-on").hidden = true;
    return placed("friends");
  }
  const on = d.friends.filter((p) => p.on?.step === "now");
  company(on.find((p) => p.outfit));
  $("hm-on-row").replaceChildren(...on.slice(0, 5).map((p) => {
    const a = document.createElement("a");
    a.href = `/friends#u=${encodeURIComponent(p.username)}`;
    a.setAttribute("aria-label", `${p.username}, online now`);
    a.append(headOf(p, true));
    return a;
  }));
  $("hm-on-row").hidden = !on.length;
  $("hm-on-words").textContent = onLine(on.length);
  const say = $("hm-on-say");
  if (!say.firstChild) say.append(icon("bubble"));
  /* A phone shows the line only when someone's on; a wide window has a place for it. */
  $("hm-on").hidden = false;
  $("hm-on").classList.toggle("is-none", !on.length);
  keepFriends(true);
  placed("friends");
}

export async function start() {
  await settled();
  const wearing = localWorn();
  import("../pond/figures.js").then((m) => {
    const k = Math.min(1, ($("hm-skater").clientWidth || 1208) / 1208); // closer together in a smaller window
    view = isWide()
      ? m.pondView($("hm-skater"), [{ outfit: wearing, x: 1.35 * k, z: 0, rx: 0.9 * k, rz: 0.3, from: 0.7, rest: 0.75 }, { outfit: beside || undefined, x: 3.5 * k, z: -0.1, rx: 0.7 * k, rz: 0.3, from: 0.2, rest: 0.25 }], { far: 6.2, look: 1.02 })
      : m.pondView($("hm-skater"), [{ outfit: wearing, x: 0.05, z: 0, rx: 0.5, rz: 0.28, from: 0.7, rest: 0.75 }], { far: 5.3, look: 0.9 });
    return outfitNow();
  }).then((mine) => {
    if (JSON.stringify(mine.worn) !== JSON.stringify(wearing)) view.dress(0, mine.worn);
  }).catch(() => {});
  friends();
  const ice = () => gameCall("my_pond").then((r) => !r?.error && layStickers($("hm-stickers"), (r?.stickers || []).map((s) => s.sticker))).catch(() => {});
  ice();
  tellOnce($("hm-tell")).catch(() => {});
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && Date.now() - askedAt >= 60000 && friends());
  /* Back to a Home the phone kept whole: after a sign-out, nobody's friends stay on it. */
  addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    friends();
    ice();
  });
}
