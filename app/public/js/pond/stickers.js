/* The six stickers a friend can leave on a pond (0052_friends_online.sql keeps the same six), and where they lie on the
   ice. Pictures only: nothing is typed. */
export const STICKERS = [["star", "⭐", "a star"], ["snow", "❄️", "a snowflake"], ["skate", "⛸️", "a skate"], ["heart", "💜", "a heart"], ["pine", "🌲", "a pine"], ["fire", "🔥", "a fire"]];
const BY = new Map(STICKERS.map((s) => [s[0], s]));
export const stickerOf = (id) => BY.get(id) || null;

/* Puts up to 12 on the ice, newest nearest the middle (css/pond.css holds the twelve places). */
export function layStickers(box, ids) {
  box.replaceChildren(...(Array.isArray(ids) ? ids : []).map(stickerOf).filter(Boolean).slice(0, 12).map((s, i) => {
    const n = document.createElement("span");
    n.className = `pd-st pd-st${i + 1}`;
    n.textContent = s[1];
    return n;
  }));
}
