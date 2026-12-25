/* The Look picker on You (the owner, 2026-12-05). The choice is kept on this phone, under the same name look.js
   reads before every page is drawn, and the page changes at once; signed in, the account keeps it too, so a new phone
   gets it (account/records.js). Only a theme from look.js's list is ever stored. */
import { stamp } from "./stamps.js";

const KEY = "skatelodge.look.v1";
const BAR = { aurora: "#070920", cabin: "#2a0d08", sunrise: "#481552", snowglobe: "#34379e", evergreen: "#04180f", bold: "#0a1f9c", iceberry: "#063a5a", purplegold: "#160538", seattle: "#0a2b2d", nightice: "#020614", journal: "#1b4f6c", pixel: "#0b0d2a", rinklines: "#0b3f92", candy: "#5a24a4", neon: "#0a0222" };
/* The looks that are dark already (js/look.js has the same three). */
const DARK = ["nightice", "pixel", "neon"];

export function pickLook(name, doc = document, store = localStorage) {
  if (!Object.hasOwn(BAR, name)) return false;
  try {
    store.setItem(KEY, name);
    stamp("settings", undefined, store);
  } catch { /* a private window may refuse; the page still changes */ }
  doc.documentElement.setAttribute("data-theme", name);
  doc.querySelector('meta[name="theme-color"]')?.setAttribute("content", BAR[name]);
  doc.querySelector('meta[name="color-scheme"]')?.setAttribute("content", DARK.includes(name) ? "only dark" : "only light");
  return true;
}

if (typeof document !== "undefined") {
  const now = document.documentElement.getAttribute("data-theme");
  for (const r of document.querySelectorAll('input[name="look"]')) {
    r.checked = r.value === now;
    r.addEventListener("change", () => {
      if (r.checked && pickLook(r.value)) import("./auto.js").then((m) => m.syncSoon()).catch(() => {});
    });
  }
  /* The account page shows this card once its own card is drawn. If that never happens (no signal, a script that
     didn't load), the picker still appears: it needs no account. */
  const card = document.getElementById("look");
  if (card?.hidden) setTimeout(() => { card.hidden = false; }, 4000);
}
