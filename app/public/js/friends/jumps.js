/* "Show mine to friends": whether your friends see the names of the jumps you've landed in Jump Lab (show_jumps, 0073; the
   owner's yes 2026-12-24, design/new-look-more-jump.jpg). Off until you turn it on. Never a video, a number or a day, and
   never a clubmate who isn't a friend: the database decides all of that. The same switch is on Profile. */
import { gameCall } from "../account/auto.js";

export const WORDS = { off: "Off until you turn it on", on: "Friends see their names, never video", failed: "That didn't save. Try again in a minute." };
/* null when it isn't there: signed out, no signal, or a database without script 0073. */
export async function shownNow() {
  const r = await gameCall("show_jumps").catch(() => null);
  return typeof r?.on === "boolean" ? r.on : null;
}
/* Resolves to what's kept now, or null when it didn't save. */
export async function setShown(on) {
  const r = await gameCall("show_jumps", { p_on: on }).catch(() => null);
  return r?.ok && typeof r.on === "boolean" ? r.on : null;
}

/* On a friend's page, once there's something to show: they show theirs, or yours are on already. row(): mate.js's own. */
export async function drawShowMine(box, { still, say, row, theirs }) {
  const now = await shownNow();
  if (now === null || !still() || !(theirs || now)) return;
  const r = row("clip", "jumplab", "Show mine to friends", now ? WORDS.on : WORDS.off, "label"), s = document.createElement("input"), sub = r.querySelector("small");
  s.type = "checkbox";
  s.className = "lk-switch";
  s.setAttribute("role", "switch");
  s.checked = now;
  s.addEventListener("change", async () => {
    s.disabled = true;
    const kept = await setShown(s.checked);
    s.disabled = false;
    if (kept === null) s.checked = !s.checked;
    if (!still()) return;
    sub.textContent = s.checked ? WORDS.on : WORDS.off;
    say(kept === null ? WORDS.failed : "");
    s.focus();
  });
  r.dataset.k = "jumps";
  r.append(s);
  box.querySelector('[data-k="jumps"]')?.remove();
  box.prepend(r);
  box.hidden = false;
}
