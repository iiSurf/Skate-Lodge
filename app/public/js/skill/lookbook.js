/* What a skater's look can be (the owner, 2026-12-24, design/skater-look.jpg): everyone gets every choice, all of it free,
   and nobody is asked if they're a woman or a man. Only what was changed is kept: with nothing chosen, the skater looks as
   they always have. The same lists are in supabase/migrations/0072_looks.sql, which keeps only these (a test checks the
   two match). No three.js here, so tests can read it. */

export const HAIRS = [["loose", "Long"], ["waves", "Waves"], ["curls", "Curls"], ["braids", "Crown braid"], ["french", "French braids"], ["twists", "Twists"],
  ["buns", "Space buns"], ["messy", "Messy bun"], ["topknot", "Topknot"], ["pony", "Ponytail"], ["bun", "Skating bun"], ["sweep", "Swept back"],
  ["crop", "Crop"], ["quiff", "Quiff"], ["shag", "Shaggy"], ["curly", "Short curls"], ["coils", "Coils"], ["buzz", "Buzz cut"]];
export const BEARDS = [["stubble", "Stubble"], ["short", "Short"], ["full", "Full"], ["goatee", "Goatee"], ["mustache", "Mustache"]];
/* The first eye color is the skater's own brown, so it is kept as no choice at all. */
export const EYES = [["#6d4329", "brown"], ["#3a2618", "dark brown"], ["#8a6a2b", "hazel"], ["#5a9e5c", "green"], ["#4f95d6", "blue"], ["#8fa3b5", "gray"], ["#2f7f86", "teal"], ["#7c5bc0", "violet"]];
export const SHADOWS = [["#8d5bd6", "violet"], ["#e8b04a", "gold"], ["#6fb8ff", "ice blue"], ["#e58aa8", "rose"], ["#8a6a58", "brown"]];
export const LIPS = [["#cf7a78", "soft rose"], ["#b3264a", "berry"], ["#c2202f", "red"], ["#8e2c3e", "wine"], ["#d8607a", "pink"]];
export const CHEEKS = [["#ee8f8f", "soft rose"], ["#e8607a", "pink"], ["#c9705a", "coral"], ["#d98a5c", "peach"], ["#b05a7a", "plum"]];
export const MAKEUPS = [
  ["soft", "Everyday", { lips: "#cf7a78", cheeks: "#ee8f8f", lashes: "on" }],
  ["red", "Classic", { lips: "#c2202f", liner: "on", lashes: "on" }],
  ["violet", "Violet", { shadow: "#8d5bd6", lips: "#b3264a", cheeks: "#e8607a", liner: "on", lashes: "on", gems: "on" }],
  ["gold", "Gold", { shadow: "#e8b04a", lips: "#8e2c3e", cheeks: "#d98a5c", liner: "on", lashes: "on", gems: "on" }],
  ["ice", "Ice", { shadow: "#6fb8ff", lips: "#d8607a", liner: "on", lashes: "on", gems: "on" }],
];

/* How your skater stands on your pond and at the top of Home (design/pond-new.jpg, the owner's yes 2026-12-24). None
   picked is no choice at all: they wave on the pond, and stand with their hands on their hips on the night rink. */
export const STANDS = [["wave", "Wave"], ["hips", "Hands on hips"], ["cheer", "Arms up"], ["star", "Star"], ["glide", "Glide"], ["spiral", "Spiral"], ["layback", "Layback"], ["land", "Landing"]];
export const standOf = (outfit, where = "pond") => (STANDS.some(([id]) => id === outfit?.look?.stand) ? outfit.look.stand : where === "rink" ? "hips" : "wave");

/* Someone else's: the one they picked, or one of these that stays theirs, so a row of ponds isn't all one wave. */
const MIXED = ["wave", "star", "glide", "hips", "layback", "cheer"];
export const standFor = (name, outfit) => (outfit?.look?.stand ? standOf(outfit) : MIXED[[...String(name)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % MIXED.length]);

/* Your picture (design/first-faces.jpg): the pose your skater's headshot is in, and the color behind them. Hello is no
   choice at all, and until a color is chosen it follows from the clothes, so a list of skaters isn't all one color. */
export const FACES = [["hello", "Hello"], ["wave", "Wave"], ["cheer", "Cheer"], ["spin", "Spin"], ["back", "Look back"], ["land", "Landing"], ["lay", "Layback"], ["snow", "Snow"]];
export const BEHINDS = [["#cfe0ff", "sky"], ["#ffd3e2", "rose"], ["#c9efdf", "mint"], ["#ffe4ad", "sun"], ["#ddd3ff", "lilac"], ["#ffd0c2", "coral"], ["#c6ecfb", "ice"], ["#1b2060", "night"]];
export function behindOf(outfit) {
  if (BEHINDS.some(([c]) => c === outfit?.look?.behind)) return outfit.look.behind;
  let h = 7;
  for (const c of `${outfit?.toque}${outfit?.jacket}${outfit?.hair}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return BEHINDS[h % 7][0]; // never night by itself
}

const ids = (l) => l.map(([id]) => id), ON = ["on"];
/* Every key, in the order it's kept, with what it can be. lids is "no lashes": the skater has short ones of their own. */
export const LOOK = { hair: ids(HAIRS), hat: ["off"], eyes: ids(EYES).slice(1), lids: ["soft"], lashes: ON, liner: ON, brows: ON, shadow: ids(SHADOWS), lips: ids(LIPS), cheeks: ids(CHEEKS), gems: ON,
  beard: ids(BEARDS), freckles: ON, glasses: ON, hoops: ON, pose: ids(FACES).slice(1), behind: ids(BEHINDS), stand: ids(STANDS) };

/* A copy with only these, in order; null for no look, or for anything that isn't one. */
export function cleanLook(l) {
  if (!l || typeof l !== "object" || Array.isArray(l)) return null;
  const had = Object.keys(l);
  if (!had.length || had.some((k) => !Object.hasOwn(LOOK, k) || typeof l[k] !== "string" || !LOOK[k].includes(l[k]))) return null;
  return Object.fromEntries(Object.keys(LOOK).filter((k) => k in l).map((k) => [k, l[k]]));
}
/* The same look with one thing changed; null or its plain value takes it away again. */
export function withLook(look, changes) {
  const next = { ...(look || {}) };
  for (const [k, v] of Object.entries(changes)) if (LOOK[k]?.includes(v)) next[k] = v; else delete next[k];
  return cleanLook(next);
}
export const MAKEUP_KEYS = ["shadow", "lips", "cheeks", "gems", "liner", "lashes"];
export const makeupOf = (look) => MAKEUPS.find(([, , m]) => MAKEUP_KEYS.every((k) => (look?.[k] || null) === (m[k] || null)))?.[0] || null;
