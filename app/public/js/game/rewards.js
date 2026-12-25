/* What each level unlocks: the same list as the database's level_rewards (0080_level_road.sql; a test checks they match). The
   database decides what a skater may use (set_look, pick_extra); this only draws the road. */

import { SETS } from "../skill/setlist.js";

export const REWARDS = [
  { level: 2, kind: "colour", name: "Ring color: Ice blue", value: "#9fd3f5" },
  { level: 3, kind: "buddy", name: "Blade buddy: Penguin", value: "penguin" },
  { level: 3, kind: "colour", name: "Ring color: Berry", value: "#a33b72" },
  { level: 4, kind: "stickers", name: "Sticker pack: Snowflakes", value: "snowflakes" },
  { level: 5, kind: "buddy", name: "Blade buddy: Bunny", value: "bunny" },
  { level: 5, kind: "colour", name: "Ring color: Forest", value: "#1f7a4f" },
  { level: 5, kind: "token", name: "Double XP", value: "double" },
  { level: 6, kind: "title", name: "Passport title: Edge seeker", value: "Edge seeker" },
  { level: 7, kind: "buddy", name: "Blade buddy: Duckling", value: "duck" },
  { level: 7, kind: "colour", name: "Ring color: Lilac", value: "#c9b8ff" },
  { level: 8, kind: "foil", name: "Foil shine on your stamps", value: "foil" },
  { level: 9, kind: "trail", name: "Ice trail: Frost", value: "frost" },
  { level: 9, kind: "stickers", name: "Sticker pack: Tracings", value: "tracings" },
  { level: 10, kind: "buddy", name: "Blade buddy: Fox", value: "fox" },
  { level: 10, kind: "title", name: "Passport title: Clean edges", value: "Clean edges" },
  { level: 10, kind: "token", name: "Double XP", value: "double" },
  { level: 11, kind: "buddy", name: "Blade buddy: Frog", value: "frog" },
  { level: 11, kind: "colour", name: "Ring color: Coral", value: "#c8402f" },
  { level: 12, kind: "move", name: "Move: Spiral", value: "spiral" },
  { level: 12, kind: "stickers", name: "Sticker pack: Lodge lights", value: "lodge-lights" },
  { level: 13, kind: "colour", name: "Ring color: Gold", value: "#f4c04e" },
  { level: 14, kind: "buddy", name: "Blade buddy: Bear cub", value: "bear" },
  { level: 14, kind: "stickers", name: "Sticker pack: Winter lodge", value: "winter-lodge" },
  { level: 15, kind: "buddy", name: "Blade buddy: Kitten", value: "kitten" },
  { level: 15, kind: "title", name: "Passport title: Edge to edge", value: "Edge to edge" },
  { level: 15, kind: "token", name: "Double XP", value: "double" },
  { level: 16, kind: "colour", name: "Ring color: Peach", value: "#ffb3a7" },
  { level: 17, kind: "buddy", name: "Blade buddy: Strawberry", value: "strawberry" },
  { level: 17, kind: "stickers", name: "Sticker pack: Pond friends", value: "pond-friends" },
  { level: 18, kind: "trail", name: "Ice trail: Aurora", value: "aurora" },
  { level: 18, kind: "stickers", name: "Sticker pack: Aurora", value: "aurora" },
  { level: 19, kind: "colour", name: "Ring color: Teal", value: "#127a73" },
  { level: 20, kind: "buddy", name: "Blade buddy: Polar bear", value: "polar" },
  { level: 20, kind: "title", name: "Passport title: Lodge legend", value: "Lodge legend" },
  { level: 20, kind: "token", name: "Double XP", value: "double" },
  { level: 21, kind: "move", name: "Move: Waltz jump", value: "waltz-jump" },
  { level: 23, kind: "buddy", name: "Blade buddy: Avocado", value: "avocado" },
  { level: 24, kind: "trail", name: "Ice trail: Petals", value: "petals" },
  { level: 25, kind: "buddy", name: "Blade buddy: Owl", value: "owl" },
  { level: 25, kind: "token", name: "Double XP", value: "double" },
  { level: 26, kind: "move", name: "Move: Layback spin", value: "layback-spin" },
  { level: 27, kind: "buddy", name: "Blade buddy: Hedgehog", value: "hedgehog" },
  { level: 28, kind: "trail", name: "Ice trail: Gold dust", value: "gold-dust" },
  { level: 29, kind: "colour", name: "Ring color: Midnight", value: "#26307a" },
  { level: 30, kind: "buddy", name: "Blade buddy: Panda", value: "panda" },
  { level: 30, kind: "token", name: "Double XP", value: "double" },
  { level: 31, kind: "move", name: "Move: Sit spin", value: "sit-spin" },
  { level: 32, kind: "buddy", name: "Blade buddy: Seal", value: "seal" },
  { level: 33, kind: "trail", name: "Ice trail: Fireflies", value: "fireflies" },
  { level: 34, kind: "colour", name: "Ring color: Rose", value: "#ff7fa6" },
  { level: 35, kind: "buddy", name: "Blade buddy: Cocoa", value: "cocoa" },
  { level: 35, kind: "token", name: "Double XP", value: "double" },
  { level: 36, kind: "move", name: "Move: Camel spin", value: "camel-spin" },
  { level: 37, kind: "buddy", name: "Blade buddy: Koala", value: "koala" },
  { level: 38, kind: "trail", name: "Ice trail: Snowstorm", value: "snowstorm" },
  { level: 39, kind: "title", name: "Passport title: Heart of the lodge", value: "Heart of the lodge" },
  { level: 40, kind: "buddy", name: "Blade buddy: Narwhal", value: "narwhal" },
  { level: 40, kind: "token", name: "Double XP", value: "double" },
  { level: 41, kind: "move", name: "Move: Loop jump", value: "loop-jump" },
  { level: 42, kind: "buddy", name: "Blade buddy: Lemon", value: "lemon" },
  { level: 43, kind: "trail", name: "Ice trail: Rainbow", value: "rainbow" },
  { level: 44, kind: "colour", name: "Ring color: Aurora", value: "#3fe0b0" },
  { level: 45, kind: "buddy", name: "Blade buddy: Unicorn", value: "unicorn" },
  { level: 45, kind: "token", name: "Double XP", value: "double" },
  { level: 46, kind: "move", name: "Move: Axel", value: "axel" },
  { level: 47, kind: "trail", name: "Ice trail: Starlight", value: "starlight" },
  { level: 48, kind: "colour", name: "Ring color: Starlight", value: "#ffe9a8" },
  { level: 49, kind: "title", name: "Passport title: Keeper of the ice", value: "Keeper of the ice" },
  { level: 50, kind: "buddy", name: "Blade buddy: Dragon", value: "dragon" },
  { level: 50, kind: "blades", name: "Gold blades", value: "blades" },
  { level: 50, kind: "token", name: "Double XP", value: "double" },
];

