/* The 24 blade buddies: what they're called and how each is earned (the owner's yes, 2026-12-24, design/buddies.jpg). The
   database decides whose is whose (buddy_days in 0080_level_road.sql); a test checks both have the same ones. */
import { REWARDS } from "../game/rewards.js";

export const NAMES = { penguin: "Penguin", bunny: "Bunny", duck: "Duckling", fox: "Fox", frog: "Frog", bear: "Bear cub", kitten: "Kitten", strawberry: "Strawberry", polar: "Polar bear", avocado: "Avocado", owl: "Owl", hedgehog: "Hedgehog",
  panda: "Panda", seal: "Seal", cocoa: "Cocoa", koala: "Koala", narwhal: "Narwhal", lemon: "Lemon", unicorn: "Unicorn", dragon: "Dragon", reindeer: "Reindeer", axolotl: "Axolotl", mushroom: "Mushroom", snowman: "Snowman" };
/* The four that come from what you do. */
export const FROM = { reindeer: "Skate in December", axolotl: "Warm up on 10 days", mushroom: "Skate at 5 rinks", snowman: "25 minutes, 10 times" };
export const IDS = Object.keys(NAMES);
export const isBuddy = (id) => typeof id === "string" && Object.hasOwn(NAMES, id);
export const levelOf = (id) => REWARDS.find((r) => r.kind === "buddy" && r.value === id)?.level || 0;
export const howTo = (id) => (levelOf(id) ? `Level ${levelOf(id)}` : FROM[id]);
export const picOf = (id) => `/img/buddies/${id}.webp`;
/* How its picture is framed (design/play/stills.mjs): the picture's side in the buddy's own metres, and how far up it the ice is.
   Home stands the picture where the skating one will be. */
const FRAME = { penguin: [1.32, 0.103], bunny: [1.56, 0.047], frog: [1.32, 0.092], bear: [1.32, 0.088], kitten: [1.32, 0.069], polar: [1.32, 0.05], strawberry: [1.32, 0.077], avocado: [1.32, 0.107], owl: [1.32, 0.067], panda: [1.32, 0.09], seal: [1.32, 0.117], cocoa: [1.32, 0.075], reindeer: [1.44, 0.047], koala: [1.32, 0.103], lemon: [1.33, 0.047], unicorn: [1.44, 0.047], narwhal: [1.37, 0.047], mushroom: [1.32, 0.118], axolotl: [1.32, 0.11] };
export const frameOf = (id) => FRAME[id] || [1.32, 0.056];
export const EGG_PIC = "/img/buddies/egg.webp";
