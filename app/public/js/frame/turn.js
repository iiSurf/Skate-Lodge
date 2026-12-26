/* A tab's page steps in when it's chosen, rather than being swapped all at once (2026-12-26). Nothing moves for people who ask
   their phone for less motion, or on a browser without it. */
export function turnIn(...parts) {
  if (globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
  for (const p of parts.flat())
    if (p && !p.hidden) p.animate?.([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 220, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
}
