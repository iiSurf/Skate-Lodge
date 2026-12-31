/* Friends see when you're on (the owner, 2026-12-22), in rough steps and never where. While a page is open on screen it
   tells the server "I'm on" at most every 4 minutes (0052_friends_online.sql keeps one time, never a history). Nothing is
   kept until the skater has seen the note that says so, or used the switch; under 18 it starts off. */
import { gameCall } from "./auto.js";

const KEY = "skatelodge.on.v1"; // when this phone last said so, so ten pages in a minute ask once
const EVERY = 4 * 60 * 1000;

/* Home and Friends ask the same thing for the note, in the same second as the page itself: one question, both answered (the sweep, 2026-12-30). */
let asking = null;
function sayOn(anew = false) {
  if (asking && !anew) return asking;
  const mine = (asking = gameCall("i_am_on").catch(() => null)), done = () => asking === mine && (asking = null);
  mine.then((r) => (r && !r.error ? setTimeout(done, 5000) : done()));
  return mine;
}

export async function imOn({ force = false } = {}) {
  if (document.visibilityState !== "visible") return null;
  try {
    const at = +localStorage.getItem(KEY);
    if (!force && at > 0 && Date.now() - at < EVERY && Date.now() >= at) return null;
  } catch {
    /* No storage: ask anyway. */
  }
  const r = await sayOn(force);
  /* Noted only once it got through, so a lost call is tried again a minute later. */
  if (r && !r.error) {
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {}
  }
  return r;
}
/* Looked at every minute; the noted time decides, so moving between pages never leaves a gap longer than 5 minutes. */
export function keepOn() {
  imOn();
  setInterval(imOn, 60000);
  document.addEventListener("visibilitychange", () => imOn());
}

/* "Online now", "2 hours ago", "Yesterday": from the server's rough step, or null when they aren't shown. */
export function onWords(on) {
  const n = Math.floor(+on?.n);
  switch (on?.step) {
    case "now": return "Online now";
    case "hour": return "In the last hour";
    case "hours": return n > 0 && n < 24 ? (n === 1 ? "About an hour ago" : `${n} hours ago`) : null;
    case "days": return n > 0 && n < 7 ? (n === 1 ? "Yesterday" : `${n} days ago`) : null;
    case "week": return "Over a week ago";
    default: return null;
  }
}
/* The same, short enough for a tile. */
export function onShort(on) {
  const n = Math.floor(+on?.n);
  return { now: "Online now", hour: "In the last hour", hours: n > 0 && n < 24 ? `${n} h ago` : null, days: n > 0 && n < 7 ? (n === 1 ? "Yesterday" : `${n} days ago`) : null, week: "Over a week ago" }[on?.step] ?? null;
}
/* Newest first; people who aren't shown come last. */
export const onRank = (on) => ({ now: 0, hour: 1, hours: 2 + (+on?.n || 0), days: 100 + (+on?.n || 0), week: 200 })[on?.step] ?? 1000;

/* The note, once, for a skater who starts out shown. Only once it has really been on the screen (or OK is tapped) does the
   server start keeping a time (the separate review, 2026-12-22). */
export async function tellOnce(box) {
  const r = await sayOn();
  if (!r || r.error || !r.tell || !box) return;
  const p = document.createElement("p"), row = document.createElement("div"), said = document.createElement("p");
  const h = document.createElement("h2");
  h.textContent = "Friends can see when you're online";
  p.textContent = "Your friends see \"Online now\", or about how long ago you were last online. Never where you are. You can change this any time on Profile.";
  said.className = "note";
  said.tabIndex = -1;
  said.setAttribute("role", "status");
  row.className = "cluster";
  let done = false, watch = null;
  const read = async () => {
    if (done) return;
    done = true;
    watch?.disconnect();
    const told = await gameCall("online_told").catch(() => null);
    if (told?.ok) imOn({ force: true });
  };
  const b = (text, cls, run) => {
    const x = document.createElement("button");
    x.type = "button";
    x.className = cls;
    x.textContent = text;
    x.addEventListener("click", run);
    return x;
  };
  row.append(b("OK", "btn btn--small", () => {
    read();
    box.hidden = true;
  }), b("Hide me", "btn btn--plain btn--small", async () => {
    const off = await gameCall("set_show_online", { p_show: false });
    said.textContent = off?.ok ? "You're hidden. Friends don't see when you're online." : "That didn't go through. Try again in a minute.";
    if (!off?.ok) return;
    done = true;
    watch?.disconnect();
    row.remove();
    said.focus();
    box.dispatchEvent(new CustomEvent("changed"));
  }));
  box.replaceChildren(h, p, row, said);
  box.hidden = false;
  if (!window.IntersectionObserver) return; // then only OK counts
  let since = 0;
  watch = new IntersectionObserver((e) => {
    clearTimeout(since);
    if (e.at(-1).intersectionRatio >= 0.7) since = setTimeout(() => document.visibilityState === "visible" && box.isConnected && !box.hidden && read(), 1500);
  }, { threshold: [0, 0.7] });
  watch.observe(box);
}