/* Letters stay easy to read on light colours. */
export const inkFor = (hex) => (["#9fd3f5", "#c9b8ff", "#f4c04e", "#ffb3a7", "#ff7fa6", "#3fe0b0", "#ffe9a8"].includes(hex) ? "#0e2347" : "#fff");

/* Level n to n + 1, and all the XP it takes to reach a level: the same as the database's level_xp. */
export const levelCost = (n) => Math.min(1300, 100 + 50 * (n - 1));
export const levelXp = (n) => (n <= 25 ? 100 * (n - 1) + 25 * (n - 1) * (n - 2) : 16200 + 1300 * (n - 25));

/* XP still to go to reach a level, from where the skater is. */
export const xpTo = (target, { level, into }) => (target <= level ? 0 : levelXp(target) - levelXp(level) - into);

export const unlocked = (level, kind) => REWARDS.filter((r) => r.kind === kind && r.level <= level);

/* The road with the wardrobe's sets on it (0053). Of a level's gifts the biggest comes first; Double XP last. */
const FIRST = ["buddy", "set", "move", "trail", "stickers", "foil", "blades", "colour", "title", "token"];
export const ROAD = [...REWARDS, ...SETS.map((s) => ({ level: s.level, kind: "set", name: `Wardrobe: ${s.name}`, value: s.id }))].sort((a, b) => a.level - b.level || FIRST.indexOf(a.kind) - FIRST.indexOf(b.kind));
export const LAST_REWARD = ROAD.at(-1).level;
