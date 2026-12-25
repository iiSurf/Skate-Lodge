/* A star is kept by its session's rink, day, times and kind. Rinks sell some ice in half hours, shown joined as one block, so
   adding or dropping one half hour changed the block's times and its star was gone without a word (sweep 4, 2026-12-25). The
   star now moves to the block at the same rink, day and kind that shares the most time with it. One with no such block is
   left as it is: the week may not have loaded, or the ice may come back. */

import { toMin } from "../ice.js";
import { stamp, readStamps } from "../account/stamps.js";

const PICKS = "skatelodge.picks.v1";
const keyOf = (s) => [s.rinkId, s.date, s.start, s.end, s.kind].join("|");

export function followed(keys, blocks) {
  const here = new Set(blocks.map(keyOf));
  return [...new Set(keys.map((k) => {
    if (typeof k !== "string" || k.startsWith("shared:") || here.has(k)) return k;
    const [rink, date, start, end, kind] = k.split("|");
    if (!kind) return k;
    let best = null, most = 0;
    for (const b of blocks) {
      if (b.rinkId !== rink || b.date !== date || b.kind !== kind) continue;
      const both = Math.min(toMin(b.end), toMin(end)) - Math.max(toMin(b.start), toMin(start));
      if (both > most) (best = b), (most = both);
    }
    return best ? keyOf(best) : k;
  }))];
}

/* The stars this browser keeps, moved with their ice. True when any changed. blocks: a loaded week's, joined, never the
   sessions skaters keep. */
export function followIce(blocks, storage = globalThis.localStorage) {
  try {
    const kept = JSON.parse(storage.getItem(PICKS) || "[]");
    if (!Array.isArray(kept) || !kept.length) return false;
    const now = followed(kept, blocks);
    if (JSON.stringify(now) === JSON.stringify(kept)) return false;
    storage.setItem(PICKS, JSON.stringify(now));
    /* Only just after the last real change, never "now": moved here before the account's newer stars came down, an old list
       would have won over them (the review, 2026-12-25). */
    const was = Date.parse(readStamps(storage).picks);
    if (was) stamp("picks", new Date(was + 1).toISOString(), storage);
    return true;
  } catch {
    return false;
  }
}
