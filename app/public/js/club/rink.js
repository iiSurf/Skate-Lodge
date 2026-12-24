/* The club's hours on the night rink (design/new-look-mix-hours.jpg, the owner's yes 2026-12-23): your own skater gliding
   along the gold line toward the flag, and the finish line with its confetti. The pictures are drawn on this device
   (skill/pictures.js). Kept here, for this browser's own drawing and nothing else: how far along the skater last stood, so they
   glide on from there, and which finish lines have been shown. The hours themselves are the account's. */
import { el, hidden } from "../messages/el.js";
import { storedSession } from "../frame/cloud.js";
import { localWorn } from "../skill/outfit.js";

const KEY = "skatelodge.hoursline.v1";
const who = () => storedSession()?.user || "";
function kept() {
  try {
    const k = JSON.parse(localStorage.getItem(KEY) || "null");
    return k && k.user === who() && k.at && k.done ? k : { user: who(), at: {}, done: {} };
  } catch {
    return { user: who(), at: {}, done: {} };
  }
}
function keep(k) {
  try {
    localStorage.setItem(KEY, JSON.stringify(k));
  } catch {
    /* full, or nothing is kept here: the glide starts from the beginning, and the finish line is shown again */
  }
}
/* In this page too, for a browser that keeps nothing: Back from the finish line must not lead to it again. */
const seen = new Set();
export const seenFinish = (key) => seen.has(who() + key) || Boolean(kept().done[key]);
export function sawFinish(key) {
  seen.add(who() + key);
  const k = kept();
  k.done[key] = 1;
  keep(k);
}

const picture = (img, id) => import("../skill/pictures.js").then((m) => m.picturesFor([{ img, id }], localWorn())).catch(() => {});
export function rink() {
  const r = hidden("", "hm-rink");
  r.append(el("i", "hm-beam"), el("i", "hm-beam"), el("i", "hm-beam"), el("i", "hm-floor"));
  return r;
}
const flag = (text) => {
  const f = hidden("", "hr-flag");
  f.append(el("b", null, text));
  return f;
};
const skater = (id) => {
  const s = hidden("", "hr-you"), img = el("img");
  img.alt = "";
  img.decoding = "async";
  s.dataset.pic = id;
  s.append(img);
  picture(img, id);
  return s;
};

/* Where the skater can stand and still be whole on the screen: from the left edge to the flag. */
const onLine = (n) => Math.max(0.2, Math.min(0.88, n));

/* The gold line: approved, then waiting in a lighter gold, and the skater at the end of what's approved. key: whose line it is,
   for gliding on from where they stood last time. */
export function goldLine({ served, waiting, needed, key, goal, say }) {
  const part = (n) => Math.max(0, Math.min(1, n / needed)), now = part(served), k = kept(), from = Math.min(now, k.at[key] || 0);
  const line = el("div", "hr-line"), bar = el("div", "hr-bar"), wait = el("i", "hr-wait"), done = el("i", "hr-done"), slide = hidden("", "hr-slide");
  bar.setAttribute("role", "img");
  bar.setAttribute("aria-label", say);
  bar.append(wait, done);
  for (const [n, to, was] of [[wait, part(served + waiting), from], [done, now, from], [slide, onLine(now), onLine(from)]]) {
    n.style.setProperty("--to", to);
    n.style.setProperty("--was", was);
  }
  slide.append(skater("night-land"));
  line.append(bar, flag(goal), slide);
  if (now !== k.at[key]) {
    k.at[key] = now;
    keep(k);
  }
  return line;
}
/* The same ice with no line: hours that aren't for a team. */
export const justYou = (id = "night-land") => {
  const line = el("div", "hr-line hr-line--free");
  line.append(skater(id));
  return line;
};

/* Arms up on the gold line, with confetti. Every piece falls once; with Reduce Motion on it hangs in the air, still. */
const COLOURS = 5;
export function finishScene(goal) {
  const scene = el("div", "hr-finish"), bits = hidden("", "hr-confetti");
  for (let i = 0; i < 46; i++) {
    const b = el("i");
    b.dataset.c = i % COLOURS;
    for (const [k, v] of Object.entries({ "--x": `${(i * 83) % 100}%`, "--y": `${(i * 131) % 100}%`, "--w": `${6 + (i % 3) * 2}px`, "--h": `${10 + (i % 2) * 5}px`, "--r": `${(i * 47) % 180}deg`, "--d": `${((i * 37) % 90) / 100}s` })) b.style.setProperty(k, v);
    bits.append(b);
  }
  scene.append(hidden("", "hr-gold"), skater("night-cheer"), flag(goal), bits);
  return scene;
}
