/* The level road to 50, a suggestion for the drawing. Levels 2 to 25 keep everything they give today (js/game/rewards.js,
   js/skill/setlist.js); new things are added beside it, and no level is empty. */
export const GIVES = {
  2: ["set:signature", "ring:Ice blue:#9fd3f5"], 3: ["buddy:penguin", "ring:Berry:#a33b72"], 4: ["set:six-minute", "stickers:Snowflakes"], 5: ["buddy:bunny", "ring:Forest:#1f7a4f", "token"],
  6: ["set:varsity", "title:Edge seeker"], 7: ["buddy:duck", "ring:Lilac:#c9b8ff"], 8: ["set:kiss-cry", "foil"], 9: ["trail:Frost", "stickers:Tracings"], 10: ["buddy:fox", "set:home-ice", "title:Clean edges", "token"],
  11: ["buddy:frog", "ring:Coral:#c8402f"], 12: ["move:Spiral", "stickers:Lodge lights"], 13: ["set:atelier", "ring:Gold:#f4c04e"], 14: ["buddy:bear", "stickers:Winter lodge"], 15: ["buddy:kitten", "title:Edge to edge", "token"],
  16: ["set:rink-layer", "ring:Peach:#ffb3a7"], 17: ["buddy:strawberry", "stickers:Pond friends"], 18: ["trail:Aurora", "stickers:Aurora"], 19: ["set:sakura", "ring:Teal:#127a73"], 20: ["buddy:polar", "title:Lodge legend", "token"],
  21: ["move:Waltz jump"], 22: ["set:bow-down"], 23: ["buddy:avocado"], 24: ["trail:Petals"], 25: ["buddy:owl", "set:archive", "token"], 26: ["move:Layback spin"], 27: ["buddy:hedgehog"], 28: ["trail:Gold dust"], 29: ["ring:Midnight:#26307a"], 30: ["buddy:panda", "token"],
  31: ["move:Sit spin"], 32: ["buddy:seal"], 33: ["trail:Fireflies"], 34: ["ring:Rose:#ff7fa6"], 35: ["buddy:cocoa", "token"], 36: ["move:Camel spin"], 37: ["buddy:koala"], 38: ["trail:Snowstorm"], 39: ["title:Heart of the lodge"], 40: ["buddy:narwhal", "token"],
  41: ["move:Loop jump"], 42: ["buddy:lemon"], 43: ["trail:Rainbow"], 44: ["ring:Aurora:#3fe0b0"], 45: ["buddy:unicorn", "token"], 46: ["move:Axel"], 47: ["trail:Starlight"], 48: ["ring:Starlight:#ffe9a8"], 49: ["title:Keeper of the ice"], 50: ["buddy:dragon", "blades", "token"],
};
/* All the XP it takes to reach a level: today's numbers up to 25, then 1,300 more for each. */
export const need = (l) => (l <= 25 ? 100 * (l - 1) + 25 * (l - 1) * (l - 2) : 16200 + 1300 * (l - 25));
/* The four buddies that come from trophies. */
export const FROM = { reindeer: "Skate in December", axolotl: "10 warm ups", mushroom: "Skate at 5 rinks", snowman: "25 minutes, 10 times" };
export const levelOf = (id) => +Object.keys(GIVES).find((l) => GIVES[l].includes(`buddy:${id}`)) || 0;
export const num = (n) => n.toLocaleString("en-US");
