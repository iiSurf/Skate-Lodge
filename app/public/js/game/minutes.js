/* The time trophies (5, 10 and 25 minutes in the lodge; the owner, 2026-12-24). While a page is open on the screen it says so
   to the server once a minute, signed in only, and the server counts at most 25 minutes a day (minute_in_app in
   0080_level_road.sql). It keeps today's minutes and how many times each trophy was earned: never when, or which pages.
   A minute with an ice session's clock running isn't counted: the phone stays off the ice. */
import { gameCall, signedInAs } from "../account/auto.js";
import { readClock } from "../skates/store.js";

const KEY = "skatelodge.minutes.v1"; // the day this device has counted all of, and for whom
const today = () => `${new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" })}|${signedInAs()}`;
const done = () => {
  try {
    return localStorage.getItem(KEY) === today();
  } catch {
    return false;
  }
};
let on = 0, last = 0, timer = 0, asking = false;
export function countMinutes() {
  if (timer) return;
  last = Date.now();
  timer = setInterval(look, 10000);
  document.addEventListener("visibilitychange", () => {
    look();
    last = Date.now();
  });
}
async function look() {
  const now = Date.now(), step = now - last;
  last = now;
  /* Only time on the screen: a phone that slept, or another app in front, adds nothing. */
  if (document.visibilityState !== "visible" || step > 30000 || step < 0) return;
  on += step;
  if (on < 60000 || asking || readClock() || done()) return;
  on = 0;
  asking = true;
  const r = await gameCall("minute_in_app").catch(() => null);
  asking = false;
  if (r?.ok && r.minutes >= 25) {
    try {
      localStorage.setItem(KEY, today());
    } catch {}
  }
}
