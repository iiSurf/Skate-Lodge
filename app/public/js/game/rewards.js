/* What each level unlocks: the same list as the database's level_rewards (0010_game.sql; a test checks they match). The
   database decides what a skater may use (set_look); this only draws the road. */

import { SETS } from "../skill/setlist.js";

export const REWARDS = [
  { level: 2, kind: "colour", name: "Avatar colour: Ice blue", value: "#9fd3f5" },
  { level: 3, kind: "colour", name: "Avatar colour: Berry", value: "#a33b72" },
  { level: 4, kind: "stickers", name: "Sticker pack: Snowflakes", value: "snowflakes" },
  { level: 5, kind: "colour", name: "Avatar colour: Forest", value: "#1f7a4f" },
  { level: 6, kind: "title", name: "Passport title: Edge seeker", value: "Edge seeker" },
  { level: 7, kind: "colour", name: "Avatar colour: Lilac", value: "#c9b8ff" },
  { level: 8, kind: "foil", name: "Foil shine on your stamps", value: "foil" },
  { level: 9, kind: "stickers", name: "Sticker pack: Tracings", value: "tracings" },
  { level: 10, kind: "title", name: "Passport title: Clean edges", value: "Clean edges" },
  { level: 11, kind: "colour", name: "Avatar colour: Coral", value: "#c8402f" },
  { level: 12, kind: "stickers", name: "Sticker pack: Lodge lights", value: "lodge-lights" },
  { level: 13, kind: "colour", name: "Avatar colour: Gold", value: "#f4c04e" },
  { level: 14, kind: "stickers", name: "Sticker pack: Winter lodge", value: "winter-lodge" },
  { level: 15, kind: "title", name: "Passport title: Edge to edge", value: "Edge to edge" },
  { level: 16, kind: "colour", name: "Avatar colour: Peach", value: "#ffb3a7" },
  { level: 17, kind: "stickers", name: "Sticker pack: Pond friends", value: "pond-friends" },
  { level: 18, kind: "stickers", name: "Sticker pack: Aurora", value: "aurora" },
  { level: 19, kind: "colour", name: "Avatar colour: Teal", value: "#127a73" },
  { level: 20, kind: "title", name: "Passport title: Lodge legend", value: "Lodge legend" },
];

/* Letters stay easy to read on light colours. */
export const inkFor = (hex) => (["#9fd3f5", "#c9b8ff", "#f4c04e", "#ffb3a7"].includes(hex) ? "#0e2347" : "#fff");

export const levelCost = (n) => 100 + 50 * (n - 1);

/* XP still to go to reach a level, from where the skater is. */
export function xpTo(target, { level, into }) {
  if (target <= level) return 0;
  let n = levelCost(level) - into;
  for (let k = level + 1; k < target; k++) n += levelCost(k);
  return n;
}

export const unlocked = (level, kind) => REWARDS.filter((r) => r.kind === kind && r.level <= level);

/* The road with the wardrobe's sets on it (0053), each after its level's other reward. */
export const ROAD = [...REWARDS, ...SETS.map((s) => ({ level: s.level, kind: "set", name: `Wardrobe: ${s.name}`, value: s.id }))].sort((a, b) => a.level - b.level);
export const LAST_REWARD = ROAD.at(-1).level;
