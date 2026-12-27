/* The club's channels on its page: each with its newest line and how many are new (design/new-look-mix-pages.jpg). The lines come
   from the messages server for someone in the channel, are only ever on the page, and never stay in the browser. */
import { gameCall } from "../account/auto.js";
import { newestIn } from "../messages/newest.js";
import { icon } from "../frame/icons.js";
import { el } from "../messages/el.js";
import { part, list, row, words } from "../team/parts.js";

const MOST = 4;
/* The ones to show: the most new first, then the club's main one, then as they are. */
export const roomsToShow = (channels, most = MOST) => [...(channels || [])].sort((a, b) => (b.new || 0) - (a.new || 0) || Number(b.main || 0) - Number(a.main || 0)).slice(0, most);
export function clearRooms() {
  const box = document.getElementById("rooms");
  box.hidden = true;
  box.replaceChildren();
}
export async function drawRooms(club, still) {
  const box = document.getElementById("rooms"), chats = await gameCall("my_chats").catch(() => null);
  if (!still()) return;
  const all = chats?.on === false ? [] : chats?.clubs?.find((c) => c.id === club)?.channels || [], shown = roomsToShow(all);
  if (!shown.length) return clearRooms();
  const more = el("a", null, all.length > shown.length ? `All ${all.length}` : "All");
  more.href = "/messages";
  const lines = shown.map((c) => {
    const n = c.new ? el("span", "lk-n", c.new > 99 ? "99+" : String(c.new)) : null, w = words(`${c.locked ? "" : "# "}${c.name}`, c.new ? "New messages" : "Say hello");
    n?.append(el("span", "sr", " new"));
    if (c.locked) w.firstChild.prepend(icon("lock"));
    return row(null, w, n, { href: `/messages#c=${c.id}` });
  });
  box.replaceChildren(part("Channels", more, list(...lines)));
  box.hidden = false;
  await Promise.all(shown.map(async (c, i) => {
    const m = await newestIn(c.id);
    if (m && still()) lines[i].querySelector("small").textContent = m.text;
  }));
}
