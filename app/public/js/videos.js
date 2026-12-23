/* Coach videos (the owner, 2026-12-22: "video link buttons for each so that the skater will have multiple options and watch
   a video based on their preference for a skill"): public lessons on four coaches' own YouTube channels, chosen by the
   owner, matched to the skills in data/videos.json. Each is a plain link that opens YouTube. Nothing from YouTube loads in
   the app and nothing is sent to it before the tap; the link carries no page address (noreferrer). */

import { el, btn, link, sheet } from "./skates/ui.js";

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

/* Never throws: with no signal and no kept copy there are simply no buttons. */
export async function loadVideos() {
  try {
    list ||= cleanVideos(await (await fetch("/data/videos.json")).json());
  } catch {
    return [];
  }
  return list;
}

/* One link per video, the coach's name first. */
export function videoLinks(videos) {
  const box = el("div", "cv-list");
  for (const v of videos) {
    const a = link("", "cv", `https://www.youtube.com/watch?v=${v.id}`);
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    const play = el("span", "cv-play", "▶");
    play.setAttribute("aria-hidden", "true");
    const words = el("span");
    words.append(el("b", null, v.coach), el("span", "note", `${v.title}${v.short ? " (short)" : ""}`));
    a.append(play, words);
    box.append(a);
  }
  return box;
}

/* "Watch a coach" for one skill, or null when there is no video for it. */
export function watchButton(videos, skillId, name) {
  const these = videosFor(videos, skillId);
  if (!these.length) return null;
  const b = btn("▶ Watch a coach", "btn btn--plain btn--small", () => {
    const { d, in_ } = sheet(name, "Pick the coach you like. Each opens on YouTube.");
    in_.append(videoLinks(these), el("p", "note", "Made by these coaches, not by Skate Lodge. Your own coach comes first."), btn("Done", "btn btn--plain", () => d.close()));
    d.addEventListener("close", () => b.isConnected && b.focus());
    d.showModal();
  });
  b.setAttribute("aria-label", `Watch a coach: ${name}, ${these.length} ${these.length === 1 ? "video" : "videos"}`);
  return b;
}
