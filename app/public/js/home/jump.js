/* Home's "Your last jump" (design/new-look-more-jump.jpg, the owner's yes 2026-12-24): your own skater doing the jump you
   saved last in Jump Lab, with its skeleton, moving, and one tap to watch the real one again. Everything here is read from
   what Jump Lab keeps on this device; nothing is asked of the account or sent. Fetched after the page itself is drawn. */
import { listJumpHeads } from "../jump/history.js";
import { shortName, cardFor, turnsOf, turnWord, dayWord, OUTCOMES } from "../jump/tiles.js";
import { turnsText } from "../jump/turns.js";
import { moving } from "../skill/moving.js";
import { wornName } from "../skill/pictures.js";

const $ = (id) => document.getElementById(id);
let playing = null, doing = "";

export async function showJump(outfit) {
  const [j] = await listJumpHeads().catch(() => []);
  $("hm-jump").hidden = !j;
  if (!j) return;
  const n = turnsOf(j.measured, j.jump), day = dayWord(j.when || j.savedAt), card = cardFor(j.jump);
  $("hm-jump-go").href = `/jumplab#jump=${encodeURIComponent(j.id)}`;
  $("hm-jump-name").textContent = shortName(j);
  $("hm-jump-day").textContent = [day, OUTCOMES[j.outcome]].filter(Boolean).join(" · ");
  $("hm-jump-n").hidden = n == null;
  if (n != null) ($("hm-jump-n").firstElementChild.textContent = turnsText(n)), ($("hm-jump-n").lastElementChild.textContent = turnWord(n));
  /* Drawn again only for another jump or other clothes. */
  const now = `${card} ${wornName(outfit)}`;
  if (doing === now || !globalThis.caches) return;
  doing = now;
  const next = await moving($("hm-jump-you"), { card, outfit }).catch(() => null);
  if (doing !== now) return next?.stop();
  playing?.stop();
  playing = next;
  if (!next) doing = "";
}
