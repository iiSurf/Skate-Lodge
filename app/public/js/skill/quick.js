/* Every 3-D picture starts here. Getting the graphics chip ready takes a moment, and the page used to stand still until it
   answered (up to half a second on a slow phone, measured 2026-12-26). */

/* The library asks the chip to report on each piece of its own code. The pieces are ours and don't change on a skater's
   device, so it isn't asked. */
export const quick = (r) => {
  if (r.debug) r.debug.checkShaderErrors = false;
  return r;
};

/* Hands the chip everything in the scene, and resolves once it's ready to draw, so the page goes on meanwhile. Never
   waits more than 2 seconds: then the first picture waits, as before. */
export async function settle(r, scene, camera) {
  try {
    r.compile(scene, camera);
    for (const until = performance.now() + 2000; performance.now() < until && !(r.info.programs || []).every((p) => p.isReady());) await new Promise((done) => setTimeout(done, 16));
  } catch {
    /* the first picture does it */
  }
}
