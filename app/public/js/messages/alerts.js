/* The card at the top of Messages when this device won't be alerted (the owner, 2026-12-26: "We can not rely on people needing
   to check if there are messages"). One line, one button. What to ask for is push.js's to say (alertsAsk). */

import { alertsAsk, askLater, turnOn } from "../push.js";
import { el, button, jewel } from "./el.js";

const PHONE = () => /iPhone|iPad|iPod|Android/.test(navigator.userAgent);
let card = null, asked = null, busy = false; // asked: what to do when the answer changes
/* The card, or null. draw() is called when there's one to show, or no longer. */
export function alertsCard(draw) {
  if (!asked) {
    asked = draw;
    again();
  }
  return card;
}
/* Someone else signed in: asked again. */
export const forgetCard = () => {
  card = null;
  asked = null;
};
/* Asked again when the page comes back into view (they may have been to Settings), and when alerts were mended meanwhile. */
async function again() {
  const draw = asked;
  if (!draw || busy) return;
  const why = await alertsAsk().catch(() => card?.why ?? null);
  if (asked !== draw || busy || (card?.why ?? null) === why) return;
  card = why && make(why, draw);
  draw();
}
if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && again());
globalThis.addEventListener?.("skatelodge:alerts", again);

function make(why, draw) {
  const c = Object.assign(el("section", "lk-card ms-ring"), { why }), words = el("div"), said = el("p", null, why === "blocked" ? (PHONE() ? "Your phone is blocking them. Allow Skate Lodge in Settings, under Notifications." : "This browser is blocking them. Allow notifications in its settings for this site.")
    : why === "home-screen" ? "First, put Skate Lodge on your Home Screen." : "Even when Skate Lodge is closed.");
  c.setAttribute("aria-label", "Message alerts");
  said.setAttribute("role", "status");
  words.append(el("h2", null, "Get every message"), said);
  const away = () => {
    card = null;
    draw();
    document.getElementById("ms-h")?.focus({ preventScroll: true });
  };
  const later = button("Not now", "ms-ring-no", () => (askLater(), away())), acts = el("div", "ms-ring-acts");
  const go = why === "blocked" ? null : button(why === "home-screen" ? "Show me" : "Turn on", "btn btn--small", async () => {
    if (why === "home-screen") return import("../addhome.js").then((m) => m.showAdd()).catch(() => {});
    go.disabled = busy = true;
    const r = await turnOn().catch(() => ({ ok: false, why: "That didn't work. Try again in a minute." }));
    go.disabled = busy = false;
    if (!r.ok) return void (said.textContent = r.why);
    away();
    const note = document.getElementById("ms-said");
    if (note) note.textContent = "Alerts are on for this device.";
  });
  acts.append(later, ...(go ? [go] : []));
  c.append(jewel("bell", "jumplab", false), words, acts);
  return c;
}
