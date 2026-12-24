/* You, beside your skater (design/new-look-mix-pages.jpg, the owner's yes 2026-12-23): your best saved jump of this kind from
   Jump Lab, with its skeleton, moving as the skill's slider does. It's read from this device's own store and drawn into a
   canvas; nothing is sent anywhere. A jump saved without its clip is its body points alone. */

import { listJumpHeads, getJump, getClip } from "../jump/history.js";
import { bestOfEach } from "../jump/best.js";
import { jumpStage } from "../jump/stage.js";
import { frameFor, jumpsOf } from "./facts.js";

/* canvas: the picture; id: the skill; card: its card. Resolves to { show(t), close() }, or null with no jump saved. */
export async function openYou(canvas, id, card) {
  const heads = await listJumpHeads().catch(() => []), best = bestOfEach(jumpsOf(id, heads))[0];
  if (!best) return null;
  const jump = await getJump(best.id), pts = jump?.points;
  if (!pts?.frames?.length) return null;
  const clip = jump.hasClip ? await getClip(best.id).catch(() => null) : null;
  const stage = await jumpStage(canvas, pts, clip, { color: "#ffd24a", dim: 0.34 });
  let want = null, busy = false;
  const next = async () => {
    if (busy) return;
    busy = true;
    while (want !== null) {
      const i = want;
      want = null;
      await stage.seek(i);
    }
    busy = false;
  };
  const show = (t) => {
    want = frameFor(t, card, stage.air, stage);
    return next();
  };
  return {
    show,
    when: jump.when || jump.savedAt,
    close() {
      want = null;
      stage.close();
    },
  };
}
