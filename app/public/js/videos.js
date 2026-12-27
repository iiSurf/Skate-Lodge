/* Coach videos (the owner, 2026-12-22: "video link buttons for each so that the skater will have multiple options and watch
   a video based on their preference for a skill"): public lessons on four coaches' own YouTube channels, chosen by the
   owner, matched to the skills in data/videos.json. They play on the skill card itself (the owner, 2026-12-23: "all on one
   card"), in YouTube's own privacy-enhanced player. Nothing from YouTube loads, and nothing is sent to it, before the tap;
   then it learns our site's name, never which page. Only the skill page may hold the player (vercel.json). */

import { el, link } from "./skates/ui.js";
import { playIcon } from "./frame/icons.js";

const ID = /^[A-Za-z0-9_-]{11}$/;
let list = null;

/* The file, checked again as it's read: only real video ids from the listed channels. */
export function cleanVideos(raw) {
  const channels = raw?.channels && typeof raw.channels === "object" ? raw.channels : {};
  return (Array.isArray(raw?.videos) ? raw.videos : [])
    .filter((v) => v && ID.test(v.id) && typeof v.title === "string" && v.title && Object.hasOwn(channels, v.by) && Array.isArray(v.skills))
    .map((v) => ({ id: v.id, title: v.title.slice(0, 200), coach: String(channels[v.by]).slice(0, 60), short: v.short === true, skills: v.skills }));
}
/* One from each coach first, then their second ones, so every teaching style is near the top. */
export function videosFor(videos, skillId) {
  const nth = new Map();
  return (videos || []).filter((v) => v.skills.includes(skillId))
    .map((v) => {
      const n = nth.get(v.coach) || 0;
      nth.set(v.coach, n + 1);
      return { v, n };
    }).sort((a, b) => a.n - b.n || a.v.short - b.v.short).map((x) => x.v);
}

/* Never throws: null with no signal and no kept copy. */
export async function loadVideos() {
  try {
    list ||= cleanVideos(await (await fetch("/data/videos.json")).json());
  } catch {
    return null;
  }
  return list;
}

/* The player for one video. Its box can't move our page, and it's given no camera, microphone or place. It isn't asked to
   start by itself: an iPhone refuses that, and YouTube's player then stays stuck, with a play button that does nothing
   (seen in iPhone Safari, 2026-12-23). */
export function videoFrame(v) {
  const f = el("iframe", `cv-frame${v.short ? " is-short" : ""}`);
  f.title = `${v.coach}: ${v.title}`;
  f.setAttribute("sandbox", "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation");
  f.setAttribute("allow", "encrypted-media; fullscreen; picture-in-picture");
  f.setAttribute("allowfullscreen", "");
  /* YouTube's player refuses to start without knowing which site it's on. */
  f.setAttribute("referrerpolicy", "strict-origin");
  f.src = `https://www.youtube-nocookie.com/embed/${v.id}?playsinline=1&rel=0`;
  return f;
}
/* The same video on YouTube, for when the player can't start. */
export function videoLink(v) {
  const a = link("Open it on YouTube", "note cv-out", `https://www.youtube.com/watch?v=${v.id}`);
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}
/* One button per video, the coach's name first. onPick(video) plays it. */
export function videoButtons(videos, onPick) {
  const box = el("div", "cv-list");
  for (const v of videos) {
    const b = el("button", "cv");
    b.type = "button";
    b.setAttribute("aria-pressed", "false");
    const play = el("span", "cv-play");
    play.append(playIcon());
    play.setAttribute("aria-hidden", "true");
    const words = el("span");
    words.append(el("b", null, v.coach), el("span", "note", `${v.title}${v.short ? " (short)" : ""}`));
    b.append(play, words);
    b.addEventListener("click", () => {
      for (const x of box.children) x.setAttribute("aria-pressed", String(x === b));
      onPick(v);
    });
    box.append(b);
  }
  return box;
}
