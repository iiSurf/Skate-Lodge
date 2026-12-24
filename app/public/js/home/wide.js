/* What Home adds in a wide window (design/new-look-mix-computer.jpg, the owner's yes 2026-12-23): the village spread out
   across the top, behind the big time. Fetched only for a wide window. */

import { scene } from "./scene.js";

let up = false;
export function start() {
  if (up) return;
  up = true;
  document.querySelector(".village.pond").prepend(scene(1208, 330));
}
