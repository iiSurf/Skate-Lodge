/* The stickers a friend can leave on a pond, and where they lie on the ice. Six are everyone's (0052_friends_online.sql); the
   rest come in packs of three from the level road (sticker_pack in 0080_level_road.sql keeps the same ones; a test checks).
   Pictures only: nothing is typed. */
export const STICKERS = [["star", "⭐", "a star"], ["snow", "❄️", "a snowflake"], ["skate", "⛸️", "a skate"], ["heart", "💜", "a heart"], ["pine", "🌲", "a pine"], ["fire", "🔥", "a fire"]];
export const PACKS = {
  snowflakes: [["snowman", "⛄️", "a snowman"], ["icecube", "🧊", "an ice cube"], ["snowcloud", "🌨️", "a snow cloud"]],
  tracings: [["eight", "♾️", "a figure eight"], ["swirl", "🌀", "a swirl"], ["loops", "➰", "a loop"]],
  "lodge-lights": [["bulb", "💡", "a light"], ["candle", "🕯️", "a candle"], ["sparkles", "✨", "sparkles"]],
  "winter-lodge": [["lodge", "🏠", "a lodge"], ["cocoa", "☕️", "a cocoa"], ["scarf", "🧣", "a scarf"]],
  "pond-friends": [["penguin", "🐧", "a penguin"], ["fox", "🦊", "a fox"], ["frog", "🐸", "a frog"]],
  aurora: [["aurora", "🌌", "an aurora"], ["moon", "🌙", "a moon"], ["comet", "☄️", "a comet"]],
};
const BY = new Map([...STICKERS, ...Object.values(PACKS).flat()].map((s) => [s[0], s]));
export const stickerOf = (id) => BY.get(id) || null;
/* What you may leave: the six, and the packs you've unlocked. */
export const yoursToLeave = (packs) => [...STICKERS, ...(Array.isArray(packs) ? packs : []).flatMap((p) => (Object.hasOwn(PACKS, p) ? PACKS[p] : []))];

/* Puts up to 12 on the ice, newest nearest the middle (css/pond.css holds the twelve places). */
export function layStickers(box, ids) {
  box.replaceChildren(...(Array.isArray(ids) ? ids : []).map(stickerOf).filter(Boolean).slice(0, 12).map((s, i) => {
    const n = document.createElement("span");
    n.className = `pd-st pd-st${i + 1}`;
    n.textContent = s[1];
    return n;
  }));
}
