/* Home's pond: your own 3-D skater, the stickers friends left, and which friends are on now (the owner's approved drawing,
   2026-12-22). Fetched only once Home's own work is done. Without the 3-D library the pond is simply empty. */
import { gameCall } from "../account/auto.js";
import { localOutfit, myOutfit, DEFAULT } from "../skill/outfit.js";
import { layStickers } from "../pond/stickers.js";
import { headOf } from "../pond/heads.js";
import { tellOnce } from "../account/online.js";

const $ = (id) => document.getElementById(id);
const settled = () => new Promise((done) => {
  const go = () => (window.requestIdleCallback ? requestIdleCallback(done, { timeout: 1500 }) : setTimeout(done, 300));
  if (document.readyState === "complete") go();
  else addEventListener("load", go, { once: true });
});

/* "a and b are on now", "a, b and 3 more are on now". */
export function onLine(names) {
  if (!names.length) return "No one's on right now.";
  if (names.length === 1) return `${names[0]} is on now`;
  if (names.length <= 3) return `${names.slice(0, -1).join(", ")} and ${names.at(-1)} are on now`;
  return `${names.slice(0, 2).join(", ")} and ${names.length - 2} more are on now`;
}

async function friends() {
  const d = await gameCall("my_friends").catch(() => null);
  if (d?.error) return; // no signal: what is here stays
  if (!d || !Array.isArray(d.friends) || !d.friends.length || d.show_online === undefined || d.show_online === null) return ($("hm-on").hidden = true);
  const on = d.friends.filter((p) => p.on?.step === "now");
  $("hm-on-row").replaceChildren(...on.slice(0, 5).map((p) => {
    const a = document.createElement("a");
    a.href = `/friends#u=${encodeURIComponent(p.username)}`;
    a.setAttribute("aria-label", `${p.username}, online now`);
    a.append(headOf(p, true));
    return a;
  }));
  $("hm-on-row").hidden = !on.length;
  $("hm-on-words").textContent = onLine(on.map((p) => p.username));
  $("hm-on").hidden = false;
}

export async function start() {
  await settled();
  const wearing = localOutfit() || { ...DEFAULT };
  let view = null;
  import("../pond/figures.js").then((m) => {
    view = m.pondView($("hm-skater"), [{ outfit: wearing, x: 0.05, z: 0, rx: 0.5, rz: 0.28, from: 0.7, rest: 0.75 }], { far: 5.3, look: 0.9 });
    return myOutfit(gameCall);
  }).then((mine) => {
    if (JSON.stringify(mine.outfit) !== JSON.stringify(wearing)) view.dress(0, mine.outfit);
  }).catch(() => {});
  friends();
  const ice = () => gameCall("my_pond").then((r) => !r?.error && layStickers($("hm-stickers"), (r?.stickers || []).map((s) => s.sticker))).catch(() => {});
  ice();
  tellOnce($("hm-tell")).catch(() => {});
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && friends());
  /* Back to a Home the phone kept whole: after a sign-out, nobody's friends stay on it. */
  addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    friends();
    ice();
  });
}
